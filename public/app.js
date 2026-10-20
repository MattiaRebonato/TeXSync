import * as Y from 'https://esm.sh/yjs@13.6.33';
import { Awareness } from 'https://esm.sh/y-protocols@1.0.5/awareness';
import * as syncProtocol from 'https://esm.sh/y-protocols@1.0.5/sync';
import * as awarenessProtocol from 'https://esm.sh/y-protocols@1.0.5/awareness';
import * as encoding from 'https://esm.sh/lib0@0.2.102/encoding';
import * as decoding from 'https://esm.sh/lib0@0.2.102/decoding';
import DiffMatchPatch from 'https://esm.sh/diff-match-patch@1.0.5';
import {
  LATEX_SNIPPETS_CATALOG,
  SNIPPET_CATEGORIES,
  cleanSnippetText,
  formatSnippetPreviewHtml,
  isSnippetFavorite,
  toggleFavoriteSnippetId,
  getFavoriteSnippetIds
} from './snippets.js';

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
  monacoBinding: null,
  isApplyingRemote: false,
  isCompiling: false,
  autoCompile: false,
  autoCompileTimer: null,
  zoomLevel: 100,
  lastPdfPosition: null,
  expandedFolders: new Set(['sections', 'figures', 'chapters']),
  peerDecorations: new Map(),
  peerWidgets: new Map(),
  errorDecorations: [],
  editorFontSize: (() => {
    try {
      const saved = localStorage.getItem('texsync_editor_font_size');
      const parsed = parseInt(saved, 10);
      return [12, 14, 16, 18, 20, 24].includes(parsed) ? parsed : 14;
    } catch {
      return 14;
    }
  })(),
  mathPreviewEnabled: true,
  vimEnabled: localStorage.getItem('texsync_vim_mode') === 'true',
  vimMode: null,
  mobileView: 'editor',
  lastErrors: [],
  lastWarnings: [],
  activeLogFilter: 'all',
  rawLogsCollapsed: false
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
const btnTabSoloPdf = document.getElementById('btn-tab-solo-pdf');
const btnCollapseAllFolders = document.getElementById('btn-collapse-all-folders');
const btnNewFile = document.getElementById('btn-new-file');
const btnNewFolder = document.getElementById('btn-new-folder');
const btnUploadFile = document.getElementById('btn-upload-file');
const btnUploadFolder = document.getElementById('btn-upload-folder');
const btnDownloadZip = document.getElementById('btn-download-zip');
const hiddenFileInput = document.getElementById('hidden-file-input');
const hiddenFolderInput = document.getElementById('hidden-folder-input');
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
const drawerEditorFontSize = document.getElementById('drawer-editor-font-size');
const drawerRoomName = document.getElementById('drawer-room-name');
const drawerFileCount = document.getElementById('drawer-file-count');
const drawerBtnPdf = document.getElementById('drawer-btn-pdf');
const drawerBtnZip = document.getElementById('drawer-btn-zip');
const drawerBtnClean = document.getElementById('drawer-btn-clean');
const drawerBtnShortcuts = document.getElementById('drawer-btn-shortcuts');
const drawerBtnGit = document.getElementById('drawer-btn-git');
const drawerBtnShare = document.getElementById('drawer-btn-share');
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
      wordPattern: /(-?\d*\.\d\w*)|(\\[a-zA-Z@]+)|([a-zA-Z@]+)/,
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

          // Bracket options
          [/[{}()\[\]]/, 'delimiter.bracket']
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
        { token: 'string.reference', foreground: '79a7d2' },
        { token: 'string.option', foreground: 'ce9178' },
        { token: 'string', foreground: 'ce9178' },
        { token: 'number', foreground: 'b5cea8' },
        { token: 'variable.parameter', foreground: '79a7d2', fontStyle: 'italic' },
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

    // 5. TeXSync Ultra Theme
    state.monaco.editor.defineTheme('texsync-ultra', {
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
        { token: 'string.reference', foreground: '79a7d2' },
        { token: 'string.option', foreground: 'ce9178' },
        { token: 'string', foreground: 'ce9178' },
        { token: 'number', foreground: 'b5cea8' },
        { token: 'variable.parameter', foreground: '79a7d2', fontStyle: 'italic' },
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
      value: '',
      language: 'latex',
      theme: 'latex-overleaf-pro',
      automaticLayout: true,
      fontSize: state.editorFontSize,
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

    const initialModel = state.editor.getModel();
    if (initialModel) {
      initialModel.setEOL(window.monaco.editor.EndOfLineSequence.LF);
    }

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

    // Helper to insert a line below and position cursor there (Ctrl+Shift+Enter)
    function insertLineBelow() {
      if (!state.editor) return;
      const model = state.editor.getModel();
      if (!model) return;
      const pos = state.editor.getPosition();
      if (!pos) return;

      const prevLineCount = model.getLineCount();
      try {
        state.editor.trigger('keyboard', 'editor.action.insertLineAfter');
      } catch {}

      if (model.getLineCount() === prevLineCount) {
        const lineContent = model.getLineContent(pos.lineNumber);
        const indentMatch = lineContent.match(/^\s*/);
        const indent = indentMatch ? indentMatch[0] : '';
        const endOfLineCol = lineContent.length + 1;
        const range = new window.monaco.Range(pos.lineNumber, endOfLineCol, pos.lineNumber, endOfLineCol);

        state.editor.executeEdits('insert-line-below', [{
          range,
          text: '\n' + indent,
          forceMoveMarkers: true
        }]);
        state.editor.setPosition({
          lineNumber: pos.lineNumber + 1,
          column: indent.length + 1
        });
        state.editor.revealPositionInCenterIfOutsideViewport({
          lineNumber: pos.lineNumber + 1,
          column: indent.length + 1
        });
      }
      state.editor.focus();
    }

    // Custom helper for typing LaTeX formulas: typing '[' after '\' expands to \[ \] instead of \[]
    state.editor.onKeyDown((e) => {
      // Ctrl+Shift+Enter: Inserisci riga sotto (senza spezzare la riga corrente)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.keyCode === 3 || e.keyCode === 13 || e.browserEvent?.key === 'Enter')) {
        e.preventDefault();
        e.stopPropagation();
        insertLineBelow();
        return;
      }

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

    // 0. Ctrl+Shift+Enter: Inserisci riga sotto e posiziona cursore lì
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.Enter, () => {
      insertLineBelow();
    });

    state.editor.addAction({
      id: 'insert-line-below-ctrl-shift-enter',
      label: 'Inserisci riga sotto',
      keybindings: [
        window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.Enter
      ],
      run: () => {
        insertLineBelow();
      }
    });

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

    // 19. F2 & Ctrl+Alt+S: Apri Libreria Snippet LaTeX
    state.editor.addCommand(window.monaco.KeyCode.F2, () => {
      openSnippetsModal();
    });
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Alt | window.monaco.KeyCode.KeyS, () => {
      openSnippetsModal();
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

    state.editor.onDidScrollChange(() => {
      renderRemoteCursors();
    });

    state.editor.onDidChangeCursorPosition((e) => {
      const pos = e.position;
      if (sbCursor && pos) {
        sbCursor.textContent = `Ln ${pos.lineNumber}, Col ${pos.column}`;
      }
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
    triggerCharacters: ['\\', '{', '[', '(', '|', '.'],
    provideCompletionItems: (model, position) => {
      const lineContent = model.getLineContent(position.lineNumber);
      const textBefore = lineContent.substring(0, position.column - 1);
      const word = model.getWordUntilPosition(position);

      // Check if preceded by backslash or cursor is right after a backslash
      const wordAlreadyHasSlash = (word.word && word.word.startsWith('\\'));
      const hasBackslashBeforeWord = (!wordAlreadyHasSlash && word.startColumn > 1 && lineContent.charAt(word.startColumn - 2) === '\\');
      const isJustBackslash = (word.word === '' && position.column > 1 && lineContent.charAt(position.column - 2) === '\\');

      // Check for \left( \left[ \left\{ \left| \left.
      const leftDelimiterMatch = textBefore.match(/\\left([\(\[\{\|.])$/);

      let startColWithSlash = word.startColumn;
      let endColWithSlash = word.endColumn;

      if (leftDelimiterMatch) {
        startColWithSlash = position.column - leftDelimiterMatch[0].length;
        endColWithSlash = position.column;
      } else if (hasBackslashBeforeWord) {
        startColWithSlash = word.startColumn - 1;
      } else if (isJustBackslash) {
        startColWithSlash = position.column - 1;
      }

      const S = monaco.languages.CompletionItemKind.Snippet;
      const R = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;

      const suggestions = LATEX_SNIPPETS_CATALOG.map((s) => {
        const insertStartsWithSlash = typeof s.insertText === 'string' && s.insertText.startsWith('\\');
        const startCol = insertStartsWithSlash ? startColWithSlash : word.startColumn;
        const endCol = (insertStartsWithSlash && leftDelimiterMatch) ? endColWithSlash : word.endColumn;

        return {
          label: s.label,
          filterText: s.filterText || s.label,
          kind: S,
          insertText: s.insertText,
          insertTextRules: R,
          detail: s.package ? `LaTeX [${s.package}]` : (s.categoryLabel || 'LaTeX Snippet'),
          documentation: s.description || s.documentation,
          range: {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: startCol,
            endColumn: endCol
          }
        };
      });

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

  ws.onerror = (err) => {
    console.warn('[Yjs] WebSocket connection error:', err);
  };

  ws.onclose = () => {
    syncIndicator.className = 'sync-badge syncing';
    syncIndicator.querySelector('.text').textContent = 'Riconnessione...';
    setTimeout(connectRelay, 3000);
  };
}

function createMutex() {
  let token = true;
  return (f, g) => {
    if (token) {
      token = false;
      try {
        f();
      } finally {
        token = true;
      }
    } else if (g !== undefined) {
      g();
    }
  };
}

class RelativeSelection {
  constructor(start, end, direction) {
    this.start = start;
    this.end = end;
    this.direction = direction;
  }
}

function createRelativeSelection(editor, monacoModel, type) {
  let sel = editor.getSelection();
  if (!sel) {
    const pos = editor.getPosition() || { lineNumber: 1, column: 1 };
    sel = new window.monaco.Selection(pos.lineNumber, pos.column, pos.lineNumber, pos.column);
  }
  const startPos = sel.getStartPosition();
  const endPos = sel.getEndPosition();
  const start = Y.createRelativePositionFromTypeIndex(type, monacoModel.getOffsetAt(startPos));
  const end = Y.createRelativePositionFromTypeIndex(type, monacoModel.getOffsetAt(endPos));
  return new RelativeSelection(start, end, sel.getDirection ? sel.getDirection() : 0);
}

function createMonacoSelectionFromRelativeSelection(editor, type, relSel, doc) {
  if (!relSel || !relSel.start || !relSel.end) return null;
  const start = Y.createAbsolutePositionFromRelativePosition(relSel.start, doc);
  const end = Y.createAbsolutePositionFromRelativePosition(relSel.end, doc);
  if (start !== null && end !== null && start.type === type && end.type === type) {
    const model = editor.getModel();
    if (!model) return null;
    const startPos = model.getPositionAt(start.index);
    const endPos = model.getPositionAt(end.index);
    return window.monaco.Selection.createWithDirection(
      startPos.lineNumber,
      startPos.column,
      endPos.lineNumber,
      endPos.column,
      relSel.direction || 0
    );
  }
  return null;
}

class MonacoBinding {
  /**
   * @param {Y.Text} ytext
   * @param {any} monacoModel
   * @param {Set<any>} editors
   * @param {Awareness?} awareness
   * @param {string} filePath
   */
  constructor(ytext, monacoModel, editors = new Set(), awareness = null, filePath = '') {
    this.doc = ytext.doc;
    this.ytext = ytext;
    this.monacoModel = monacoModel;
    this.editors = editors;
    this.awareness = awareness;
    this.filePath = filePath;
    this.mux = createMutex();
    this._savedSelections = new Map();

    if (this.monacoModel) {
      this.monacoModel.setEOL(window.monaco.editor.EndOfLineSequence.LF);
    }

    const ytextValue = ytext.toString();
    const currentVal = this.monacoModel.getValue(window.monaco.editor.EndOfLinePreference.LF);
    if (currentVal !== ytextValue) {
      this.monacoModel.setValue(ytextValue);
      this.monacoModel.setEOL(window.monaco.editor.EndOfLineSequence.LF);
    }

    this._beforeTransaction = () => {
      this.mux(() => {
        this._savedSelections = new Map();
        this.editors.forEach((editor) => {
          if (editor.getModel() === this.monacoModel) {
            const rsel = createRelativeSelection(editor, this.monacoModel, this.ytext);
            if (rsel !== null) {
              this._savedSelections.set(editor, rsel);
            }
          }
        });
      });
    };
    this.doc.on('beforeAllTransactions', this._beforeTransaction);

    this._ytextObserver = (event, transaction) => {
      if (transaction.origin === this) return;
      this.mux(() => {
        let index = 0;
        event.delta.forEach((op) => {
          if (op.retain !== undefined) {
            index += op.retain;
          } else if (op.insert !== undefined) {
            const pos = this.monacoModel.getPositionAt(index);
            const range = new window.monaco.Selection(pos.lineNumber, pos.column, pos.lineNumber, pos.column);
            const rawInsert = typeof op.insert === 'string' ? op.insert : '';
            const insert = rawInsert.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            this.monacoModel.applyEdits([{ range, text: insert }]);
            index += insert.length;
          } else if (op.delete !== undefined) {
            const pos = this.monacoModel.getPositionAt(index);
            const endPos = this.monacoModel.getPositionAt(index + op.delete);
            const range = new window.monaco.Selection(pos.lineNumber, pos.column, endPos.lineNumber, endPos.column);
            this.monacoModel.applyEdits([{ range, text: '' }]);
          }
        });

        // Self-healing check: if Monaco model ever desyncs from ytext, force alignment
        const currentVal = this.monacoModel.getValue(window.monaco.editor.EndOfLinePreference.LF);
        const ytextVal = this.ytext.toString().replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        if (currentVal !== ytextVal) {
          this.monacoModel.setValue(ytextVal);
          this.monacoModel.setEOL(window.monaco.editor.EndOfLineSequence.LF);
        }

        this._savedSelections.forEach((rsel, editor) => {
          if (editor.getModel() === this.monacoModel) {
            const sel = createMonacoSelectionFromRelativeSelection(editor, this.ytext, rsel, this.doc);
            if (sel !== null) {
              editor.setSelection(sel);
            }
          }
        });
      });

      updateStats();
      updateMathPreview();
      this.updateAwarenessCursor();
      renderRemoteCursors();
    };
    this.ytext.observe(this._ytextObserver);

    this._monacoChangeHandler = this.monacoModel.onDidChangeContent((event) => {
      this.mux(() => {
        this.doc.transact(() => {
          const changes = event.changes.slice().sort((a, b) => b.rangeOffset - a.rangeOffset);
          for (let i = 0; i < changes.length; i++) {
            const change = changes[i];
            const cleanText = (change.text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
            if (change.rangeLength > 0) {
              this.ytext.delete(change.rangeOffset, change.rangeLength);
            }
            if (cleanText.length > 0) {
              this.ytext.insert(change.rangeOffset, cleanText);
            }
          }
        }, this);
      });

      updateStats();
      updateMathPreview();
      this.updateAwarenessCursor();
      renderRemoteCursors();

      if (state.autoCompile) {
        if (state.autoCompileTimer) clearTimeout(state.autoCompileTimer);
        state.autoCompileTimer = setTimeout(() => triggerCompile(false), 2000);
      }
    });

    this._disposables = [];
    this.editors.forEach((editor) => {
      const posDisp = editor.onDidChangeCursorPosition(() => {
        this.updateAwarenessCursor();
      });
      const selDisp = editor.onDidChangeCursorSelection(() => {
        this.updateAwarenessCursor();
      });
      const focusDisp = editor.onDidFocusEditorText(() => {
        this.updateAwarenessCursor();
      });
      this._disposables.push(posDisp, selDisp, focusDisp);
    });

    this.updateAwarenessCursor();

    this._disposeHandler = this.monacoModel.onWillDispose(() => {
      this.destroy();
    });
  }

  updateAwarenessCursor() {
    if (!this.awareness) return;
    this.editors.forEach((editor) => {
      if (editor.getModel() === this.monacoModel) {
        const sel = editor.getSelection();
        const pos = editor.getPosition() || (sel ? sel.getPosition() : { lineNumber: 1, column: 1 });
        const startPos = sel ? sel.getStartPosition() : pos;
        const endPos = sel ? sel.getEndPosition() : pos;
        let anchor = this.monacoModel.getOffsetAt(startPos);
        let head = this.monacoModel.getOffsetAt(endPos);
        if (sel && sel.getDirection() === window.monaco.SelectionDirection.RTL) {
          const tmp = anchor;
          anchor = head;
          head = tmp;
        }
        const relAnchor = Y.createRelativePositionFromTypeIndex(this.ytext, anchor);
        const relHead = Y.createRelativePositionFromTypeIndex(this.ytext, head);

        this.awareness.setLocalStateField('cursor', {
          file: this.filePath,
          lineNumber: pos.lineNumber,
          column: pos.column,
          relPos: relHead,
          head: relHead,
          anchor: relAnchor
        });
        this.awareness.setLocalStateField('selection', {
          file: this.filePath,
          anchor: relAnchor,
          head: relHead
        });
      }
    });
  }

  destroy() {
    if (this._monacoChangeHandler) {
      this._monacoChangeHandler.dispose();
      this._monacoChangeHandler = null;
    }
    if (this._disposeHandler) {
      this._disposeHandler.dispose();
      this._disposeHandler = null;
    }
    if (this._disposables) {
      this._disposables.forEach((d) => d.dispose());
      this._disposables = [];
    }
    this.ytext.unobserve(this._ytextObserver);
    this.doc.off('beforeAllTransactions', this._beforeTransaction);
  }
}

let relayListenersAttached = false;
function initRelayDocListeners() {
  if (relayListenersAttached) return;
  relayListenersAttached = true;

  state.doc.on('update', (update, origin) => {
    if (state.ws && origin !== state.ws && state.ws.readyState === WebSocket.OPEN) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      syncProtocol.writeUpdate(encoder, update);
      try {
        state.ws.send(encoding.toUint8Array(encoder));
      } catch (err) {
        console.warn('[Yjs] Error sending doc update:', err);
      }
    }
  });

  state.awareness.on('update', ({ added, updated, removed }, origin) => {
    const changedClients = added.concat(updated).concat(removed);
    if (state.ws && origin !== state.ws && state.ws.readyState === WebSocket.OPEN) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 1);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(state.awareness, changedClients)
      );
      try {
        state.ws.send(encoding.toUint8Array(encoder));
      } catch (err) {
        console.warn('[Yjs] Error sending awareness update:', err);
      }
    }
    updateCollaboratorsUI();
    renderRemoteCursors();
  });
}
initRelayDocListeners();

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

    if (u.isSelf) {
      bubble.title = `${u.name} (Tu)`;
      bubble.style.cursor = 'default';
    } else {
      bubble.style.cursor = 'pointer';
      bubble.title = `Vai al cursore di ${u.name}`;
      bubble.setAttribute('role', 'button');
      bubble.setAttribute('tabindex', '0');
      bubble.setAttribute('aria-label', `Vai al cursore di ${u.name}`);
      bubble.addEventListener('click', () => jumpToCollaboratorCursor(u));
      bubble.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          jumpToCollaboratorCursor(u);
        }
      });
    }

    collaboratorAvatars.appendChild(bubble);
  }
}

