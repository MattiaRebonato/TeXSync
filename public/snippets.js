// ============================================================
// TeXSync LaTeX Snippet Catalog & Helper Library
// Catalogo completo di snippet LaTeX per TeXSync & Overleaf Simulator
// ============================================================

export const SNIPPET_CATEGORIES = [
  { id: 'all', label: 'Tutti', icon: '⚡' },
  { id: 'favorites', label: 'Preferiti', icon: '⭐' },
  { id: 'math', label: 'Matematica & Formule', icon: '📐' },
  { id: 'tables', label: 'Tabelle & Dati', icon: '📊' },
  { id: 'figures', label: 'Figure & Grafica', icon: '🖼️' },
  { id: 'theorems', label: 'Teoremi & Ambienti', icon: '💡' },
  { id: 'structure', label: 'Struttura & Documenti', icon: '🏛️' },
  { id: 'code', label: 'Codice & Algoritmi', icon: '💻' },
  { id: 'lists', label: 'Liste ed Elenchi', icon: '📝' },
  { id: 'citations', label: 'Citazioni & BibTeX', icon: '📚' },
  { id: 'boxes', label: 'Riquadri & Box', icon: '🎨' },
  { id: 'beamer', label: 'Presentazioni Beamer', icon: '📽️' },
  { id: 'typography', label: 'Tipografia & Stile', icon: '🔤' }
];

