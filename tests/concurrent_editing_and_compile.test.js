import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as Y from 'yjs';
import { createServer } from '../src/server.js';

const PORT = 19996;
const TEST_DIR = path.resolve('tests/tmp_concurrent_compile_test');
const DATA_DIR = path.resolve('tests/tmp_concurrent_data');

function cleanup() {
  [TEST_DIR, DATA_DIR].forEach((dir) => {
    if (fs.existsSync(dir)) {
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    }
  });
}

describe('Concurrent Editing on Same Line & Compilation Resilience', () => {
  let serverInstance;
  let startedInstance;

  beforeAll(async () => {
    cleanup();
    fs.mkdirSync(TEST_DIR, { recursive: true });
    fs.mkdirSync(DATA_DIR, { recursive: true });

    const started = createServer({
      port: PORT,
      host: '127.0.0.1',
      dataDir: DATA_DIR,
      projectDir: TEST_DIR
    });
    startedInstance = started;
    serverInstance = started.server;
    await new Promise((r) => serverInstance.listen(PORT, r));
  });

  afterAll(async () => {
    if (serverInstance) {
      await new Promise((r) => serverInstance.close(r));
    }
    cleanup();
  });

  it('1. Same-line concurrent edits: two clients edit the same line simultaneously, converge identically, and cursors track accurately', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    const textA = docA.getText('file:main.tex');
    const textB = docB.getText('file:main.tex');

    // Initial content
    const initialText = 'The quick brown fox jumps over the lazy dog';
    textA.insert(0, initialText);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    expect(textB.toString()).toBe(initialText);

    // Peer A is at column 16 (after "brown ") and inserts "red "
    const insertOffsetA = 16;
    textA.insert(insertOffsetA, 'red ');
    const relPosA = Y.createRelativePositionFromTypeIndex(textA, insertOffsetA + 4);

    // Peer B simultaneously is at column 40 (after "lazy ") and inserts "sleepy "
    const insertOffsetB = 40;
    textB.insert(insertOffsetB, 'sleepy ');
    const relPosB = Y.createRelativePositionFromTypeIndex(textB, insertOffsetB + 7);

    // Exchange updates
    const updateA = Y.encodeStateAsUpdate(docA);
    const updateB = Y.encodeStateAsUpdate(docB);

    Y.applyUpdate(docB, updateA);
    Y.applyUpdate(docA, updateB);

    // 1. Both documents must converge to the exact same text
    expect(textA.toString()).toBe(textB.toString());
    const merged = textA.toString();

    // 2. Both insertions must be preserved without loss
    expect(merged).toContain('red ');
    expect(merged).toContain('sleepy ');
    expect(merged).toBe('The quick brown red fox jumps over the lazy sleepy dog');

    // 3. Peer A cursor relative position points to character right after "red " in both docs
    const absPosA_in_A = Y.createAbsolutePositionFromRelativePosition(relPosA, docA);
    const absPosA_in_B = Y.createAbsolutePositionFromRelativePosition(relPosA, docB);
    expect(absPosA_in_A.index).toBe(20);
    expect(absPosA_in_B.index).toBe(20);

    // 4. Peer B cursor relative position was originally 47 (40 + 7) in docB.
    // In merged doc, Peer A inserted 4 characters ('red ') BEFORE Peer B's position.
    // Therefore, Peer B's cursor must be automatically shifted forward by 4 chars to index 51!
    const absPosB_in_A = Y.createAbsolutePositionFromRelativePosition(relPosB, docA);
    const absPosB_in_B = Y.createAbsolutePositionFromRelativePosition(relPosB, docB);
    expect(absPosB_in_A.index).toBe(51);
    expect(absPosB_in_B.index).toBe(51);
    expect(merged.slice(0, absPosB_in_A.index)).toBe('The quick brown red fox jumps over the lazy sleepy ');
  });

  it('2. Same-line concurrent character-by-character typing does not duplicate or drop characters', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const textA = docA.getText('file:main.tex');
    const textB = docB.getText('file:main.tex');

    textA.insert(0, 'Start: End');
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Both peers type at the same offset 7 (between "Start: " and "End")
    // Peer A types '1', '2', '3'
    // Peer B types 'X', 'Y', 'Z'
    for (let i = 0; i < 3; i++) {
      textA.insert(7 + i, ['1', '2', '3'][i]);
      textB.insert(7 + i, ['X', 'Y', 'Z'][i]);
    }

    // Merge
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
    Y.applyUpdate(docA, Y.encodeStateAsUpdate(docB));

    expect(textA.toString()).toBe(textB.toString());
    const finalStr = textA.toString();

    // Verify all characters are present, none lost
    ['1', '2', '3', 'X', 'Y', 'Z'].forEach((char) => {
      expect(finalStr).toContain(char);
    });
    expect(finalStr.startsWith('Start: ')).toBe(true);
    expect(finalStr.endsWith('End')).toBe(true);
    expect(finalStr.length).toBe('Start: End'.length + 6);
  });

  it('3. Compilation runs on isolated snapshot, concurrent edits during build do not disrupt compilation, and succeed cleanly', async () => {
    const ROOM = 'test-concurrent-compile-room';

    // Set up initial document in room doc via API or direct doc
    const initialTex = `\\documentclass{article}
\\begin{document}
\\section{Stable Initial Content}
This is the baseline document compiled from snapshot.
\\end{document}`;

    // Write directly into room files
    const resSetup = await fetch(`http://127.0.0.1:${PORT}/api/link-dir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomName: ROOM, projectDir: TEST_DIR })
    });
    expect(resSetup.status).toBe(200);

    const mainFile = path.join(TEST_DIR, 'main.tex');
    fs.writeFileSync(mainFile, initialTex, 'utf8');

    // Also populate server room doc
    const room = startedInstance.getOrCreateRoom(ROOM);
    room.doc.getMap('files').set('main.tex', { type: 'text', name: 'main.tex' });
    const yText = room.doc.getText('file:main.tex');
    yText.insert(0, initialTex);

    // 1. Initiate compilation
    const compilePromise = fetch(`http://127.0.0.1:${PORT}/api/compile/${ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainFile: 'main.tex', engine: 'pdflatex' })
    });

    // 2. WHILE compilation is in progress, concurrently modify the document in Yjs and disk
    const concurrentEdit = `\\documentclass{article}
\\begin{document}
\\section{Stable Initial Content}
This is the baseline document compiled from snapshot.
\\section{Concurrent In-Flight Modification}
User typed this while pdflatex was running!
\\end{document}`;

    // Concurrently edit Yjs text
    yText.delete(0, yText.length);
    yText.insert(0, concurrentEdit);

    // Concurrently write to physical disk workspace
    fs.writeFileSync(mainFile, concurrentEdit, 'utf8');

    // 3. Wait for the compilation to complete
    const compileRes = await compilePromise;
    expect(compileRes.status).toBe(200);
    const compileData = await compileRes.json();

    expect(compileData.success).toBe(true);
    expect(compileData.pdfUrl).toBeTruthy();

    // Verify PDF exists
    const expectedPdf = path.join(TEST_DIR, 'main.pdf');
    expect(fs.existsSync(expectedPdf)).toBe(true);

    // 4. Verify that the concurrent in-flight modification in Yjs was NOT lost or overwritten
    expect(yText.toString()).toBe(concurrentEdit);

    // 5. Verify snapshot temp dir was cleaned up
    const snapshotsDir = path.join(DATA_DIR, '.texsync_snapshots');
    if (fs.existsSync(snapshotsDir)) {
      const remainingSnapshots = fs.readdirSync(snapshotsDir);
      expect(remainingSnapshots.length).toBe(0);
    }

    // 6. Next compile will compile the updated content
    const secondCompileRes = await fetch(`http://127.0.0.1:${PORT}/api/compile/${ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainFile: 'main.tex', engine: 'pdflatex' })
    });
    const secondData = await secondCompileRes.json();
    expect(secondData.success).toBe(true);
  });
});
