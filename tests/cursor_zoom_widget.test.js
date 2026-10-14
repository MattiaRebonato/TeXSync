import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { Awareness } from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import { sendSyncStep1, handleMessage } from '../src/protocol.js';

const PORT = 19997;
const TEST_DIR = path.resolve('tests/tmp_zoom_server');

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Remote Cursor Label and Zoom Resilience Tests', () => {
  let serverInstance;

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
      try { fs.rmSync(TEST_DIR, { recursive: true, force: true }); } catch {}
    }
  });

  it('remote cursor label is visible, non-clipped on line 1, and resilient across zoom levels (80%, 100%, 125%, 150%)', async () => {
    // 1. Connect simulated Peer B with cursor on line 1
    const peerBWs = new WebSocket(`ws://localhost:${PORT}/test_zoom_room`);
    const peerBDoc = new Y.Doc();
    const peerBAwareness = new Awareness(peerBDoc);

    await new Promise((resolve, reject) => {
      peerBWs.once('open', resolve);
      peerBWs.once('error', reject);
    });

    sendSyncStep1(peerBWs, peerBDoc);
    peerBAwareness.setLocalState({
      user: { name: 'Bob Remote', color: '#ef4444' },
      cursor: { file: 'main.tex', lineNumber: 1, column: 5 }
    });

    const sendPeerBAwareness = () => {
      if (peerBWs.readyState !== 1) return;
      const aEncoder = encoding.createEncoder();
      encoding.writeVarUint(aEncoder, 1);
      encoding.writeVarUint8Array(
        aEncoder,
        awarenessProtocol.encodeAwarenessUpdate(peerBAwareness, [peerBDoc.clientID])
      );
      peerBWs.send(encoding.toUint8Array(aEncoder));
    };

    sendPeerBAwareness();
    const peerBInterval = setInterval(sendPeerBAwareness, 2000);
    peerBWs.on('message', (data) => handleMessage(peerBWs, peerBDoc, peerBAwareness, data));

    // 2. Launch headless Chrome to load the room and inspect DOM
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const chrome = spawn(chromePath, [
      '--headless=new',
      '--remote-debugging-port=9223',
      '--user-data-dir=C:\\Project\\overleaf simulator\\test_temp\\chrome_data_zoom',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `http://localhost:${PORT}?room=test_zoom_room`
    ]);

    try {
      let versionData = null;
      for (let i = 0; i < 20; i++) {
        try {
          const res = await fetch('http://127.0.0.1:9223/json/list');
          const list = await res.json();
          const pageTarget = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
          if (pageTarget) {
            versionData = pageTarget;
            break;
          }
        } catch {}
        await wait(300);
      }

      expect(versionData).toBeTruthy();

      const ws = new WebSocket(versionData.webSocketDebuggerUrl);
      await new Promise((resolve) => ws.once('open', resolve));

      let msgId = 1;
      function sendCdp(method, params = {}) {
        return new Promise((resolve, reject) => {
          const id = msgId++;
          const handler = (data) => {
            const msg = JSON.parse(data.toString());
            if (msg.id === id) {
              ws.off('message', handler);
              if (msg.error) reject(msg.error);
              else resolve(msg.result);
            }
          };
          ws.on('message', handler);
          ws.send(JSON.stringify({ id, method, params }));
        });
      }

      await sendCdp('Runtime.enable');
      await sendCdp('Page.enable');

      await sendCdp('Page.navigate', { url: `http://localhost:${PORT}?room=test_zoom_room` });
      await wait(4500);

      const evalResult = await sendCdp('Runtime.evaluate', {
        expression: `(() => {
          const overflowGuard = document.querySelector('.monaco-editor .overflow-guard');
          const label = document.querySelector('.remote-cursor-label');
          const caret = document.querySelector('.yRemoteSelectionHead');

          if (!label || !overflowGuard) {
            return { success: false, error: 'Elements not found in DOM', hasLabel: !!label, hasGuard: !!overflowGuard };
          }

          const testZoom = (zoomLevel) => {
            document.body.style.zoom = zoomLevel;
            const og = overflowGuard.getBoundingClientRect();
            const lRect = label.getBoundingClientRect();
            const cs = window.getComputedStyle(label);

            const isFullyVisible = (
              lRect.top >= og.top - 1 &&
              lRect.bottom <= og.bottom + 1 &&
              lRect.left >= og.left - 1 &&
              lRect.width > 20 &&
              lRect.height > 10 &&
              cs.visibility === 'visible' &&
              cs.display !== 'none'
            );

            return {
              zoomLevel,
              isFullyVisible,
              clippedTop: lRect.top < og.top,
              overflowGuardTop: Math.round(og.top),
              labelTop: Math.round(lRect.top),
              labelBottom: Math.round(lRect.bottom),
              labelWidth: Math.round(lRect.width),
              labelHeight: Math.round(lRect.height),
              zIndex: cs.zIndex,
              backgroundColor: cs.backgroundColor,
              text: label.textContent.trim()
            };
          };

          const z80 = testZoom('0.8');
          const z100 = testZoom('1.0');
          const z125 = testZoom('1.25');
          const z150 = testZoom('1.5');
          document.body.style.zoom = '1.0';

          return {
            success: true,
            labelFound: true,
            caretFound: !!caret,
            name: label.textContent.trim(),
            color: window.getComputedStyle(label).backgroundColor,
            zooms: { z80, z100, z125, z150 }
          };
        })()`,
        returnByValue: true
      });

      const res = evalResult.result.value;
      ws.close();

      expect(res.success).toBe(true);
      expect(res.labelFound).toBe(true);
      expect(res.caretFound).toBe(true);
      expect(res.name).toBe('Bob Remote');
      expect(res.color).toBe('rgb(239, 68, 68)');

      // Verify each zoom level
      for (const [key, zoom] of Object.entries(res.zooms)) {
        expect(zoom.isFullyVisible).toBe(true);
        expect(zoom.clippedTop).toBe(false);
        expect(zoom.text).toBe('Bob Remote');
        expect(zoom.backgroundColor).toBe('rgb(239, 68, 68)');
        expect(zoom.labelWidth).toBeGreaterThan(30);
      }
    } finally {
      clearInterval(peerBInterval);
      peerBWs.close();
      chrome.kill();
    }
  }, 25000);
});
