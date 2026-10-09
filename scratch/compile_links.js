import fs from 'node:fs';
import path from 'node:path';
import { LaTeXCompiler } from '../src/compiler.js';

const compiler = new LaTeXCompiler();
const scratchDir = path.resolve('scratch');
if (!fs.existsSync(scratchDir)) fs.mkdirSync(scratchDir, { recursive: true });

const doc = `\\documentclass{article}
\\usepackage{hyperref}
\\begin{document}
\\tableofcontents
\\newpage
\\section{Prima Sezione}\\label{sec:prima}
Testo della prima sezione con link a \\href{https://example.com}{Example} e \\ref{sec:seconda}.
\\newpage
\\section{Seconda Sezione}\\label{sec:seconda}
Testo della seconda sezione con link a \\ref{sec:prima}.
\\end{document}`;

fs.writeFileSync(path.join(scratchDir, 'test_links.tex'), doc, 'utf8');

const res = await compiler.compile(scratchDir, 'test_links.tex', 'latexmk');
console.log('Compile success:', res.success);
console.log('PDF path:', res.pdfPath);
