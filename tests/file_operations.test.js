import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('File Operations & SyncTeX Enhancements', () => {
  const TEST_ROOM = 'test-room-file-ops';
  const TEST_DIR = path.join(__dirname, 'tmp_file_ops_project');
  let serverInstance;

  beforeAll(async () => {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    const { createServer } = await import('../src/server.js');
    const started = createServer({ port: 19994, dataDir: TEST_DIR, projectDir: TEST_DIR });
    serverInstance = started.server;
    await new Promise((r) => serverInstance.listen(19994, r));
  });

  afterAll(async () => {
    if (serverInstance) {
      await new Promise((r) => serverInstance.close(r));
    }
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it('1. File Rename API: renames file on disk and in Yjs doc', async () => {
    // Write sample file to projectDir
    const oldPath = path.join(TEST_DIR, 'capitolo_bozza.tex');
    fs.writeFileSync(oldPath, '\\section{Bozza}\nTesto bozza', 'utf8');

    // Create entry in room via upload endpoint
    await fetch(`http://127.0.0.1:19994/api/upload/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'capitolo_bozza.tex',
        isText: true,
        content: '\\section{Bozza}\nTesto bozza'
      })
    });

    // Call rename API
    const res = await fetch(`http://127.0.0.1:19994/api/file-rename/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        oldPath: 'capitolo_bozza.tex',
        newPath: 'capitolo1.tex'
      })
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.newPath).toBe('capitolo1.tex');

    // Verify on disk
    expect(fs.existsSync(path.join(TEST_DIR, 'capitolo_bozza.tex'))).toBe(false);
    expect(fs.existsSync(path.join(TEST_DIR, 'capitolo1.tex'))).toBe(true);
    expect(fs.readFileSync(path.join(TEST_DIR, 'capitolo1.tex'), 'utf8')).toContain('Testo bozza');

    // Verify in room files endpoint
    const filesRes = await fetch(`http://127.0.0.1:19994/api/room/${TEST_ROOM}/files`);
    const filesData = await filesRes.json();
    const paths = filesData.files.map((f) => f.path);
    expect(paths).toContain('capitolo1.tex');
    expect(paths).not.toContain('capitolo_bozza.tex');
  });

  it('2. Drag & Drop Move Simulation: moves file into subfolder on disk and in Yjs', async () => {
    const res = await fetch(`http://127.0.0.1:19994/api/file-rename/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        oldPath: 'capitolo1.tex',
        newPath: 'sections/capitolo1.tex'
      })
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);

    // Verify on disk in subfolder
    expect(fs.existsSync(path.join(TEST_DIR, 'capitolo1.tex'))).toBe(false);
    expect(fs.existsSync(path.join(TEST_DIR, 'sections', 'capitolo1.tex'))).toBe(true);

    // Verify in room files
    const filesRes = await fetch(`http://127.0.0.1:19994/api/room/${TEST_ROOM}/files`);
    const filesData = await filesRes.json();
    const paths = filesData.files.map((f) => f.path);
    expect(paths).toContain('sections/capitolo1.tex');
  });

  it('3. File Delete API: removes file from disk and Yjs doc', async () => {
    const res = await fetch(`http://127.0.0.1:19994/api/file-delete/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        path: 'sections/capitolo1.tex'
      })
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);

    // Verify disk removal
    expect(fs.existsSync(path.join(TEST_DIR, 'sections', 'capitolo1.tex'))).toBe(false);

    // Verify Yjs doc removal
    const filesRes = await fetch(`http://127.0.0.1:19994/api/room/${TEST_ROOM}/files`);
    const filesData = await filesRes.json();
    const paths = filesData.files.map((f) => f.path);
    expect(paths).not.toContain('sections/capitolo1.tex');
  });
});
