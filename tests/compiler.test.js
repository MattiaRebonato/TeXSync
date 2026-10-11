import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { LaTeXCompiler } from '../src/compiler.js';

describe('LaTeXCompiler Output Location Tests', () => {
  const compiler = new LaTeXCompiler();
  const testDir = path.resolve('tests/tmp_compile_test');

  beforeAll(() => {
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
    fs.mkdirSync(testDir, { recursive: true });
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) fs.rmSync(testDir, { recursive: true, force: true });
  });

  it('compiles main.tex and places the PDF directly in the file directory', async () => {
    const mainTex = `\\documentclass{article}
\\begin{document}
Test Root Document
\\end{document}`;
    fs.writeFileSync(path.join(testDir, 'main.tex'), mainTex, 'utf8');

    const result = await compiler.compile(testDir, 'main.tex', 'pdflatex');
    expect(result.success).toBe(true);

    const expectedPdf = path.join(testDir, 'main.pdf');
    expect(fs.existsSync(expectedPdf)).toBe(true);
    expect(result.pdfPath).toBe(expectedPdf);
    expect(result.pdfRelativePath).toBe('main.pdf');
  });

  it('compiles a file in a subfolder and places the PDF inside that subfolder', async () => {
    const subDir = path.join(testDir, 'subfolder');
    fs.mkdirSync(subDir, { recursive: true });

    const chapterTex = `\\documentclass{article}
\\begin{document}
Test Subfolder Document
\\end{document}`;
    fs.writeFileSync(path.join(subDir, 'chapter.tex'), chapterTex, 'utf8');

    const result = await compiler.compile(testDir, 'subfolder/chapter.tex', 'pdflatex');
    expect(result.success).toBe(true);

    const expectedSubPdf = path.join(subDir, 'chapter.pdf');
    expect(fs.existsSync(expectedSubPdf)).toBe(true);
    expect(result.pdfPath).toBe(expectedSubPdf);
    expect(result.pdfRelativePath).toBe('subfolder/chapter.pdf');
  });

  it('cleans auxiliary build artifacts', () => {
    compiler.cleanAuxFiles(testDir);
    expect(fs.existsSync(path.join(testDir, 'build'))).toBe(false);
  });

  it('findRootDocument ignores files inside /Appunti and chooses main document', () => {
    const appuntiDir = path.join(testDir, 'Appunti');
    fs.mkdirSync(appuntiDir, { recursive: true });
    fs.writeFileSync(
      path.join(appuntiDir, 'lezione_1.tex'),
      '\\documentclass{article}\n\\begin{document}Note 1\\end{document}',
      'utf8'
    );
    fs.writeFileSync(
      path.join(appuntiDir, 'lezione_2.tex'),
      '\\documentclass{article}\n\\begin{document}Note 2\\end{document}',
      'utf8'
    );

    // With main.tex present in root
    const rootDoc = compiler.findRootDocument(testDir);
    expect(rootDoc).toBe('main.tex');

    // Even if preferredFile is inside /Appunti, it should be ignored and fallback to principal
    const preferredAppunti = compiler.findRootDocument(testDir, 'Appunti/lezione_1.tex');
    expect(preferredAppunti).toBe('main.tex');
  });

  it('findRootDocument correctly prioritizes root documents with documentclass over subfolders', () => {
    const sectionsDir = path.join(testDir, 'sections');
    fs.mkdirSync(sectionsDir, { recursive: true });
    fs.writeFileSync(path.join(sectionsDir, 'intro.tex'), 'Introduction section without docclass', 'utf8');

    const rootDoc = compiler.findRootDocument(testDir);
    expect(rootDoc).toBe('main.tex');
  });
});
