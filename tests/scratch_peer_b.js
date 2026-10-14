import WebSocket from 'ws';
import * as Y from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';
import { Awareness } from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import { handleMessage, sendSyncStep1 } from '../src/protocol.js';

const ws = new WebSocket('ws://localhost:1234/test_zoom_room');
const doc = new Y.Doc();
const awareness = new Awareness(doc);

ws.on('open', () => {
  console.log('Peer B connected to test_zoom_room');

  // Step 1: Send sync step 1
  sendSyncStep1(ws, doc);

  // Set awareness state with user and cursor on line 1, col 5
  awareness.setLocalState({
    user: {
      name: 'Bob Remote',
      color: '#ef4444'
    },
    cursor: {
      file: 'main.tex',
      lineNumber: 1,
      column: 5
    }
  });

  const sendAwareness = () => {
    if (ws.readyState !== 1) return;
    const aEncoder = encoding.createEncoder();
    encoding.writeVarUint(aEncoder, 1); // MESSAGE_AWARENESS
    encoding.writeVarUint8Array(
      aEncoder,
      awarenessProtocol.encodeAwarenessUpdate(awareness, [doc.clientID])
    );
    ws.send(encoding.toUint8Array(aEncoder));
  };

  sendAwareness();
  setInterval(sendAwareness, 2000);
});

ws.on('message', (data) => {
  handleMessage(ws, doc, awareness, data);
});
