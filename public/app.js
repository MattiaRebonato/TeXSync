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
  expandedFolders: new Set(['sections', 'figures', 'chapters']),
  peerDecorations: new Map(),
  errorDecorations: [],
  mathPreviewEnabled: true,
  vimEnabled: localStorage.getItem('texsync_vim_mode') === 'true',
  vimMode: null
};

function getRandomColor() {
  const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#e11d48'];
  return colors[Math.floor(Math.random() * colors.length)];
}

// DOM Elements
const projectTitle = document.getElementById('project-title');
const syncIndicator = document.getElementById('sync-indicator');
const selectMainDoc = document.getElementById('select-main-doc');
const selectTopbarCompiler = document.getElementById('select-topbar-compiler');
const btnRecompile = document.getElementById('btn-recompile');
const compileErrorBadge = document.getElementById('compile-error-badge');
const chkAutocompile = document.getElementById('chk-autocompile');
const collaboratorAvatars = document.getElementById('collaborator-avatars');
const btnShare = document.getElementById('btn-share');
const btnDownloadPdf = document.getElementById('btn-download-pdf');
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
const btnCollapsePreview = document.getElementById('btn-collapse-preview');
const btnExpandPreview = document.getElementById('btn-expand-preview');
const resizer = document.getElementById('resizer');
const editorSection = document.getElementById('editor-section');
const previewPanel = document.getElementById('preview-panel');
const shareModal = document.getElementById('share-modal');
const btnCloseModal = document.getElementById('btn-close-modal');

// Shortcuts & Formula Preview DOM Elements
const btnShortcuts = document.getElementById('btn-shortcuts');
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
projectTitle.textContent = state.roomName;
btnDownloadPdf.href = `/api/pdf/${encodeURIComponent(state.roomName)}`;

projectTitle.addEventListener('blur', () => {
  const newName = projectTitle.textContent.trim();
  if (newName && newName !== state.roomName) {
    window.location.search = `?room=${encodeURIComponent(newName)}`;
  }
});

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
      return `<svg class="tree-icon icon-img" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
    case 'pdf':
      return `<svg class="tree-icon icon-pdf" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><text x="7" y="18" font-size="7" font-weight="bold" fill="currentColor">PDF</text></svg>`;
    default:
      return `<svg class="tree-icon icon-txt" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`;
  }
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

    // 8. Ctrl+Shift+F: Frazione \frac{a}{b}
    state.editor.addCommand(window.monaco.KeyMod.CtrlCmd | window.monaco.KeyMod.Shift | window.monaco.KeyCode.KeyF, () => {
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
        folderDiv.className = 'tree-node';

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

        row.querySelector('.tree-action-btn:not(.danger)').addEventListener('click', (e) => {
          e.stopPropagation();
          const fileName = prompt(`Nuovo file in "${item.name}/" (es. intro.tex):`, 'nuovo_file.tex');
          if (fileName) {
            const clean = `${item.path}/${fileName.trim().replace(/^\/+/, '')}`;
            createFile(clean);
          }
        });

        row.querySelector('.tree-action-btn.danger').addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`Eliminare la cartella "${item.name}" e tutti i suoi file?`)) {
            state.doc.transact(() => {
              for (const key of state.filesMap.keys()) {
                if (key.startsWith(item.path + '/') || key === item.path) {
                  state.filesMap.delete(key);
                }
              }
            }, 'web-ui');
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
        row.innerHTML = `
          <div class="tree-row-content">
            <span style="width:14px;flex-shrink:0;"></span>
            ${getFileIcon(item.name)}
            <span class="tree-name">${escapeHtml(item.name)}</span>
            ${isMain ? '<span class="main-doc-badge" title="Documento principale di compilazione">⭐ MAIN</span>' : ''}
          </div>
          <div class="tree-row-actions">
            ${isTex && !isMain ? `<button class="tree-action-btn set-main" title="Imposta come documento principale">⭐</button>` : ''}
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

        row.querySelector('.tree-action-btn.danger').addEventListener('click', (e) => {
          e.stopPropagation();
          if (confirm(`Eliminare "${item.name}"?`)) {
            state.doc.transact(() => {
              state.filesMap.delete(item.path);
            }, 'web-ui');
            if (state.currentFile === item.path) {
              const remaining = Array.from(state.filesMap.keys()).filter((k) => !k.endsWith('/.gitkeep'));
              selectFile(remaining[0] || 'main.tex');
            }
          }
        });

        container.appendChild(row);
      }
    });
  }

  renderNode(hierarchy, fileTree);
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

