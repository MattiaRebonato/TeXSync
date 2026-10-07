import { exec } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import util from 'node:util';

const execAsync = util.promisify(exec);

export class LaTeXCompiler {
  constructor() {
    this.compilerBin = null;
  }

  async detectCompiler() {
    if (this.compilerBin) return this.compilerBin;

    try {
      await execAsync('latexmk -v');
      this.compilerBin = 'latexmk';
      return 'latexmk';
    } catch {
      try {
        await execAsync('pdflatex -v');
        this.compilerBin = 'pdflatex';
        return 'pdflatex';
      } catch {
        this.compilerBin = 'none';
        return 'none';
      }
    }
  }

  findRootDocument(projectDir, preferredFile = null) {
    if (preferredFile && fs.existsSync(path.join(projectDir, preferredFile))) {
      return preferredFile;
    }

    try {
      const walk = (dir) => {
        let results = [];
        const list = fs.readdirSync(dir, { withFileTypes: true });
        for (const item of list) {
          if (item.name.startsWith('.') || item.name === 'build' || item.name === 'node_modules') continue;
          const full = path.join(dir, item.name);
          if (item.isDirectory()) {
            results = results.concat(walk(full));
          } else if (item.name.endsWith('.tex')) {
            results.push(path.relative(projectDir, full).split(path.sep).join('/'));
          }
        }
        return results;
      };

      const texFiles = walk(projectDir);
      // Prioritize files containing \documentclass
      for (const rel of texFiles) {
        try {
          const content = fs.readFileSync(path.join(projectDir, rel), 'utf8');
          if (content.includes('\\documentclass')) {
            return rel;
          }
        } catch {}
      }

      // Fallback to main.tex or first .tex file
      if (texFiles.includes('main.tex')) return 'main.tex';
      return texFiles[0] || 'main.tex';
    } catch {
      return 'main.tex';
    }
  }

  /**
   * Compiles the LaTeX project located at projectDir.
   * @param {string} projectDir Root directory containing LaTeX source files
   * @param {string} [mainFile] Chosen entry point tex file
   * @param {string} [engine='latexmk'] Compiler engine: latexmk | pdflatex | xelatex
   * @returns {Promise<{ success: boolean, pdfPath: string|null, errors: Array<{line: number, message: string, file: string}>, warnings: string[], logs: string, compiledFile: string }>}
   */
  async compile(projectDir, mainFile = null, engine = 'latexmk') {
    const targetFile = this.findRootDocument(projectDir, mainFile);
    console.log(`[LaTeXCompiler] Compiling root file: "${targetFile}" with engine: "${engine}"`);

    const compiler = await this.detectCompiler();
    if (compiler === 'none') {
      return {
        success: false,
        pdfPath: null,
        errors: [{ line: 1, message: 'Nessun compilatore LaTeX (latexmk o pdflatex) trovato nel PATH di sistema.', file: targetFile }],
        warnings: [],
        logs: 'Installa TeX Live o MiKTeX per abilitare la compilazione locale.',
        compiledFile: targetFile
      };
    }

    const targetFileDir = path.dirname(targetFile); // directory of the file relative to projectDir
    const fileDirAbs = path.resolve(projectDir, targetFileDir);
    const fileNameOnly = path.basename(targetFile);

    const buildDir = path.join(fileDirAbs, 'build');
    if (!fs.existsSync(buildDir)) {
      fs.mkdirSync(buildDir, { recursive: true });
    }

    let command = '';
    if (compiler === 'latexmk') {
      if (engine === 'xelatex') {
        command = `latexmk -xelatex -interaction=nonstopmode -synctex=1 -f -g -outdir=build "${fileNameOnly}"`;
      } else {
        command = `latexmk -pdf -interaction=nonstopmode -synctex=1 -f -g -outdir=build "${fileNameOnly}"`;
      }
    } else if (engine === 'xelatex') {
      command = `xelatex -synctex=1 -interaction=nonstopmode -output-directory=build "${fileNameOnly}"`;
    } else {
      command = `pdflatex -synctex=1 -interaction=nonstopmode -output-directory=build "${fileNameOnly}"`;
    }

    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let success = false;

    try {
      const res = await execAsync(command, { cwd: fileDirAbs, timeout: 60000 });
      stdout = res.stdout || '';
      stderr = res.stderr || '';
      success = true;
    } catch (err) {
      stdout = err.stdout || '';
      stderr = err.stderr || err.message;
      success = false;
    }

    const durationMs = Date.now() - startTime;
    let fullLogs = `${stdout}\n${stderr}`;
    let errors = this.parseErrors(fullLogs, targetFile);

    // Fallback: If no errors were parsed from stdout/stderr, inspect the build log file
    const logFilePath = path.join(buildDir, fileNameOnly.replace(/\.tex$/i, '.log'));
    if (errors.length === 0 && fs.existsSync(logFilePath)) {
      try {
        const logContent = fs.readFileSync(logFilePath, 'utf8');
        const logErrors = this.parseErrors(logContent, targetFile);
        if (logErrors.length > 0) {
          errors = logErrors;
        }
      } catch {}
    }

    const warnings = this.parseWarnings(fullLogs);

    // Locate PDF output
    const basePdfName = fileNameOnly.replace(/\.tex$/i, '.pdf');
    const expectedPdfInFileDir = path.join(fileDirAbs, basePdfName);

    const primaryBuildPdf = path.join(buildDir, basePdfName);
    const nestedBuildPdf = path.join(buildDir, targetFile.replace(/\.tex$/i, '.pdf'));
    const rootProjectPdf = path.join(projectDir, basePdfName);

    let candidatePdf = null;
    if (fs.existsSync(primaryBuildPdf)) {
      candidatePdf = primaryBuildPdf;
    } else if (fs.existsSync(nestedBuildPdf)) {
      candidatePdf = nestedBuildPdf;
    } else if (fs.existsSync(expectedPdfInFileDir)) {
      candidatePdf = expectedPdfInFileDir;
    } else if (fs.existsSync(rootProjectPdf)) {
      candidatePdf = rootProjectPdf;
    }

    let pdfPath = null;
    let pdfRelativePath = null;

    // Check if the candidate PDF was generated or updated in this compile run
    const isPdfFresh = candidatePdf && fs.existsSync(candidatePdf) && (fs.statSync(candidatePdf).mtimeMs >= startTime - 2000);
    const fatalErrors = errors.filter(e => e.message && !e.message.toLowerCase().includes('warning'));

    if (candidatePdf && fs.existsSync(candidatePdf)) {
      try {
        // Ensure the directory where the source .tex file is located has the PDF
        fs.mkdirSync(path.dirname(expectedPdfInFileDir), { recursive: true });
        if (candidatePdf !== expectedPdfInFileDir) {
          fs.copyFileSync(candidatePdf, expectedPdfInFileDir);
        }
        pdfPath = expectedPdfInFileDir;
        pdfRelativePath = path.relative(projectDir, expectedPdfInFileDir).split(path.sep).join('/');

        // Copy synctex.gz if it exists in build
        const baseSynctex = basePdfName.replace(/\.pdf$/i, '.synctex.gz');
        const buildSynctex = path.join(buildDir, baseSynctex);
        const fileSynctex = path.join(fileDirAbs, baseSynctex);
        if (fs.existsSync(buildSynctex) && buildSynctex !== fileSynctex) {
          try { fs.copyFileSync(buildSynctex, fileSynctex); } catch {}
        }
      } catch (copyErr) {
        console.warn(`[LaTeXCompiler] Could not copy PDF to file directory: ${copyErr.message}`);
        pdfPath = candidatePdf;
        pdfRelativePath = path.relative(projectDir, candidatePdf).split(path.sep).join('/');
      }
    }

    const isReallySuccessful = (success || isPdfFresh) && fatalErrors.length === 0;

    const logSummary = isReallySuccessful && pdfRelativePath 
      ? `\n>>> [TeXSync] PDF generato con successo nella cartella del file: "${pdfRelativePath}" (${(durationMs / 1000).toFixed(2)}s)\n`
      : `\n>>> [TeXSync] Compilazione fallita (${(durationMs / 1000).toFixed(2)}s)\n`;

    return {
      success: isReallySuccessful,
      pdfPath: isReallySuccessful ? pdfPath : null,
      pdfRelativePath: isReallySuccessful ? pdfRelativePath : null,
      durationMs,
      errors,
      warnings,
      logs: fullLogs + logSummary,
      compiledFile: targetFile
    };
  }

