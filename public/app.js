import * as Y from 'https://esm.sh/yjs@13.6.33';
import { Awareness } from 'https://esm.sh/y-protocols@1.0.5/awareness';
import * as syncProtocol from 'https://esm.sh/y-protocols@1.0.5/sync';
import * as awarenessProtocol from 'https://esm.sh/y-protocols@1.0.5/awareness';
import * as encoding from 'https://esm.sh/lib0@0.2.102/encoding';
import * as decoding from 'https://esm.sh/lib0@0.2.102/decoding';
import DiffMatchPatch from 'https://esm.sh/diff-match-patch@1.0.5';

const dmp = new DiffMatchPatch();

// Application State
const state = {
  roomName: new URLSearchParams(window.location.search).get('room') || 'default-latex-project',
  userName: 'Author-' + Math.floor(Math.random() * 1000),
  userColor: getRandomColor(),
  currentFile: 'main.tex',
  mainFile: null,
  compilerEngine: 'latexmk',
  doc: new Y.Doc(),
  awareness: null,
  filesMap: null,
  settingsMap: null,
  ws: null,
  editor: null,
  monaco: null,
  isApplyingRemote: false,
  isCompiling: false,
  autoCompile: false,
  autoCompileTimer: null,
  zoomLevel: 100,
  lastPdfPosition: null,
  expandedFolders: new Set(['sections', 'figures', 'chapters']),
  peerDecorations: new Map(),
  errorDecorations: [],
  mathPreviewEnabled: true,
  vimEnabled: localStorage.getItem('texsync_vim_mode') === 'true',
  vimMode: null,
  mobileView: 'editor'
};

function getRandomColor() {
  const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#e11d48'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// DOM Elements
const projectTitle = document.getElementById('project-title');
const syncIndicator = document.getElementById('sync-indicator');
const selectMainDoc = document.getElementById('select-main-doc') || document.getElementById('drawer-main-file');
const selectTopbarCompiler = document.getElementById('select-topbar-compiler') || document.getElementById('drawer-compiler-engine');
const btnRecompile = document.getElementById('btn-recompile');
const compileErrorBadge = document.getElementById('compile-error-badge');
const chkAutocompile = document.getElementById('chk-autocompile') || document.getElementById('drawer-chk-autocompile');
const collaboratorAvatars = document.getElementById('collaborator-avatars');
const btnShare = document.getElementById('btn-share');
const btnDownloadPdf = document.getElementById('btn-download-pdf') || document.getElementById('drawer-btn-pdf');
const btnSettingsGear = document.getElementById('btn-settings-gear');
const fileTree = document.getElementById('file-tree');
const sidebar = document.getElementById('sidebar');
const btnCollapseSidebar = document.getElementById('btn-collapse-sidebar');
const btnExpandSidebar = document.getElementById('btn-expand-sidebar');
const btnCollapseAllFolders = document.getElementById('btn-collapse-all-folders');
const btnNewFile = document.getElementById('btn-new-file');
const btnNewFolder = document.getElementById('btn-new-folder');
const btnUploadFile = document.getElementById('btn-upload-file');
const btnDownloadZip = document.getElementById('btn-download-zip');
const hiddenFileInput = document.getElementById('hidden-file-input');
const currentOpenFile = document.getElementById('current-open-file');
const sbCursor = document.getElementById('sb-cursor');
const sbWordcount = document.getElementById('sb-wordcount');
const sbCharcount = document.getElementById('sb-charcount');
const sbVimStatus = document.getElementById('sb-vim-status');
const sbVimIndicator = document.getElementById('sb-vim-indicator');
const btnToggleVim = document.getElementById('btn-toggle-vim');
const btnSidebarToggleTool = document.getElementById('btn-sidebar-toggle-tool');
const btnPreviewToggleTool = document.getElementById('btn-preview-toggle-tool');
const pdfFrame = document.getElementById('pdf-frame');
const emptyPdfState = document.getElementById('empty-pdf-state');
const tabLogs = document.getElementById('tab-logs');
const logsBadge = document.getElementById('logs-badge');
const errorsList = document.getElementById('errors-list');
const rawLogContent = document.getElementById('raw-log-content');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const zoomLabel = document.getElementById('zoom-label');
const btnRefreshPdf = document.getElementById('btn-refresh-pdf');
const btnOpenPdfTab = document.getElementById('btn-open-pdf-tab');
const drawerBtnOpenPdfTab = document.getElementById('drawer-btn-open-pdf-tab');
const btnCollapsePreview = document.getElementById('btn-collapse-preview');
const btnExpandPreview = document.getElementById('btn-expand-preview');
const resizer = document.getElementById('resizer');
const editorSection = document.getElementById('editor-section');
const previewPanel = document.getElementById('preview-panel');
const shareModal = document.getElementById('share-modal');
const btnCloseModal = document.getElementById('btn-close-modal');

// Shortcuts & Formula Preview DOM Elements
const btnShortcuts = document.getElementById('btn-shortcuts') || document.getElementById('drawer-btn-shortcuts');
const shortcutsModal = document.getElementById('shortcuts-modal');
const btnCloseShortcuts = document.getElementById('btn-close-shortcuts');
const btnPasteImage = document.getElementById('btn-paste-image');
const btnToggleMath = document.getElementById('btn-toggle-math');
const mathPreviewPopup = document.getElementById('math-preview-popup');
const mathPopupBody = document.getElementById('math-popup-body');
const mathPopupSource = document.getElementById('math-popup-source');
const mathTypeLabel = document.getElementById('math-type-label');
const btnCloseMath = document.getElementById('btn-close-math');
const pdfDestPath = document.getElementById('pdf-dest-path');
const toastContainer = document.getElementById('toast-container');

// Overleaf Menu Drawer Elements
const menuBtn = document.getElementById('menu-btn');
const menuDrawer = document.getElementById('menu-drawer');
const drawerOverlay = document.getElementById('drawer-overlay');
const btnCloseDrawer = document.getElementById('btn-close-drawer');
const drawerMainFile = document.getElementById('drawer-main-file');
const drawerCompilerEngine = document.getElementById('drawer-compiler-engine');
const drawerChkAutocompile = document.getElementById('drawer-chk-autocompile');
const drawerChkVim = document.getElementById('drawer-chk-vim');
const drawerRoomName = document.getElementById('drawer-room-name');
const drawerFileCount = document.getElementById('drawer-file-count');
const drawerBtnPdf = document.getElementById('drawer-btn-pdf');
const drawerBtnZip = document.getElementById('drawer-btn-zip');
const drawerBtnClean = document.getElementById('drawer-btn-clean');
const drawerBtnShortcuts = document.getElementById('drawer-btn-shortcuts');
const drawerBtnGit = document.getElementById('drawer-btn-git');
const drawerBtnShutdown = document.getElementById('drawer-btn-shutdown');

// Mobile Navigation Elements
const mobileNavBar = document.getElementById('mobile-nav-bar');
const mobileBtnFiles = document.getElementById('mobile-btn-files');
const mobileTabEditor = document.getElementById('mobile-tab-editor');
const mobileTabPreview = document.getElementById('mobile-tab-preview');
const mobilePdfDot = document.getElementById('mobile-pdf-dot');
const mobileBtnMenu = document.getElementById('mobile-btn-menu');
const sidebarBackdrop = document.getElementById('sidebar-backdrop');

// Toast Notification System
function showToast(message, isError = false) {
  if (!toastContainer) return;
  const toast = document.createElement('div');
  toast.className = `toast ${isError ? 'toast-error' : ''}`;
  toast.innerHTML = `<span>${message}</span>`;
  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('toast-fadeout');
    setTimeout(() => toast.remove(), 250);
  }, 3500);
}

// Init Header
if (projectTitle) projectTitle.textContent = state.roomName;
if (btnDownloadPdf && btnDownloadPdf.tagName === 'A') {
  btnDownloadPdf.href = `/api/pdf/${encodeURIComponent(state.roomName)}`;
}

if (projectTitle) {
  projectTitle.addEventListener('blur', () => {
    const newName = projectTitle.textContent.trim();
    if (newName && newName !== state.roomName) {
      window.location.search = `?room=${encodeURIComponent(newName)}`;
    }
  });
}

// Setup Awareness & Shared Maps
state.awareness = new Awareness(state.doc);
state.awareness.setLocalState({
  user: { name: state.userName, color: state.userColor },
  cursor: null
});
state.filesMap = state.doc.getMap('files');
state.settingsMap = state.doc.getMap('settings');

if (drawerRoomName) drawerRoomName.textContent = state.roomName;

// Synchronize project settings across peers
state.settingsMap.observe(() => {
  const syncMain = state.settingsMap.get('mainFile');
  if (syncMain && syncMain !== state.mainFile) {
    state.mainFile = syncMain;
    updateMainDocUI();
    renderFileTree();
  }
  const syncEngine = state.settingsMap.get('compilerEngine');
  if (syncEngine && syncEngine !== state.compilerEngine) {
    state.compilerEngine = syncEngine;
    if (drawerCompilerEngine) drawerCompilerEngine.value = syncEngine;
    if (selectTopbarCompiler) selectTopbarCompiler.value = syncEngine;
  }
});

// SVG Icon Generators
function getChevronIcon(isOpen) {
  return `<svg class="tree-caret ${isOpen ? 'open' : ''}" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>`;
}

function getFolderIcon(isOpen) {
  if (isOpen) {
    return `<svg class="tree-icon icon-folder" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path><line x1="9" y1="14" x2="15" y2="14"></line></svg>`;
  }
  return `<svg class="tree-icon icon-folder" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2h-8l-2-2z"/></svg>`;
}

function getFileIcon(filename) {
  const ext = filename.split('.').pop().toLowerCase();
  switch (ext) {
    case 'tex':
      return `<svg class="tree-icon icon-tex" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="8" y1="13" x2="16" y2="13"></line><line x1="12" y1="13" x2="12" y2="17"></line></svg>`;
    case 'bib':
      return `<svg class="tree-icon icon-bib" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path><line x1="8" y1="7" x2="16" y2="7"></line><line x1="8" y1="11" x2="13" y2="11"></line></svg>`;
    case 'sty':
    case 'cls':
      return `<svg class="tree-icon icon-sty" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'svg':
    case 'gif':
    case 'webp':
    case 'bmp':
      return `<svg class="tree-icon icon-img" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
    case 'pdf':
      return `<svg class="tree-icon icon-pdf" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><text x="7" y="18" font-size="7" font-weight="bold" fill="currentColor">PDF</text></svg>`;
    default:
      return `<svg class="tree-icon icon-txt" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`;
  }
}

// ================= LaTeX Automatic Code Formatter & Beautifier =================
function formatLatexCode(code, indentSize = 2) {
  if (!code) return '';
  const lines = code.split(/\r?\n/);
  const indentStep = ' '.repeat(indentSize);
  let currentIndent = 0;
  let inVerbatim = false;
  let verbatimEnv = '';

  const nonIndentingEnvs = new Set(['document']);
  const formattedLines = [];
  let prevLineWasEmpty = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Verbatim environments
    if (inVerbatim) {
      formattedLines.push(rawLine.trimEnd());
      if (trimmed.includes(`\\end{${verbatimEnv}}`)) {
        inVerbatim = false;
        verbatimEnv = '';
      }
      prevLineWasEmpty = false;
      continue;
    }

    const verbMatch = trimmed.match(/\\begin\{(verbatim\*?|lstlisting\*?|minted\*?|filecontents\*?)\}/);
    if (verbMatch) {
      inVerbatim = true;
      verbatimEnv = verbMatch[1];
      formattedLines.push(indentStep.repeat(currentIndent) + trimmed);
      prevLineWasEmpty = false;
      continue;
    }

    // Collapse consecutive empty lines
    if (!trimmed) {
      if (!prevLineWasEmpty) {
        formattedLines.push('');
        prevLineWasEmpty = true;
      }
      continue;
    }
    prevLineWasEmpty = false;

    // Check if line closes an environment or block
    const endMatch = trimmed.match(/^\\end\{([^}]+)\}/);
    const startsWithClosingBrace = trimmed.startsWith('}');

    if (endMatch) {
      const envName = endMatch[1];
      if (!nonIndentingEnvs.has(envName)) {
        currentIndent = Math.max(0, currentIndent - 1);
      }
    } else if (startsWithClosingBrace) {
      currentIndent = Math.max(0, currentIndent - 1);
    }

    formattedLines.push(indentStep.repeat(currentIndent) + trimmed);

    // Check if line opens an environment or block
    const beginMatch = trimmed.match(/\\begin\{([^}]+)\}/);
    const endsWithOpenBrace = trimmed.endsWith('{') && !trimmed.endsWith('\\{');

    if (beginMatch && !trimmed.includes(`\\end{${beginMatch[1]}}`)) {
      const envName = beginMatch[1];
      if (!nonIndentingEnvs.has(envName)) {
        currentIndent++;
      }
    } else if (endsWithOpenBrace) {
      currentIndent++;
    }
  }

  return formattedLines.join('\n');
}

function executeFormatDocument() {
  if (!state.editor) return;
  const model = state.editor.getModel();
  if (!model) return;

  const currentText = model.getValue();
  const formatted = formatLatexCode(currentText);

  if (currentText === formatted) {
    showToast('Documento già formattato.');
    return;
  }

  const fullRange = model.getFullModelRange();
  state.editor.executeEdits('format-latex', [{
    range: fullRange,
    text: formatted
  }]);
  showToast('✨ Codice LaTeX formattato con successo!');
}

