# 🚀 TeXSync — Overleaf Simulator Potenziato

**TeXSync** trasforma qualsiasi cartella del tuo computer in un ambiente stile **Overleaf** collaborativo in tempo reale, completamente gratuito e senza dipendenze cloud.

- **Comando Singolo (`texsync`)**: avvia server, sincronizzazione disco locale e interfaccia web in un colpo solo.
- **Vero Overleaf nel Browser**: Monaco Editor (lo stesso motore di VS Code), cursori colorati in tempo reale dell'amico, visualizzatore PDF live, pulsante di ricompilazione con `Ctrl+Enter`.
- **Compilazione Nativa Locale**: usa il tuo `latexmk` / `pdflatex` già presente sul PC. Nessun limite di timeout o abbonamento.
- **Sincronizzazione su Disco Locale**: i file esistono realmente sul disco di entrambi i computer, permettendo di usare indifferentemente la Web UI oppure **VS Code + LaTeX Workshop**.
- **Riconciliazione CRDT priva di conflitti**: basata su [Yjs](https://yjs.dev/) e `diff-match-patch`. Nessun conflitto di merge Git.
- **Supporto Completo Multi-File**: `\input`, `\include`, `references.bib`, cartelle e immagini caricate via drag-and-drop.
- **Condivisione con 1 Click**: rilevamento automatico dell'IP **Tailscale** per invitare l'amico in totale sicurezza.

---

## ⚡ Avvio Super Semplificato (1 Solo Comando!)

### 1. Sul tuo Computer
Posizionati nella cartella dei tuoi appunti o della tua tesi e digita:

```bash
texsync
```
*(Oppure `texsync "C:\percorso\della\tua\cartella"`)*.

Cosa succede automaticamente:
1. Si avvia il server relay e il motore di compilazione locale.
2. Si attiva il demone di sincronizzazione sulla tua cartella.
3. Il tuo browser predefinito si apre direttamente su `http://localhost:1234`.
4. Il terminale mostra il link pronto da copiare per il tuo amico!

---

### 2. Sul Computer del tuo Amico

L'amico ha due possibilità:

- **Opzione Web (Zero Installazione)**:  
  Apre semplicemente il link Tailscale nel suo browser (es. `http://100.x.y.z:1234`). Può iniziare subito a scrivere con te, vedere il tuo cursore e visualizzare il PDF compilato.
  
- **Opzione VS Code (File su disco locale anche per lui)**:  
  Se vuole compilare anche lui da VS Code sul suo PC, apre il suo terminale ed esegue:
  ```bash
  texsync-daemon --server ws://100.x.y.z:1234 --room "nome-cartella"
  ```
  Tutti i file `.tex`, `.bib` e le immagini appariranno sul suo disco in tempo reale!

---

## 🌐 Collaborare tra 2 Reti Differenti (Casa, Università, Hotspot)

Se tu e il tuo amico **non siete sullo stesso Wi-Fi** (ad esempio uno è a casa e l'altro all'università sotto rete *eduroam*, o connesso da hotspot 4G/5G), hai a disposizione due metodi gratuiti e immediati:

### Metodo 1: Tailscale (Consigliato — Connessione Privata Cifrata P2P)
Funziona attraverso qualsiasi firewall, NAT universitario e connessione dati:
1. Entrambi installate [Tailscale](https://tailscale.com/) (gratuito per uso personale).
2. L'host apre la dashboard di Tailscale, clicca sulla riga del proprio PC su **Share...** e invia il link di invito all'amico (oppure l'amico entra nella stessa tailnet).
3. Una volta accettato, l'amico usa l'IP Tailscale dell'host (es. `http://100.x.y.z:1234`).
*Vantaggio: Connessione diretta peer-to-peer crittografata WireGuard, senza passare da server terzi e con latenza minima.*

### Metodo 2: Tunnel Cloudflare / Localtunnel (Zero installazioni per l'amico!)
Se l'amico non vuole installare nulla e vuole solo cliccare su un link dal browser o da VS Code:
1. Sul tuo computer apri un terminale ed esegui un tunnel temporaneo gratuito:
   ```bash
   npx localtunnel --port 1234
   ```
   oppure con il tool ufficiale Cloudflare:
   ```bash
   cloudflared tunnel --url http://localhost:1234
   ```
2. Il terminale restituirà un link pubblico sicuro HTTPS (es. `https://random-words.trycloudflare.com`).
3. Manda questo link all'amico: funzionerà istantaneamente da qualsiasi rete o computer nel mondo!

---

## 🌟 Le Funzionalità della Nuova Interfaccia Web

- **Pulsante "Ricompila" Overleaf**: premi il pulsante verde o la scorciatoia `Ctrl + Enter` per compilare con `latexmk` sul tuo computer.
- **Visualizzatore PDF Integrato**: il PDF si aggiorna automaticamente ad ogni compilazione con controlli Zoom (`+`, `-`, `100%`) e pulsante di download immediato.
- **Navigatore Errori & Gutter Markers**: se c'è un errore LaTeX nel codice, la Web UI mostra il numero di errori in rosso e sottolinea la riga esatta in Monaco. Cliccando sull'errore vieni teletrasportato alla riga incriminata!
- **Toolbar Formattazione Rapida**: pulsanti per inserire formule inline `$x$`, equazioni numerate `\begin{equation}`, frazioni `\frac{a}{b}`, elenchi puntati `\itemize`, citazioni `\cite` e sezioni.
- **Libreria Snippet LaTeX (`F2` o `Ctrl + Alt + S`)**: catalogo interattivo completo con oltre 50 frammenti scientifici pronti all'uso (matrici, equazioni, grafici TikZ, tabelle `booktabs`, teoremi, pseudocodice algoritmi, slide Beamer, BibTeX e pacchetti richiesti), con ricerca istantanea, anteprima con placeholder evidenziati, pulsante di inserimento diretto in Monaco Editor, copia negli appunti e salvataggio tra i preferiti ⭐.
- **Drag & Drop Upload**: trascina immagini (`.png`, `.jpg`, `.pdf`) direttamente sulla barra dei file per renderle disponibili e sincronizzate sul disco di entrambi.
- **Download Progetto ZIP**: esporta l'intero archivio del progetto con un clic grazie al generatore ZIP istantaneo.
- **Contatore Parole e Caratteri**: visualizzazione in tempo reale nella barra di stato inferiore.
- **Pannello Ridimensionabile**: trascina la barra centrale per allargare l'editor o l'anteprima PDF a piacimento.

---

## 💻 Integrazione con VS Code & LaTeX Workshop

Se preferisci scrivere da VS Code invece che dal browser:
1. Apri la cartella del tuo progetto in VS Code.
2. Le impostazioni in [`.vscode/settings.json`](file:///c:/Project/Overleaf%20simulator/.vscode/settings.json) sono già configurate per salvare e compilare in automatico con `latexmk`.
3. Qualsiasi modifica salvata in VS Code si riflette **in tempo reale** sia sul disco dell'amico, sia sulla Web UI Overleaf aperta nel browser!

---

## ⚙️ Selezione del Documento Principale (File da Compilare)

Puoi specificare qual è il file radice da compilare in **3 modi diversi**:

1. **Dal selettore rapido in alto**: Nel centro della barra superiore, accanto al pulsante verde *Ricompila*, trovi il menu a tendina 📄 con tutti i file `.tex` del progetto. Seleziona il file desiderato.
2. **Dall'albero dei file a sinistra**: Passa il cursore su qualsiasi file `.tex` e clicca sull'icona della stella **⭐** (*"Imposta come documento principale"*). Il file selezionato mostrerà il badge verde `⭐ MAIN`.
3. **Dal Menu Impostazioni (in stile Overleaf)**: Clicca sul pulsante **Menu** in alto a sinistra. Si aprirà il pannello laterale dove puoi:
   - Scegliere il **Documento Principale** (`mainFile`).
   - Scegliere il **Compilatore LaTeX** (`latexmk`, `pdflatex` o `xelatex`).
   - Attivare o disattivare la **Compilazione automatica**.

> **Nota:** La scelta del file principale e del compilatore viene sincronizzata in tempo reale con il tuo amico via Yjs, così entrambi compilerete sempre lo stesso documento radice!

---

## 🧪 Test di Sincronizzazione

Il progetto è validato con una suite completa di test di integrazione in [tests/sync.test.js](file:///c:/Project/Overleaf%20simulator/tests/sync.test.js):

```bash
npm test
```

Verifica:
- Convergenza priva di conflitti su modifiche concorrenti (CRDT).
- Sincronizzazione disco a disco tra computer differenti.
- Gestione di sottocartelle e file multipli (`\input`).
- Scarto automatico dei file di build temporanei (`.aux`, `.log`, `.fls`, `.fdb_latexmk`).
- Soppressione automatica degli echo infiniti tra disco e CRDT.
- Trasferimento di asset binari (figure e grafici).
