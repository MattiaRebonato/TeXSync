import { describe, it, expect } from 'vitest';
import { LaTeXCompiler } from '../src/compiler.js';

describe('LaTeXCompiler Error & Warning Parsing Tests', () => {
  const compiler = new LaTeXCompiler();

  it('correctly parses -file-line-error format with exact file and line', () => {
    const log = `./sections/intro.tex:14: Undefined control sequence.
<argument> \\invalidcommand
l.14 \\invalidcommand`;

    const { errors, warnings } = compiler.parseLogOutput(log, 'main.tex');
    expect(errors.length).toBe(1);
    expect(errors[0].file).toBe('sections/intro.tex');
    expect(errors[0].line).toBe(14);
    expect(errors[0].message).toBe('Undefined control sequence.');
    expect(errors[0].errorSnippet).toContain('\\invalidcommand');
    expect(warnings.length).toBe(0);
  });

  it('does NOT treat LaTeX Warning or package warnings as fatal errors', () => {
    const log = `LaTeX Warning: Reference 'fig:arch' on page 2 undefined on input line 45.
Package hyperref Warning: Token not allowed in a PDF string on input line 88.
Overfull \\hbox (12.4pt too wide) in paragraph at lines 10--15
! Package amsmath Warning: Foreign command \\atop.`;

    const { errors, warnings } = compiler.parseLogOutput(log, 'main.tex');
    expect(errors.length).toBe(0);
    expect(warnings.length).toBeGreaterThanOrEqual(3);
    expect(warnings.some(w => w.message.includes('Reference'))).toBe(true);
    expect(warnings.some(w => w.line === 45)).toBe(true);
  });

  it('does NOT assign line 1 when line number is unknown', () => {
    const log = `! LaTeX Error: File 'nonexistent.sty' not found.
Type X to quit or <RETURN> to proceed.`;

    const { errors } = compiler.parseLogOutput(log, 'main.tex');
    expect(errors.length).toBe(1);
    expect(errors[0].line).toBeNull();
    expect(errors[0].message).toContain("File 'nonexistent.sty' not found.");
  });

  it('ignores summary lines such as fatal error summary notice', () => {
    const log = `! ==> Fatal error occurred, no output PDF file produced!
Transcript written on build/main.log.`;

    const { errors } = compiler.parseLogOutput(log, 'main.tex');
    expect(errors.length).toBe(0);
  });

  it('tracks nested input files from paren stack', () => {
    const log = `(./chapters/methods.tex
! Undefined control sequence.
l.22 \\wrongmacro
)`;

    const { errors } = compiler.parseLogOutput(log, 'main.tex');
    expect(errors.length).toBe(1);
    expect(errors[0].file).toBe('chapters/methods.tex');
    expect(errors[0].line).toBe(22);
  });
});