// Setup Monaco Editor with Overleaf LaTeX Pro Theme & Typography
function initMonaco() {
  window.require.config({ paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.45.0/min/vs' } });
  window.require(['vs/editor/editor.main'], () => {
    state.monaco = window.monaco;
    const container = document.getElementById('monaco-container');
    const fallback = document.getElementById('fallback-editor');
    if (fallback) fallback.style.display = 'none';

    // 1. Register 'latex' language if needed
    const languages = window.monaco.languages.getLanguages();
    if (!languages.some((l) => l.id === 'latex')) {
      window.monaco.languages.register({ id: 'latex' });
    }

    // 2. Language configuration for auto-closing brackets: {}, [], (), $, etc.
    window.monaco.languages.setLanguageConfiguration('latex', {
      comments: {
        lineComment: '%'
      },
      brackets: [
        ['{', '}'],
        ['[', ']'],
        ['(', ')']
      ],
      autoClosingPairs: [
        { open: '\\[', close: '\\]' },
        { open: '\\(', close: '\\)' },
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '$', close: '$' },
        { open: '"', close: '"' },
        { open: '`', close: '`' }
      ],
      surroundingPairs: [
        { open: '{', close: '}' },
        { open: '[', close: ']' },
        { open: '(', close: ')' },
        { open: '$', close: '$' },
        { open: '"', close: '"' }
      ]
    });

    // 3. Bulletproof Monarch syntax tokenizer for full VS Code LaTeX highlighting
    window.monaco.languages.setMonarchTokensProvider('latex', {
      defaultToken: '',
      tokenPostfix: '.latex',

      tokenizer: {
        root: [
          // Comments (% ...)
          [/%.*$/, 'comment'],

          // Double backslash (newline in LaTeX \\ or \\[1.5ex]) must come before \[ display math
          [/\\\\/, 'delimiter.escape'],

          // Display math $$ ... $$
          [/\$\$/, { token: 'delimiter.math', next: '@displayMathDollar' }],
          // Display math \[ ... \]
          [/\\\[/, { token: 'delimiter.math', next: '@displayMathBracket' }],

          // Inline math on same line $ ... $ (safe single-line matching to prevent bugging)
          [/\$(?:\\\$|[^\$\n\r])+\$/, 'delimiter.math'],
          // Inline math on same line \( ... \)
          [/\\\((?:\\\) |[^\n\r])*?\\\)/, 'delimiter.math'],
          // Loose dollar
          [/\$/, 'delimiter.math'],

          // \begin{environment} and \end{environment}
          [/(\\begin)(\s*\{)([a-zA-Z0-9*_-]+)(\})/, [
            'keyword.control',
            'delimiter.bracket',
            'type.environment',
            'delimiter.bracket'
          ]],
          [/(\\end)(\s*\{)([a-zA-Z0-9*_-]+)(\})/, [
            'keyword.control',
            'delimiter.bracket',
            'type.environment',
            'delimiter.bracket'
          ]],

          // Sectioning commands (\section, \chapter, etc.)
          [/\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph|title|author|date)\b/, 'keyword.section'],

          // Citation and reference commands
          [/\\(cite|nocite|citep|citet|ref|eqref|pageref|label|url|href|autoref|cref|caption)\b/, 'string.reference'],

          // Formatting commands (\textbf, \textit, etc.)
          [/\\(textbf|textit|emph|underline|textsc|textsf|texttt|textsl|centering)\b/, 'keyword.format'],

          // Control & preamble keywords
          [/\\(documentclass|usepackage|input|include|newcommand|renewcommand|newenvironment|bibliography|bibliographystyle|maketitle)\b/, 'keyword'],

          // Math commands (\frac, \sum, \int, \alpha, etc.)
          [/\\(frac|sqrt|sum|prod|int|oint|partial|nabla|alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|infty|to|rightarrow|leftarrow|pm|times|cdot|div|neq|leq|geq|approx|equiv|in|subset|subseteq|cup|cap|forall|exists|mathbf|mathit|mathrm|mathcal|mathbb|left|right|text)\b/, 'keyword.math'],

          // General TeX macro
          [/\\[a-zA-Z@]+/, 'keyword.control'],

          // Delimiters and brackets
          [/[{}()\[\]]/, 'delimiter.bracket'],
          [/&/, 'delimiter'],
          [/\\\\/, 'delimiter.escape'],

          // Numbers
          [/\b\d+(\.\d+)?\b/, 'number'],

          // Bracket options [...]
          [/\[[^\]]*\]/, 'string.option']
        ],

        displayMathDollar: [
          [/\$\$/, { token: 'delimiter.math', next: '@pop' }],
          [/\n\s*\n/, { token: '', next: '@pop' }],
          { include: '@mathTokens' }
        ],

        displayMathBracket: [
          [/\\\]/, { token: 'delimiter.math', next: '@pop' }],
          [/\n\s*\n/, { token: '', next: '@pop' }],
          { include: '@mathTokens' }
        ],

        mathTokens: [
          [/%.*$/, 'comment'],
          [/(\\begin)(\s*\{)([a-zA-Z0-9*_-]+)(\})/, [
            'keyword.control',
            'delimiter.bracket',
            'type.environment',
            'delimiter.bracket'
          ]],
          [/(\\end)(\s*\{)([a-zA-Z0-9*_-]+)(\})/, [
            'keyword.control',
            'delimiter.bracket',
            'type.environment',
            'delimiter.bracket'
          ]],
          [/\\[a-zA-Z]+/, 'keyword.math'],
          [/[a-zA-Z]/, 'variable.parameter'],
          [/\b\d+(\.\d+)?\b/, 'number'],
          [/[{}()\[\]]/, 'delimiter.bracket'],
          [/[+\-*/=<>_^~]/, 'delimiter.math'],
          [/&|\\\\/, 'delimiter']
        ]
      }
    });

    // 4. Professional VS Code Dark+ Theme for LaTeX Writing (keeping preferred background)
    state.monaco.editor.defineTheme('latex-overleaf-pro', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6a9955', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'c586c0', fontStyle: 'bold' },
        { token: 'keyword.control', foreground: 'c586c0' },
        { token: 'keyword.section', foreground: '569cd6', fontStyle: 'bold' },
        { token: 'keyword.format', foreground: 'dcdcaa' },
        { token: 'keyword.math', foreground: '4ec9b0' },
        { token: 'type.environment', foreground: '4ec9b0', fontStyle: 'bold' },
        { token: 'string.reference', foreground: '9cdcfe' },
        { token: 'string.option', foreground: 'ce9178' },
        { token: 'string', foreground: 'ce9178' },
        { token: 'number', foreground: 'b5cea8' },
        { token: 'variable.parameter', foreground: '9cdcfe', fontStyle: 'italic' },
        { token: 'delimiter.math', foreground: 'ffd700', fontStyle: 'bold' },
        { token: 'delimiter.bracket', foreground: 'ffd700' },
        { token: 'delimiter.escape', foreground: 'd7ba7d' },
        { token: 'delimiter', foreground: 'd4d4d4' },
        { token: 'tag', foreground: '569cd6' }
      ],
      colors: {
        'editor.background': '#131417',
        'editor.foreground': '#d4d4d4',
        'editor.lineHighlightBackground': '#1a1c22',
        'editorLineNumber.foreground': '#5a6375',
        'editorLineNumber.activeForeground': '#10b981',
        'editorCursor.foreground': '#10b981',
        'editor.selectionBackground': '#264f78',
        'editor.inactiveSelectionBackground': '#1e3855',
        'editorBracketMatch.background': '#0e2f44',
        'editorBracketMatch.border': '#007acc',
        'editorGutter.background': '#131417'
      }
    });

    registerLatexSnippets();
    registerDynamicRefCiteProvider();

    state.editor = window.monaco.editor.create(container, {
      value: '% Inizia a scrivere in LaTeX...',
      language: 'latex',
      theme: 'latex-overleaf-pro',
      automaticLayout: true,
      fontSize: 14,
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
      fontLigatures: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      smoothScrolling: true,
      lineHeight: 25,
      letterSpacing: 0.3,
      minimap: { enabled: true },
      lineNumbers: 'on',
      tabSize: 2,
      wordWrap: 'on',
      renderWhitespace: 'selection',
      autoClosingBrackets: 'always',
      autoClosingQuotes: 'always',
      autoClosingOvertype: 'always',
      autoClosingDelete: 'always',
      autoSurround: 'languageDefined',
      bracketPairColorization: { enabled: true }
    });

    const editorDomNode = state.editor.getDomNode();
    if (editorDomNode) {
      editorDomNode.addEventListener('paste', handleGlobalPaste, true);
    }

    // Ctrl + Click forward search (SyncTeX forward from editor text to PDF)
    state.editor.onMouseDown((e) => {
      if ((e.event.ctrlKey || e.event.metaKey) && e.target && e.target.position) {
        e.event.preventDefault();
        e.event.stopPropagation();
        const pos = e.target.position;
        state.editor.setPosition(pos);
        state.editor.focus();
        switchPreviewTab('pdf-view');
        if (btnExpandPreview && !btnExpandPreview.classList.contains('hidden')) {
          btnExpandPreview.click();
        }
        if (window.innerWidth <= 768) {
          switchMobileView('preview');
        }
        syncPdfToEditorPosition(state.currentFile, pos.lineNumber, pos.column);
      }
    });

    // Custom helper for typing LaTeX formulas: typing '[' after '\' expands to \[ \] instead of \[]
    state.editor.onKeyDown((e) => {
      if (e.browserEvent && e.browserEvent.key === '[') {
        const selection = state.editor.getSelection();
        if (selection && selection.isEmpty()) {
          const model = state.editor.getModel();
          const pos = selection.getPosition();
          const line = model.getLineContent(pos.lineNumber);
          const charBefore = line.charAt(pos.column - 2);
          if (charBefore === '\\') {
            e.preventDefault();
            e.stopPropagation();
            state.editor.executeEdits('bracket-math-expand', [{
              range: new window.monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column),
              text: '[\\]'
            }]);
            state.editor.setPosition({ lineNumber: pos.lineNumber, column: pos.column + 1 });
            setTimeout(updateMathPreview, 30);
            return;
          }
        }
      }

      if (e.browserEvent && e.browserEvent.key === '$') {
        const selection = state.editor.getSelection();
        if (selection && selection.isEmpty()) {
          const model = state.editor.getModel();
          const pos = selection.getPosition();
          const line = model.getLineContent(pos.lineNumber);
          const charAfter = line.charAt(pos.column - 1);
          if (charAfter === '$') {
            e.preventDefault();
            e.stopPropagation();
            state.editor.executeEdits('dollar-expand', [{
              range: new window.monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column + 1),
              text: '$$'
            }]);
            state.editor.setPosition({ lineNumber: pos.lineNumber, column: pos.column + 1 });
            setTimeout(updateMathPreview, 30);
          }
        }
      }
    });

    // Helper to wrap current selection or insert LaTeX snippet
    function insertOrWrap(prefix, suffix, defaultPlaceholder = '') {
      const selection = state.editor.getSelection();
      const model = state.editor.getModel();
      const selected = model.getValueInRange(selection);
      const text = selected ? `${prefix}${selected}${suffix}` : `${prefix}${defaultPlaceholder}${suffix}`;
      state.editor.executeEdits('shortcut', [{
        range: selection,
        text,
        forceMoveMarkers: true
      }]);
      state.editor.focus();
    }

    // 1. Ctrl+Enter: Ricompila LaTeX
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Enter, () => {
      triggerCompile(true);
    });

    // 2. Ctrl+S: Salva & Ricompila rapido
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyS, () => {
      showToast('Salvataggio rapido & Compilazione avviata...');
      triggerCompile(false);
    });

    // 3. Ctrl+B: Grassetto \textbf{...}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyB, () => {
      insertOrWrap('\\textbf{', '}', 'testo');
    });

    // 4. Ctrl+I: Corsivo \textit{...}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyI, () => {
      insertOrWrap('\\textit{', '}', 'testo');
    });

    // 5. Ctrl+M & Alt+M: Formula inline $...$
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyM, () => {
      insertOrWrap('$', '$', 'x');
      setTimeout(updateMathPreview, 50);
    });
    state.editor.addCommand(window.monaco.KeyMod.Alt | window.monaco.KeyCode.KeyM, () => {
      insertOrWrap('$', '$', 'x');
      setTimeout(updateMathPreview, 50);
    });

    // 6. Ctrl+Shift+M: Display math \[ ... \]
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyM, () => {
      insertOrWrap('\\[\n  ', '\n\\]\n', 'E = mc^2');
      setTimeout(updateMathPreview, 50);
    });

    // 7. Ctrl+Shift+E: Equazione numerata \begin{equation} ... \end{equation}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyE, () => {
      insertOrWrap('\\begin{equation}\n  ', '\n  \\label{eq:label}\n\\end{equation}\n', 'E = mc^2');
      setTimeout(updateMathPreview, 50);
    });

    // 8. Ctrl+Shift+F & Ctrl+H: Cerca e Sostituisci nel Progetto
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyF, () => {
      openGlobalSearchModal();
    });
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.KeyH, () => {
      openGlobalSearchModal();
    });
    state.editor.addCommand(window.monaco.KeyMod.Alt | window.monaco.KeyCode.KeyF, () => {
      insertOrWrap('\\frac{', '}{denominatore}', 'numeratore');
      setTimeout(updateMathPreview, 50);
    });

    // 9. Ctrl+Shift+S: Nuova sezione \section{...}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyS, () => {
      insertOrWrap('\\section{', '}\n', 'Nuova Sezione');
    });

    // 10. Ctrl+Shift+U: Elenco puntato \begin{itemize}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyU, () => {
      insertOrWrap('\\begin{itemize}\n  \\item ', '\n\\end{itemize}\n', 'Elemento elenco');
    });

    // 11. Ctrl+Shift+O: Elenco numerato \begin{enumerate}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyO, () => {
      insertOrWrap('\\begin{enumerate}\n  \\item ', '\n\\end{enumerate}\n', 'Primo elemento');
    });

    // 12. Ctrl+Shift+K: Citazione \cite{...}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyK, () => {
      insertOrWrap('\\cite{', '}', 'chiave');
    });

    // 13. Ctrl+Shift+R: Riferimento \ref{...}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyR, () => {
      insertOrWrap('\\ref{', '}', 'eq:label');
    });

    // 14. Ctrl+Shift+I: Inserisci blocco figura \begin{figure}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyI, () => {
      insertOrWrap('\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{', '}\n  \\caption{Didascalia figura}\n  \\label{fig:label}\n\\end{figure}\n', 'figures/immagine.png');
    });

    // 15. Ctrl+Shift+L: Toggle tab Anteprima PDF / Log compilazione
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyL, () => {
      const activeTab = document.querySelector('.p-tab.active');
      const target = activeTab?.dataset.view === 'pdf-view' ? 'logs-view' : 'pdf-view';
      switchPreviewTab(target);
    });

    // 16. Ctrl+\: Toggle Barra Laterale File
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyCode.Backslash, () => {
      toggleSidebar();
    });

    // 17. F1: Apri Modale Scorciatoie da tastiera
    state.editor.addCommand(window.monaco.KeyCode.F1, () => {
      openShortcutsModal();
    });

    // 18. Shift+Alt+F: Formatta documento LaTeX
    state.editor.addCommand(window.monaco.KeyMod.Shift | window.monaco.KeyMod.Alt | window.monaco.KeyCode.KeyF, () => {
      executeFormatDocument();
    });

    // Monaco Document Formatting Providers
    window.monaco.languages.registerDocumentFormattingEditProvider('latex', {
      provideDocumentFormattingEdits: (model) => {
        const text = model.getValue();
        const formatted = formatLatexCode(text);
        return [{
          range: model.getFullModelRange(),
          text: formatted
        }];
      }
    });

    window.monaco.languages.registerDocumentRangeFormattingEditProvider('latex', {
      provideDocumentRangeFormattingEdits: (model, range) => {
        const text = model.getValueInRange(range);
        const formatted = formatLatexCode(text);
        return [{
          range: range,
          text: formatted
        }];
      }
    });

    // Monaco Hover Provider for LaTeX Formulas
    window.monaco.languages.registerHoverProvider('latex', {
      provideHover: (model, position) => {
        const offset = model.getOffsetAt(position);
        const text = model.getValue();
        const math = detectMathAtOffset(text, offset);
        if (!math) return null;
        return {
          contents: [
            { value: `**Formula Matematica (${math.type})**` },
            { value: `\`\`\`latex\n${math.code}\n\`\`\`` },
            { value: `*Suggerimento: L'anteprima KaTeX live è attiva nel widget in basso a destra.*` }
          ]
        };
      }
    });

    state.editor.onDidChangeModelContent(() => {
      if (state.isApplyingRemote) return;
      const newText = state.editor.getValue();
      const yText = state.doc.getText(`file:${state.currentFile}`);
      const oldText = yText.toString();

      if (newText !== oldText) {
        const diffs = dmp.diff_main(oldText, newText);
        dmp.diff_cleanupSemantic(diffs);

        let index = 0;
        state.doc.transact(() => {
          for (const [op, str] of diffs) {
            if (op === 0) index += str.length;
            else if (op === -1) yText.delete(index, str.length);
            else if (op === 1) { yText.insert(index, str); index += str.length; }
          }
        }, 'web-monaco');
      }

      updateStats();
      updateMathPreview();

      if (state.autoCompile) {
        if (state.autoCompileTimer) clearTimeout(state.autoCompileTimer);
        state.autoCompileTimer = setTimeout(() => triggerCompile(false), 2000);
      }
    });

    state.editor.onDidChangeCursorPosition((e) => {
      const pos = e.position;
      sbCursor.textContent = `Ln ${pos.lineNumber}, Col ${pos.column}`;
      state.awareness.setLocalStateField('cursor', {
        file: state.currentFile,
        lineNumber: pos.lineNumber,
        column: pos.column
      });
      updateMathPreview();
    });

    const available = Array.from(state.filesMap.keys()).filter((k) => k.endsWith('.tex'));
    if (available.length > 0 && !state.filesMap.has(state.currentFile)) {
      state.currentFile = available[0];
      currentOpenFile.textContent = state.currentFile;
    }
    loadFileIntoEditor(state.currentFile);

    if (state.vimEnabled) {
      setTimeout(() => {
        enableVimMode();
      }, 80);
    }
  });
}