// Modifica 2: Click sull'avatar porta al cursore del collaboratore
function jumpToCollaboratorCursor(u) {
  // 8. Il click sull'icona del proprio utente non deve fare nulla di speciale
  if (u.isSelf) return;

  // 1. Leggi la posizione del cursore remoto dallo stato di awareness di Yjs
  const states = state.awareness.getStates();
  const peerState = states.get(u.clientId);
  const cursor = peerState?.cursor;

  // 6. Se il collaboratore non ha un cursore attivo o non è su nessun file
  if (!cursor || !cursor.file) {
    showToast(`Nessuna posizione disponibile per ${u.name}`);
    return;
  }

  const performJump = () => {
    if (!state.editor || !window.monaco) {
      showToast(`Nessuna posizione disponibile per ${u.name}`);
      return;
    }

    const model = state.editor.getModel();
    let targetPos = null;

    // 2. Converti la posizione relativa (Y.RelativePosition) in posizione assoluta nel documento
    // con Y.createAbsolutePositionFromRelativePosition, usando il documento Y del file su cui quel collaboratore si trova
    const relPos = cursor.head || cursor.anchor || cursor.relPos;
    if (relPos) {
      try {
        const absPos = Y.createAbsolutePositionFromRelativePosition(relPos, state.doc);
        if (absPos && model && typeof absPos.index === 'number') {
          targetPos = model.getPositionAt(absPos.index);
        }
      } catch (err) {
        console.warn('Errore calcolo posizione relativa Yjs:', err);
      }
    }

    // Fallback se relativePosition non è presente o fallisce ma lineNumber è presente
    if (!targetPos && cursor.lineNumber) {
      targetPos = {
        lineNumber: cursor.lineNumber,
        column: cursor.column || 1
      };
    }

    if (!targetPos || !targetPos.lineNumber) {
      showToast(`Nessuna posizione disponibile per ${u.name}`);
      return;
    }

    // 4. Porta la vista di Monaco su quella posizione con editor.revealPositionInCenter
    // e posiziona il cursore locale su quel punto (permette all'utente di continuare immediatamente a scrivere)
    state.editor.revealPositionInCenter(targetPos);
    state.editor.setPosition(targetPos);
    state.editor.focus();

    // 5. Evidenzia brevemente la riga del cursore remoto (decorazione Monaco che sfuma dopo ~1,5 secondi)
    const highlightDecorations = state.editor.deltaDecorations([], [
      {
        range: new window.monaco.Range(targetPos.lineNumber, 1, targetPos.lineNumber, 1),
        options: {
          isWholeLine: true,
          className: 'remote-cursor-line-highlight'
        }
      }
    ]);

    setTimeout(() => {
      if (state.editor) {
        state.editor.deltaDecorations(highlightDecorations, []);
      }
    }, 1500);
  };

  // 3. Se il collaboratore è su un file diverso da quello aperto, apri prima quel file
  if (cursor.file !== state.currentFile) {
    selectFile(cursor.file);
    setTimeout(performJump, 100);
  } else {
    performJump();
  }
}

function renderRemoteCursors() {
  if (!state.editor || !window.monaco) return;
  const states = state.awareness.getStates();
  const model = state.editor.getModel();
  if (!model) return;

  if (!state.peerWidgets) state.peerWidgets = new Map();
  const activeClientIds = new Set();

  let styleEl = document.getElementById('yjs-monaco-peer-styles');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'yjs-monaco-peer-styles';
    document.head.appendChild(styleEl);
  }
  let dynamicCss = '';

  for (const [clientId, clientState] of states.entries()) {
    if (clientId === state.doc.clientID) continue;
    if (!clientState || !clientState.user) continue;
    if (clientState.isDaemon || clientState.user.isDaemon || clientState.clientType === 'daemon') continue;

    activeClientIds.add(clientId);

    const oldDecorations = state.peerDecorations.get(clientId) || [];
    let widget = state.peerWidgets.get(clientId);

    const userName = clientState.user?.name || 'Collaboratore';
    const userColor = clientState.user?.color || '#10b981';

    dynamicCss += `
      .yRemoteSelectionHead-${clientId} {
        border-left: 2px solid ${userColor} !important;
        position: absolute;
        height: 100%;
        box-sizing: border-box;
        z-index: 40;
      }
      .yRemoteSelectionHead-${clientId}::after {
        position: absolute;
        content: ' ';
        border-left: 2px solid ${userColor} !important;
        top: 0;
        bottom: 0;
        left: -1px;
      }
      .yRemoteSelection-${clientId} {
        background-color: ${userColor}33 !important;
      }
    `;

    const cursor = clientState.cursor;
    const userSel = clientState.selection;
    const yText = state.doc.getText(`file:${state.currentFile}`);

    const peerFile = (cursor && cursor.file) || (userSel && userSel.file) || state.currentFile;
    if (peerFile === state.currentFile && yText) {
      let headPos = null;
      let anchorPos = null;

      const anchorRel = (userSel && userSel.anchor) || (cursor && (cursor.anchor || cursor.head || cursor.relPos));
      const headRel = (userSel && userSel.head) || (cursor && (cursor.head || cursor.relPos || cursor.anchor));

      if (headRel) {
        try {
          const absHead = Y.createAbsolutePositionFromRelativePosition(headRel, state.doc);
          if (absHead && absHead.type === yText) {
            headPos = model.getPositionAt(absHead.index);
          }
        } catch {}
      }

      if (anchorRel) {
        try {
          const absAnchor = Y.createAbsolutePositionFromRelativePosition(anchorRel, state.doc);
          if (absAnchor && absAnchor.type === yText) {
            anchorPos = model.getPositionAt(absAnchor.index);
          }
        } catch {}
      }

      if (!headPos && cursor && cursor.lineNumber) {
        const line = Math.min(cursor.lineNumber, model.getLineCount());
        const col = Math.min(cursor.column || 1, model.getLineMaxColumn(line));
        headPos = { lineNumber: line, column: col };
      }
      if (!anchorPos) anchorPos = headPos;

      if (headPos) {
        const decsList = [];
        let start, end, afterContentClassName, beforeContentClassName;

        const anchorOffset = model.getOffsetAt(anchorPos);
        const headOffset = model.getOffsetAt(headPos);

        if (anchorOffset < headOffset) {
          start = anchorPos;
          end = headPos;
          afterContentClassName = 'yRemoteSelectionHead yRemoteSelectionHead-' + clientId;
          beforeContentClassName = null;
        } else {
          start = headPos;
          end = anchorPos;
          afterContentClassName = null;
          beforeContentClassName = 'yRemoteSelectionHead yRemoteSelectionHead-' + clientId;
        }

        // Selection range decoration
        decsList.push({
          range: new window.monaco.Range(start.lineNumber, start.column, end.lineNumber, end.column),
          options: {
            className: 'yRemoteSelection yRemoteSelection-' + clientId,
            afterContentClassName,
            beforeContentClassName,
            hoverMessage: { value: `**${userName}**` }
          }
        });

        // Dedicated caret head decoration so caret is always rendered on empty or active ranges
        decsList.push({
          range: new window.monaco.Range(headPos.lineNumber, headPos.column, headPos.lineNumber, headPos.column),
          options: {
            className: 'yRemoteSelectionHead yRemoteSelectionHead-' + clientId,
            beforeContentClassName: 'yRemoteSelectionHead yRemoteSelectionHead-' + clientId,
            hoverMessage: { value: `**${userName}**` }
          }
        });

        const newDecorations = state.editor.deltaDecorations(oldDecorations, decsList);
        state.peerDecorations.set(clientId, newDecorations);

        if (!widget) {
          const domNode = document.createElement('div');
          domNode.className = 'remote-cursor-label';
          domNode.textContent = userName;
          domNode.style.backgroundColor = userColor;

          widget = {
            getId: () => `remote-cursor-label-${clientId}`,
            getDomNode: () => domNode,
            pos: headPos,
            getPosition() {
              let isNearTop = this.pos.lineNumber <= 1;
              try {
                const visibleRanges = state.editor.getVisibleRanges();
                if (visibleRanges && visibleRanges.length > 0) {
                  if (this.pos.lineNumber <= visibleRanges[0].startLineNumber) {
                    isNearTop = true;
                  }
                }
              } catch {}

              return {
                position: this.pos,
                preference: isNearTop
                  ? [
                      window.monaco.editor.ContentWidgetPositionPreference.BELOW,
                      window.monaco.editor.ContentWidgetPositionPreference.ABOVE
                    ]
                  : [
                      window.monaco.editor.ContentWidgetPositionPreference.ABOVE,
                      window.monaco.editor.ContentWidgetPositionPreference.BELOW
                    ]
              };
            }
          };
          state.editor.addContentWidget(widget);
          state.peerWidgets.set(clientId, widget);
        } else {
          const domNode = widget.getDomNode();
          if (domNode.textContent !== userName) domNode.textContent = userName;
          if (domNode.style.backgroundColor !== userColor) domNode.style.backgroundColor = userColor;
          widget.pos = headPos;
          state.editor.layoutContentWidget(widget);
        }
      } else {
        if (oldDecorations.length > 0) {
          state.editor.deltaDecorations(oldDecorations, []);
          state.peerDecorations.delete(clientId);
        }
        if (widget) {
          state.editor.removeContentWidget(widget);
          state.peerWidgets.delete(clientId);
        }
      }
    } else {
      if (oldDecorations.length > 0) {
        state.editor.deltaDecorations(oldDecorations, []);
        state.peerDecorations.delete(clientId);
      }
      if (widget) {
        state.editor.removeContentWidget(widget);
        state.peerWidgets.delete(clientId);
      }
    }
  }

  styleEl.innerHTML = dynamicCss;

  for (const [clientId, widget] of state.peerWidgets.entries()) {
    if (!activeClientIds.has(clientId)) {
      state.editor.removeContentWidget(widget);
      state.peerWidgets.delete(clientId);
      const decs = state.peerDecorations.get(clientId);
      if (decs) {
        state.editor.deltaDecorations(decs, []);
        state.peerDecorations.delete(clientId);
      }
    }
  }
}

