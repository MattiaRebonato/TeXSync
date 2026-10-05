import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { LaTeXCompiler } from '../src/compiler.js';

describe('SyncTeX Forward and Backward Integration Tests', () => {
  const compiler = new LaTeXCompiler();
  const testDir = path.resolve('tests/tmp_synctex_test');

  beforeAll(async () => {
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
    fs.mkdirSync(path.join(testDir, 'sections'), { recursive: true });

    // Multi-file LaTeX project
    const mainTex = `\\documentclass{article}
\\begin{document}
Prima riga del documento principale.
\\newpage
\\input{sections/capitolo1.tex}
\\end{document}`;

    const chapTex = `\\section{Capitolo 1}
Questo e il testo del capitolo 1 nel sottofile.`;

    fs.writeFileSync(path.join(testDir, 'main.tex'), mainTex, 'utf8');
    fs.writeFileSync(path.join(testDir, 'sections', 'capitolo1.tex'), chapTex, 'utf8');

    // Compile with SyncTeX enabled
    await compiler.compile(testDir, 'main.tex', 'pdflatex');
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('generates synctex.gz alongside the compiled PDF', () => {
    expect(fs.existsSync(path.join(testDir, 'main.pdf'))).toBe(true);
    const synctexInRoot = fs.existsSync(path.join(testDir, 'main.synctex.gz'));
    const synctexInBuild = fs.existsSync(path.join(testDir, 'build', 'main.synctex.gz'));
    expect(synctexInRoot || synctexInBuild).toBe(true);
  });

  it('performs forward search (editor line -> PDF position)', async () => {
    const pdfPath = path.join(testDir, 'main.pdf');
    const buildDir = path.join(testDir, 'build');

    const result = await new Promise((resolve) => {
      execFile('synctex', ['view', '-i', '2:1:sections/capitolo1.tex', '-o', pdfPath, '-d', buildDir], { cwd: testDir }, (err, stdout, stderr) => {
        const out = stdout || stderr || '';
        const pageMatch = out.match(/Page:(\d+)/i);
        const yMatch = out.match(/y:([\d.-]+)/i);
        resolve({
          page: pageMatch ? parseInt(pageMatch[1], 10) : null,
          y: yMatch ? parseFloat(yMatch[1]) : null
        });
      });
    });

    expect(result.page).toBe(2);
    expect(result.y).toBeGreaterThan(0);
  });

  it('performs backward search (PDF coordinates -> source subfile)', async () => {
    const pdfPath = path.join(testDir, 'main.pdf');
    const buildDir = path.join(testDir, 'build');

    const result = await new Promise((resolve) => {
      execFile('synctex', ['edit', '-o', `2:150:150:${pdfPath}`, '-d', buildDir], { cwd: testDir }, (err, stdout, stderr) => {
        const out = stdout || stderr || '';
        const inputMatch = out.match(/Input:(.+)/i);
        const lineMatch = out.match(/Line:(\d+)/i);
        resolve({
          input: inputMatch ? inputMatch[1].trim() : null,
          line: lineMatch ? parseInt(lineMatch[1], 10) : null
        });
      });
    });

    expect(result.input).toBeTruthy();
    expect(result.input.toLowerCase()).toContain('capitolo1');
    expect(result.line).toBeGreaterThan(0);
  });
});