export const LATEX_SNIPPETS_CATALOG = [
  // ============================================================
  // 📐 MATEMATICA & FORMULE
  // ============================================================
  {
    id: 'math-cases',
    label: 'cases',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Ambiente cases per funzioni definite a tratti o condizioni multiple',
    filterText: 'cases \\cases \\begin{cases} case a tratti condizioni piecewise',
    insertText: '\\begin{cases}\n  ${1:x}, & \\text{se } ${2:x > 0} \\\\\n  ${3:0}, & \\text{altrimenti}\n\\end{cases}$0'
  },
  {
    id: 'math-cases-multi',
    label: 'cases (3 rami)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Funzione definita a tratti con tre o più rami e condizione predefinita',
    filterText: '\\begin{cases} cases 3 rami rami multipli',
    insertText: '\\begin{cases}\n  ${1:f_1(x)}, & \\text{se } ${2:x < 0} \\\\\n  ${3:f_2(x)}, & \\text{se } ${4:0 \\le x \\le 1} \\\\\n  ${5:f_3(x)}, & \\text{altrimenti}\n\\end{cases}$0'
  },
  {
    id: 'math-pmatrix',
    label: 'pmatrix',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Matrice con parentesi tonde standard (pmatrix 2x2)',
    filterText: 'pmatrix \\pmatrix \\begin{pmatrix} matrice parentesi tonde matrix algebra lineare',
    insertText: '\\begin{pmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{pmatrix}$0'
  },
  {
    id: 'math-pmatrix-3x3',
    label: 'pmatrix (3x3)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Matrice con parentesi tonde 3x3 per algebra lineare avanzata',
    filterText: 'pmatrix 3x3 matrice 3 per 3',
    insertText: '\\begin{pmatrix}\n  ${1:a_{11}} & ${2:a_{12}} & ${3:a_{13}} \\\\\n  ${4:a_{21}} & ${5:a_{22}} & ${6:a_{23}} \\\\\n  ${7:a_{31}} & ${8:a_{32}} & ${9:a_{33}}\n\\end{pmatrix}$0'
  },
  {
    id: 'math-bmatrix',
    label: 'bmatrix',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Matrice con parentesi quadre (bmatrix 2x2)',
    filterText: 'bmatrix \\bmatrix \\begin{bmatrix} matrice parentesi quadre brackets',
    insertText: '\\begin{bmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{bmatrix}$0'
  },
  {
    id: 'math-vmatrix',
    label: 'vmatrix',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Determinante o matrice racchiusa tra barre verticali singole',
    filterText: 'vmatrix \\vmatrix \\begin{vmatrix} determinante matrice barre verticali',
    insertText: '\\begin{vmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{vmatrix}$0'
  },
  {
    id: 'math-Vmatrix',
    label: 'Vmatrix',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Norma matriciale con doppie barre verticali',
    filterText: 'Vmatrix \\Vmatrix \\begin{Vmatrix} norma matrice doppie barre verticali',
    insertText: '\\begin{Vmatrix}\n  ${1:a_{11}} & ${2:a_{12}} \\\\\n  ${3:a_{21}} & ${4:a_{22}}\n\\end{Vmatrix}$0'
  },
  {
    id: 'math-matrix',
    label: 'matrix',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Matrice semplice senza delimitatori esterni',
    filterText: 'matrix \\matrix \\begin{matrix} matrice senza parentesi',
    insertText: '\\begin{matrix}\n  ${1:a} & ${2:b} \\\\\n  ${3:c} & ${4:d}\n\\end{matrix}$0'
  },
  {
    id: 'math-align',
    label: 'align',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Equazioni matematiche multiple allineate e con numerazione singola per riga',
    filterText: 'align \\align \\begin{align} allinea equazioni sistema numerato',
    insertText: '\\begin{align}\n  ${1:f(x)} &= ${2:ax + b} \\label{eq:${3:label}} \\\\\n  ${4:g(x)} &= ${5:cx + d}\n\\end{align}$0'
  },
  {
    id: 'math-align-star',
    label: 'align*',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Equazioni multiple allineate su & senza numerazione',
    filterText: 'align* \\align* \\begin{align*} equazioni non numerate allineate',
    insertText: '\\begin{align*}\n  ${1:f(x)} &= ${2:ax + b} \\\\\n  ${3:g(x)} &= ${4:cx + d}\n\\end{align*}$0'
  },
  {
    id: 'math-equation',
    label: 'equation',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Equazione singola centrata e numerata con etichetta per riferimenti incrociati',
    filterText: 'equation \\equation \\begin{equation} eq formula numerata centrata',
    insertText: '\\begin{equation}\n  ${1:E = mc^2}\n  \\label{eq:${2:label}}\n\\end{equation}$0'
  },
  {
    id: 'math-equation-star',
    label: 'equation*',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Equazione singola centrata senza numerazione',
    filterText: 'equation* \\equation* \\begin{equation*} formula senza numero',
    insertText: '\\begin{equation*}\n  ${1:E = mc^2}\n\\end{equation*}$0'
  },
  {
    id: 'math-gather',
    label: 'gather',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Gruppo di equazioni centrate individualmente (senza punto di allineamento)',
    filterText: 'gather \\gather \\begin{gather} gruppo formule centrate',
    insertText: '\\begin{gather}\n  ${1:a + b = c} \\\\\n  ${2:d + e = f}\n\\end{gather}$0'
  },
  {
    id: 'math-split',
    label: 'split',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Spezzamento di una formula complessa su più righe all\'interno di equation',
    filterText: 'split \\split \\begin{split} spezza equazione singola',
    insertText: '\\begin{equation}\n  \\begin{split}\n    ${1:f(x)} &= ${2:a + b + c} \\\\\n              &= ${3:d + e}\n  \\end{split}\n  \\label{eq:${4:label}}\n\\end{equation}$0'
  },
  {
    id: 'math-multline',
    label: 'multline',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Formula lunga spezzata: prima riga a sinistra, intermedia centrata, ultima a destra',
    filterText: 'multline \\multline \\begin{multline} formula lunga multiriga',
    insertText: '\\begin{multline}\n  ${1:lunga formula parte 1} \\\\\n  ${2:parte centrale} \\\\\n  ${3:fine della formula}\n\\end{multline}$0'
  },
  {
    id: 'math-display',
    label: '\\[ ... \\]',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Formula matematica in display su riga separata non numerata',
    filterText: '\\[ displaymath display math formula riga centrata',
    insertText: '\\[\n  ${1:formula}\n\\]$0'
  },
  {
    id: 'math-inline',
    label: '$ ... $',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Formula matematica inline inserita direttamente nel corpo del testo',
    filterText: '$ inline math formula testo',
    insertText: '$${1:x = y + 1}$$0'
  },
  {
    id: 'math-frac',
    label: '\\frac',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Frazione matematica classica a/b',
    filterText: '\\frac frac frazione divisione ratio',
    insertText: '\\frac{${1:numeratore}}{${2:denominatore}}$0'
  },
  {
    id: 'math-sqrt',
    label: '\\sqrt',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Radice quadrata o n-esima',
    filterText: '\\sqrt sqrt radice quadrata nesima rad',
    insertText: '\\sqrt[${1:n}]{${2:x}}$0'
  },
  {
    id: 'math-int',
    label: '\\int (definito)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Integrale definito con estremi inferiore e superiore',
    filterText: '\\int int integrale definito estremi',
    insertText: '\\int_{${1:a}}^{${2:b}} ${3:f(x)} \\, d${4:x}$0'
  },
  {
    id: 'math-iint',
    label: '\\iint (doppio)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Integrale doppio esteso a un dominio 2D',
    filterText: '\\iint iint integrale doppio superficie dominio',
    insertText: '\\iint_{${1:D}} ${2:f(x, y)} \\, dx \\, dy$0'
  },
  {
    id: 'math-iiint',
    label: '\\iiint (triplo)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Integrale triplo esteso a un volume tridimensionale',
    filterText: '\\iiint iiint integrale triplo volume',
    insertText: '\\iiint_{${1:V}} ${2:f(x, y, z)} \\, dV$0'
  },
  {
    id: 'math-oint',
    label: '\\oint (circuitazione)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Integrale curvilineo lungo linea chiusa / circuitazione',
    filterText: '\\oint oint integrale linea chiuso circuitazione curva',
    insertText: '\\oint_{${1:\\Gamma}} ${2:\\vec{F}} \\cdot d\\vec{r}$0'
  },
  {
    id: 'math-sum',
    label: '\\sum',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Sommatoria con estremi inferiore e superiore',
    filterText: '\\sum sum sommatoria serie sigma',
    insertText: '\\sum_{${1:i=1}}^{${2:n}} ${3:a_i}$0'
  },
  {
    id: 'math-prod',
    label: '\\prod',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Produttoria matematica',
    filterText: '\\prod prod produttoria moltiplicazione pi greco',
    insertText: '\\prod_{${1:i=1}}^{${2:n}} ${3:x_i}$0'
  },
  {
    id: 'math-lim',
    label: '\\lim',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Limite di funzione con tendenza verso un valore o infinito',
    filterText: '\\lim lim limite tendenza infinito asintoto',
    insertText: '\\lim_{${1:x} \\to ${2:\\infty}} ${3:f(x)}$0'
  },
  {
    id: 'math-partial',
    label: '\\partial (derivata)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Derivata parziale frazionaria',
    filterText: '\\partial partial derivata parziale gradiente diff',
    insertText: '\\frac{\\partial ${1:f}}{\\partial ${2:x}}$0'
  },
  {
    id: 'math-binom',
    label: '\\binom',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Coefficiente binomiale n su k',
    filterText: '\\binom binom coefficiente binomiale combinazioni probabilità',
    insertText: '\\binom{${1:n}}{${2:k}}$0'
  },
  {
    id: 'math-leftright',
    label: '\\left( ... \\right)',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Parentesi adattive che scalano in altezza in base all\'equazione contenuta',
    filterText: '\\left\\right left right parentesi grandi scalabili dinamiche',
    insertText: '\\left( ${1:espressione} \\right)$0'
  },
  {
    id: 'math-system',
    label: 'Sistema con graffa',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Sistema di equazioni con grande parentesi graffa sinistra aperta',
    filterText: 'sistema equazioni graffa sinistra aligned system',
    insertText: '\\left\\{\n\\begin{aligned}\n  ${1:x + y} &= ${2:10} \\\\\n  ${3:2x - y} &= ${4:5}\n\\end{aligned}\n\\right.$0'
  },
  {
    id: 'math-mathbb',
    label: '\\mathbb',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amssymb',
    description: 'Caratteri blackboard bold per insiemi numerici (R, N, Z, Q, C)',
    filterText: '\\mathbb mathbb insiemi numerici R N Z C blackboard bold',
    insertText: '\\mathbb{${1:R}}$0'
  },
  {
    id: 'math-mathcal',
    label: '\\mathcal',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Font calligrafico per operatori matematici, spazi e trasformate (es. Laplace, Fourier)',
    filterText: '\\mathcal mathcal calligrafico laplace trasformata fourier',
    insertText: '\\mathcal{${1:L}}$0'
  },
  {
    id: 'math-mathbf',
    label: '\\mathbf',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: '',
    description: 'Font matematico in grassetto per vettori o tensori',
    filterText: '\\mathbf mathbf grassetto vettore tensore math',
    insertText: '\\mathbf{${1:x}}$0'
  },
  {
    id: 'math-text',
    label: '\\text',
    category: 'math',
    categoryLabel: 'Matematica & Formule',
    package: 'amsmath',
    description: 'Inserimento di parole o frasi in testo standard all\'interno di formule',
    filterText: '\\text text testo formula parole normali',
    insertText: '\\text{${1:testo}}$0'
  },

  // ============================================================
  // 📊 TABELLE & DATI
  // ============================================================
  {
    id: 'table-booktabs',
    label: 'table (booktabs)',
    category: 'tables',
    categoryLabel: 'Tabelle & Dati',
    package: 'booktabs',
    description: 'Tabella scientifica professionale fluttuante con regole tipografiche pulite (toprule, midrule, bottomrule)',
    filterText: 'table \\table \\begin{table} tabella float booktabs professionale pulita',
    insertText: '\\begin{table}[htbp]\n  \\centering\n  \\caption{${1:Didascalia della tabella}}\n  \\label{tab:${2:label}}\n  \\begin{tabular}{${3:llr}}\n    \\toprule\n    \\textbf{${4:Colonna 1}} & \\textbf{${5:Colonna 2}} & \\textbf{${6:Colonna 3}} \\\\\n    \\midrule\n    ${7:Dato 1} & ${8:Dato 2} & ${9:Dato 3} \\\\\n    ${10:Dato 4} & ${11:Dato 5} & ${12:Dato 6} \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}$0'
  },
  {
    id: 'table-standard',
    label: 'tabular (bordi completi)',
    category: 'tables',
    categoryLabel: 'Tabelle & Dati',
    package: '',
    description: 'Griglia tabellare classica con linee di bordo orizzontali e verticali (hline)',
    filterText: 'tabular \\tabular \\begin{tabular} tabella semplice bordi hline griglia',
    insertText: '\\begin{tabular}{|c|c|c|}\n  \\hline\n  \\textbf{${1:Intestazione 1}} & \\textbf{${2:Intestazione 2}} & \\textbf{${3:Intestazione 3}} \\\\\n  \\hline\n  ${4:Dato 1} & ${5:Dato 2} & ${6:Dato 3} \\\\\n  \\hline\n  ${7:Dato 4} & ${8:Dato 5} & ${9:Dato 6} \\\\\n  \\hline\n\\end{tabular}$0'
  },
  {
    id: 'table-multicolumn',
    label: '\\multicolumn',
    category: 'tables',
    categoryLabel: 'Tabelle & Dati',
    package: '',
    description: 'Cella che unisce più colonne all\'interno di una tabella',
    filterText: 'multicolumn unisci colonne tabella unione celle merge',
    insertText: '\\multicolumn{${1:2}}{${2:c}}{\\textbf{${3:Intestazione Unificata}}}$0'
  },
  {
    id: 'table-longtable',
    label: 'longtable (multipagina)',
    category: 'tables',
    categoryLabel: 'Tabelle & Dati',
    package: 'longtable, booktabs',
    description: 'Tabella che supera l\'altezza di una pagina e continua automaticamente sulle successive',
    filterText: 'longtable tabella lunga multipagina continuo pagine multiple',
    insertText: '\\begin{longtable}{llr}\n  \\caption{${1:Titolo tabella multipagina}} \\label{tab:${2:lunga}} \\\\\n  \\toprule\n  \\textbf{${3:Col 1}} & \\textbf{${4:Col 2}} & \\textbf{${5:Col 3}} \\\\\n  \\midrule\n  \\endfirsthead\n  \\multicolumn{3}{c}{{\\bfseries Continua dalla pagina precedente}} \\\\\n  \\toprule\n  \\textbf{${3:Col 1}} & \\textbf{${4:Col 2}} & \\textbf{${5:Col 3}} \\\\\n  \\midrule\n  \\endhead\n  \\midrule\n  \\multicolumn{3}{r}{{Continua nella pagina seguente}} \\\\\n  \\endfoot\n  \\bottomrule\n  \\endlastfoot\n  ${6:Elemento 1} & ${7:Elemento 2} & ${8:Valore} \\\\\n\\end{longtable}$0'
  },

  // ============================================================
  // 🖼️ FIGURE & GRAFICA
  // ============================================================
  {
    id: 'fig-single',
    label: 'figure',
    category: 'figures',
    categoryLabel: 'Figure & Grafica',
    package: 'graphicx',
    description: 'Figura centrata fluttuante con ridimensionamento proporzionale, didascalia ed etichetta',
    filterText: 'figure \\figure \\begin{figure} immagine foto diagramma fig graphics includegraphics',
    insertText: '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=${1:0.8}\\textwidth]{${2:figures/diagram.png}}\n  \\caption{${3:Didascalia descrittiva dell\'immagine}}\n  \\label{fig:${4:label}}\n\\end{figure}$0'
  },
  {
    id: 'fig-subfigures',
    label: 'subfigure (affiancate)',
    category: 'figures',
    categoryLabel: 'Figure & Grafica',
    package: 'graphicx, subcaption',
    description: 'Due figure disposte affiancate con didascalie individuali (a, b) e didascalia globale',
    filterText: 'subfigure \\subfigure figure affiancate subcaption doppie immagini',
    insertText: '\\begin{figure}[htbp]\n  \\centering\n  \\begin{subfigure}[b]{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\textwidth]{${1:figures/fig1.png}}\n    \\caption{${2:Prima figura}}\n    \\label{fig:${3:sub1}}\n  \\end{subfigure}\n  \\hfill\n  \\begin{subfigure}[b]{0.48\\textwidth}\n    \\centering\n    \\includegraphics[width=\\textwidth]{${4:figures/fig2.png}}\n    \\caption{${5:Seconda figura}}\n    \\label{fig:${6:sub2}}\n  \\end{subfigure}\n  \\caption{${7:Didascalia globale dell\'insieme}}\n  \\label{fig:${8:main}}\n\\end{figure}$0'
  },
  {
    id: 'fig-wrapfigure',
    label: 'wrapfigure (testo a fianco)',
    category: 'figures',
    categoryLabel: 'Figure & Grafica',
    package: 'wrapfig, graphicx',
    description: 'Figura compatta con il testo del paragrafo che le scorre a fianco',
    filterText: 'wrapfigure wrapfig testo a fianco immagine contorno float',
    insertText: '\\begin{wrapfigure}{r}{${1:0.45}\\textwidth}\n  \\centering\n  \\includegraphics[width=${2:0.4}\\textwidth]{${3:figures/schema.png}}\n  \\caption{${4:Didascalia breve}}\n  \\label{fig:${5:wrap}}\n\\end{wrapfigure}$0'
  },
  {
    id: 'fig-tikz',
    label: 'tikzpicture (assi)',
    category: 'figures',
    categoryLabel: 'Figure & Grafica',
    package: 'tikz',
    description: 'Grafico o diagramma vettoriale nativo TikZ con piano cartesiano e curve',
    filterText: 'tikzpicture \\tikzpicture \\begin{tikzpicture} tikz disegno vettore grafico piano cartesiano',
    insertText: '\\begin{tikzpicture}\n  \\draw[thick, ->] (0,0) -- (4,0) node[anchor=north west] {${1:x}};\n  \\draw[thick, ->] (0,0) -- (0,4) node[anchor=south east] {${2:y}};\n  \\draw[domain=0:3, smooth, variable=\\t, blue, thick] plot ({\\t}, {0.3*\\t*\\t});\n  \\node[blue, anchor=south] at (2.5, 2.5) {${3:y = f(x)}};\n\\end{tikzpicture}$0'
  },
  {
    id: 'fig-tikz-nodes',
    label: 'tikz (schema a blocchi)',
    category: 'figures',
    categoryLabel: 'Figure & Grafica',
    package: 'tikz',
    description: 'Diagramma a blocchi logico / pipeline con nodi e frecce direzionali TikZ',
    filterText: 'tikz schema blocchi pipeline flowchart frecce rettangoli',
    insertText: '\\begin{tikzpicture}[node distance=2cm, auto,\n  block/.style={rectangle, draw, fill=blue!10, text width=6em, text centered, rounded corners, minimum height=3em},\n  arrow/.style={thick, ->, >=stealth}]\n  \\node [block] (input) {${1:Input}};\n  \\node [block, right of=input, node distance=3.5cm] (proc) {${2:Elaborazione}};\n  \\node [block, right of=proc, node distance=3.5cm] (output) {${3:Output}};\n  \\path [arrow] (input) -- (proc);\n  \\path [arrow] (proc) -- (output);\n\\end{tikzpicture}$0'
  },

  // ============================================================
  // 💡 TEOREMI & AMBIENTI SCIENTIFICI
  // ============================================================
  {
    id: 'thm-theorem',
    label: 'theorem',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente formale per Teorema matematico con titolo opzionale ed etichetta',
    filterText: 'theorem \\theorem \\begin{theorem} teorema enunciato amsthm',
    insertText: '\\begin{theorem}[${1:Nome Teorema}]\n  \\label{thm:${2:label}}\n  ${3:Enunciato formale del teorema.}\n\\end{theorem}$0'
  },
  {
    id: 'thm-lemma',
    label: 'lemma',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Lemma per risultati intermedi propedeutici',
    filterText: 'lemma \\lemma \\begin{lemma} lemma intermedio',
    insertText: '\\begin{lemma}\n  \\label{lem:${1:label}}\n  ${2:Enunciato del lemma.}\n\\end{lemma}$0'
  },
  {
    id: 'thm-proposition',
    label: 'proposition',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Proposizione scientifica',
    filterText: 'proposition \\proposition \\begin{proposition} proposizione',
    insertText: '\\begin{proposition}\n  \\label{prop:${1:label}}\n  ${2:Enunciato della proposizione.}\n\\end{proposition}$0'
  },
  {
    id: 'thm-corollary',
    label: 'corollary',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Corollario derivante direttamente da un teorema',
    filterText: 'corollary \\corollary \\begin{corollary} corollario conseguenza',
    insertText: '\\begin{corollary}\n  \\label{cor:${1:label}}\n  ${2:Enunciato del corollario.}\n\\end{corollary}$0'
  },
  {
    id: 'thm-definition',
    label: 'definition',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Definizione per l\'introduzione di concetti o simboli',
    filterText: 'definition \\definition \\begin{definition} definizione def concetto termine',
    insertText: '\\begin{definition}[${1:Termine}]\n  \\label{def:${2:label}}\n  ${3:Definizione formale del termine.}\n\\end{definition}$0'
  },
  {
    id: 'thm-proof',
    label: 'proof',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Dimostrazione con quadratino QED automatico a fine blocco',
    filterText: 'proof \\proof \\begin{proof} dimostrazione qed',
    insertText: '\\begin{proof}\n  ${1:Passaggi logici della dimostrazione.}\n\\end{proof}$0'
  },
  {
    id: 'thm-example',
    label: 'example',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Esempio numerato per casi pratici o numerici',
    filterText: 'example \\example \\begin{example} esempio es',
    insertText: '\\begin{example}\n  ${1:Descrizione ed elaborazione dell\'esempio.}\n\\end{example}$0'
  },
  {
    id: 'thm-remark',
    label: 'remark',
    category: 'theorems',
    categoryLabel: 'Teoremi & Ambienti',
    package: 'amsthm',
    description: 'Ambiente Osservazione o Nota esplicativa',
    filterText: 'remark \\remark \\begin{remark} osservazione nota chiarimento',
    insertText: '\\begin{remark}\n  ${1:Osservazione o commento sul risultato ottenuto.}\n\\end{remark}$0'
  },

  // ============================================================
  // 🏛️ STRUTTURA & DOCUMENTI
  // ============================================================
  {
    id: 'doc-template-article',
    label: 'Template Documento Completo',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: 'amsmath, graphicx, hyperref',
    description: 'Scheletro completo pronto all\'uso per articolo scientifico in italiano',
    filterText: 'template documento base articolo scheletro documentclass article',
    insertText: '\\documentclass[12pt,a4paper]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[italian]{babel}\n\\usepackage{amsmath,amssymb,amsthm}\n\\usepackage{graphicx}\n\\usepackage{booktabs}\n\\usepackage{hyperref}\n\n\\title{${1:Titolo del Documento}}\n\\author{${2:Nome Autore}}\n\\date{\\today}\n\n\\begin{document}\n\\maketitle\n\n\\begin{abstract}\n  ${3:Riassunto conciso dell\'articolo.}\n\\end{abstract}\n\n\\section{${4:Introduzione}}\n${5:Testo introduttivo...}\n\n\\end{document}$0'
  },
  {
    id: 'struct-chapter',
    label: '\\chapter',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Inizio di un nuovo capitolo (valido per classi book e report)',
    filterText: '\\chapter chapter capitolo libro tesi',
    insertText: '\\chapter{${1:Titolo Capitolo}}\n\\label{chap:${2:label}}\n$0'
  },
  {
    id: 'struct-section',
    label: '\\section',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Nuova sezione principale del documento con etichetta',
    filterText: '\\section section sezione paragrafo principale',
    insertText: '\\section{${1:Titolo Sezione}}\n\\label{sec:${2:label}}\n$0'
  },
  {
    id: 'struct-subsection',
    label: '\\subsection',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Sottosezione di secondo livello',
    filterText: '\\subsection subsection sottosezione',
    insertText: '\\subsection{${1:Titolo Sottosezione}}\n\\label{subsec:${2:label}}\n$0'
  },
  {
    id: 'struct-subsubsection',
    label: '\\subsubsection',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Sotto-sottosezione di terzo livello',
    filterText: '\\subsubsection subsubsection sotto sottosezione',
    insertText: '\\subsubsection{${1:Titolo Sotto-sottosezione}}\n$0'
  },
  {
    id: 'struct-paragraph',
    label: '\\paragraph',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Paragrafo intitolato in linea col testo',
    filterText: '\\paragraph paragraph paragrafo titolo',
    insertText: '\\paragraph{${1:Titolo Paragrafo}} $0'
  },
  {
    id: 'struct-abstract',
    label: 'abstract',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Ambiente riassunto / sommario dell\'elaborato scientifico',
    filterText: 'abstract sommario riassunto introduzione sintesi',
    insertText: '\\begin{abstract}\n  ${1:Sintesi concisa dei risultati e degli obiettivi del lavoro.}\n\\end{abstract}$0'
  },
  {
    id: 'struct-appendix',
    label: '\\appendix',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Comando di inizio appendici: le sezioni successive vengono numerate con lettere (A, B, C)',
    filterText: '\\appendix appendix appendice allegati lettere',
    insertText: '\\appendix\n\\section{${1:Titolo Prima Appendice}}\n\\label{app:${2:prima}}\n$0'
  },
  {
    id: 'struct-titlepage',
    label: 'titlepage (frontespizio tesi)',
    category: 'structure',
    categoryLabel: 'Struttura & Documenti',
    package: '',
    description: 'Frontespizio personalizzato completo per tesi universitaria o relazione',
    filterText: 'titlepage frontespizio copertina tesi università laurea',
    insertText: '\\begin{titlepage}\n  \\centering\n  {\\scshape\\LARGE ${1:Università degli Studi di Milano} \\par}\n  \\vspace{1cm}\n  {\\scshape\\Large Dipartimento di ${2:Informatica} \\par}\n  \\vspace{2cm}\n  {\\huge\\bfseries ${3:Titolo della Tesi di Laurea} \\par}\n  \\vspace{2.5cm}\n  \\begin{minipage}{0.4\\textwidth}\n    \\begin{flushleft} \\large\n      \\emph{Candidato:}\\\\\n      \\textbf{${4:Nome Studente}}\n    \\end{flushleft}\n  \\end{minipage}\n  \\hfill\n  \\begin{minipage}{0.4\\textwidth}\n    \\begin{flushright} \\large\n      \\emph{Relatore:}\\\\\n      \\textbf{Prof. ${5:Nome Cognome}}\n    \\end{flushright}\n  \\end{minipage}\n  \\vfill\n  {\\large Anno Accademico ${6:2025/2026} \\par}\n\\end{titlepage}$0'
  },

  // ============================================================
  // 💻 CODICE & ALGORITMI
  // ============================================================
  {
    id: 'code-algorithm',
    label: 'algorithm (pseudocodice)',
    category: 'code',
    categoryLabel: 'Codice & Algoritmi',
    package: 'algorithm, algpseudocode',
    description: 'Pseudocodice formale strutturato con parametri Input, Output, cicli e ritorni',
    filterText: 'algorithm \\algorithm \\begin{algorithm} algo pseudocodice algorithmicx require ensure',
    insertText: '\\begin{algorithm}[H]\n  \\caption{${1:Nome Algoritmo}}\n  \\label{alg:${2:label}}\n  \\begin{algorithmic}[1]\n    \\Require ${3:Dati di ingresso}\n    \\Ensure ${4:Risultato atteso}\n    \\State ${5:Inizializzazione variabili}\n    \\While{${6:condizione}}\n      \\State ${7:elaborazione}\n    \\EndWhile\n    \\State \\textbf{return} ${8:risultato}\n  \\end{algorithmic}\n\\end{algorithm}$0'
  },
  {
    id: 'code-lstlisting',
    label: 'lstlisting (sorgente)',
    category: 'code',
    categoryLabel: 'Codice & Algoritmi',
    package: 'listings',
    description: 'Blocco di codice sorgente con evidenziazione sintattica (listings)',
    filterText: 'lstlisting \\lstlisting \\begin{lstlisting} codice sorgente listings python java cpp highlight',
    insertText: '\\begin{lstlisting}[language=${1:Python}, caption={${2:Titolo sorgente}}, label=lst:${3:label}]\n${4:# Inserisci codice qui}\ndef main():\n    print("Hello, world!")\n\\end{lstlisting}$0'
  },
  {
    id: 'code-minted',
    label: 'minted (Pygments)',
    category: 'code',
    categoryLabel: 'Codice & Algoritmi',
    package: 'minted',
    description: 'Blocco sorgente ad alta definizione con numerazione righe e cornice (Pygments)',
    filterText: 'minted \\minted \\begin{minted} pygments evidenziazione codice moderno',
    insertText: '\\begin{minted}[linenos, frame=lines, bgcolor=gray!5]{${1:python}}\n${2:def calcola_fattoriale(n):\n    return 1 if n <= 1 else n * calcola_fattoriale(n - 1)}\n\\end{minted}$0'
  },
  {
    id: 'code-lstinputlisting',
    label: '\\lstinputlisting (da file)',
    category: 'code',
    categoryLabel: 'Codice & Algoritmi',
    package: 'listings',
    description: 'Inclusione diretta di un file sorgente esterno (.py, .cpp, .c, .js)',
    filterText: 'lstinputlisting include codice esterno file import',
    insertText: '\\lstinputlisting[language=${1:Python}, caption={${2:Codice sorgente}}, label=lst:${3:label}]{${4:src/script.py}}$0'
  },

  // ============================================================
  // 📝 LISTE ED ELENCHI
  // ============================================================
  {
    id: 'list-itemize',
    label: 'itemize (puntato)',
    category: 'lists',
    categoryLabel: 'Liste ed Elenchi',
    package: '',
    description: 'Elenco puntato classico a pallini (bullet points)',
    filterText: 'itemize \\itemize \\begin{itemize} elenco puntato lista punti bullet',
    insertText: '\\begin{itemize}\n  \\item ${1:Primo elemento}\n  \\item ${2:Secondo elemento}\n  \\item ${3:Terzo elemento}\n\\end{itemize}$0'
  },
  {
    id: 'list-enumerate',
    label: 'enumerate (numerato)',
    category: 'lists',
    categoryLabel: 'Liste ed Elenchi',
    package: '',
    description: 'Elenco numerato sequenziale (1, 2, 3...)',
    filterText: 'enumerate \\enumerate \\begin{enumerate} elenco numerato numeri lista sequenza',
    insertText: '\\begin{enumerate}\n  \\item ${1:Primo elemento}\n  \\item ${2:Secondo elemento}\n  \\item ${3:Terzo elemento}\n\\end{enumerate}$0'
  },
  {
    id: 'list-enumerate-alpha',
    label: 'enumerate [alfabetico]',
    category: 'lists',
    categoryLabel: 'Liste ed Elenchi',
    package: 'enumitem',
    description: 'Elenco numerato con lettere minuscole tra parentesi (a), (b), (c)',
    filterText: 'enumerate lettere alfabetico enumitem a b c',
    insertText: '\\begin{enumerate}[label=(\\alph*)]\n  \\item ${1:Opzione A}\n  \\item ${2:Opzione B}\n  \\item ${3:Opzione C}\n\\end{enumerate}$0'
  },
  {
    id: 'list-description',
    label: 'description (definizioni)',
    category: 'lists',
    categoryLabel: 'Liste ed Elenchi',
    package: '',
    description: 'Elenco descrittivo con etichette personalizzate in grassetto per voci di glossario',
    filterText: 'description \\description \\begin{description} glossario definizioni termini',
    insertText: '\\begin{description}\n  \\item[${1:Termine 1}] ${2:Descrizione del primo termine.}\n  \\item[${3:Termine 2}] ${4:Descrizione del secondo termine.}\n\\end{description}$0'
  },

  // ============================================================
  // 📚 CITAZIONI & BIBTEX
  // ============================================================
  {
    id: 'bib-cite',
    label: '\\cite',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: '',
    description: 'Citazione bibliografica standard [1]',
    filterText: '\\cite cite citazione bibliografia riferimento chiave',
    insertText: '\\cite{${1:chiave}}$0'
  },
  {
    id: 'bib-citep',
    label: '\\citep (parentesi)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'natbib',
    description: 'Citazione tra parentesi autore-anno (es. [Knuth, 1984]) con natbib',
    filterText: '\\citep citep citazione parentesi natbib autore anno',
    insertText: '\\citep{${1:chiave}}$0'
  },
  {
    id: 'bib-citet',
    label: '\\citet (testuale)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'natbib',
    description: 'Citazione discorsiva nel testo (es. Knuth [1984] ha dimostrato...) con natbib',
    filterText: '\\citet citet citazione testuale discorso natbib',
    insertText: '\\citet{${1:chiave}}$0'
  },
  {
    id: 'ref-generic',
    label: '\\ref',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: '',
    description: 'Riferimento incrociato a qualsiasi elemento dotato di label',
    filterText: '\\ref ref riferimento incrociato numero',
    insertText: '\\ref{${1:label}}$0'
  },
  {
    id: 'ref-eqref',
    label: '\\eqref',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'amsmath',
    description: 'Riferimento a equazione con parentesi tonde automatiche (es. (1))',
    filterText: '\\eqref eqref equazione riferimento parentesi automatiche',
    insertText: '\\eqref{eq:${1:label}}$0'
  },
  {
    id: 'ref-autoref',
    label: '\\autoref',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'hyperref',
    description: 'Riferimento incrociato intelligente che aggiunge automaticamente "Sezione", "Figura", "Tabella"',
    filterText: '\\autoref autoref riferimento nome automatico hyperref',
    insertText: '\\autoref{${1:label}}$0'
  },
  {
    id: 'ref-pageref',
    label: '\\pageref',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: '',
    description: 'Numero di pagina in cui si trova l\'etichetta specificata',
    filterText: '\\pageref pageref pagina numero',
    insertText: '\\pageref{${1:label}}$0'
  },
  {
    id: 'bibtex-article',
    label: '@article (BibTeX)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'bibtex',
    description: 'Voce bibliografica per articolo scientifico su rivista indicizzata',
    filterText: '@article bibtex articolo rivista scientifica journal',
    insertText: '@article{${1:chiave},\n  author  = {${2:Nome Cognome}},\n  title   = {${3:Titolo Articolo}},\n  journal = {${4:Nome Rivista}},\n  year    = {${5:2026}},\n  volume  = {${6:1}},\n  pages   = {${7:1--15}}\n}$0'
  },
  {
    id: 'bibtex-book',
    label: '@book (BibTeX)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'bibtex',
    description: 'Voce bibliografica per libro, manuale o monografia',
    filterText: '@book bibtex libro monografia publisher casa editrice',
    insertText: '@book{${1:chiave},\n  author    = {${2:Nome Cognome}},\n  title     = {${3:Titolo del Libro}},\n  publisher = {${4:Casa Editrice}},\n  year      = {${5:2026}}\n}$0'
  },
  {
    id: 'bibtex-inproceedings',
    label: '@inproceedings (BibTeX)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'bibtex',
    description: 'Voce bibliografica per articolo presentato a conferenza o simposio scientifico',
    filterText: '@inproceedings bibtex conferenza atti paper proceedings',
    insertText: '@inproceedings{${1:chiave},\n  author    = {${2:Nome Cognome}},\n  title     = {${3:Titolo Paper}},\n  booktitle = {${4:Atti della Conferenza}},\n  year      = {${5:2026}}\n}$0'
  },
  {
    id: 'bibtex-online',
    label: '@online / @misc (BibTeX)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'biblatex',
    description: 'Voce bibliografica per sito web, documentazione online o repository GitHub',
    filterText: '@online @misc bibtex sito web internet url documentazione',
    insertText: '@online{${1:chiave},\n  author  = {${2:Nome Autore o Ente}},\n  title   = {${3:Titolo Pagina o Repository}},\n  url     = {${4:https://example.com}},\n  urldate = {${5:2026-03-15}}\n}$0'
  },
  {
    id: 'bibtex-thesis',
    label: '@phdthesis (BibTeX)',
    category: 'citations',
    categoryLabel: 'Citazioni & BibTeX',
    package: 'bibtex',
    description: 'Voce bibliografica per tesi di laurea o dottorato di ricerca',
    filterText: '@phdthesis @mastersthesis tesi laurea dottorato phd',
    insertText: '@phdthesis{${1:chiave},\n  author = {${2:Nome Candidato}},\n  title  = {${3:Titolo Tesi}},\n  school = {${4:Università}},\n  year   = {${5:2026}}\n}$0'
  },

  // ============================================================
  // 🎨 RIQUADRI & BOX
  // ============================================================
  {
    id: 'box-tcolorbox',
    label: 'tcolorbox (moderno)',
    category: 'boxes',
    categoryLabel: 'Riquadri & Box',
    package: 'tcolorbox',
    description: 'Riquadro estetico moderno con barra del titolo e sfondo sfumato',
    filterText: 'tcolorbox \\tcolorbox \\begin{tcolorbox} riquadro colorato cornice box',
    insertText: '\\begin{tcolorbox}[title=${1:Titolo del Box}, colback=blue!5!white, colframe=blue!75!black, arc=3mm]\n  ${2:Contenuto evidenziato nel riquadro colorato.}\n\\end{tcolorbox}$0'
  },
  {
    id: 'box-alert',
    label: 'tcolorbox (avviso / alert)',
    category: 'boxes',
    categoryLabel: 'Riquadri & Box',
    package: 'tcolorbox',
    description: 'Riquadro di avviso / allerta con bordo ambra o rosso per richiamare l\'attenzione',
    filterText: 'tcolorbox avviso alert warning pericolo errore attenzione',
    insertText: '\\begin{tcolorbox}[title=\\textbf{Attenzione!}, colback=red!5!white, colframe=red!75!black, arc=2mm]\n  ${1:Messaggio critico o vincolo fondamentale da non dimenticare.}\n\\end{tcolorbox}$0'
  },
  {
    id: 'box-minipage',
    label: 'minipage (2 colonne)',
    category: 'boxes',
    categoryLabel: 'Riquadri & Box',
    package: '',
    description: 'Due colonne affiancate a larghezza fissa (es. testo a sinistra, grafico a destra)',
    filterText: 'minipage \\minipage \\begin{minipage} due colonne affiancate layout',
    insertText: '\\noindent\n\\begin{minipage}{0.48\\textwidth}\n  ${1:Contenuto colonna sinistra...}\n\\end{minipage}\n\\hfill\n\\begin{minipage}{0.48\\textwidth}\n  ${2:Contenuto colonna destra...}\n\\end{minipage}\n\\vspace{1em}$0'
  },
  {
    id: 'box-quote',
    label: 'quote (citazione)',
    category: 'boxes',
    categoryLabel: 'Riquadri & Box',
    package: '',
    description: 'Citazione in blocco rientrata rispetto al margine',
    filterText: 'quote \\quote \\begin{quote} citazione rientrata blocco testo',
    insertText: '\\begin{quote}\n  ``${1:Testo della citazione celebre o estratto.}\'\'\\\\\n  \\hfill --- \\emph{${2:Autore della citazione}}\n\\end{quote}$0'
  },

  // ============================================================
  // 📽️ PRESENTAZIONI BEAMER
  // ============================================================
  {
    id: 'beamer-frame',
    label: 'frame (slide Beamer)',
    category: 'beamer',
    categoryLabel: 'Presentazioni Beamer',
    package: 'beamer',
    description: 'Slide di presentazione Beamer con titolo e sottotitolo',
    filterText: 'frame \\frame \\begin{frame} beamer slide presentazione pagina proiettore',
    insertText: '\\begin{frame}{${1:Titolo della Slide}}\n  \\framesubtitle{${2:Sottotitolo}}\n  ${3:% Contenuto della slide}\n  \\begin{itemize}\n    \\item ${4:Punto saliente 1}\n    \\item ${5:Punto saliente 2}\n  \\end{itemize}\n\\end{frame}$0'
  },
  {
    id: 'beamer-columns',
    label: 'columns (Beamer)',
    category: 'beamer',
    categoryLabel: 'Presentazioni Beamer',
    package: 'beamer',
    description: 'Layout a due colonne all\'interno di una slide Beamer',
    filterText: 'beamer columns colonne affiancate slide layout',
    insertText: '\\begin{columns}[T]\n  \\begin{column}{0.48\\textwidth}\n    \\textbf{${1:Colonna 1}}\\\\\n    ${2:Testo o elenco a sinistra.}\n  \\end{column}\n  \\begin{column}{0.48\\textwidth}\n    \\textbf{${3:Colonna 2}}\\\\\n    ${4:Immagine o formule a destra.}\n  \\end{column}\n\\end{columns}$0'
  },
  {
    id: 'beamer-block',
    label: 'block (Beamer)',
    category: 'beamer',
    categoryLabel: 'Presentazioni Beamer',
    package: 'beamer',
    description: 'Blocco tematico colorato con barra del titolo per slide Beamer',
    filterText: 'block beamer riquadro slide titolo colorato',
    insertText: '\\begin{block}{${1:Titolo del Blocco}}\n  ${2:Contenuto in evidenza nella slide.}\n\\end{block}$0'
  },
  {
    id: 'beamer-alertblock',
    label: 'alertblock (Beamer)',
    category: 'beamer',
    categoryLabel: 'Presentazioni Beamer',
    package: 'beamer',
    description: 'Blocco con colore d\'accento di allerta per punti chiave o conclusioni in Beamer',
    filterText: 'alertblock beamer enfasi attenzione conclusione',
    insertText: '\\begin{alertblock}{${1:Concetto Fondamentale}}\n  ${2:Punto chiave da memorizzare.}\n\\end{alertblock}$0'
  },

  // ============================================================
  // 🔤 TIPOGRAFIA & STILI
  // ============================================================
  {
    id: 'typo-footnote',
    label: '\\footnote',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: '',
    description: 'Nota a piè di pagina numerata automaticamente',
    filterText: '\\footnote footnote nota pie pagina fondo',
    insertText: '\\footnote{${1:Testo esplicativo della nota a piè di pagina.}}$0'
  },
  {
    id: 'typo-href',
    label: '\\href',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: 'hyperref',
    description: 'Collegamento ipertestuale con testo cliccabile personalizzato',
    filterText: '\\href href link url ipertestuale web cliccabile',
    insertText: '\\href{${1:https://example.com}}{${2:Testo del link}}$0'
  },
  {
    id: 'typo-url',
    label: '\\url',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: 'hyperref',
    description: 'Indirizzo web mostrato direttamente con font monospazio cliccabile',
    filterText: '\\url url web indirizzo link diretto',
    insertText: '\\url{${1:https://example.com}}$0'
  },
  {
    id: 'typo-textbf',
    label: '\\textbf (grassetto)',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: '',
    description: 'Testo in grassetto (bold)',
    filterText: '\\textbf textbf grassetto bold marcato',
    insertText: '\\textbf{${1:testo}}$0'
  },
  {
    id: 'typo-textit',
    label: '\\textit (corsivo)',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: '',
    description: 'Testo in corsivo (italic)',
    filterText: '\\textit textit corsivo italic obliquo',
    insertText: '\\textit{${1:testo}}$0'
  },
  {
    id: 'typo-textsc',
    label: '\\textsc (maiuscoletto)',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: '',
    description: 'Testo in maiuscoletto (small caps) per nomi propri o acronimi',
    filterText: '\\textsc textsc maiuscoletto small caps',
    insertText: '\\textsc{${1:Nome}}$0'
  },
  {
    id: 'typo-textcolor',
    label: '\\textcolor',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: 'xcolor',
    description: 'Testo evidenziato con un colore personalizzato',
    filterText: '\\textcolor textcolor colore testo rosso blu xcolor',
    insertText: '\\textcolor{${1:red}}{${2:testo colorato}}$0'
  },
  {
    id: 'typo-spacing',
    label: 'Spaziatura verticale & orizzontale',
    category: 'typography',
    categoryLabel: 'Tipografia & Stile',
    package: '',
    description: 'Comandi di spaziatura: vspace, hspace, quad, qquad',
    filterText: 'spaziatura vspace hspace quad qquad spazio millimetri centimetri',
    insertText: '\\vspace{${1:1cm}}\n\\noindent\n$0'
  }
];

