import { describe, it, expect } from 'vitest';
import {
  LATEX_SNIPPETS_CATALOG,
  SNIPPET_CATEGORIES,
  cleanSnippetText,
  formatSnippetPreviewHtml
} from '../public/snippets.js';

describe('LaTeX Snippet Library Catalog & Utilities', () => {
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
});
