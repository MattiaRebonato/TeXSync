/**
 * Constants and default configurations for TeXSync (Overleaf Simulator)
 */

export const DEFAULT_PORT = 1234;
export const DEFAULT_HOST = '0.0.0.0';
export const DEFAULT_ROOM = 'default-latex-project';

/**
 * Standard LaTeX build artifacts and temporary files that should NEVER be synced.
 * Syncing these would cause infinite rebuild loops with latexmk/LaTeX Workshop.
 */
export const DEFAULT_IGNORE_PATTERNS = [
  // LaTeX compiler temporary and auxiliary files
  '*.aux',
  '*.bbl',
  '*.blg',
  '*.brf',
  '*.fdb_latexmk',
  '*.fls',
  '*.idx',
  '*.ilg',
  '*.ind',
  '*.lof',
  '*.lot',
  '*.nav',
  '*.out',
  '*.snm',
  '*.toc',
  '*.vrb',
  '*.synctex.gz',
  '*.synctex(busy)',
  '*.run.xml',
  '*-blx.bib',
  '*.bcf',
  '*.xdv',
  '*.dvi',
  '*.ps',
  '*.log',
  '*.auxlock',
  '*.upa',
  '*.upb',
  '*.mw',
  
  // Output PDF: by default, build output PDF in the project root is ignored
  // to avoid syncing megabytes on every keystroke/auto-compile.
  // Both users will compile and view their own local PDF!
  '*.pdf',
  
  // System, server storage and VCS metadata
  '.git/**',
  '.svn/**',
  '.vscode/**',
  'node_modules/**',
  '.DS_Store',
  'Thumbs.db',
  '.texsync/**',
  '**/.texsync/**',
  '.texsync-server/**',
  '**/.texsync-server/**',
  '*.yjs',
  '**/*.yjs',
  'build/**',
  '**/build/**'
];

/**
 * File extensions considered text files for CRDT character-level diffing.
 * Everything else within the project is treated as binary assets (e.g. .png, .jpg).
 */
export const TEXT_EXTENSIONS = new Set([
  '.tex',
  '.bib',
  '.sty',
  '.cls',
  '.dtx',
  '.ins',
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.tikz',
  '.pgf',
  '.asy',
  '.yaml',
  '.yml',
  '.json'
]);
