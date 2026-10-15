import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as Y from 'yjs';
import { createServer } from '../src/server.js';
import { SyncEngine, normalizeNewlines } from '../src/syncEngine.js';

const TEST_PORT = 19989;
const TEST_DIR_A = path.resolve('tests/tmp_reliability_peer_a');
const TEST_DIR_B = path.resolve('tests/tmp_reliability_peer_b');
const TEST_STORAGE = path.resolve('tests/tmp_reliability_storage');

function cleanupDirs() {
  [TEST_DIR_A, TEST_DIR_B, TEST_STORAGE].forEach((dir) => {
    if (fs.existsSync(dir)) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    }
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Sync Engine Reliability & Windows Line Normalization Tests', () => {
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
        try {
          fs.rmSync(dir, { recursive: true, force: true });
        } catch {}
      }
      fs.mkdirSync(dir, { recursive: true });
    });
  });

  it('1. Windows CRLF (\\r\\n) editing preserves line integrity and does not shift lines', async () => {
    const roomName = 'test-room-crlf-integrity';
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

    // Initial 10-line LaTeX document
    const lines = [
      '\\documentclass{article}',
      '\\begin{document}',
      '\\section{First Section}',
      'This is line 4 text.',
      'This is line 5 text.',
      'This is line 6 text.',
      '\\section{Second Section}',
      'This is line 8 text.',
      'This is line 9 text.',
      '\\end{document}'
    ];

    // Peer A writes file with Windows CRLF (\r\n) line endings
    const crlfContent = lines.join('\r\n') + '\r\n';
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.tex'), crlfContent, 'utf8');

    // Wait for Peer B to receive the file
    let bReceived = false;
    for (let i = 0; i < 30; i++) {
      await wait(150);
      const bFile = path.join(TEST_DIR_B, 'document.tex');
      if (fs.existsSync(bFile)) {
        const bContent = fs.readFileSync(bFile, 'utf8');
        if (normalizeNewlines(bContent) === normalizeNewlines(crlfContent)) {
          bReceived = true;
          break;
        }
      }
    }
    expect(bReceived).toBe(true);

    // Peer A modifies only line 5 (in CRLF format, simulating saving in VS Code on Windows)
    const modifiedLines = [...lines];
    modifiedLines[4] = 'This is line 5 text - MODIFIED BY ALICE';
    const modifiedCrlfContent = modifiedLines.join('\r\n') + '\r\n';
    fs.writeFileSync(path.join(TEST_DIR_A, 'document.tex'), modifiedCrlfContent, 'utf8');

    // Wait for Peer B to receive modification
    let bUpdated = false;
    let bFinalLines = [];
    for (let i = 0; i < 30; i++) {
      await wait(150);
      const bFile = path.join(TEST_DIR_B, 'document.tex');
      if (fs.existsSync(bFile)) {
        const bText = fs.readFileSync(bFile, 'utf8');
        if (bText.includes('MODIFIED BY ALICE')) {
          bUpdated = true;
          bFinalLines = normalizeNewlines(bText).trim().split('\n');
          break;
        }
      }
    }

    expect(bUpdated).toBe(true);
    // Crucial check: line 5 changed, BUT line 3, 4, 6, 7, 8, 9, 10 must NOT have shifted!
    expect(bFinalLines[0]).toBe('\\documentclass{article}');
    expect(bFinalLines[1]).toBe('\\begin{document}');
    expect(bFinalLines[2]).toBe('\\section{First Section}');
    expect(bFinalLines[3]).toBe('This is line 4 text.');
    expect(bFinalLines[4]).toBe('This is line 5 text - MODIFIED BY ALICE');
    expect(bFinalLines[5]).toBe('This is line 6 text.');
    expect(bFinalLines[6]).toBe('\\section{Second Section}');
    expect(bFinalLines[7]).toBe('This is line 8 text.');
    expect(bFinalLines[8]).toBe('This is line 9 text.');
    expect(bFinalLines[9]).toBe('\\end{document}');

    await engineA.stop();
    await engineB.stop();
  });

  it('2. Rapid consecutive saves do not lose edits or revert files', async () => {
    const roomName = 'test-room-rapid-saves';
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

    // Initial write
    fs.writeFileSync(path.join(TEST_DIR_A, 'rapid.tex'), 'Version 0\n', 'utf8');
    await wait(300);

    // Rapidly write version 1, 2, 3 with very short intervals (30ms)
    fs.writeFileSync(path.join(TEST_DIR_A, 'rapid.tex'), 'Version 1\n', 'utf8');
    await wait(30);
    fs.writeFileSync(path.join(TEST_DIR_A, 'rapid.tex'), 'Version 2\n', 'utf8');
    await wait(30);
    fs.writeFileSync(path.join(TEST_DIR_A, 'rapid.tex'), 'Version 3 (Final)\n', 'utf8');

    // Peer B should settle on the FINAL version without regressing
    let settledOnFinal = false;
    for (let i = 0; i < 30; i++) {
      await wait(150);
      const bFile = path.join(TEST_DIR_B, 'rapid.tex');
      if (fs.existsSync(bFile)) {
        const content = fs.readFileSync(bFile, 'utf8');
        if (content.trim() === 'Version 3 (Final)') {
          settledOnFinal = true;
          break;
        }
      }
    }
    expect(settledOnFinal).toBe(true);

    // Wait an additional 500ms to ensure no echo loop reverts the file
    await wait(500);
    const aContent = fs.readFileSync(path.join(TEST_DIR_A, 'rapid.tex'), 'utf8');
    const bContent = fs.readFileSync(path.join(TEST_DIR_B, 'rapid.tex'), 'utf8');
    expect(aContent.trim()).toBe('Version 3 (Final)');
    expect(bContent.trim()).toBe('Version 3 (Final)');

    await engineA.stop();
    await engineB.stop();
  });

  it('3. Atomic save simulation (unlink followed immediately by write) does not drop file from room', async () => {
    const roomName = 'test-room-atomic-save';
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

    const testFile = path.join(TEST_DIR_A, 'atomic.tex');
    fs.writeFileSync(testFile, 'Initial content\n', 'utf8');

    // Wait for B to receive
    await wait(600);
    expect(fs.existsSync(path.join(TEST_DIR_B, 'atomic.tex'))).toBe(true);

    // Simulate atomic save: unlink then immediately rewrite 5ms later
    fs.unlinkSync(testFile);
    await wait(10);
    fs.writeFileSync(testFile, 'Updated atomic content\n', 'utf8');

    // Wait for debounce and sync to settle
    let bUpdated = false;
    for (let i = 0; i < 25; i++) {
      await wait(150);
      const bFile = path.join(TEST_DIR_B, 'atomic.tex');
      if (fs.existsSync(bFile)) {
        const text = fs.readFileSync(bFile, 'utf8');
        if (text.includes('Updated atomic content')) {
          bUpdated = true;
          break;
        }
      }
    }

    expect(bUpdated).toBe(true);
    // Crucially: engineA and engineB filesMap must STILL contain atomic.tex
    expect(engineA.filesMap.has('atomic.tex')).toBe(true);
    expect(engineB.filesMap.has('atomic.tex')).toBe(true);

    await engineA.stop();
    await engineB.stop();
  });
});
