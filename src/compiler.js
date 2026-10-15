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
    const isInsideAppunti = (rel) => /(?:^|[/\\])appunti(?:[/\\]|$)/i.test(rel);
    const norm = (p) => (p || '').replace(/\\/g, '/');

    // 1. If preferredFile is provided, check if it directly contains \documentclass
    if (preferredFile) {
      const fullPref = path.join(projectDir, preferredFile);
      if (fs.existsSync(fullPref) && !isInsideAppunti(preferredFile)) {
        try {
          const content = fs.readFileSync(fullPref, 'utf8');
          if (content.includes('\\documentclass')) {
            return norm(preferredFile);
          }
        } catch {}
      }

      // 2. Search upwards from preferredFile's directory up to projectDir
      // to find the root document that includes/governs this section or subfolder
      let curDir = path.dirname(fullPref);
      while (curDir.length >= projectDir.length) {
        try {
          const items = fs.readdirSync(curDir);
          for (const item of items) {
            if (item.endsWith('.tex')) {
              const fullItem = path.join(curDir, item);
              const rel = norm(path.relative(projectDir, fullItem));
              if (isInsideAppunti(rel)) continue;
              const content = fs.readFileSync(fullItem, 'utf8');
              if (content.includes('\\documentclass')) {
                return rel;
              }
            }
          }
        } catch {}
        if (curDir === projectDir) break;
        const parentDir = path.dirname(curDir);
        if (parentDir === curDir) break;
        curDir = parentDir;
      }
    }

    try {
      // 3. Check projectDir root directory for main.tex or any root file with \documentclass
      const rootItems = fs.readdirSync(projectDir, { withFileTypes: true });
      for (const item of rootItems) {
        if (item.isFile() && item.name.endsWith('.tex')) {
          try {
            const content = fs.readFileSync(path.join(projectDir, item.name), 'utf8');
            if (content.includes('\\documentclass')) {
              return item.name;
            }
          } catch {}
        }
      }
      if (fs.existsSync(path.join(projectDir, 'main.tex'))) {
        return 'main.tex';
      }

      // 4. Walk the project directories for root document
      const walk = (dir) => {
        let results = [];
        const list = fs.readdirSync(dir, { withFileTypes: true });
        for (const item of list) {
          if (item.name.startsWith('.') || item.name === 'build' || item.name === 'node_modules') continue;
          const full = path.join(dir, item.name);
          if (item.isDirectory()) {
            results = results.concat(walk(full));
          } else if (item.name.endsWith('.tex')) {
            results.push(norm(path.relative(projectDir, full)));
          }
        }
        return results;
      };

      const texFiles = walk(projectDir);
      const nonAppuntiFiles = texFiles.filter((rel) => !isInsideAppunti(rel));
      const pool = nonAppuntiFiles.length > 0 ? nonAppuntiFiles : texFiles;

      // Prioritize files containing \documentclass outside /Appunti
      for (const rel of pool) {
        try {
          const content = fs.readFileSync(path.join(projectDir, rel), 'utf8');
          if (content.includes('\\documentclass')) {
            return rel;
          }
        } catch {}
      }

      // Fallback to main.tex or first .tex file in pool
      if (pool.includes('main.tex')) return 'main.tex';
      return pool[0] || 'main.tex';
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
        errors: [{ line: null, message: 'Nessun compilatore LaTeX (latexmk o pdflatex) trovato nel PATH di sistema.', file: targetFile }],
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
    if (engine === 'pdflatex') {
      command = `pdflatex -synctex=1 -interaction=nonstopmode -file-line-error -output-directory=build "${fileNameOnly}"`;
    } else if (engine === 'xelatex') {
      if (compiler === 'latexmk') {
        command = `latexmk -xelatex -interaction=nonstopmode -synctex=1 -file-line-error -outdir=build "${fileNameOnly}"`;
      } else {
        command = `xelatex -synctex=1 -interaction=nonstopmode -file-line-error -output-directory=build "${fileNameOnly}"`;
      }
    } else if (compiler === 'latexmk') {
      command = `latexmk -pdf -interaction=nonstopmode -synctex=1 -file-line-error -outdir=build "${fileNameOnly}"`;
    } else {
      command = `pdflatex -synctex=1 -interaction=nonstopmode -file-line-error -output-directory=build "${fileNameOnly}"`;
    }

    const startTime = Date.now();
    let stdout = '';
    let stderr = '';
    let success = false;

    const parentDir = path.dirname(projectDir);
    const sep = path.delimiter;
    const texinputs = `.${sep}${fileDirAbs}${sep}${projectDir}${sep}${parentDir}${sep}${process.env.TEXINPUTS || ''}`;

    try {
      const res = await execAsync(command, {
        cwd: fileDirAbs,
        timeout: 60000,
        env: { ...process.env, TEXINPUTS: texinputs }
      });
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

    // Read the primary build log file from build/
    // In multi-pass builds (latexmk), the .log file contains the output of the final pass
    const logFilePath = path.join(buildDir, fileNameOnly.replace(/\.tex$/i, '.log'));
    let logFileContent = '';
    if (fs.existsSync(logFilePath)) {
      try {
        logFileContent = fs.readFileSync(logFilePath, 'utf8');
      } catch {}
    }

    // Parse structured errors & warnings
    const parsedFromLog = this.parseLogOutput(logFileContent, targetFile, projectDir);
    const parsedFromConsole = this.parseLogOutput(fullLogs, targetFile, projectDir);

    // Primary errors come from log file if available, supplemented by console output
    let errors = parsedFromLog.errors.length > 0 ? parsedFromLog.errors : parsedFromConsole.errors;
    let rawWarnings = [...parsedFromLog.warnings, ...parsedFromConsole.warnings];
    let warnings = this.deduplicateWarnings(rawWarnings);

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
    const candidatePdfExists = candidatePdf && fs.existsSync(candidatePdf);
    const isPdfFresh = candidatePdfExists && (fs.statSync(candidatePdf).mtimeMs >= startTime - 2000);

    // Compilation is considered successful if:
    // 1. Process exited with code 0 (success) AND the PDF exists, OR
    // 2. Candidate PDF exists and was updated fresh during this compile run
    let isReallySuccessful = false;
    if (success && candidatePdfExists) {
      isReallySuccessful = true;
      // If compiler exited cleanly with 0 and produced PDF, demote any transient parsed errors
      if (errors.length > 0) {
        for (const err of errors) {
          warnings.push({
            file: err.file,
            line: err.line,
            message: `${err.message} (Recuperato automaticamente)`,
            type: 'warning'
          });
        }
        errors = [];
      }
    } else if (isPdfFresh) {
      // PDF was generated or updated fresh in this compile run despite non-zero compiler exit code
      isReallySuccessful = true;
    }

    if (isReallySuccessful && candidatePdfExists) {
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

    // Fallback: If compilation failed but no specific errors were captured, extract a clear failure message
    if (!isReallySuccessful && errors.length === 0) {
      let fallbackMsg = 'Compilazione fallita.';
      const failMatch = fullLogs.match(/Latexmk:\s*(.*)/i) || fullLogs.match(/Fatal error.*|Error:\s*(.*)/i);
      if (failMatch) {
        fallbackMsg = failMatch[1] || failMatch[0];
      } else if (stderr.trim()) {
        fallbackMsg = stderr.trim().split('\n')[0];
      }
      errors.push({
        file: targetFile,
        line: null,
        message: fallbackMsg.trim(),
        errorSnippet: '',
        type: 'error'
      });
    }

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

  /**
   * Intelligently parses LaTeX logs and compiler output into structured errors and warnings.
   */
  parseLogOutput(logs, defaultFile, projectDir = null) {
    const errors = [];
    const warnings = [];
    if (!logs) return { errors, warnings };

    const lines = logs.split(/\r?\n/);
    const seenErrors = new Set();
    const seenWarnings = new Set();

    const normalizeFilePath = (rawPath) => {
      if (!rawPath) return defaultFile;
      let cleaned = rawPath.trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
      if (cleaned.startsWith('./')) cleaned = cleaned.slice(2);
      if (projectDir) {
        const normProj = projectDir.replace(/\\/g, '/').replace(/\/+$/, '');
        if (cleaned.startsWith(normProj + '/')) {
          cleaned = cleaned.slice(normProj.length + 1);
        }
      }
      return cleaned || defaultFile;
    };

    const fileStack = [defaultFile];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      // Track file paren nesting: (./subfolder/chapter.tex
      const fileOpenMatch = line.match(/\((["']?[^()\s"]+\.(?:tex|sty|cls|aux|bbl|bib)["']?)/);
      if (fileOpenMatch) {
        const opened = normalizeFilePath(fileOpenMatch[1]);
        if (opened.endsWith('.tex') || opened.endsWith('.sty') || opened.endsWith('.cls')) {
          fileStack.push(opened);
        }
      }
      if (line.includes(')') && fileStack.length > 1) {
        const closes = (line.match(/\)/g) || []).length;
        const opens = (line.match(/\(/g) || []).length;
        if (closes > opens) {
          for (let c = 0; c < Math.min(closes - opens, fileStack.length - 1); c++) {
            fileStack.pop();
          }
        }
      }

      const currentFile = fileStack[fileStack.length - 1] || defaultFile;

      // 1. -file-line-error format: "filepath:lineno: error/warning message"
      // Example: ./main.tex:24: Undefined control sequence.
      const fileLineMatch = trimmed.match(/^([a-zA-Z0-9_\-./\\:\s]+?\.(?:tex|sty|cls|bib)):(\d+):\s*(.*)$/);
      if (fileLineMatch) {
        const errorFile = normalizeFilePath(fileLineMatch[1]);
        const lineNum = parseInt(fileLineMatch[2], 10);
        let message = fileLineMatch[3].trim();

        const isWarning = message.startsWith('Warning:') || 
                          message.startsWith('LaTeX Warning:') || 
                          message.includes('Warning:');

        let errorSnippet = '';
        for (let j = i + 1; j < Math.min(lines.length, i + 15); j++) {
          const ahead = lines[j].trim();
          if (ahead.startsWith('l.') || ahead.match(/^l\.(\d+)/)) {
            errorSnippet = ahead;
            break;
          }
          if (ahead.startsWith('!') || ahead.match(/^[a-zA-Z0-9_\-./\\]+\.(?:tex|sty|cls):\d+:/)) {
            break;
          }
        }

        if (isWarning) {
          const key = `${errorFile}:${lineNum}:${message}`;
          if (!seenWarnings.has(key)) {
            seenWarnings.add(key);
            warnings.push({
              file: errorFile,
              line: lineNum,
              message,
              type: 'warning'
            });
          }
        } else {
          if (message.startsWith('! ')) message = message.slice(2);
          const key = `${errorFile}:${lineNum}:${message}`;
          if (!seenErrors.has(key)) {
            seenErrors.add(key);
            errors.push({
              file: errorFile,
              line: lineNum,
              message,
              errorSnippet,
              type: 'error'
            });
          }
        }
        continue;
      }

      // 2. Classic TeX error format: "! <message>"
      if (trimmed.startsWith('! ')) {
        const rawMsg = trimmed.slice(2).trim();

        // Skip non-actionable summary lines
        if (
          rawMsg.startsWith('==> Fatal error occurred') ||
          rawMsg.includes('no output PDF file produced')
        ) {
          continue;
        }

        // Check if this is a warning or package info starting with "! "
        if (
          rawMsg.startsWith('LaTeX Warning') ||
          rawMsg.startsWith('LaTeX Font Warning') ||
          rawMsg.includes(' Warning:') ||
          rawMsg.includes(' Info:') ||
          rawMsg.startsWith('pdfTeX warning')
        ) {
          const key = `${currentFile}:${rawMsg}`;
          if (!seenWarnings.has(key)) {
            seenWarnings.add(key);
            warnings.push({
              file: currentFile,
              line: null,
              message: rawMsg,
              type: 'warning'
            });
          }
          continue;
        }

        if (rawMsg === 'Emergency stop.' && errors.length > 0) {
          continue;
        }

        let lineNum = null;
        let errorSnippet = '';
        let message = rawMsg;

        for (let j = i + 1; j < Math.min(lines.length, i + 25); j++) {
          const nextTrimmed = lines[j].trim();
          const lMatch = nextTrimmed.match(/^l\.(\d+)\s*(.*)$/);
          if (lMatch) {
            lineNum = parseInt(lMatch[1], 10);
            errorSnippet = nextTrimmed;
            break;
          }
          if (nextTrimmed.startsWith('! ') || nextTrimmed.match(/^[a-zA-Z0-9_\-./\\]+\.(?:tex|sty|cls):\d+:/)) {
            break;
          }
        }

        const key = `${currentFile}:${lineNum || 'null'}:${message}`;
        if (!seenErrors.has(key)) {
          seenErrors.add(key);
          errors.push({
            file: currentFile,
            line: lineNum, // integer or null, NEVER fake 1!
            message,
            errorSnippet,
            type: 'error'
          });
        }
        continue;
      }

      // 3. LaTeX & Package Warnings
      if (
        trimmed.startsWith('LaTeX Warning:') ||
        trimmed.startsWith('LaTeX Font Warning:') ||
        trimmed.includes(' Warning:') ||
        trimmed.startsWith('Package rerunfilecheck Warning:')
      ) {
        let lineNum = null;
        const lineMatch = trimmed.match(/input line\s+(\d+)/i) || trimmed.match(/lines?\s+(\d+)/i);
        if (lineMatch) lineNum = parseInt(lineMatch[1], 10);

        const key = `${currentFile}:${lineNum || 'null'}:${trimmed}`;
        if (!seenWarnings.has(key)) {
          seenWarnings.add(key);
          warnings.push({
            file: currentFile,
            line: lineNum,
            message: trimmed,
            type: 'warning'
          });
        }
        continue;
      }

      // 4. Overfull / Underfull \hbox
      if (trimmed.startsWith('Overfull \\hbox') || trimmed.startsWith('Underfull \\hbox')) {
        let lineNum = null;
        const lineMatch = trimmed.match(/lines?\s+(\d+)/i);
        if (lineMatch) lineNum = parseInt(lineMatch[1], 10);

        const key = `${currentFile}:${lineNum || 'null'}:${trimmed}`;
        if (!seenWarnings.has(key)) {
          seenWarnings.add(key);
          warnings.push({
            file: currentFile,
            line: lineNum,
            message: trimmed,
            type: 'warning'
          });
        }
      }

      // 5. Latexmk specific error lines
      if (trimmed.startsWith('Latexmk:') && (
        trimmed.toLowerCase().includes('could not find file') ||
        trimmed.toLowerCase().includes('missing input file') ||
        trimmed.toLowerCase().includes('failure') ||
        trimmed.toLowerCase().includes('error')
      )) {
        const cleanMsg = trimmed.replace(/^Latexmk:\s*/i, '');
        const key = `${defaultFile}:null:${cleanMsg}`;
        if (!seenErrors.has(key)) {
          seenErrors.add(key);
          errors.push({
            file: defaultFile,
            line: null,
            message: cleanMsg,
            errorSnippet: '',
            type: 'error'
          });
        }
      }
    }

    return { errors, warnings };
  }

  deduplicateWarnings(warningsList) {
    const seen = new Set();
    const result = [];
    for (const w of warningsList) {
      const msg = typeof w === 'string' ? w : w.message;
      const key = `${w.file || ''}:${w.line || ''}:${msg}`;
      if (!seen.has(key)) {
        seen.add(key);
        result.push(w);
      }
    }
    return result.slice(0, 50);
  }

  parseErrors(logs, defaultFile) {
    return this.parseLogOutput(logs, defaultFile).errors;
  }

  parseWarnings(logs) {
    return this.parseLogOutput(logs).warnings;
  }
}