function registerLatexSnippets() {
  const monaco = window.monaco;
  monaco.languages.registerCompletionItemProvider('latex', {
    provideCompletionItems: (model, position) => {
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn
      };

      const S = monaco.languages.CompletionItemKind.Snippet;
      const R = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

      const rawSnippets = [
        // --- Condizioni & Branche (Richiesta esplicita: cases) ---
        {
          label: 'cases',
          filterText: 'cases \\cases \\begin{cases} case',
          insertText: '\\begin{cases}\n  ${1:x}, & \\text{se } ${2:x > 0} \\\\\n  ${3:0}, & \\text{altrimenti}\n\\end{cases}$0',
          documentation: 'Ambiente cases per funzioni definite a tratti o condizioni multiple'
        },
        {
          label: '\\begin{cases}',
          filterText: '\\begin{cases} cases',
          insertText: '\\begin{cases}\n  ${1:espressione_1}, & \\text{se } ${2:condizione_1} \\\\\n  ${3:espressione_2}, & \\text{se } ${4:condizione_2} \\\\\n  ${5:espressione_default}, & \\text{altrimenti}\n\\end{cases}$0',
          documentation: 'Funzione definita a tratti (amsmath)'
        },

        // --- Matrici e Vettori ---
        {
          label: 'pmatrix',
          filterText: 'pmatrix \\pmatrix \\begin{pmatrix} matrice parentesi tonde',
          insertText: '\\begin{pmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{pmatrix}$0',
          documentation: 'Matrice con parentesi tonde (pmatrix)'
        },
        {
          label: 'bmatrix',
          filterText: 'bmatrix \\bmatrix \\begin{bmatrix} matrice parentesi quadre',
          insertText: '\\begin{bmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{bmatrix}$0',
          documentation: 'Matrice con parentesi quadre (bmatrix)'
        },
        {
          label: 'vmatrix',
          filterText: 'vmatrix \\vmatrix \\begin{vmatrix} determinante matrice barre',
          insertText: '\\begin{vmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{vmatrix}$0',
          documentation: 'Determinante o matrice con barre verticali (vmatrix)'
        },
        {
          label: 'Vmatrix',
          filterText: 'Vmatrix \\Vmatrix \\begin{Vmatrix} norma matrice doppie barre',
          insertText: '\\begin{Vmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{Vmatrix}$0',
          documentation: 'Matrice con doppie barre verticali (norma)'
        },
        {
          label: 'matrix',
          filterText: 'matrix \\matrix \\begin{matrix}',
          insertText: '\\begin{matrix}\n  ${1:a} & ${2:b} \\\\\n  ${3:c} & ${4:d}\n\\end{matrix}$0',
          documentation: 'Matrice senza delimitatori'
        },

        // --- Equazioni e Allineamenti Matematici ---
        {
          label: 'align',
          filterText: 'align \\align \\begin{align} allinea equazioni',
          insertText: '\\begin{align}\n  ${1:f(x)} &= ${2:ax + b} \\label{eq:${3:label}} \\\\\n  ${4:g(x)} &= ${5:cx + d}\n\\end{align}$0',
          documentation: 'Sistema di equazioni allineate e numerate (align)'
        },
        {
          label: 'align*',
          filterText: 'align* \\align* \\begin{align*}',
          insertText: '\\begin{align*}\n  ${1:f(x)} &= ${2:ax + b} \\\\\n  ${3:g(x)} &= ${4:cx + d}\n\\end{align*}$0',
          documentation: 'Equazioni allineate non numerate (align*)'
        },
        {
          label: 'equation',
          filterText: 'equation \\equation \\begin{equation} eq',
          insertText: '\\begin{equation}\n  ${1:E = mc^2}\n  \\label{eq:${2:label}}\n\\end{equation}\n$0',
          documentation: 'Equazione matematica centrata e numerata'
        },
        {
          label: 'equation*',
          filterText: 'equation* \\equation* \\begin{equation*}',
          insertText: '\\begin{equation*}\n  ${1:E = mc^2}\n\\end{equation*}\n$0',
          documentation: 'Equazione matematica centrata non numerata'
        },
        {
          label: 'gather',
          filterText: 'gather \\gather \\begin{gather}',
          insertText: '\\begin{gather}\n  ${1:a + b = c} \\\\\n  ${2:d + e = f}\n\\end{gather}$0',
          documentation: 'Gruppo di equazioni centrate numerate'
        },
        {
          label: 'split',
          filterText: 'split \\split \\begin{split}',
          insertText: '\\begin{split}\n  ${1:f(x)} &= ${2:a + b + c} \\\\\n            &= ${3:d + e}\n\\end{split}$0',
          documentation: 'Suddivisione di una singola equazione su più righe allineate'
        },
        {
          label: 'multline',
          filterText: 'multline \\multline \\begin{multline}',
          insertText: '\\begin{multline}\n  ${1:lunga formula parte 1} \\\\\n  ${2:parte centrale} \\\\\n  ${3:fine della formula}\n\\end{multline}$0',
          documentation: 'Formula lunga spezzata su più righe'
        },
        {
          label: '\\[',
          filterText: '\\[ displaymath display math formula riga',
          insertText: '\\[\n  ${1:formula}\n\\]$0',
          documentation: 'Formula su riga separata \\[ ... \\]'
        },

        // --- Operatori, Integrali, Somme e Simboli ---
        {
          label: '\\frac',
          filterText: '\\frac frac frazione fr',
          insertText: '\\frac{${1:numeratore}}{${2:denominatore}}$0',
          documentation: 'Frazione matematica: \\frac{a}{b}'
        },
        {
          label: '\\sqrt',
          filterText: '\\sqrt sqrt radice rad',
          insertText: '\\sqrt[${1:n}]{${2:x}}$0',
          documentation: 'Radice quadrata o n-esima: \\sqrt[n]{x}'
        },
        {
          label: '\\int',
          filterText: '\\int int integrale definito',
          insertText: '\\int_{${1:a}}^{${2:b}} ${3:f(x)} \\, d${4:x}$0',
          documentation: 'Integrale definito: \\int_{a}^{b} f(x) dx'
        },
        {
          label: '\\iint',
          filterText: '\\iint iint integrale doppio',
          insertText: '\\iint_{${1:D}} ${2:f(x, y)} \\, dx \\, dy$0',
          documentation: 'Integrale doppio'
        },
        {
          label: '\\oint',
          filterText: '\\oint oint integrale linea chiuso',
          insertText: '\\oint_{${1:\\Gamma}} ${2:\\vec{F}} \\cdot d\\vec{r}$0',
          documentation: 'Integrale di linea chiuso'
        },
        {
          label: '\\sum',
          filterText: '\\sum sum sommatoria',
          insertText: '\\sum_{${1:i=1}}^{${2:n}} ${3:a_i}$0',
          documentation: 'Sommatoria: \\sum_{i=1}^{n} a_i'
        },
        {
          label: '\\prod',
          filterText: '\\prod prod produttoria',
          insertText: '\\prod_{${1:i=1}}^{${2:n}} ${3:x_i}$0',
          documentation: 'Produttoria: \\prod_{i=1}^{n} x_i'
        },
        {
          label: '\\lim',
          filterText: '\\lim lim limite',
          insertText: '\\lim_{${1:x} \\to ${2:\\infty}} ${3:f(x)}$0',
          documentation: 'Limite: \\lim_{x \\to \\infty} f(x)'
        },
        {
          label: '\\partial',
          filterText: '\\partial partial derivata parziale diff',
          insertText: '\\frac{\\partial ${1:f}}{\\partial ${2:x}}$0',
          documentation: 'Derivata parziale'
        },
        {
          label: '\\binom',
          filterText: '\\binom binom coefficiente binomiale combinazioni',
          insertText: '\\binom{${1:n}}{${2:k}}$0',
          documentation: 'Coefficiente binomiale (n su k)'
        },
        {
          label: '\\left\\right',
          filterText: '\\left\\right left right parentesi grandi',
          insertText: '\\left( ${1:espressione} \\right)$0',
          documentation: 'Parentesi adattive in base all\'altezza del contenuto'
        },
        {
          label: '\\mathbb',
          filterText: '\\mathbb mathbb insiemi numerici R N Z C',
          insertText: '\\mathbb{${1:R}}$0',
          documentation: 'Font blackboard bold (es. insiemi numerici R, N, Z, Q, C)'
        },
        {
          label: '\\mathcal',
          filterText: '\\mathcal mathcal calligrafico',
          insertText: '\\mathcal{${1:L}}$0',
          documentation: 'Font matematico calligrafico'
        },
        {
          label: '\\mathbf',
          filterText: '\\mathbf mathbf grassetto math vettore',
          insertText: '\\mathbf{${1:x}}$0',
          documentation: 'Font matematico in grassetto'
        },
        {
          label: '\\text',
          filterText: '\\text text testo formula',
          insertText: '\\text{${1:testo}}$0',
          documentation: 'Inserisci testo regolare all\'interno di una formula matematica'
        },

        // --- Teoremi, Dimostrazioni & Ambienti Scientifici ---
        {
          label: 'theorem',
          filterText: 'theorem \\theorem \\begin{theorem} teorema',
          insertText: '\\begin{theorem}[${1:Nome Teorema}]\n  \\label{thm:${2:label}}\n  ${3:Enunciato del teorema.}\n\\end{theorem}\n$0',
          documentation: 'Ambiente Teorema (amsthm)'
        },
        {
          label: 'lemma',
          filterText: 'lemma \\lemma \\begin{lemma}',
          insertText: '\\begin{lemma}\n  \\label{lem:${1:label}}\n  ${2:Enunciato del lemma.}\n\\end{lemma}\n$0',
          documentation: 'Ambiente Lemma'
        },
        {
          label: 'proposition',
          filterText: 'proposition \\proposition \\begin{proposition} proposizione',
          insertText: '\\begin{proposition}\n  \\label{prop:${1:label}}\n  ${2:Enunciato della proposizione.}\n\\end{proposition}\n$0',
          documentation: 'Ambiente Proposizione'
        },
        {
          label: 'corollary',
          filterText: 'corollary \\corollary \\begin{corollary} corollario',
          insertText: '\\begin{corollary}\n  \\label{cor:${1:label}}\n  ${2:Enunciato del corollario.}\n\\end{corollary}\n$0',
          documentation: 'Ambiente Corollario'
        },
        {
          label: 'definition',
          filterText: 'definition \\definition \\begin{definition} definizione def',
          insertText: '\\begin{definition}[${1:Termine}]\n  \\label{def:${2:label}}\n  ${3:Definizione del termine.}\n\\end{definition}\n$0',
          documentation: 'Ambiente Definizione'
        },
        {
          label: 'proof',
          filterText: 'proof \\proof \\begin{proof} dimostrazione',
          insertText: '\\begin{proof}\n  ${1:Dimostrazione.}\n\\end{proof}\n$0',
          documentation: 'Ambiente Dimostrazione con quadratino QED finale'
        },
        {
          label: 'example',
          filterText: 'example \\example \\begin{example} esempio',
          insertText: '\\begin{example}\n  ${1:Esempio illustrativo.}\n\\end{example}\n$0',
          documentation: 'Ambiente Esempio'
        },
        {
          label: 'remark',
          filterText: 'remark \\remark \\begin{remark} osservazione nota',
          insertText: '\\begin{remark}\n  ${1:Osservazione o nota esplicativa.}\n\\end{remark}\n$0',
          documentation: 'Ambiente Osservazione / Remark'
        },

        // --- Tabelle ---
        {
          label: 'table',
          filterText: 'table \\table \\begin{table} tabella float booktabs',
          insertText: '\\begin{table}[htbp]\n  \\centering\n  \\caption{${1:Didascalia tabella}}\n  \\label{tab:${2:label}}\n  \\begin{tabular}{${3:llr}}\n    \\toprule\n    \\textbf{${4:Colonna 1}} & \\textbf{${5:Colonna 2}} & \\textbf{${6:Colonna 3}} \\\\\n    \\midrule\n    ${7:Dato 1} & ${8:Dato 2} & ${9:Dato 3} \\\\\n    ${10:Dato 4} & ${11:Dato 5} & ${12:Dato 6} \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}\n$0',
          documentation: 'Tabella professionale fluttuante con booktabs (toprule, midrule, bottomrule)'
        },
        {
          label: 'tabular',
          filterText: 'tabular \\tabular \\begin{tabular}',
          insertText: '\\begin{tabular}{${1:|c|c|}}\n  \\hline\n  ${2:Intestazione 1} & ${3:Intestazione 2} \\\\\n  \\hline\n  ${4:Dato 1} & ${5:Dato 2} \\\\\n  \\hline\n\\end{tabular}\n$0',
          documentation: 'Griglia tabellare base'
        },

        // --- Figure & Grafica ---
        {
          label: 'figure',
          filterText: 'figure \\figure \\begin{figure} immagine fig',
          insertText: '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=${1:0.8}\\textwidth]{${2:figures/diagram.png}}\n  \\caption{${3:Didascalia figura}}\n  \\label{fig:${4:label}}\n\\end{figure}\n$0',
          documentation: 'Figura fluttuante con didascalia ed etichetta'
        },
        {
          label: 'subfigure',
          filterText: 'subfigure \\subfigure figure affiancate subcaption',
          insertText: '\\begin{figure}[htbp]\n  \\centering\n  \\begin{subfigure}[b]{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\textwidth]{${1:figures/fig1.png}}\n    \\caption{${2:Prima figura}}\n    \\label{fig:${3:sub1}}\n  \\end{subfigure}\n  \\hfill\n  \\begin{subfigure}[b]{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\textwidth]{${4:figures/fig2.png}}\n    \\caption{${5:Seconda figura}}\n    \\label{fig:${6:sub2}}\n  \\end{subfigure}\n  \\caption{${7:Didascalia globale}}\n  \\label{fig:${8:main}}\n\\end{figure}\n$0',
          documentation: 'Due sottofigure affiancate con didascalie individuali'
        },
        {
          label: 'tikzpicture',
          filterText: 'tikzpicture \\tikzpicture \\begin{tikzpicture} tikz disegno grafico',
          insertText: '\\begin{tikzpicture}\n  \\draw[thick, ->] (0,0) -- (3,0) node[anchor=north west] {${1:x}};\n  \\draw[thick, ->] (0,0) -- (0,3) node[anchor=south east] {${2:y}};\n  ${3:\\draw[blue, thick] (0,0) -- (2,2);}\n\\end{tikzpicture}\n$0',
          documentation: 'Disegno o diagramma vettoriale TikZ'
        },

        // --- Algoritmi & Sorgenti di Codice ---
        {
          label: 'algorithm',
          filterText: 'algorithm \\algorithm \\begin{algorithm} algo pseudocodice algorithmic',
          insertText: '\\begin{algorithm}[H]\n  \\caption{${1:Nome Algoritmo}}\n  \\label{alg:${2:label}}\n  \\begin{algorithmic}[1]\n    \\Require ${3:Input}\n    \\Ensure ${4:Output}\n    \\State ${5:Inizializzazione}\n    \\While{${6:condizione}}\n      \\State ${7:istruzione}\n    \\EndWhile\n    \\State \\textbf{return} ${8:risultato}\n  \\end{algorithmic}\n\\end{algorithm}\n$0',
          documentation: 'Pseudocodice strutturato con algorithmicx'
        },
        {
          label: 'lstlisting',
          filterText: 'lstlisting \\lstlisting \\begin{lstlisting} codice code sorgente listings',
          insertText: '\\begin{lstlisting}[language=${1:Python}, caption={${2:Titolo sorgente}}, label=lst:${3:label}]\n${4:# Inserisci codice qui}\n\\end{lstlisting}\n$0',
          documentation: 'Blocco sorgente con evidenziazione sintassi (listings)'
        },
        {
          label: 'minted',
          filterText: 'minted \\minted \\begin{minted} codice evidenziato pygments',
          insertText: '\\begin{minted}[linenos, frame=lines]{${1:python}}\n${2:# Inserisci codice qui}\n\\end{minted}\n$0',
          documentation: 'Blocco sorgente evidenziato con minted/pygments'
        },

        // --- Elenchi & Liste ---
        {
          label: 'itemize',
          filterText: 'itemize \\itemize \\begin{itemize} elenco puntato lista',
          insertText: '\\begin{itemize}\n  \\item ${1:Primo elemento}\n  \\item ${2:Secondo elemento}\n\\end{itemize}\n$0',
          documentation: 'Elenco puntato (itemize)'
        },
        {
          label: 'enumerate',
          filterText: 'enumerate \\enumerate \\begin{enumerate} elenco numerato',
          insertText: '\\begin{enumerate}\n  \\item ${1:Primo elemento}\n  \\item ${2:Secondo elemento}\n\\end{enumerate}\n$0',
          documentation: 'Elenco numerato (enumerate)'
        },
        {
          label: 'description',
          filterText: 'description \\description \\begin{description} glossario definizioni',
          insertText: '\\begin{description}\n  \\item[${1:Termine 1}] ${2:Descrizione 1}\n  \\item[${3:Termine 2}] ${4:Descrizione 2}\n\\end{description}\n$0',
          documentation: 'Elenco descrittivo a termini'
        },

        // --- Sezioni & Struttura del Documento ---
        {
          label: '\\chapter',
          filterText: '\\chapter chapter capitolo',
          insertText: '\\chapter{${1:Titolo Capitolo}}\n\\label{chap:${2:label}}\n$0',
          documentation: 'Nuovo capitolo (book / report)'
        },
        {
          label: '\\section',
          filterText: '\\section section sezione',
          insertText: '\\section{${1:Titolo Sezione}}\n\\label{sec:${2:label}}\n$0',
          documentation: 'Nuova sezione'
        },
        {
          label: '\\subsection',
          filterText: '\\subsection subsection sottosezione',
          insertText: '\\subsection{${1:Titolo Sottosezione}}\n\\label{subsec:${2:label}}\n$0',
          documentation: 'Nuova sottosezione'
        },
        {
          label: '\\subsubsection',
          filterText: '\\subsubsection subsubsection',
          insertText: '\\subsubsection{${1:Titolo Sotto-sottosezione}}\n$0',
          documentation: 'Nuova sotto-sottosezione'
        },
        {
          label: '\\paragraph',
          filterText: '\\paragraph paragraph paragrafo',
          insertText: '\\paragraph{${1:Titolo Paragrafo}} $0',
          documentation: 'Nuovo paragrafo intitolato'
        },
        {
          label: '\\appendix',
          filterText: '\\appendix appendix appendice',
          insertText: '\\appendix\n$0',
          documentation: 'Inizio sezione appendici'
        },

        // --- Citazioni, Riferimenti & Bibliografia ---
        {
          label: '\\cite',
          filterText: '\\cite cite citazione bibliografia',
          insertText: '\\cite{${1:chiave}}$0',
          documentation: 'Citazione bibliografica standard'
        },
        {
          label: '\\citep',
          filterText: '\\citep citep citazione parentesi natbib',
          insertText: '\\citep{${1:chiave}}$0',
          documentation: 'Citazione tra parentesi (natbib)'
        },
        {
          label: '\\citet',
          filterText: '\\citet citet citazione testuale natbib',
          insertText: '\\citet{${1:chiave}}$0',
          documentation: 'Citazione testuale autore-anno (natbib)'
        },
        {
          label: '\\ref',
          filterText: '\\ref ref riferimento incrociato',
          insertText: '\\ref{${1:label}}$0',
          documentation: 'Riferimento incrociato generico'
        },
        {
          label: '\\eqref',
          filterText: '\\eqref eqref equazione riferimento parentesi',
          insertText: '\\eqref{eq:${1:label}}$0',
          documentation: 'Riferimento ad equazione con parentesi tonde automatiche (amsmath)'
        },
        {
          label: '\\pageref',
          filterText: '\\pageref pageref pagina',
          insertText: '\\pageref{${1:label}}$0',
          documentation: 'Numero di pagina del riferimento'
        },
        {
          label: '\\autoref',
          filterText: '\\autoref autoref riferimento automatico hyperref',
          insertText: '\\autoref{${1:label}}$0',
          documentation: 'Riferimento con nome prefisso automatico (Sezione, Figura, Tabella) tramite hyperref'
        },
        {
          label: '\\label',
          filterText: '\\label label etichetta',
          insertText: '\\label{${1:sec}:${2:nome}}$0',
          documentation: 'Etichetta per riferimenti incrociati'
        },
        {
          label: '\\footnote',
          filterText: '\\footnote footnote nota pie pagina',
          insertText: '\\footnote{${1:Testo della nota a piè di pagina}}$0',
          documentation: 'Nota a piè di pagina'
        },
        {
          label: '\\href',
          filterText: '\\href href link url ipertestuale',
          insertText: '\\href{${1:https://example.com}}{${2:Testo link}}$0',
          documentation: 'Collegamento ipertestuale con testo personalizzato'
        },
        {
          label: '\\url',
          filterText: '\\url url link indirizzo web',
          insertText: '\\url{${1:https://example.com}}$0',
          documentation: 'URL visualizzato direttamente'
        },

        // --- Box, Minipage & Presentazioni Beamer ---
        {
          label: 'minipage',
          filterText: 'minipage \\minipage \\begin{minipage}',
          insertText: '\\begin{minipage}{${1:0.48}\\textwidth}\n  ${2:% Contenuto colonna}\n\\end{minipage}$0',
          documentation: 'Blocco a larghezza fissa per impaginazione a colonne'
        },
        {
          label: 'tcolorbox',
          filterText: 'tcolorbox \\tcolorbox \\begin{tcolorbox} riquadro colorato',
          insertText: '\\begin{tcolorbox}[title=${1:Titolo Box}, colback=blue!5!white, colframe=blue!75!black]\n  ${2:Contenuto del riquadro colorato}\n\\end{tcolorbox}$0',
          documentation: 'Riquadro estetico avanzato con tcolorbox'
        },
        {
          label: 'frame',
          filterText: 'frame \\frame \\begin{frame} beamer slide presentazione',
          insertText: '\\begin{frame}{${1:Titolo Slide}}\n  \\framesubtitle{${2:Sottotitolo}}\n  ${3:% Contenuto della slide}\n\\end{frame}\n$0',
          documentation: 'Slide di presentazione (Beamer)'
        },

        // --- Template BibTeX ---
        {
          label: '@article',
          filterText: '@article bibtex articolo rivista journal',
          insertText: '@article{${1:chiave},\n  author  = {${2:Nome Cognome}},\n  title   = {${3:Titolo Articolo}},\n  journal = {${4:Nome Rivista}},\n  year    = {${5:2026}},\n  volume  = {${6:1}},\n  pages   = {${7:1--10}}\n}$0',
          documentation: 'Voce bibliografica per articolo scientifico su rivista (BibTeX)'
        },
        {
          label: '@book',
          filterText: '@book bibtex libro monografia publisher',
          insertText: '@book{${1:chiave},\n  author    = {${2:Nome Cognome}},\n  title     = {${3:Titolo Libro}},\n  publisher = {${4:Casa Editrice}},\n  year      = {${5:2026}}\n}$0',
          documentation: 'Voce bibliografica per libro o manuale (BibTeX)'
        },
        {
          label: '@inproceedings',
          filterText: '@inproceedings bibtex conferenza atti paper proceedings',
          insertText: '@inproceedings{${1:chiave},\n  author    = {${2:Nome Cognome}},\n  title     = {${3:Titolo Paper}},\n  booktitle = {${4:Atti della Conferenza}},\n  year      = {${5:2026}}\n}$0',
          documentation: 'Voce bibliografica per articolo in conferenza / atti (BibTeX)'
        }
      ];

      const suggestions = rawSnippets.map((s) => ({
        label: s.label,
        filterText: s.filterText || s.label,
        kind: S,
        insertText: s.insertText,
        insertTextRules: R,
        detail: 'LaTeX Snippet',
        documentation: s.documentation,
        range
      }));

      return { suggestions };
    }
  });
}

// Formatting Toolbar Actions
document.querySelectorAll('.tool-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!state.editor) return;
    const action = btn.dataset.action;
    const selection = state.editor.getSelection();
    const model = state.editor.getModel();
    const selectedText = model.getValueInRange(selection);

    let replacement = '';
    switch (action) {
      case 'bold': replacement = `\\textbf{${selectedText || 'testo'}}`; break;
      case 'italic': replacement = `\\textit{${selectedText || 'testo'}}`; break;
      case 'inline-math': replacement = `$${selectedText || 'x'}$`; break;
      case 'display-math': replacement = `\\[\n  ${selectedText || 'E = mc^2'}\n\\]\n`; break;
      case 'equation': replacement = `\\begin{equation}\n  ${selectedText || 'E = mc^2'}\n\\end{equation}\n`; break;
      case 'fraction': replacement = `\\frac{${selectedText || 'a'}}{b}`; break;
      case 'section': replacement = `\\section{${selectedText || 'Nuova Sezione'}}\n`; break;
      case 'itemize': replacement = `\\begin{itemize}\n  \\item ${selectedText || 'Elemento'}\n\\end{itemize}\n`; break;
      case 'cite': replacement = `\\cite{${selectedText || 'chiave'}}`; break;
    }

    if (replacement) {
      state.editor.executeEdits('toolbar', [{
        range: selection,
        text: replacement,
        forceMoveMarkers: true
      }]);
      state.editor.focus();
    }
  });
});

// Connect to Yjs Relay WebSocket
function connectRelay() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/${encodeURIComponent(state.roomName)}`;

  syncIndicator.className = 'sync-badge syncing';
  syncIndicator.querySelector('.text').textContent = 'Connessione...';

  const ws = new WebSocket(wsUrl);
  ws.binaryType = 'arraybuffer';
  state.ws = ws;

  ws.onopen = () => {
    syncIndicator.className = 'sync-badge';
    syncIndicator.querySelector('.text').textContent = 'Sincronizzato';

    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeSyncStep1(encoder, state.doc);
    ws.send(encoding.toUint8Array(encoder));

    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, 1);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(state.awareness, [state.doc.clientID])
    );
    ws.send(encoding.toUint8Array(awarenessEncoder));

    checkExistingPdf();
  };

  ws.onmessage = (event) => {
    const uint8Array = new Uint8Array(event.data);
    const decoder = decoding.createDecoder(uint8Array);
    const messageType = decoding.readVarUint(decoder);

    if (messageType === 0) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      syncProtocol.readSyncMessage(decoder, encoder, state.doc, ws);
      if (encoding.length(encoder) > 1 && ws.readyState === WebSocket.OPEN) {
        ws.send(encoding.toUint8Array(encoder));
      }
    } else if (messageType === 1) {
      awarenessProtocol.applyAwarenessUpdate(
        state.awareness,
        decoding.readVarUint8Array(decoder),
        ws
      );
    }
  };

  ws.onclose = () => {
    syncIndicator.className = 'sync-badge syncing';
    syncIndicator.querySelector('.text').textContent = 'Riconnessione...';
    setTimeout(connectRelay, 3000);
  };

  state.doc.on('update', (update, origin) => {
    if (origin !== ws && ws.readyState === WebSocket.OPEN) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      syncProtocol.writeUpdate(encoder, update);
      ws.send(encoding.toUint8Array(encoder));
    }
  });

  state.awareness.on('update', ({ added, updated, removed }, origin) => {
    const changedClients = added.concat(updated).concat(removed);
    if (origin !== ws && ws.readyState === WebSocket.OPEN) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(state.awareness, changedClients)
      );
      ws.send(encoding.toUint8Array(encoder));
    }
    updateCollaboratorsUI();
    renderRemoteCursors();
  });
}

function updateCollaboratorsUI() {
  collaboratorAvatars.innerHTML = '';
  const states = state.awareness.getStates();
  const humanUsers = [];

  for (const [clientId, clientState] of states.entries()) {
    if (!clientState || !clientState.user) continue;
    // Exclude background daemons and internal sync bots
    if (clientState.isDaemon || clientState.user.isDaemon || clientState.clientType === 'daemon') continue;

    const isSelf = clientId === state.doc.clientID;
    humanUsers.push({
      clientId,
      name: clientState.user.name || (isSelf ? (state.userName || 'Tu') : 'Collaboratore'),
      color: clientState.user.color || '#10b981',
      isSelf
    });
  }

  // Ensure current local user is shown if awareness hasn't propagated yet
  if (humanUsers.length === 0 && state.userName) {
    humanUsers.push({
      clientId: state.doc.clientID,
      name: state.userName,
      color: state.userColor || '#10b981',
      isSelf: true
    });
  }

  // Sort so current user is displayed first
  humanUsers.sort((a, b) => (b.isSelf ? 1 : 0) - (a.isSelf ? 1 : 0));

  // Update dynamic count label
  const count = humanUsers.length;
  const countLabel = document.getElementById('online-count-label');
  if (countLabel) {
    if (count === 1) {
      countLabel.textContent = `1 online (Solo tu)`;
    } else {
      countLabel.textContent = `${count} persone online`;
    }
  }

  // Populate avatar bubbles
  for (const u of humanUsers) {
    const bubble = document.createElement('div');
    bubble.className = 'peer-bubble';
    if (u.isSelf) bubble.classList.add('self-bubble');
    bubble.style.backgroundColor = u.color;
    bubble.textContent = (u.name || 'U').charAt(0).toUpperCase();
    bubble.title = `${u.name} ${u.isSelf ? '(Tu)' : '(Online)'}`;
    collaboratorAvatars.appendChild(bubble);
  }
}

function renderRemoteCursors() {
  if (!state.editor || !window.monaco) return;
  const states = state.awareness.getStates();
  const model = state.editor.getModel();
  if (!model) return;

  for (const [clientId, clientState] of states.entries()) {
    if (clientId === state.doc.clientID) continue;
    const cursor = clientState.cursor;
    const oldDecorations = state.peerDecorations.get(clientId) || [];

    if (cursor && cursor.file === state.currentFile && cursor.lineNumber) {
      const newDecorations = state.editor.deltaDecorations(oldDecorations, [
        {
          range: new window.monaco.Range(cursor.lineNumber, cursor.column, cursor.lineNumber, cursor.column),
          options: {
            className: 'yRemoteSelectionHead',
            hoverMessage: { value: `**${clientState.user?.name || 'Collaboratore'}**` }
          }
        }
      ]);
      state.peerDecorations.set(clientId, newDecorations);
    } else if (oldDecorations.length > 0) {
      state.editor.deltaDecorations(oldDecorations, []);
      state.peerDecorations.delete(clientId);
    }
  }
}

// ================= Hierarchical File Tree Engine =================
function buildFileHierarchy(filesMap) {
  const root = { name: '', path: '', isDirectory: true, children: new Map() };

  for (const [filePath, meta] of filesMap.entries()) {
    if (filePath.endsWith('/.gitkeep')) {
      const dirPath = filePath.replace(/\/\.gitkeep$/, '');
      ensureFolderExists(root, dirPath);
      continue;
    }

    const parts = filePath.split('/');
    let current = root;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isFile = i === parts.length - 1;
      const subPath = parts.slice(0, i + 1).join('/');

      if (isFile) {
        current.children.set(part, {
          name: part,
          path: filePath,
          isDirectory: false,
          meta
        });
      } else {
        if (!current.children.has(part)) {
          current.children.set(part, {
            name: part,
            path: subPath,
            isDirectory: true,
            children: new Map()
          });
        }
        current = current.children.get(part);
      }
    }
  }
  return root;
}

function ensureFolderExists(root, dirPath) {
  const parts = dirPath.split('/');
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const subPath = parts.slice(0, i + 1).join('/');
    if (!current.children.has(part)) {
      current.children.set(part, {
        name: part,
        path: subPath,
        isDirectory: true,
        children: new Map()
      });
    }
    current = current.children.get(part);
  }
}

// ================= Main Document & Compiler Settings =================
function setMainDocument(filePath) {
  if (!filePath) return;
  state.mainFile = filePath;
  state.settingsMap.set('mainFile', filePath);
  updateMainDocUI();
  renderFileTree();
}

function updateMainDocUI() {
  if (selectMainDoc && state.mainFile) {
    selectMainDoc.value = state.mainFile;
  }
  if (drawerMainFile && state.mainFile) {
    drawerMainFile.value = state.mainFile;
  }
  btnRecompile.title = `Ricompila LaTeX [${state.mainFile || 'main.tex'}] (Ctrl+Enter)`;
}

function populateMainDocSelects() {
  const texFiles = Array.from(state.filesMap.keys())
    .filter((k) => k.endsWith('.tex') && !k.endsWith('/.gitkeep'))
    .sort();

  if (!state.mainFile || !texFiles.includes(state.mainFile)) {
    const saved = state.settingsMap.get('mainFile');
    if (saved && texFiles.includes(saved)) {
      state.mainFile = saved;
    } else {
      let candidate = texFiles.find((f) => {
        const text = state.doc.getText(`file:${f}`).toString();
        return text.includes('\\documentclass');
      });
      if (!candidate && texFiles.includes('main.tex')) candidate = 'main.tex';
      state.mainFile = candidate || texFiles[0] || 'main.tex';
      if (texFiles.length > 0) {
        state.settingsMap.set('mainFile', state.mainFile);
      }
    }
  }

  const fill = (selectElem) => {
    if (!selectElem) return;
    const current = state.mainFile;
    selectElem.innerHTML = '';
    if (texFiles.length === 0) {
      const opt = document.createElement('option');
      opt.value = 'main.tex';
      opt.textContent = 'main.tex (default)';
      selectElem.appendChild(opt);
      return;
    }
    for (const f of texFiles) {
      const opt = document.createElement('option');
      opt.value = f;
      opt.textContent = f;
      if (f === current) opt.selected = true;
      selectElem.appendChild(opt);
    }
  };

  fill(selectMainDoc);
  fill(drawerMainFile);
  updateMainDocUI();

  if (drawerFileCount) {
    const nonKeep = Array.from(state.filesMap.keys()).filter((k) => !k.endsWith('/.gitkeep'));
    drawerFileCount.textContent = `${nonKeep.length} file`;
  }
}

async function deleteFile(filePath) {
  try {
    await fetch(`/api/file-delete/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath })
    });
  } catch (err) {
    console.warn('[Delete file] Server error:', err.message);
  }

  state.doc.transact(() => {
    state.filesMap.delete(filePath);
    const folderPrefix = filePath + '/';
    for (const k of Array.from(state.filesMap.keys())) {
      if (k.startsWith(folderPrefix)) {
        state.filesMap.delete(k);
      }
    }
  }, 'web-ui');

  if (state.currentFile === filePath || state.currentFile.startsWith(filePath + '/')) {
    const remaining = Array.from(state.filesMap.keys()).filter((k) => !k.endsWith('/.gitkeep'));
    selectFile(remaining[0] || 'main.tex');
  }
  renderFileTree();
  showToast(`🗑️ "${filePath}" eliminato con successo.`);
}