// ================= Hierarchical File Tree Engine =================
function buildFileHierarchy(filesMap) {
  const root = { name: '', path: '', isDirectory: true, children: new Map() };

  for (const [rawKey, meta] of filesMap.entries()) {
    if (!rawKey) continue;
    const filePath = String(rawKey).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!filePath) continue;

    if (filePath.endsWith('/.gitkeep') || filePath === '.gitkeep') {
      const dirPath = filePath.endsWith('/.gitkeep') ? filePath.replace(/\/\.gitkeep$/, '') : '';
      if (dirPath) {
        ensureFolderExists(root, dirPath);
      }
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
  const norm = (dirPath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!norm) return;
  const parts = norm.split('/');
  let current = root;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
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

// Helper: Determina se un file si trova dentro la cartella /Appunti (case-insensitive)
function isInsideAppunti(filePath) {
  if (!filePath) return false;
  const norm = filePath.replace(/\\/g, '/').toLowerCase();
  return /(?:^|\/)appunti(?:\/|$)/.test(norm);
}

// Helper: Determina se un file .tex è un documento principale (esclude /Appunti e include root o con \documentclass)
function isPrincipalDoc(filePath) {
  if (!filePath || isInsideAppunti(filePath)) return false;

  // File contenente \documentclass
  try {
    const text = state.doc?.getText ? state.doc.getText(`file:${filePath}`).toString() : '';
    if (text.includes('\\documentclass')) {
      return true;
    }
  } catch {}

  // File nella radice del progetto (.tex a livello root)
  const isRoot = !filePath.includes('/') && !filePath.includes('\\');
  if (isRoot) {
    return true;
  }

  return false;
}

// Trova il documento radice che governa il file specificato (anche se è un capitolo/sezione/appunto)
function findRootForFile(filePath) {
  if (!filePath || !state.filesMap) return state.mainFile || 'main.tex';
  const cleanPath = String(filePath).replace(/\\/g, '/').replace(/^\/+/, '');

  // 1. Se il file stesso contiene \documentclass e non è dentro /Appunti, è esso stesso la radice
  try {
    const text = state.doc?.getText ? state.doc.getText(`file:${cleanPath}`).toString() : '';
    if (text.includes('\\documentclass') && !isInsideAppunti(cleanPath)) {
      return cleanPath;
    }
  } catch {}

  // 2. Risali l'albero delle cartelle dal file verso la radice per trovare il documento radice di questa cartella/sezione
  const parts = cleanPath.split('/');
  while (parts.length > 1) {
    parts.pop();
    const dirPrefix = parts.join('/') + '/';
    for (const key of state.filesMap.keys()) {
      const normKey = String(key).replace(/\\/g, '/').replace(/^\/+/, '');
      if (normKey.startsWith(dirPrefix) && normKey.endsWith('.tex') && !isInsideAppunti(normKey)) {
        const sub = normKey.slice(dirPrefix.length);
        if (!sub.includes('/')) {
          try {
            const content = state.doc.getText(`file:${normKey}`).toString();
            if (content.includes('\\documentclass')) {
              return normKey;
            }
          } catch {}
        }
      }
    }
  }

  // 3. Fallback: cerca un .tex a livello root con \documentclass o main.tex
  for (const key of state.filesMap.keys()) {
    const normKey = String(key).replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normKey.includes('/') && normKey.endsWith('.tex') && !isInsideAppunti(normKey)) {
      try {
        const content = state.doc.getText(`file:${normKey}`).toString();
        if (content.includes('\\documentclass')) {
          return normKey;
        }
      } catch {}
    }
  }

  if (state.filesMap.has('main.tex')) return 'main.tex';
  return state.mainFile || 'main.tex';
}

// ================= Main Document & Compiler Settings =================
function setMainDocument(filePath) {
  if (!filePath) return;
  if (isInsideAppunti(filePath)) {
    showToast('I documenti dentro /Appunti non possono essere impostati come documento principale.', 'warn');
    return;
  }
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
  const allTexFiles = Array.from(state.filesMap.keys())
    .filter((k) => k.endsWith('.tex') && !k.endsWith('/.gitkeep'))
    .sort();

  // Escludi tutti i file dentro /Appunti e mantieni solo i documenti principali
  let compileFiles = allTexFiles.filter((f) => isPrincipalDoc(f));

  // Fallback se nessun file principale specifico: prendi file .tex non in /Appunti
  if (compileFiles.length === 0) {
    compileFiles = allTexFiles.filter((f) => !isInsideAppunti(f));
  }
  // Fallback se tutti i file sono in /Appunti o non ci sono file .tex
  if (compileFiles.length === 0) {
    compileFiles = ['main.tex'];
  }

  // Verifica che il mainFile attuale sia valido e non sia dentro /Appunti
  if (!state.mainFile || !compileFiles.includes(state.mainFile) || isInsideAppunti(state.mainFile)) {
    const saved = state.settingsMap.get('mainFile');
    if (saved && compileFiles.includes(saved) && !isInsideAppunti(saved)) {
      state.mainFile = saved;
    } else {
      let candidate = compileFiles.find((f) => {
        try {
          const text = state.doc.getText(`file:${f}`).toString();
          return text.includes('\\documentclass');
        } catch {
          return false;
        }
      });
      if (!candidate && compileFiles.includes('main.tex')) candidate = 'main.tex';
      state.mainFile = candidate || compileFiles[0] || 'main.tex';
      if (compileFiles.length > 0) {
        state.settingsMap.set('mainFile', state.mainFile);
      }
    }
  }

  const fill = (selectElem) => {
    if (!selectElem) return;
    const current = state.mainFile;
    selectElem.innerHTML = '';
    for (const f of compileFiles) {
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
  let serverSuccess = false;
  try {
    const res = await fetch(`/api/file-delete/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: filePath })
    });
    if (res.ok) {
      serverSuccess = true;
    }
  } catch (err) {
    console.warn('[Delete file] Server error:', err.message);
  }

  if (!serverSuccess) {
    state.doc.transact(() => {
      state.filesMap.delete(filePath);
      const folderPrefix = filePath + '/';
      for (const k of Array.from(state.filesMap.keys())) {
        if (k.startsWith(folderPrefix)) {
          state.filesMap.delete(k);
        }
      }
    }, 'web-ui');
  }

  if (state.currentFile === filePath || state.currentFile.startsWith(filePath + '/')) {
    const remaining = Array.from(state.filesMap.keys()).filter((k) => !k.endsWith('/.gitkeep'));
    selectFile(remaining[0] || 'main.tex');
  }
  renderFileTree();
  showToast(`🗑️ "${filePath}" eliminato con successo.`);
}

async function renameFile(oldPath, newPath) {
  if (!oldPath || !newPath || oldPath === newPath) return;

  let serverSuccess = false;
  try {
    const res = await fetch(`/api/file-rename/${encodeURIComponent(state.roomName)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPath, newPath })
    });
    if (res.ok) {
      serverSuccess = true;
    }
  } catch (err) {
    console.warn('[Rename file] Server error:', err.message);
  }

  if (!serverSuccess) {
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
  }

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
          const inputName = prompt(`Nuovo file o sottocartella in "${item.name}/" (es. capitolo.tex oppure sottocartella/):`, 'nuovo_file.tex');
          if (inputName) {
            const raw = inputName.trim();
            if (raw.endsWith('/')) {
              createFolder(`${item.path}/${raw}`);
            } else {
              const clean = `${item.path}/${raw.replace(/^\/+/, '')}`;
              state.expandedFolders.add(item.path);
              createFile(clean);
            }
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

        // Drag & Drop onto Folder (Internal file move OR external file/folder drop)
        row.addEventListener('dragover', (e) => {
          if (e.dataTransfer && (e.dataTransfer.types.includes('application/x-texsync-file') || e.dataTransfer.types.includes('Files'))) {
            e.preventDefault();
            e.stopPropagation();
            e.dataTransfer.dropEffect = 'move';
            row.classList.add('drag-over');
          }
        });
        row.addEventListener('dragleave', (e) => {
          row.classList.remove('drag-over');
        });
        row.addEventListener('drop', async (e) => {
          row.classList.remove('drag-over');
          const src = e.dataTransfer.getData('application/x-texsync-file');
          if (src) {
            e.preventDefault();
            e.stopPropagation();
            moveFileToFolder(src, item.path);
          } else if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            for (const it of e.dataTransfer.items) {
              const entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
              if (entry) {
                await traverseFileTree(entry, item.path);
              } else {
                const file = it.getAsFile ? it.getAsFile() : null;
                if (file) await uploadProjectFile(`${item.path}/${file.name}`, file);
              }
            }
            state.expandedFolders.add(item.path);
            renderFileTree();
          } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            for (const file of e.dataTransfer.files) {
              const rel = file.webkitRelativePath || file.name;
              await uploadProjectFile(`${item.path}/${rel}`, file);
            }
            state.expandedFolders.add(item.path);
            renderFileTree();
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
            ${isTex && !isMain && !isInsideAppunti(item.path) ? `<button class="tree-action-btn set-main" title="Imposta come documento principale">⭐</button>` : ''}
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

// Enable dropping files and folders to the root of fileTree
if (fileTree) {
  fileTree.addEventListener('dragover', (e) => {
    if (e.dataTransfer && (e.dataTransfer.types.includes('application/x-texsync-file') || e.dataTransfer.types.includes('Files'))) {
      e.preventDefault();
      fileTree.classList.add('drag-over-root');
    }
  });
  fileTree.addEventListener('dragleave', (e) => {
    if (!fileTree.contains(e.relatedTarget)) {
      fileTree.classList.remove('drag-over-root');
    }
  });
  fileTree.addEventListener('drop', async (e) => {
    fileTree.classList.remove('drag-over-root');
    if (e.target.closest('.tree-node.is-dir')) return;

    const src = e.dataTransfer.getData('application/x-texsync-file');
    if (src) {
      e.preventDefault();
      e.stopPropagation();
      moveFileToFolder(src, '');
    } else if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      for (const it of e.dataTransfer.items) {
        const entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
        if (entry) {
          await traverseFileTree(entry, '');
        } else {
          const file = it.getAsFile ? it.getAsFile() : null;
          if (file) await uploadProjectFile(file.name, file);
        }
      }
      renderFileTree();
    } else if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      for (const file of e.dataTransfer.files) {
        const rel = file.webkitRelativePath || file.name;
        await uploadProjectFile(rel, file);
      }
      renderFileTree();
    }
  });
}

async function uploadProjectFile(filePath, fileObj) {
  const normPath = (filePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normPath) return;

  const ext = normPath.slice(normPath.lastIndexOf('.')).toLowerCase();
  const textExtensions = ['.tex', '.bib', '.sty', '.cls', '.dtx', '.ins', '.txt', '.md', '.markdown', '.csv', '.tsv', '.tikz', '.pgf', '.asy', '.yaml', '.yml', '.json'];
  const isText = textExtensions.includes(ext);

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const payload = {
        filename: normPath,
        isText
      };
      if (isText) {
        payload.content = ev.target.result;
      } else {
        payload.base64 = (ev.target.result || '').split(',')[1] || '';
      }

      try {
        await fetch(`/api/upload/${encodeURIComponent(state.roomName)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
      } catch (err) {
        console.warn(`[Upload] Errore caricamento ${normPath}:`, err);
      }
      resolve();
    };

    if (isText) {
      reader.readAsText(fileObj);
    } else {
      reader.readAsDataURL(fileObj);
    }
  });
}

async function traverseFileTree(entry, pathPrefix = '') {
  if (entry.isFile) {
    return new Promise((resolve) => {
      entry.file(async (file) => {
        const fullPath = pathPrefix ? `${pathPrefix}/${file.name}` : file.name;
        await uploadProjectFile(fullPath, file);
        resolve();
      });
    });
  } else if (entry.isDirectory) {
    const dirReader = entry.createReader();
    const currentPath = pathPrefix ? `${pathPrefix}/${entry.name}` : entry.name;
    state.expandedFolders.add(currentPath);

    return new Promise((resolve) => {
      const readAllEntries = () => {
        dirReader.readEntries(async (entries) => {
          if (!entries || entries.length === 0) {
            createFolder(currentPath);
            resolve();
          } else {
            for (const item of entries) {
              await traverseFileTree(item, currentPath);
            }
            readAllEntries();
          }
        });
      };
      readAllEntries();
    });
  }
}

function createFile(filePath) {
  const normPath = (filePath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normPath) return;

  if (!state.filesMap.has(normPath)) {
    state.doc.transact(() => {
      state.filesMap.set(normPath, {
        path: normPath,
        type: 'text',
        size: 0,
        updated: Date.now()
      });
      const yText = state.doc.getText(`file:${normPath}`);
      if (normPath.endsWith('.tex')) {
        const base = normPath.split('/').pop().replace(/\.tex$/, '');
        yText.insert(0, `% ${normPath}\n\\section{${base}}\n\n`);
      }
    }, 'web-ui');

    if (!normPath.endsWith('/.gitkeep')) {
      const parts = normPath.split('/');
      for (let i = 1; i < parts.length; i++) {
        state.expandedFolders.add(parts.slice(0, i).join('/'));
      }
      selectFile(normPath);
    }
  }
}

function createFolder(folderPath) {
  const clean = (folderPath || '').trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!clean) return;
  state.expandedFolders.add(clean);
  const parts = clean.split('/');
  for (let i = 1; i <= parts.length; i++) {
    state.expandedFolders.add(parts.slice(0, i).join('/'));
  }
  const keepFile = `${clean}/.gitkeep`;
  createFile(keepFile);
  renderFileTree();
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

  const cleanPath = (filePath || '').replace(/^\/+/, '');
  if (nameElem) nameElem.textContent = cleanPath;
  if (dimElem) dimElem.textContent = 'Caricamento dimensioni...';

  const encodedSegments = cleanPath.split('/').map(seg => encodeURIComponent(seg)).join('/');
  let src = `/api/file/${encodeURIComponent(state.roomName)}/${encodedSegments}?t=${Date.now()}`;
  if (state.filesMap) {
    const entry = state.filesMap.get(cleanPath) || state.filesMap.get(filePath);
    if (entry && entry.data) {
      const ext = cleanPath.split('.').pop().toLowerCase();
      const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
      src = `data:${mime};base64,${entry.data}`;
    }
  }

  if (imgElem) {
    imgElem.onload = () => {
      if (dimElem) dimElem.textContent = `${imgElem.naturalWidth} × ${imgElem.naturalHeight} px`;
    };
    imgElem.onerror = () => {
      if (dimElem) dimElem.textContent = 'File immagine presente nel disco del progetto';
    };
    imgElem.src = src;
  }

  if (copyBtn) {
    copyBtn.onclick = (e) => {
      e.stopPropagation();
      const cleanLabel = cleanPath.split('/').pop().replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
      const snippet = `\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${cleanPath}}\n  \\caption{Didascalia}\n  \\label{fig:${cleanLabel}}\n\\end{figure}\n`;
      navigator.clipboard.writeText(snippet).then(() => {
        showToast('Snippet \\includegraphics copiato negli appunti!');
      });
    };
  }

  if (downloadLink) {
    downloadLink.href = src;
    downloadLink.download = cleanPath.split('/').pop();
  }
}

function selectFile(filePath) {
  state.currentFile = filePath;
  currentOpenFile.textContent = filePath;
  renderFileTree();

  // Allinea automaticamente il documento principale alla sezione/cartella del file selezionato
  const autoRoot = findRootForFile(filePath);
  if (autoRoot && autoRoot !== state.mainFile) {
    state.mainFile = autoRoot;
    updateMainDocUI();
    const targetPdf = autoRoot.replace(/\.tex$/i, '.pdf');
    checkExistingPdf(targetPdf);
  }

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
      updateMonacoErrorMarkers();
    }, 40);
  }

  if (window.innerWidth <= 768) {
    toggleSidebar(false);
    switchMobileView('editor');
  }
}

function loadFileIntoEditor(filePath) {
  if (!state.editor || !window.monaco) return;
  state.currentFile = filePath;

  // Retrieve or create per-file Monaco model
  const modelUri = window.monaco.Uri.parse(`inmemory://texsync/${encodeURIComponent(filePath)}`);
  let model = window.monaco.editor.getModel(modelUri);
  const yText = state.doc.getText(`file:${filePath}`);

  if (!model) {
    model = window.monaco.editor.createModel(yText.toString(), 'latex', modelUri);
  }
  model.setEOL(window.monaco.editor.EndOfLineSequence.LF);

  // Switch Monaco editor to this model
  if (state.editor.getModel() !== model) {
    state.editor.setModel(model);
  }

  // Destroy previous MonacoBinding if active
  if (state.monacoBinding) {
    state.monacoBinding.destroy();
    state.monacoBinding = null;
  }

  // Create new MonacoBinding for current file
  state.monacoBinding = new MonacoBinding(
    yText,
    model,
    new Set([state.editor]),
    state.awareness,
    filePath
  );

  // Update status bar cursor coordinates
  const curPos = state.editor.getPosition();
  if (curPos && sbCursor) {
    sbCursor.textContent = `Ln ${curPos.lineNumber}, Col ${curPos.column}`;
  }

  updateStats();
  updateMathPreview();
  renderRemoteCursors();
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
  const termDot = document.getElementById('terminal-dot');
  if (termStatus) {
    termStatus.className = 'terminal-status-tag compiling';
    termStatus.textContent = 'Compilazione in corso...';
  }
  if (termDot) termDot.className = 'terminal-dot yellow';

  const autoRoot = findRootForFile(state.currentFile);
  const activeMain = autoRoot || state.mainFile || (state.settingsMap && state.settingsMap.get('mainFile')) || (state.currentFile && state.currentFile.endsWith('.tex') ? state.currentFile : 'main.tex');
  state.mainFile = activeMain;
  updateMainDocUI();
  const targetMain = activeMain;
  const targetEngine = state.compilerEngine || (state.settingsMap && state.settingsMap.get('compilerEngine')) || 'latexmk';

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

    state.lastErrors = data.errors || [];
    state.lastWarnings = data.warnings || [];

    rawLogContent.textContent = data.logs || 'Nessun log disponibile.';
    updateRawLogsCount();

    if (data.pdfUrl) {
      emptyPdfState.style.display = 'none';
      await renderPdfDocument(data.pdfUrl);
      btnDownloadPdf.href = data.pdfUrl;

      if (pdfDestPath && data.pdfLocation) {
        pdfDestPath.textContent = data.pdfLocation;
      }
    }

    if (data.success) {
      const warningCount = state.lastWarnings.length;
      if (warningCount > 0) {
        compileErrorBadge.className = 'error-badge warning';
        compileErrorBadge.textContent = `${warningCount} warn`;
        logsBadge.className = 'tab-badge warning';
        logsBadge.textContent = `${warningCount}`;
        if (termStatus) {
          termStatus.className = 'terminal-status-tag compiling';
          termStatus.textContent = `Compilato (${warningCount} avvisi)`;
        }
        if (termDot) termDot.className = 'terminal-dot yellow';
      } else {
        compileErrorBadge.className = 'error-badge success';
        compileErrorBadge.textContent = '0';
        logsBadge.className = 'tab-badge';
        logsBadge.textContent = '0';
        if (termStatus) {
          termStatus.className = 'terminal-status-tag';
          termStatus.textContent = 'Compilato con successo';
        }
        if (termDot) termDot.className = 'terminal-dot green';
      }

      clearMonacoErrors();
      renderDiagnosticSummary(true, warningCount);
      renderErrorCards();

      const durStr = data.durationMs ? ` in ${(data.durationMs / 1000).toFixed(1)}s` : '';
      showToast(`✅ PDF creato nella cartella del file${durStr}!`);

      if (showSuccessTab) {
        switchPreviewTab('pdf-view');
      }

      if (window.innerWidth <= 768 && state.mobileView !== 'preview') {
        if (mobilePdfDot) mobilePdfDot.classList.remove('hidden');
      }
    } else {
      const errCount = state.lastErrors.length || 1;
      compileErrorBadge.className = 'error-badge has-errors';
      compileErrorBadge.textContent = `${errCount} err`;
      logsBadge.className = 'tab-badge error';
      logsBadge.textContent = `${errCount}`;

      if (termStatus) {
        termStatus.className = 'terminal-status-tag error';
        termStatus.textContent = `${errCount} errore/i bloccanti`;
      }
      if (termDot) termDot.className = 'terminal-dot red';

      renderDiagnosticSummary(false, state.lastWarnings.length, errCount);
      renderErrorCards();
      updateMonacoErrorMarkers();

      if (data.pdfUrl) {
        showToast('⚠️ PDF generato con errori di compilazione (controlla i log)');
        if (showSuccessTab) {
          switchPreviewTab('pdf-view');
        }
      } else {
        showToast('❌ Compilazione fallita: nessun PDF generato');
        switchPreviewTab('logs-view');
      }
    }
  } catch (err) {
    btnRecompile.classList.remove('compiling');
    document.getElementById('recompile-label').textContent = 'Ricompila';
    state.isCompiling = false;
    if (termStatus) {
      termStatus.className = 'terminal-status-tag error';
      termStatus.textContent = 'Errore di rete';
    }
    if (termDot) termDot.className = 'terminal-dot red';
    showToast('Errore di comunicazione: ' + err.message, true);
  }
}

// ================= LaTeX Error Diagnosis & Quick Fix Engine =================
function diagnoseLatexError(err) {
  const msg = (err.message || '').toLowerCase();
  const rawMsg = err.message || '';
  const snippet = (err.errorSnippet || '').toLowerCase();
  const line = err.line;

  // 1. Undefined control sequence
  if (msg.includes('undefined control sequence') || snippet.includes('undefined control sequence')) {
    let commandMatch = (err.errorSnippet || '').match(/\\([a-zA-Z]+)/) || rawMsg.match(/\\([a-zA-Z]+)/);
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
      'bcancel': 'cancel',
      'xcancel': 'cancel',
      'multirow': 'multirow',
      'geometry': 'geometry',
      'newgeometry': 'geometry',
      'blindtext': 'blindtext',
      'lipsum': 'lipsum',
      'subcaption': 'subcaption',
      'subfigure': 'subcaption',
      'subtable': 'subcaption',
      'captionof': 'caption',
      'tikz': 'tikz',
      'tikzpicture': 'tikz',
      'draw': 'tikz',
      'node': 'tikz',
      'setstretch': 'setspace',
      'algorithm': 'algorithm2e',
      'SI': 'siunitx',
      'si': 'siunitx',
      'num': 'siunitx',
      'ang': 'siunitx',
      'qty': 'siunitx',
      'unit': 'siunitx',
      'lstinline': 'listings',
      'mintinline': 'minted',
      'enquote': 'csquotes',
      'cref': 'cleveref',
      'Cref': 'cleveref',
      'citep': 'natbib',
      'citet': 'natbib',
      'citealp': 'natbib',
      'autocite': 'biblatex',
      'parencite': 'biblatex',
      'textcite': 'biblatex',
      'todo': 'todonotes',
      'missingfigure': 'todonotes',
      'euro': 'eurosym',
      'texteuro': 'textcomp',
      'bm': 'bm',
      'addplot': 'pgfplots',
      'axis': 'pgfplots',
      'tcbox': 'tcolorbox',
      'multicols': 'multicol'
    };

    const suggestedPackage = cmd ? packageMap[cmd] : null;

    if (suggestedPackage) {
      return {
        title: `Comando non riconosciuto: \\${cmd}`,
        explanation: `Il comando <code>\\${cmd}</code> richiede il pacchetto LaTeX <code>${suggestedPackage}</code>.`,
        cause: `Nel preambolo manca l'inclusione <code>\\usepackage{${suggestedPackage}}</code>.`,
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
      cause: 'Il comando potrebbe essere scritto con lettere errate oppure richiede un pacchetto aggiuntivo non ancora importato.',
      suggestion: line ? `Verifica la riga ${line} e correggi il nome del comando o importa il pacchetto con <code>\\usepackage{...}</code>.` : 'Verifica la digitazione del comando o importa il pacchetto necessario.'
    };
  }

  // 2. Misplaced alignment tab character &
  if (msg.includes('misplaced alignment tab') || msg.includes('alignment tab character &') || msg.includes('extra alignment tab')) {
    return {
      title: "Carattere '&' non protetto (Misplaced alignment tab)",
      explanation: "Il carattere <code>&</code> in LaTeX è riservato all'allineamento delle tabelle (tabular) e formule (align). Nel testo normale deve essere scritto come <code>\\&</code>.",
      cause: "È stato inserito un carattere <code>&</code> nel testo normale senza barra inversa, oppure ci sono troppe colonne in una riga di tabella.",
      suggestion: line ? `Alla riga ${line}, sostituisci <code>&</code> con <code>\\&</code> se si tratta di testo normale.` : 'Sostituisci & con \\&.',
      fix: line ? {
        label: 'Sostituisci & con \\& nella riga',
        apply: () => escapeAmpersandsOnLine(line)
      } : null
    };
  }

  // 3. Command already defined (\newcommand clash)
  if (msg.includes('already defined') || (msg.includes('command') && msg.includes('already defined'))) {
    const cmdMatch = rawMsg.match(/Command \\([a-zA-Z]+) already defined/i) || (err.errorSnippet || '').match(/\\([a-zA-Z]+)/);
    const cmdName = cmdMatch ? cmdMatch[1] : '';
    return {
      title: `Comando già definito${cmdName ? ': \\' + cmdName : ''}`,
      explanation: `Il comando <code>\\${cmdName || 'indicato'}</code> è già stato definito da LaTeX o da un pacchetto caricato.`,
      cause: "L'istruzione <code>\\newcommand</code> non può sovrascrivere comandi esistenti.",
      suggestion: line ? `Alla riga ${line}, usa <code>\\renewcommand</code> al posto di <code>\\newcommand</code>.` : 'Usa \\renewcommand invece di \\newcommand.',
      fix: line ? {
        label: 'Usa \\renewcommand sulla riga',
        apply: () => replaceOnLine(line, '\\newcommand', '\\renewcommand')
      } : null
    };
  }

  // 4. Missing $ inserted / Math delimiter error
  if (msg.includes('missing $ inserted') || msg.includes('extra }, or forgotten $') || msg.includes('display math should end with $$')) {
    return {
      title: 'Carattere speciale o formula non racchiusa in $...$',
      explanation: 'I caratteri speciali come <code>_</code> (trattino basso) o le formule possono essere usati solo dentro la modalità matematica.',
      cause: 'Probabilmente hai inserito un nome file con trattino basso (es. <code>mio_file.png</code>) nel testo normale, o un simbolo matematico (es. <code>^</code>, <code>\\alpha</code>) senza <code>$...$</code>.',
      suggestion: 'Se è testo normale, usa <code>\\_</code> invece di <code>_</code>. Se è matematica, racchiudila tra <code>$...$</code>.',
      fix: line ? {
        label: 'Sostituisci _ con \\_ nella riga',
        apply: () => escapeUnderscoresOnLine(line)
      } : null
    };
  }

  // 5. File not found
  if ((msg.includes('file') && msg.includes('not found')) || msg.includes("i can't find file")) {
    const fileMatch = rawMsg.match(/File ['`"]?([^'`"]+)['`"]? not found/i) || rawMsg.match(/I can't find file ['`"]?([^'`"]+)['`"]?/i);
    const missingName = fileMatch ? fileMatch[1] : '';
    return {
      title: `File non trovato${missingName ? ': ' + missingName : ''}`,
      explanation: `LaTeX ha provato a caricare il file <code>${missingName || 'richiesto'}</code> ma non esiste nel percorso specificato.`,
      cause: 'Il file immagine, documento incluso o pacchetto non è presente nel progetto o il percorso è errato.',
      suggestion: 'Verifica che il file esista nell\'albero dei file a sinistra e controlla la corretta digitazione di maiuscole e minuscole.'
    };
  }

  // 6. Environment mismatch
  if (msg.includes('ended by') || (msg.includes('\\begin') && msg.includes('\\end'))) {
    const envMatch = rawMsg.match(/\\begin\{([^}]+)\} on input line \d+ ended by \\end\{([^}]+)\}/i);
    if (envMatch) {
      const [_, openEnv, closeEnv] = envMatch;
      return {
        title: `Ambiente non chiuso correttamente (${openEnv} ≠ ${closeEnv})`,
        explanation: `L'ambiente aperto con <code>\\begin{${openEnv}}</code> è stato chiuso con <code>\\end{${closeEnv}}</code>.`,
        cause: 'I nomi di apertura e chiusura dell\'ambiente non coincidono.',
        suggestion: line ? `Sostituisci <code>\\end{${closeEnv}}</code> con <code>\\end{${openEnv}}</code> alla riga ${line}.` : `Chiudi con \\end{${openEnv}}.`,
        fix: line ? {
          label: `Correggi in \\end{${openEnv}}`,
          apply: () => replaceOnLine(line, `\\end{${closeEnv}}`, `\\end{${openEnv}}`)
        } : null
      };
    }
  }

  // 7. Environment undefined
  if (msg.includes('environment') && msg.includes('undefined')) {
    const envMatch = rawMsg.match(/environment\s+([a-zA-Z0-9*]+)\s+undefined/i);
    const envName = envMatch ? envMatch[1] : '';
    const envPkgMap = {
      'align': 'amsmath',
      'align*': 'amsmath',
      'gather': 'amsmath',
      'gather*': 'amsmath',
      'multline': 'amsmath',
      'equation*': 'amsmath',
      'matrix': 'amsmath',
      'cases': 'amsmath',
      'algorithmic': 'algorithmicx',
      'algorithm': 'algorithm2e',
      'lstlisting': 'listings',
      'minted': 'minted',
      'tikzpicture': 'tikz',
      'tcolorbox': 'tcolorbox',
      'tabularx': 'tabularx',
      'multicols': 'multicol'
    };
    const needed = envPkgMap[envName] || 'amsmath';
    return {
      title: `Ambiente LaTeX non definito: {${envName || 'sconosciuto'}}`,
      explanation: `L'ambiente <code>\\begin{${envName}}</code> richiede il pacchetto <code>${needed}</code>.`,
      cause: `Manca <code>\\usepackage{${needed}}</code> nel preambolo del documento.`,
      suggestion: `Aggiungi <code>\\usepackage{${needed}}</code> prima di <code>\\begin{document}</code>.`,
      fix: {
        label: `Aggiungi \\usepackage{${needed}}`,
        apply: () => addPackageToPreamble(needed)
      }
    };
  }

  // 8. Paragraph ended before ... was complete (Runaway Argument)
  if (msg.includes('paragraph ended before') || msg.includes('runaway argument')) {
    return {
      title: 'Parentesi graffa non chiusa (Runaway Argument)',
      explanation: 'È stata inserita una riga vuota all\'interno dell\'argomento di un comando che non supporta a capo (es. \\section, \\textbf, \\caption).',
      cause: 'Manca la parentesi graffa di chiusura <code>}</code> prima dell\'a capo.',
      suggestion: line ? `Controlla la riga ${line} e verifica che le parentesi graffe <code>{...}</code> siano tutte chiuse.` : 'Verifica che tutte le parentesi graffe siano bilanciate.'
    };
  }

  // 9. Lonely item
  if (msg.includes('lonely \\item') || msg.includes('command \\item invalid in math mode') || msg.includes('something\'s wrong--perhaps a missing \\item')) {
    return {
      title: 'Comando \\item fuori da una lista',
      explanation: 'Il comando <code>\\item</code> può essere utilizzato solo dentro un elenco puntato o numerato.',
      cause: 'Manca l\'ambiente contenitore <code>\\begin{itemize}</code> o <code>\\begin{enumerate}</code>.',
      suggestion: 'Racchiudi gli elementi tra <code>\\begin{itemize} ... \\end{itemize}</code>.'
    };
  }

  // 10. Missing \begin{document}
  if (msg.includes('missing \\begin{document}')) {
    return {
      title: 'Manca \\begin{document}',
      explanation: 'LaTeX richiede il comando \\begin{document} per delimitare la fine del preambolo e l\'inizio del testo.',
      cause: 'Il testo inizia prima del comando \\begin{document} oppure il comando è assente.',
      suggestion: 'Inserisci <code>\\begin{document}</code> dopo le dichiarazioni del preambolo.'
    };
  }

  // 11. Undefined Reference / Citation
  if (msg.includes('reference') && msg.includes('undefined')) {
    const refMatch = rawMsg.match(/reference `([^']+)' on page \d+ undefined/i);
    const refKey = refMatch ? refMatch[1] : '';
    return {
      title: `Riferimento non trovato${refKey ? ': ' + refKey : ''}`,
      explanation: `Il riferimento <code>\\ref{${refKey || '...'}}</code> punta a un'etichetta non ancora risolta.`,
      cause: `Manca <code>\\label{${refKey || '...'}}</code> nel codice, oppure serve una seconda passata di compilazione per aggiornare il file .aux.`,
      suggestion: "Verifica l'etichetta nel sorgente o ricompila per completare la risoluzione incrociata."
    };
  }
  if (msg.includes('citation') && msg.includes('undefined')) {
    const citeMatch = rawMsg.match(/citation `([^']+)' on page \d+ undefined/i);
    const citeKey = citeMatch ? citeMatch[1] : '';
    return {
      title: `Citazione bibliografica non trovata${citeKey ? ': ' + citeKey : ''}`,
      explanation: `La chiave <code>\\cite{${citeKey || '...'}}</code> non corrisponde a nessuna voce del file .bib.`,
      cause: 'La chiave bibliografica contiene un refuso o non è ancora presente nel file di bibliografia.',
      suggestion: 'Apri il file .bib e verifica la correttezza del codice della citazione.'
    };
  }

  // 12. Overfull / Underfull \hbox
  if (msg.includes('overfull \\hbox')) {
    return {
      title: 'Testo oltre il margine (Overfull \\hbox)',
      explanation: 'Una riga o una formula eccede la larghezza massima del paragrafo o della pagina.',
      cause: 'Una parola lunga non sillababile o un elemento non divisibile sporge oltre il margine destro.',
      suggestion: line ? `Alla riga ${line}, aggiungi un trattino di sillabazione facoltativo con <code>\\-</code> o inserisci <code>\\sloppy</code>.` : 'Verifica la larghezza della riga o delle formule.'
    };
  }

  // Default diagnosis
  return {
    title: 'Errore di compilazione LaTeX',
    explanation: 'Il compilatore ha riscontrato un problema di sintassi o una direttiva non valida.',
    cause: 'Sintassi non conforme, pacchetto mancante o delimitatori non bilanciati.',
    suggestion: line ? `Fai clic su "Vai al codice" per posizionarti direttamente alla riga ${line}.` : 'Verifica il file o consulta l\'output dettagliato della console in basso.'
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
  if (!state.editor || !lineNumber) return;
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

function escapeAmpersandsOnLine(lineNumber) {
  if (!state.editor || !lineNumber) return;
  const model = state.editor.getModel();
  if (!model || lineNumber < 1 || lineNumber > model.getLineCount()) return;

  const lineContent = model.getLineContent(lineNumber);
  const updated = lineContent.replace(/(?<!\\)&/g, '\\&');
  if (updated === lineContent) {
    showToast('Nessun carattere & non protetto da correggere su questa riga.');
    return;
  }

  model.pushEditOperations([], [{
    range: new state.monaco.Range(lineNumber, 1, lineNumber, lineContent.length + 1),
    text: updated
  }], () => null);

  showToast(`✅ Caratteri & convertiti in \\& alla riga ${lineNumber}!`);
  triggerCompile(true);
}

function replaceOnLine(lineNumber, targetStr, replacementStr) {
  if (!state.editor || !lineNumber) return;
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

// Navigation & Jumping to Error Line in Monaco Editor
let errorPulseDecoration = [];
function highlightErrorLineInEditor(line) {
  if (!state.editor || !state.monaco || !line) return;
  const model = state.editor.getModel();
  if (!model || line > model.getLineCount()) return;

  errorPulseDecoration = state.editor.deltaDecorations(errorPulseDecoration, [
    {
      range: new state.monaco.Range(line, 1, line, model.getLineMaxColumn(line)),
      options: {
        isWholeLine: true,
        className: 'editor-error-pulse-line'
      }
    }
  ]);

  setTimeout(() => {
    if (state.editor) {
      errorPulseDecoration = state.editor.deltaDecorations(errorPulseDecoration, []);
    }
  }, 2200);
}

function jumpToErrorLine(item) {
  if (!item) return;

  // If the error occurred in a file different from currently open one, open it
  if (item.file && item.file !== state.currentFile) {
    if (state.filesMap && state.filesMap.has(item.file)) {
      selectFile(item.file);
    }
  }

  if (state.editor && typeof item.line === 'number' && item.line > 0) {
    const model = state.editor.getModel();
    if (model) {
      const targetLine = Math.min(item.line, model.getLineCount());
      state.editor.revealLineInCenter(targetLine);
      state.editor.setPosition({ lineNumber: targetLine, column: 1 });
      state.editor.focus();

      highlightErrorLineInEditor(targetLine);

      if (window.innerWidth <= 768) {
        switchMobileView('editor');
      }
    }
  }
}

// Diagnostic Summary Banner
function renderDiagnosticSummary(isSuccess, warningCount = 0, errorCount = 0) {
  const summaryBar = document.getElementById('errors-summary-bar');
  if (!summaryBar) return;

  if (isSuccess) {
    if (warningCount > 0) {
      summaryBar.className = 'errors-summary-bar warnings-only';
      summaryBar.innerHTML = `
        <div class="summary-left">
          <span>⚠️ Compilazione completata con</span>
          <span class="summary-badge-count warning">${warningCount} avvisi</span>
          <span>— Il PDF è stato generato e aggiornato.</span>
        </div>
        <div class="summary-right-actions">
          <button class="summary-action-btn" id="btn-summary-close-logs" title="Torna all'anteprima PDF (Esc)">✕ Torna al PDF</button>
        </div>
      `;
    } else {
      summaryBar.className = 'errors-summary-bar all-clear';
      summaryBar.innerHTML = `
        <div class="summary-left">
          <span>✅ Compilazione riuscita senza errori né avvisi.</span>
        </div>
        <div class="summary-right-actions">
          <button class="summary-action-btn" id="btn-summary-close-logs" title="Torna all'anteprima PDF (Esc)">✕ Torna al PDF</button>
        </div>
      `;
    }
  } else {
    summaryBar.className = 'errors-summary-bar has-errors';
    summaryBar.innerHTML = `
      <div class="summary-left">
        <span>❌ Trovati</span>
        <span class="summary-badge-count error">${errorCount} errori bloccanti</span>
        ${warningCount > 0 ? `<span class="summary-badge-count warning">${warningCount} avvisi</span>` : ''}
        <span>— Clicca su un errore per posizionarti sul codice.</span>
      </div>
      <div class="summary-right-actions">
        <button class="summary-action-btn" id="btn-summary-close-logs" title="Torna all'anteprima PDF (Esc)">✕ Torna al PDF</button>
      </div>
    `;
  }

  const btnClose = summaryBar.querySelector('#btn-summary-close-logs');
  if (btnClose) {
    btnClose.addEventListener('click', () => {
      switchPreviewTab('pdf-view');
    });
  }
}

// Render Interactive Error & Warning Cards
function renderErrorCards() {
  if (!errorsList) return;
  errorsList.innerHTML = '';

  const errors = state.lastErrors || [];
  const warnings = state.lastWarnings || [];

  // Update filter pill counts
  const btnFilterAll = document.getElementById('btn-filter-all');
  const btnFilterErrors = document.getElementById('btn-filter-errors');
  const btnFilterWarnings = document.getElementById('btn-filter-warnings');

  const totalCount = errors.length + warnings.length;
  if (btnFilterAll) btnFilterAll.textContent = `Tutti (${totalCount})`;
  if (btnFilterErrors) btnFilterErrors.textContent = `Errori (${errors.length})`;
  if (btnFilterWarnings) btnFilterWarnings.textContent = `Avvisi (${warnings.length})`;

  // Filter items based on activeLogFilter
  let itemsToRender = [];
  if (state.activeLogFilter === 'errors') {
    itemsToRender = errors.map(e => ({ ...e, isWarning: false }));
  } else if (state.activeLogFilter === 'warnings') {
    itemsToRender = warnings.map(w => ({ ...w, isWarning: true }));
  } else {
    itemsToRender = [
      ...errors.map(e => ({ ...e, isWarning: false })),
      ...warnings.map(w => ({ ...w, isWarning: true }))
    ];
  }

  if (itemsToRender.length === 0) {
    errorsList.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:14px;text-align:center;background:var(--bg-dark-2);border-radius:6px;border:1px dashed var(--border-subtle);">Nessun errore o avviso da mostrare in questa vista.</div>';
    return;
  }

function jumpToRawLog(item) {
  const rawBox = document.getElementById('raw-logs-box');
  const rawPre = document.getElementById('raw-log-content');
  if (!rawBox || !rawPre) return;

  switchPreviewTab('logs-view');
  rawBox.classList.remove('collapsed');
  const toggleIcon = document.getElementById('raw-logs-toggle-icon');
  const toggleLabel = document.getElementById('raw-logs-toggle-label');
  if (toggleIcon) toggleIcon.textContent = '⏷';
  if (toggleLabel) toggleLabel.textContent = 'Riduci';

  const text = rawPre.textContent || '';
  const searchPattern = (typeof item.line === 'number' && item.line > 0)
    ? `:${item.line}:`
    : (item.message ? item.message.slice(0, 25) : '');

  if (searchPattern) {
    const idx = text.indexOf(searchPattern);
    if (idx !== -1) {
      const linesBefore = text.slice(0, idx).split('\n').length;
      const lineHeight = 16;
      rawPre.scrollTop = Math.max(0, (linesBefore - 4) * lineHeight);
      showToast(`Output console posizionato su riga ~${linesBefore}`);
      return;
    }
  }
  rawPre.scrollTop = rawPre.scrollHeight;
}

  itemsToRender.forEach((item) => {
    const isWarn = item.isWarning;
    const card = document.createElement('div');
    card.className = `error-card ${isWarn ? 'warning' : ''}`;

    const diag = isWarn ? null : diagnoseLatexError(item);
    const hasLine = typeof item.line === 'number' && item.line > 0;
    const fileLabel = item.file || 'main.tex';
    const isCurrentFile = fileLabel === state.currentFile;

    card.innerHTML = `
      <div class="error-card-header">
        <div class="error-card-title">
          <span class="error-type-tag ${isWarn ? 'warning' : 'error'}">${isWarn ? '⚠️ Avviso' : '🔴 Errore'}</span>
          <span class="error-line-badge">${hasLine ? `Riga ${item.line}` : '⚙️ Globale / Preamble'}</span>
          <span class="error-file-badge" title="${escapeHtml(fileLabel)}">
            📄 ${escapeHtml(fileLabel)}${isCurrentFile ? ' (attivo)' : ''}
          </span>
        </div>
        <div class="error-card-actions">
          ${hasLine ? `
            <button class="btn-jump-code" title="Vai a riga ${item.line} in ${escapeHtml(fileLabel)}">
              ↗ Vai al codice
            </button>
          ` : ''}
          <button class="btn-copy-error" title="Copia questo errore">
            📋 Copia
          </button>
          <button class="btn-log-link" title="Visualizza nell'output console completo">
            💻 Log
          </button>
          ${diag ? `
            <button class="btn-error-assist" title="Spiegazione e Soluzione Guidata">
              💡 Risolvi
            </button>
          ` : ''}
          <button class="btn-dismiss-card" title="Nascondi questo messaggio">✕</button>
        </div>
      </div>
      <div class="error-card-msg">${escapeHtml(item.message || (isWarn ? 'Avviso LaTeX' : 'Errore'))}</div>
      ${item.errorSnippet ? `<pre class="error-card-snippet"><code>${escapeHtml(item.errorSnippet)}</code></pre>` : ''}
      ${diag ? `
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
      ` : ''}
    `;

    // Click anywhere on card (except buttons) jumps to code
    card.addEventListener('click', (e) => {
      if (e.target.closest('.btn-error-assist') || e.target.closest('.btn-quick-fix') || e.target.closest('.btn-dismiss-card') || e.target.closest('.btn-copy-error') || e.target.closest('.btn-log-link')) return;
      jumpToErrorLine(item);
    });

    const btnJump = card.querySelector('.btn-jump-code');
    if (btnJump) {
      btnJump.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpToErrorLine(item);
      });
    }

    const btnCopy = card.querySelector('.btn-copy-error');
    if (btnCopy) {
      btnCopy.addEventListener('click', (e) => {
        e.stopPropagation();
        const copyText = `LaTeX ${isWarn ? 'Warning' : 'Error'} in ${fileLabel}${hasLine ? ' (line ' + item.line + ')' : ''}: ${item.message || ''}\n${item.errorSnippet || ''}`.trim();
        navigator.clipboard?.writeText(copyText).then(() => {
          showToast('📋 Messaggio copiato negli appunti!');
        }).catch(() => {
          showToast('Impossibile copiare il testo.');
        });
      });
    }

    const btnLog = card.querySelector('.btn-log-link');
    if (btnLog) {
      btnLog.addEventListener('click', (e) => {
        e.stopPropagation();
        jumpToRawLog(item);
      });
    }

    const btnDismiss = card.querySelector('.btn-dismiss-card');
    if (btnDismiss) {
      btnDismiss.addEventListener('click', (e) => {
        e.stopPropagation();
        card.style.opacity = '0';
        card.style.transform = 'scale(0.95)';
        setTimeout(() => {
          card.remove();
          if (errorsList.children.length === 0) {
            errorsList.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:12px;text-align:center;">Tutti i messaggi sono stati ignorati.</div>';
          }
        }, 150);
      });
    }

    const btnAssist = card.querySelector('.btn-error-assist');
    const assistPanel = card.querySelector('.error-assist-panel');
    if (btnAssist && assistPanel) {
      btnAssist.addEventListener('click', (e) => {
        e.stopPropagation();
        assistPanel.classList.toggle('hidden');
        btnAssist.textContent = assistPanel.classList.contains('hidden') ? '💡 Risolvi' : '▲ Chiudi';
      });
    }

    const btnFix = card.querySelector('.btn-quick-fix');
    if (btnFix && diag && diag.fix) {
      btnFix.addEventListener('click', (e) => {
        e.stopPropagation();
        diag.fix.apply();
      });
    }

    errorsList.appendChild(card);
  });
}

// Monaco Error & Warning Markers Management
function updateMonacoErrorMarkers() {
  if (!state.editor || !state.monaco) return;
  const model = state.editor.getModel();
  if (!model) return;

  const currentFile = state.currentFile;
  const relevantErrors = (state.lastErrors || []).filter(err => {
    const matchesFile = !err.file || err.file === currentFile;
    return matchesFile && typeof err.line === 'number' && err.line > 0 && err.line <= model.getLineCount();
  });

  const relevantWarnings = (state.lastWarnings || []).filter(warn => {
    const matchesFile = !warn.file || warn.file === currentFile;
    return matchesFile && typeof warn.line === 'number' && warn.line > 0 && warn.line <= model.getLineCount();
  });

  const markers = [
    ...relevantErrors.map((err) => ({
      severity: state.monaco.MarkerSeverity.Error,
      message: err.message,
      startLineNumber: err.line,
      startColumn: 1,
      endLineNumber: err.line,
      endColumn: model.getLineMaxColumn(err.line)
    })),
    ...relevantWarnings.map((warn) => ({
      severity: state.monaco.MarkerSeverity.Warning,
      message: warn.message,
      startLineNumber: warn.line,
      startColumn: 1,
      endLineNumber: warn.line,
      endColumn: model.getLineMaxColumn(warn.line)
    }))
  ];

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

  return {
    pageNumber: bestPage,
    pageOffsetRatio: Math.min(1, Math.max(0, pageOffsetRatio)),
    rawScrollTop: container.scrollTop,
    rawScrollHeight: container.scrollHeight
  };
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
  } else if (pos.rawScrollHeight > 0 && container.scrollHeight > 0) {
    const ratio = pos.rawScrollTop / pos.rawScrollHeight;
    container.scrollTop = Math.max(0, ratio * container.scrollHeight);
  }
}

async function renderPdfDocument(url) {
  currentPdfUrl = url;
  emptyPdfState.style.display = 'none';
  btnDownloadPdf.href = url;

  if (pdfFrame) {
    pdfFrame.classList.add('hidden');
    pdfFrame.src = 'about:blank';
  }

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
    // 1. Fetch fresh PDF binary data avoiding any browser HTTP cache
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status} al caricamento del PDF`);
    const arrayBuffer = await res.arrayBuffer();

    // 2. Cleanly destroy previous PDF.js document instance to release worker memory and pending renders
    if (currentPdfDoc) {
      try {
        await currentPdfDoc.destroy();
      } catch {}
      currentPdfDoc = null;
    }

    const loadingTask = window.pdfjsLib.getDocument({
      data: arrayBuffer,
      cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/',
      cMapPacked: true
    });
    const pdfDoc = await loadingTask.promise;
    currentPdfDoc = pdfDoc;
    await renderPdfPages(pdfDoc, (state.zoomLevel || 100) / 100, savedPos);

    if (savedPos) {
      state.lastPdfPosition = savedPos;
      restorePdfPosition(savedPos);
    }
  } catch (err) {
    console.error('Error rendering PDF with PDF.js:', err);
    container.innerHTML = '';
    pdfFrame.classList.remove('hidden');
    pdfFrame.src = url;
  }
}

async function renderPdfPages(pdfDoc, zoomScale = 1.0, savedPos = null) {
  const container = document.getElementById('pdf-container');
  if (!container) return;

  const numPages = pdfDoc.numPages;
  // 1. Fetch all pages concurrently from PDF.js worker
  const pagePromises = [];
  for (let p = 1; p <= numPages; p++) {
    pagePromises.push(pdfDoc.getPage(p));
  }
  const pages = await Promise.all(pagePromises);

  // 2. Build off-DOM fragment with properly-sized skeleton wrappers
  const fragment = document.createDocumentFragment();
  const dpr = window.devicePixelRatio || 1;
  const pageEntries = [];

  for (let i = 0; i < pages.length; i++) {
    const pageNum = i + 1;
    const page = pages[i];
    const baseViewport = page.getViewport({ scale: 1.0 });
    const viewport = page.getViewport({ scale: zoomScale });

    const pageWrapper = document.createElement('div');
    pageWrapper.className = 'pdf-page-wrapper';
    pageWrapper.dataset.pageNumber = pageNum;
    pageWrapper.dataset.baseWidth = baseViewport.width;
    pageWrapper.dataset.baseHeight = baseViewport.height;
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

    // SyncTeX click overlay for regular canvas text
    const clickOverlay = document.createElement('div');
    clickOverlay.className = 'pdf-page-overlay';
    clickOverlay.title = 'Fai doppio click (o Ctrl+Click) per andare alla riga esatta nel sorgente LaTeX';

    const triggerSyncTeXFromEvent = (e) => {
      const rect = clickOverlay.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;

      // Transform from rendered CSS pixels to PDF points (72 DPI)
      const ptX = (clickX / rect.width) * baseViewport.width;
      const ptY = (clickY / rect.height) * baseViewport.height;

      handlePdfSyncTeX(pageNum, ptX, ptY, e.clientX, e.clientY);
    };

    clickOverlay.addEventListener('dblclick', triggerSyncTeXFromEvent);
    clickOverlay.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey) triggerSyncTeXFromEvent(e);
    });

    // Dedicated layer for hyperlinks
    const annotLayer = document.createElement('div');
    annotLayer.className = 'pdf-annotation-layer';

    pageWrapper.appendChild(canvas);
    pageWrapper.appendChild(clickOverlay);
    pageWrapper.appendChild(annotLayer);
    fragment.appendChild(pageWrapper);

    pageEntries.push({
      pageNum,
      page,
      viewport,
      canvas,
      ctx,
      annotLayer
    });
  }

  // 3. ATOMIC DOM SWAP: All wrappers exist with correct dimensions immediately
  container.replaceChildren(fragment);

  // 4. INSTANT SCROLL RESTORE (0ms delay in same synchronous tick):
  // Set scroll BEFORE browser repaints so user never sees scroll at 0 or page 1!
  if (savedPos) {
    restorePdfPosition(savedPos);
  }

  // 5. Prioritize rendering the visible page first!
  const targetPageNum = (savedPos && savedPos.pageNumber) ? Math.min(savedPos.pageNumber, numPages) : 1;
  const targetEntry = pageEntries.find(e => e.pageNum === targetPageNum) || pageEntries[0];

  if (targetEntry) {
    try {
      await targetEntry.page.render({ canvasContext: targetEntry.ctx, viewport: targetEntry.viewport }).promise;
      await renderPageAnnotations(targetEntry.page, pdfDoc, targetEntry.viewport, targetEntry.annotLayer);
      if (savedPos) restorePdfPosition(savedPos);
    } catch (e) {
      console.warn('Failed rendering priority page:', e);
    }
  }

  // 6. Render all remaining pages
  for (const entry of pageEntries) {
    if (entry === targetEntry) continue;
    try {
      await entry.page.render({ canvasContext: entry.ctx, viewport: entry.viewport }).promise;
      await renderPageAnnotations(entry.page, pdfDoc, entry.viewport, entry.annotLayer);
    } catch (err) {
      console.warn(`Failed rendering page ${entry.pageNum}:`, err);
    }
  }

  if (savedPos) {
    restorePdfPosition(savedPos);
  }
}

