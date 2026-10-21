import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import chokidar from 'chokidar';
import ignore from 'ignore';
import DiffMatchPatch from 'diff-match-patch';
import * as Y from 'yjs';
import { Awareness } from 'y-protocols/awareness';
import WebSocket from 'ws';
import { DEFAULT_IGNORE_PATTERNS, TEXT_EXTENSIONS } from './constants.js';
import { setupConnection, handleMessage } from './protocol.js';

const dmp = new DiffMatchPatch();

export function toPosix(p) {
  return (p || '')
    .replace(/\\/g, '/')
    .replace(/^(\.\/)+/, '')
    .replace(/^\/+/, '');
}

export function normalizeNewlines(str) {
  if (typeof str !== 'string') return str;
  return str.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/**
 * Computes smart line/character diffs:
 * - Block-level changes (reordering, equations, lists) are diffed as whole lines.
 * - Single-line edits (fixing typos, adding inline words) are decomposed to character diffs
 *   so concurrent edits on the same line converge cleanly without line splicing or duplication.
 */
export function computeSmartDiffs(dmpInstance, oldText, newText) {
  if (!oldText.includes('\n') && !newText.includes('\n')) {
    const diffs = dmpInstance.diff_main(oldText, newText);
    dmpInstance.diff_cleanupSemantic(diffs);
    return diffs;
  }

  const a = dmpInstance.diff_linesToChars_(oldText, newText);
  const lineDiffs = dmpInstance.diff_main(a.chars1, a.chars2, false);
  dmpInstance.diff_charsToLines_(lineDiffs, a.lineArray);
  dmpInstance.diff_cleanupSemanticLossless(lineDiffs);

  // Normalize diff ordering so DELETE always precedes adjacent INSERT.
  // A single-pass swap is insufficient for sequences like [INS, INS, DEL, DEL];
  // run a full bubble-sort pass so all pairs are correctly ordered.
  let swapped = true;
  while (swapped) {
    swapped = false;
    for (let i = 0; i < lineDiffs.length - 1; i++) {
      if (lineDiffs[i][0] === 1 && lineDiffs[i + 1][0] === -1) {
        const tmp = lineDiffs[i];
        lineDiffs[i] = lineDiffs[i + 1];
        lineDiffs[i + 1] = tmp;
        swapped = true;
      }
    }
  }

  const refined = [];
  for (let i = 0; i < lineDiffs.length; i++) {
    const curr = lineDiffs[i];
    const next = lineDiffs[i + 1];

    if (curr && next && curr[0] === -1 && next[0] === 1) {
      const oldLine = curr[1];
      const newLine = next[1];
      const oldNewlineCount = (oldLine.match(/\n/g) || []).length;
      const newNewlineCount = (newLine.match(/\n/g) || []).length;

      if (
        (oldNewlineCount === 1 && newNewlineCount === 1 && oldLine.endsWith('\n') && newLine.endsWith('\n')) ||
        (oldNewlineCount === 0 && newNewlineCount === 0)
      ) {
        const charDiffs = dmpInstance.diff_main(oldLine, newLine);
        dmpInstance.diff_cleanupSemantic(charDiffs);
        const lev = dmpInstance.diff_levenshtein(charDiffs);
        const maxLen = Math.max(oldLine.length, newLine.length);
        if (maxLen > 0 && 1 - lev / maxLen >= 0.4) {
          refined.push(...charDiffs);
          i++; // skip next
          continue;
        }
      }
    }
    refined.push(curr);
  }

  return refined;
}

export const computeLineDiffs = computeSmartDiffs;

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Time-bounded suppression map that suppresses local echo events
 * caused by the daemon's own disk writes for a grace window (default 2500ms).
 *
 * IMPORTANT: Every recorded suppression is automatically expired after `ttlMs`
 * milliseconds. Without TTL, a failed disk write (I/O error, BOM mismatch, etc.)
 * leaves the file permanently immune to sync — the most common cause of
 * "random sync blocks" in production.
 */
export class SuppressionMap extends Map {
  constructor(ttlMs = 2500) {
    super();
    this._ttlMs = ttlMs;
    /** @type {Map<string, ReturnType<typeof setTimeout>>} */
    this._timers = new Map();
  }

  record(relativePath, hash) {
    let set = this.get(relativePath);
    if (!set || !(set instanceof Set)) {
      set = new Set();
      super.set(relativePath, set);
    }
    set.add(hash);

    // Auto-expire after TTL so a failed write never blocks sync permanently.
    const timerKey = `${relativePath}\x00${hash}`;
    if (this._timers.has(timerKey)) clearTimeout(this._timers.get(timerKey));
    const timer = setTimeout(() => {
      this._timers.delete(timerKey);
      const s = this.get(relativePath);
      if (s instanceof Set) {
        s.delete(hash);
        if (s.size === 0) this.delete(relativePath);
      }
    }, this._ttlMs);
    this._timers.set(timerKey, timer);
  }

  set(relativePath, hash) {
    if (hash instanceof Set) {
      return super.set(relativePath, hash);
    }
    this.record(relativePath, hash);
    return this;
  }

  isSuppressed(relativePath, hash) {
    const val = this.get(relativePath);
    if (!val) return false;
    if (val instanceof Set) {
      if (val.has(hash)) {
        val.delete(hash);
        // Cancel the pending TTL timer since we consumed the entry early.
        const timerKey = `${relativePath}\x00${hash}`;
        if (this._timers.has(timerKey)) {
          clearTimeout(this._timers.get(timerKey));
          this._timers.delete(timerKey);
        }
        if (val.size === 0) this.delete(relativePath);
        return true;
      }
      return false;
    }
    if (val === hash) {
      this.delete(relativePath);
      return true;
    }
    return false;
  }

  clear() {
    for (const timer of this._timers.values()) clearTimeout(timer);
    this._timers.clear();
    super.clear();
  }
}

export class SyncEngine {
  /**
   * @param {Object} options
   * @param {string} options.projectDir Local folder path to synchronize
   * @param {string} [options.serverUrl] WebSocket server URL (e.g. ws://100.x.y.z:1234)
   * @param {string} [options.roomName] Shared project room name
   * @param {string} [options.userName] Collaborative display name
   * @param {string} [options.userColor] Collaborative color tag
   * @param {Y.Doc} [options.doc] Optional pre-existing Y.Doc
   */
  constructor(options = {}) {
    this.projectDir = path.resolve(options.projectDir || process.cwd());
    this.serverUrl = options.serverUrl || null;
    this.roomName = options.roomName || 'default-latex-project';
    this.userName = options.userName || `User-${Math.floor(Math.random() * 1000)}`;
    this.userColor = options.userColor || '#' + Math.floor(Math.random() * 16777215).toString(16).padStart(6, '0');

    this.isSharedDoc = !!options.doc;
    this.doc = options.doc || new Y.Doc();
    this.filesMap = this.doc.getMap('files');
    this.awareness = options.awareness || new Awareness(this.doc);

    // Track hash, disk base snapshots, and suppression to prevent echo loops and data loss
    this.knownHashes = new Map(); // relativePath -> hash
    this.diskSnapshots = new Map(); // relativePath -> normalized base string on disk
    this.suppressedDiskWrites = new SuppressionMap(); // relativePath -> Map<hash, expiresAt>
    this.observedTexts = new Set(); // set of tracked relativePaths
    this.pendingDiskWrites = new Map(); // relativePath -> timeout
    this.pendingUnlinks = new Map(); // relativePath -> timeout
    this.isWritingDisk = new Set(); // relativePath -> boolean

    this.watcher = null;
    this.ws = null;
    this.cleanupConnection = null;
    this.reconnectTimeout = null;
    this.isStopping = false;

    // Build ignore matcher
    this.ig = ignore().add(DEFAULT_IGNORE_PATTERNS);
    this.loadCustomIgnores();

    // Set local awareness state as daemon background sync (not a human browser collaborator)
    this.awareness.setLocalState({
      isDaemon: true,
      clientType: 'daemon',
      user: {
        name: this.userName || 'SyncEngine',
        isDaemon: true
      }
    });
  }

  loadCustomIgnores() {
    const texignorePath = path.join(this.projectDir, '.texignore');
    const gitignorePath = path.join(this.projectDir, '.gitignore');

    if (fs.existsSync(texignorePath)) {
      try {
        const content = fs.readFileSync(texignorePath, 'utf8');
        this.ig.add(content);
      } catch (err) {
        console.warn('[SyncEngine] Warning reading .texignore:', err.message);
      }
    }
    if (fs.existsSync(gitignorePath)) {
      try {
        const content = fs.readFileSync(gitignorePath, 'utf8');
        this.ig.add(content);
      } catch (err) {
        console.warn('[SyncEngine] Warning reading .gitignore:', err.message);
      }
    }
  }

  isIgnored(relativePath) {
    if (!relativePath || relativePath === '.' || relativePath === './' || relativePath === '') {
      return false;
    }
    const posix = toPosix(relativePath);
    // Hardcoded safety checks to avoid recursive loop
    if (
      posix.includes('.texsync') ||
      posix.endsWith('.yjs') ||
      posix.startsWith('build/') ||
      posix.includes('/build/')
    ) {
      return true;
    }
    return this.ig.ignores(posix);
  }

  isTextFile(relativePath) {
    const ext = path.extname(relativePath).toLowerCase();
    return TEXT_EXTENSIONS.has(ext);
  }

  /**
   * Start local file watcher and network connection.
   */
  async start() {
    this.isStopping = false;
    console.log(`[SyncEngine] Starting synchronization in: ${this.projectDir}`);

    // 1. If connected to a remote WebSocket server and not sharing local memory doc,
    // connect first and wait for the remote document state to arrive!
    if (this.serverUrl && !this.isSharedDoc) {
      await this.connectWebSocketAsync();
    }

    // 2. Reconcile local disk files with Yjs doc (never duplicates!)
    this.reconcileDiskAndDoc();

    // 3. Bind Yjs CRDT event listeners (after disk & doc reconciliation)
    this.initYjsListeners();

    // 4. Start Chokidar watcher for local disk changes
    this.initWatcher();
  }

  connectWebSocketAsync() {
    return new Promise((resolve) => {
      this.connectWebSocket();
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          resolve();
        }
      };

      const fallbackTimer = setTimeout(finish, 3500);

      if (this.ws) {
        // Install _onSyncStep2 SYNCHRONOUSLY right after the socket object
        // is created — before any 'open' / 'message' events can fire.
        // This closes the race window where SyncStep2 could arrive (on localhost
        // with ~0ms latency) before a deferred checkWs() listener ran.
        this.ws._onSyncStep2 = () => {
          clearTimeout(fallbackTimer);
          // Brief tick to ensure all Yjs transactions settle.
          setTimeout(finish, 50);
        };
      } else {
        // connectWebSocket failed to create the socket; fall back immediately.
        finish();
      }
    });
  }

  reconcileDiskAndDoc() {
    if (!fs.existsSync(this.projectDir)) {
      fs.mkdirSync(this.projectDir, { recursive: true });
    }

    this.initialLocalFiles = new Set();

    const walk = (dir) => {
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = toPosix(path.relative(this.projectDir, fullPath));

        if (this.isIgnored(relPath)) continue;

        if (entry.isDirectory()) {
          try {
            const subEntries = fs.readdirSync(fullPath);
            if (subEntries.length === 0) {
              const keepPath = `${relPath}/.gitkeep`;
              const fullKeep = path.join(fullPath, '.gitkeep');
              fs.writeFileSync(fullKeep, '', 'utf8');
              this.initialLocalFiles.add(keepPath);
              this.handleLocalFileWrite(keepPath, false);
            } else {
              walk(fullPath);
            }
          } catch {
            walk(fullPath);
          }
        } else if (entry.isFile()) {
          // If we connected to a remote server and the remote document already has a newer
          // version of this file, do not overwrite the newer remote version with an older disk file!
          const item = this.filesMap.get(relPath);
          if (item && item.updated && !this.isSharedDoc) {
            try {
              const stat = fs.statSync(fullPath);
              if (item.updated > stat.mtimeMs) {
                if (item.type === 'text') {
                  const yText = this.doc.getText(`file:${relPath}`);
                  const remoteContent = normalizeNewlines(yText.toString());
                  this.writeTextToDisk(relPath, remoteContent);
                  this.diskSnapshots.set(relPath, remoteContent);
                  this.knownHashes.set(relPath, sha256(Buffer.from(remoteContent, 'utf8')));
                } else if (item.type === 'binary' && item.data) {
                  this.handleRemoteBinaryWrite(relPath, item);
                }
                this.initialLocalFiles.add(relPath);
                continue;
              }
            } catch {}
          }
          this.initialLocalFiles.add(relPath);
          this.handleLocalFileWrite(relPath, false);
        }
      }
    };

    walk(this.projectDir);

    // Any files in Yjs doc that do NOT exist on disk:
    for (const [relPath, item] of this.filesMap.entries()) {
      if (this.isIgnored(relPath)) continue;
      const fullPath = path.join(this.projectDir, relPath);
      if (!fs.existsSync(fullPath)) {
        if (this.isSharedDoc) {
          // When isSharedDoc is true, this.projectDir is the local authority.
          // If a file existed in Yjs doc (e.g. from previous run) but does not exist on disk,
          // it was deleted or moved while offline/closed. Delete it from filesMap, NEVER recreate it!
          this.doc.transact(() => {
            this.filesMap.delete(relPath);
            const yt = this.doc.getText(`file:${relPath}`);
            if (yt.length > 0) yt.delete(0, yt.length);
          }, 'local-disk');
          this.knownHashes.delete(relPath);
          this.diskSnapshots.delete(relPath);
        } else {
          if (item.type === 'text') {
            const yText = this.doc.getText(`file:${relPath}`);
            const content = normalizeNewlines(yText.toString());
            if (content || relPath.endsWith('/.gitkeep') || relPath.endsWith('.gitkeep')) {
              this.writeTextToDisk(relPath, content || '');
              this.diskSnapshots.set(relPath, content || '');
              this.knownHashes.set(relPath, sha256(Buffer.from(content || '', 'utf8')));
            }
          } else if (item.type === 'binary' && item.data) {
            this.handleRemoteBinaryWrite(relPath, item);
          }
        }
      }
    }
  }

  initWatcher() {
    this.watcher = chokidar.watch(this.projectDir, {
      ignored: (filePath) => {
        const rel = toPosix(path.relative(this.projectDir, filePath));
        return this.isIgnored(rel);
      },
      persistent: true,
      ignoreInitial: true,
      awaitWriteFinish: {
        stabilityThreshold: 80,
        pollInterval: 25
      }
    });

    this.watcher
      .on('add', (filePath) => {
        const rel = toPosix(path.relative(this.projectDir, filePath));
        if (!this.isIgnored(rel)) this.handleLocalFileWrite(rel, true);
      })
      .on('change', (filePath) => {
        const rel = toPosix(path.relative(this.projectDir, filePath));
        if (!this.isIgnored(rel)) this.handleLocalFileWrite(rel, true);
      })
      .on('unlink', (filePath) => {
        const rel = toPosix(path.relative(this.projectDir, filePath));
        if (!this.isIgnored(rel)) this.handleLocalFileUnlink(rel);
      })
      .on('addDir', (dirPath) => {
        const rel = toPosix(path.relative(this.projectDir, dirPath));
        if (this.isIgnored(rel) || !rel) return;
        try {
          const files = fs.readdirSync(dirPath);
          if (files.length === 0) {
            const keepPath = `${rel}/.gitkeep`;
            const fullKeep = path.join(dirPath, '.gitkeep');
            fs.writeFileSync(fullKeep, '', 'utf8');
            this.handleLocalFileWrite(keepPath, false);
          } else {
            // Recursively sync all files in this directory (e.g. folder moved or renamed on disk)
            const walkDir = (d) => {
              let entries = [];
              try {
                entries = fs.readdirSync(d, { withFileTypes: true });
              } catch {
                return;
              }
              for (const entry of entries) {
                const fullEntryPath = path.join(d, entry.name);
                const relEntry = toPosix(path.relative(this.projectDir, fullEntryPath));
                if (this.isIgnored(relEntry)) continue;
                if (entry.isDirectory()) {
                  walkDir(fullEntryPath);
                } else if (entry.isFile()) {
                  this.handleLocalFileWrite(relEntry, true);
                }
              }
            };
            walkDir(dirPath);
          }
        } catch {}
      })
      .on('unlinkDir', (dirPath) => {
        const rel = toPosix(path.relative(this.projectDir, dirPath));
        if (this.isIgnored(rel) || !rel) return;
        this.handleLocalFolderDelete(rel);
      })
      .on('error', (err) => {
        console.error('[SyncEngine] Watcher error:', err.message);
      });
  }

  handleLocalFileUnlink(relativePath) {
    relativePath = toPosix(relativePath);
    if (this.pendingUnlinks.has(relativePath)) {
      clearTimeout(this.pendingUnlinks.get(relativePath));
    }
    const timer = setTimeout(() => {
      this.pendingUnlinks.delete(relativePath);
      const fullPath = path.join(this.projectDir, relativePath);
      if (!fs.existsSync(fullPath)) {
        this.handleLocalFileDelete(relativePath);
      }
    }, 80);
    this.pendingUnlinks.set(relativePath, timer);
  }

  handleLocalFolderDelete(relativeDirPath) {
    relativeDirPath = toPosix(relativeDirPath);
    const folderPrefix = relativeDirPath.endsWith('/') ? relativeDirPath : relativeDirPath + '/';
    for (const key of Array.from(this.filesMap.keys())) {
      if (key.startsWith(folderPrefix) || key === relativeDirPath) {
        this.handleLocalFileDelete(key);
      }
    }
  }

  /**
   * Apply fine-grained diffs to a Y.Text instance in a bounds-safe manner.
   */
  applyDiffsToYText(yText, diffs) {
    let index = 0;
    this.doc.transact(() => {
      for (const [op, str] of diffs) {
        if (op === 0) {
          index += str.length;
        } else if (op === -1) {
          if (index < yText.length) {
            const delLen = Math.min(str.length, yText.length - index);
            yText.delete(index, delLen);
          }
        } else if (op === 1) {
          const safeIndex = Math.min(index, yText.length);
          yText.insert(safeIndex, str);
          index += str.length;
        }
      }
    }, 'local-disk');
  }

  /**
   * Handle changes originating from local disk -> update Yjs
   */
  handleLocalFileWrite(relativePath, emitLog = true, isRetry = false) {
    relativePath = toPosix(relativePath);
    const fullPath = path.join(this.projectDir, relativePath);
    if (!fs.existsSync(fullPath)) return;

    if (this.pendingUnlinks.has(relativePath)) {
      clearTimeout(this.pendingUnlinks.get(relativePath));
      this.pendingUnlinks.delete(relativePath);
    }

    if (this.isWritingDisk.has(relativePath)) {
      setTimeout(() => this.handleLocalFileWrite(relativePath, emitLog), 50);
      return;
    }

    let contentBuffer;
    try {
      contentBuffer = fs.readFileSync(fullPath);
    } catch (err) {
      if (err.code === 'EBUSY' || err.code === 'EPERM') {
        setTimeout(() => this.handleLocalFileWrite(relativePath, emitLog), 50);
        return;
      }
      return;
    }

    // Ignore huge files (>25MB) from being synced into memory
    if (contentBuffer.length > 25 * 1024 * 1024) {
      console.warn(`[SyncEngine] Skipping file larger than 25MB: ${relativePath}`);
      return;
    }

    const isText = this.isTextFile(relativePath);
    const rawText = isText ? contentBuffer.toString('utf8') : null;
    const normalizedText = isText ? normalizeNewlines(rawText) : null;
    const currentHash = isText
      ? sha256(Buffer.from(normalizedText, 'utf8'))
      : sha256(contentBuffer);

    // Check if this disk change was caused by our own remote write suppression
    if (this.suppressedDiskWrites.isSuppressed(relativePath, currentHash)) {
      return;
    }
    if (isText) {
      const rawHash = sha256(contentBuffer);
      if (rawHash !== currentHash && this.suppressedDiskWrites.isSuppressed(relativePath, rawHash)) {
        return;
      }
    }

    const lastKnownHash = this.knownHashes.get(relativePath);
    if (lastKnownHash === currentHash) {
      return; // Content is unchanged
    }

    if (isText) {
      const yText = this.doc.getText(`file:${relativePath}`);
      const remoteText = normalizeNewlines(yText.toString());
      let baseText = this.diskSnapshots.get(relativePath);

      // Safety check for atomic save / truncation race condition:
      if (normalizedText.length === 0 && (baseText || remoteText) && (baseText || remoteText).length > 50 && !isRetry) {
        setTimeout(() => this.handleLocalFileWrite(relativePath, emitLog, true), 60);
        return;
      }

      if (baseText === undefined) {
        baseText = remoteText;
      }

      // If text on disk matches base AND remote matches base, nothing to update
      if (normalizedText === baseText && remoteText === baseText) {
        this.knownHashes.set(relativePath, currentHash);
        this.diskSnapshots.set(relativePath, normalizedText);
        if (!this.filesMap.has(relativePath)) {
          this.doc.transact(() => {
            this.filesMap.set(relativePath, {
              path: relativePath,
              type: 'text',
              size: Buffer.byteLength(normalizedText, 'utf8'),
              updated: Date.now(),
              hash: currentHash
            });
          }, 'local-disk');
        }
        return;
      }

      let targetYText = normalizedText;
      let targetDiskText = normalizedText;

      // 3-WAY MERGE: If remote has moved ahead of our base while we were editing on disk,
      // merge the local changes with remote changes so NEITHER collaborator's edits are lost!
      if (remoteText !== baseText) {
        console.log(`[SyncEngine] 3-way merge detected for concurrent edits on: ${relativePath}`);
        try {
          const patches = dmp.patch_make(baseText, normalizedText);
          const [mergedText, results] = dmp.patch_apply(patches, remoteText);
          const failedCount = results.filter(r => !r).length;
          if (failedCount > 0) {
            // Some patches could not be applied cleanly (severe conflict).
            // Fall back to local version to avoid silently discarding local work.
            console.warn(
              `[SyncEngine] 3-way merge: ${failedCount}/${results.length} patches failed for ` +
              `${relativePath}. Local version takes priority to prevent data loss.`
            );
            targetYText = normalizedText;
            targetDiskText = normalizedText;
          } else {
            targetYText = mergedText;
            targetDiskText = mergedText;
          }
        } catch (err) {
          console.warn(`[SyncEngine] 3-way merge error on ${relativePath}:`, err.message);
          targetYText = normalizedText;
          targetDiskText = normalizedText;
        }
      }

      const diffs = computeSmartDiffs(dmp, remoteText, targetYText);
      this.applyDiffsToYText(yText, diffs);

      // Verify convergence gently without destructive document wipe
      const afterApply = normalizeNewlines(yText.toString());
      if (afterApply !== targetYText) {
        const catchupDiffs = dmp.diff_main(afterApply, targetYText);
        dmp.diff_cleanupSemantic(catchupDiffs);
        this.applyDiffsToYText(yText, catchupDiffs);
      }

      const finalHash = sha256(Buffer.from(targetYText, 'utf8'));
      this.knownHashes.set(relativePath, finalHash);
      this.diskSnapshots.set(relativePath, targetDiskText);

      this.doc.transact(() => {
        this.filesMap.set(relativePath, {
          path: relativePath,
          type: 'text',
          size: Buffer.byteLength(targetYText, 'utf8'),
          updated: Date.now(),
          hash: finalHash
        });
      }, 'local-disk');

      // If 3-way merge incorporated remote changes not yet on disk, write them to disk safely
      if (targetDiskText !== normalizedText) {
        try {
          this.isWritingDisk.add(relativePath);
          this.suppressedDiskWrites.record(relativePath, finalHash);
          fs.writeFileSync(fullPath, targetDiskText, 'utf8');
          console.log(`[SyncEngine] [Merge -> Disk] Updated with remote additions: ${relativePath}`);
        } catch (err) {
          console.error(`[SyncEngine] Error updating disk after merge (${relativePath}):`, err.message);
        } finally {
          this.isWritingDisk.delete(relativePath);
        }
      }

      if (emitLog) {
        console.log(`[SyncEngine] [Local -> Remote] Updated: ${relativePath}`);
      }
    } else {
      this.knownHashes.set(relativePath, currentHash);
      // Binary file (e.g. image, logo)
      const base64 = contentBuffer.toString('base64');
      this.doc.transact(() => {
        this.filesMap.set(relativePath, {
          path: relativePath,
          type: 'binary',
          size: contentBuffer.length,
          updated: Date.now(),
          hash: currentHash,
          data: base64
        });
      }, 'local-disk');

      if (emitLog) {
        console.log(`[SyncEngine] [Local -> Remote] Synced asset: ${relativePath}`);
      }
    }
  }

  handleLocalFileDelete(relativePath) {
    relativePath = toPosix(relativePath);
    if (this.filesMap.has(relativePath)) {
      this.doc.transact(() => {
        this.filesMap.delete(relativePath);
      }, 'local-disk');
      this.knownHashes.delete(relativePath);
      this.diskSnapshots.delete(relativePath);
      // Clear observedTexts so that if the file is later recreated, trackYText()
      // correctly installs a fresh yText observer. Without this, the recreated
      // file would never receive remote edits on disk.
      this.observedTexts.delete(relativePath);
      console.log(`[SyncEngine] [Local -> Remote] Deleted: ${relativePath}`);
    }
  }

  /**
   * Listen to Yjs CRDT changes -> update local disk
   */
  initYjsListeners() {
    if (this._yjsListenersInitialized) return;
    this._yjsListenersInitialized = true;

    this.filesMap.observe((event) => {
      event.keysChanged.forEach((key) => {
        const item = this.filesMap.get(key);
        if (!item) {
          this.handleRemoteFileDelete(key);
        } else {
          if (item.type === 'text') {
            this.trackYText(key);
          } else if (item.type === 'binary') {
            this.handleRemoteBinaryWrite(key, item);
          }
        }
      });
    });

    for (const key of this.filesMap.keys()) {
      const item = this.filesMap.get(key);
      if (item && item.type === 'text') {
        this.trackYText(key);
      }
    }
  }

  trackYText(relativePath) {
    relativePath = toPosix(relativePath);
    const isNew = !this.observedTexts.has(relativePath);
    if (isNew) {
      this.observedTexts.add(relativePath);
      const yText = this.doc.getText(`file:${relativePath}`);

      yText.observe((event, transaction) => {
        if (transaction.origin === 'local-disk') return;
        this.scheduleDiskWrite(relativePath);
      });
    }

    const yText = this.doc.getText(`file:${relativePath}`);
    const fullPath = path.join(this.projectDir, relativePath);
    const content = yText.toString();
    const diskContent = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : null;
    if (diskContent === null || normalizeNewlines(diskContent) !== normalizeNewlines(content)) {
      this.writeTextToDisk(relativePath, content);
    }
  }

  scheduleDiskWrite(relativePath) {
    relativePath = toPosix(relativePath);
    if (this.pendingDiskWrites.has(relativePath)) {
      clearTimeout(this.pendingDiskWrites.get(relativePath));
    }
    const timer = setTimeout(() => {
      this.pendingDiskWrites.delete(relativePath);
      const yText = this.doc.getText(`file:${relativePath}`);
      this.writeTextToDisk(relativePath, yText.toString());
    }, 100);
    this.pendingDiskWrites.set(relativePath, timer);
  }

  flushPendingDiskWrites() {
    for (const [relativePath, timer] of this.pendingDiskWrites.entries()) {
      clearTimeout(timer);
      const yText = this.doc.getText(`file:${relativePath}`);
      this.writeTextToDisk(relativePath, yText.toString());
    }
    this.pendingDiskWrites.clear();
  }

  writeTextToDisk(relativePath, content) {
    relativePath = toPosix(relativePath);
    const fullPath = path.join(this.projectDir, relativePath);
    const normalizedContent = normalizeNewlines(content);
    const newHash = sha256(Buffer.from(normalizedContent, 'utf8'));

    // Acquire the write-lock BEFORE reading disk.
    // Without this, there is a race window between the disk-read and disk-write
    // where Chokidar can fire, handleLocalFileWrite() runs, its hash ends up in
    // suppressedDiskWrites, and the user's edit is silently lost when the remote
    // write clobbers it a few milliseconds later.
    this.isWritingDisk.add(relativePath);
    try {
      let diskContent = null;
      if (fs.existsSync(fullPath)) {
        try {
          diskContent = normalizeNewlines(fs.readFileSync(fullPath, 'utf8'));
        } catch {
          diskContent = null;
        }
      }

      if (diskContent !== null && diskContent === normalizedContent) {
        this.knownHashes.set(relativePath, newHash);
        this.diskSnapshots.set(relativePath, normalizedContent);
        return;
      }

      let targetDiskText = normalizedContent;
      const baseText = this.diskSnapshots.get(relativePath);

      // CRITICAL PROTECTION: If disk has unsynced local changes, merge them instead of overwriting!
      if (diskContent !== null && baseText !== undefined && diskContent !== baseText) {
        console.log(`[SyncEngine] Disk has unsynced local changes during remote write: ${relativePath}`);
        try {
          const patches = dmp.patch_make(baseText, diskContent);
          const [mergedText, results] = dmp.patch_apply(patches, normalizedContent);
          const failedCount = results.filter(r => !r).length;
          if (failedCount > 0) {
            console.warn(
              `[SyncEngine] writeTextToDisk: ${failedCount}/${results.length} merge patches failed ` +
              `for ${relativePath}. Remote text used as base; local-only changes may be lost.`
            );
          }
          targetDiskText = mergedText;

          // Propagate merged local additions back to Yjs
          const yText = this.doc.getText(`file:${relativePath}`);
          const currentY = normalizeNewlines(yText.toString());
          if (currentY !== mergedText) {
            const diffs = computeSmartDiffs(dmp, currentY, mergedText);
            this.applyDiffsToYText(yText, diffs);
          }
        } catch (err) {
          console.warn(`[SyncEngine] Error merging local disk changes with remote write:`, err.message);
        }
      }

      const finalHash = sha256(Buffer.from(targetDiskText, 'utf8'));
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      this.suppressedDiskWrites.record(relativePath, finalHash);
      this.knownHashes.set(relativePath, finalHash);
      this.diskSnapshots.set(relativePath, targetDiskText);

      fs.writeFileSync(fullPath, targetDiskText, 'utf8');
      console.log(`[SyncEngine] [Remote -> Disk] Updated: ${relativePath}`);
    } catch (err) {
      console.error(`[SyncEngine] Error writing to disk (${relativePath}):`, err.message);
    } finally {
      this.isWritingDisk.delete(relativePath);
    }
  }

  handleRemoteBinaryWrite(relativePath, item) {
    relativePath = toPosix(relativePath);
    if (!item.data) return;
    const fullPath = path.join(this.projectDir, relativePath);
    const buffer = Buffer.from(item.data, 'base64');
    const newHash = sha256(buffer);

    if (this.knownHashes.get(relativePath) === newHash) return;

    try {
      this.isWritingDisk.add(relativePath);
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      this.suppressedDiskWrites.record(relativePath, newHash);
      this.knownHashes.set(relativePath, newHash);

      fs.writeFileSync(fullPath, buffer);
      console.log(`[SyncEngine] [Remote -> Disk] Saved asset: ${relativePath}`);
    } catch (err) {
      console.error(`[SyncEngine] Error writing asset (${relativePath}):`, err.message);
    } finally {
      this.isWritingDisk.delete(relativePath);
    }
  }

  handleRemoteFileDelete(relativePath) {
    relativePath = toPosix(relativePath);
    const fullPath = path.join(this.projectDir, relativePath);
    this.observedTexts.delete(relativePath);
    this.knownHashes.delete(relativePath);
    this.diskSnapshots.delete(relativePath);

    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
        console.log(`[SyncEngine] [Remote -> Disk] Removed file: ${relativePath}`);
      } catch (err) {
        console.error(`[SyncEngine] Error removing file (${relativePath}):`, err.message);
      }
    }
  }

  connectWebSocket() {
    if (this.isStopping) return;

    const wsUrl = `${this.serverUrl.replace(/\/$/, '')}/${this.roomName}`;
    console.log(`[SyncEngine] Connecting to relay server: ${wsUrl}`);

    try {
      this.ws = new WebSocket(wsUrl, { maxPayload: 200 * 1024 * 1024 });

      this.ws.on('open', () => {
        console.log(`[SyncEngine] Connected successfully to room: ${this.roomName}`);
        this.cleanupConnection = setupConnection(this.ws, this.doc, this.awareness);
      });

      this.ws.on('message', (data) => {
        handleMessage(this.ws, this.doc, this.awareness, data);
      });

      this.ws.on('error', (err) => {
        console.warn(`[SyncEngine] Connection issue: ${err.message}`);
      });

      this.ws.on('close', () => {
        if (this.cleanupConnection) {
          this.cleanupConnection();
          this.cleanupConnection = null;
        }
        if (!this.isStopping) {
          console.log('[SyncEngine] Connection closed. Retrying in 3 seconds...');
          this.reconnectTimeout = setTimeout(() => this.connectWebSocket(), 3000);
        }
      });
    } catch (err) {
      console.error('[SyncEngine] Error creating WebSocket:', err.message);
      if (!this.isStopping) {
        this.reconnectTimeout = setTimeout(() => this.connectWebSocket(), 3000);
      }
    }
  }

  async stop() {
    this.isStopping = true;
    this._yjsListenersInitialized = false;
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    for (const timer of this.pendingUnlinks.values()) {
      clearTimeout(timer);
    }
    this.pendingUnlinks.clear();
    this.flushPendingDiskWrites();

    if (this.watcher) {
      await this.watcher.close();
      this.watcher = null;
    }
    if (this.cleanupConnection) {
      this.cleanupConnection();
      this.cleanupConnection = null;
    }
    if (this.ws) {
      this.ws.terminate();
      this.ws = null;
    }
    this.diskSnapshots.clear();
    this.knownHashes.clear();
    this.suppressedDiskWrites.clear();
    console.log('[SyncEngine] Synchronizer stopped cleanly.');
  }
}
