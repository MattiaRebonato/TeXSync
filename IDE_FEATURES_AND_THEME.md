# 🛰️ TeXSync IDE — Specifiche Complete delle Funzionalità & Tema

Questo documento descrive in dettaglio **tutte le funzionalità di TeXSync (Overleaf Simulator)** e include l'**esportazione completa della palette colori, token CSS e schema del tema** per l'integrazione o il riutilizzo in altri progetti.

---

## 🎨 1. Esportazione Completa del Tema (Design System & Color Tokens)

Il tema di TeXSync è progettato per un'esperienza dark mode scientifica ad altissima leggibilità, ispirata a VS Code Dark+ con elementi di accento verde Overleaf (`#10b981`), blu cobalto per la collaborazione e superfici con sfocature glassmorphism.

### 1.1 CSS Variables / Design Tokens (`public/style.css`)

```css
:root {
  /* --- Superfici e Sfondi Dark --- */
  --bg-dark-0: #141517;       /* Sfondo principale body / app root */
  --bg-dark-1: #1a1b1e;       /* Barre superiori, drawer, pannelli modali */
  --bg-dark-2: #24252a;       /* Card secondarie, bottoni menu, alberatura */
  --bg-dark-3: #2d2f36;       /* Elementi attivi, campi input inattivi */
  --bg-hover:  #363942;       /* Stato hover generico bottoni ed elementi */

  /* --- Bordi e Separatori --- */
  --border-subtle: #2f323a;   /* Bordi standard tra i pannelli */
  --border-strong: #3d414d;   /* Bordi card modali e input focalizzati */

  /* --- Tipografia & Testi --- */
  --text-main:      #f3f4f6;  /* Testo primario ad alto contrasto */
  --text-secondary: #9ca3af;  /* Testo secondario, descrizioni e label */
  --text-muted:     #6b7280;  /* Testo attenuato, scorciatoie, metadati */

  /* --- Accenti Principali: Overleaf Emerald Green --- */
  --overleaf-green:       #10b981; /* Verde primario: pulsante ricompila, cursori */
  --overleaf-green-hover: #059669; /* Verde hover */
  --overleaf-green-dark:  #047857; /* Verde attivo / sfumature scure */

  /* --- Colori Semantici & Badge --- */
  --accent-blue:  #3b82f6;    /* Azioni collaborazione, share, link */
  --accent-amber: #f59e0b;    /* Avvisi compilatore, stelle preferiti */
  --accent-red:   #ef4444;    /* Errori di compilazione LaTeX, eliminazioni */

  /* --- Tipografia Font Stacks --- */
  --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  --font-mono: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace;
}
```

---

### 1.2 Tema Editor Monaco (`latex-overleaf-pro`)