async function renameFile(oldPath, newPath) {
  if (!oldPath || !newPath || oldPath === newPath) return;

  try {
    await fetch(`/api/file-rename/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPath, newPath })
    });
  } catch (err) {
    console.warn('[Rename file] Server error:', err.message);
  }

  state.doc.transact(() => {
    if (state.filesMap.has(oldPath)) {
      const meta = state.filesMap.get(oldPath) || {};
      if (meta.type === 'text') {
        const oldYText = state.doc.getText(`file:${oldPath}`);
        const text = oldYText.toString();
        const newYText = state.doc.getText(`file:${newPath}`);
        newYText.delete(0, newYText.length);
        newYText.insert(0, text);
        oldYText.delete(0, oldYText.length);

        state.filesMap.set(newPath, {
          ...meta,
          path: newPath,
          size: text.length,
          updated: Date.now()
        });
      } else {
        state.filesMap.set(newPath, {
          ...meta,
          path: newPath,
          updated: Date.now()
        });
      }
      state.filesMap.delete(oldPath);
    }

    const folderPrefix = oldPath + '/';
    for (const k of Array.from(state.filesMap.keys())) {
      if (k.startsWith(folderPrefix)) {
        const renamedKey = newPath + '/' + k.slice(folderPrefix.length);
        const meta = state.filesMap.get(k) || {};
        if (meta.type === 'text') {
          const oldYText = state.doc.getText(`file:${k}`);
          const text = oldYText.toString();
          const newYText = state.doc.getText(`file:${renamedKey}`);
          newYText.delete(0, newYText.length);
          newYText.insert(0, text);
          oldYText.delete(0, oldYText.length);
          state.filesMap.set(renamedKey, { ...meta, path: renamedKey, size: text.length, updated: Date.now() });
        } else {
          state.filesMap.set(renamedKey, { ...meta, path: renamedKey, updated: Date.now() });
        }
        state.filesMap.delete(k);
      }
    }
  }, 'web-ui');

  if (state.currentFile === oldPath) {
    state.currentFile = newPath;
    if (currentOpenFile) currentOpenFile.textContent = newPath;
  } else if (state.currentFile.startsWith(oldPath + '/')) {
    state.currentFile = newPath + '/' + state.currentFile.slice((oldPath + '/').length);
    if (currentOpenFile) currentOpenFile.textContent = state.currentFile;
  }

  if (state.mainFile === oldPath) {
    state.mainFile = newPath;
  }

  renderFileTree();
  showToast(`✏️ Rinominato in "${newPath}"!`);
}

function moveFileToFolder(sourcePath, targetFolder) {
  if (!sourcePath) return;
  const fileName = sourcePath.split('/').pop();
  const cleanTarget = targetFolder ? targetFolder.replace(/^\/+/, '').replace(/\/+$/, '') : '';
  const newPath = cleanTarget ? `${cleanTarget}/${fileName}` : fileName;
  if (newPath === sourcePath) return;

  if (state.filesMap.has(newPath)) {
    if (!confirm(`Il file "${newPath}" esiste già. Vuoi sovrascriverlo?`)) return;
  }
  renameFile(sourcePath, newPath);
}

function renderFileTree() {
  fileTree.innerHTML = '';
  const hierarchy = buildFileHierarchy(state.filesMap);

  if (hierarchy.children.size === 0) {
    fileTree.innerHTML = `
      <div style="padding:20px 12px;font-size:12px;color:var(--text-muted);text-align:center;">
        <div style="margin-bottom:10px;">Nessun file nel progetto</div>
        <button id="btn-tree-create-first" class="btn btn-secondary" style="font-size:12px;padding:6px 12px;cursor:pointer;width:100%;">+ Crea file LaTeX</button>
      </div>
    `;
    const btnFirst = document.getElementById('btn-tree-create-first');
    if (btnFirst) {
      btnFirst.addEventListener('click', () => {
        const name = prompt('Nome del file LaTeX (es. main.tex, appunti.tex):', 'main.tex');
        if (name) createFile(name.trim().replace(/^\/+/, ''));
      });
    }
    return;
  }

  function renderNode(node, container) {
    const sorted = Array.from(node.children.values()).sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    sorted.forEach((item) => {
      if (item.isDirectory) {
        const folderDiv = document.createElement('div');
        folderDiv.className = 'tree-node is-dir';
        folderDiv.dataset.folderPath = item.path;

        const isOpen = state.expandedFolders.has(item.path);

        const row = document.createElement('div');
        row.className = 'tree-row';
        row.innerHTML = `
          <div class="tree-row-content">
            ${getChevronIcon(isOpen)}
            ${getFolderIcon(isOpen)}
            <span class="tree-name tree-folder-name">${escapeHtml(item.name)}</span>
          </div>
          <div class="tree-row-actions">
            <button class="tree-action-btn" title="Crea file in questa cartella">+</button>
            <button class="tree-action-btn rename-btn" title="Rinomina cartella">✏️</button>
            <button class="tree-action-btn danger" title="Elimina cartella">✕</button>
          </div>
        `;

        row.querySelector('.tree-row-content').addEventListener('click', () => {
          if (state.expandedFolders.has(item.path)) {
            state.expandedFolders.delete(item.path);
          } else {
            state.expandedFolders.add(item.path);
          }
          renderFileTree();
        });

        row.querySelector('.tree-action-btn:not(.danger):not(.rename-btn)').addEventListener('click', (e) => {
          e.stopPropagation();
          const fileName = prompt(`Nuovo file in "${item.name}/" (es. intro.tex):`, 'nuovo_file.tex');
          if (fileName) {
            const clean = `${item.path}/${fileName.trim().replace(/^\/+/, '')}`;
            createFile(clean);
          }
        });

        row.querySelector('.rename-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const newName = prompt(`Rinomina la cartella "${item.name}" in:`, item.name);
          if (newName && newName.trim() && newName.trim() !== item.name) {
            const cleanNewName = newName.trim().replace(/^\/+/, '').replace(/\/+$/, '');
            const parentDir = item.path.includes('/') ? item.path.slice(0, item.path.lastIndexOf('/')) : '';
            const targetNewPath = parentDir ? `${parentDir}/${cleanNewName}` : cleanNewName;
            renameFile(item.path, targetNewPath);
          }
        });

        row.querySelector('.tree-action-btn.danger').addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`Eliminare la cartella "${item.name}" e tutti i suoi file?`)) {
            deleteFile(item.path);
          }
        });

        // Drag & Drop onto Folder
        row.addEventListener('dragover', (e) => {
          if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            row.classList.add('drag-over');
          }
        });
        row.addEventListener('dragleave', (e) => {
          row.classList.remove('drag-over');
        });
        row.addEventListener('drop', (e) => {
          const src = e.dataTransfer.getData('application/x-texsync-file');
          if (src) {
            e.preventDefault();
            e.stopPropagation();
            row.classList.remove('drag-over');
            moveFileToFolder(src, item.path);
          }
        });

        folderDiv.appendChild(row);

        const childrenContainer = document.createElement('div');
        childrenContainer.className = `tree-children ${isOpen ? '' : 'collapsed'}`;
        renderNode(item, childrenContainer);
        folderDiv.appendChild(childrenContainer);

        container.appendChild(folderDiv);
      } else {
        const row = document.createElement('div');
        const isActive = item.path === state.currentFile;
        const isTex = item.name.endsWith('.tex');
        const isMain = isTex && item.path === state.mainFile;

        row.className = `tree-row ${isActive ? 'active' : ''}`;
        row.draggable = true;
        row.dataset.filePath = item.path;
        row.innerHTML = `
          <div class="tree-row-content">
            <span style="width:14px;flex-shrink:0;"></span>
            ${getFileIcon(item.name)}
            <span class="tree-name">${escapeHtml(item.name)}</span>
            ${isMain ? '<span class="main-doc-badge" title="Documento principale di compilazione">⭐ MAIN</span>' : ''}
          </div>
          <div class="tree-row-actions">
            ${isTex && !isMain ? `<button class="tree-action-btn set-main" title="Imposta come documento principale">⭐</button>` : ''}
            <button class="tree-action-btn rename-btn" title="Rinomina file">✏️</button>
            <button class="tree-action-btn danger" title="Elimina file">✕</button>
          </div>
        `;

        row.querySelector('.tree-row-content').addEventListener('click', () => {
          selectFile(item.path);
        });

        const btnSetMain = row.querySelector('.set-main');
        if (btnSetMain) {
          btnSetMain.addEventListener('click', (e) => {
            e.stopPropagation();
            setMainDocument(item.path);
          });
        }

        const btnRename = row.querySelector('.rename-btn');
        if (btnRename) {
          btnRename.addEventListener('click', (e) => {
            e.stopPropagation();
            const newName = prompt(`Rinomina "${item.name}" in:`, item.name);
            if (newName && newName.trim() && newName.trim() !== item.name) {
              const cleanNewName = newName.trim().replace(/^\/+/, '');
              const parentDir = item.path.includes('/') ? item.path.slice(0, item.path.lastIndexOf('/')) : '';
              const targetNewPath = parentDir ? `${parentDir}/${cleanNewName}` : cleanNewName;
              renameFile(item.path, targetNewPath);
            }
          });
        }

        row.querySelector('.tree-action-btn.danger').addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`Eliminare definitivamente "${item.name}"?`)) {
            deleteFile(item.path);
          }
        });

        // Drag & Drop: Drag start for file
        row.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('application/x-texsync-file', item.path);
          e.dataTransfer.setData('text/plain', item.path);
          e.dataTransfer.effectAllowed = 'move';
          row.classList.add('dragging');
        });
        row.addEventListener('dragend', () => {
          row.classList.remove('dragging');
          document.querySelectorAll('.drag-over, .drag-over-root').forEach((el) => {
            el.classList.remove('drag-over', 'drag-over-root');
          });
        });

        container.appendChild(row);
      }
    });
  }

  renderNode(hierarchy, fileTree);
}

// Enable dropping files to the root of fileTree
if (fileTree) {
  fileTree.addEventListener('dragover', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) {
      e.preventDefault();
      fileTree.classList.add('drag-over-root');
    }
  });
  fileTree.addEventListener('dragleave', (e) => {
    if (!fileTree.contains(e.relatedTarget)) {
      fileTree.classList.remove('drag-over-root');
    }
  });
  fileTree.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) {
      fileTree.classList.remove('drag-over-root');
      const src = e.dataTransfer.getData('application/x-texsync-file');
      if (src && !e.target.closest('.tree-node.is-dir')) {
        e.preventDefault();
        e.stopPropagation();
        moveFileToFolder(src, '');
      }
    }
  });
}

function createFile(filePath) {
  if (!state.filesMap.has(filePath)) {
    state.doc.transact(() => {
      state.filesMap.set(filePath, {
        path: filePath,
        type: 'text',
        size: 0,
        updated: Date.now()
      });
      const yText = state.doc.getText(`file:${filePath}`);
      if (filePath.endsWith('.tex')) {
        const base = filePath.split('/').pop().replace(/\.tex$/, '');
        yText.insert(0, `% ${filePath}\n\\section{${base}}\n\n`);
      }
    }, 'web-ui');
    selectFile(filePath);
  }
}

function isImageFile(filePath) {
  return /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(filePath || '');
}

function loadImagePreview(filePath) {
  const imgElem = document.getElementById('image-preview-img');
  const nameElem = document.getElementById('image-preview-name');
  const dimElem = document.getElementById('image-preview-dim');
  const copyBtn = document.getElementById('btn-copy-latex-img');
  const downloadLink = document.getElementById('btn-download-img');

  if (nameElem) nameElem.textContent = filePath;
  if (dimElem) dimElem.textContent = 'Caricamento dimensioni...';

  let src = `/api/file/${encodeURIComponent(state.roomName)}/${encodeURI(filePath)}?t=${Date.now()}`;
  if (state.filesMap) {
    const entry = state.filesMap.get(filePath);
    if (entry && entry.data) {
      const ext = filePath.split('.').pop().toLowerCase();
      const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      src = `data:${mime};base64,${entry.data}`;
    }
  }

  if (imgElem) {
    imgElem.onload = () => {
      if (dimElem) dimElem.textContent = `${imgElem.naturalWidth} × ${imgElem.naturalHeight} px`;
    };
    imgElem.onerror = () => {
      if (dimElem) dimElem.textContent = 'File immagine salvato sul disco del progetto';
    };
    imgElem.src = src;
  }

  if (copyBtn) {
    copyBtn.onclick = (e) => {
      e.stopPropagation();
      const cleanLabel = filePath.split('/').pop().replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
      const snippet = `\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${filePath}}\n  \\caption{Didascalia}\n  \\label{fig:${cleanLabel}}\n\\end{figure}\n`;
      navigator.clipboard.writeText(snippet).then(() => {
        showToast('Snippet \\includegraphics copiato negli appunti!');
      });
    };
  }

  if (downloadLink) {
    downloadLink.href = src;
    downloadLink.download = filePath.split('/').pop();
  }
}

function selectFile(filePath) {
  state.currentFile = filePath;
  currentOpenFile.textContent = filePath;
  renderFileTree();

  const imgContainer = document.getElementById('image-preview-container');
  const monacoContainer = document.getElementById('monaco-container');
  const fallbackEditor = document.getElementById('fallback-editor');
  const btnFormat = document.getElementById('btn-format-code');

  if (isImageFile(filePath)) {
    if (monacoContainer) monacoContainer.style.display = 'none';
    if (fallbackEditor) fallbackEditor.style.display = 'none';
    if (btnFormat) btnFormat.style.display = 'none';
    if (imgContainer) {
      imgContainer.classList.remove('hidden');
      loadImagePreview(filePath);
    }
  } else {
    if (imgContainer) imgContainer.classList.add('hidden');
    if (monacoContainer) monacoContainer.style.display = 'block';
    if (btnFormat) btnFormat.style.display = 'inline-flex';
    loadFileIntoEditor(filePath);
    setTimeout(() => {
      state.editor?.layout();
    }, 40);
  }

  if (window.innerWidth <= 768) {
    toggleSidebar(false);
    switchMobileView('editor');
  }
}

function loadFileIntoEditor(filePath) {
  if (!state.editor) return;
  const yText = state.doc.getText(`file:${filePath}`);
  state.isApplyingRemote = true;
  state.editor.setValue(yText.toString() || '% File vuoto');
  state.isApplyingRemote = false;

  yText.observe((event, transaction) => {
    if (transaction.origin === 'web-monaco') return;
    if (state.currentFile !== filePath) return;
    state.isApplyingRemote = true;
    const pos = state.editor.getPosition();
    state.editor.setValue(yText.toString());
    if (pos) state.editor.setPosition(pos);
    state.isApplyingRemote = false;
    updateStats();
    updateMathPreview();
  });

  updateStats();
  updateMathPreview();
}

function updateStats() {
  if (!state.editor) return;
  const text = state.editor.getValue();
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  sbWordcount.textContent = `${words} parole`;
  sbCharcount.textContent = `${text.length} caratteri`;
}

// Compile Engine Integration
async function triggerCompile(showSuccessTab = true) {
  if (state.isCompiling) return;
  state.isCompiling = true;

  btnRecompile.classList.add('compiling');
  document.getElementById('recompile-label').textContent = 'Compilazione...';

  const termStatus = document.getElementById('terminal-status-badge');
  if (termStatus) {
    termStatus.className = 'terminal-status-tag compiling';
    termStatus.textContent = 'Compilazione in corso...';
  }

  const targetMain = state.mainFile || 'main.tex';
  const targetEngine = state.compilerEngine || 'latexmk';

  // Capture current PDF viewing position to preserve across compile
  const currentPos = getCurrentPdfPosition();
  if (currentPos) state.lastPdfPosition = currentPos;

  try {
    const res = await fetch(`/api/compile/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mainFile: targetMain, engine: targetEngine })
    });
    const data = await res.json();

    btnRecompile.classList.remove('compiling');
    document.getElementById('recompile-label').textContent = 'Ricompila';
    state.isCompiling = false;

    rawLogContent.textContent = data.logs || 'Nessun log disponibile.';

    if (data.success && data.pdfUrl) {
      emptyPdfState.style.display = 'none';
      await renderPdfDocument(data.pdfUrl);
      btnDownloadPdf.href = data.pdfUrl;

      if (pdfDestPath && data.pdfLocation) {
        pdfDestPath.textContent = data.pdfLocation;
      }

      compileErrorBadge.className = 'error-badge success';
      compileErrorBadge.textContent = '0';
      logsBadge.className = 'tab-badge';
      logsBadge.textContent = '0';

      if (termStatus) {
        termStatus.className = 'terminal-status-tag';
        termStatus.textContent = 'Compilato con successo';
      }

      clearMonacoErrors();

      const durStr = data.durationMs ? ` in ${(data.durationMs / 1000).toFixed(1)}s` : '';
      showToast(`✅ PDF creato nella cartella del file${durStr}!`);

      if (showSuccessTab) {
        switchPreviewTab('pdf-view');
      }

      if (window.innerWidth <= 768 && state.mobileView !== 'preview') {
        if (mobilePdfDot) mobilePdfDot.classList.remove('hidden');
      }
    } else {
      const errCount = data.errors?.length || 1;
      compileErrorBadge.className = 'error-badge has-errors';
      compileErrorBadge.textContent = `${errCount} err`;
      logsBadge.className = 'tab-badge error';
      logsBadge.textContent = `${errCount}`;

      if (termStatus) {
        termStatus.className = 'terminal-status-tag error';
        termStatus.textContent = `${errCount} errore/i`;
      }

      renderErrorCards(data.errors || []);
      setMonacoErrors(data.errors || []);

      showToast(`❌ Compilazione fallita: ${errCount} errori rilevati`, true);
      switchPreviewTab('logs-view');
    }
  } catch (err) {
    btnRecompile.classList.remove('compiling');
    document.getElementById('recompile-label').textContent = 'Ricompila';
    state.isCompiling = false;
    if (termStatus) {
      termStatus.className = 'terminal-status-tag error';
      termStatus.textContent = 'Errore di rete';
    }
    showToast('Errore di comunicazione: ' + err.message, true);
  }
}

