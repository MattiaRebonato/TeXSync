import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as Y from 'yjs';
import DiffMatchPatch from 'diff-match-patch';
import { createServer } from '../src/server.js';
import { SyncEngine } from '../src/syncEngine.js';

const dmp = new DiffMatchPatch();
const TEST_PORT = 19988;
const TEST_DIR_A = path.resolve('tests/tmp_peer_a');
const TEST_DIR_B = path.resolve('tests/tmp_peer_b');
const TEST_STORAGE = path.resolve('tests/tmp_server_storage');

function cleanupDirs() {
  [TEST_DIR_A, TEST_DIR_B, TEST_STORAGE].forEach((dir) => {
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('TeXSync Synchronization Engine Tests', () => {
  let serverInstance;

  beforeAll(async () => {
    cleanupDirs();
    serverInstance = createServer({
      port: TEST_PORT,
      host: '127.0.0.1',
      dataDir: TEST_STORAGE
    });
    await serverInstance.start();
  });

  afterAll(async () => {
    if (serverInstance) {
      await serverInstance.close();
    }
    cleanupDirs();
  });

  beforeEach(() => {
    [TEST_DIR_A, TEST_DIR_B].forEach((dir) => {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      fs.mkdirSync(dir, { recursive: true });
    });
  });

  it('1. CRDT Concurrent Edits: converges conflict-free on simultaneous changes', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const textA = docA.getText('file:main.tex');
    const textB = docB.getText('file:main.tex');

    // Both start with initial LaTeX text
    const initialText = '\\section{Introduction}\nLine 1\nLine 2\n';
    textA.insert(0, initialText);

    // Initial sync
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
    expect(textB.toString()).toBe(initialText);

    // Peer A modifies Line 1: "Line 1 (Edited by A)"
    const newTextA = '\\section{Introduction}\nLine 1 (Edited by A)\nLine 2\n';
    const diffsA = dmp.diff_main(textA.toString(), newTextA);
    let idxA = 0;
    docA.transact(() => {
      for (const [op, str] of diffsA) {
        if (op === 0) idxA += str.length;
        else if (op === -1) textA.delete(idxA, str.length);
        else if (op === 1) { textA.insert(idxA, str); idxA += str.length; }
      }
    });

    // Peer B simultaneously modifies Line 2: "Line 2 (Edited by B)"
    const newTextB = '\\section{Introduction}\nLine 1\nLine 2 (Edited by B)\n';
    const diffsB = dmp.diff_main(textB.toString(), newTextB);
    let idxB = 0;
    docB.transact(() => {
      for (const [op, str] of diffsB) {
        if (op === 0) idxB += str.length;
        else if (op === -1) textB.delete(idxB, str.length);
        else if (op === 1) { textB.insert(idxB, str); idxB += str.length; }
      }
    });

    // Exchange updates between both peers (simulating WebSocket relay)
    const updateFromA = Y.encodeStateAsUpdate(docA);
    const updateFromB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docB, updateFromA);
    Y.applyUpdate(docA, updateFromB);

    // Both documents must converge to the exact same text without conflicts!
    expect(textA.toString()).toBe(textB.toString());
    expect(textA.toString()).toContain('Edited by A');
    expect(textA.toString()).toContain('Edited by B');
  });

  it('2. End-to-End Disk Sync: Peer A local file write reaches Peer B local disk', async () => {
    const roomName = 'test-room-e2e';
    const engineA = new SyncEngine({
      projectDir: TEST_DIR_A,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Alice'
    });
    const engineB = new SyncEngine({
      projectDir: TEST_DIR_B,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Bob'
    });

    await engineA.start();
    await engineB.start();
    await wait(600); // Allow WebSocket handshake

    // Peer A creates main.tex on disk A
    const mainContent = '\\documentclass{article}\n\\begin{document}\nHello from Peer A\n\\end{document}\n';
    fs.writeFileSync(path.join(TEST_DIR_A, 'main.tex'), mainContent, 'utf8');

    // Wait for chokidar event + network sync + disk write on B
    let synced = false;
    for (let i = 0; i < 25; i++) {
      await wait(200);
      const bFilePath = path.join(TEST_DIR_B, 'main.tex');
      if (fs.existsSync(bFilePath) && fs.readFileSync(bFilePath, 'utf8') === mainContent) {
        synced = true;
        break;
      }
    }

    expect(synced).toBe(true);

    await engineA.stop();
    await engineB.stop();
  });

  it('3. Multi-file Handling & Deletions: subfolders and removals sync properly', async () => {
    const roomName = 'test-room-multifile';
    const engineA = new SyncEngine({
      projectDir: TEST_DIR_A,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Alice'
    });
    const engineB = new SyncEngine({
      projectDir: TEST_DIR_B,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Bob'
    });

    await engineA.start();
    await engineB.start();
    await wait(600);

    // 1. Create subfolder & chapter1.tex on disk A
    const subfolder = path.join(TEST_DIR_A, 'chapters');
    fs.mkdirSync(subfolder, { recursive: true });
    const chapterContent = '\\section{Chapter 1}\nSome content here.\n';
    fs.writeFileSync(path.join(subfolder, 'chapter1.tex'), chapterContent, 'utf8');

    // Wait for Peer B to receive subfolder and file
    let fileReceived = false;
    for (let i = 0; i < 25; i++) {
      await wait(200);
      const bChapterPath = path.join(TEST_DIR_B, 'chapters', 'chapter1.tex');
      if (fs.existsSync(bChapterPath) && fs.readFileSync(bChapterPath, 'utf8') === chapterContent) {
        fileReceived = true;
        break;
      }
    }
    expect(fileReceived).toBe(true);

    // 2. Peer A deletes chapter1.tex
    fs.unlinkSync(path.join(subfolder, 'chapter1.tex'));

    // Wait for Peer B to remove it
    let fileDeleted = false;
    for (let i = 0; i < 25; i++) {
      await wait(200);
      const bChapterPath = path.join(TEST_DIR_B, 'chapters', 'chapter1.tex');
      if (!fs.existsSync(bChapterPath)) {
        fileDeleted = true;
        break;
      }
    }
    expect(fileDeleted).toBe(true);

    await engineA.stop();
    await engineB.stop();
  });

  it('4. LaTeX Build Artifact Filtering: ignores .aux, .log, .pdf and compiler junk', async () => {
    const roomName = 'test-room-ignore';
    const engineA = new SyncEngine({
      projectDir: TEST_DIR_A,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Alice'
    });
    const engineB = new SyncEngine({
      projectDir: TEST_DIR_B,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Bob'
    });

    await engineA.start();
    await engineB.start();
    await wait(600);

    // Write real LaTeX file + simulated build artifacts on A
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.tex'), '\\begin{document}Ok\\end{document}', 'utf8');
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.aux'), '\\relax', 'utf8');
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.log'), 'This is pdfTeX, Version 3.14159265', 'utf8');
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.pdf'), '%PDF-1.5 simulated binary', 'utf8');
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.synctex.gz'), 'dummy synctex content', 'utf8');

    // Wait for document.tex to sync to B
    let texSynced = false;
    for (let i = 0; i < 20; i++) {
      await wait(200);
      if (fs.existsSync(path.join(TEST_DIR_B, 'document.tex'))) {
        texSynced = true;
        break;
      }
    }
    expect(texSynced).toBe(true);

    // Assert build artifacts are NOT present on Peer B's disk!
    expect(fs.existsSync(path.join(TEST_DIR_B, 'document.aux'))).toBe(false);
    expect(fs.existsSync(path.join(TEST_DIR_B, 'document.log'))).toBe(false);
    expect(fs.existsSync(path.join(TEST_DIR_B, 'document.pdf'))).toBe(false);
    expect(fs.existsSync(path.join(TEST_DIR_B, 'document.synctex.gz'))).toBe(false);

    // Also assert engine filesMap does NOT contain them
    const keys = Array.from(engineA.filesMap.keys());
    expect(keys).toContain('document.tex');
    expect(keys).not.toContain('document.aux');
    expect(keys).not.toContain('document.log');
    expect(keys).not.toContain('document.pdf');

    await engineA.stop();
    await engineB.stop();
  });

  it('5. Binary Asset Synchronization: images and diagrams are synced', async () => {
    const roomName = 'test-room-binary';
    const engineA = new SyncEngine({
      projectDir: TEST_DIR_A,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Alice'
    });
    const engineB = new SyncEngine({
      projectDir: TEST_DIR_B,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Bob'
    });

    await engineA.start();
    await engineB.start();
    await wait(600);

    const figuresDir = path.join(TEST_DIR_A, 'figures');
    fs.mkdirSync(figuresDir, { recursive: true });

    // Create a 16-byte dummy binary buffer simulating a PNG header
    const dummyPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    fs.writeFileSync(path.join(figuresDir, 'plot.png'), dummyPng);

    let binarySynced = false;
    for (let i = 0; i < 25; i++) {
      await wait(200);
      const bPlotPath = path.join(TEST_DIR_B, 'figures', 'plot.png');
      if (fs.existsSync(bPlotPath)) {
        const bBuffer = fs.readFileSync(bPlotPath);
        if (bBuffer.equals(dummyPng)) {
          binarySynced = true;
          break;
        }
      }
    }

    expect(binarySynced).toBe(true);

    await engineA.stop();
    await engineB.stop();
  });

  it('6. Anti-Loop Suppression: disk writes from remote do not cause infinite echo', async () => {
    const roomName = 'test-room-antiloop';
    const engineA = new SyncEngine({
      projectDir: TEST_DIR_A,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Alice'
    });
    const engineB = new SyncEngine({
      projectDir: TEST_DIR_B,
      serverUrl: `ws://127.0.0.1:${TEST_PORT}`,
      roomName,
      userName: 'Bob'
    });

    await engineA.start();
    await engineB.start();
    await wait(600);

    let localWriteCallsOnB = 0;
    const originalBHandleLocal = engineB.handleLocalFileWrite.bind(engineB);
    engineB.handleLocalFileWrite = (relPath, emitLog) => {
      localWriteCallsOnB++;
      return originalBHandleLocal(relPath, emitLog);
    };

    // Peer A writes a document
    fs.writeFileSync(path.join(TEST_DIR_A, 'sample.tex'), 'Initial content from A', 'utf8');

    // Wait 1.5 seconds for sync to complete and settle
    await wait(1500);

    // Verify Peer B has file on disk
    expect(fs.existsSync(path.join(TEST_DIR_B, 'sample.tex'))).toBe(true);
    // Peer B should suppress the watcher echo for the written hash, so it shouldn't produce new remote transactions
    expect(engineB.suppressedDiskWrites.size).toBe(0); // The suppression entry was consumed and cleared cleanly

    await engineA.stop();
    await engineB.stop();
  });
});
