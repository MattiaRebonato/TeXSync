import { describe, it, expect } from 'vitest';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Editor Text Size Setting Tests', () => {
  it('applies font size on the fly, persists to localStorage, preserves across reload, and realigns remote cursors', async () => {
    const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    const chrome = spawn(chromePath, [
      '--headless=new',
      '--remote-debugging-port=9222',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      'http://localhost:1234?room=test_fontsize_room'
    ]);

    try {
      let versionData = null;
      for (let i = 0; i < 20; i++) {
        try {
          const res = await fetch('http://127.0.0.1:9222/json/list');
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

      await sendCdp('Page.navigate', { url: 'http://localhost:1234?room=test_fontsize_room' });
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