// ================= PDF Hyperlinks Support (Links Take Priority Over SyncTeX) =================

// Resolves a destination (named string or explicit array) to { pageNumber, top }
async function resolvePdfDestination(pdfDoc, rawDest) {
  if (!rawDest) return null;

  let destArray = null;
  if (typeof rawDest === 'string') {
    try {
      destArray = await pdfDoc.getDestination(rawDest);
    } catch (e) {
      console.warn('[PDF] Failed getDestination for', rawDest, e);
    }

    // Fallback: destination named like "page.2" or integer
    if (!destArray && rawDest.startsWith('page.')) {
      const pNum = parseInt(rawDest.replace('page.', ''), 10);
      if (!isNaN(pNum) && pNum >= 1 && pNum <= pdfDoc.numPages) {
        return { pageNumber: pNum, top: null };
      }
    }
  } else if (Array.isArray(rawDest)) {
    destArray = rawDest;
  }

  if (!destArray || !Array.isArray(destArray) || destArray.length === 0) {
    return null;
  }

  const pageRef = destArray[0];
  let pageNumber = null;

  if (typeof pageRef === 'number') {
    pageNumber = pageRef + 1; // 0-based page index
  } else if (pageRef && typeof pageRef === 'object') {
    try {
      const pageIndex = await pdfDoc.getPageIndex(pageRef);
      if (typeof pageIndex === 'number' && pageIndex >= 0) {
        pageNumber = pageIndex + 1;
      }
    } catch (e) {
      console.warn('[PDF] Failed getPageIndex for pageRef', pageRef, e);
    }
  }

  if (!pageNumber || pageNumber < 1 || pageNumber > pdfDoc.numPages) {
    return null;
  }

  // Extract explicit vertical coordinate (top) in PDF user units
  // [pageRef, { name: 'XYZ' }, left, top, zoom] -> top is index 3
  // [pageRef, { name: 'FitH' }, top] -> top is index 2
  // [pageRef, { name: 'FitR' }, left, bottom, right, top] -> top is index 5
  let top = null;
  const destTypeObj = destArray[1];
  const destTypeName = (destTypeObj && typeof destTypeObj === 'object') ? destTypeObj.name : (typeof destTypeObj === 'string' ? destTypeObj : '');

  if (destTypeName === 'XYZ') {
    top = destArray[3] != null ? destArray[3] : null;
  } else if (destTypeName === 'FitH' || destTypeName === 'FitBH') {
    top = destArray[2] != null ? destArray[2] : null;
  } else if (destTypeName === 'FitR') {
    top = destArray[5] != null ? destArray[5] : null;
  }

  return { pageNumber, top };
}

