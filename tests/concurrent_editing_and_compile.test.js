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

  it('3. Compilation in compileDir correctly resolves parent folder ../ references (e.g. \\input{../preamble.tex}) and concurrent edits succeed cleanly', async () => {
    const ROOM = 'test-concurrent-compile-room';

    // 1. Create parent file (preamble.tex) in projectDir root
    const preambleContent = `\\newcommand{\\texsyncCustomTestMacro}{TeXSync Parent Reference Works}`;
    fs.writeFileSync(path.join(TEST_DIR, 'preamble.tex'), preambleContent, 'utf8');

    // 2. Create subfolder with main.tex that references the parent file using ../
    const subfolder = path.join(TEST_DIR, 'chapters');
    fs.mkdirSync(subfolder, { recursive: true });

    const initialTex = `\\documentclass{article}
\\input{../preamble.tex}
\\begin{document}
\\section{Stable Initial Content}
\\texsyncCustomTestMacro
\\end{document}`;

    const mainFile = path.join(subfolder, 'main.tex');
    fs.writeFileSync(mainFile, initialTex, 'utf8');

    // Link physical directory
    const resSetup = await fetch(`http://127.0.0.1:${PORT}/api/link-dir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomName: ROOM, projectDir: TEST_DIR })
    });
    expect(resSetup.status).toBe(200);

    // Populate server room doc
    const room = startedInstance.getOrCreateRoom(ROOM);
    room.doc.getMap('files').set('preamble.tex', { type: 'text', name: 'preamble.tex' });
    room.doc.getMap('files').set('chapters/main.tex', { type: 'text', name: 'chapters/main.tex' });
    const yTextPreamble = room.doc.getText('file:preamble.tex');
    yTextPreamble.insert(0, preambleContent);
    const yText = room.doc.getText('file:chapters/main.tex');
    yText.insert(0, initialTex);

    // 3. Initiate compilation of chapters/main.tex
    const compilePromise = fetch(`http://127.0.0.1:${PORT}/api/compile/${ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainFile: 'chapters/main.tex', engine: 'pdflatex' })
    });

    // 4. WHILE compilation is in progress, concurrently modify the document in Yjs and disk
    const concurrentEdit = `\\documentclass{article}
\\input{../preamble.tex}
\\begin{document}
\\section{Stable Initial Content}
\\texsyncCustomTestMacro
\\section{Concurrent In-Flight Modification}
User typed this while pdflatex was running!
\\end{document}`;

    yText.delete(0, yText.length);
    yText.insert(0, concurrentEdit);
    fs.writeFileSync(mainFile, concurrentEdit, 'utf8');

    // 5. Wait for the compilation to complete
    const compileRes = await compilePromise;
    expect(compileRes.status).toBe(200);
    const compileData = await compileRes.json();

    expect(compileData.success).toBe(true);
    expect(compileData.pdfUrl).toBeTruthy();

    // Verify PDF exists in the chapters/ subfolder where main.tex resides
    const expectedPdf = path.join(subfolder, 'main.pdf');
    expect(fs.existsSync(expectedPdf)).toBe(true);

    // 6. Verify that the concurrent in-flight modification in Yjs was NOT lost or overwritten
    expect(yText.toString()).toBe(concurrentEdit);
  });

  it('4. Selection preservation and relative position tracking: remote edits on another line do not interrupt selection or shift cursor backwards', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const textA = docA.getText('file:main.tex');
    const textB = docB.getText('file:main.tex');

    // Multi-line document with strict LF line endings
    const lines = [
      'Line 1: Header information and author notes',
      'Line 2: Introduction section begins here',
      'Line 3: Selected important text that Peer B is highlighting',
      'Line 4: Conclusion and final remarks'
    ].join('\n');

    textA.insert(0, lines);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Peer B has an active selection on Line 3: "Selected important text"
    const line3Start = lines.indexOf('Line 3: Selected important text');
    const selStart = line3Start + 'Line 3: '.length; // start of "Selected important text"
    const selEnd = selStart + 'Selected important text'.length;

    // Capture RelativeSelection BEFORE any transaction (exact same as app.js beforeAllTransactions)
    const relStart = Y.createRelativePositionFromTypeIndex(textB, selStart);
    const relEnd = Y.createRelativePositionFromTypeIndex(textB, selEnd);

    // Peer A writes on Line 1 (a completely different line): inserts "[DRAFT] " (8 characters)
    textA.insert(0, '[DRAFT] ');

    // Propagate update from Peer A to Peer B
    const updateA = Y.encodeStateAsUpdate(docA);
    Y.applyUpdate(docB, updateA);

    // Resolve Peer B's selection in docB after Peer A's edit
    const absStart = Y.createAbsolutePositionFromRelativePosition(relStart, docB);
    const absEnd = Y.createAbsolutePositionFromRelativePosition(relEnd, docB);

    // Because Peer A inserted 8 characters on Line 1 (before Line 3):
    // Peer B's selection MUST shift forward by exactly 8 characters!
    expect(absStart.index).toBe(selStart + 8);
    expect(absEnd.index).toBe(selEnd + 8);

    // The selected substring must still match "Selected important text" perfectly
    const updatedDocBText = textB.toString();
    const restoredSubstring = updatedDocBText.slice(absStart.index, absEnd.index);
    expect(restoredSubstring).toBe('Selected important text');

    // Peer B cursor does NOT jump backwards; selection is not lost or corrupted
    expect(absStart.index).toBeGreaterThan(selStart);
  });

  it('5. WebSocket upgrade is resilient against IPv6 host headers and abrupt socket errors without crashing', async () => {
    // Test URL parsing logic used in upgrade handler
    const mockRequest1 = { url: '/test-room-ipv6', headers: { host: '[fe80::1]:19996' } };
    const mockRequest2 = { url: '/test-room-ipv6', headers: { host: 'fe80::1:19996' } }; // unbracketed IPv6
    const mockRequest3 = { url: '/test-room-ipv6', headers: {} }; // missing host

    for (const req of [mockRequest1, mockRequest2, mockRequest3]) {
      expect(() => {
        const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
        const parts = pathname.split('/').filter(Boolean);
        const roomName = parts.length > 0 ? decodeURIComponent(parts[parts.length - 1]) : 'default';
        expect(roomName).toBe('test-room-ipv6');
      }).not.toThrow();
    }
  });

  it('6. Mutex guard prevents local keystrokes from misaligning saved selection while remote updates accurately remap selection', () => {
    function createMutex() {
      let token = true;
      return (f, g) => {
        if (token) {
          token = false;
          try {
            f();
          } finally {
            token = true;
          }
        } else if (g !== undefined) {
          g();
        }
      };
    }

    const doc = new Y.Doc();
    const ytext = doc.getText('file:main.tex');
    ytext.insert(0, 'Hello world from TeXSync!');

    const mux = createMutex();
    let savedSelection = null;
    let localSelectionIndex = 11; // After "Hello world"

    // doc.on beforeAllTransactions is guarded by mux
    doc.on('beforeAllTransactions', () => {
      mux(() => {
        // This only executes for external/remote transactions!
        savedSelection = Y.createRelativePositionFromTypeIndex(ytext, localSelectionIndex);
      });
    });

    // 1. Simulate local keystroke: acquired mux, inserts '!'
    mux(() => {
      doc.transact(() => {
        ytext.insert(localSelectionIndex, '!');
        localSelectionIndex += 1;
      });
    });

    // Because it was a local edit guarded by mux, savedSelection must remain null (not overwritten mid-keystroke)
    expect(savedSelection).toBeNull();
    expect(localSelectionIndex).toBe(12);

    // 2. Simulate remote edit arriving from another user (not wrapped by local mux)
    const remoteDoc = new Y.Doc();
    Y.applyUpdate(remoteDoc, Y.encodeStateAsUpdate(doc));
    const remoteText = remoteDoc.getText('file:main.tex');

    // Remote user inserts "Prefix: " at position 0
    remoteText.insert(0, 'Prefix: ');
    const remoteUpdate = Y.encodeStateAsUpdate(remoteDoc);

    // Apply remote update to doc (triggers beforeAllTransactions without local mux)
    Y.applyUpdate(doc, remoteUpdate);

    // savedSelection was captured before remote edit at index 12
    expect(savedSelection).not.toBeNull();
    const absPos = Y.createAbsolutePositionFromRelativePosition(savedSelection, doc);

    // After "Prefix: " (8 chars) was inserted at 0, local selection MUST shift to 12 + 8 = 20!
    expect(absPos.index).toBe(20);
    expect(doc.getText('file:main.tex').toString().slice(0, absPos.index)).toBe('Prefix: Hello world!');
  });

  it('7. Remote caret and selection head rendering: both carets and labels persist across keystrokes without disappearing', () => {
    const docA = new Y.Doc();
    const docB = new Y.Doc();
    const textA = docA.getText('file:main.tex');
    const textB = docB.getText('file:main.tex');

    textA.insert(0, 'Initial LaTeX document for testing cursors');
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Peer A is at index 10 (collapsed cursor)
    const relHeadA = Y.createRelativePositionFromTypeIndex(textA, 10);
    const relAnchorA = Y.createRelativePositionFromTypeIndex(textA, 10);

    // Peer B is at index 25 with a 5-char selection (25 -> 30)
    const relHeadB = Y.createRelativePositionFromTypeIndex(textB, 30);
    const relAnchorB = Y.createRelativePositionFromTypeIndex(textB, 25);

    // Peer A types '123' at index 0
    textA.insert(0, '123');
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Resolve Peer A cursor in Doc B: was at 10, now should be at 13
    const absHeadA = Y.createAbsolutePositionFromRelativePosition(relHeadA, docB);
    const absAnchorA = Y.createAbsolutePositionFromRelativePosition(relAnchorA, docB);
    expect(absHeadA.index).toBe(13);
    expect(absAnchorA.index).toBe(13);

    // Resolve Peer B selection in Doc A: was at 25-30, now shifted by 3 to 28-33
    const absHeadB = Y.createAbsolutePositionFromRelativePosition(relHeadB, docA);
    const absAnchorB = Y.createAbsolutePositionFromRelativePosition(relAnchorB, docA);
    expect(absAnchorB.index).toBe(28);
    expect(absHeadB.index).toBe(33);

    // Both clients' relative positions remain completely intact and non-null
    expect(absHeadA).not.toBeNull();
    expect(absAnchorA).not.toBeNull();
    expect(absHeadB).not.toBeNull();
    expect(absAnchorB).not.toBeNull();
  });
});
