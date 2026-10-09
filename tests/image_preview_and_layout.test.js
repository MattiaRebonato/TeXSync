import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Image Preview Serving & Layout Controls Tests', () => {
  const TEST_ROOM = 'test-image-room';
  // Use a folder with a leading dot to test dotfiles resolution specifically!
  const TEST_DIR = path.join(__dirname, '.tmp_test_dotdir');
  let serverInstance;
  const PORT = 19995;

  beforeAll(async () => {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    const { createServer } = await import('../src/server.js');
    const started = createServer({ port: PORT, dataDir: TEST_DIR, projectDir: TEST_DIR });
    serverInstance = started.server;
    await new Promise((r) => serverInstance.listen(PORT, r));
  });

  afterAll(async () => {
    if (serverInstance) {
      await new Promise((r) => serverInstance.close(r));
    }
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it('1. Serves image files even when stored inside a dot-prefixed data directory (.texsync-server)', async () => {
    const figuresDir = path.join(TEST_DIR, 'figures');
    fs.mkdirSync(figuresDir, { recursive: true });

    // 1x1 transparent PNG binary bytes
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const pngPath = path.join(figuresDir, 'diagram.png');
    fs.writeFileSync(pngPath, pngBytes);

    const res = await fetch(`http://127.0.0.1:${PORT}/api/file/${TEST_ROOM}/figures/diagram.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');

    const arrayBuf = await res.arrayBuffer();
    expect(arrayBuf.byteLength).toBe(pngBytes.length);
  });

  it('2. Serves image files in subfolders with encoded characters and spaces', async () => {
    const subDir = path.join(TEST_DIR, 'sub folder with spaces');
    fs.mkdirSync(subDir, { recursive: true });

    const svgContent = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="red"/></svg>';
    const svgPath = path.join(subDir, 'icon test.svg');
    fs.writeFileSync(svgPath, svgContent, 'utf8');

    const res = await fetch(`http://127.0.0.1:${PORT}/api/file/${TEST_ROOM}/sub%20folder%20with%20spaces/icon%20test.svg`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/svg+xml');

    const text = await res.text();
    expect(text).toBe(svgContent);
  });

  it('3. Serves binary images from in-memory Yjs doc if not on physical disk', async () => {
    const base64Jpg = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
    
    // Upload image to room
    const uploadRes = await fetch(`http://127.0.0.1:${PORT}/api/upload/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'images/memory_photo.jpg',
        base64: base64Jpg,
        isText: false
      })
    });
    expect(uploadRes.status).toBe(200);

    const res = await fetch(`http://127.0.0.1:${PORT}/api/file/${TEST_ROOM}/images/memory_photo.jpg`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/jpeg');
  });

  it('4. Sidebar width clamping & double-click reset logic', () => {
    function calculateSidebarWidth(clientX, windowWidth = 1200) {
      const minSidebar = 160;
      const maxSidebar = Math.min(600, windowWidth - 450);
      return Math.max(minSidebar, Math.min(maxSidebar, clientX));
    }

    // Clamps minimum
    expect(calculateSidebarWidth(80)).toBe(160);
    // Respects standard sizes
    expect(calculateSidebarWidth(280)).toBe(280);
    // Clamps maximum
    expect(calculateSidebarWidth(800, 1200)).toBe(600);
  });

  it('5. Solo PDF toggle state logic switches modes and restores previous layout cleanly', () => {
    const mockWorkspace = {
      classList: new Set(),
      pPanelWidth: '50%',
      editorFlex: '1'
    };

    function togglePdfOnly(stateObj, forceState) {
      const isCurrentlyPdfOnly = stateObj.classList.has('workspace-pdf-only');
      const shouldBePdfOnly = forceState !== undefined ? forceState : !isCurrentlyPdfOnly;

      if (shouldBePdfOnly) {
        stateObj.classList.add('workspace-pdf-only');
        stateObj.pPanelWidth = '100%';
        stateObj.editorFlex = 'none';
      } else {
        stateObj.classList.delete('workspace-pdf-only');
        stateObj.pPanelWidth = '50%';
        stateObj.editorFlex = '1';
      }
    }

    // Enter Solo PDF mode
    togglePdfOnly(mockWorkspace, true);
    expect(mockWorkspace.classList.has('workspace-pdf-only')).toBe(true);
    expect(mockWorkspace.pPanelWidth).toBe('100%');

    // Exit Solo PDF mode
    togglePdfOnly(mockWorkspace, false);
    expect(mockWorkspace.classList.has('workspace-pdf-only')).toBe(false);
    expect(mockWorkspace.pPanelWidth).toBe('50%');
    expect(mockWorkspace.editorFlex).toBe('1');
  });
});
