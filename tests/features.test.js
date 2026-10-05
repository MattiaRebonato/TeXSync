import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Extra Features: Image Preview & LaTeX Formatter', () => {
  const TEST_ROOM = 'test-room-features';
  const TEST_DIR = path.join(__dirname, 'tmp_features_project');
  let serverInstance;
  let app;

  beforeAll(async () => {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    const { createServer } = await import('../src/server.js');
    const started = createServer({ port: 19992, dataDir: TEST_DIR, projectDir: TEST_DIR });
    serverInstance = started.server;
    app = started.app;
    await new Promise(r => serverInstance.listen(19992, r));
  });

  afterAll(async () => {
    if (serverInstance) {
      await new Promise(r => serverInstance.close(r));
    }
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it('1. Image Route: serves binary images from project workspace with proper MIME', async () => {
    const figuresDir = path.join(TEST_DIR, 'figures');
    fs.mkdirSync(figuresDir, { recursive: true });
    const dummyPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    fs.writeFileSync(path.join(figuresDir, 'schema.png'), dummyPng);

    const res = await fetch(`http://127.0.0.1:19992/api/file/${TEST_ROOM}/figures/schema.png`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/png');
    const buf = Buffer.from(await res.arrayBuffer());
    expect(buf).toEqual(dummyPng);
  });

  it('2. Image Route: returns 404 for non-existent image assets', async () => {
    const res = await fetch(`http://127.0.0.1:19992/api/file/${TEST_ROOM}/figures/non_existent.png`);
    expect(res.status).toBe(404);
  });

  it('3. LaTeX Formatter: properly indents nested environments and preserves verbatim blocks', async () => {
    // Extract formatLatexCode from public/app.js or test identical logic
    const appJsContent = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
    const formatFuncMatch = appJsContent.match(/function formatLatexCode\([\s\S]+?\n\}/);
    expect(formatFuncMatch).toBeTruthy();

    const formatLatexCode = new Function(`${formatFuncMatch[0]}; return formatLatexCode;`)();

    const input = `\\documentclass{article}
\\begin{document}
\\section{Test}
\\begin{itemize}
\\item Item 1
\\begin{enumerate}
\\item Sub item
\\end{enumerate}
\\item Item 2
\\end{itemize}
\\begin{verbatim}
  raw text with    indent
\\end{verbatim}
\\end{document}`;

    const formatted = formatLatexCode(input, 2);
    expect(formatted).toContain('\\begin{itemize}');
    expect(formatted).toContain('  \\item Item 1');
    expect(formatted).toContain('  \\begin{enumerate}');
    expect(formatted).toContain('    \\item Sub item');
    expect(formatted).toContain('  \\end{enumerate}');
    expect(formatted).toContain('\\begin{verbatim}\n  raw text with    indent\n\\end{verbatim}');
  });

  it('4. LaTeX Error Diagnosis: correctly detects missing packages and syntax issues', async () => {
    const appJsContent = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
    const diagMatch = appJsContent.match(/function diagnoseLatexError\([\s\S]+?\n\}/);
    expect(diagMatch).toBeTruthy();

    const diagnoseLatexError = new Function(`${diagMatch[0]}; return diagnoseLatexError;`)();

    // Case A: Missing package (eqref -> amsmath)
    const errA = { line: 12, message: 'Undefined control sequence. \\eqref', errorSnippet: 'l.12 \\eqref{eq:1}' };
    const diagA = diagnoseLatexError(errA);
    expect(diagA.title).toContain('eqref');
    expect(diagA.fix).toBeTruthy();
    expect(diagA.fix.label).toContain('amsmath');

    // Case B: Underscore outside math mode
    const errB = { line: 24, message: 'Missing $ inserted', errorSnippet: 'l.24 logo_file.png' };
    const diagB = diagnoseLatexError(errB);
    expect(diagB.title).toContain('$');
    expect(diagB.fix).toBeTruthy();
    expect(diagB.fix.label).toContain('Sostituisci _');

    // Case C: Environment mismatch
    const errC = { line: 30, message: '\\begin{itemize} on input line 28 ended by \\end{enumerate}' };
    const diagC = diagnoseLatexError(errC);
    expect(diagC.title).toContain('itemize ≠ enumerate');
    expect(diagC.fix).toBeTruthy();
    expect(diagC.fix.label).toContain('\\end{itemize}');
  });
});

