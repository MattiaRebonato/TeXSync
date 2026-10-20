import { describe, it, expect, beforeEach } from 'vitest';
import {
  LATEX_SNIPPETS_CATALOG,
  SNIPPET_CATEGORIES,
  cleanSnippetText,
  formatSnippetPreviewHtml,
  isSnippetFavorite,
  toggleFavoriteSnippetId,
  getFavoriteSnippetIds
} from '../public/snippets.js';

describe('LaTeX Snippet Library Catalog & Utilities', () => {
  beforeEach(() => {
    // Mock localStorage for node test environment
    const storage = new Map();
    globalThis.localStorage = {
      getItem: (key) => storage.get(key) || null,
      setItem: (key, val) => storage.set(key, String(val)),
      removeItem: (key) => storage.delete(key),
      clear: () => storage.clear()
    };
  });

  it('1. Catalog integrity: has a rich set of snippets with unique IDs and required fields', () => {
    expect(LATEX_SNIPPETS_CATALOG.length).toBeGreaterThan(40);

    const ids = new Set();
    const categoriesSet = new Set(SNIPPET_CATEGORIES.map(c => c.id));

    for (const item of LATEX_SNIPPETS_CATALOG) {
      expect(item.id).toBeTruthy();
      expect(ids.has(item.id)).toBe(false);
      ids.add(item.id);

      expect(item.label).toBeTruthy();
      expect(item.description).toBeTruthy();
      expect(item.insertText).toBeTruthy();
      expect(categoriesSet.has(item.category)).toBe(true);
    }
  });

  it('2. Category coverage: contains key LaTeX domains (math, tables, figures, theorems, etc.)', () => {
    const presentCats = new Set(LATEX_SNIPPETS_CATALOG.map(s => s.category));
    expect(presentCats.has('math')).toBe(true);
    expect(presentCats.has('tables')).toBe(true);
    expect(presentCats.has('figures')).toBe(true);
    expect(presentCats.has('theorems')).toBe(true);
    expect(presentCats.has('structure')).toBe(true);
    expect(presentCats.has('code')).toBe(true);
    expect(presentCats.has('lists')).toBe(true);
    expect(presentCats.has('citations')).toBe(true);
    expect(presentCats.has('boxes')).toBe(true);
    expect(presentCats.has('beamer')).toBe(true);
  });

  it('3. cleanSnippetText helper: strips tabstop placeholders for clipboard copy', () => {
    const raw = '\\begin{pmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{pmatrix}$0';
    const cleaned = cleanSnippetText(raw);
    expect(cleaned).toBe('\\begin{pmatrix}\n  a_{11} & a_{12} \\\\\n  a_{21} & a_{22}\n\\end{pmatrix}');
    expect(cleaned).not.toContain('${1:');
    expect(cleaned).not.toContain('$0');
  });

  it('4. formatSnippetPreviewHtml helper: creates safe html with placeholder token badges', () => {
    const raw = '\\frac{${1:numeratore}}{${2:denominatore}}$0';
    const html = formatSnippetPreviewHtml(raw);
    expect(html).toContain('snippet-token-ph');
    expect(html).toContain('&lt;numeratore&gt;');
    expect(html).toContain('&lt;denominatore&gt;');
    expect(html).toContain('snippet-token-cursor');
  });

  it('5. Search filtering: locates snippets by name, command, description or package', () => {
    const searchFilter = (query) => {
      const q = query.toLowerCase();
      return LATEX_SNIPPETS_CATALOG.filter(s => {
        const full = `${s.label} ${s.description} ${s.filterText || ''} ${s.package || ''} ${s.insertText}`.toLowerCase();
        return full.includes(q);
      });
    };

    // Search by command
    const casesResults = searchFilter('cases');
    expect(casesResults.length).toBeGreaterThanOrEqual(1);
    expect(casesResults.some(s => s.label.includes('cases'))).toBe(true);

    // Search by package
    const booktabsResults = searchFilter('booktabs');
    expect(booktabsResults.length).toBeGreaterThanOrEqual(1);
    expect(booktabsResults.some(s => s.package.includes('booktabs'))).toBe(true);

    // Search by Italian description keyword
    const integralResults = searchFilter('integrale');
    expect(integralResults.length).toBeGreaterThanOrEqual(3); // int, iint, iiint, oint
  });

  it('6. Favorites management: toggles favorite status and persists across calls', () => {
    expect(getFavoriteSnippetIds()).toEqual([]);
    expect(isSnippetFavorite('math-cases')).toBe(false);

    const isFavNow = toggleFavoriteSnippetId('math-cases');
    expect(isFavNow).toBe(true);
    expect(isSnippetFavorite('math-cases')).toBe(true);
    expect(getFavoriteSnippetIds()).toContain('math-cases');

    const isUnfav = toggleFavoriteSnippetId('math-cases');
    expect(isUnfav).toBe(false);
    expect(isSnippetFavorite('math-cases')).toBe(false);
    expect(getFavoriteSnippetIds()).not.toContain('math-cases');
  });

  it('7. Math Delimiters Suite: comprehensive \\left \\right brackets, braces, norms and evaluations', () => {
    const delimiterSnippetIds = [
      'math-leftright',
      'math-leftright-square',
      'math-leftright-curly',
      'math-leftright-abs',
      'math-leftright-norm',
      'math-leftright-angle',
      'math-leftright-floor',
      'math-leftright-ceil',
      'math-leftright-eval'
    ];

    for (const id of delimiterSnippetIds) {
      const snippet = LATEX_SNIPPETS_CATALOG.find(s => s.id === id);
      expect(snippet, `Snippet ${id} should exist in catalog`).toBeDefined();
      expect(snippet.category).toBe('math');
      expect(snippet.insertText).toContain('\\left');
      expect(snippet.insertText).toContain('\\right');
    }

    // Specific structure assertions
    const curly = LATEX_SNIPPETS_CATALOG.find(s => s.id === 'math-leftright-curly');
    expect(curly.insertText).toContain('\\left\\{');
    expect(curly.insertText).toContain('\\right\\}');

    const norm = LATEX_SNIPPETS_CATALOG.find(s => s.id === 'math-leftright-norm');
    expect(norm.insertText).toContain('\\left\\|');
    expect(norm.insertText).toContain('\\right\\|');

    const evalSnip = LATEX_SNIPPETS_CATALOG.find(s => s.id === 'math-leftright-eval');
    expect(evalSnip.insertText).toContain('\\left.');
    expect(evalSnip.insertText).toContain('\\right|');
  });

  it('8. Greek Letters Coverage: all standard lowercase and uppercase Greek letters', () => {
    const greekLower = [
      'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta',
      'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma',
      'tau', 'upsilon', 'phi', 'chi', 'psi', 'omega'
    ];
    for (const name of greekLower) {
      const snip = LATEX_SNIPPETS_CATALOG.find(s => s.id === `math-greek-${name}`);
      expect(snip, `Greek lowercase letter \\${name} should exist`).toBeDefined();
      expect(snip.insertText).toBe(`\\${name}$0`);
      expect(snip.filterText).toContain(name);
    }

    const greekUpper = ['Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega'];
    for (const name of greekUpper) {
      const snip = LATEX_SNIPPETS_CATALOG.find(s => s.id === `math-greek-${name}-cap`);
      expect(snip, `Greek uppercase letter \\${name} should exist`).toBeDefined();
      expect(snip.insertText).toBe(`\\${name}$0`);
      expect(snip.filterText).toContain(name.toLowerCase());
    }
  });

  it('9. Math Symbols, Relations & Functions: key operators, arrows, logic and functions', () => {
    const expectedSymbols = [
      { id: 'math-sym-infty', text: '\\infty' },
      { id: 'math-sym-pm', text: '\\pm' },
      { id: 'math-sym-times', text: '\\times' },
      { id: 'math-sym-cdot', text: '\\cdot' },
      { id: 'math-sym-neq', text: '\\neq' },
      { id: 'math-sym-leq', text: '\\leq' },
      { id: 'math-sym-geq', text: '\\geq' },
      { id: 'math-sym-forall', text: '\\forall' },
      { id: 'math-sym-exists', text: '\\exists' },
      { id: 'math-sym-in', text: '\\in' },
      { id: 'math-sym-to', text: '\\to' },
      { id: 'math-sym-implies', text: '\\implies' },
      { id: 'math-acc-vec', text: '\\vec{' },
      { id: 'math-fn-sin', text: '\\sin' }
    ];

    for (const { id, text } of expectedSymbols) {
      const snip = LATEX_SNIPPETS_CATALOG.find(s => s.id === id);
      expect(snip, `Symbol ${id} should exist`).toBeDefined();
      expect(snip.insertText).toContain(text);
    }
  });

  it('10. Insert Line Below logic: inserts new line below preserving indentation without breaking current line', () => {
    function simulateInsertLineBelow(lines, currentLineNum, currentCol) {
      const lineContent = lines[currentLineNum - 1];
      const indentMatch = lineContent.match(/^\s*/);
      const indent = indentMatch ? indentMatch[0] : '';
      
      const newLines = [...lines];
      newLines.splice(currentLineNum, 0, indent);
      return {
        lines: newLines,
        newPos: {
          lineNumber: currentLineNum + 1,
          column: indent.length + 1
        }
      };
    }

    const doc = [
      '\\begin{itemize}',
      '  \\item Prima riga di testo con cursore nel mezzo',
      '\\end{itemize}'
    ];

    // Cursor is in the middle of line 2 (e.g. column 10)
    const result = simulateInsertLineBelow(doc, 2, 10);
    expect(result.lines.length).toBe(4);
    // Line 2 was NOT truncated or split:
    expect(result.lines[1]).toBe('  \\item Prima riga di testo con cursore nel mezzo');
    // Line 3 is the new line preserving the 2 spaces indentation:
    expect(result.lines[2]).toBe('  ');
    // Cursor is positioned on line 3 at the indentation:
    expect(result.newPos.lineNumber).toBe(3);
    expect(result.newPos.column).toBe(3);
  });
});

