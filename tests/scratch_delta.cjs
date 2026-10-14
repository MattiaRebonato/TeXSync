function deltaToEdits(delta) {
  const edits = [];
  let origIndex = 0;
  for (let i = 0; i < delta.length; i++) {
    const op = delta[i];
    if (op.retain !== undefined) {
      origIndex += op.retain;
    } else if (op.delete !== undefined) {
      let delCount = op.delete;
      let insText = '';
      if (i + 1 < delta.length && delta[i + 1].insert !== undefined) {
        insText = typeof delta[i + 1].insert === 'string' ? delta[i + 1].insert : '';
        i++;
      }
      edits.push({ startOffset: origIndex, endOffset: origIndex + delCount, text: insText });
      origIndex += delCount;
    } else if (op.insert !== undefined) {
      let insText = typeof op.insert === 'string' ? op.insert : '';
      let delCount = 0;
      if (i + 1 < delta.length && delta[i + 1].delete !== undefined) {
        delCount = delta[i + 1].delete;
        i++;
      }
      edits.push({ startOffset: origIndex, endOffset: origIndex + delCount, text: insText });
      origIndex += delCount;
    }
  }
  return edits;
}

function applyEditsToText(origText, edits) {
  // Sort descending by startOffset so earlier offsets remain valid
  const sorted = [...edits].sort((a, b) => b.startOffset - a.startOffset);
  let result = origText;
  for (const edit of sorted) {
    result = result.slice(0, edit.startOffset) + edit.text + result.slice(edit.endOffset);
  }
  return result;
}

const Y = require('yjs');
const doc1 = new Y.Doc();
const doc2 = new Y.Doc();
doc1.on('update', u => Y.applyUpdate(doc2, u));
doc2.on('update', u => Y.applyUpdate(doc1, u));

const y1 = doc1.getText('t');
const y2 = doc2.getText('t');

y1.insert(0, 'Hello World\nSecond Line\nThird Line');
let localSimulatedEditorText = y2.toString();

y2.observe(event => {
  const edits = deltaToEdits(event.delta);
  localSimulatedEditorText = applyEditsToText(localSimulatedEditorText, edits);
});

// Now peer 1 does multiple operations
doc1.transact(() => {
  y1.delete(6, 5); // delete 'World'
  y1.insert(6, 'Universe'); // insert 'Universe'
  y1.insert(0, 'PREFIX: ');
});

console.log('Y1 text:', JSON.stringify(y1.toString()));
console.log('Simulated editor text:', JSON.stringify(localSimulatedEditorText));
console.log('Match?', y1.toString() === localSimulatedEditorText);