// Navigates PDF viewer to specific page and vertical point inside the page
function navigateToPdfDestination(container, target) {
  if (!container || !target || !target.pageNumber) return;

  const targetWrapper = container.querySelector(`.pdf-page-wrapper[data-page-number="${target.pageNumber}"]`);
  if (!targetWrapper) return;

  const baseHeight = parseFloat(targetWrapper.dataset.baseHeight) || 842;
  const pageHeight = targetWrapper.offsetHeight || 842;

  let yInsidePage = 0;
  if (target.top != null && !isNaN(target.top)) {
    // In PDF coordinates (0,0 is bottom-left), distance from top = baseHeight - target.top
    const ptFromTop = Math.max(0, baseHeight - target.top);
    const fractionFromTop = Math.min(1, Math.max(0, ptFromTop / baseHeight));
    yInsidePage = fractionFromTop * pageHeight;
  }

  const containerRect = container.getBoundingClientRect();
  const pageRect = targetWrapper.getBoundingClientRect();
  const pageTopInScroll = (pageRect.top - containerRect.top) + container.scrollTop;
  const targetScrollTop = Math.max(0, pageTopInScroll + yInsidePage - 30); // 30px offset for header clearance

  container.scrollTo({
    top: targetScrollTop,
    behavior: 'smooth'
  });

  // Visual feedback: outline pulse and highlight line
  targetWrapper.classList.remove('pdf-jump-target-active');
  void targetWrapper.offsetWidth; // trigger reflow
  targetWrapper.classList.add('pdf-jump-target-active');
  setTimeout(() => targetWrapper.classList.remove('pdf-jump-target-active'), 1800);

  if (yInsidePage > 0) {
    targetWrapper.querySelectorAll('.pdf-jump-target-line').forEach(el => el.remove());
    const line = document.createElement('div');
    line.className = 'pdf-jump-target-line';
    line.style.top = `${Math.round(yInsidePage)}px`;
    targetWrapper.appendChild(line);
    setTimeout(() => line.remove(), 2000);
  }

  state.lastPdfPosition = {
    pageNumber: target.pageNumber,
    pageOffsetRatio: pageHeight > 0 ? yInsidePage / pageHeight : 0
  };

  showToast(`🔗 Vai a: Pagina ${target.pageNumber}`);
}

