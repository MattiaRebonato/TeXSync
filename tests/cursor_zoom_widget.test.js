import { spawn } from 'node:child_process';
import WebSocket from 'ws';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function testCursorZoom() {
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    'http://localhost:1234?room=test_zoom_room'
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

    if (!versionData) {
      throw new Error('Could not connect to Chrome DevTools endpoint on port 9222');
    }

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

    await sendCdp('Page.navigate', { url: 'http://localhost:1234?room=test_zoom_room' });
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

    console.log('TEST_CURSOR_ZOOM_RESULT:');
    console.log(JSON.stringify(evalResult.result.value, null, 2));

    ws.close();
    return evalResult.result.value;
  } finally {
    chrome.kill();
  }
}

testCursorZoom().catch((err) => {
  console.error(err);
  process.exit(1);
});
