#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { Awareness } from 'y-protocols/awareness';
import { DEFAULT_PORT, DEFAULT_HOST } from './constants.js';
import { setupConnection, handleMessage } from './protocol.js';
import { LaTeXCompiler } from './compiler.js';
import { getNetworkInfo } from './networkUtils.js';
import { GitSync } from './gitSync.js';

const compiler = new LaTeXCompiler();

// Room management
class Room {
  constructor(name, dataDir) {
    this.name = name;
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, `${name}.yjs`);
    this.doc = new Y.Doc();
    this.awareness = new Awareness(this.doc);
    this.clients = new Set();
    this.saveTimeout = null;
    this.projectDir = null; // optional bound physical directory
    this.lastCompileResult = null;

    // Load existing document state from disk if exists
    this.loadFromDisk();

    // Debounce save state on document updates
    this.doc.on('update', () => {
      if (this.saveTimeout) clearTimeout(this.saveTimeout);
      this.saveTimeout = setTimeout(() => this.saveToDisk(), 1000);
    });
  }

  loadFromDisk() {
    if (fs.existsSync(this.filePath)) {
      try {
        const update = fs.readFileSync(this.filePath);
        Y.applyUpdate(this.doc, update);
        console.log(`[Server] Restored room '${this.name}' from storage (${update.length} bytes).`);
      } catch (err) {
        console.warn(`[Server] Failed to load saved state for room '${this.name}':`, err.message);
      }
    }
  }

  saveToDisk() {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
      }
      const state = Y.encodeStateAsUpdate(this.doc);
      fs.writeFileSync(this.filePath, Buffer.from(state));
    } catch (err) {
      console.error(`[Server] Error saving room state to disk:`, err.message);
    }
  }

  addClient(ws) {
    this.clients.add(ws);
    ws.on('error', (err) => {
      console.warn(`[Server] Room '${this.name}' client WebSocket error:`, err.message);
    });
    const controlledIds = new Set();

    const awarenessTracker = ({ added, updated }, origin) => {
      if (origin === ws) {
        for (const id of added.concat(updated)) {
          controlledIds.add(id);
        }
      }
    };
    if (this.awareness) {
      this.awareness.on('update', awarenessTracker);
    }

    const cleanup = setupConnection(ws, this.doc, this.awareness);

    ws.on('message', (message) => {
      handleMessage(ws, this.doc, this.awareness, message);
    });

    ws.on('close', () => {
      this.clients.delete(ws);
      if (this.awareness) {
        this.awareness.off('update', awarenessTracker);
        if (controlledIds.size > 0) {
          awarenessProtocol.removeAwarenessStates(this.awareness, Array.from(controlledIds), null);
        }
      }
      cleanup();
    });
  }
}

import os from 'node:os';