  /**
   * Cleans auxiliary LaTeX build artifacts from project and build directory.
   */
  cleanAuxFiles(projectDir) {
    const buildDir = path.join(projectDir, 'build');
    if (fs.existsSync(buildDir)) {
      try {
        fs.rmSync(buildDir, { recursive: true, force: true });
      } catch (e) {
        console.warn('[LaTeXCompiler] Failed to delete build folder:', e.message);
      }
    }

    const auxExts = ['.aux', '.log', '.fls', '.fdb_latexmk', '.out', '.toc', '.synctex.gz', '.bbl', '.blg', '.nav', '.snm'];
    try {
      const walkAndClean = (dir) => {
        const items = fs.readdirSync(dir, { withFileTypes: true });
        for (const item of items) {
          if (item.name === 'node_modules' || item.name === '.git') continue;
          const full = path.join(dir, item.name);
          if (item.isDirectory()) {
            walkAndClean(full);
          } else if (auxExts.some(ext => item.name.endsWith(ext))) {
            try { fs.unlinkSync(full); } catch {}
          }
        }
      };
      walkAndClean(projectDir);
    } catch {}
  }

  parseErrors(logs, defaultFile) {
    const errors = [];
    const lines = logs.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith('! ')) {
        const message = line.substring(2);
        let lineNum = null;
        let file = defaultFile;

        // Look ahead for "l.<number>"
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j++) {
          const match = lines[j].match(/^l\.(\d+)/);
          if (match) {
            lineNum = parseInt(match[1], 10);
            break;
          }
        }

        errors.push({
          line: lineNum || 1,
          message,
          file
        });
      }
    }

    return errors;
  }

  parseWarnings(logs) {
    const warnings = [];
    const lines = logs.split(/\r?\n/);
    for (const line of lines) {
      if (line.includes('LaTeX Warning:') || line.includes('Package rerunfilecheck Warning:')) {
        warnings.push(line.trim());
      }
    }
    return warnings.slice(0, 15);
  }
}