// Helper: pulisce il testo dello snippet rimuovendo i placeholder per copia pulita negli appunti
export function cleanSnippetText(rawText) {
  if (!rawText) return '';
  return rawText
    .replace(/\$\{\d+:([^}]+)\}/g, '$1')
    .replace(/\$\d+/g, '');
}

// Helper: genera markup HTML con placeholder stilizzati per anteprima visiva
export function formatSnippetPreviewHtml(rawText) {
  if (!rawText) return '';
  const escape = (str) =>
    str.replace(/&/g, '&amp;')
       .replace(/</g, '&lt;')
       .replace(/>/g, '&gt;')
       .replace(/"/g, '&quot;')
       .replace(/'/g, '&#39;');

  // First escape standard HTML characters
  let safe = escape(rawText);

  // Replace ${n:placeholder} with styled spans
  safe = safe.replace(/\$\{\d+:([^}]+)\}/g, '<span class="snippet-token-ph">&lt;$1&gt;</span>');
  // Remove $0
  safe = safe.replace(/\$\d+/g, '<span class="snippet-token-cursor">|</span>');

  return safe;
}

// Helper: gestione preferiti con localStorage
const FAVORITES_STORAGE_KEY = 'texsync_favorite_snippets';

export function getFavoriteSnippetIds() {
  try {
    const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function isSnippetFavorite(snippetId) {
  const favs = getFavoriteSnippetIds();
  return favs.includes(snippetId);
}

export function toggleFavoriteSnippetId(snippetId) {
  const favs = getFavoriteSnippetIds();
  const index = favs.indexOf(snippetId);
  let isNowFav = false;
  if (index >= 0) {
    favs.splice(index, 1);
    isNowFav = false;
  } else {
    favs.push(snippetId);
    isNowFav = true;
  }
  try {
    localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favs));
  } catch (e) {}
  return isNowFav;
}