// Server factory / runner
export function createServer(options = {}) {
  const port = options.port || Number(process.env.PORT) || DEFAULT_PORT;
  const host = options.host || process.env.HOST || DEFAULT_HOST;
  const dataDir = path.resolve(options.dataDir || path.join(os.homedir(), '.texsync-server'));

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '50mb' }));

  // Serve Overleaf simulator web UI with cache busting headers
  const publicDir = path.resolve(import.meta.dirname, '../public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html') || filePath.endsWith('.js') || filePath.endsWith('.css')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      }
    }));
  }

  const rooms = new Map();

  function getOrCreateRoom(roomName) {
    const cleanName = encodeURIComponent(roomName || 'default');
    if (!rooms.has(cleanName)) {
      const room = new Room(cleanName, dataDir);
      if (options.projectDir) {
        room.projectDir = path.resolve(options.projectDir);
      }
      rooms.set(cleanName, room);
    }
    return rooms.get(cleanName);
  }

  // Bind a physical directory to a room (used when running all-in-one or daemon)
  app.post('/api/link-dir', (req, res) => {
    const { roomName, projectDir } = req.body;
    if (roomName && projectDir) {
      const room = getOrCreateRoom(roomName);
      room.projectDir = path.resolve(projectDir);
      console.log(`[Server] Room '${roomName}' linked to physical directory: ${room.projectDir}`);
      return res.json({ success: true, projectDir: room.projectDir });
    }
    res.status(400).json({ error: 'roomName and projectDir are required' });
  });

  // Trigger LaTeX compilation directly in project directory with concurrency lock
  app.post('/api/compile/:roomName', async (req, res) => {
    const roomName = req.params.roomName;
    const room = getOrCreateRoom(roomName);

    let compileDir = room.projectDir;

    // If no physical directory bound to server, create workspace folder
    if (!compileDir || !fs.existsSync(compileDir)) {
      compileDir = path.join(dataDir, `workspace_${room.name}`);
      if (!fs.existsSync(compileDir)) {
        fs.mkdirSync(compileDir, { recursive: true });
      }
    }

    const mainFile = req.body?.mainFile || room.mainFile || null;
    const engine = req.body?.engine || room.compilerEngine || 'latexmk';

    if (mainFile) room.mainFile = mainFile;
    if (engine) room.compilerEngine = engine;

    // If a compilation is already in flight for this room, await it
    if (room.currentCompilePromise) {
      try {
        const sharedResult = await room.currentCompilePromise;
        const hasPdf = (sharedResult.pdfPath && fs.existsSync(sharedResult.pdfPath)) || sharedResult.success;
        const pdfFileParam = sharedResult.pdfRelativePath ? `&file=${encodeURIComponent(sharedResult.pdfRelativePath)}` : '';
        return res.json({
          success: sharedResult.success,
          compiledFile: sharedResult.compiledFile,
          pdfLocation: sharedResult.pdfRelativePath,
          durationMs: sharedResult.durationMs,
          errors: sharedResult.errors,
          warnings: sharedResult.warnings,
          logs: sharedResult.logs,
          pdfUrl: hasPdf ? `/api/pdf/${encodeURIComponent(roomName)}?t=${Date.now()}${pdfFileParam}` : null
        });
      } catch {}
    }

    const compileTask = (async () => {
      // 1. Ensure all latest in-memory files from room.doc are flushed to disk in compileDir
      if (room.syncEngine && typeof room.syncEngine.flushPendingDiskWrites === 'function') {
        room.syncEngine.flushPendingDiskWrites();
      }

      const filesMap = room.doc.getMap('files');
      for (const [relPath, meta] of filesMap.entries()) {
        if (!relPath || relPath.endsWith('/.gitkeep')) continue;
        const dest = path.join(compileDir, relPath);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        if (meta.type === 'text') {
          const yText = room.doc.getText(`file:${relPath}`);
          const textContent = yText.toString();
          const normContent = (textContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          let needWrite = true;
          if (fs.existsSync(dest)) {
            try {
              const existingNorm = (fs.readFileSync(dest, 'utf8') || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
              if (existingNorm === normContent) needWrite = false;
            } catch {}
          }
          if (needWrite) {
            const hash = crypto.createHash('sha256').update(Buffer.from(normContent, 'utf8')).digest('hex');
            if (room.syncEngine) {
              room.syncEngine.suppressedDiskWrites.set(relPath, hash);
              room.syncEngine.knownHashes.set(relPath, hash);
            }
            fs.writeFileSync(dest, normContent, 'utf8');
          }
        } else if (meta.data) {
          const buf = Buffer.from(meta.data, 'base64');
          if (!fs.existsSync(dest)) {
            if (room.syncEngine) {
              const hash = crypto.createHash('sha256').update(buf).digest('hex');
              room.syncEngine.suppressedDiskWrites.set(relPath, hash);
              room.syncEngine.knownHashes.set(relPath, hash);
            }
            fs.writeFileSync(dest, buf);
          }
        }
      }

      // 2. Compile directly in compileDir so all folder paths, parent references, and auxiliary files resolve natively
      const result = await compiler.compile(compileDir, mainFile, engine);
      room.lastCompileResult = result;
      return result;
    })();

    room.currentCompilePromise = compileTask;

    try {
      const result = await compileTask;
      const hasPdf = (result.pdfPath && fs.existsSync(result.pdfPath)) || result.success;
      const pdfFileParam = result.pdfRelativePath ? `&file=${encodeURIComponent(result.pdfRelativePath)}` : '';
      res.json({
        success: result.success,
        compiledFile: result.compiledFile,
        pdfLocation: result.pdfRelativePath,
        durationMs: result.durationMs,
        errors: result.errors,
        warnings: result.warnings,
        logs: result.logs,
        pdfUrl: hasPdf ? `/api/pdf/${encodeURIComponent(roomName)}?t=${Date.now()}${pdfFileParam}` : null
      });
    } catch (err) {
      res.status(500).json({
        success: false,
        errors: [{ line: null, message: err.message, file: mainFile || 'main.tex' }],
        warnings: [],
        logs: err.stack || err.message,
        pdfUrl: null
      });
    } finally {
      room.currentCompilePromise = null;
    }
  });

  // Clean auxiliary build files
  app.post('/api/clean/:roomName', (req, res) => {
    const room = getOrCreateRoom(req.params.roomName);
    const compileDir = room.projectDir || path.join(dataDir, `workspace_${room.name}`);
    if (compileDir && fs.existsSync(compileDir)) {
      compiler.cleanAuxFiles(compileDir);
      return res.json({ success: true, message: 'File ausiliari e cartella build eliminati.' });
    }
    res.json({ success: false, message: 'Cartella di compilazione non trovata.' });
  });

  // Serve the compiled PDF
  app.get('/api/pdf/:roomName', (req, res) => {
    const room = getOrCreateRoom(req.params.roomName);
    const compileDir = room.projectDir || path.join(dataDir, `workspace_${room.name}`);

    const requestedFile = req.query.file ? decodeURIComponent(req.query.file) : null;
    let targetFile = requestedFile || room.lastCompileResult?.compiledFile || room.mainFile || 'main.tex';
    const pdfBase = path.basename(targetFile).replace(/\.tex$/i, '.pdf');
    const targetDir = path.dirname(targetFile);

    // Look in the exact directory where the .tex file is located first
    let targetPdf = null;
    if (requestedFile) {
      const explicitPdf = path.join(compileDir, requestedFile.replace(/\.tex$/i, '.pdf'));
      const explicitBuildPdf = path.join(compileDir, path.dirname(requestedFile), 'build', pdfBase);
      if (fs.existsSync(explicitPdf)) {
        targetPdf = explicitPdf;
      } else if (fs.existsSync(explicitBuildPdf)) {
        targetPdf = explicitBuildPdf;
      }
    }
    if (!targetPdf && room.lastCompileResult?.pdfPath && fs.existsSync(room.lastCompileResult.pdfPath)) {
      if (!requestedFile || path.basename(room.lastCompileResult.pdfPath).toLowerCase() === pdfBase.toLowerCase()) {
        targetPdf = room.lastCompileResult.pdfPath;
      }
    }
    if (!targetPdf) {
      const fileDirPdf = path.join(compileDir, targetDir, pdfBase);
      const rootPdf = path.join(compileDir, pdfBase);
      const buildPdf = path.join(compileDir, targetDir, 'build', pdfBase);
      const generalBuildPdf = path.join(compileDir, 'build', pdfBase);

      if (fs.existsSync(fileDirPdf)) {
        targetPdf = fileDirPdf;
      } else if (fs.existsSync(buildPdf)) {
        targetPdf = buildPdf;
      } else if (fs.existsSync(rootPdf)) {
        targetPdf = rootPdf;
      } else if (fs.existsSync(generalBuildPdf)) {
        targetPdf = generalBuildPdf;
      } else if (fs.existsSync(path.join(compileDir, 'build'))) {
        try {
          const buildPdfs = fs.readdirSync(path.join(compileDir, 'build')).filter(f => f.endsWith('.pdf'));
          if (buildPdfs.length > 0) {
            targetPdf = path.join(compileDir, 'build', buildPdfs[0]);
          }
        } catch {}
      }
    }

    if (targetPdf && fs.existsSync(targetPdf)) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${pdfBase}"`);
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      fs.createReadStream(targetPdf).pipe(res);
    } else {
      res.status(404).json({ error: 'PDF non ancora compilato. Premi su Compila.' });
    }
  });

  // Serve any file or image asset directly from the room workspace or Yjs doc
  app.get(/^\/api\/file\/([^\/]+)\/(.+)$/, (req, res) => {
    const rawRoomName = req.params[0];
    const rawFilePath = req.params[1];
    const roomName = decodeURIComponent(rawRoomName);
    const filePath = decodeURIComponent(rawFilePath);
    const room = rooms.get(roomName) || rooms.get(rawRoomName) || getOrCreateRoom(roomName);
    const cleanPath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, '').replace(/^[\\\/]+/, '');
    const forwardPath = cleanPath.replace(/\\/g, '/');

    const targetDirs = [
      room.projectDir,
      path.join(dataDir, `workspace_${room.name}`),
      path.join(dataDir, `workspace_${encodeURIComponent(roomName)}`),
      path.join(dataDir, `workspace_${roomName}`)
    ].filter(Boolean);

    for (const tDir of targetDirs) {
      const fullPath = path.join(tDir, cleanPath);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        return res.sendFile(path.resolve(fullPath), { dotfiles: 'allow' });
      }
    }

    // Check filesMap in memory (try normalized, forward-slashed, and raw paths)
    const filesMap = room.doc.getMap('files');
    const fileEntry = filesMap.get(cleanPath) || filesMap.get(forwardPath) || filesMap.get(filePath);
    if (fileEntry && fileEntry.data) {
      const buffer = Buffer.from(fileEntry.data, 'base64');
      const ext = path.extname(cleanPath).toLowerCase();
      const mimeTypes = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.gif': 'image/gif',
        '.svg': 'image/svg+xml',
        '.webp': 'image/webp',
        '.bmp': 'image/bmp',
        '.pdf': 'application/pdf'
      };
      res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
      return res.send(buffer);
    }

    res.status(404).json({ error: 'File non trovato' });
  });

  // Network and Tailscale discovery
  app.get('/api/network-info', (req, res) => {
    res.json(getNetworkInfo(port));
  });

  // File upload directly into the room (supports pasted images and file drops)
  app.post('/api/upload/:roomName', (req, res) => {
    const room = getOrCreateRoom(req.params.roomName);
    const { filename, base64, isText, content } = req.body;
    if (!filename) return res.status(400).json({ error: 'Filename is required' });

    const cleanPath = filename.replace(/\\/g, '/').replace(/^\/+/, '');
    const filesMap = room.doc.getMap('files');

    const cleanBase64 = (base64 || '').includes(',') ? (base64 || '').split(',').pop() : (base64 || '');
    const buffer = isText ? null : Buffer.from(cleanBase64, 'base64');

    room.doc.transact(() => {
      if (isText) {
        const normContent = (content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        filesMap.set(cleanPath, {
          path: cleanPath,
          type: 'text',
          size: Buffer.byteLength(normContent, 'utf8'),
          updated: Date.now()
        });
        const yText = room.doc.getText(`file:${cleanPath}`);
        yText.delete(0, yText.length);
        yText.insert(0, normContent);
      } else {
        filesMap.set(cleanPath, {
          path: cleanPath,
          type: 'binary',
          size: buffer ? buffer.length : 0,
          updated: Date.now(),
          data: cleanBase64
        });
      }
    }, 'web-upload');

    // Immediately persist to physical projectDir and workspace folder
    const targetDirs = [room.projectDir, path.join(dataDir, `workspace_${room.name}`)].filter(Boolean);
    for (const tDir of targetDirs) {
      try {
        const targetPath = path.join(tDir, cleanPath);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        if (isText) {
          const normContent = (content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          if (room.syncEngine && tDir === room.projectDir) {
            const hash = crypto.createHash('sha256').update(Buffer.from(normContent, 'utf8')).digest('hex');
            room.syncEngine.suppressedDiskWrites.set(cleanPath, hash);
            room.syncEngine.knownHashes.set(cleanPath, hash);
          }
          fs.writeFileSync(targetPath, normContent, 'utf8');
        } else if (buffer && buffer.length > 0) {
          if (room.syncEngine && tDir === room.projectDir) {
            const hash = crypto.createHash('sha256').update(buffer).digest('hex');
            room.syncEngine.suppressedDiskWrites.set(cleanPath, hash);
            room.syncEngine.knownHashes.set(cleanPath, hash);
          }
          fs.writeFileSync(targetPath, buffer);
        }
      } catch (err) {
        console.warn(`[Server] Could not write uploaded file to ${tDir}:`, err.message);
      }
    }

    res.json({ success: true, path: cleanPath });
  });

  // Delete file or folder and propagate to filesystem and Yjs doc
  app.post('/api/file-delete/:roomName', (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const { path: rawPath } = req.body || {};
      if (!rawPath) return res.status(400).json({ error: 'Path is required' });

      const cleanPath = path.normalize(rawPath).replace(/^(\.\.[\/\\])+/, '').replace(/^[\\\/]+/, '').replace(/\\/g, '/');
      const filesMap = room.doc.getMap('files');

      // Cancel pending disk writes and clear hashes if syncEngine is active
      if (room.syncEngine) {
        if (room.syncEngine.pendingDiskWrites.has(cleanPath)) {
          clearTimeout(room.syncEngine.pendingDiskWrites.get(cleanPath));
          room.syncEngine.pendingDiskWrites.delete(cleanPath);
        }
        if (room.syncEngine.pendingUnlinks.has(cleanPath)) {
          clearTimeout(room.syncEngine.pendingUnlinks.get(cleanPath));
          room.syncEngine.pendingUnlinks.delete(cleanPath);
        }
        room.syncEngine.knownHashes.delete(cleanPath);
        if (room.syncEngine.diskSnapshots) {
          room.syncEngine.diskSnapshots.delete(cleanPath);
        }

        const folderPrefix = cleanPath + '/';
        for (const k of Array.from(room.syncEngine.pendingDiskWrites.keys())) {
          if (k.startsWith(folderPrefix)) {
            clearTimeout(room.syncEngine.pendingDiskWrites.get(k));
            room.syncEngine.pendingDiskWrites.delete(k);
          }
        }
        for (const k of Array.from(room.syncEngine.pendingUnlinks.keys())) {
          if (k.startsWith(folderPrefix)) {
            clearTimeout(room.syncEngine.pendingUnlinks.get(k));
            room.syncEngine.pendingUnlinks.delete(k);
          }
        }
        for (const k of Array.from(room.syncEngine.knownHashes.keys())) {
          if (k.startsWith(folderPrefix)) {
            room.syncEngine.knownHashes.delete(k);
            if (room.syncEngine.diskSnapshots) {
              room.syncEngine.diskSnapshots.delete(k);
            }
          }
        }
      }

      // 1. Delete from Yjs doc
      room.doc.transact(() => {
        // Direct file match
        if (filesMap.has(cleanPath)) {
          filesMap.delete(cleanPath);
          const yText = room.doc.getText(`file:${cleanPath}`);
          if (yText.length > 0) yText.delete(0, yText.length);
        }
        // Folder prefix match
        const folderPrefix = cleanPath + '/';
        for (const k of Array.from(filesMap.keys())) {
          if (k.startsWith(folderPrefix)) {
            filesMap.delete(k);
            const yt = room.doc.getText(`file:${k}`);
            if (yt.length > 0) yt.delete(0, yt.length);
          }
        }
      }, 'server-file-delete');

      // 2. Propagate to physical filesystem
      const targetDirs = [room.projectDir, path.join(dataDir, `workspace_${room.name}`)].filter(Boolean);
      for (const tDir of targetDirs) {
        try {
          const targetPath = path.join(tDir, cleanPath);
          if (fs.existsSync(targetPath)) {
            const stat = fs.statSync(targetPath);
            if (stat.isDirectory()) {
              fs.rmSync(targetPath, { recursive: true, force: true });
            } else {
              fs.unlinkSync(targetPath);
            }
          }
        } catch (err) {
          console.warn(`[Server] Error removing file on disk (${tDir}/${cleanPath}):`, err.message);
        }
      }

      res.json({ success: true, path: cleanPath });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Rename or move file / folder and propagate to filesystem and Yjs doc
  app.post('/api/file-rename/:roomName', (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const { oldPath: rawOld, newPath: rawNew } = req.body || {};
      if (!rawOld || !rawNew) return res.status(400).json({ error: 'oldPath and newPath are required' });

      const cleanOld = path.normalize(rawOld).replace(/^(\.\.[\/\\])+/, '').replace(/^[\\\/]+/, '').replace(/\\/g, '/');
      const cleanNew = path.normalize(rawNew).replace(/^(\.\.[\/\\])+/, '').replace(/^[\\\/]+/, '').replace(/\\/g, '/');

      if (cleanOld === cleanNew) {
        return res.json({ success: true, oldPath: cleanOld, newPath: cleanNew });
      }

      if (room.syncEngine && typeof room.syncEngine.flushPendingDiskWrites === 'function') {
        room.syncEngine.flushPendingDiskWrites();
      }

      const filesMap = room.doc.getMap('files');

      // Collect all affected files
      const renamedItems = [];
      if (filesMap.has(cleanOld)) {
        renamedItems.push({ oldKey: cleanOld, newKey: cleanNew });
      }
      const folderPrefix = cleanOld + '/';
      for (const k of Array.from(filesMap.keys())) {
        if (k.startsWith(folderPrefix)) {
          const suffix = k.slice(folderPrefix.length);
          renamedItems.push({ oldKey: k, newKey: `${cleanNew}/${suffix}` });
        }
      }

      // 1. Update in Yjs doc
      room.doc.transact(() => {
        for (const { oldKey, newKey } of renamedItems) {
          const oldMeta = filesMap.get(oldKey) || {};
          if (oldMeta.type === 'text') {
            const oldYText = room.doc.getText(`file:${oldKey}`);
            const textContent = oldYText.toString();
            const newYText = room.doc.getText(`file:${newKey}`);
            newYText.delete(0, newYText.length);
            newYText.insert(0, textContent);
            oldYText.delete(0, oldYText.length);

            filesMap.set(newKey, {
              ...oldMeta,
              path: newKey,
              size: Buffer.byteLength(textContent, 'utf8'),
              updated: Date.now()
            });

            if (room.syncEngine) {
              const norm = (textContent || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
              const hash = crypto.createHash('sha256').update(Buffer.from(norm, 'utf8')).digest('hex');
              room.syncEngine.suppressedDiskWrites.record(newKey, hash);
              room.syncEngine.knownHashes.set(newKey, hash);
              room.syncEngine.knownHashes.delete(oldKey);
              if (room.syncEngine.diskSnapshots) {
                room.syncEngine.diskSnapshots.set(newKey, norm);
                room.syncEngine.diskSnapshots.delete(oldKey);
              }
              if (room.syncEngine.pendingDiskWrites.has(oldKey)) {
                clearTimeout(room.syncEngine.pendingDiskWrites.get(oldKey));
                room.syncEngine.pendingDiskWrites.delete(oldKey);
              }
              if (room.syncEngine.pendingUnlinks.has(oldKey)) {
                clearTimeout(room.syncEngine.pendingUnlinks.get(oldKey));
                room.syncEngine.pendingUnlinks.delete(oldKey);
              }
            }
          } else {
            filesMap.set(newKey, {
              ...oldMeta,
              path: newKey,
              updated: Date.now()
            });

            if (room.syncEngine) {
              if (oldMeta.data) {
                const buf = Buffer.from(oldMeta.data, 'base64');
                const hash = crypto.createHash('sha256').update(buf).digest('hex');
                room.syncEngine.suppressedDiskWrites.record(newKey, hash);
                room.syncEngine.knownHashes.set(newKey, hash);
              }
              room.syncEngine.knownHashes.delete(oldKey);
            }
          }
          filesMap.delete(oldKey);
        }
      }, 'server-file-rename');

      // Update mainFile pointer if mainFile was renamed
      if (room.mainFile === cleanOld) {
        room.mainFile = cleanNew;
      }

      // 2. Propagate to physical filesystem
      const targetDirs = [room.projectDir, path.join(dataDir, `workspace_${room.name}`)].filter(Boolean);
      for (const tDir of targetDirs) {
        try {
          const absOld = path.join(tDir, cleanOld);
          const absNew = path.join(tDir, cleanNew);

          if (fs.existsSync(absOld)) {
            fs.mkdirSync(path.dirname(absNew), { recursive: true });
            fs.renameSync(absOld, absNew);
          }
        } catch (err) {
          console.warn(`[Server] Error renaming file on disk (${tDir}):`, err.message);
        }
      }

      res.json({ success: true, oldPath: cleanOld, newPath: cleanNew });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // API Endpoints
  app.get('/api/status', (req, res) => {
    const roomsInfo = [];
    for (const [name, room] of rooms.entries()) {
      roomsInfo.push({
        room: name,
        activeClients: room.clients.size,
        filesCount: room.doc.getMap('files').size,
        hasPdf: !!(room.lastCompileResult?.pdfPath && fs.existsSync(room.lastCompileResult.pdfPath))
      });
    }
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      rooms: roomsInfo
    });
  });

  app.get('/api/room/:roomName/files', (req, res) => {
    const room = getOrCreateRoom(req.params.roomName);
    const filesMap = room.doc.getMap('files');
    const result = [];
    for (const [filePath, metadata] of filesMap.entries()) {
      result.push({
        path: filePath,
        type: metadata.type,
        size: metadata.size,
        updated: metadata.updated
      });
    }
    res.json({ room: room.name, files: result });
  });

  // Git / GitHub Integration
  app.get('/api/git/status/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      const status = await git.getStatus();
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/git/pull/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      const result = await git.pull();
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.post('/api/git/push/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      const result = await git.push();
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // Clean auxiliary files & compiler build directory
  app.post('/api/clean-cache/:roomName', (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve(dataDir, `workspace_${room.name}`);
      const buildDir = path.join(targetDir, 'build');
      if (fs.existsSync(buildDir)) {
        fs.rmSync(buildDir, { recursive: true, force: true });
      }
      const junkExts = ['.aux', '.log', '.out', '.fls', '.fdb_latexmk', '.synctex.gz', '.synctex', '.bbl', '.blg', '.toc', '.nav', '.snm'];
      try {
        const files = fs.readdirSync(targetDir);
        for (const f of files) {
          const ext = path.extname(f).toLowerCase();
          if (junkExts.includes(ext)) {
            fs.unlinkSync(path.join(targetDir, f));
          }
        }
      } catch {}
      res.json({ success: true, message: 'Cartella build e file ausiliari puliti con successo.' });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.post('/api/git/commit-push/:roomName', async (req, res) => {
    try {
      const { message } = req.body || {};
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      const result = await git.commitAndPush(message);
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.post('/api/git/set-remote/:roomName', async (req, res) => {
    try {
      const { remoteUrl } = req.body || {};
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      const result = await git.setRemote(remoteUrl);
      res.json(result);
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  app.post('/api/git/init/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const targetDir = room.projectDir || path.resolve('.');
      const git = new GitSync(targetDir);
      await git.initRepoIfMissing();
      const status = await git.getStatus();
      res.json({ success: true, status });
    } catch (err) {
      res.status(500).json({ success: false, message: err.message });
    }
  });

  // ================= Version History & Snapshot API =================
  function getSnapshotsFile(roomName) {
    const clean = encodeURIComponent(roomName || 'default');
    return path.join(dataDir, `snapshots_${clean}.json`);
  }

  function readSnapshots(roomName) {
    const file = getSnapshotsFile(roomName);
    if (!fs.existsSync(file)) return [];
    try {
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      return [];
    }
  }

  function writeSnapshots(roomName, list) {
    const file = getSnapshotsFile(roomName);
    fs.writeFileSync(file, JSON.stringify(list, null, 2), 'utf8');
  }

  // List all snapshots for a room
  app.get('/api/snapshots/:roomName', (req, res) => {
    try {
      const list = readSnapshots(req.params.roomName);
      const summaries = list.map(s => ({
        id: s.id,
        name: s.name,
        timestamp: s.timestamp,
        author: s.author,
        description: s.description,
        filesCount: s.filesCount || (s.files ? s.files.length : 0)
      })).sort((a, b) => b.timestamp - a.timestamp);
      res.json({ success: true, snapshots: summaries });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Create a new snapshot
  app.post('/api/snapshots/:roomName', async (req, res) => {
    try {
      const { name, author, description } = req.body || {};
      const room = getOrCreateRoom(req.params.roomName);
      const filesMap = room.doc.getMap('files');
      const targetDir = room.projectDir || path.join(dataDir, `workspace_${room.name}`);

      // Scan targetDir to ensure any physical files on disk are captured
      if (targetDir && fs.existsSync(targetDir)) {
        const scanDir = (dir, base = '') => {
          const items = fs.readdirSync(dir, { withFileTypes: true });
          for (const item of items) {
            const rel = path.join(base, item.name).replace(/\\/g, '/');
            if (item.isDirectory()) {
              if (item.name !== 'node_modules' && item.name !== '.git' && item.name !== 'build') {
                scanDir(path.join(dir, item.name), rel);
              }
            } else if (item.isFile()) {
              if (!filesMap.has(rel)) {
                const ext = path.extname(rel).toLowerCase();
                const isBin = ['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.bmp', '.pdf'].includes(ext);
                if (isBin) {
                  filesMap.set(rel, { path: rel, type: 'binary', size: fs.statSync(path.join(dir, item.name)).size, updated: Date.now() });
                } else {
                  const rawTxt = fs.readFileSync(path.join(dir, item.name), 'utf8');
                  const txt = (rawTxt || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
                  filesMap.set(rel, { path: rel, type: 'text', size: Buffer.byteLength(txt, 'utf8'), updated: Date.now() });
                  const yt = room.doc.getText(`file:${rel}`);
                  yt.delete(0, yt.length);
                  yt.insert(0, txt);
                }
              }
            }
          }
        };
        try { scanDir(targetDir); } catch {}
      }

      const filesObj = [];
      for (const [filePath, metadata] of filesMap.entries()) {
        if (metadata.type === 'text') {
          const yText = room.doc.getText(`file:${filePath}`);
          let content = yText.toString();
          if (!content && targetDir && fs.existsSync(path.join(targetDir, filePath))) {
            try { content = fs.readFileSync(path.join(targetDir, filePath), 'utf8'); } catch {}
          }
          filesObj.push({
            path: filePath,
            type: 'text',
            content
          });
        } else {
          filesObj.push({
            path: filePath,
            type: 'binary',
            data: metadata.data || null,
            size: metadata.size || 0
          });
        }
      }

      const snapName = (name && name.trim()) ? name.trim() : `Snapshot del ${new Date().toLocaleString('it-IT')}`;
      const newSnap = {
        id: 'snap_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
        name: snapName,
        author: (author && author.trim()) ? author.trim() : 'Utente',
        description: (description && description.trim()) ? description.trim() : '',
        timestamp: Date.now(),
        filesCount: filesObj.length,
        files: filesObj
      };

      const existing = readSnapshots(req.params.roomName);
      existing.unshift(newSnap);
      writeSnapshots(req.params.roomName, existing);

      res.json({
        success: true,
        snapshot: {
          id: newSnap.id,
          name: newSnap.name,
          timestamp: newSnap.timestamp,
          author: newSnap.author,
          description: newSnap.description,
          filesCount: newSnap.filesCount
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Get single snapshot details
  app.get('/api/snapshots/:roomName/:id', (req, res) => {
    try {
      const list = readSnapshots(req.params.roomName);
      const snap = list.find(s => s.id === req.params.id);
      if (!snap) return res.status(404).json({ success: false, error: 'Snapshot non trovato' });
      res.json({ success: true, snapshot: snap });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Restore snapshot
  app.post('/api/snapshots/:roomName/:id/restore', (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const list = readSnapshots(req.params.roomName);
      const snap = list.find(s => s.id === req.params.id);
      if (!snap) return res.status(404).json({ success: false, error: 'Snapshot non trovato' });

      const filesMap = room.doc.getMap('files');
      const targetDirs = [room.projectDir, path.join(dataDir, `workspace_${room.name}`)].filter(Boolean);

      room.doc.transact(() => {
        for (const fileItem of snap.files || []) {
          if (fileItem.type === 'text') {
            const normContent = (fileItem.content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            filesMap.set(fileItem.path, {
              path: fileItem.path,
              type: 'text',
              size: Buffer.byteLength(normContent, 'utf8'),
              updated: Date.now()
            });
            const yText = room.doc.getText(`file:${fileItem.path}`);
            yText.delete(0, yText.length);
            yText.insert(0, normContent);
          } else {
            filesMap.set(fileItem.path, {
              path: fileItem.path,
              type: 'binary',
              size: fileItem.size || 0,
              updated: Date.now(),
              data: fileItem.data || null
            });
          }
        }
      }, 'restore-snapshot');

      // Write files to target directories
      for (const tDir of targetDirs) {
        for (const fileItem of snap.files || []) {
          try {
            const dest = path.join(tDir, fileItem.path);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            if (fileItem.type === 'text') {
              const norm = (fileItem.content || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
              if (room.syncEngine && tDir === room.projectDir) {
                const hash = crypto.createHash('sha256').update(Buffer.from(norm, 'utf8')).digest('hex');
                room.syncEngine.suppressedDiskWrites.record(fileItem.path, hash);
                room.syncEngine.knownHashes.set(fileItem.path, hash);
                // Update diskSnapshots so that subsequent 3-way merges use the
                // restored content as base — without this, the first post-restore
                // edit would compute diffs against the stale pre-restore snapshot.
                if (room.syncEngine.diskSnapshots) {
                  room.syncEngine.diskSnapshots.set(fileItem.path, norm);
                }
              }
              fs.writeFileSync(dest, norm, 'utf8');
            } else if (fileItem.data) {
              const buf = Buffer.from(fileItem.data, 'base64');
              if (room.syncEngine && tDir === room.projectDir) {
                const hash = crypto.createHash('sha256').update(buf).digest('hex');
                room.syncEngine.suppressedDiskWrites.set(fileItem.path, hash);
                room.syncEngine.knownHashes.set(fileItem.path, hash);
              }
              fs.writeFileSync(dest, buf);
            }
          } catch (writeErr) {
            console.warn(`[Snapshot] Could not write restored file to ${tDir}:`, writeErr.message);
          }
        }
      }

      res.json({
        success: true,
        message: `Snapshot "${snap.name}" ripristinato con successo (${snap.filesCount || snap.files.length} file).`
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Delete snapshot
  app.delete('/api/snapshots/:roomName/:id', (req, res) => {
    try {
      const list = readSnapshots(req.params.roomName);
      const filtered = list.filter(s => s.id !== req.params.id);
      writeSnapshots(req.params.roomName, filtered);
      res.json({ success: true, message: 'Snapshot eliminato' });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // Helper to resolve raw file path from SyncTeX output to project-relative path
  function resolveSyncTexFile(rawFile, targetDir, buildDir, pdfDir) {
    if (!rawFile) return null;
    let clean = rawFile.trim().replace(/\\/g, '/');
    const normalizedTarget = path.resolve(targetDir).replace(/\\/g, '/');

    // 1. Direct match with targetDir prefix
    if (clean.toLowerCase().startsWith(normalizedTarget.toLowerCase())) {
      return clean.slice(normalizedTarget.length).replace(/^\/+/, '');
    }

    // 2. Try resolving as relative from targetDir, pdfDir, buildDir
    const candidates = [
      path.resolve(targetDir, clean),
      pdfDir ? path.resolve(pdfDir, clean) : null,
      buildDir ? path.resolve(buildDir, clean) : null
    ].filter(Boolean);

    for (const cand of candidates) {
      if (fs.existsSync(cand)) {
        return path.relative(targetDir, cand).replace(/\\/g, '/').replace(/^\/+/, '');
      }
    }

    return clean.replace(/^\.\//, '').replace(/^\/+/, '');
  }

  // SyncTeX Backward Search (PDF Coordinates -> Source LaTeX File & Line)
  app.post('/api/synctex/backward/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const { page, x, y } = req.body || {};
      const targetDir = room.projectDir || path.resolve(dataDir, `workspace_${room.name}`);

      // Locate PDF file
      let pdfPath = room.lastCompileResult?.pdfPath;
      if (!pdfPath || !fs.existsSync(pdfPath)) {
        const buildDir = path.join(targetDir, 'build');
        if (fs.existsSync(buildDir)) {
          const files = fs.readdirSync(buildDir).filter(f => f.endsWith('.pdf'));
          if (files.length > 0) pdfPath = path.join(buildDir, files[0]);
        }
      }

      if (!pdfPath || !fs.existsSync(pdfPath)) {
        return res.status(404).json({ success: false, message: 'PDF non trovato. Compila prima il progetto.' });
      }

      const buildDir = path.dirname(pdfPath);
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const synctexArg = `${pageNum}:${Math.round(x)}:${Math.round(y)}:${pdfPath}`;

      const { execFile } = await import('node:child_process');
      execFile('synctex', ['edit', '-o', synctexArg, '-d', buildDir], { cwd: targetDir }, (err, stdout, stderr) => {
        const output = stdout || stderr || '';
        const inputMatch = output.match(/Input:(.+)/i);
        const lineMatch = output.match(/Line:(\d+)/i);
        const columnMatch = output.match(/Column:(-?\d+)/i);

        if (!inputMatch || !lineMatch) {
          return res.json({ success: false, message: 'Nessun punto di sincronizzazione trovato per questa posizione.' });
        }

        const rawFile = inputMatch[1];
        const relFile = resolveSyncTexFile(rawFile, targetDir, buildDir, path.dirname(pdfPath));

        res.json({
          success: true,
          file: relFile,
          rawFile: rawFile.trim(),
          line: parseInt(lineMatch[1], 10),
          column: columnMatch ? Math.max(1, parseInt(columnMatch[1], 10)) : 1
        });
      });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Errore SyncTeX: ' + err.message });
    }
  });

  // SyncTeX Forward Search (Source File & Line/Column -> PDF Page & Coordinates)
  app.post('/api/synctex/forward/:roomName', async (req, res) => {
    try {
      const room = getOrCreateRoom(req.params.roomName);
      const { file, line, column } = req.body || {};
      const targetDir = room.projectDir || path.resolve(dataDir, `workspace_${room.name}`);

      // Locate PDF file
      let pdfPath = room.lastCompileResult?.pdfPath;
      if (!pdfPath || !fs.existsSync(pdfPath)) {
        const buildDir = path.join(targetDir, 'build');
        if (fs.existsSync(buildDir)) {
          const files = fs.readdirSync(buildDir).filter(f => f.endsWith('.pdf'));
          if (files.length > 0) pdfPath = path.join(buildDir, files[0]);
        }
      }

      if (!pdfPath || !fs.existsSync(pdfPath)) {
        return res.status(404).json({ success: false, message: 'PDF non trovato. Compila prima il progetto.' });
      }

      const buildDir = fs.existsSync(path.join(path.dirname(pdfPath), 'build'))
        ? path.join(path.dirname(pdfPath), 'build')
        : path.dirname(pdfPath);
      const targetLine = Math.max(1, parseInt(line, 10) || 1);
      const targetCol = Math.max(0, parseInt(column, 10) || 0);

      const targetFile = file || room.lastCompileResult?.compiledFile || room.mainFile || 'main.tex';
      const cleanFile = targetFile.replace(/\\/g, '/').replace(/^\/+/, '');
      const { execFile } = await import('node:child_process');

      // Helper to execute synctex view with fallback to nearby lines (if targetLine is a comment or blank line)
      const trySyncView = (inputPath, lineNum) => {
        return new Promise((resolve) => {
          const synctexArg = `${lineNum}:${targetCol}:${inputPath}`;
          execFile('synctex', ['view', '-i', synctexArg, '-o', pdfPath, '-d', buildDir], { cwd: targetDir }, (err, stdout, stderr) => {
            const out = stdout || stderr || '';
            const pageMatch = out.match(/Page:(\d+)/i);
            const xMatch = out.match(/x:([\d.-]+)/i);
            const yMatch = out.match(/y:([\d.-]+)/i);
            const hMatch = out.match(/h:([\d.-]+)/i);
            const vMatch = out.match(/v:([\d.-]+)/i);
            const widthMatch = out.match(/W:([\d.-]+)/i);
            const heightMatch = out.match(/H:([\d.-]+)/i);

            if (pageMatch && (yMatch || vMatch)) {
              resolve({
                page: parseInt(pageMatch[1], 10),
                x: xMatch ? parseFloat(xMatch[1]) : (hMatch ? parseFloat(hMatch[1]) : 72),
                y: yMatch ? parseFloat(yMatch[1]) : parseFloat(vMatch[1]),
                h: hMatch ? parseFloat(hMatch[1]) : null,
                v: vMatch ? parseFloat(vMatch[1]) : null,
                width: widthMatch ? parseFloat(widthMatch[1]) : null,
                height: heightMatch ? parseFloat(heightMatch[1]) : null
              });
            } else {
              resolve(null);
            }
          });
        });
      };

      // Try multiple path formats: relative with ./, relative, basename, absolute
      const absPath = path.resolve(targetDir, cleanFile).replace(/\\/g, '/');
      const candidatePaths = [
        cleanFile,
        `./${cleanFile}`,
        path.basename(cleanFile),
        absPath
      ];

      let match = null;
      for (const p of candidatePaths) {
        match = await trySyncView(p, targetLine);
        if (match) break;
      }

      // If exact line had no match (e.g., blank line or comment), search nearby lines up to ±5
      if (!match) {
        for (let offset = 1; offset <= 5; offset++) {
          if (targetLine - offset >= 1) {
            match = await trySyncView(cleanFile, targetLine - offset);
            if (match) break;
          }
          match = await trySyncView(cleanFile, targetLine + offset);
          if (match) break;
        }
      }

      if (match) {
        return res.json({
          success: true,
          ...match
        });
      }

      res.json({
        success: false,
        message: 'Nessuna corrispondenza visiva trovata per questa posizione.'
      });
    } catch (err) {
      res.status(500).json({ success: false, message: 'Errore SyncTeX Forward: ' + err.message });
    }
  });

  // Host-only Server Shutdown
  app.post('/api/shutdown', (req, res) => {
    const remote = req.socket.remoteAddress || '';
    const isLocalhost =
      remote.includes('127.0.0.1') ||
      remote.includes('::1') ||
      req.hostname === 'localhost';

    if (!isLocalhost) {
      return res.status(403).json({ error: 'Solo l\'host locale può spegnere il server TeXSync.' });
    }

    res.json({ success: true, message: 'Server TeXSync in fase di arresto. Chiusura in corso...' });

    console.log('\n======================================================');
    console.log('🛑 Ricevuta richiesta di spegnimento dall\'host locale.');
    console.log('Chiusura di tutte le connessioni e terminazione dei processi...');
    console.log('======================================================\n');

    setTimeout(() => {
      for (const r of rooms.values()) {
        try {
          r.saveToDisk();
          for (const c of r.clients) c.close();
        } catch {}
      }
      wss.close();
      server.close(() => {
        console.log('[Server] TeXSync server terminato con successo.');
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 1000);
    }, 500);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 200 * 1024 * 1024 });

  wss.on('error', (err) => {
    console.error('[Server] WebSocketServer error:', err.message);
  });

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', (err) => {
      console.warn('[Server] Socket error during upgrade:', err.message);
    });

    try {
      // Use fixed base URL to avoid crashes from malformed or IPv6 Host headers from other devices
      const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
      const parts = pathname.split('/').filter(Boolean);
      const roomName = parts.length > 0 ? decodeURIComponent(parts[parts.length - 1]) : 'default';

      wss.handleUpgrade(request, socket, head, (ws) => {
        const room = getOrCreateRoom(roomName);
        room.addClient(ws);
        console.log(`[Server] Peer connected to room: '${roomName}' (Total in room: ${room.clients.size})`);
      });
    } catch (err) {
      console.error('[Server] Upgrade handling error:', err.message);
      try { socket.destroy(); } catch {}
    }
  });

  return {
    server,
    app,
    rooms,
    getOrCreateRoom,
    start: () => {
      return new Promise((resolve) => {
        server.listen(port, host, () => {
          const net = getNetworkInfo(port);
          console.log(`\n======================================================`);
          console.log(`🚀 TeXSync Central Relay & Compiler Server is active!`);
          console.log(`💻 Local Web UI:       ${net.localUrl}`);
          if (net.tailscaleUrl) {
            console.log(`🔗 Tailscale Share:    ${net.tailscaleUrl}`);
          }
          if (net.lanUrl) {
            console.log(`🌐 Local LAN Share:    ${net.lanUrl}`);
          }
          console.log(`📂 Persistent Storage: ${dataDir}`);
          console.log(`======================================================\n`);
          resolve(server);
        });
      });
    },
    close: () => {
      return new Promise((resolve) => {
        for (const room of rooms.values()) {
          room.saveToDisk();
          for (const client of room.clients) client.close();
        }
        wss.close(() => {
          server.close(() => resolve());
        });
      });
    }
  };
}

// Direct execution via CLI
if (process.argv[1] && (process.argv[1].endsWith('server.js') || process.argv[1].includes('texsync-server'))) {
  const instance = createServer();
  instance.start();

  const shutdown = async () => {
    console.log('\n[Server] Shutting down gracefully...');
    await instance.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection:', reason?.message || reason);
});