// ================= LaTeX Error Diagnosis & Quick Fix Engine =================
function diagnoseLatexError(err) {
  const msg = (err.message || '').toLowerCase();
  const rawMsg = err.message || '';
  const snippet = err.errorSnippet || '';
  const line = err.line || 1;

  // 1. Undefined control sequence
  if (msg.includes('undefined control sequence') || snippet.includes('undefined control sequence')) {
    let commandMatch = snippet.match(/\\([a-zA-Z]+)/) || rawMsg.match(/\\([a-zA-Z]+)/);
    let cmd = commandMatch ? commandMatch[1] : '';

    const packageMap = {
      'eqref': 'amsmath',
      'text': 'amsmath',
      'align': 'amsmath',
      'bmatrix': 'amsmath',
      'pmatrix': 'amsmath',
      'DeclareMathOperator': 'amsmath',
      'iint': 'amsmath',
      'iiint': 'amsmath',
      'includegraphics': 'graphicx',
      'rotatebox': 'graphicx',
      'resizebox': 'graphicx',
      'url': 'hyperref',
      'href': 'hyperref',
      'hypersetup': 'hyperref',
      'color': 'xcolor',
      'textcolor': 'xcolor',
      'definecolor': 'xcolor',
      'colorbox': 'xcolor',
      'mathbb': 'amssymb',
      'mathbbm': 'bbm',
      'mathscr': 'mathrsfs',
      'toprule': 'booktabs',
      'midrule': 'booktabs',
      'bottomrule': 'booktabs',
      'cancel': 'cancel',
      'multirow': 'multirow',
      'geometry': 'geometry',
      'blindtext': 'blindtext',
      'lipsum': 'lipsum',
      'subcaption': 'subcaption',
      'captionof': 'caption'
    };

    const suggestedPackage = cmd ? packageMap[cmd] : null;

    if (suggestedPackage) {
      return {
        title: `Comando non riconosciuto: \\${cmd}`,
        explanation: `Il comando <code>\\${cmd}</code> richiede il pacchetto LaTeX <code>${suggestedPackage}</code>.`,
        cause: `Nel preambolo manca l'istruzione <code>\\usepackage{${suggestedPackage}}</code>.`,
        suggestion: `Aggiungi <code>\\usepackage{${suggestedPackage}}</code> prima di <code>\\begin{document}</code>.`,
        fix: {
          label: `Aggiungi \\usepackage{${suggestedPackage}}`,
          apply: () => addPackageToPreamble(suggestedPackage)
        }
      };
    }

    return {
      title: 'Comando non definito (Undefined control sequence)',
      explanation: 'LaTeX ha trovato un comando non riconosciuto o un refuso di digitazione.',
      cause: 'Il comando potrebbe essere scritto con lettere errate oppure richiede un pacchetto non ancora importato.',
      suggestion: `Verifica la riga ${line} e correggi il nome del comando o importa il pacchetto necessario con <code>\\usepackage{...}</code>.`
    };
  }

  // 2. Missing $ inserted
  if (msg.includes('missing $ inserted') || msg.includes('extra }, or forgotten $')) {
    return {
      title: 'Carattere speciale o formula non racchiusa in $...$',
      explanation: 'I caratteri speciali come <code>_</code> (trattino basso) o i simboli matematici possono essere usati solo dentro la modalità matematica.',
      cause: 'Probabilmente hai scritto un nome di file con trattino basso (es. <code>mio_file.png</code>) o un simbolo matematico senza il simbolo del dollaro.',
      suggestion: 'Se è testo normale, usa <code>\\_</code> invece di <code>_</code>. Se è matematica, racchiudila tra <code>$...$</code>.',
      fix: {
        label: 'Sostituisci _ con \\_ nella riga',
        apply: () => escapeUnderscoresOnLine(line)
      }
    };
  }

  // 3. File not found
  if (msg.includes('file') && msg.includes('not found')) {
    const fileMatch = rawMsg.match(/File ['`"]?([^'`"]+)['`"]? not found/i);
    const missingName = fileMatch ? fileMatch[1] : '';
    return {
      title: `File non trovato${missingName ? ': ' + missingName : ''}`,
      explanation: `LaTeX ha provato a caricare il file <code>${missingName || 'richiesto'}</code> ma non esiste nel percorso specificato.`,
      cause: 'Il file immagine o pacchetto non è presente nella cartella del progetto o il percorso relativo non è corretto.',
      suggestion: 'Assicurati che il file si trovi nell\'albero dei file (es. nella cartella <code>figures/</code>) e controlla maiuscole/minuscole.'
    };
  }

  // 4. Environment mismatch
  if (msg.includes('ended by') || (msg.includes('\\begin') && msg.includes('\\end'))) {
    const envMatch = rawMsg.match(/\\begin\{([^}]+)\} on input line \d+ ended by \\end\{([^}]+)\}/i);
    if (envMatch) {
      const [_, openEnv, closeEnv] = envMatch;
      return {
        title: `Ambiente non chiuso correttamente (${openEnv} ≠ ${closeEnv})`,
        explanation: `L'ambiente aperto con <code>\\begin{${openEnv}}</code> è stato chiuso con <code>\\end{${closeEnv}}</code>.`,
        cause: 'I nomi di apertura e chiusura dell\'ambiente non coincidono.',
        suggestion: `Sostituisci <code>\\end{${closeEnv}}</code> con <code>\\end{${openEnv}}</code> alla riga ${line}.`,
        fix: {
          label: `Correggi in \\end{${openEnv}}`,
          apply: () => replaceOnLine(line, `\\end{${closeEnv}}`, `\\end{${openEnv}}`)
        }
      };
    }
  }

  // 5. Paragraph ended before ... was complete
  if (msg.includes('paragraph ended before') || msg.includes('runaway argument')) {
    return {
      title: 'Riga vuota dentro un comando (Runaway Argument)',
      explanation: 'È stata inserita una riga vuota all\'interno dell\'argomento di un comando che non supporta a capo (es. \\section, \\textbf, \\caption).',
      cause: 'Manca la parentesi graffa di chiusura <code>}</code> prima dell\'a capo.',
      suggestion: `Controlla la riga ${line} e verifica che le parentesi graffe siano chiuse prima di andare a capo.`
    };
  }

  // 6. Lonely item
  if (msg.includes('lonely \\item') || msg.includes('command \\item invalid in math mode') || msg.includes('item')) {
    return {
      title: 'Comando \\item fuori da un elenco',
      explanation: 'Il comando <code>\\item</code> può essere utilizzato solo dentro un elenco puntato o numerato.',
      cause: 'Manca l\'ambiente contenitore <code>\\begin{itemize}</code> o <code>\\begin{enumerate}</code>.',
      suggestion: 'Racchiudi gli elementi all\'interno di <code>\\begin{itemize} ... \\end{itemize}</code>.'
    };
  }

  // Default diagnosis
  return {
    title: 'Errore di sintassi o compilazione LaTeX',
    explanation: 'Il compilatore ha riscontrato un problema di formattazione o una direttiva non valida.',
    cause: 'Sintassi LaTeX non corretta, pacchetti mancanti o delimitatori non bilanciati.',
    suggestion: `Fai clic sulla card per posizionare il cursore direttamente alla riga ${line} nell'editor.`
  };
}

function addPackageToPreamble(packageName) {
  if (!state.editor) return;
  const model = state.editor.getModel();
  if (!model) return;

  const content = model.getValue();
  if (content.includes(`\\usepackage{${packageName}}`) || content.includes(`\\usepackage[${packageName}]`)) {
    showToast(`Il pacchetto ${packageName} è già presente nel documento.`);
    return;
  }

  const docMatch = content.match(/\\begin\{document\}/);
  if (docMatch) {
    const pos = model.getPositionAt(docMatch.index);
    model.pushEditOperations([], [{
      range: new state.monaco.Range(pos.lineNumber, 1, pos.lineNumber, 1),
      text: `\\usepackage{${packageName}}\n`
    }], () => null);
  } else {
    model.pushEditOperations([], [{
      range: new state.monaco.Range(1, 1, 1, 1),
      text: `\\usepackage{${packageName}}\n`
    }], () => null);
  }

  showToast(`✅ Aggiunto \\usepackage{${packageName}} nel preambolo!`);
  triggerCompile(true);
}

function escapeUnderscoresOnLine(lineNumber) {
  if (!state.editor) return;
  const model = state.editor.getModel();
  if (!model || lineNumber < 1 || lineNumber > model.getLineCount()) return;

  const lineContent = model.getLineContent(lineNumber);
  const updated = lineContent.replace(/(?<!\\)_/g, '\\_');
  if (updated === lineContent) {
    showToast('Nessun carattere _ da correggere su questa riga.');
    return;
  }

  model.pushEditOperations([], [{
    range: new state.monaco.Range(lineNumber, 1, lineNumber, lineContent.length + 1),
    text: updated
  }], () => null);

  showToast(`✅ Trattini bassi convertiti in \\_ alla riga ${lineNumber}!`);
  triggerCompile(true);
}

function replaceOnLine(lineNumber, targetStr, replacementStr) {
  if (!state.editor) return;
  const model = state.editor.getModel();
  if (!model || lineNumber < 1 || lineNumber > model.getLineCount()) return;

  const lineContent = model.getLineContent(lineNumber);
  if (!lineContent.includes(targetStr)) {
    showToast(`Testo "${targetStr}" non trovato alla riga ${lineNumber}.`);
    return;
  }

  const updated = lineContent.replace(targetStr, replacementStr);
  model.pushEditOperations([], [{
    range: new state.monaco.Range(lineNumber, 1, lineNumber, lineContent.length + 1),
    text: updated
  }], () => null);

  showToast(`✅ Corretto in "${replacementStr}"!`);
  triggerCompile(true);
}

function renderErrorCards(errors) {
  errorsList.innerHTML = '';
  if (errors.length === 0) {
    errorsList.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:8px 0;">Nessun errore rilevato.</div>';
    return;
  }

  errors.forEach((err) => {
    const card = document.createElement('div');
    card.className = 'error-card';

    const diag = diagnoseLatexError(err);

    card.innerHTML = `
      <div class="error-card-header">
        <div class="error-card-title">
          <span class="error-line-badge">Riga ${err.line || '?'}</span>
          <span class="error-file-badge">${escapeHtml(err.file || 'sorgente')}</span>
        </div>
        <button class="btn-error-assist" title="Spiegazione e Soluzione Guidata">
          💡 Risolvi
        </button>
      </div>
      <div class="error-card-msg">${escapeHtml(err.message)}</div>
      ${err.errorSnippet ? `<pre class="error-card-snippet">${escapeHtml(err.errorSnippet)}</pre>` : ''}
      <div class="error-assist-panel hidden">
        <div class="assist-section">
          <span class="assist-label">🔍 ${escapeHtml(diag.title)}</span>
          <span class="assist-text">${diag.explanation}</span>
        </div>
        <div class="assist-section">
          <span class="assist-label">🎯 Causa</span>
          <span class="assist-text">${diag.cause}</span>
        </div>
        <div class="assist-section">
          <span class="assist-label">🛠️ Soluzione</span>
          <span class="assist-text">${diag.suggestion}</span>
        </div>
        ${diag.fix ? `
          <button class="btn-quick-fix">
            ⚡ ${escapeHtml(diag.fix.label)}
          </button>
        ` : ''}
      </div>
    `;

    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-error-assist') || e.target.closest('.btn-quick-fix')) return;
      if (state.editor && err.line) {
        state.editor.revealLineInCenter(err.line);
        state.editor.setPosition({ lineNumber: err.line, column: 1 });
        state.editor.focus();
        if (window.innerWidth <= 768) {
          switchMobileView('editor');
        }
      }
    });

    const btnAssist = card.querySelector('.btn-error-assist');
    const assistPanel = card.querySelector('.error-assist-panel');
    btnAssist.addEventListener('click', (e) => {
      e.stopPropagation();
      assistPanel.classList.toggle('hidden');
      btnAssist.textContent = assistPanel.classList.contains('hidden') ? '💡 Risolvi' : '▲ Chiudi';
    });

    const btnFix = card.querySelector('.btn-quick-fix');
    if (btnFix && diag.fix) {
      btnFix.addEventListener('click', (e) => {
        e.stopPropagation();
        diag.fix.apply();
      });
    }

    errorsList.appendChild(card);
  });
}

function setMonacoErrors(errors) {
  if (!state.editor || !state.monaco) return;
  const model = state.editor.getModel();
  if (!model) return;

  const markers = errors.map((err) => ({
    severity: state.monaco.MarkerSeverity.Error,
    message: err.message,
    startLineNumber: err.line || 1,
    startColumn: 1,
    endLineNumber: err.line || 1,
    endColumn: 100
  }));

  state.monaco.editor.setModelMarkers(model, 'latex-compiler', markers);
}

function clearMonacoErrors() {
  if (!state.editor || !state.monaco) return;
  const model = state.editor.getModel();
  if (model) {
    state.monaco.editor.setModelMarkers(model, 'latex-compiler', []);
  }
}

// ================= Interactive PDF Viewer & SyncTeX Navigation =================
let currentPdfDoc = null;
let currentPdfUrl = null;
let currentSyncTeXDecorations = [];

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
}

// Helpers to remember and restore the exact PDF viewing page & scroll ratio
function getCurrentPdfPosition() {
  const container = document.getElementById('pdf-container');
  if (!container) return null;
  const containerRect = container.getBoundingClientRect();
  const pages = container.querySelectorAll('.pdf-page-wrapper');
  if (pages.length === 0) return null;

  let bestPage = 1;
  let bestVisibleHeight = -1;
  let pageOffsetRatio = 0;

  for (const page of pages) {
    const pageNum = parseInt(page.dataset.pageNumber, 10) || 1;
    const pageRect = page.getBoundingClientRect();

    const visibleTop = Math.max(containerRect.top, pageRect.top);
    const visibleBottom = Math.min(containerRect.bottom, pageRect.bottom);
    const visibleHeight = Math.max(0, visibleBottom - visibleTop);

    if (visibleHeight > bestVisibleHeight) {
      bestVisibleHeight = visibleHeight;
      bestPage = pageNum;
      const scrolledIntoPage = Math.max(0, containerRect.top - pageRect.top);
      pageOffsetRatio = pageRect.height > 0 ? (scrolledIntoPage / pageRect.height) : 0;
    }
  }

  return { pageNumber: bestPage, pageOffsetRatio: Math.min(1, Math.max(0, pageOffsetRatio)) };
}

function restorePdfPosition(pos) {
  if (!pos) return;
  const container = document.getElementById('pdf-container');
  if (!container) return;

  const page = container.querySelector(`.pdf-page-wrapper[data-page-number="${pos.pageNumber}"]`);
  if (page) {
    const containerRect = container.getBoundingClientRect();
    const pageRect = page.getBoundingClientRect();
    const pageTopInScroll = (pageRect.top - containerRect.top) + container.scrollTop;
    const targetScrollTop = pageTopInScroll + (pos.pageOffsetRatio || 0) * pageRect.height;
    container.scrollTop = Math.max(0, targetScrollTop);
  }
}

async function renderPdfDocument(url) {
  currentPdfUrl = url;
  emptyPdfState.style.display = 'none';
  btnDownloadPdf.href = url;

  if (!window.pdfjsLib) {
    pdfFrame.classList.remove('hidden');
    pdfFrame.src = url;
    return;
  }

  const container = document.getElementById('pdf-container');
  if (!container) return;

  // Capture position before re-rendering
  const savedPos = getCurrentPdfPosition() || state.lastPdfPosition;

  try {
    const loadingTask = window.pdfjsLib.getDocument({
      url: url,
      cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/',
      cMapPacked: true
    });
    const pdfDoc = await loadingTask.promise;
    currentPdfDoc = pdfDoc;
    await renderPdfPages(pdfDoc, (state.zoomLevel || 100) / 100);

    // Restore page and scroll position across compilations
    if (savedPos) {
      state.lastPdfPosition = savedPos;
      setTimeout(() => restorePdfPosition(savedPos), 30);
    }
  } catch (err) {
    console.error('Error rendering PDF with PDF.js:', err);
    container.innerHTML = '';
    pdfFrame.classList.remove('hidden');
    pdfFrame.src = url;
  }
}

async function renderPdfPages(pdfDoc, zoomScale = 1.0) {
  const container = document.getElementById('pdf-container');
  if (!container) return;
  container.innerHTML = '';

  const numPages = pdfDoc.numPages;
  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1.0 });
    const dpr = window.devicePixelRatio || 1;
    const viewport = page.getViewport({ scale: zoomScale });

    const pageWrapper = document.createElement('div');
    pageWrapper.className = 'pdf-page-wrapper';
    pageWrapper.dataset.pageNumber = pageNum;
    pageWrapper.style.width = `${Math.floor(viewport.width)}px`;
    pageWrapper.style.height = `${Math.floor(viewport.height)}px`;

    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-canvas';
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const clickOverlay = document.createElement('div');
    clickOverlay.className = 'pdf-page-overlay';
    clickOverlay.title = 'Fai doppio click per andare alla riga esatta nel sorgente LaTeX';

    clickOverlay.addEventListener('dblclick', (e) => {
      const rect = clickOverlay.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      // Transform from rendered CSS pixels to PDF points (72 DPI)
      const ptX = (clickX / rect.width) * baseViewport.width;
      const ptY = (clickY / rect.height) * baseViewport.height;

      handlePdfSyncTeX(pageNum, ptX, ptY, e.clientX, e.clientY);
    });

    pageWrapper.appendChild(canvas);
    pageWrapper.appendChild(clickOverlay);
    container.appendChild(pageWrapper);

    await page.render({ canvasContext: ctx, viewport }).promise;
  }
}

function showSyncRipple(clientX, clientY) {
  const ripple = document.createElement('div');
  ripple.className = 'pdf-sync-ripple';
  ripple.style.left = `${clientX}px`;
  ripple.style.top = `${clientY}px`;
  document.body.appendChild(ripple);
  setTimeout(() => ripple.remove(), 700);
}

function highlightLineTemporarily(lineNumber) {
  if (!state.editor || !state.monaco) return;
  const range = new state.monaco.Range(lineNumber, 1, lineNumber, 1);
  currentSyncTeXDecorations = state.editor.deltaDecorations(currentSyncTeXDecorations, [
    {
      range: range,
      options: {
        isWholeLine: true,
        className: 'synctex-highlight-line',
        linesDecorationsClassName: 'synctex-margin-glyph'
      }
    }
  ]);

  setTimeout(() => {
    if (state.editor) {
      currentSyncTeXDecorations = state.editor.deltaDecorations(currentSyncTeXDecorations, []);
    }
  }, 2400);
}

// Helper to find the matching project file in filesMap for SyncTeX
function findMatchingProjectFile(serverFile) {
  if (!state.filesMap || !serverFile) return null;
  const cleanServer = serverFile.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '').toLowerCase();

  // 1. Direct match
  for (const key of state.filesMap.keys()) {
    const cleanKey = key.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '').toLowerCase();
    if (cleanKey === cleanServer) return key;
  }

  // 2. Suffix match (e.g. server returned 'sections/intro.tex' and key is 'sections/intro.tex' or vice-versa)
  for (const key of state.filesMap.keys()) {
    const cleanKey = key.replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '').toLowerCase();
    if (cleanKey.endsWith('/' + cleanServer) || cleanServer.endsWith('/' + cleanKey)) return key;
  }

  // 3. Basename match (e.g. 'intro.tex' matches 'sections/intro.tex')
  const serverBase = cleanServer.split('/').pop();
  for (const key of state.filesMap.keys()) {
    const keyBase = key.split('/').pop().toLowerCase();
    if (keyBase === serverBase) return key;
  }

  return null;
}

// Backward SyncTeX (PDF Double-Click -> Editor File & Line)
async function handlePdfSyncTeX(page, ptX, ptY, clientX, clientY) {
  showSyncRipple(clientX, clientY);
  try {
    const res = await fetch(`/api/synctex/backward/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page, x: ptX, y: ptY })
    });
    const data = await res.json();
    if (data.success && data.file && data.line) {
      const matchedFile = findMatchingProjectFile(data.file) || data.file;

      // 1. If targeting a different file than open one, open it and expand folders
      if (state.currentFile !== matchedFile) {
        const parts = matchedFile.split('/');
        if (parts.length > 1) {
          for (let i = 1; i < parts.length; i++) {
            state.expandedFolders.add(parts.slice(0, i).join('/'));
          }
        }
        selectFile(matchedFile);
      }

      // 2. Position cursor and scroll into center
      setTimeout(() => {
        if (state.editor) {
          state.editor.revealLineInCenter(data.line);
          state.editor.setPosition({ lineNumber: data.line, column: data.column || 1 });
          state.editor.focus();
          highlightLineTemporarily(data.line);
        }
      }, 60);

      showToast(`🎯 SyncTeX: ${matchedFile} riga ${data.line}`);
    } else {
      showToast(data.message || 'Nessun punto LaTeX trovato.', true);
    }
  } catch (err) {
    console.error('SyncTeX error:', err);
    showToast('Errore SyncTeX: ' + err.message, true);
  }
}

// ================= Forward SyncTeX (Editor Line -> PDF Page & Position) =================
async function syncPdfToEditorPosition(file, line, column = 1) {
  if (!file || !line) return;
  try {
    const res = await fetch(`/api/synctex/forward/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file, line, column })
    });
    const data = await res.json();
    if (!data.success || !data.page) {
      if (data.message) showToast(data.message, true);
      return;
    }

    const container = document.getElementById('pdf-container');
    if (!container) return;

    // Locate the target page wrapper in the PDF viewer
    const pageWrapper = container.querySelector(`.pdf-page-wrapper[data-page-number="${data.page}"]`);
    if (!pageWrapper) return;

    const zoomScale = (state.zoomLevel || 100) / 100;
    const ptY = data.y || data.v || 72;
    const ptX = data.x || data.h || 72;

    const containerRect = container.getBoundingClientRect();
    const pageRect = pageWrapper.getBoundingClientRect();
    const pageTopInScroll = (pageRect.top - containerRect.top) + container.scrollTop;
    const targetY = pageTopInScroll + (ptY * zoomScale);
    const targetScrollTop = Math.max(0, targetY - (container.clientHeight / 2));

    container.scrollTo({
      top: targetScrollTop,
      behavior: 'smooth'
    });

    state.lastPdfPosition = {
      pageNumber: data.page,
      pageOffsetRatio: pageRect.height > 0 ? (ptY * zoomScale) / pageRect.height : 0
    };

    // Pulse highlight marker at exact location
    showForwardHighlight(pageWrapper, ptX * zoomScale, ptY * zoomScale);
    showToast(`🎯 SyncTeX: Pagina ${data.page}`);
  } catch (err) {
    console.warn('[SyncTeX Forward] Notice:', err.message);
  }
}

function showForwardHighlight(pageWrapper, x, y) {
  pageWrapper.querySelectorAll('.pdf-forward-indicator, .pdf-forward-line').forEach(el => el.remove());

  const indicator = document.createElement('div');
  indicator.className = 'pdf-forward-indicator';
  indicator.style.left = `${Math.round(x)}px`;
  indicator.style.top = `${Math.round(y)}px`;

  const line = document.createElement('div');
  line.className = 'pdf-forward-line';
  line.style.top = `${Math.round(y)}px`;

  pageWrapper.appendChild(line);
  pageWrapper.appendChild(indicator);

  setTimeout(() => {
    indicator.remove();
    line.remove();
  }, 2200);
}

// Open PDF in a new browser tab
function openPdfInNewTab() {
  const url = currentPdfUrl || `/api/pdf/${encodeURIComponent(state.roomName)}?t=${Date.now()}`;
  window.open(url, '_blank');
}

if (btnOpenPdfTab) {
  btnOpenPdfTab.addEventListener('click', openPdfInNewTab);
}
if (drawerBtnOpenPdfTab) {
  drawerBtnOpenPdfTab.addEventListener('click', () => {
    closeDrawer();
    openPdfInNewTab();
  });
}