// Handles user clicking on a PDF hyperlink
async function handlePdfLinkClick(annot, pdfDoc) {
  const container = document.getElementById('pdf-container');
  if (!container) return;

  // 1. External URL
  const url = annot.url || annot.unsafeUrl;
  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer');
    showToast(`🌐 Link: ${url.length > 35 ? url.substring(0, 32) + '...' : url}`);
    return;
  }

  // 2. Internal destination
  let rawDest = annot.dest;
  if (!rawDest && annot.action) {
    rawDest = annot.action.dest || annot.action;
  }

  if (rawDest) {
    const target = await resolvePdfDestination(pdfDoc, rawDest);
    if (target) {
      navigateToPdfDestination(container, target);
      return;
    }
  }

  showToast('Destinazione del link non trovata', true);
}

// Renders interactive link annotation elements for a page
async function renderPageAnnotations(page, pdfDoc, viewport, layer) {
  try {
    const annotations = await page.getAnnotations({ intent: 'display' });
    if (!annotations || annotations.length === 0) return;

    for (const annot of annotations) {
      const isLink = annot.subtype === 'Link' || annot.annotationType === 1;
      if (!isLink || !annot.rect || annot.rect.length < 4) continue;

      const rect = viewport.convertToViewportRectangle(annot.rect);
      const left = Math.min(rect[0], rect[2]);
      const top = Math.min(rect[1], rect[3]);
      const width = Math.abs(rect[2] - rect[0]);
      const height = Math.abs(rect[3] - rect[1]);

      if (width <= 0 || height <= 0) continue;

      const linkEl = document.createElement('a');
      linkEl.className = 'pdf-link-annotation';
      linkEl.dataset.baseLeft = (left / viewport.scale);
      linkEl.dataset.baseTop = (top / viewport.scale);
      linkEl.dataset.baseWidth = (width / viewport.scale);
      linkEl.dataset.baseHeight = (height / viewport.scale);
      linkEl.style.left = `${Math.round(left)}px`;
      linkEl.style.top = `${Math.round(top)}px`;
      linkEl.style.width = `${Math.round(width)}px`;
      linkEl.style.height = `${Math.round(height)}px`;

      const url = annot.url || annot.unsafeUrl;
      if (url) {
        linkEl.href = url;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.title = `Apri link esterno: ${url}`;
      } else if (annot.dest) {
        const destStr = typeof annot.dest === 'string' ? annot.dest : 'destinazione interna';
        linkEl.title = `Vai a: ${destStr}`;
      }

      // PRIORITY RULE: Links first -> then SyncTeX (prima collegamenti --> poi sync)
      // Stop event propagation on click, dblclick, and mousedown so SyncTeX is never executed on links!
      linkEl.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await handlePdfLinkClick(annot, pdfDoc);
      });

      linkEl.addEventListener('dblclick', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await handlePdfLinkClick(annot, pdfDoc);
      });

      linkEl.addEventListener('mousedown', (e) => {
        e.stopPropagation();
      });

      layer.appendChild(linkEl);
    }
  } catch (err) {
    console.warn('[PDF Annotations] Errore nel caricamento annotazioni:', err);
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
  const currentRoot = findRootForFile(state.currentFile) || state.mainFile;
  const fileParam = currentRoot ? `&file=${encodeURIComponent(currentRoot.replace(/\.tex$/i, '.pdf'))}` : '';
  const url = currentPdfUrl || `/api/pdf/${encodeURIComponent(state.roomName)}?t=${Date.now()}${fileParam}`;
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

async function checkExistingPdf(preferredPdf = null) {
  try {
    const fileParam = preferredPdf ? `?file=${encodeURIComponent(preferredPdf)}` : '';
    const res = await fetch(`/api/pdf/${encodeURIComponent(state.roomName)}${fileParam}`, { method: 'HEAD', cache: 'no-store' });
    if (res.ok) {
      const sep = fileParam ? '&' : '?';
      const url = `/api/pdf/${encodeURIComponent(state.roomName)}${fileParam}${sep}t=${Date.now()}`;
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
    state.zoomLevel = Math.min(300, state.zoomLevel + 15);
    applyPdfZoom();
  });
}

if (btnZoomOut) {
  btnZoomOut.addEventListener('click', () => {
    state.zoomLevel = Math.max(40, state.zoomLevel - 15);
    applyPdfZoom();
  });
}

let pdfZoomDebounceTimer = null;
let isUpdatingResolution = false;

function applyPdfZoom() {
  zoomLabel.textContent = `${state.zoomLevel}%`;
  const scale = state.zoomLevel / 100;
  const container = document.getElementById('pdf-container');

  if (container && currentPdfDoc) {
    const savedPos = getCurrentPdfPosition() || state.lastPdfPosition;

    // 1. INSTANT 0ms visual scale: immediately resize wrappers, canvases, and link annotations
    const wrappers = container.querySelectorAll('.pdf-page-wrapper');
    if (wrappers.length > 0) {
      wrappers.forEach((wrapper) => {
        const baseW = parseFloat(wrapper.dataset.baseWidth) || 595;
        const baseH = parseFloat(wrapper.dataset.baseHeight) || 842;
        const newW = Math.floor(baseW * scale);
        const newH = Math.floor(baseH * scale);

        wrapper.style.width = `${newW}px`;
        wrapper.style.height = `${newH}px`;

        const canvas = wrapper.querySelector('.pdf-canvas');
        if (canvas) {
          canvas.style.width = `${newW}px`;
          canvas.style.height = `${newH}px`;
        }

        const links = wrapper.querySelectorAll('.pdf-link-annotation');
        links.forEach((l) => {
          const bw = parseFloat(l.dataset.baseWidth);
          const bh = parseFloat(l.dataset.baseHeight);
          const bl = parseFloat(l.dataset.baseLeft);
          const bt = parseFloat(l.dataset.baseTop);
          if (!isNaN(bw) && !isNaN(bl)) {
            l.style.left = `${Math.round(bl * scale)}px`;
            l.style.top = `${Math.round(bt * scale)}px`;
            l.style.width = `${Math.round(bw * scale)}px`;
            l.style.height = `${Math.round(bh * scale)}px`;
          }
        });
      });

      // 2. SYNCHRONOUSLY lock scroll position in 0ms tick!
      if (savedPos) {
        state.lastPdfPosition = savedPos;
        restorePdfPosition(savedPos);
      }
    }

    // 3. Debounce background crisp canvas re-rendering (160ms)
    if (pdfZoomDebounceTimer) clearTimeout(pdfZoomDebounceTimer);
    pdfZoomDebounceTimer = setTimeout(() => {
      updatePdfCanvasesResolution(scale, savedPos);
    }, 160);
  } else if (pdfFrame) {
    pdfFrame.style.transform = `scale(${scale})`;
    pdfFrame.style.transformOrigin = 'top center';
    pdfFrame.style.width = `${100 / scale}%`;
    pdfFrame.style.height = `${100 / scale}%`;
  }
}

async function updatePdfCanvasesResolution(zoomScale, savedPos = null) {
  if (!currentPdfDoc || isUpdatingResolution) return;
  const container = document.getElementById('pdf-container');
  if (!container) return;

  const wrappers = container.querySelectorAll('.pdf-page-wrapper');
  if (wrappers.length === 0) return;

  isUpdatingResolution = true;
  const dpr = window.devicePixelRatio || 1;

  try {
    const numPages = currentPdfDoc.numPages;
    const priorityPage = (savedPos && savedPos.pageNumber) ? Math.min(savedPos.pageNumber, numPages) : 1;
    const pageOrder = [];
    if (priorityPage >= 1 && priorityPage <= numPages) pageOrder.push(priorityPage);
    for (let p = 1; p <= numPages; p++) {
      if (p !== priorityPage) pageOrder.push(p);
    }

    for (const pageNum of pageOrder) {
      const wrapper = container.querySelector(`.pdf-page-wrapper[data-page-number="${pageNum}"]`);
      if (!wrapper) continue;
      const canvas = wrapper.querySelector('.pdf-canvas');
      const annotLayer = wrapper.querySelector('.pdf-annotation-layer');
      if (!canvas) continue;

      const page = await currentPdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: zoomScale });

      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      await page.render({ canvasContext: ctx, viewport }).promise;

      if (annotLayer) {
        annotLayer.innerHTML = '';
        await renderPageAnnotations(page, currentPdfDoc, viewport, annotLayer);
      }
    }
  } catch (err) {
    console.warn('Error updating canvas resolution after zoom:', err);
  } finally {
    isUpdatingResolution = false;
    if (savedPos) restorePdfPosition(savedPos);
  }
}

// Ctrl + MouseWheel smooth instant zoom on PDF container
if (pdfContainerElem) {
  pdfContainerElem.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 10 : -10;
      const newZoom = Math.min(300, Math.max(40, state.zoomLevel + delta));
      if (newZoom !== state.zoomLevel) {
        state.zoomLevel = newZoom;
        applyPdfZoom();
      }
    }
  }, { passive: false });
}

btnRefreshPdf.addEventListener('click', () => {
  const currentRoot = findRootForFile(state.currentFile) || state.mainFile;
  const fileParam = currentRoot ? `&file=${encodeURIComponent(currentRoot.replace(/\.tex$/i, '.pdf'))}` : '';
  const url = `/api/pdf/${encodeURIComponent(state.roomName)}?t=${Date.now()}${fileParam}`;
  renderPdfDocument(url);
});

// Sidebar Resizing Dragging
let isSidebarResizing = false;
const sidebarResizer = document.getElementById('sidebar-resizer');
const sidebarElem = document.getElementById('sidebar');

if (sidebarResizer && sidebarElem) {
  sidebarResizer.addEventListener('mousedown', (e) => {
    e.preventDefault();
    isSidebarResizing = true;
    sidebarResizer.classList.add('dragging');
    sidebarElem.classList.add('resizing');
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';
  });

  window.addEventListener('mousemove', (e) => {
    if (!isSidebarResizing) return;
    const minSidebar = 160;
    const maxSidebar = Math.min(600, window.innerWidth - 450);
    const newWidth = Math.max(minSidebar, Math.min(maxSidebar, e.clientX));

    sidebarElem.style.width = `${newWidth}px`;
    sidebarElem.style.minWidth = `${newWidth}px`;
    if (state.editor) state.editor.layout();
  });

  window.addEventListener('mouseup', () => {
    if (isSidebarResizing) {
      isSidebarResizing = false;
      sidebarResizer.classList.remove('dragging');
      sidebarElem.classList.remove('resizing');
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      if (state.editor) state.editor.layout();
    }
  });

  // Double click resets to default 230px
  sidebarResizer.addEventListener('dblclick', () => {
    sidebarElem.style.width = '230px';
    sidebarElem.style.minWidth = '230px';
    if (state.editor) state.editor.layout();
    showToast('Larghezza albero file ripristinata (230px)');
  });
}

