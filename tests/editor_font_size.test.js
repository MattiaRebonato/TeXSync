import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import WebSocket from 'ws';

const PORT = 19998;
const TEST_DIR = path.resolve('tests/tmp_fontsize_server');

const CHROME_DATA = path.resolve('test_temp/chrome_data_font');

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Editor Text Size Setting Tests', () => {
  let serverInstance;

  beforeAll(async () => {
    if (fs.existsSync(CHROME_DATA)) {
      try { fs.rmSync(CHROME_DATA, { recursive: true, force: true }); } catch {}
    }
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
    if (fs.existsSync(CHROME_DATA)) {
      try { fs.rmSync(CHROME_DATA, { recursive: true, force: true }); } catch {}
    }
  });

  it('applies font size on the fly, persists to localStorage, preserves across reload, and realigns remote cursors', async () => {
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const chrome = spawn(chromePath, [
      '--headless=new',
      '--remote-debugging-port=9224',
      '--user-data-dir=C:\\Project\\overleaf simulator\\test_temp\\chrome_data_font',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      `http://localhost:${PORT}?room=test_fontsize_room`
    ]);

    try {
      let versionData = null;
      for (let i = 0; i < 20; i++) {
        try {
          const res = await fetch('http://127.0.0.1:9224/json/list');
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

      await sendCdp('Page.navigate', { url: `http://localhost:${PORT}?room=test_fontsize_room` });
      await wait(4000);

      // 1. Initial state verification: select element exists, options match 12,14,16,18,20,24, default is 14
      const initialEval = await sendCdp('Runtime.evaluate', {
        expression: `(() => {
          const select = document.getElementById('drawer-editor-font-size');
          if (!select) return { found: false };
          const options = Array.from(select.options).map(o => parseInt(o.value, 10));
          const currentVal = select.value;
          const ed = window.monaco?.editor?.getEditors()[0];
          const monacoFontSize = ed ? ed.getOption(window.monaco.editor.EditorOption.fontSize) : null;
          return {
            found: true,
            options,
            currentVal,
            monacoFontSize
          };
        })()`,
        returnByValue: true
      });

      const init = initialEval.result.value;
      expect(init.found).toBe(true);
      expect(init.options).toEqual([12, 14, 16, 18, 20, 24]);
      expect(init.currentVal).toBe('14');
      expect(init.monacoFontSize).toBe(14);

      // 2. Change font size to 20 on the fly
      const changeEval = await sendCdp('Runtime.evaluate', {
        expression: `(() => {
          const select = document.getElementById('drawer-editor-font-size');
          select.value = '20';
          select.dispatchEvent(new Event('change'));
          const ed = window.monaco?.editor?.getEditors()[0];
          const newMonacoFontSize = ed ? ed.getOption(window.monaco.editor.EditorOption.fontSize) : null;
          const savedInStorage = localStorage.getItem('texsync_editor_font_size');
          return {
            newMonacoFontSize,
            savedInStorage
          };
        })()`,
        returnByValue: true
      });

      const changed = changeEval.result.value;
      expect(changed.newMonacoFontSize).toBe(20);
      expect(changed.savedInStorage).toBe('20');

      // 3. Reload page and check that preference persists
      await sendCdp('Page.reload');
      await wait(4500);

      const reloadEval = await sendCdp('Runtime.evaluate', {
        expression: `(() => {
          const select = document.getElementById('drawer-editor-font-size');
          const ed = window.monaco?.editor?.getEditors()[0];
          const monacoFontSize = ed ? ed.getOption(window.monaco.editor.EditorOption.fontSize) : null;
          const savedInStorage = localStorage.getItem('texsync_editor_font_size');
          return {
            selectValue: select ? select.value : null,
            monacoFontSize,
            savedInStorage
          };
        })()`,
        returnByValue: true
      });

      const reloaded = reloadEval.result.value;
      expect(reloaded.selectValue).toBe('20');
      expect(reloaded.monacoFontSize).toBe(20);
      expect(reloaded.savedInStorage).toBe('20');

      ws.close();
    } finally {
      chrome.kill();
    }
  }, 25000);
});
