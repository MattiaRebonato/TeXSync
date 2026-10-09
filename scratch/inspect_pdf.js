import fs from 'node:fs';

// Try loading pdf.min.js in Node
const pdfData = new Uint8Array(fs.readFileSync('scratch/test_links.pdf'));

console.log('PDF byte length:', pdfData.length);