// Editor <-> PDF Resizer Dragging
let isResizing = false;
resizer.addEventListener('mousedown', () => {
  isResizing = true;
  resizer.classList.add('dragging');
});

window.addEventListener('mousemove', (e) => {
  if (!isResizing) return;
  const containerWidth = document.querySelector('.workspace').offsetWidth;
  const sidebarWidth = document.getElementById('sidebar')?.offsetWidth || 0;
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

// Interactive Terminal & Error Management Controls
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
    state.lastErrors = [];
    state.lastWarnings = [];
    updateRawLogsCount();
    clearMonacoErrors();
    renderDiagnosticSummary(true, 0, 0);
    renderErrorCards();
    const termStatus = document.getElementById('terminal-status-badge');
    const termDot = document.getElementById('terminal-dot');
    if (termStatus) {
      termStatus.className = 'terminal-status-tag';
      termStatus.textContent = 'Pronto';
    }
    if (termDot) termDot.className = 'terminal-dot green';
    compileErrorBadge.className = 'error-badge success';
    compileErrorBadge.textContent = '0';
    logsBadge.className = 'tab-badge';
    logsBadge.textContent = '0';
    showToast('Terminale pulito');
  });
}

// Close terminal button - explicitly dismisses the terminal and returns to PDF
const btnCloseTerminal = document.getElementById('btn-close-terminal');
if (btnCloseTerminal) {
  btnCloseTerminal.addEventListener('click', () => {
    switchPreviewTab('pdf-view');
    showToast('Tornato all\'anteprima PDF');
  });
}

// Log Filters (Tutti, Errori, Avvisi)
function setLogFilter(filterName) {
  state.activeLogFilter = filterName;
  const filterBtns = [
    { id: 'btn-filter-all', name: 'all' },
    { id: 'btn-filter-errors', name: 'errors' },
    { id: 'btn-filter-warnings', name: 'warnings' }
  ];
  filterBtns.forEach(f => {
    const btn = document.getElementById(f.id);
    if (btn) btn.classList.toggle('active-filter', f.name === filterName);
  });
  renderErrorCards();
}

const btnFilterAll = document.getElementById('btn-filter-all');
const btnFilterErrors = document.getElementById('btn-filter-errors');
const btnFilterWarnings = document.getElementById('btn-filter-warnings');
if (btnFilterAll) btnFilterAll.addEventListener('click', () => setLogFilter('all'));
if (btnFilterErrors) btnFilterErrors.addEventListener('click', () => setLogFilter('errors'));
if (btnFilterWarnings) btnFilterWarnings.addEventListener('click', () => setLogFilter('warnings'));

// Collapsible & Closable Raw Console
function updateRawLogsCount() {
  const meta = document.getElementById('raw-log-lines-count');
  if (meta && rawLogContent) {
    const text = rawLogContent.textContent || '';
    const lineCount = text ? text.split('\n').length : 0;
    meta.textContent = `(${lineCount} righe)`;
  }
}

const btnToggleRawLogs = document.getElementById('btn-toggle-raw-logs');
const rawLogsBox = document.getElementById('raw-logs-box');
const rawLogsToggleIcon = document.getElementById('raw-logs-toggle-icon');
const rawLogsToggleLabel = document.getElementById('raw-logs-toggle-label');

if (btnToggleRawLogs && rawLogsBox) {
  btnToggleRawLogs.addEventListener('click', () => {
    state.rawLogsCollapsed = !state.rawLogsCollapsed;
    rawLogsBox.classList.toggle('collapsed', state.rawLogsCollapsed);
    if (rawLogsToggleIcon) rawLogsToggleIcon.textContent = state.rawLogsCollapsed ? '⏶' : '⏷';
    if (rawLogsToggleLabel) rawLogsToggleLabel.textContent = state.rawLogsCollapsed ? 'Espandi' : 'Riduci';
  });
}

const btnCloseRawLogs = document.getElementById('btn-close-raw-logs');
const reopenRawBar = document.getElementById('reopen-raw-logs-bar');
const btnReopenRawLogs = document.getElementById('btn-reopen-raw-logs');

if (btnCloseRawLogs && rawLogsBox && reopenRawBar) {
  btnCloseRawLogs.addEventListener('click', () => {
    rawLogsBox.classList.add('hidden');
    reopenRawBar.classList.remove('hidden');
    showToast('Output console grezzo nascosto. Puoi riaprirlo in basso.');
  });
}

if (btnReopenRawLogs && rawLogsBox && reopenRawBar) {
  btnReopenRawLogs.addEventListener('click', () => {
    rawLogsBox.classList.remove('hidden');
    reopenRawBar.classList.add('hidden');
  });
}

// Global shortcut Ctrl+\ to toggle between PDF preview and Output Terminal, and Esc to close terminal
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
    e.preventDefault();
    const activeTab = document.querySelector('.p-tab.active');
    const isPdf = activeTab && activeTab.dataset.view === 'pdf-view';
    switchPreviewTab(isPdf ? 'logs-view' : 'pdf-view');
    return;
  }

  // Esc key closes the logs/terminal view and returns to the PDF preview
  if (e.key === 'Escape') {
    const activeTab = document.querySelector('.p-tab.active');
    if (activeTab && activeTab.dataset.view === 'logs-view') {
      switchPreviewTab('pdf-view');
      showToast('Tornato all\'anteprima PDF');
    }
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
      createFolder(folderName);
    }
  });
}

// File Management: Upload Files
if (btnUploadFile && hiddenFileInput) {
  btnUploadFile.addEventListener('click', () => hiddenFileInput.click());

  hiddenFileInput.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of files) {
      const rel = file.webkitRelativePath || file.name;
      await uploadProjectFile(rel, file);
    }
    hiddenFileInput.value = '';
    renderFileTree();
    showToast(`📄 File caricati con successo.`);
  });
}

// File Management: Upload Entire Folder
if (btnUploadFolder && hiddenFolderInput) {
  btnUploadFolder.addEventListener('click', () => hiddenFolderInput.click());

  hiddenFolderInput.addEventListener('change', async (e) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    for (const file of files) {
      const rel = file.webkitRelativePath || file.name;
      const parts = rel.replace(/\\/g, '/').split('/');
      for (let i = 1; i < parts.length; i++) {
        state.expandedFolders.add(parts.slice(0, i).join('/'));
      }
      await uploadProjectFile(rel, file);
    }
    hiddenFolderInput.value = '';
    renderFileTree();
    showToast(`📁 Cartella caricata con successo!`);
  });
}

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

// Universal Clipboard Copy with legacy execCommand fallback (works in insecure HTTP LAN contexts)
async function copyTextToClipboard(text, btnElement, label = 'Link') {
  if (!text) return;
  let copied = false;
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {}
  }

  if (!copied) {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      textArea.setAttribute('readonly', '');
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      copied = document.execCommand('copy');
      textArea.remove();
    } catch (err) {
      console.warn('Fallback copy failed:', err);
    }
  }

  if (copied) {
    if (btnElement) {
      const span = btnElement.querySelector('span');
      const orig = span ? span.textContent : btnElement.textContent;
      if (span) {
        span.textContent = 'Copiato! ✓';
      } else {
        btnElement.textContent = 'Copiato! ✓';
      }
      setTimeout(() => {
        if (span) {
          span.textContent = orig;
        } else {
          btnElement.textContent = orig;
        }
      }, 1500);
    }
    showToast(`${label} copiato negli appunti! 📋`);
  } else {
    showToast('Impossibile copiare negli appunti automaticamente. Seleziona il testo.', true);
  }
}

// Share Modal Controller
async function openShareModal() {
  if (!shareModal) return;
  shareModal.classList.remove('hidden');

  const roomBadge = document.getElementById('share-room-badge');
  if (roomBadge) {
    roomBadge.textContent = `stanza: ${state.roomName}`;
  }

  const directInput = document.getElementById('share-direct-link');
  const tailscaleInput = document.getElementById('share-tailscale-link');
  const lanInput = document.getElementById('share-lan-link');
  const cliCmd = document.getElementById('share-cli-cmd');
  const tailscaleStatus = document.getElementById('share-tailscale-status');
  const tailscaleHint = document.getElementById('share-tailscale-hint');
  const lanStatus = document.getElementById('share-lan-status');
  const btnCopyTailscale = document.getElementById('btn-copy-tailscale');

  const currentRoom = encodeURIComponent(state.roomName);
  const directUrl = `${window.location.origin}${window.location.pathname}?room=${currentRoom}`;
  if (directInput) directInput.value = directUrl;

  try {
    const res = await fetch('/api/network-info');
    const net = await res.json();

    if (net.tailscaleUrl) {
      if (tailscaleInput) {
        tailscaleInput.value = `${net.tailscaleUrl}/?room=${currentRoom}`;
        tailscaleInput.disabled = false;
        tailscaleInput.classList.remove('is-disabled');
      }
      if (tailscaleStatus) {
        tailscaleStatus.textContent = 'Attivo';
        tailscaleStatus.className = 'share-status-tag tag-active';
      }
      if (tailscaleHint) {
        tailscaleHint.textContent = `Tailscale IP: ${net.tailscaleIp} — Accessibile da ovunque via Tailscale.`;
      }
      if (btnCopyTailscale) {
        btnCopyTailscale.disabled = false;
        btnCopyTailscale.title = 'Copia link Tailscale';
      }
      if (cliCmd) {
        cliCmd.textContent = `texsync-daemon --server ws://${net.tailscaleIp}:${net.port} --room "${state.roomName}"`;
      }
    } else {
      if (tailscaleInput) {
        tailscaleInput.value = 'Tailscale non attivo su questa macchina host';
        tailscaleInput.disabled = true;
        tailscaleInput.classList.add('is-disabled');
      }
      if (tailscaleStatus) {
        tailscaleStatus.textContent = 'Non attivo';
        tailscaleStatus.className = 'share-status-tag tag-inactive';
      }
      if (tailscaleHint) {
        tailscaleHint.textContent = 'Avvia Tailscale se desideri condividere fuori dalla LAN locale senza configurare il router.';
      }
      if (btnCopyTailscale) {
        btnCopyTailscale.disabled = true;
        btnCopyTailscale.title = 'Tailscale non attivo';
      }
    }

    if (net.lanUrl) {
      if (lanInput) lanInput.value = `${net.lanUrl}/?room=${currentRoom}`;
      if (lanStatus) {
        lanStatus.textContent = net.lanIp ? `IP: ${net.lanIp}` : 'LAN';
        lanStatus.className = 'share-status-tag tag-lan';
      }
      if (!net.tailscaleUrl && cliCmd) {
        cliCmd.textContent = `texsync-daemon --server ws://${net.lanIp}:${net.port} --room "${state.roomName}"`;
      }
    } else {
      const fallbackLan = `http://localhost:${net.port}/?room=${currentRoom}`;
      if (lanInput) lanInput.value = fallbackLan;
      if (!net.tailscaleUrl && cliCmd) {
        cliCmd.textContent = `texsync-daemon --server ws://localhost:${net.port} --room "${state.roomName}"`;
      }
    }
  } catch (err) {
    if (lanInput) lanInput.value = directUrl;
    if (tailscaleInput) {
      tailscaleInput.value = 'Informazioni di rete non disponibili';
      tailscaleInput.disabled = true;
    }
    if (cliCmd) {
      cliCmd.textContent = `texsync-daemon --server ws://${window.location.host} --room "${state.roomName}"`;
    }
  }
}

function closeShareModal() {
  if (shareModal) shareModal.classList.add('hidden');
}

if (btnShare) {
  btnShare.addEventListener('click', () => openShareModal());
}

if (drawerBtnShare) {
  drawerBtnShare.addEventListener('click', () => {
    closeDrawer();
    openShareModal();
  });
}

if (btnCloseModal) {
  btnCloseModal.addEventListener('click', () => closeShareModal());
}

if (shareModal) {
  shareModal.addEventListener('click', (e) => {
    if (e.target === shareModal) closeShareModal();
  });
}

// Copy Action Buttons
const btnCopyDirect = document.getElementById('btn-copy-direct');
if (btnCopyDirect) {
  btnCopyDirect.addEventListener('click', (e) => {
    const input = document.getElementById('share-direct-link');
    copyTextToClipboard(input?.value, e.currentTarget, 'Link Diretto');
  });
}

const btnCopyLan = document.getElementById('btn-copy-lan');
if (btnCopyLan) {
  btnCopyLan.addEventListener('click', (e) => {
    const input = document.getElementById('share-lan-link');
    copyTextToClipboard(input?.value, e.currentTarget, 'Link Wi-Fi LAN');
  });
}

const btnCopyTailscale = document.getElementById('btn-copy-tailscale');
if (btnCopyTailscale) {
  btnCopyTailscale.addEventListener('click', (e) => {
    const input = document.getElementById('share-tailscale-link');
    if (input && !input.disabled) {
      copyTextToClipboard(input.value, e.currentTarget, 'Link Tailscale VPN');
    }
  });
}

