import fs from 'fs';
const content = fs.readFileSync('public/vendor/pdf.min.js', 'utf8');

const idx = content.indexOf('getPageIndex(');
console.log(content.slice(idx - 100, idx + 300));