// Continuously remember current PDF scroll position
const pdfContainerElem = document.getElementById('pdf-container');
if (pdfContainerElem) {
  let scrollTrackTimer = null;
  pdfContainerElem.addEventListener('scroll', () => {
    if (scrollTrackTimer) clearTimeout(scrollTrackTimer);
    scrollTrackTimer = setTimeout(() => {
      const pos = getCurrentPdfPosition();
      if (pos) state.lastPdfPosition = pos;
    }, 150);
  });
}

async function checkExistingPdf() {
  try {
    const res = await fetch(`/api/pdf/${encodeURIComponent(state.roomName)}`, { method: 'HEAD' });
    if (res.ok) {
      const url = `/api/pdf/${encodeURIComponent(state.roomName)}?t=${Date.now()}`;
      renderPdfDocument(url);
    }
  } catch {
    // PDF not built yet
  }
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

document.querySelectorAll('.p-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    switchPreviewTab(tab.dataset.view);
  });
});

function switchPreviewTab(targetView) {
  document.querySelectorAll('.p-tab').forEach((t) => {
    t.classList.toggle('active', t.dataset.view === targetView);
  });
  document.querySelectorAll('.preview-content').forEach((c) => {
    c.classList.toggle('hidden', c.id !== targetView);
  });
}

if (chkAutocompile) {
  chkAutocompile.addEventListener('change', () => {
    state.autoCompile = chkAutocompile.checked;
    if (drawerChkAutocompile) drawerChkAutocompile.checked = chkAutocompile.checked;
  });
}

if (btnRecompile) btnRecompile.addEventListener('click', () => triggerCompile(true));
if (compileErrorBadge) {
  compileErrorBadge.addEventListener('click', () => {
    switchPreviewTab('logs-view');
    if (window.innerWidth <= 768) {
      switchMobileView('preview');
    }
  });
}

if (btnZoomIn) {
  btnZoomIn.addEventListener('click', () => {
    state.zoomLevel = Math.min(200, state.zoomLevel + 20);
    applyPdfZoom();
  });
}

if (btnZoomOut) {
  btnZoomOut.addEventListener('click', () => {
    state.zoomLevel = Math.max(60, state.zoomLevel - 20);
    applyPdfZoom();
  });
}

function applyPdfZoom() {
  zoomLabel.textContent = `${state.zoomLevel}%`;
  const scale = state.zoomLevel / 100;
  const container = document.getElementById('pdf-container');
  if (container && currentPdfDoc) {
    const savedPos = getCurrentPdfPosition() || state.lastPdfPosition;
    renderPdfPages(currentPdfDoc, scale).then(() => {
      if (savedPos) {
        state.lastPdfPosition = savedPos;
        setTimeout(() => restorePdfPosition(savedPos), 20);
      }
    });
  } else if (pdfFrame) {
    pdfFrame.style.transform = `scale(${scale})`;
    pdfFrame.style.transformOrigin = 'top center';
    pdfFrame.style.width = `${100 / scale}%`;
    pdfFrame.style.height = `${100 / scale}%`;
  }
}

btnRefreshPdf.addEventListener('click', () => {
  const url = `/api/pdf/${encodeURIComponent(state.roomName)}?t=${Date.now()}`;
  renderPdfDocument(url);
});

// Resizer Dragging
let isResizing = false;
resizer.addEventListener('mousedown', () => {
  isResizing = true;
  resizer.classList.add('dragging');
});

window.addEventListener('mousemove', (e) => {
  if (!isResizing) return;
  const containerWidth = document.querySelector('.workspace').offsetWidth;
  const sidebarWidth = document.getElementById('sidebar').offsetWidth;
  const availableWidth = containerWidth - sidebarWidth;
  const newEditorWidth = e.clientX - sidebarWidth;
  const minEditor = 250;
  const minPreview = 250;

  if (newEditorWidth > minEditor && availableWidth - newEditorWidth > minPreview) {
    editorSection.style.flex = 'none';
    editorSection.style.width = `${newEditorWidth}px`;
    previewPanel.style.width = `${availableWidth - newEditorWidth}px`;
    if (state.editor) state.editor.layout();
  }
});

window.addEventListener('mouseup', () => {
  if (isResizing) {
    isResizing = false;
    resizer.classList.remove('dragging');
    if (state.editor) state.editor.layout();
  }
});

// Double click resizer to reset to 50/50 split
resizer.addEventListener('dblclick', () => {
  editorSection.style.flex = '1';
  editorSection.style.width = '';
  previewPanel.style.width = '50%';
  if (state.editor) state.editor.layout();
  showToast('Layout ripristinato a metà pagina (50%)');
});

// Interactive Terminal Buttons
const btnCopyTerminal = document.getElementById('btn-copy-terminal');
if (btnCopyTerminal) {
  btnCopyTerminal.addEventListener('click', () => {
    const text = rawLogContent ? rawLogContent.textContent : '';
    if (text) {
      navigator.clipboard.writeText(text).then(() => {
        showToast('Output del terminale copiato negli appunti!');
      }).catch(() => {
        showToast('Impossibile copiare il log');
      });
    }
  });
}

const btnClearTerminal = document.getElementById('btn-clear-terminal');
if (btnClearTerminal) {
  btnClearTerminal.addEventListener('click', () => {
    if (rawLogContent) rawLogContent.textContent = 'Terminale pulito.';
    if (errorsList) errorsList.innerHTML = '';
    const termStatus = document.getElementById('terminal-status-badge');
    if (termStatus) {
      termStatus.className = 'terminal-status-tag';
      termStatus.textContent = 'Pronto';
    }
    showToast('Terminale pulito');
  });
}

// Global shortcut Ctrl+\ to toggle between PDF preview and Output Terminal
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
    e.preventDefault();
    const activeTab = document.querySelector('.p-tab.active');
    const isPdf = activeTab && activeTab.dataset.view === 'pdf-view';
    switchPreviewTab(isPdf ? 'logs-view' : 'pdf-view');
  }
});

// File Management: New File
btnNewFile.addEventListener('click', () => {
  const fileName = prompt('Nome del nuovo file (es. capitolo2.tex, bibliografia.bib):', 'capitolo2.tex');
  if (fileName) {
    const clean = fileName.trim().replace(/^\/+/, '');
    createFile(clean);
  }
});

// File Management: New Folder
if (btnNewFolder) {
  btnNewFolder.addEventListener('click', () => {
    const folderName = prompt('Nome della nuova cartella (es. sections, chapters, figures):', 'sections');
    if (folderName) {
      const clean = folderName.trim().replace(/^\/+|\/+$/g, '');
      if (clean) {
        state.expandedFolders.add(clean);
        createFile(`${clean}/capitolo.tex`);
      }
    }
  });
}

// File Management: Upload Files
btnUploadFile.addEventListener('click', () => hiddenFileInput.click());

hiddenFileInput.addEventListener('change', async (e) => {
  const files = e.target.files;
  if (!files || files.length === 0) return;

  for (const file of files) {
    const reader = new FileReader();
    const isText = file.name.endsWith('.tex') || file.name.endsWith('.bib') || file.name.endsWith('.txt');

    reader.onload = async (ev) => {
      const payload = {
        filename: file.name,
        isText
      };
      if (isText) {
        payload.content = ev.target.result;
      } else {
        payload.base64 = ev.target.result.split(',')[1];
      }

      await fetch(`/api/upload/${encodeURIComponent(state.roomName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    };

    if (isText) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  }
  hiddenFileInput.value = '';
});

// Download Project as ZIP with JSZip
btnDownloadZip.addEventListener('click', async () => {
  if (!window.JSZip) {
    alert('JSZip caricamento in corso, riprova tra qualche secondo.');
    return;
  }
  const zip = new window.JSZip();
  const files = state.filesMap;

  for (const [filePath, meta] of files.entries()) {
    if (meta.type === 'text') {
      const yText = state.doc.getText(`file:${filePath}`);
      zip.file(filePath, yText.toString());
    } else if (meta.data) {
      zip.file(filePath, meta.data, { base64: true });
    }
  }

  const content = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(content);
  a.download = `${state.roomName}.zip`;
  a.click();
});

// Share Modal
btnShare.addEventListener('click', async () => {
  shareModal.classList.remove('hidden');
  try {
    const res = await fetch('/api/network-info');
    const net = await res.json();
    const currentRoom = encodeURIComponent(state.roomName);

    const tailscaleInput = document.getElementById('share-tailscale-link');
    const lanInput = document.getElementById('share-lan-link');
    const cliCmd = document.getElementById('share-cli-cmd');

    if (net.tailscaleUrl) {
      tailscaleInput.value = `${net.tailscaleUrl}/?room=${currentRoom}`;
      cliCmd.textContent = `texsync-daemon --server ws://${net.tailscaleIp}:${net.port} --room "${state.roomName}"`;
    } else {
      tailscaleInput.value = 'Tailscale non attivo su questa macchina';
    }

    if (net.lanUrl) {
      lanInput.value = `${net.lanUrl}/?room=${currentRoom}`;
      if (!net.tailscaleUrl) {
        cliCmd.textContent = `texsync-daemon --server ws://${net.lanIp}:${net.port} --room "${state.roomName}"`;
      }
    } else {
      lanInput.value = `http://localhost:${net.port}/?room=${currentRoom}`;
    }
  } catch {
    // Keep defaults
  }
});

btnCloseModal.addEventListener('click', () => shareModal.classList.add('hidden'));
shareModal.addEventListener('click', (e) => {
  if (e.target === shareModal) shareModal.classList.add('hidden');
});

document.getElementById('btn-copy-tailscale').addEventListener('click', () => {
  const input = document.getElementById('share-tailscale-link');
  input.select();
  navigator.clipboard.writeText(input.value);
  const btn = document.getElementById('btn-copy-tailscale');
  btn.textContent = 'Copiato!';
  setTimeout(() => (btn.textContent = 'Copia'), 1500);
});

const btnCopyLan = document.getElementById('btn-copy-lan');
if (btnCopyLan) {
  btnCopyLan.addEventListener('click', () => {
    const input = document.getElementById('share-lan-link');
    if (input) {
      input.select();
      navigator.clipboard.writeText(input.value);
    }
    btnCopyLan.textContent = 'Copiato!';
    setTimeout(() => (btnCopyLan.textContent = 'Copia'), 1500);
  });
}

// ================= Git & GitHub Modal Management =================
const btnGit = document.getElementById('btn-git');
const gitModal = document.getElementById('git-modal');
const btnCloseGit = document.getElementById('btn-close-git');
const btnGitPull = document.getElementById('btn-git-pull');
const btnGitPush = document.getElementById('btn-git-push');
const btnGitCommitPush = document.getElementById('btn-git-commit-push');
const gitCommitMsg = document.getElementById('git-commit-msg');
const gitBranchLabel = document.getElementById('git-branch-label');
const gitRemoteLabel = document.getElementById('git-remote-label');
const gitRemoteInput = document.getElementById('git-remote-input');
const btnGitSaveRemote = document.getElementById('btn-git-save-remote');
const gitFilesCount = document.getElementById('git-files-count');
const gitFilesList = document.getElementById('git-files-list');
const gitConsoleOutput = document.getElementById('git-console-output');

async function refreshGitStatus() {
  if (!gitModal) return;
  gitConsoleOutput.textContent = 'Caricamento stato Git in corso...';
  try {
    const res = await fetch(`/api/git/status/${encodeURIComponent(state.roomName)}`);
    const data = await res.json();
    if (!data.isRepo) {
      gitBranchLabel.textContent = 'Non inizializzato';
      gitRemoteLabel.textContent = 'Nessun repository Git rilevato';
      gitFilesList.innerHTML = '<div class="git-clean-msg">Cartella non ancora tracciata con Git. Clicca Commit & Push per inizializzare.</div>';
      gitConsoleOutput.textContent = 'Repository Git non ancora inizializzato.';
      return;
    }

    gitBranchLabel.textContent = data.branch || 'main';
    gitRemoteLabel.textContent = data.remoteUrl || 'Nessun remote GitHub configurato';
    if (gitRemoteInput && data.remoteUrl) {
      gitRemoteInput.value = data.remoteUrl;
    }

    const files = data.files || [];
    gitFilesCount.textContent = `${files.length} file`;

    if (files.length === 0) {
      gitFilesList.innerHTML = '<div class="git-clean-msg">Nessuna modifica non salvata. Repository pulito.</div>';
    } else {
      gitFilesList.innerHTML = files.map((f) => `
        <li class="git-file-item">
          <span class="git-file-status ${f.status}">${f.status || 'M'}</span>
          <span>${escapeHtml(f.file)}</span>
        </li>
      `).join('');
    }

    gitConsoleOutput.textContent = `Branch: ${data.branch} | File modificati: ${files.length}\n${data.remoteUrl ? `Remote: ${data.remoteUrl}` : 'Nessun remote GitHub associato. Inserisci l\'URL sopra per collegare la repo.'}`;
  } catch (err) {
    gitConsoleOutput.textContent = 'Errore nel recupero dello stato Git: ' + err.message;
  }
}

if (btnGit) {
  btnGit.addEventListener('click', () => {
    gitModal.classList.remove('hidden');
    refreshGitStatus();
  });
}

if (btnCloseGit) {
  btnCloseGit.addEventListener('click', () => {
    gitModal.classList.add('hidden');
  });
}

if (gitModal) {
  gitModal.addEventListener('click', (e) => {
    if (e.target === gitModal) gitModal.classList.add('hidden');
  });
}

if (btnGitSaveRemote) {
  btnGitSaveRemote.addEventListener('click', async () => {
    const url = gitRemoteInput ? gitRemoteInput.value.trim() : '';
    if (!url) {
      showToast('Inserisci un URL GitHub valido.', true);
      return;
    }
    gitConsoleOutput.textContent = `Configurazione remote in corso (${url})...`;
    try {
      const res = await fetch(`/api/git/set-remote/${encodeURIComponent(state.roomName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ remoteUrl: url })
      });
      const data = await res.json();
      gitConsoleOutput.textContent = data.message || 'Remote salvato.';
      showToast(data.success ? 'Remote GitHub collegato!' : data.message, !data.success);
      refreshGitStatus();
    } catch (err) {
      gitConsoleOutput.textContent = 'Errore: ' + err.message;
      showToast('Errore configurazione remote: ' + err.message, true);
    }
  });
}

if (btnGitPull) {
  btnGitPull.addEventListener('click', async () => {
    gitConsoleOutput.textContent = 'Esecuzione git pull in corso...';
    try {
      const res = await fetch(`/api/git/pull/${encodeURIComponent(state.roomName)}`, { method: 'POST' });
      const data = await res.json();
      gitConsoleOutput.textContent = data.message || 'Operazione completata.';
      showToast(data.success ? 'Git Pull completato con successo!' : 'Git Pull: ' + data.message, !data.success);
      refreshGitStatus();
    } catch (err) {
      gitConsoleOutput.textContent = 'Errore: ' + err.message;
      showToast('Errore durante git pull: ' + err.message, true);
    }
  });
}

if (btnGitPush) {
  btnGitPush.addEventListener('click', async () => {
    gitConsoleOutput.textContent = 'Esecuzione git push in corso...';
    try {
      const res = await fetch(`/api/git/push/${encodeURIComponent(state.roomName)}`, { method: 'POST' });
      const data = await res.json();
      gitConsoleOutput.textContent = data.message || 'Operazione completata.';
      showToast(data.success ? 'Git Push completato con successo!' : 'Git Push: ' + data.message, !data.success);
      refreshGitStatus();
    } catch (err) {
      gitConsoleOutput.textContent = 'Errore: ' + err.message;
      showToast('Errore durante git push: ' + err.message, true);
    }
  });
}

if (btnGitCommitPush) {
  btnGitCommitPush.addEventListener('click', async () => {
    const msg = gitCommitMsg ? gitCommitMsg.value.trim() : '';
    gitConsoleOutput.textContent = 'Esecuzione git commit & push in corso...';
    try {
      const res = await fetch(`/api/git/commit-push/${encodeURIComponent(state.roomName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg })
      });
      const data = await res.json();
      gitConsoleOutput.textContent = data.message || 'Operazione completata.';
      if (gitCommitMsg) gitCommitMsg.value = '';
      showToast(data.success ? 'Commit e Push completati con successo!' : 'Git: ' + data.message, !data.success);
      refreshGitStatus();
    } catch (err) {
      gitConsoleOutput.textContent = 'Errore: ' + err.message;
      showToast('Errore durante commit & push: ' + err.message, true);
    }
  });
}

// Global modal ESC key handler
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (gitModal) gitModal.classList.add('hidden');
    const shareModal = document.getElementById('share-modal');
    if (shareModal) shareModal.classList.add('hidden');
    const shortcutsModal = document.getElementById('shortcuts-modal');
    if (shortcutsModal) shortcutsModal.classList.add('hidden');
  }
});

// ================= Host-Only Server Shutdown =================
const btnShutdown = document.getElementById('btn-shutdown');
const isHost =
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname === '::1';