const btnCopyCli = document.getElementById('btn-copy-cli');
if (btnCopyCli) {
  btnCopyCli.addEventListener('click', (e) => {
    const cmd = document.getElementById('share-cli-cmd');
    copyTextToClipboard(cmd?.textContent, e.currentTarget, 'Comando Daemon CLI');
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
  if (drawerEditorFontSize) drawerEditorFontSize.value = String(state.editorFontSize);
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
  if (state.editor && !state.monacoBinding) {
    const available = Array.from(state.filesMap.keys()).filter((k) => k.endsWith('.tex'));
    if (available.length > 0 && !state.filesMap.has(state.currentFile)) {
      state.currentFile = available[0];
      if (currentOpenFile) currentOpenFile.textContent = state.currentFile;
    }
    loadFileIntoEditor(state.currentFile);
  }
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
  element.addEventListener('drop', async (e) => {
    if (e.dataTransfer && e.dataTransfer.types.includes('application/x-texsync-file')) return;
    e.preventDefault();
    e.stopPropagation();
    element.style.outline = 'none';

    // If an image is dropped onto the Monaco editor, insert LaTeX figure snippet
    if (element.id === 'monaco-container') {
      const files = e.dataTransfer?.files;
      if (files && files.length > 0) {
        for (const file of files) {
          if ((file.type && file.type.startsWith('image/')) || /\.(png|jpe?g|gif|svg|webp|bmp)$/i.test(file.name || '')) {
            handlePastedImage(file);
            return;
          }
        }
      }
    }

    // Generic file / folder drop
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      for (const it of e.dataTransfer.items) {
        const entry = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
        if (entry) {
          await traverseFileTree(entry, '');
        } else {
          const file = it.getAsFile ? it.getAsFile() : null;
          if (file) await uploadProjectFile(file.name, file);
        }
      }
      renderFileTree();
    } else if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      for (const file of e.dataTransfer.files) {
        const rel = file.webkitRelativePath || file.name;
        await uploadProjectFile(rel, file);
      }
      renderFileTree();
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
    if (document.querySelector('.workspace')?.classList.contains('workspace-pdf-only')) {
      togglePdfOnly(false);
    }
  } else if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    togglePdfOnly();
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
  const sbResizer = document.getElementById('sidebar-resizer');
  if (!sb) return;
  const isMobile = window.innerWidth <= 768;

  if (isMobile) {
    const isCurrentlyOpen = sb.classList.contains('mobile-open');
    const shouldOpen = forceState !== undefined ? forceState : !isCurrentlyOpen;
    if (shouldOpen) {
      sb.classList.add('mobile-open');
      sb.classList.remove('collapsed');
      if (sbResizer) sbResizer.style.display = 'none';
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
      if (sbResizer) sbResizer.style.display = 'none';
      if (btnExpandSidebar) btnExpandSidebar.classList.remove('hidden');
      if (btnTabSoloPdf) btnTabSoloPdf.classList.remove('hidden');
      if (btnSidebarToggleTool) btnSidebarToggleTool.classList.remove('active-toggle');
    } else {
      sb.classList.remove('collapsed');
      if (sbResizer) sbResizer.style.display = 'block';
      if (btnExpandSidebar) btnExpandSidebar.classList.add('hidden');
      if (!document.querySelector('.workspace')?.classList.contains('workspace-pdf-only')) {
        if (btnTabSoloPdf) btnTabSoloPdf.classList.add('hidden');
      }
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

// ================= Solo PDF Mode (Fullscreen / Hide Editor) =================
function togglePdfOnly(forceState) {
  const workspace = document.querySelector('.workspace');
  const pPanel = document.getElementById('preview-panel');
  const btnFullscreenPdf = document.getElementById('btn-fullscreen-pdf');
  const btnEditorOnlyPdf = document.getElementById('btn-editor-only-pdf');
  if (!workspace) return;

  const isCurrentlyPdfOnly = workspace.classList.contains('workspace-pdf-only');
  const shouldBePdfOnly = forceState !== undefined ? forceState : !isCurrentlyPdfOnly;

  if (shouldBePdfOnly) {
    workspace.classList.add('workspace-pdf-only');
    if (pPanel) {
      pPanel.classList.remove('collapsed');
      pPanel.style.width = '100%';
    }
    const res = document.getElementById('resizer');
    if (res) res.style.display = 'none';
    const sbRes = document.getElementById('sidebar-resizer');
    if (sbRes) sbRes.style.display = 'none';
    if (btnExpandPreview) btnExpandPreview.classList.add('hidden');

    // Both tabs visible on the left edge: File and Riapri Editor
    if (btnExpandSidebar) btnExpandSidebar.classList.remove('hidden');
    if (btnTabSoloPdf) {
      btnTabSoloPdf.classList.remove('hidden');
      btnTabSoloPdf.classList.add('active-mode');
      btnTabSoloPdf.title = 'Riapri l\'Editor di codice (Esc / Ctrl+Alt+P)';
      btnTabSoloPdf.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="16 18 22 12 16 6"></polyline>
          <polyline points="8 6 2 12 8 18"></polyline>
        </svg>
        <span>Riapri Editor</span>
      `;
    }

    if (btnFullscreenPdf) {
      btnFullscreenPdf.classList.add('active');
      btnFullscreenPdf.title = 'Ripristina editor (Esc / Ctrl+Alt+P)';
      btnFullscreenPdf.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="4 14 10 14 10 20"></polyline>
          <polyline points="20 10 14 10 14 4"></polyline>
          <line x1="14" y1="10" x2="21" y2="3"></line>
          <line x1="3" y1="21" x2="10" y2="14"></line>
        </svg>
      `;
    }
    if (btnEditorOnlyPdf) {
      btnEditorOnlyPdf.classList.add('active');
    }
    showToast('Modalità Solo PDF attiva (Premi Esc per ripristinare)');
  } else {
    workspace.classList.remove('workspace-pdf-only');
    const res = document.getElementById('resizer');
    if (res) res.style.display = 'block';
    const sbRes = document.getElementById('sidebar-resizer');
    const sb = document.getElementById('sidebar');
    const isSbCollapsed = sb && sb.classList.contains('collapsed');

    if (sbRes && !isSbCollapsed) {
      sbRes.style.display = 'block';
    }
    if (pPanel) {
      pPanel.style.width = '50%';
    }
    if (editorSection) {
      editorSection.style.flex = '1';
      editorSection.style.width = '';
    }

    if (btnTabSoloPdf) {
      btnTabSoloPdf.classList.remove('active-mode');
      btnTabSoloPdf.title = 'Chiudi anche l\'Editor e mostra solo il PDF (Ctrl+Alt+P)';
      btnTabSoloPdf.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
          <polyline points="14 2 14 8 20 8"></polyline>
        </svg>
        <span>Solo PDF</span>
      `;
      if (!isSbCollapsed) {
        btnTabSoloPdf.classList.add('hidden');
      }
    }

    if (!isSbCollapsed && btnExpandSidebar) {
      btnExpandSidebar.classList.add('hidden');
    }

    if (btnFullscreenPdf) {
      btnFullscreenPdf.classList.remove('active');
      btnFullscreenPdf.title = 'Mostra solo il PDF (Schermo intero / Nascondi editor)';
      btnFullscreenPdf.innerHTML = `
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="15 3 21 3 21 9"></polyline>
          <polyline points="9 21 3 21 3 15"></polyline>
          <line x1="21" y1="3" x2="14" y2="10"></line>
          <line x1="3" y1="21" x2="10" y2="14"></line>
        </svg>
      `;
    }
    if (btnEditorOnlyPdf) {
      btnEditorOnlyPdf.classList.remove('active');
    }

    setTimeout(() => {
      state.editor?.layout();
    }, 40);
    showToast('Vista editor ripristinata');
  }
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

const btnFullscreenPdf = document.getElementById('btn-fullscreen-pdf');
if (btnFullscreenPdf) {
  btnFullscreenPdf.addEventListener('click', () => {
    togglePdfOnly();
  });
}

const btnEditorOnlyPdf = document.getElementById('btn-editor-only-pdf');
if (btnEditorOnlyPdf) {
  btnEditorOnlyPdf.addEventListener('click', () => {
    togglePdfOnly();
  });
}

if (btnTabSoloPdf) {
  btnTabSoloPdf.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePdfOnly();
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
  if (state.editor) {
    state.editor.layout();
    renderRemoteCursors();
  }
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

if (drawerEditorFontSize) {
  drawerEditorFontSize.value = String(state.editorFontSize);
  drawerEditorFontSize.addEventListener('change', (e) => {
    const newSize = parseInt(e.target.value, 10) || 14;
    state.editorFontSize = newSize;
    if (state.editor) {
      state.editor.updateOptions({ fontSize: newSize });
      state.editor.layout();
      renderRemoteCursors();
    }
    try {
      localStorage.setItem('texsync_editor_font_size', String(newSize));
    } catch (err) {
      console.warn('[Settings] localStorage non disponibile:', err);
    }
    showToast(`Dimensione testo editor impostata a ${newSize}px`);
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

// ================= LaTeX Snippet Library Controller =================
const snippetLibraryState = {
  activeCategory: 'all',
  searchQuery: ''
};

const snippetsModal = document.getElementById('snippets-modal');
const btnOpenSnippets = document.getElementById('btn-open-snippets');
const drawerBtnSnippets = document.getElementById('drawer-btn-snippets');
const btnCloseSnippets = document.getElementById('btn-close-snippets');
const snippetsSearchInput = document.getElementById('snippets-search-input');
const snippetsSearchClear = document.getElementById('snippets-search-clear');
const snippetsCategoriesList = document.getElementById('snippets-categories-list');
const snippetsCardsGrid = document.getElementById('snippets-cards-grid');
const snippetsEmptyState = document.getElementById('snippets-empty-state');
const snippetsBadgeCount = document.getElementById('snippets-badge-count');
const snippetsResultsCounter = document.getElementById('snippets-results-counter');

function openSnippetsModal(initialCategory = null) {
  if (initialCategory) {
    snippetLibraryState.activeCategory = initialCategory;
  }
  if (!snippetsModal) return;
  snippetsModal.classList.remove('hidden');

  if (snippetsBadgeCount) {
    snippetsBadgeCount.textContent = `${LATEX_SNIPPETS_CATALOG.length} snippet`;
  }

  renderSnippetCategories();
  renderSnippetCards();

  setTimeout(() => {
    if (snippetsSearchInput) {
      snippetsSearchInput.focus();
      snippetsSearchInput.select();
    }
  }, 60);
}

function closeSnippetsModal() {
  if (!snippetsModal) return;
  snippetsModal.classList.add('hidden');
  if (state.editor) {
    state.editor.focus();
  }
}

function renderSnippetCategories() {
  if (!snippetsCategoriesList) return;
  const favCount = getFavoriteSnippetIds().length;

  snippetsCategoriesList.innerHTML = SNIPPET_CATEGORIES.map((cat) => {
    let count = 0;
    if (cat.id === 'all') {
      count = LATEX_SNIPPETS_CATALOG.length;
    } else if (cat.id === 'favorites') {
      count = favCount;
    } else {
      count = LATEX_SNIPPETS_CATALOG.filter(s => s.category === cat.id).length;
    }

    const isActive = snippetLibraryState.activeCategory === cat.id;
    return `
      <button class="snippet-cat-pill ${isActive ? 'active' : ''}" data-cat="${cat.id}">
        <span>${cat.icon}</span>
        <span>${cat.label}</span>
        <span class="snippet-cat-count">${count}</span>
      </button>
    `;
  }).join('');

  snippetsCategoriesList.querySelectorAll('.snippet-cat-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      snippetLibraryState.activeCategory = btn.dataset.cat;
      renderSnippetCategories();
      renderSnippetCards();
    });
  });
}

function renderSnippetCards() {
  if (!snippetsCardsGrid) return;
  const favIds = new Set(getFavoriteSnippetIds());
  const query = (snippetLibraryState.searchQuery || '').trim().toLowerCase();

  const filtered = LATEX_SNIPPETS_CATALOG.filter((item) => {
    // Category filter
    if (snippetLibraryState.activeCategory === 'favorites') {
      if (!favIds.has(item.id)) return false;
    } else if (snippetLibraryState.activeCategory !== 'all') {
      if (item.category !== snippetLibraryState.activeCategory) return false;
    }

    // Search filter
    if (query) {
      const targetStr = `${item.label} ${item.description} ${item.filterText || ''} ${item.package || ''} ${item.insertText}`.toLowerCase();
      if (!targetStr.includes(query)) return false;
    }

    return true;
  });

  if (snippetsResultsCounter) {
    snippetsResultsCounter.textContent = `Mostrati ${filtered.length} di ${LATEX_SNIPPETS_CATALOG.length} snippet`;
  }

  if (filtered.length === 0) {
    snippetsCardsGrid.innerHTML = '';
    if (snippetsEmptyState) snippetsEmptyState.classList.remove('hidden');
    return;
  }

  if (snippetsEmptyState) snippetsEmptyState.classList.add('hidden');

  snippetsCardsGrid.innerHTML = filtered.map((item) => {
    const isFav = favIds.has(item.id);
    const previewHtml = formatSnippetPreviewHtml(item.insertText);

    return `
      <div class="snippet-card" data-snippet-id="${item.id}">
        <div class="snippet-card-top">
          <div class="snippet-card-header-left">
            <span class="snippet-card-title">${escapeHtml(item.label)}</span>
            <span class="snippet-cat-badge" data-cat="${item.category}">${escapeHtml(item.categoryLabel || item.category)}</span>
            ${item.package ? `<span class="snippet-pkg-tag" title="Pacchetto LaTeX richiesto: \\usepackage{${escapeHtml(item.package)}}">\\usepackage{${escapeHtml(item.package)}}</span>` : ''}
          </div>
          <button class="snippet-fav-btn ${isFav ? 'is-favorite' : ''}" data-id="${item.id}" title="${isFav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}">
            ${isFav ? '★' : '☆'}
          </button>
        </div>
        <div class="snippet-desc">${escapeHtml(item.description)}</div>
        <pre class="snippet-code-box"><code>${previewHtml}</code></pre>
        <div class="snippet-card-actions">
          <button class="btn-snippet-copy" data-id="${item.id}" title="Copia codice snippet negli appunti">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            <span>Copia</span>
          </button>
          <button class="btn-snippet-insert" data-id="${item.id}" title="Inserisci direttamente nel file aperto nell'editor">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="9 18 15 12 9 6"></polyline></svg>
            <span>Inserisci nell'Editor</span>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach event handlers to card action buttons
  snippetsCardsGrid.querySelectorAll('.btn-snippet-insert').forEach((btn) => {
    btn.addEventListener('click', () => {
      const snip = LATEX_SNIPPETS_CATALOG.find(s => s.id === btn.dataset.id);
      if (snip) insertSnippetIntoMonaco(snip);
    });
  });

  snippetsCardsGrid.querySelectorAll('.btn-snippet-copy').forEach((btn) => {
    btn.addEventListener('click', () => {
      const snip = LATEX_SNIPPETS_CATALOG.find(s => s.id === btn.dataset.id);
      if (snip) copySnippetToClipboard(snip, btn);
    });
  });

  snippetsCardsGrid.querySelectorAll('.snippet-fav-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      const isNowFav = toggleFavoriteSnippetId(id);
      btn.classList.toggle('is-favorite', isNowFav);
      btn.textContent = isNowFav ? '★' : '☆';
      btn.title = isNowFav ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti';
      renderSnippetCategories();
      if (snippetLibraryState.activeCategory === 'favorites' && !isNowFav) {
        renderSnippetCards();
      }
    });
  });
}

function insertSnippetIntoMonaco(snippet) {
  if (!state.editor) {
    showToast('Nessun file aperto nell\'editor', 'warning');
    return;
  }

  state.editor.focus();

  try {
    const contrib = state.editor.getContribution('snippetController2');
    if (contrib && typeof contrib.insert === 'function') {
      contrib.insert(snippet.insertText);
    } else {
      const cleaned = cleanSnippetText(snippet.insertText);
      const selection = state.editor.getSelection();
      state.editor.executeEdits('snippet-insert', [{
        range: selection,
        text: cleaned,
        forceMoveMarkers: true
      }]);
    }
  } catch (err) {
    console.warn('Fallback snippet insert:', err);
    const cleaned = cleanSnippetText(snippet.insertText);
    const selection = state.editor.getSelection();
    state.editor.executeEdits('snippet-insert', [{
      range: selection,
      text: cleaned,
      forceMoveMarkers: true
    }]);
  }

  closeSnippetsModal();
  showToast(`Snippet "${snippet.label}" inserito nell'editor!`);
}

function copySnippetToClipboard(snippet, btnElement) {
  const cleaned = cleanSnippetText(snippet.insertText);
  navigator.clipboard.writeText(cleaned).then(() => {
    if (btnElement) {
      const span = btnElement.querySelector('span');
      if (span) span.textContent = 'Copiato! ✓';
      btnElement.classList.add('copied');
      setTimeout(() => {
        if (span) span.textContent = 'Copia';
        btnElement.classList.remove('copied');
      }, 1600);
    }
    showToast(`Snippet "${snippet.label}" copiato negli appunti!`);
  }).catch((err) => {
    console.error('Clipboard error:', err);
    showToast('Impossibile copiare negli appunti', 'error');
  });
}

// Snippets Event Wiring
if (btnOpenSnippets) {
  btnOpenSnippets.addEventListener('click', () => openSnippetsModal());
}

if (drawerBtnSnippets) {
  drawerBtnSnippets.addEventListener('click', () => {
    closeDrawer();
    openSnippetsModal();
  });
}

if (btnCloseSnippets) {
  btnCloseSnippets.addEventListener('click', () => closeSnippetsModal());
}

if (snippetsModal) {
  snippetsModal.addEventListener('click', (e) => {
    if (e.target === snippetsModal) {
      closeSnippetsModal();
    }
  });
}

if (snippetsSearchInput) {
  snippetsSearchInput.addEventListener('input', (e) => {
    snippetLibraryState.searchQuery = e.target.value;
    if (snippetsSearchClear) {
      snippetsSearchClear.classList.toggle('hidden', !e.target.value);
    }
    renderSnippetCards();
  });
  snippetsSearchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSnippetsModal();
    }
  });
}

if (snippetsSearchClear) {
  snippetsSearchClear.addEventListener('click', () => {
    if (snippetsSearchInput) {
      snippetsSearchInput.value = '';
      snippetLibraryState.searchQuery = '';
      snippetsSearchClear.classList.add('hidden');
      snippetsSearchInput.focus();
      renderSnippetCards();
    }
  });
}

// Window Global Shortcut: Ctrl+Shift+F, F2, Ctrl+Alt+S & Esc
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'F' || e.key === 'f')) {
    e.preventDefault();
    openGlobalSearchModal();
  } else if (e.key === 'F2' || ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === 's' || e.key === 'S'))) {
    e.preventDefault();
    if (snippetsModal && !snippetsModal.classList.contains('hidden')) {
      closeSnippetsModal();
    } else {
      openSnippetsModal();
    }
  } else if (e.key === 'Escape') {
    const searchModal = document.getElementById('global-search-modal');
    if (searchModal && !searchModal.classList.contains('hidden')) {
      closeGlobalSearchModal();
    }
    const histModal = document.getElementById('history-modal');
    if (histModal && !histModal.classList.contains('hidden')) {
      closeHistoryModal();
    }
    const snipModal = document.getElementById('snippets-modal');
    if (snipModal && !snipModal.classList.contains('hidden')) {
      closeSnippetsModal();
    }
    const shModal = document.getElementById('share-modal');
    if (shModal && !shModal.classList.contains('hidden')) {
      closeShareModal();
    }
  }
});

// Start Everything
initMonaco();
connectRelay();
populateMainDocSelects();
renderFileTree();