Definito in [`public/app.js`](file:///c:/Project/overleaf%20simulator/public/app.js) per il motore di editing Monaco:

```javascript
{
  base: 'vs-dark',
  inherit: true,
  colors: {
    'editor.background':                 '#131417',
    'editor.foreground':                 '#d4d4d4',
    'editor.lineHighlightBackground':    '#1a1c22',
    'editorLineNumber.foreground':       '#5a6375',
    'editorLineNumber.activeForeground': '#10b981',
    'editorCursor.foreground':           '#10b981',
    'editor.selectionBackground':        '#264f78',
    'editor.inactiveSelectionBackground':'#1e3855',
    'editorBracketMatch.background':     '#0e2f44',
    'editorBracketMatch.border':         '#007acc',
    'editorGutter.background':           '#131417'
  },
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
  ]
}
```

---

### 1.3 Schema Esportabile JSON (Pronto per l'inclusione in altri progetti)

Puoi salvare o inoltrare direttamente questo blocco JSON per configurare Tailwind, styled-components, CSS-in-JS o impostazioni tema in altri applicativi:

```json
{
  "themeName": "texsync-dark-pro",
  "author": "TeXSync",
  "palette": {
    "background": {
      "deep": "#0b0c0f",
      "terminal": "#0d0e12",
      "editor": "#131417",
      "root": "#141517",
      "panel": "#17181e",
      "surface": "#1a1b1e",
      "subsurface": "#24252a",
      "hover": "#363942"
    },
    "borders": {
      "subtle": "#2f323a",
      "strong": "#3d414d",
      "focus": "#10b981",
      "glass": "rgba(255, 255, 255, 0.08)"
    },
    "typography": {
      "main": "#f3f4f6",
      "secondary": "#9ca3af",
      "muted": "#6b7280",
      "inverted": "#ffffff"
    },
    "brand": {
      "primary": "#10b981",
      "primaryHover": "#059669",
      "primaryDark": "#047857",
      "primarySubtle": "rgba(16, 185, 129, 0.15)"
    },
    "accents": {
      "blue": "#3b82f6",
      "cyan": "#06b6d4",
      "amber": "#f59e0b",
      "red": "#ef4444",
      "purple": "#a855f7",
      "pink": "#ec4899",
      "teal": "#14b8a6",
      "lime": "#84cc16"
    },
    "categories": {
      "math": { "bg": "rgba(59, 130, 246, 0.15)", "text": "#60a5fa", "border": "rgba(59, 130, 246, 0.3)" },
      "tables": { "bg": "rgba(16, 185, 129, 0.15)", "text": "#34d399", "border": "rgba(16, 185, 129, 0.3)" },
      "figures": { "bg": "rgba(168, 85, 247, 0.15)", "text": "#c084fc", "border": "rgba(168, 85, 247, 0.3)" },
      "theorems": { "bg": "rgba(245, 158, 11, 0.15)", "text": "#fbbf24", "border": "rgba(245, 158, 11, 0.3)" },
      "structure": { "bg": "rgba(244, 63, 94, 0.15)", "text": "#fb7185", "border": "rgba(244, 63, 94, 0.3)" },
      "code": { "bg": "rgba(6, 182, 212, 0.15)", "text": "#22d3ee", "border": "rgba(6, 182, 212, 0.3)" },
      "lists": { "bg": "rgba(132, 204, 22, 0.15)", "text": "#a3e635", "border": "rgba(132, 204, 22, 0.3)" },
      "citations": { "bg": "rgba(99, 102, 241, 0.15)", "text": "#818cf8", "border": "rgba(99, 102, 241, 0.3)" },
      "boxes": { "bg": "rgba(236, 72, 153, 0.15)", "text": "#f472b6", "border": "rgba(236, 72, 153, 0.3)" },
      "beamer": { "bg": "rgba(20, 184, 166, 0.15)", "text": "#2dd4bf", "border": "rgba(20, 184, 166, 0.3)" },
      "typography": { "bg": "rgba(148, 163, 184, 0.15)", "text": "#cbd5e1", "border": "rgba(148, 163, 184, 0.3)" }
    }
  }
}
```

---

## 🛠️ 2. Mappa Completa delle Funzionalità dell'IDE

TeXSync è strutturato in 6 macro-aree architetturali:

```mermaid
graph TD
    A[TeXSync Collaborative IDE] --> B[1. Monaco Editor & Scrittura]
    A --> C[2. Compilazione & PDF Live]
    A --> D[3. Sincronizzazione CRDT & P2P]
    A --> E[4. File Tree & Asset]
    A --> F[5. Libreria Snippet & KaTeX]
    A --> G[6. Strumenti Progetto & Git]
```

---

### 2.1 Monaco Editor & Esperienza di Scrittura

- **Motore di Editing VS Code Integrato**: Monaco Editor (`0.45.0`) con font `JetBrains Mono` con legature attive, rendering degli spazi, parentesi colorate a coppie e cursore smussato.
- **Collaborazione Real-Time CRDT**:
  - Basato su **Yjs** e **DiffMatchPatch**.
  - Nessun blocco di scrittura né conflitti di merge.
  - Cursori visibili in tempo reale con nome e colore univoco di ciascun collaboratore collegato.
- **Modalità Vim Opzionale (`monaco-vim`)**:
  - Attivabile da impostazioni o cliccando sul badge `VIM: OFF/ON` nella statusbar.
  - Supporta le tre modalità: **Normal**, **Insert** e **Visual**.
  - Comando `:w` integrato per salvare e avviare istantaneamente la ricompilazione LaTeX.
- **Formattazione Codice LaTeX (`Shift + Alt + F`)**:
  - Rientro intelligente (indentazione di ambienti `\begin{...}` e `\end{...}`).
  - Protezione degli ambienti verbatim e listing.
  - Normalizzazione spaziature attorno a sezioni ed equazioni.
- **Auto-Completamento Intelligente per Riferimenti & Citazioni**:
  - **Citazioni `\cite{...}`**: scansiona dinamicamente tutti i file `.bib` del workspace ed estrae chiavi, autore, titolo e anno nei suggerimenti di Monaco.
  - **Riferimenti `\ref{...}` e `\eqref{...}`**: scansiona in tempo reale tutti i tag `\label{...}` presenti in tutti i file `.tex` e ne suggerisce il completamento automatico con anteprima del contesto.
- **Integrazione Clipboard & Drag-and-Drop Immagini (`Ctrl + V`)**:
  - Incollando uno screenshot direttamente nel codice, TeXSync salva automaticamente il file `.png` nella cartella `figures/` e genera il blocco:
    ```latex
    \begin{figure}[htbp]
      \centering
      \includegraphics[width=0.8\textwidth]{figures/immagine_TIMESTAMP.png}
      \caption{Didascalia}
      \label{fig:immagine_TIMESTAMP}
    \end{figure}
    ```
- **Live KaTeX Math Preview**:
  - Rileva automaticamente se il cursore si trova all'interno di una formula inline (`$...$`), display (`\[ ... \]`) o ambiente equazione (`\begin{equation}`).
  - Visualizza un popup fluttuante agganciato con rendering KaTeX istantaneo della formula in tempo reale mentre si digita.
- **Barra di Stato Inferiore**:
  - Posizione cursore (`Ln X, Col Y`).
  - Contatore parole e caratteri in tempo reale.
  - Badge Vim Mode interattivo.
  - Indicatore di codifica (`UTF-8`), linguaggio (`LaTeX`) e stato sincronizzazione CRDT.

---

### 2.2 Compilazione Locale & Visualizzatore PDF

- **Compilazione Nativa su Macchina Locale**:
  - Utilizza gli engine LaTeX installati nel sistema senza alcuna limitazione cloud o timeout artificiale.
  - Tre motori selezionabili:
    1. **`latexmk` (Raccomandato)**: risolve automaticamente dipendenze multiple, BibTeX, indici analitici e riferimenti incrociati.
    2. **`pdflatex`**: compilazione veloce per documenti standard.
    3. **`xelatex`**: supporto completo per font di sistema TTF/OTF e Unicode avanzato.
- **Collocazione Intelligente dell'Output**:
  - Il file PDF compilato viene posizionato nella stessa cartella del file radice (`mainFile`), consentendo la corretta risoluzione di percorsi relativi di figure e capitoli inclusi.
- **Compilazione Automatica (Autocompile)**:
  - Opzione con timer debounced che ricompila automaticamente in background durante le pause di digitazione.
- **Visualizzatore PDF Live Integrato (PDF.js)**:
  - Rendering su elemento `<canvas>` ad alta risoluzione.
  - Ricarica a caldo senza refresh della pagina web.
  - Controlli Zoom: Riduci (`-`), Ingrandisci (`+`), Livello percentuale (`100%`).
  - Pulsante per aprire il PDF in una nuova scheda del browser.
  - Download diretto del file PDF compilato.
- **SyncTeX Bidirezionale (Editor ⟷ PDF)**:
  - **Forward Search (`Ctrl + Click` nell'editor)**: teletrasporta il visualizzatore PDF alla pagina e alla riga corrispondente, tracciando un rettangolo visivo di evidenziazione.
  - **Reverse Search (Click sul PDF)**: cliccando su un testo nel visualizzatore PDF, il cursore di Monaco salta esattamente al file sorgente e alla riga LaTeX che l'ha generato.
- **Terminale di Compilazione & Diagnostica Errori**:
  - Tab "Terminale Output" con console dei log completi di `latexmk`.
  - Badge con contatore errori di compilazione (verde `0` per successo, rosso con numero errori se fallisce).
  - **Card degli errori cliccabili**: cliccando sulla card, l'editor naviga ed evidenzia istantaneamente la riga errata.
  - **Diagnosi Intelligente (`diagnoseLatexError`)**:
    * Rileva pacchetti mancanti (es. `\eqref` senza `amsmath`, `\includegraphics` senza `graphicx`) e offre il fix automatico.
    * Rileva caratteri speciali non protetti (es. underscore `_` fuori dall'ambiente matematico).
    * Rileva disallineamenti di chiusura ambienti (es. `\begin{itemize}` chiuso da `\end{enumerate}`).
- **Pulizia Cache & File Ausiliari**:
  - Pulsante per eliminare con un clic i file spazzatura di compilazione (`.aux`, `.log`, `.fls`, `.fdb_latexmk`, `.synctex.gz`, `.out`, `.toc`, `.bbl`, `.blg`).

---

### 2.3 Libreria Snippet LaTeX (Nuova Funzionalità)

- **Accesso Rapido**: tasto dedicato nella barra azioni dell'editor, shortcut **`F2`** o **`Ctrl + Alt + S`**, o dal menu strumenti laterale.
- **Catalogo Ricco (50+ Snippet Scientifici)** suddivisi in 11 categorie:
  - *Matematica*: matrici 2x2 e 3x3 (`pmatrix`, `bmatrix`, `vmatrix`), casi `cases`, sistemi con graffa sinistra, `align`, `gather`, integrali definiti/doppi/tripli/di linea, sommatorie, limiti.
  - *Tabelle*: tabelle professionali `booktabs` con `toprule`/`midrule`/`bottomrule`, tabelle a bordi completi, celle unite `\multicolumn`, tabelle multipagina `longtable`.
  - *Figure*: figure fluttuanti centrate con caption e label, sottofigure affiancate con `subcaption`, `wrapfigure` per testo avvolto, grafici cartesiani e diagrammi di flusso nativi `tikz`.
  - *Teoremi*: ambienti formali `theorem`, `lemma`, `proposition`, `corollary`, `definition`, dimostrazione `proof` con quadratino QED finale, `example`, `remark`.
  - *Struttura*: template per articolo scientifico in italiano, capitoli `\chapter`, sezioni `\section`, `abstract`, appendici `\appendix`, frontespizio tesi universitario `titlepage`.
  - *Codice*: pseudocodice formale `algorithm` (`algorithmicx`), blocchi sorgente `listings` e `minted` con syntax highlighting, inclusione codice da file esterno `\lstinputlisting`.
  - *Liste*: elenchi puntati `itemize`, elenchi numerati `enumerate`, elenchi alfabetici `enumerate [label=(\alph*)]`, elenchi descrittivi `description`.
  - *Citazioni & BibTeX*: riferimenti `\ref`, `\eqref`, `\autoref`, citazioni `\cite`, `\citep`, `\citet`, voci BibTeX (`@article`, `@book`, `@inproceedings`, `@online`, `@phdthesis`).
  - *Riquadri*: riquadri estetici `tcolorbox`, box di allerta/attenzione, impaginazione `minipage` a 2 colonne, citazioni in blocco `quote`.
  - *Beamer*: slide di presentazione `frame`, layout a due colonne `columns`, box tematici `block` e `alertblock`.
  - *Tipografia*: note a piè di pagina `\footnote`, link ipertestuali `\href`, `\url`, stili `\textbf`, `\textit`, `\textsc`, `\textcolor`.
- **Ricerca Istantanea**: filtro full-text su nome, descrizione, pacchetto LaTeX o sintassi.
- **Filtri di Categoria & Preferiti ⭐**: salvataggio dei frammenti preferiti persistito nel browser.
- **Anteprima Placeholder Sintattica**: mostra i campi compilabili evidenziati come `<parametro>`.
- **Azioni Dirette**:
  - **"Inserisci nell'Editor"**: posiziona il template nel cursore Monaco e avvia i tabstop di navigazione tasto `Tab`.
  - **"Copia"**: copia negli appunti la versione pulita priva di marcatori di tabstop con toast di conferma.

---

### 2.4 File Tree & Workspace Management

- **Albero dei File Reattivo**:
  - Supporto per file multipli: `.tex`, `.bib`, `.sty`, `.cls`, `.txt`, `.png`, `.jpg`, `.jpeg`, `.svg`, `.pdf`.
  - Creazione rapida di nuovi file e sottocartelle (es. `sections/`, `figures/`).
  - Ridenominazione ed eliminazione file e cartelle.
  - Pulsante per comprimere/espandere tutte le cartelle aperte contemporaneamente.
  - Scorciatoia `Ctrl + \` per comprimere o espandere l'albero dei file.
- **Selezione del Documento Principale (`⭐ MAIN`)**:
  - Tre modalità di impostazione del file radice:
    1. Icona stella al passaggio del mouse su un file `.tex` nell'albero.
    2. Menu a tendina nella barra superiore accanto a "Ricompila".
    3. Selettore nel cassetto delle impostazioni di progetto.
  - Sincronizzato via CRDT: entrambi i collaboratori compilano sempre lo stesso file master.
- **Viewer Integrato per Risorse Immagine**:
  - Cliccando su un file `.png`, `.jpg`, `.svg`, l'editor mostra una scheda di anteprima visiva con dimensioni, nome, pulsante per copiare il codice `\includegraphics` pronto per LaTeX e pulsante per scaricare il file.
- **Download Progetto ZIP**:
  - Generazione al volo di un archivio ZIP contenente l'intero progetto senza passare dal server.
- **Sincronizzazione Locale Bidirezionale (P2P / Disco)**:
  - Demone locale basato su **Chokidar** che sorveglia la cartella su disco.
  - Se un file viene modificato da VS Code su disco, viene inviato al browser via Yjs.
  - Se un file viene modificato dal browser, viene salvato istantaneamente su disco.
  - **Meccanismo Anti-Loop**: previene cicli infiniti di echo tra filesystem e CRDT.
  - Filtro automatico di esclusione dei file artefatto compilatore.

---

### 2.5 Strumenti di Progetto & Modali

- **Cerca e Sostituisci nel Progetto (`Ctrl + Shift + F`)**:
  - Modal di ricerca globale su tutti i file del workspace.
  - Supporto per **Maiuscole/Minuscole** (`Aa`), **Parola Intera** (`\b`) ed **Espressioni Regolari** (`.*`).
  - Sostituzione mirata della singola occorrenza o **"Sostituisci Tutto"** su tutti i file del progetto in un solo clic.
- **Cronologia Versioni & Snapshot**:
  - Creazione manuale di punti di ripristino con nome e descrizione personalizzati (es. "Bozza inviata al relatore").
  - Timeline visiva di tutti gli snapshot salvati con data e autore.
  - Ripristino con 1 clic (`Ripristina`) che riporta l'intero workspace allo stato dello snapshot.
  - Eliminazione degli snapshot obsoleti.
- **Integrazione Git & GitHub**:
  - Rilevamento automatico del branch corrente e dell'URL remote configurato.
  - Configurazione o modifica del repository GitHub remoto.
  - Operazioni con 1 clic: **Git Pull**, **Git Push**, **Commit & Push** con messaggio personalizzato.
  - Elenco in tempo reale dei file modificati e non tracciati.
  - Console dell'output dei comandi Git con log dettagliato.
- **Finestra Condivisione & Invito Collaboratori**:
  - Rilevamento automatico dell'IP e del link **Tailscale** per collaborazione sicura cifrata WireGuard P2P.
  - Link per rete locale (stesso Wi-Fi).
  - Istruzioni pronte per far sincronizzare l'amico direttamente sul suo disco locale tramite `texsync-daemon`.
- **Pannello Scorciatoie da Tastiera (`F1` / `Ctrl + ?`)**:
  - Elenco completo e diviso per categorie di tutte le scorciatoie dell'editor, della matematica KaTeX, della compilazione, delle immagini e dei comandi Vim.
- **Layout Mobile Reattivo (< 768px)**:
  - Barra di navigazione segmentata inferiore con switch rapido tra vista **Codice**, vista **PDF**, pannello **File** e pannello **Menu**.
- **Spegnimento Sicuro del Server**:
  - Pulsante host-only nel drawer per arrestare in modo pulito il server TeXSync e chiudere tutti i demoni attivi.

---

## 📋 3. Tabella Riepilogativa delle Scorciatoie da Tastiera

| Scorciatoia | Funzionalità | Contesto |
| :--- | :--- | :--- |
| **`Ctrl + Enter`** | Avvia ricompilazione LaTeX | Globale / Editor |
| **`Ctrl + S`** | Salva e ricompila rapido | Globale / Editor |
| **`F2`** o **`Ctrl + Alt + S`** | **Apri Libreria Snippet LaTeX** | Globale / Editor |
| **`Ctrl + Shift + F`** / **`Ctrl + H`** | Cerca e sostituisci nel progetto | Globale / Editor |
| **`Shift + Alt + F`** | Formatta codice LaTeX | Monaco Editor |
| **`Ctrl + Click`** | Forward search: Naviga dal codice al PDF | Monaco Editor |
| **`Click sul PDF`** | Inverse search: Naviga dal PDF al codice sorgente | Viewer PDF |
| **`Ctrl + \`** | Mostra / Nascondi albero dei file | Globale |
| **`Ctrl + Shift + L`** | Alterna pannello Terminale Output / PDF | Globale |
| **`Ctrl + B`** | Inserisci grassetto `\textbf{...}` | Monaco Editor |
| **`Ctrl + I`** | Inserisci corsivo `\textit{...}` | Monaco Editor |
| **`Ctrl + M`** / **`Alt + M`** | Inserisci formula inline `$x$` | Monaco Editor |
| **`Ctrl + Shift + M`** | Inserisci display math `\[ ... \]` | Monaco Editor |
| **`Ctrl + Shift + E`** | Inserisci equazione numerata `\begin{equation}` | Monaco Editor |
| **`Ctrl + Shift + S`** | Inserisci nuova sezione `\section{...}` | Monaco Editor |
| **`Ctrl + Shift + U`** | Inserisci elenco puntato `\begin{itemize}` | Monaco Editor |
| **`Ctrl + Shift + O`** | Inserisci elenco numerato `\begin{enumerate}` | Monaco Editor |
| **`Ctrl + Shift + K`** | Inserisci citazione `\cite{...}` | Monaco Editor |
| **`Ctrl + V`** | Incolla immagine/screenshot da appunti | Monaco Editor |
| **`F1`** | Mostra elenco completo scorciatoie | Globale |
| **`Esc`** | Chiudi qualsiasi modale attiva (Snippet, Cerca, Snapshot, Git) | Globale |
| **`:w + Enter`** | Salva e compila documento | Modalità Vim |