const handleShutdown = async () => {
  if (!confirm('Vuoi davvero spegnere il server TeXSync e chiudere tutti i processi attivi?')) return;
  try {
    const res = await fetch('/api/shutdown', { method: 'POST' });
    const data = await res.json();
    document.body.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;background:#0d0e12;color:#e2e8f0;font-family:'Plus Jakarta Sans',sans-serif;text-align:center;padding:24px;">
        <div style="font-size:54px;margin-bottom:18px;">🛑</div>
        <h2 style="font-size:24px;font-weight:700;margin-bottom:8px;color:#10b981;">Server TeXSync arrestato con successo</h2>
        <p style="color:#94a3b8;font-size:14px;max-width:440px;line-height:1.6;">${data.message || 'Tutti i processi e le sincronizzazioni sono stati terminati.'}<br><br>Puoi chiudere questa scheda del browser.</p>
      </div>
    `;
  } catch (err) {
    showToast('Server arrestato.');
  }
};

if (btnShutdown) {
  if (!isHost) {
    btnShutdown.style.display = 'none';
  } else {
    btnShutdown.addEventListener('click', handleShutdown);
  }
}

if (drawerBtnShutdown) {
  if (!isHost) {
    drawerBtnShutdown.style.display = 'none';
  } else {
    drawerBtnShutdown.addEventListener('click', handleShutdown);
  }
}

// Main Document & Compiler Settings Listeners
if (selectMainDoc) {
  selectMainDoc.addEventListener('change', (e) => {
    setMainDocument(e.target.value);
  });
}

if (drawerMainFile) {
  drawerMainFile.addEventListener('change', (e) => {
    setMainDocument(e.target.value);
  });
}

if (drawerCompilerEngine) {
  drawerCompilerEngine.addEventListener('change', (e) => {
    state.compilerEngine = e.target.value;
    state.settingsMap.set('compilerEngine', state.compilerEngine);
    if (selectTopbarCompiler) selectTopbarCompiler.value = state.compilerEngine;
    showToast(`Compilatore impostato su: ${state.compilerEngine}`);
  });
}

if (selectTopbarCompiler) {
  selectTopbarCompiler.value = state.compilerEngine;
  selectTopbarCompiler.addEventListener('change', (e) => {
    state.compilerEngine = e.target.value;
    state.settingsMap.set('compilerEngine', state.compilerEngine);
    if (drawerCompilerEngine) drawerCompilerEngine.value = state.compilerEngine;
    showToast(`Compilatore impostato su: ${state.compilerEngine}`);
  });
}

// Menu Drawer & Quick Settings Gear Toggle
const openDrawer = () => {
  populateMainDocSelects();
  if (menuDrawer) menuDrawer.classList.remove('hidden');
  if (drawerOverlay) drawerOverlay.classList.remove('hidden');
};

const closeDrawer = () => {
  if (menuDrawer) menuDrawer.classList.add('hidden');
  if (drawerOverlay) drawerOverlay.classList.add('hidden');
};

if (menuBtn) menuBtn.addEventListener('click', openDrawer);
if (btnSettingsGear) btnSettingsGear.addEventListener('click', openDrawer);
if (btnCloseDrawer) btnCloseDrawer.addEventListener('click', closeDrawer);
if (drawerOverlay) drawerOverlay.addEventListener('click', closeDrawer);

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menuDrawer && !menuDrawer.classList.contains('hidden')) {
    closeDrawer();
  }
});

if (drawerChkAutocompile) {
  drawerChkAutocompile.addEventListener('change', () => {
    state.autoCompile = drawerChkAutocompile.checked;
    if (chkAutocompile) chkAutocompile.checked = drawerChkAutocompile.checked;
  });
}

if (drawerBtnShortcuts) {
  drawerBtnShortcuts.addEventListener('click', () => {
    closeDrawer();
    if (shortcutsModal) shortcutsModal.classList.remove('hidden');
  });
}

if (drawerBtnGit) {
  drawerBtnGit.addEventListener('click', () => {
    closeDrawer();
    if (gitModal) {
      gitModal.classList.remove('hidden');
      refreshGitStatus();
    }
  });
}

if (drawerBtnPdf) {
  drawerBtnPdf.addEventListener('click', () => {
    if (btnDownloadPdf) btnDownloadPdf.click();
  });
}

if (drawerBtnZip) {
  drawerBtnZip.addEventListener('click', () => {
    if (btnDownloadZip) btnDownloadZip.click();
  });
}

if (drawerBtnClean) {
  drawerBtnClean.addEventListener('click', async () => {
    if (!confirm('Eliminare la cartella build e tutti i file ausiliari (.aux, .log, .synctex, ecc.)?')) return;
    try {
      const res = await fetch(`/api/clean-cache/${encodeURIComponent(state.roomName)}`, { method: 'POST' });
      const data = await res.json();
      showToast(data.message || 'Cache e file ausiliari puliti con successo.');
    } catch (err) {
      showToast('Errore durante la pulizia: ' + err.message, true);
    }
  });
}


// Watch filesMap changes
state.filesMap.observe(() => {
  populateMainDocSelects();
  renderFileTree();
});

// ================= LaTeX Math Parsing & KaTeX Live Preview =================
function detectMathAtOffset(text, offset) {
  if (!text || offset < 0 || offset > text.length) return null;

  // 1. Math environments: \begin{equation}...\end{equation}, \begin{align}...\end{align}, etc.
  const envRegex = /\\begin\{(equation\*?|align\*?|gather\*?|multline\*?|flalign\*?|displaymath|math|split|aligned|gathered|matrix|pmatrix|bmatrix|vmatrix|cases)\}([\s\S]*?)\\end\{\1\}/g;
  let match;
  while ((match = envRegex.exec(text)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (offset >= start && offset <= end) {
      return {
        code: match[0],
        inner: match[2].trim(),
        type: `\\begin{${match[1]}}`,
        displayMode: true
      };
    }
  }

  // 2. Double dollar: $$ ... $$
  const doubleDollarRegex = /\$\$([\s\S]*?)\$\$/g;
  while ((match = doubleDollarRegex.exec(text)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (offset >= start && offset <= end) {
      return {
        code: match[1].trim(),
        inner: match[1].trim(),
        type: 'display $$',
        displayMode: true
      };
    }
  }

  // 3. Bracket math: \[ ... \] (ensure \[ is not preceded by another backslash, e.g. \\[1.5ex])
  const bracketRegex = /(?<!\\)\\\[([\s\S]*?)(?<!\\)\\\]/g;
  while ((match = bracketRegex.exec(text)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (offset >= start && offset <= end) {
      return {
        code: match[1].trim(),
        inner: match[1].trim(),
        type: 'display \\[\\]',
        displayMode: true
      };
    }
  }

  // 4. Inline dollar: $ ... $
  const inlineRegex = /(?<!\\)\$([^\$\n\r]+?)(?<!\\)\$/g;
  while ((match = inlineRegex.exec(text)) !== null) {
    const start = match.index;
    const end = match.index + match[0].length;
    if (offset >= start && offset <= end) {
      return {
        code: match[1].trim(),
        inner: match[1].trim(),
        type: 'inline $',
        displayMode: false
      };
    }
  }

  return null;
}

function updateMathPreview() {
  if (!state.mathPreviewEnabled || !state.editor || !mathPreviewPopup || !window.katex) {
    if (mathPreviewPopup) mathPreviewPopup.classList.add('hidden');
    return;
  }

  const model = state.editor.getModel();
  const position = state.editor.getPosition();
  if (!model || !position) {
    mathPreviewPopup.classList.add('hidden');
    return;
  }

  const offset = model.getOffsetAt(position);
  const text = model.getValue();
  const math = detectMathAtOffset(text, offset);

  if (math && math.code) {
    if (mathTypeLabel) mathTypeLabel.textContent = math.type;
    if (mathPopupSource) mathPopupSource.textContent = math.code;
    if (mathPopupBody) {
      mathPopupBody.innerHTML = '';
      try {
        window.katex.render(math.code, mathPopupBody, {
          displayMode: math.displayMode,
          throwOnError: false,
          errorColor: '#f87171'
        });
      } catch (err) {
        mathPopupBody.textContent = math.code;
      }
    }
    mathPreviewPopup.classList.remove('hidden');
  } else {
    mathPreviewPopup.classList.add('hidden');
  }
}

// ================= Image Copy-Paste & Drag-and-Drop =================
function extractImageFromClipboard(e) {
  const dt = e.clipboardData;
  if (!dt) return null;

  // 1. Check dt.files (e.g. copied file from Explorer or desktop)
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      const file = dt.files[i];
      if ((file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(file.name || '')) {
        return file;
      }
    }
  }

  // 2. Check dt.items (e.g. screenshot from Win+Shift+S, Snipping Tool, or browser copy image)
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.type && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) return file;
      }
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file && ((file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(file.name || ''))) {
          return file;
        }
      }
    }
  }

  return null;
}

async function handlePastedImage(file) {
  showToast('Caricamento e salvataggio immagine dagli appunti...');
  const date = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;

  let ext = 'png';
  if (file.type === 'image/jpeg') ext = 'jpg';
  else if (file.type === 'image/webp') ext = 'webp';
  else if (file.type === 'image/gif') ext = 'gif';
  else if (file.type === 'image/svg+xml') ext = 'svg';
  else if (file.name && file.name.includes('.')) {
    const matchedExt = file.name.split('.').pop().toLowerCase();
    if (['png', 'jpg', 'jpeg', 'svg', 'webp', 'gif', 'bmp'].includes(matchedExt)) {
      ext = matchedExt;
    }
  }

  let baseName = 'fig';
  if (file.name && !file.name.startsWith('image.') && !file.name.startsWith('blob.')) {
    const rawBase = file.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
    if (rawBase && rawBase.length > 1) {
      baseName = rawBase;
    }
  }

  // Determine compiling main document directory
  const activeMain = state.mainFile || (state.settingsMap && state.settingsMap.get('mainFile')) || state.currentFile || 'main.tex';
  const normMain = activeMain.replace(/\\/g, '/');
  const lastSlash = normMain.lastIndexOf('/');
  const mainDir = lastSlash !== -1 ? normMain.substring(0, lastSlash) : '';

  // Determine subfolder inside mainDir (figures, images, or img)
  let subFolder = 'figures';
  if (state.filesMap) {
    const prefix = mainDir ? `${mainDir}/` : '';
    const keys = Array.from(state.filesMap.keys());
    if (keys.some(k => k.startsWith(`${prefix}images/`))) {
      subFolder = 'images';
    } else if (keys.some(k => k.startsWith(`${prefix}img/`))) {
      subFolder = 'img';
    }
  }

  const projectTargetFolder = mainDir ? `${mainDir}/${subFolder}` : subFolder;
  const fileName = `${projectTargetFolder}/${baseName}_${timestamp}.${ext}`;
  const latexRelativePath = `${subFolder}/${baseName}_${timestamp}.${ext}`;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    let base64 = ev.target.result;
    if (base64 && base64.includes(',')) {
      base64 = base64.split(',')[1];
    }

    try {
      const res = await fetch(`/api/upload/${encodeURIComponent(state.roomName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: fileName, isText: false, base64 })
      });
      const data = await res.json();
      if (data.success) {
        if (mainDir) state.expandedFolders.add(mainDir);
        state.expandedFolders.add(projectTargetFolder);

        // Immediately update state.filesMap locally for instantaneous file tree update
        if (state.filesMap) {
          state.filesMap.set(fileName, {
            path: fileName,
            type: 'binary',
            size: file.size || Math.round((base64 || '').length * 0.75),
            updated: Date.now(),
            data: base64
          });
        }
        renderFileTree();

        // If in a LaTeX document, insert figure environment and ensure graphicx is in preamble
        if (state.editor && (!state.currentFile || state.currentFile.endsWith('.tex'))) {
          const model = state.editor.getModel();
          if (model) {
            const docContent = model.getValue();
            if (!docContent.includes('{graphicx}')) {
              const docMatch = docContent.match(/\\begin\{document\}/);
              if (docMatch) {
                const pos = model.getPositionAt(docMatch.index);
                model.pushEditOperations([], [{
                  range: new state.monaco.Range(pos.lineNumber, 1, pos.lineNumber, 1),
                  text: '\\usepackage{graphicx}\n'
                }], () => null);
              }
            }

            const selection = state.editor.getSelection();
            const pos = state.editor.getPosition() || { lineNumber: model.getLineCount(), column: 1 };
            const insertRange = (selection && !selection.isEmpty())
              ? selection
              : new state.monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column);

            const snippet = `\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${latexRelativePath}}\n  \\caption{Didascalia}\n  \\label{fig:${baseName}_${timestamp}}\n\\end{figure}\n`;

            state.editor.executeEdits('paste-image', [{
              range: insertRange,
              text: snippet,
              forceMoveMarkers: true
            }]);
            state.editor.focus();
          }
        }

        showToast(`📸 Immagine salvata in "${fileName}" e inserita nel documento!`);
        if (state.autoCompile) {
          triggerCompile(false);
        }
      } else {
        showToast('Errore durante il salvataggio dell\'immagine: ' + (data.error || 'Errore'), true);
      }
    } catch (err) {
      showToast('Errore di comunicazione: ' + err.message, true);
    }
  };
  reader.readAsDataURL(file);
}

// Global Paste Listener (Capture phase ensures it catches Ctrl+V before Monaco or any child stops it)
function handleGlobalPaste(e) {
  const imageFile = extractImageFromClipboard(e);
  if (imageFile) {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    handlePastedImage(imageFile);
    return false;
  }
}

window.addEventListener('paste', handleGlobalPaste, true);
document.addEventListener('paste', handleGlobalPaste, true);

// Drag and drop images onto Editor and Sidebar
function setupImageDrop(element) {
  if (!element) return;
  element.addEventListener('dragover', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) return;
    e.preventDefault();
    e.stopPropagation();
    element.style.outline = '2px dashed #10b981';
  });
  element.addEventListener('dragleave', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) return;
    e.preventDefault();
    e.stopPropagation();
    element.style.outline = 'none';
  });
  element.addEventListener('drop', (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) return;
    e.preventDefault();
    e.stopPropagation();
    element.style.outline = 'none';
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      for (const file of files) {
        if ((file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(file.name || '')) {
          handlePastedImage(file);
          break;
        }
      }
    }
  });
}

setupImageDrop(document.getElementById('monaco-container'));
setupImageDrop(document.getElementById('sidebar'));
setupImageDrop(document.getElementById('file-tree'));

// ================= Shortcuts Modal Dialog =================
function openShortcutsModal() {
  if (shortcutsModal) shortcutsModal.classList.remove('hidden');
}

function closeShortcutsModal() {
  if (shortcutsModal) shortcutsModal.classList.add('hidden');
}

if (btnShortcuts) btnShortcuts.addEventListener('click', openShortcutsModal);
if (btnCloseShortcuts) btnCloseShortcuts.addEventListener('click', closeShortcutsModal);
if (shortcutsModal) {
  shortcutsModal.addEventListener('click', (e) => {
    if (e.target === shortcutsModal) closeShortcutsModal();
  });
}

// Global Keydown Shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    closeShortcutsModal();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    showToast('Salvataggio & Compilazione avviata...');
    triggerCompile(false);
  } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    triggerCompile(true);
  } else if (e.key === 'F1' || ((e.ctrlKey || e.metaKey) && (e.key === '?' || e.key === '/'))) {
    if (e.key === 'F1' || (e.ctrlKey && e.shiftKey)) {
      e.preventDefault();
      openShortcutsModal();
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
    e.preventDefault();
    toggleSidebar();
  }
});

// Sidebar & Preview Panel Collapsing
function toggleSidebar(forceState) {
  const sb = document.getElementById('sidebar');
  if (!sb) return;
  const isMobile = window.innerWidth <= 768;

  if (isMobile) {
    const isCurrentlyOpen = sb.classList.contains('mobile-open');
    const shouldOpen = forceState !== undefined ? forceState : !isCurrentlyOpen;
    if (shouldOpen) {
      sb.classList.add('mobile-open');
      sb.classList.remove('collapsed');
      if (sidebarBackdrop) sidebarBackdrop.classList.remove('hidden');
    } else {
      sb.classList.remove('mobile-open');
      if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
    }
  } else {
    const isCurrentlyCollapsed = sb.classList.contains('collapsed');
    const shouldCollapse = forceState !== undefined ? !forceState : !isCurrentlyCollapsed;

    if (shouldCollapse) {
      sb.classList.add('collapsed');
      if (btnExpandSidebar) btnExpandSidebar.classList.remove('hidden');
      if (btnSidebarToggleTool) btnSidebarToggleTool.classList.remove('active-toggle');
    } else {
      sb.classList.remove('collapsed');
      if (btnExpandSidebar) btnExpandSidebar.classList.add('hidden');
      if (btnSidebarToggleTool) btnSidebarToggleTool.classList.add('active-toggle');
    }
  }

  setTimeout(() => {
    state.editor?.layout();
  }, 240);
}

function togglePreviewPanel(forceState) {
  const pPanel = document.getElementById('preview-panel');
  const res = document.getElementById('resizer');
  if (!pPanel) return;
  const isCurrentlyCollapsed = pPanel.classList.contains('collapsed');
  const shouldCollapse = forceState !== undefined ? !forceState : !isCurrentlyCollapsed;

  if (shouldCollapse) {
    pPanel.classList.add('collapsed');
    if (res) res.style.display = 'none';
    if (btnExpandPreview) btnExpandPreview.classList.remove('hidden');
    if (btnPreviewToggleTool) btnPreviewToggleTool.classList.remove('active-toggle');
  } else {
    pPanel.classList.remove('collapsed');
    if (res) res.style.display = 'block';
    if (btnExpandPreview) btnExpandPreview.classList.add('hidden');
    if (btnPreviewToggleTool) btnPreviewToggleTool.classList.add('active-toggle');
  }

  setTimeout(() => {
    state.editor?.layout();
  }, 240);
}

if (btnCollapseSidebar) {
  btnCollapseSidebar.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSidebar(false);
    showToast('Albero file compresso');
  });
}

if (btnExpandSidebar) {
  btnExpandSidebar.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleSidebar(true);
  });
}

if (btnSidebarToggleTool) {
  btnSidebarToggleTool.addEventListener('click', () => {
    toggleSidebar();
  });
}

if (btnCollapseAllFolders) {
  btnCollapseAllFolders.addEventListener('click', (e) => {
    e.stopPropagation();
    state.expandedFolders.clear();
    renderFileTree();
    showToast('Tutte le cartelle chiuse');
  });
}

if (btnCollapsePreview) {
  btnCollapsePreview.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePreviewPanel(false);
    showToast('Anteprima PDF compressa');
  });
}

if (btnExpandPreview) {
  btnExpandPreview.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePreviewPanel(true);
  });
}

if (btnPreviewToggleTool) {
  btnPreviewToggleTool.addEventListener('click', () => {
    togglePreviewPanel();
  });
}

// ================= Mobile View Switching (Codice vs PDF) =================
function switchMobileView(view) {
  state.mobileView = view;
  const workspace = document.querySelector('.workspace');
  if (!workspace) return;

  if (view === 'preview') {
    workspace.classList.add('mobile-view-preview');
    if (mobileTabPreview) mobileTabPreview.classList.add('active');
    if (mobileTabEditor) mobileTabEditor.classList.remove('active');
    if (mobilePdfDot) mobilePdfDot.classList.add('hidden');
  } else {
    workspace.classList.remove('mobile-view-preview');
    if (mobileTabEditor) mobileTabEditor.classList.add('active');
    if (mobileTabPreview) mobileTabPreview.classList.remove('active');
    setTimeout(() => {
      state.editor?.layout();
    }, 60);
  }
}

if (mobileTabEditor) {
  mobileTabEditor.addEventListener('click', () => switchMobileView('editor'));
}

if (mobileTabPreview) {
  mobileTabPreview.addEventListener('click', () => switchMobileView('preview'));
}

if (mobileBtnFiles) {
  mobileBtnFiles.addEventListener('click', () => toggleSidebar(true));
}

if (mobileBtnMenu) {
  mobileBtnMenu.addEventListener('click', () => openDrawer());
}

if (sidebarBackdrop) {
  sidebarBackdrop.addEventListener('click', () => toggleSidebar(false));
}

// Window Resize Coordination
window.addEventListener('resize', () => {
  if (window.innerWidth > 768) {
    const sb = document.getElementById('sidebar');
    if (sb) sb.classList.remove('mobile-open');
    if (sidebarBackdrop) sidebarBackdrop.classList.add('hidden');
  }
  if (state.editor) state.editor.layout();
});

// Vim Mode Support Implementation
function updateVimUI(enabled) {
  if (drawerChkVim) drawerChkVim.checked = enabled;
  if (btnToggleVim) {
    btnToggleVim.textContent = enabled ? '⌨ Vim: ON' : '⌨ Vim: OFF';
    btnToggleVim.classList.toggle('vim-active', enabled);
    btnToggleVim.classList.toggle('active-toggle', enabled);
  }
  if (sbVimIndicator) {
    sbVimIndicator.textContent = enabled ? 'VIM: ON' : 'VIM: OFF';
    sbVimIndicator.classList.toggle('active', enabled);
  }
  if (sbVimStatus) {
    sbVimStatus.style.display = enabled ? 'inline-flex' : 'none';
    if (!enabled) {
      sbVimStatus.innerHTML = '';
      sbVimStatus.className = 'sb-item sb-vim-box';
    }
  }
}

function enableVimMode() {
  if (!state.editor) return;
  if (state.vimMode) return;

  if (!window.MonacoVim) {
    console.warn('MonacoVim non ancora caricato');
    return;
  }

  if (sbVimStatus) {
    sbVimStatus.style.display = 'inline-flex';
    sbVimStatus.className = 'sb-item sb-vim-box mode-normal';
  }

  try {
    state.vimMode = window.MonacoVim.initVimMode(state.editor, sbVimStatus);

    // Support standard :w ex command to save and compile!
    if (window.MonacoVim.VimMode && window.MonacoVim.VimMode.Vim) {
      window.MonacoVim.VimMode.Vim.defineEx('write', 'w', () => {
        triggerCompile(false);
        showToast('Documento salvato e compilato (:w)');
      });
    }

    state.vimMode.on('vim-mode-change', (e) => {
      if (!sbVimStatus) return;
      sbVimStatus.className = 'sb-item sb-vim-box';
      const m = e.mode ? e.mode.toLowerCase() : 'normal';
      if (m === 'insert') {
        sbVimStatus.classList.add('mode-insert');
      } else if (m === 'visual') {
        sbVimStatus.classList.add('mode-visual');
      } else {
        sbVimStatus.classList.add('mode-normal');
      }
    });
  } catch (err) {
    console.error('Errore durante l\'attivazione di Vim mode:', err);
  }

  state.vimEnabled = true;
  localStorage.setItem('texsync_vim_mode', 'true');
  updateVimUI(true);
}

function disableVimMode() {
  if (state.vimMode) {
    try {
      state.vimMode.dispose();
    } catch (e) {
      console.warn('Errore durante la disattivazione di Vim mode:', e);
    }
    state.vimMode = null;
  }

  state.vimEnabled = false;
  localStorage.setItem('texsync_vim_mode', 'false');
  updateVimUI(false);
}

function toggleVimMode() {
  if (state.vimEnabled) {
    disableVimMode();
    showToast('Modalità Vim Disattivata');
  } else {
    enableVimMode();
    showToast('Modalità Vim Attivata (h, j, k, l, i, Esc, :w)');
  }
}

if (btnToggleVim) {
  btnToggleVim.addEventListener('click', () => {
    toggleVimMode();
  });
}

if (sbVimIndicator) {
  sbVimIndicator.addEventListener('click', () => {
    toggleVimMode();
  });
}

if (drawerChkVim) {
  drawerChkVim.checked = state.vimEnabled;
  drawerChkVim.addEventListener('change', (e) => {
    if (e.target.checked) {
      enableVimMode();
      showToast('Modalità Vim Attivata');
    } else {
      disableVimMode();
      showToast('Modalità Vim Disattivata');
    }
  });
}

// Initial sync of Vim UI
updateVimUI(state.vimEnabled);

// Toolbar buttons
if (btnPasteImage) {
  btnPasteImage.addEventListener('click', () => {
    hiddenFileInput.click();
  });
}

if (btnToggleMath) {
  btnToggleMath.addEventListener('click', () => {
    state.mathPreviewEnabled = !state.mathPreviewEnabled;
    btnToggleMath.classList.toggle('active-toggle', state.mathPreviewEnabled);
    btnToggleMath.textContent = state.mathPreviewEnabled ? '⚡ Preview Formula: ON' : '⚡ Preview Formula: OFF';
    showToast(`Anteprima Formula KaTeX: ${state.mathPreviewEnabled ? 'ATTIVA' : 'DISATTIVATA'}`);
    updateMathPreview();
  });
}

if (btnCloseMath) {
  btnCloseMath.addEventListener('click', () => {
    if (mathPreviewPopup) mathPreviewPopup.classList.add('hidden');
  });
}

const btnFormatCode = document.getElementById('btn-format-code');
if (btnFormatCode) {
  btnFormatCode.addEventListener('click', () => {
    executeFormatDocument();
  });
}


// ================= Smart Autocomplete for \ref{...} and \cite{...} =================
function collectAllLabelsInProject() {
  const labels = [];
  if (!state.filesMap) return labels;

  for (const [filePath, metadata] of state.filesMap.entries()) {
    if (metadata.type !== 'text') continue;
    let content = '';
    if (state.editor && state.currentFile === filePath) {
      content = state.editor.getValue();
    } else if (state.doc) {
      content = state.doc.getText(`file:${filePath}`).toString();
    }
    if (!content) continue;

    const lines = content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const matches = [...line.matchAll(/\\label\{([^}]+)\}/g)];
      for (const m of matches) {
        const key = m[1].trim();
        let badge = '🏷️ [Etichetta]';
        let typeDesc = 'Riferimento generico';

        if (key.startsWith('fig:')) {
          badge = '🖼️ [Figura]';
          typeDesc = 'Figura / Immagine';
        } else if (key.startsWith('tab:')) {
          badge = '📊 [Tabella]';
          typeDesc = 'Tabella';
        } else if (key.startsWith('eq:')) {
          badge = '📐 [Equazione]';
          typeDesc = 'Equazione Matematica';
        } else if (key.startsWith('sec:') || key.startsWith('subsec:')) {
          badge = '📑 [Sezione]';
          typeDesc = 'Sezione / Paragrafo';
        } else if (key.startsWith('ch:') || key.startsWith('chap:')) {
          badge = '📖 [Capitolo]';
          typeDesc = 'Capitolo';
        } else if (key.startsWith('lst:')) {
          badge = '💻 [Codice]';
          typeDesc = 'Listato di Codice';
        } else if (key.startsWith('def:') || key.startsWith('thm:') || key.startsWith('lem:')) {
          badge = '💡 [Teorema/Def]';
          typeDesc = 'Teorema o Definizione';
        }

        const contextLines = lines.slice(Math.max(0, i - 1), Math.min(lines.length, i + 2)).join('\n');

        labels.push({
          label: key,
          file: filePath,
          line: i + 1,
          badge,
          typeDesc,
          context: contextLines.trim() || line.trim()
        });
      }
    }
  }
  return labels;
}

