import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Extra Features 2: Smart Autocomplete, Global Search & Version History', () => {
  const TEST_ROOM = 'test-room-history';
  const TEST_DIR = path.join(__dirname, 'tmp_features2_project');
  let serverInstance;

  beforeAll(async () => {
    fs.mkdirSync(TEST_DIR, { recursive: true });
    const { createServer } = await import('../src/server.js');
    const started = createServer({ port: 19993, dataDir: TEST_DIR, projectDir: TEST_DIR });
    serverInstance = started.server;
    await new Promise(r => serverInstance.listen(19993, r));
  });

  afterAll(async () => {
    if (serverInstance) {
      await new Promise(r => serverInstance.close(r));
    }
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  it('1. Snapshot API: can create, list, inspect, and restore project snapshots', async () => {
    // 1. Write an initial file to project
    const mainTex = path.join(TEST_DIR, 'main.tex');
    fs.writeFileSync(mainTex, '\\documentclass{article}\n\\begin{document}\nInitial Version\n\\end{document}', 'utf8');

    // Link room or populate via compile/load
    const linkRes = await fetch('http://127.0.0.1:19993/api/link-dir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roomName: TEST_ROOM, projectDir: TEST_DIR })
    });
    expect(linkRes.status).toBe(200);

    // 2. Create snapshot
    const createRes = await fetch(`http://127.0.0.1:19993/api/snapshots/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bozza Iniziale',
        author: 'Tester',
        description: 'Primo test di snapshot'
      })
    });
    expect(createRes.status).toBe(200);
    const createData = await createRes.json();
    expect(createData.success).toBe(true);
    expect(createData.snapshot.name).toBe('Bozza Iniziale');
    const snapId = createData.snapshot.id;
    expect(snapId).toBeDefined();

    // 3. List snapshots
    const listRes = await fetch(`http://127.0.0.1:19993/api/snapshots/${TEST_ROOM}`);
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.success).toBe(true);
    expect(listData.snapshots.length).toBeGreaterThanOrEqual(1);
    expect(listData.snapshots[0].id).toBe(snapId);

    // 4. Modify project file
    fs.writeFileSync(mainTex, '\\documentclass{article}\n\\begin{document}\nModified Version with Breaking Changes\n\\end{document}', 'utf8');

    // 5. Restore snapshot
    const restoreRes = await fetch(`http://127.0.0.1:19993/api/snapshots/${TEST_ROOM}/${snapId}/restore`, {
      method: 'POST'
    });
    expect(restoreRes.status).toBe(200);
    const restoreData = await restoreRes.json();
    expect(restoreData.success).toBe(true);

    // Verify file was restored on disk
    const contentAfter = fs.readFileSync(mainTex, 'utf8');
    expect(contentAfter).toContain('Initial Version');

    // 6. Delete snapshot
    const delRes = await fetch(`http://127.0.0.1:19993/api/snapshots/${TEST_ROOM}/${snapId}`, {
      method: 'DELETE'
    });
    expect(delRes.status).toBe(200);
    const delData = await delRes.json();
    expect(delData.success).toBe(true);
  });

  it('2. BibTeX & Label Extractor: correctly extracts citation keys and label tags for autocomplete', () => {
    const bibSample = `@article{knuth1984,
      author = {Donald E. Knuth},
      title = {Literate Programming},
      journal = {The Computer Journal},
      year = {1984}
    }
    @book{lamport1994,
      author = {Leslie Lamport},
      title = {LaTeX: A Document Preparation System},
      publisher = {Addison-Wesley},
      year = {1994}
    }`;

    const rawEntries = bibSample.split(/(?=@\w+\s*\{)/);
    const entries = [];
    for (const raw of rawEntries) {
      const headerMatch = raw.match(/@(\w+)\s*\{\s*([^,\s]+)\s*,([\s\S]*)/);
      if (!headerMatch) continue;

      const type = headerMatch[1].toLowerCase();
      const key = headerMatch[2].trim();
      const body = headerMatch[3];

      const getField = (name) => {
        const reg = new RegExp(`${name}\\s*=\\s*[{"]([^}"]+)[}"]|${name}\\s*=\\s*([0-9a-zA-Z]+)`, 'i');
        const m = body.match(reg);
        return m ? (m[1] || m[2] || '').trim() : '';
      };

      entries.push({
        key,
        type,
        title: getField('title'),
        author: getField('author'),
        year: getField('year')
      });
    }

    expect(entries.length).toBe(2);
    expect(entries[0].key).toBe('knuth1984');
    expect(entries[0].author).toBe('Donald E. Knuth');
    expect(entries[0].year).toBe('1984');
    expect(entries[1].key).toBe('lamport1994');
    expect(entries[1].title).toContain('Document Preparation');

    // Test label extraction
    const texSample = `\\section{Introduzione}\\label{sec:intro}
Come mostrato in Figura \\ref{fig:arch}...
\\begin{figure}
  \\caption{Architettura}\\label{fig:arch}
\\end{figure}
\\begin{equation}
  E = mc^2 \\label{eq:einstein}
\\end{equation}`;

    const labelMatches = [...texSample.matchAll(/\\label\{([^}]+)\}/g)].map(m => m[1]);
    expect(labelMatches).toEqual(['sec:intro', 'fig:arch', 'eq:einstein']);
  });

  it('3. Global Search & Replace Logic: finds and replaces across multiple files', () => {
    const files = {
      'main.tex': 'Capitolo iniziale con TeXSync per testare TeXSync nel progetto.',
      'chapters/ch1.tex': 'Un secondo file dove TeXSync appare di nuovo.'
    };

    const query = 'TeXSync';
    const replacement = 'OverleafSim';
    const regex = new RegExp(query, 'g');

    let totalMatches = 0;
    const replaced = {};
    for (const [fName, content] of Object.entries(files)) {
      const matches = content.match(regex);
      if (matches) totalMatches += matches.length;
      replaced[fName] = content.replace(regex, replacement);
    }

    expect(totalMatches).toBe(3);
    expect(replaced['main.tex']).toBe('Capitolo iniziale con OverleafSim per testare OverleafSim nel progetto.');
    expect(replaced['chapters/ch1.tex']).toBe('Un secondo file dove OverleafSim appare di nuovo.');
  });

  it('4. Image Paste & Upload API: correctly handles data-URI base64 and saves uncorrupted binary image to disk', async () => {
    // 1x1 transparent PNG binary bytes
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const dataUri = `data:image/png;base64,${pngBytes.toString('base64')}`;

    const res = await fetch(`http://127.0.0.1:19993/api/upload/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'figures/pasted_screenshot.png',
        isText: false,
        base64: dataUri
      })
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);

    // Verify file on disk
    const savedPath = path.join(TEST_DIR, 'figures/pasted_screenshot.png');
    expect(fs.existsSync(savedPath)).toBe(true);
    const fileBytes = fs.readFileSync(savedPath);
    expect(fileBytes).toEqual(pngBytes);

    // Verify it is served back by /api/file/ with image/png MIME
    const getRes = await fetch(`http://127.0.0.1:19993/api/file/${TEST_ROOM}/figures/pasted_screenshot.png`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toContain('image/png');
    const servedBuf = Buffer.from(await getRes.arrayBuffer());
    expect(servedBuf).toEqual(pngBytes);
  });

  it('5. Subfolder Main Document Image Placement: resolves images to <mainDir>/figures/ and relative LaTeX path', async () => {
    const mainFile = 'Fondamenti di Logica/FondamentiDiLogica.tex';
    const normMain = mainFile.replace(/\\/g, '/');
    const lastSlash = normMain.lastIndexOf('/');
    const mainDir = lastSlash !== -1 ? normMain.substring(0, lastSlash) : '';
    const subFolder = 'figures';
    const projectTargetFolder = mainDir ? `${mainDir}/${subFolder}` : subFolder;
    const imageName = 'fig_sample.png';
    const fileName = `${projectTargetFolder}/${imageName}`;
    const latexRelativePath = `${subFolder}/${imageName}`;

    expect(mainDir).toBe('Fondamenti di Logica');
    expect(projectTargetFolder).toBe('Fondamenti di Logica/figures');
    expect(fileName).toBe('Fondamenti di Logica/figures/fig_sample.png');
    expect(latexRelativePath).toBe('figures/fig_sample.png');

    // Upload through API to verify recursive folder creation on disk and serving
    const pngBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const res = await fetch(`http://127.0.0.1:19993/api/upload/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: fileName,
        isText: false,
        base64: pngBytes.toString('base64')
      })
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);

    const diskPath = path.join(TEST_DIR, fileName);
    expect(fs.existsSync(diskPath)).toBe(true);
    expect(fs.readFileSync(diskPath)).toEqual(pngBytes);

    const getRes = await fetch(`http://127.0.0.1:19993/api/file/${TEST_ROOM}/${encodeURIComponent(fileName)}`);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get('content-type')).toContain('image/png');
  });

  it('6. Compilation target selection excludes files in /Appunti and keeps only principal documents', () => {
    function isInsideAppunti(filePath) {
      if (!filePath) return false;
      const norm = filePath.replace(/\\/g, '/').toLowerCase();
      return /(?:^|\/)appunti(?:\/|$)/.test(norm);
    }

    function isPrincipalDoc(filePath, docMap = {}) {
      if (!filePath || isInsideAppunti(filePath)) return false;
      const text = docMap[filePath] || '';
      if (text.includes('\\documentclass')) return true;
      const isRoot = !filePath.includes('/') && !filePath.includes('\\');
      if (isRoot) return true;
      return false;
    }

    const testFiles = [
      'main.tex',
      'tesi.tex',
      'Appunti/Analisi_1.tex',
      'Appunti/Algebra_Lineare.tex',
      'appunti/Fisica_1.tex',
      'lezioni/Appunti/Note.tex',
      'capitoli/capitolo1.tex',
      'slides/presentazione.tex'
    ];

    const fileContents = {
      'main.tex': '\\documentclass{article}\n\\begin{document}Main\\end{document}',
      'tesi.tex': '\\documentclass{book}\n\\begin{document}Thesis\\end{document}',
      'Appunti/Analisi_1.tex': '\\documentclass{article}\n\\begin{document}Appunti\\end{document}',
      'Appunti/Algebra_Lineare.tex': 'Solo appunti...',
      'appunti/Fisica_1.tex': 'Appunti di fisica...',
      'lezioni/Appunti/Note.tex': 'Note...',
      'capitoli/capitolo1.tex': '\\chapter{Capitolo 1}\nTesto capitolo senza documentclass',
      'slides/presentazione.tex': '\\documentclass{beamer}\n\\begin{document}Slides\\end{document}'
    };

    const principalDocs = testFiles.filter(f => isPrincipalDoc(f, fileContents));

    expect(principalDocs).toContain('main.tex');
    expect(principalDocs).toContain('tesi.tex');
    expect(principalDocs).toContain('slides/presentazione.tex');

    expect(principalDocs).not.toContain('Appunti/Analisi_1.tex');
    expect(principalDocs).not.toContain('Appunti/Algebra_Lineare.tex');
    expect(principalDocs).not.toContain('appunti/Fisica_1.tex');
    expect(principalDocs).not.toContain('lezioni/Appunti/Note.tex');
    expect(principalDocs).not.toContain('capitoli/capitolo1.tex');
  });

  it('7. Solo PDF UI & Fullscreen controls exist in index.html', () => {
    const htmlPath = path.join(__dirname, '../public/index.html');
    const html = fs.readFileSync(htmlPath, 'utf8');

    // Floating Solo PDF tab
    expect(html).toContain('id="btn-tab-solo-pdf"');
    expect(html).toContain('class="expand-solo-pdf-tab hidden"');
    expect(html).toContain('Solo PDF');

    // PDF controls fullscreen button
    expect(html).toContain('id="btn-fullscreen-pdf"');
    expect(html).toContain('Mostra solo il PDF');
  });

  it('8. LaTeX Error Diagnostics & Quick Fixes logic', () => {
    // Test logic simulating diagnoseLatexError
    function diagnose(err) {
      const msg = (err.message || '').toLowerCase();
      const rawMsg = err.message || '';
      const line = err.line;

      if (msg.includes('misplaced alignment tab') || msg.includes('alignment tab character &')) {
        return {
          title: "Carattere '&' non protetto (Misplaced alignment tab)",
          canFix: true,
          fixType: 'ampersand'
        };
      }
      if (msg.includes('already defined')) {
        return {
          title: "Comando già definito",
          canFix: true,
          fixType: 'renewcommand'
        };
      }
      if (msg.includes('undefined control sequence')) {
        const pkgMap = { 'SI': 'siunitx', 'lstinline': 'listings', 'tikz': 'tikz' };
        const match = rawMsg.match(/\\([a-zA-Z]+)/);
        const cmd = match ? match[1] : '';
        const pkg = pkgMap[cmd];
        return {
          title: `Comando non riconosciuto: \\${cmd}`,
          package: pkg,
          canFix: !!pkg
        };
      }
      return { title: 'Errore generico' };
    }

    const diagAmp = diagnose({ message: 'Misplaced alignment tab character &.', line: 12 });
    expect(diagAmp.title).toContain("Carattere '&' non protetto");
    expect(diagAmp.fixType).toBe('ampersand');

    const diagDef = diagnose({ message: 'Command \\mycmd already defined.', line: 8 });
    expect(diagDef.title).toContain('Comando già definito');
    expect(diagDef.fixType).toBe('renewcommand');

    const diagSI = diagnose({ message: 'Undefined control sequence. \\SI{10}{\\meter}', line: 15 });
    expect(diagSI.package).toBe('siunitx');
    expect(diagSI.canFix).toBe(true);
  });

  it('9. buildFileHierarchy: correctly handles nested folders, Windows backslashes, and .gitkeep empty folders', () => {
    function buildFileHierarchy(filesMap) {
      const root = { name: '', path: '', isDirectory: true, children: new Map() };
      function ensureFolderExists(r, dirPath) {
        const norm = (dirPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
        if (!norm) return;
        const parts = norm.split('/');
        let current = r;
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          if (!part) continue;
          const subPath = parts.slice(0, i + 1).join('/');
          if (!current.children.has(part)) {
            current.children.set(part, { name: part, path: subPath, isDirectory: true, children: new Map() });
          }
          current = current.children.get(part);
        }
      }

      for (const [rawKey, meta] of filesMap.entries()) {
        if (!rawKey) continue;
        const filePath = String(rawKey).replace(/\\/g, '/').replace(/^\/+/, '');
        if (!filePath) continue;

        if (filePath.endsWith('/.gitkeep') || filePath === '.gitkeep') {
          const dirPath = filePath.endsWith('/.gitkeep') ? filePath.replace(/\/\.gitkeep$/, '') : '';
          if (dirPath) ensureFolderExists(root, dirPath);
          continue;
        }

        const parts = filePath.split('/');
        let current = root;

        for (let i = 0; i < parts.length; i++) {
          const part = parts[i];
          if (!part) continue;
          const isFile = i === parts.length - 1;
          const subPath = parts.slice(0, i + 1).join('/');

          if (isFile) {
            current.children.set(part, { name: part, path: filePath, isDirectory: false, meta });
          } else {
            if (!current.children.has(part)) {
              current.children.set(part, { name: part, path: subPath, isDirectory: true, children: new Map() });
            }
            current = current.children.get(part);
          }
        }
      }
      return root;
    }

    const testMap = new Map();
    // 1. Root file
    testMap.set('main.tex', { type: 'text' });
    // 2. Windows backslash nested folder
    testMap.set('sections\\capitolo1.tex', { type: 'text' });
    // 3. Deeply nested folder
    testMap.set('chapters/intro/sub.tex', { type: 'text' });
    // 4. Empty folder represented via .gitkeep
    testMap.set('figures/.gitkeep', { type: 'text' });

    const tree = buildFileHierarchy(testMap);

    expect(tree.children.has('main.tex')).toBe(true);
    expect(tree.children.get('main.tex').isDirectory).toBe(false);

    expect(tree.children.has('sections')).toBe(true);
    expect(tree.children.get('sections').isDirectory).toBe(true);
    expect(tree.children.get('sections').children.has('capitolo1.tex')).toBe(true);

    expect(tree.children.has('chapters')).toBe(true);
    expect(tree.children.get('chapters').children.has('intro')).toBe(true);
    expect(tree.children.get('chapters').children.get('intro').children.has('sub.tex')).toBe(true);

    expect(tree.children.has('figures')).toBe(true);
    expect(tree.children.get('figures').isDirectory).toBe(true);
    // .gitkeep itself is hidden
    expect(tree.children.get('figures').children.has('.gitkeep')).toBe(false);
  });

  it('10. Upload API normalizes Windows backslash paths with folders', async () => {
    const uploadRes = await fetch(`http://127.0.0.1:19993/api/upload/${TEST_ROOM}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'sottocartella\\nota.tex',
        isText: true,
        content: '% Test upload in subfolder'
      })
    });
    expect(uploadRes.status).toBe(200);

    const writtenFile = path.join(TEST_DIR, 'sottocartella', 'nota.tex');
    expect(fs.existsSync(writtenFile)).toBe(true);
    expect(fs.readFileSync(writtenFile, 'utf8')).toBe('% Test upload in subfolder');
  });
});


