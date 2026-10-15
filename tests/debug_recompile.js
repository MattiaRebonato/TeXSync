import { spawn } from 'node:child_process';
import WebSocket from 'ws';

async function main() {
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9227',
    '--user-data-dir=C:\\Project\\overleaf simulator\\test_temp\\chrome_debug_dom',
    '--disable-gpu',
    '--no-first-run',
    'http://localhost:1234/?room=Master-Degree-CS---Notes'
  ]);
  
  await new Promise(r => setTimeout(r, 2000));
  const res = await fetch('http://127.0.0.1:9227/json/list');
  const list = await res.json();
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  
  let id = 1;
  const send = (method, params = {}) => new Promise((resolve) => {
    const curId = id++;
    const handler = (msg) => {
      const data = JSON.parse(msg);
      if (data.id === curId) {
        ws.off('message', handler);
        resolve(data.result);
      }
    };
    ws.on('message', handler);
    ws.send(JSON.stringify({ id: curId, method, params }));
  });

  await new Promise(r => ws.on('open', r));
  await send('Runtime.enable');

  await new Promise(r => setTimeout(r, 4000));
  
  const domInfo = await send('Runtime.evaluate', {
    expression: `(() => {
      const ed = window.monaco?.editor?.getEditors()[0];
      return {
        openFile: document.getElementById('current-open-file')?.textContent,
        mainSelect: document.getElementById('drawer-main-file')?.value,
        topbarSelect: document.getElementById('select-main-doc')?.value,
        downloadHref: document.getElementById('btn-download-pdf')?.href,
        destPath: document.getElementById('pdf-dest-path')?.textContent,
        editorTextLength: ed ? ed.getValue().length : 0,
        editorFirstLine: ed ? ed.getModel()?.getLineContent(1) : ''
      };
    })()`,
    returnByValue: true
  });
  console.log('DOM Info:', domInfo.result.value);

  // Now let's click on a file in the file tree (e.g. Cybersecurity.tex or 1_Introduzione.tex)
  const clickTree = await send('Runtime.evaluate', {
    expression: `(() => {
      const fileNodes = Array.from(document.querySelectorAll('.tree-file'));
      return fileNodes.map(n => n.dataset.path || n.textContent.trim());
    })()`,
    returnByValue: true
  });
  console.log('File tree items:', clickTree.result.value.slice(0, 15));

  ws.close();
  chrome.kill();
}

main().catch(console.error);
