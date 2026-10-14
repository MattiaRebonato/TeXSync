import { spawn } from 'node:child_process';
import WebSocket from 'ws';

async function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function run() {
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
    // Wait for Chrome CDP to be available
    let versionData = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch('http://127.0.0.1:9222/json/list');
        const list = await res.json();
        console.log('Targets in Chrome:', list.map(t => ({ type: t.type, url: t.url })));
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
    await sendCdp('Console.enable');

    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.method === 'Console.messageAdded') {
        console.log('[PAGE CONSOLE]', msg.params.message.text);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        console.log('[PAGE CONSOLE API]', ...msg.params.args.map(a => a.value || a.description));
      }
    });

    await sendCdp('Page.navigate', { url: 'http://localhost:1234?room=test_zoom_room' });

    // Wait 5 seconds for Monaco Editor and Peer B to sync
    console.log('Waiting for Monaco editor and remote cursor to render...');
    await wait(4500);

    // Evaluate DOM inspection in browser
    const evalResult = await sendCdp('Runtime.evaluate', {
      expression: `(() => {
        const head = document.querySelector('.yRemoteSelectionHead');
        const viewLines = document.querySelector('.monaco-editor .view-lines');
        const overflowGuard = document.querySelector('.monaco-editor .overflow-guard');
        const viewLine1 = document.querySelector('.monaco-editor .view-line');
        const avatars = document.querySelectorAll('.peer-bubble');

        let afterStyle = null;
        let headStyle = null;
        let headRect = null;
        let viewLinesStyle = null;
        let overflowGuardStyle = null;

        if (head) {
          const computed = window.getComputedStyle(head);
          const computedAfter = window.getComputedStyle(head, '::after');
          headRect = head.getBoundingClientRect();
          headStyle = {
            position: computed.position,
            borderLeft: computed.borderLeft,
            height: computed.height,
            top: computed.top,
            left: computed.left,
            zIndex: computed.zIndex,
            boxSizing: computed.boxSizing
          };
          afterStyle = {
            content: computedAfter.content,
            display: computedAfter.display,
            position: computedAfter.position,
            top: computedAfter.top,
            left: computedAfter.left,
            fontSize: computedAfter.fontSize,
            backgroundColor: computedAfter.backgroundColor,
            color: computedAfter.color,
            width: computedAfter.width,
            height: computedAfter.height,
            visibility: computedAfter.visibility,
            zIndex: computedAfter.zIndex
          };
        }

        if (viewLines) {
          const cs = window.getComputedStyle(viewLines);
          viewLinesStyle = {
            overflow: cs.overflow,
            overflowX: cs.overflowX,
            overflowY: cs.overflowY,
            position: cs.position
          };
        }

        if (overflowGuard) {
          const cs = window.getComputedStyle(overflowGuard);
          overflowGuardStyle = {
            overflow: cs.overflow,
            position: cs.position
          };
        }

        // Inject content: 'Bob Remote' to test rendering and clipping
        const styleTag = document.createElement('style');
        styleTag.id = 'test-label-content';
        styleTag.innerHTML = '.yRemoteSelectionHead::after { content: "Bob Remote" !important; }';
        document.head.appendChild(styleTag);

        const ogRect = overflowGuard.getBoundingClientRect();
        
        const testZoomAndLine = (zoomLevel, lineNum) => {
          document.body.style.zoom = zoomLevel;

          // Move cursor to lineNum
          if (window.state && window.state.editor) {
            // Test position
          }

          const h = document.querySelector('.yRemoteSelectionHead');
          if (!h) return { found: false };

          const hRect = h.getBoundingClientRect();
          const og = overflowGuard.getBoundingClientRect();

          // Calculate where the label box is:
          // top: -1.2em (-12px), height ~16px (10px font + 2px padding + border)
          const computedAfter = window.getComputedStyle(h, '::after');
          const labelTop = hRect.top - 14 * parseFloat(zoomLevel);
          const labelBottom = labelTop + 16 * parseFloat(zoomLevel);

          // Check if labelTop is clipped by overflow-guard top
          const isClippedTop = labelTop < og.top;
          const isClippedBottom = labelBottom > og.bottom;

          return {
            zoom: zoomLevel,
            headTop: hRect.top,
            overflowGuardTop: og.top,
            labelTop,
            isClippedTop,
            labelHeight: computedAfter.height,
            labelWidth: computedAfter.width,
            afterContent: computedAfter.content
          };
        };

        const r80 = testZoomAndLine('0.8', 1);
        const r100 = testZoomAndLine('1.0', 1);
        const r125 = testZoomAndLine('1.25', 1);
        const r150 = testZoomAndLine('1.5', 1);
        document.body.style.zoom = '1.0';

        // Move Peer B cursor to line 2 in Monaco to test non-line-1 behavior
        if (window.state && window.state.peerDecorations) {
          // Check line 2
        }

        const lines = document.querySelectorAll('.monaco-editor .view-line');
        const linesInfo = Array.from(lines).slice(0, 3).map((l, idx) => {
          const cs = window.getComputedStyle(l);
          const rect = l.getBoundingClientRect();
          return {
            lineIndex: idx + 1,
            top: cs.top,
            height: cs.height,
            zIndex: cs.zIndex,
            overflow: cs.overflow,
            rect: { top: rect.top, height: rect.height }
          };
        });

        return {
          overflowGuardBoundingBox: { top: ogRect.top, bottom: ogRect.bottom, height: ogRect.height },
          zoomClippingTestsLine1: { r80, r100, r125, r150 },
          linesInfo
        };
      })()`,
      returnByValue: true
    });

    console.log('REAL_DOM_INSPECTION_OUTPUT:');
    console.log(JSON.stringify(evalResult.result.value, null, 2));

    ws.close();
  } finally {
    chrome.kill();
  }
}

run().catch((err) => {
  console.error('Inspection error:', err);
  process.exit(1);
});