function selectFile(filePath) {
  state.currentFile = filePath;
  currentOpenFile.textContent = filePath;
  renderFileTree();
  loadFileIntoEditor(filePath);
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
      renderPdfDocument(data.pdfUrl);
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

function renderErrorCards(errors) {
  errorsList.innerHTML = '';
  if (errors.length === 0) {
    errorsList.innerHTML = '<div style="color:var(--text-muted);font-size:13px;">Nessun errore rilevato.</div>';
    return;
  }

  errors.forEach((err) => {
    const card = document.createElement('div');
    card.className = 'error-card';
    card.innerHTML = `
      <div class="error-card-title">
        <span>Riga ${err.line} (${err.file})</span>
        <span>Errore LaTeX</span>
      </div>
      <div class="error-card-msg">${escapeHtml(err.message)}</div>
    `;
    card.addEventListener('click', () => {
      if (state.editor && err.line) {
        state.editor.revealLineInCenter(err.line);
        state.editor.setPosition({ lineNumber: err.line, column: 1 });
        state.editor.focus();
      }
    });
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
  container.innerHTML = '<div class="pdf-loading-spinner">Caricamento PDF con supporto SyncTeX...</div>';

  try {
    const loadingTask = window.pdfjsLib.getDocument({
      url: url,
      cMapUrl: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/',
      cMapPacked: true
    });
    const pdfDoc = await loadingTask.promise;
    currentPdfDoc = pdfDoc;
    await renderPdfPages(pdfDoc, (state.zoomLevel || 100) / 100);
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
      // 1. If targeting a different file than open one, open it
      if (state.currentFile !== data.file) {
        if (state.filesMap && state.filesMap.has(data.file)) {
          await selectFile(data.file);
        }
      }

      // 2. Position cursor and scroll into center
      if (state.editor) {
        state.editor.revealLineInCenter(data.line);
        state.editor.setPosition({ lineNumber: data.line, column: data.column || 1 });
        state.editor.focus();
        highlightLineTemporarily(data.line);
      }
      showToast(`🎯 SyncTeX: ${data.file} riga ${data.line}`);
    } else {
      showToast(data.message || 'Nessun punto LaTeX trovato.', true);
    }
  } catch (err) {
    console.error('SyncTeX error:', err);
    showToast('Errore SyncTeX: ' + err.message, true);
  }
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

chkAutocompile.addEventListener('change', () => {
  state.autoCompile = chkAutocompile.checked;
});

btnRecompile.addEventListener('click', () => triggerCompile(true));
compileErrorBadge.addEventListener('click', () => switchPreviewTab('logs-view'));

btnZoomIn.addEventListener('click', () => {
  state.zoomLevel = Math.min(200, state.zoomLevel + 20);
  applyPdfZoom();
});

btnZoomOut.addEventListener('click', () => {
  state.zoomLevel = Math.max(60, state.zoomLevel - 20);
  applyPdfZoom();
});

function applyPdfZoom() {
  zoomLabel.textContent = `${state.zoomLevel}%`;
  const scale = state.zoomLevel / 100;
  const container = document.getElementById('pdf-container');
  if (container && currentPdfDoc) {
    renderPdfPages(currentPdfDoc, scale);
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

document.getElementById('btn-copy-lan').addEventListener('click', () => {
  const input = document.getElementById('share-lan-link');
  input.select();
  navigator.clipboard.writeText(input.value);
  const btn = document.getElementById('btn-copy-lan');
});

// ================= Project Menu & Drawer Management =================
if (menuBtn && menuDrawer) {
  menuBtn.addEventListener('click', () => {
    menuDrawer.classList.toggle('hidden');
    if (drawerOverlay) drawerOverlay.classList.toggle('hidden');
    if (drawerFileCount) drawerFileCount.textContent = `${state.filesMap.size} file`;
  });
}

if (btnCloseDrawer && menuDrawer) {
  btnCloseDrawer.addEventListener('click', () => {
    menuDrawer.classList.add('hidden');
    if (drawerOverlay) drawerOverlay.classList.add('hidden');
  });
}

if (drawerOverlay && menuDrawer) {
  drawerOverlay.addEventListener('click', () => {
    menuDrawer.classList.add('hidden');
    drawerOverlay.classList.add('hidden');
  });
}

if (drawerBtnPdf) {
  drawerBtnPdf.addEventListener('click', () => {
    window.open(`/api/pdf/${encodeURIComponent(state.roomName)}`, '_blank');
  });
}

if (drawerBtnZip) {
  drawerBtnZip.addEventListener('click', () => {
    btnDownloadZip.click();
  });
}

if (drawerBtnClean) {
  drawerBtnClean.addEventListener('click', async () => {
    if (!confirm('Vuoi davvero eliminare i file ausiliari (.aux, .log, .fls) e la cartella di compilazione?')) return;
    try {
      const res = await fetch(`/api/clean/${encodeURIComponent(state.roomName)}`, { method: 'POST' });
      const data = await res.json();
      showToast(data.message || 'File ausiliari eliminati!');
    } catch (err) {
      showToast('Errore durante la pulizia: ' + err.message, true);
    }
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

if (btnShutdown) {
  if (!isHost) {
    btnShutdown.style.display = 'none'; // Only local host can shutdown
  } else {
    btnShutdown.addEventListener('click', async () => {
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
    });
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

// Menu Drawer Toggle
if (menuBtn && menuDrawer && drawerOverlay) {
  menuBtn.addEventListener('click', () => {
    populateMainDocSelects();
    menuDrawer.classList.remove('hidden');
    drawerOverlay.classList.remove('hidden');
  });

  const closeDrawer = () => {
    menuDrawer.classList.add('hidden');
    drawerOverlay.classList.add('hidden');
  };

  if (btnCloseDrawer) btnCloseDrawer.addEventListener('click', closeDrawer);
  drawerOverlay.addEventListener('click', closeDrawer);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menuDrawer.classList.contains('hidden')) {
      closeDrawer();
    }
  });
}

if (drawerChkAutocompile) {
  drawerChkAutocompile.addEventListener('change', () => {
    state.autoCompile = drawerChkAutocompile.checked;
    chkAutocompile.checked = drawerChkAutocompile.checked;
  });
  chkAutocompile.addEventListener('change', () => {
    drawerChkAutocompile.checked = chkAutocompile.checked;
  });
}

if (drawerBtnPdf) {
  drawerBtnPdf.addEventListener('click', () => {
    btnDownloadPdf.click();
  });
}

if (drawerBtnZip) {
  drawerBtnZip.addEventListener('click', () => {
    btnDownloadZip.click();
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

  // 3. Bracket math: \[ ... \]
  const bracketRegex = /\\\[([\s\S]*?)\\\]/g;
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
async function handlePastedImage(file) {
  showToast('Caricamento immagine dagli appunti...');
  const date = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const timestamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;

  let ext = 'png';
  if (file.type === 'image/jpeg') ext = 'jpg';
  else if (file.type === 'image/webp') ext = 'webp';
  else if (file.type === 'image/gif') ext = 'gif';
  else if (file.name && file.name.includes('.')) ext = file.name.split('.').pop().toLowerCase();

  const fileName = `figures/fig_${timestamp}.${ext}`;

  const reader = new FileReader();
  reader.onload = async (ev) => {
    const base64 = ev.target.result.split(',')[1];
    try {
      const res = await fetch(`/api/upload/${encodeURIComponent(state.roomName)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename: fileName, isText: false, base64 })
      });
      const data = await res.json();
      if (data.success) {
        state.expandedFolders.add('figures');

        if (state.editor) {
          const selection = state.editor.getSelection();
          const snippet = `\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{${fileName}}\n  \\caption{Didascalia immagine}\n  \\label{fig:${timestamp}}\n\\end{figure}\n`;
          state.editor.executeEdits('paste-image', [{
            range: selection,
            text: snippet,
            forceMoveMarkers: true
          }]);
          state.editor.focus();
        }

        showToast(`📸 Immagine salvata in "${fileName}" e inserita!`);
      } else {
        showToast('Errore durante il salvataggio dell\'immagine: ' + (data.error || 'Errore'), true);
      }
    } catch (err) {
      showToast('Errore di comunicazione: ' + err.message, true);
    }
  };
  reader.readAsDataURL(file);
}

// Global Paste Listener (handles Ctrl+V of images anywhere)
window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (let i = 0; i < items.length; i++) {
    if (items[i].type && items[i].type.startsWith('image/')) {
      e.preventDefault();
      const file = items[i].getAsFile();
      if (file) {
        handlePastedImage(file);
      }
      return;
    }
  }
});

// Drag and drop images onto Monaco Editor
const monacoContainer = document.getElementById('monaco-container');
if (monacoContainer) {
  monacoContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    monacoContainer.style.outline = '2px dashed var(--overleaf-green)';
  });
  monacoContainer.addEventListener('dragleave', () => {
    monacoContainer.style.outline = 'none';
  });
  monacoContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    monacoContainer.style.outline = 'none';
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          handlePastedImage(file);
          break;
        }
      }
    }
  });
}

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


// Start Everything
initMonaco();
connectRelay();
populateMainDocSelects();
renderFileTree();


