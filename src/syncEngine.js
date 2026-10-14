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

function toPosix(p) {
  return (p || '').replace(/\\/g, '/');
}

function sha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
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

    // Track hash and suppression to prevent echo loops
    this.knownHashes = new Map(); // relativePath -> hash
    this.suppressedDiskWrites = new Map(); // relativePath -> hash
    this.writeDebounceTimers = new Map(); // relativePath -> timeout
    this.observedTexts = new Set(); // set of tracked relativePaths

    this.watcher = null;
    this.ws = null;
    this.cleanupConnection = null;
    this.reconnectTimeout = null;
    this.isStopping = false;
    this.isPaused = false;
    this.pendingWrites = new Map(); // relativePath -> { type, content, item }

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

    // Bind Yjs remote events
    this.initYjsListeners();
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
    // connect first so we have the remote state before touching disk/doc!
    if (this.serverUrl && !this.isSharedDoc) {
      await this.connectWebSocketAsync();
    }

    // 2. Reconcile local disk files with Yjs doc (never duplicates!)
    this.reconcileDiskAndDoc();

    // 3. Start Chokidar watcher for local disk changes
    this.initWatcher();
  }

  connectWebSocketAsync() {
    return new Promise((resolve) => {
      this.connectWebSocket();
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          setTimeout(resolve, 200);
        }
      };

      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        finish();
      } else if (this.ws) {
        this.ws.once('open', finish);
        setTimeout(finish, 2500);
      } else {
        resolve();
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
        if (item.type === 'text') {
          const yText = this.doc.getText(`file:${relPath}`);
          const content = yText.toString();
          if (content || relPath.endsWith('/.gitkeep') || relPath.endsWith('.gitkeep')) {
            this.writeTextToDisk(relPath, content || '');
          }
        } else if (item.type === 'binary' && item.data) {
          this.handleRemoteBinaryWrite(relPath, item);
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
        if (!this.isIgnored(rel)) this.handleLocalFileDelete(rel);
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

  handleLocalFolderDelete(relativeDirPath) {
    const folderPrefix = relativeDirPath.endsWith('/') ? relativeDirPath : relativeDirPath + '/';
    for (const key of Array.from(this.filesMap.keys())) {
      if (key.startsWith(folderPrefix) || key === relativeDirPath) {
        this.handleLocalFileDelete(key);
      }
    }
  }

  /**
   * Handle changes originating from local disk -> update Yjs
   */
  handleLocalFileWrite(relativePath, emitLog = true) {
    const fullPath = path.join(this.projectDir, relativePath);
    if (!fs.existsSync(fullPath)) return;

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

    const currentHash = sha256(contentBuffer);

    // Check if this disk change was caused by our own remote write suppression
    const suppressedHash = this.suppressedDiskWrites.get(relativePath);
    if (suppressedHash && suppressedHash === currentHash) {
      this.suppressedDiskWrites.delete(relativePath);
      return;
    }

    const lastKnownHash = this.knownHashes.get(relativePath);
    if (lastKnownHash === currentHash) {
      return; // Content is unchanged
    }

    this.knownHashes.set(relativePath, currentHash);

    if (this.isTextFile(relativePath)) {
      const newText = contentBuffer.toString('utf8');
      const yText = this.doc.getText(`file:${relativePath}`);
      const oldText = yText.toString();

      // CRITICAL: If text is already identical, never touch yText to avoid CRDT duplicates!
      if (oldText === newText) {
        if (!this.filesMap.has(relativePath)) {
          this.doc.transact(() => {
            this.filesMap.set(relativePath, {
              path: relativePath,
              type: 'text',
              size: contentBuffer.length,
              updated: Date.now(),
              hash: currentHash
            });
          }, 'local-disk');
        }
        return;
      }

      const diffs = dmp.diff_main(oldText, newText);
      dmp.diff_cleanupSemantic(diffs);

      let index = 0;
      this.doc.transact(() => {
        for (const [op, str] of diffs) {
          if (op === 0) {
            index += str.length;
          } else if (op === -1) {
            yText.delete(index, str.length);
          } else if (op === 1) {
            yText.insert(index, str);
            index += str.length;
          }
        }
        this.filesMap.set(relativePath, {
          path: relativePath,
          type: 'text',
          size: contentBuffer.length,
          updated: Date.now(),
          hash: currentHash
        });
      }, 'local-disk');

      if (emitLog) {
        console.log(`[SyncEngine] [Local -> Remote] Updated: ${relativePath}`);
      }
    } else {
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
    if (this.filesMap.has(relativePath)) {
      this.doc.transact(() => {
        this.filesMap.delete(relativePath);
      }, 'local-disk');
      this.knownHashes.delete(relativePath);
      console.log(`[SyncEngine] [Local -> Remote] Deleted: ${relativePath}`);
    }
  }

  /**
   * Listen to Yjs CRDT changes -> update local disk
   */
  initYjsListeners() {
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
    const isNew = !this.observedTexts.has(relativePath);
    if (isNew) {
      this.observedTexts.add(relativePath);
      const yText = this.doc.getText(`file:${relativePath}`);

      yText.observe((event, transaction) => {
        if (transaction.origin === 'local-disk') return;

        if (this.writeDebounceTimers.has(relativePath)) {
          clearTimeout(this.writeDebounceTimers.get(relativePath));
        }

        const timer = setTimeout(() => {
          this.writeDebounceTimers.delete(relativePath);
          this.writeTextToDisk(relativePath, yText.toString());
        }, 50);

        this.writeDebounceTimers.set(relativePath, timer);
      });
    }

    const yText = this.doc.getText(`file:${relativePath}`);
    const fullPath = path.join(this.projectDir, relativePath);
    const content = yText.toString();
    const diskContent = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : null;
    if (diskContent !== content) {
      this.writeTextToDisk(relativePath, content);
    }
  }

  pause() {
    this.isPaused = true;
  }

  resume() {
    this.isPaused = false;
    if (this.pendingWrites && this.pendingWrites.size > 0) {
      for (const [relPath, op] of this.pendingWrites.entries()) {
        try {
          if (op.type === 'text') {
            this.writeTextToDisk(relPath, op.content);
          } else if (op.type === 'binary') {
            this.handleRemoteBinaryWrite(relPath, op.item);
          } else if (op.type === 'delete') {
            this.handleRemoteFileDelete(relPath);
          }
        } catch (err) {
          console.error(`[SyncEngine] Error flushing pending write (${relPath}):`, err.message);
        }
      }
      this.pendingWrites.clear();
    }
  }

  flushAllFromDoc() {
    for (const [relPath, item] of this.filesMap.entries()) {
      if (this.isIgnored(relPath) || !relPath || relPath.endsWith('/.gitkeep')) continue;
      try {
        if (item.type === 'text') {
          const yText = this.doc.getText(`file:${relPath}`);
          this.writeTextToDisk(relPath, yText.toString());
        } else if (item.type === 'binary' && item.data) {
          this.handleRemoteBinaryWrite(relPath, item);
        }
      } catch (err) {
        console.warn(`[SyncEngine] Notice flushing ${relPath}:`, err.message);
      }
    }
  }

  writeTextToDisk(relativePath, content) {
    if (this.isPaused) {
      this.pendingWrites.set(relativePath, { type: 'text', content });
      return;
    }

    const fullPath = path.join(this.projectDir, relativePath);
    const newHash = sha256(Buffer.from(content, 'utf8'));

    if (fs.existsSync(fullPath)) {
      try {
        const existing = fs.readFileSync(fullPath, 'utf8');
        if (existing === content) {
          this.knownHashes.set(relativePath, newHash);
          return;
        }
      } catch {
        // Continue and try to write
      }
    }

    try {
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      this.suppressedDiskWrites.set(relativePath, newHash);
      this.knownHashes.set(relativePath, newHash);

      fs.writeFileSync(fullPath, content, 'utf8');
      console.log(`[SyncEngine] [Remote -> Disk] Updated: ${relativePath}`);
    } catch (err) {
      console.error(`[SyncEngine] Error writing to disk (${relativePath}):`, err.message);
    }
  }

  handleRemoteBinaryWrite(relativePath, item) {
    if (this.isPaused) {
      this.pendingWrites.set(relativePath, { type: 'binary', item });
      return;
    }

    if (!item.data) return;
    const fullPath = path.join(this.projectDir, relativePath);
    const buffer = Buffer.from(item.data, 'base64');
    const newHash = sha256(buffer);

    if (this.knownHashes.get(relativePath) === newHash) return;

    try {
      const dir = path.dirname(fullPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }

      this.suppressedDiskWrites.set(relativePath, newHash);
      this.knownHashes.set(relativePath, newHash);

      fs.writeFileSync(fullPath, buffer);
      console.log(`[SyncEngine] [Remote -> Disk] Saved asset: ${relativePath}`);
    } catch (err) {
      console.error(`[SyncEngine] Error writing asset (${relativePath}):`, err.message);
    }
  }

  handleRemoteFileDelete(relativePath) {
    if (this.isPaused) {
      this.pendingWrites.set(relativePath, { type: 'delete' });
      return;
    }

    const fullPath = path.join(this.projectDir, relativePath);
    this.observedTexts.delete(relativePath);
    this.knownHashes.delete(relativePath);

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
        // Reconcile local deletions so ghost files from past sessions are not recreated
        setTimeout(() => this.reconcileLocalState(), 400);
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

  reconcileLocalState() {
    if (!this.initialLocalFiles) return;

    this.doc.transact(() => {
      for (const key of Array.from(this.filesMap.keys())) {
        if (!this.initialLocalFiles.has(key)) {
          const fullPath = path.join(this.projectDir, key);
          if (!fs.existsSync(fullPath)) {
            console.log(`[SyncEngine] Removing deleted/stale file from room: ${key}`);
            this.filesMap.delete(key);
            const yText = this.doc.getText(`file:${key}`);
            if (yText && yText.length > 0) {
              yText.delete(0, yText.length);
            }
          }
        }
      }
    }, 'local-disk');
  }

  async stop() {
    this.isStopping = true;
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    for (const timer of this.writeDebounceTimers.values()) clearTimeout(timer);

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
    console.log('[SyncEngine] Synchronizer stopped cleanly.');
  }
}
