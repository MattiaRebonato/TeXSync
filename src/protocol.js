import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;
export const MESSAGE_AUTH = 2;

/**
 * Send Yjs sync step 1 message over a WebSocket.
 */
export function sendSyncStep1(ws, doc) {
  if (ws.readyState !== 1) return;
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, doc);
  try {
    ws.send(encoding.toUint8Array(encoder), (err) => {
      if (err) console.warn('[protocol] sendSyncStep1 error:', err.message);
    });
  } catch (err) {
    console.warn('[protocol] sendSyncStep1 error:', err.message);
  }
}

/**
 * Handle incoming binary message from a peer or server.
 */
export function handleMessage(conn, doc, awareness, message) {
  try {
    const uint8Array = new Uint8Array(message);
    const decoder = decoding.createDecoder(uint8Array);
    const messageType = decoding.readVarUint(decoder);

    switch (messageType) {
      case MESSAGE_SYNC: {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_SYNC);
        const syncMsgType = syncProtocol.readSyncMessage(decoder, encoder, doc, conn);
        if (conn && conn._onSyncStep2 && syncMsgType === syncProtocol.messageYjsSyncStep2) {
          try {
            conn._onSyncStep2();
          } catch {}
        }
        if (encoding.length(encoder) > 1 && conn.readyState === 1) {
          try {
            conn.send(encoding.toUint8Array(encoder), (err) => {
              if (err) console.warn('[protocol] readSyncMessage response error:', err.message);
            });
          } catch (err) {
            console.warn('[protocol] readSyncMessage response error:', err.message);
          }
        }
        break;
      }
      case MESSAGE_AWARENESS: {
        if (awareness) {
          awarenessProtocol.applyAwarenessUpdate(
            awareness,
            decoding.readVarUint8Array(decoder),
            conn
          );
        }
        break;
      }
      default:
        // Ignore unrecognized message types
        break;
    }
  } catch (err) {
    console.error('[protocol] Error handling message:', err.message);
  }
}

/**
 * Setup two-way sync on an active WebSocket connection.
 */
export function setupConnection(ws, doc, awareness = null) {
  // 1. Send Sync Step 1
  sendSyncStep1(ws, doc);

  // 2. If awareness is present, send initial awareness states
  if (awareness && awareness.getStates().size > 0) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
    encoding.writeVarUint8Array(
      encoder,
      awarenessProtocol.encodeAwarenessUpdate(
        awareness,
        Array.from(awareness.getStates().keys())
      )
    );
    if (ws.readyState === 1) {
      try {
        ws.send(encoding.toUint8Array(encoder), (err) => {
          if (err) console.warn('[protocol] initial awareness send error:', err.message);
        });
      } catch (err) {
        console.warn('[protocol] initial awareness send error:', err.message);
      }
    }
  }

  // 3. Listen to local document updates and propagate over ws
  const docUpdateHandler = (update, origin) => {
    if (origin !== ws && ws.readyState === 1) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.writeUpdate(encoder, update);
      try {
        ws.send(encoding.toUint8Array(encoder), (err) => {
          if (err) console.warn('[protocol] doc update send error:', err.message);
        });
      } catch (err) {
        console.warn('[protocol] doc update send error:', err.message);
      }
    }
  };
  doc.on('update', docUpdateHandler);

  // 4. Awareness change handler
  let awarenessUpdateHandler = null;
  if (awareness) {
    awarenessUpdateHandler = ({ added, updated, removed }, origin) => {
      const changedClients = added.concat(updated).concat(removed);
      if (origin !== ws && ws.readyState === 1) {
        const encoder = encoding.createEncoder();
        encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
        encoding.writeVarUint8Array(
          encoder,
          awarenessProtocol.encodeAwarenessUpdate(awareness, changedClients)
        );
        try {
          ws.send(encoding.toUint8Array(encoder), (err) => {
            if (err) console.warn('[protocol] awareness update send error:', err.message);
          });
        } catch (err) {
          console.warn('[protocol] awareness update send error:', err.message);
        }
      }
    };
    awareness.on('update', awarenessUpdateHandler);
  }

  // Cleanup callback when connection terminates
  return () => {
    doc.off('update', docUpdateHandler);
    if (awareness && awarenessUpdateHandler) {
      awareness.off('update', awarenessUpdateHandler);
    }
  };
}