function collectAllBibEntriesInProject() {
  const entries = [];
  if (!state.filesMap) return entries;

  for (const [filePath, metadata] of state.filesMap.entries()) {
    if (!filePath.endsWith('.bib')) continue;

    let content = '';
    if (state.editor && state.currentFile === filePath) {
      content = state.editor.getValue();
    } else if (state.doc) {
      content = state.doc.getText(`file:${filePath}`).toString();
    }
    if (!content) continue;

    const rawEntries = content.split(/(?=@\w+\s*\{)/);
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

      const title = getField('title') || 'Senza titolo';
      const author = getField('author') || 'Autore sconosciuto';
      const year = getField('year') || 'Anno non specificato';
      const journal = getField('journal') || getField('booktitle');
      const publisher = getField('publisher');

      entries.push({
        key,
        type,
        file: filePath,
        title,
        author,
        year,
        journal,
        publisher
      });
    }
  }
  return entries;
}

function registerDynamicRefCiteProvider() {
  const monaco = window.monaco;
  if (!monaco) return;

  monaco.languages.registerCompletionItemProvider('latex', {
    triggerCharacters: ['{', ':', ',', '/'],
    provideCompletionItems: (model, position) => {
      const lineContent = model.getLineContent(position.lineNumber);
      const textBefore = lineContent.substring(0, position.column - 1);

      const refMatch = textBefore.match(/\\(?:eq|page|auto|name|[cC]|labelc)?ref\{([^}]*)$/);
      const citeMatch = textBefore.match(/\\(?:cite[pt]?|autocite|textcite|parencite|nocite)\{([^}]*)$/);

      if (!refMatch && !citeMatch) {
        return { suggestions: [] };
      }

      const suggestions = [];

      if (refMatch) {
        const rawArg = refMatch[1];
        const currentToken = rawArg.split(',').pop().trim();
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: position.column - currentToken.length,
          endColumn: position.column
        };

        const allLabels = collectAllLabelsInProject();
        for (const item of allLabels) {
          suggestions.push({
            label: item.label,
            kind: monaco.languages.CompletionItemKind.Reference,
            detail: `${item.badge} [${item.file}]`,
            documentation: {
              value: `### 🏷️ Etichetta: \`${item.label}\`\n\n**Tipo**: ${item.typeDesc}\n**File sorgente**: \`${item.file}\` (riga ${item.line})\n\n**Contesto**:\n\`\`\`latex\n${item.context}\n\`\`\``
            },
            insertText: item.label,
            range
          });
        }
        return { suggestions };
      }

      if (citeMatch) {
        const rawArg = citeMatch[1];
        const currentToken = rawArg.split(',').pop().trim();
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: position.column - currentToken.length,
          endColumn: position.column
        };

        const allCitations = collectAllBibEntriesInProject();
        for (const item of allCitations) {
          suggestions.push({
            label: item.key,
            kind: monaco.languages.CompletionItemKind.Value,
            detail: `📚 ${item.author} (${item.year})`,
            documentation: {
              value: `### 📖 ${item.title}\n\n**Autore/i**: ${item.author}\n**Anno**: ${item.year}\n${item.journal ? `**Pubblicazione**: *${item.journal}*\n` : ''}${item.publisher ? `**Editore**: ${item.publisher}\n` : ''}\n*Tipo BibTeX*: \`@${item.type}\` in \`${item.file}\``
            },
            insertText: item.key,
            range
          });
        }
        return { suggestions };
      }

      return { suggestions: [] };
    }
  });
}

// ================= Global Search & Replace Implementation =================
const globalSearchState = {
  query: '',
  replace: '',
  matchCase: false,
  wholeWord: false,
  useRegex: false,
  results: []
};

function openGlobalSearchModal(initialQuery = '') {
  const modal = document.getElementById('global-search-modal');
  const input = document.getElementById('global-search-input');
  if (!modal || !input) return;

  if (state.editor) {
    const selection = state.editor.getSelection();
    if (selection && !selection.isEmpty()) {
      const selectedText = state.editor.getModel().getValueInRange(selection);
      if (selectedText && selectedText.length < 100) {
        initialQuery = selectedText;
      }
    }
  }

  if (initialQuery) {
    input.value = initialQuery;
  }

  modal.classList.remove('hidden');
  setTimeout(() => {
    input.focus();
    input.select();
    if (input.value.trim()) {
      executeGlobalSearch();
    }
  }, 50);
}

function closeGlobalSearchModal() {
  const modal = document.getElementById('global-search-modal');
  if (modal) modal.classList.add('hidden');
}

function executeGlobalSearch() {
  const input = document.getElementById('global-search-input');
  const replaceInput = document.getElementById('global-replace-input');
  const summaryElem = document.getElementById('search-results-summary');
  const resultsList = document.getElementById('search-results-list');
  if (!input || !resultsList) return;

  const query = input.value;
  globalSearchState.query = query;
  globalSearchState.replace = replaceInput ? replaceInput.value : '';
  globalSearchState.results = [];

  if (!query) {
    summaryElem.textContent = 'Digita una parola per avviare la ricerca.';
    resultsList.innerHTML = '';
    return;
  }

  let regex;
  try {
    let pattern = globalSearchState.query;
    if (!globalSearchState.useRegex) {
      pattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    if (globalSearchState.wholeWord) {
      pattern = `\\b${pattern}\\b`;
    }
    const flags = globalSearchState.matchCase ? 'g' : 'gi';
    regex = new RegExp(pattern, flags);
  } catch (err) {
    summaryElem.innerHTML = `<span style="color:#f87171;">Espressione regolare non valida: ${escapeHtml(err.message)}</span>`;
    resultsList.innerHTML = '';
    return;
  }

  const groupedByFile = new Map();

  for (const [filePath, metadata] of state.filesMap.entries()) {
    if (metadata.type !== 'text') continue;
    let content = '';
    if (state.editor && state.currentFile === filePath) {
      content = state.editor.getValue();
    } else if (state.doc) {
      content = state.doc.getText(`file:${filePath}`).toString();
    }
    if (!content) continue;

    const lines = content.split(/\r?\n/);
    for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
      const line = lines[lineIdx];
      regex.lastIndex = 0;
      let match;
      while ((match = regex.exec(line)) !== null) {
        const item = {
          file: filePath,
          line: lineIdx + 1,
          lineContent: line,
          startCol: match.index + 1,
          endCol: match.index + match[0].length + 1,
          matchText: match[0]
        };
        globalSearchState.results.push(item);

        if (!groupedByFile.has(filePath)) {
          groupedByFile.set(filePath, []);
        }
        groupedByFile.get(filePath).push(item);

        if (regex.lastIndex === match.index) {
          regex.lastIndex++;
        }
      }
    }
  }

  const totalMatches = globalSearchState.results.length;
  const totalFiles = groupedByFile.size;

  if (totalMatches === 0) {
    summaryElem.textContent = `Nessun risultato trovato per "${query}".`;
    resultsList.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:12px;text-align:center;">Nessuna corrispondenza trovata in nessun file del progetto.</div>';
    return;
  }

  summaryElem.innerHTML = `<span>Trovate <strong>${totalMatches}</strong> corrispondenze in <strong>${totalFiles}</strong> file</span>`;
  resultsList.innerHTML = '';

  for (const [filePath, matches] of groupedByFile.entries()) {
    const groupCard = document.createElement('div');
    groupCard.className = 'search-file-group';

    const header = document.createElement('div');
    header.className = 'search-file-header';
    header.innerHTML = `
      <span>📄 ${escapeHtml(filePath)}</span>
      <span class="search-file-badge">${matches.length} ${matches.length === 1 ? 'risultato' : 'risultati'}</span>
    `;

    const matchesContainer = document.createElement('div');
    matchesContainer.className = 'search-matches-container';

    matches.forEach((m) => {
      const row = document.createElement('div');
      row.className = 'search-match-item';

      const before = escapeHtml(m.lineContent.substring(0, m.startCol - 1));
      const matchHtml = `<mark>${escapeHtml(m.matchText)}</mark>`;
      const after = escapeHtml(m.lineContent.substring(m.endCol - 1));

      row.innerHTML = `
        <span class="search-match-line">L${m.line}</span>
        <span class="search-match-snippet">${before}${matchHtml}${after}</span>
        <button class="btn-replace-one" title="Sostituisci questa singola occorrenza">Sostituisci</button>
      `;

      row.addEventListener('click', (e) => {
        if (e.target.closest('.btn-replace-one')) return;
        closeGlobalSearchModal();
        selectFile(m.file);
        setTimeout(() => {
          if (state.editor) {
            state.editor.revealLineInCenter(m.line);
            state.editor.setPosition({ lineNumber: m.line, column: m.startCol });
            state.editor.setSelection(new state.monaco.Range(m.line, m.startCol, m.line, m.endCol));
            state.editor.focus();
          }
        }, 80);
      });

      const btnRepOne = row.querySelector('.btn-replace-one');
      btnRepOne.addEventListener('click', (e) => {
        e.stopPropagation();
        executeSingleReplace(m);
      });

      matchesContainer.appendChild(row);
    });

    groupCard.appendChild(header);
    groupCard.appendChild(matchesContainer);
    resultsList.appendChild(groupCard);
  }
}

function executeSingleReplace(matchItem) {
  const replaceInput = document.getElementById('global-replace-input');
  const replacement = replaceInput ? replaceInput.value : '';

  if (state.editor && state.currentFile === matchItem.file) {
    const range = new state.monaco.Range(matchItem.line, matchItem.startCol, matchItem.line, matchItem.endCol);
    state.editor.executeEdits('single-replace', [{
      range: range,
      text: replacement
    }]);
  } else if (state.doc) {
    const yText = state.doc.getText(`file:${matchItem.file}`);
    const content = yText.toString();
    const lines = content.split(/\r?\n/);
    if (matchItem.line <= lines.length) {
      const line = lines[matchItem.line - 1];
      const updatedLine = line.substring(0, matchItem.startCol - 1) + replacement + line.substring(matchItem.endCol - 1);
      lines[matchItem.line - 1] = updatedLine;
      const updatedContent = lines.join('\n');
      state.doc.transact(() => {
        yText.delete(0, yText.length);
        yText.insert(0, updatedContent);
      }, 'global-single-replace');
    }
  }

  showToast('Occorrenza sostituita!');
  executeGlobalSearch();
}

function executeGlobalReplaceAll() {
  const input = document.getElementById('global-search-input');
  const replaceInput = document.getElementById('global-replace-input');
  if (!input || !replaceInput) return;

  const query = input.value;
  const replacement = replaceInput.value;
  if (!query) {
    showToast('Inserisci un termine di ricerca prima di sostituire.');
    return;
  }

  if (globalSearchState.results.length === 0) {
    executeGlobalSearch();
  }

  const totalMatches = globalSearchState.results.length;
  if (totalMatches === 0) {
    showToast('Nessuna occorrenza da sostituire.');
    return;
  }

  let regex;
  try {
    let pattern = globalSearchState.query;
    if (!globalSearchState.useRegex) {
      pattern = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    if (globalSearchState.wholeWord) {
      pattern = `\\b${pattern}\\b`;
    }
    const flags = globalSearchState.matchCase ? 'g' : 'gi';
    regex = new RegExp(pattern, flags);
  } catch (err) {
    showToast(`Errore regex: ${err.message}`);
    return;
  }

  const filesToProcess = new Set(globalSearchState.results.map(r => r.file));
  let modifiedFilesCount = 0;

  state.doc.transact(() => {
    for (const filePath of filesToProcess) {
      const yText = state.doc.getText(`file:${filePath}`);
      const oldContent = (state.editor && state.currentFile === filePath) ? state.editor.getValue() : yText.toString();
      const newContent = oldContent.replace(regex, replacement);

      if (oldContent !== newContent) {
        modifiedFilesCount++;
        if (state.editor && state.currentFile === filePath) {
          const model = state.editor.getModel();
          state.editor.executeEdits('replace-all', [{
            range: model.getFullModelRange(),
            text: newContent
          }]);
        } else {
          yText.delete(0, yText.length);
          yText.insert(0, newContent);
        }
      }
    }
  }, 'global-replace-all');

  showToast(`✨ Sostituite ${totalMatches} occorrenze in ${modifiedFilesCount} file!`);
  executeGlobalSearch();
}

// ================= Version History & Snapshot Management =================
function openHistoryModal() {
  const modal = document.getElementById('history-modal');
  if (modal) {
    modal.classList.remove('hidden');
    loadSnapshotsList();
  }
}

function closeHistoryModal() {
  const modal = document.getElementById('history-modal');
  if (modal) modal.classList.add('hidden');
}

async function loadSnapshotsList() {
  const listContainer = document.getElementById('history-timeline-list');
  if (!listContainer) return;
  listContainer.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:12px 0;">Caricamento in corso...</div>';

  try {
    const res = await fetch(`/api/snapshots/${encodeURIComponent(state.roomName)}?t=${Date.now()}`);
    const data = await res.json();
    if (!data.success || !data.snapshots || data.snapshots.length === 0) {
      listContainer.innerHTML = '<div style="color:var(--text-muted);font-size:13px;padding:14px 0;text-align:center;">Nessun punto di ripristino salvato.<br>Crea il tuo primo snapshot per salvare lo stato attuale del progetto!</div>';
      return;
    }

    listContainer.innerHTML = '';
    data.snapshots.forEach((snap) => {
      const card = document.createElement('div');
      card.className = 'history-item-card';

      const dateStr = new Date(snap.timestamp).toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      card.innerHTML = `
        <div class="history-item-info">
          <div class="history-item-title-row">
            <span class="history-item-title">${escapeHtml(snap.name)}</span>
          </div>
          ${snap.description ? `<span class="history-item-desc">${escapeHtml(snap.description)}</span>` : ''}
          <div class="history-item-meta">
            <span>👤 ${escapeHtml(snap.author || 'Utente')}</span>
            <span>•</span>
            <span>🕒 ${dateStr}</span>
            <span>•</span>
            <span>📂 ${snap.filesCount} file</span>
          </div>
        </div>
        <div class="history-item-actions">
          <button class="btn-restore-snap" title="Ripristina il progetto a questo stato">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>
            <span>Ripristina</span>
          </button>
          <button class="btn-delete-snap" title="Elimina questo snapshot">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      `;

      const btnRestore = card.querySelector('.btn-restore-snap');
      btnRestore.addEventListener('click', () => {
        if (confirm(`Sei sicuro di voler ripristinare il progetto allo snapshot "${snap.name}"?\nI file correnti verranno sovrascritti.`)) {
          restoreSnapshot(snap.id, snap.name);
        }
      });

      const btnDelete = card.querySelector('.btn-delete-snap');
      btnDelete.addEventListener('click', () => {
        if (confirm(`Eliminare definitivamente lo snapshot "${snap.name}"?`)) {
          deleteSnapshot(snap.id);
        }
      });

      listContainer.appendChild(card);
    });
  } catch (err) {
    listContainer.innerHTML = `<div style="color:#f87171;font-size:13px;padding:12px 0;">Errore nel caricamento: ${escapeHtml(err.message)}</div>`;
  }
}

async function createManualSnapshot() {
  const nameInput = document.getElementById('history-snap-name');
  const descInput = document.getElementById('history-snap-desc');
  const name = nameInput ? nameInput.value.trim() : '';
  const desc = descInput ? descInput.value.trim() : '';

  try {
    const res = await fetch(`/api/snapshots/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name || `Snapshot ${new Date().toLocaleTimeString('it-IT')}`,
        author: state.userName || 'Utente',
        description: desc
      })
    });
    const data = await res.json();
    if (data.success) {
      if (nameInput) nameInput.value = '';
      if (descInput) descInput.value = '';
      showToast(`📸 Snapshot "${data.snapshot.name}" salvato!`);
      loadSnapshotsList();
    } else {
      alert('Errore salvataggio snapshot: ' + (data.error || 'sconosciuto'));
    }
  } catch (err) {
    alert('Errore di connessione: ' + err.message);
  }
}

async function restoreSnapshot(snapId, snapName) {
  try {
    showToast('Ripristino snapshot in corso...');
    const res = await fetch(`/api/snapshots/${encodeURIComponent(state.roomName)}/${snapId}/restore`, {
      method: 'POST'
    });
    const data = await res.json();
    if (data.success) {
      showToast(`✅ ${data.message || 'Snapshot ripristinato con successo!'}`);
      closeHistoryModal();
      if (state.currentFile) {
        loadFileIntoEditor(state.currentFile);
      }
      renderFileTree();
      triggerCompile(true);
    } else {
      alert('Errore ripristino: ' + (data.error || 'sconosciuto'));
    }
  } catch (err) {
    alert('Errore di connessione: ' + err.message);
  }
}

async function deleteSnapshot(snapId) {
  try {
    const res = await fetch(`/api/snapshots/${encodeURIComponent(state.roomName)}/${snapId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (data.success) {
      showToast('Snapshot eliminato.');
      loadSnapshotsList();
    }
  } catch (err) {
    alert('Errore eliminazione: ' + err.message);
  }
}

// Global Search Event Wiring
const btnOpenSearch = document.getElementById('btn-open-search');
const btnSidebarSearch = document.getElementById('btn-sidebar-search');
const drawerBtnSearch = document.getElementById('drawer-btn-search');
const btnCloseSearch = document.getElementById('btn-close-global-search');
const btnExecSearch = document.getElementById('btn-exec-search');
const btnExecReplaceAll = document.getElementById('btn-exec-replace-all');
const searchInput = document.getElementById('global-search-input');
const optCase = document.getElementById('search-opt-case');
const optWord = document.getElementById('search-opt-word');
const optRegex = document.getElementById('search-opt-regex');

if (btnOpenSearch) btnOpenSearch.addEventListener('click', () => openGlobalSearchModal());
if (btnSidebarSearch) btnSidebarSearch.addEventListener('click', () => openGlobalSearchModal());
if (drawerBtnSearch) drawerBtnSearch.addEventListener('click', () => {
  closeDrawer();
  openGlobalSearchModal();
});
if (btnCloseSearch) btnCloseSearch.addEventListener('click', () => closeGlobalSearchModal());
if (btnExecSearch) btnExecSearch.addEventListener('click', () => executeGlobalSearch());
if (btnExecReplaceAll) btnExecReplaceAll.addEventListener('click', () => executeGlobalReplaceAll());

if (searchInput) {
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      executeGlobalSearch();
    } else if (e.key === 'Escape') {
      closeGlobalSearchModal();
    }
  });
}

if (optCase) {
  optCase.addEventListener('click', () => {
    globalSearchState.matchCase = !globalSearchState.matchCase;
    optCase.classList.toggle('active', globalSearchState.matchCase);
    if (searchInput && searchInput.value) executeGlobalSearch();
  });
}

if (optWord) {
  optWord.addEventListener('click', () => {
    globalSearchState.wholeWord = !globalSearchState.wholeWord;
    optWord.classList.toggle('active', globalSearchState.wholeWord);
    if (searchInput && searchInput.value) executeGlobalSearch();
  });
}

if (optRegex) {
  optRegex.addEventListener('click', () => {
    globalSearchState.useRegex = !globalSearchState.useRegex;
    optRegex.classList.toggle('active', globalSearchState.useRegex);
    if (searchInput && searchInput.value) executeGlobalSearch();
  });
}

// Version History Event Wiring
const btnOpenHistory = document.getElementById('btn-open-history');
const drawerBtnHistory = document.getElementById('drawer-btn-history');
const btnCloseHistory = document.getElementById('btn-close-history');
const btnCreateSnap = document.getElementById('btn-create-snapshot');
const btnRefreshHistory = document.getElementById('btn-refresh-history');

if (btnOpenHistory) btnOpenHistory.addEventListener('click', () => openHistoryModal());
if (drawerBtnHistory) drawerBtnHistory.addEventListener('click', () => {
  closeDrawer();
  openHistoryModal();
});
if (btnCloseHistory) btnCloseHistory.addEventListener('click', () => closeHistoryModal());
if (btnCreateSnap) btnCreateSnap.addEventListener('click', () => createManualSnapshot());
if (btnRefreshHistory) btnRefreshHistory.addEventListener('click', () => loadSnapshotsList());

// Window Global Shortcut: Ctrl+Shift+F & Esc
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
    e.preventDefault();
    openGlobalSearchModal();
  } else if (e.key === 'Escape') {
    const searchModal = document.getElementById('global-search-modal');
    if (searchModal && !searchModal.classList.contains('hidden')) {
      closeGlobalSearchModal();
    }
    const histModal = document.getElementById('history-modal');
    if (histModal && !histModal.classList.contains('hidden')) {
      closeHistoryModal();
    }
  }
});

// Start Everything
initMonaco();
connectRelay();
populateMainDocSelects();
renderFileTree();



