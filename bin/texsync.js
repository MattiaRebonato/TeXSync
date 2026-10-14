#!/usr/bin/env node
import path from 'node:path';
import fs from 'node:fs';
import { exec } from 'node:child_process';
import { Command } from 'commander';
import { createServer } from '../src/server.js';
import { SyncEngine } from '../src/syncEngine.js';
import { GitSync } from '../src/gitSync.js';
import { getNetworkInfo } from '../src/networkUtils.js';
import { DEFAULT_PORT, DEFAULT_ROOM } from '../src/constants.js';

const program = new Command();

program
  .name('texsync')
  .description('All-in-one Overleaf Simulator: Server + Local Folder Daemon + Web UI in a single command')
  .argument('[projectDir]', 'Path to the local LaTeX project directory', '.')
  .option('-p, --port <number>', 'Port for the server and web UI', DEFAULT_PORT)
  .option('-r, --room <name>', 'Project room name (defaults to current folder name)')
  .option('-u, --user <name>', 'Your collaborative username', process.env.USERNAME || process.env.USER || 'Author')
  .option('-g, --git', 'Enable periodic git auto-checkpoints', false)
  .option('--no-browser', 'Do not automatically open the browser')
  .parse(process.argv);

const opts = program.opts();
const rawDir = program.args[0] || opts.dir || '.';
const projectDir = path.resolve(rawDir);
const port = Number(opts.port);
const folderBase = path.basename(projectDir);
const safeRoom = folderBase && folderBase !== '.' ? folderBase.replace(/[^a-zA-Z0-9_-]/g, '_') : DEFAULT_ROOM;
const roomName = opts.room || safeRoom;
const userName = opts.user;

if (!fs.existsSync(projectDir)) {
  console.error(`[TeXSync] Errore: la cartella '${projectDir}' non esiste.`);
  process.exit(1);
}


async function main() {
  console.log('\n======================================================');
  console.log('🚀 Avvio di TeXSync — Overleaf Simulator');
  console.log(`📁 Cartella Progetto:  ${projectDir}`);
  console.log(`🔑 Stanza Progetto:    ${roomName}`);
  console.log(`👤 Utente:             ${userName}`);
  console.log('======================================================\n');

  // 1. Start Relay + Compiler + Web Server
  const serverInstance = createServer({ port, projectDir });
  await serverInstance.start();

  // Link physical directory to room for instant compiling and disk authority
  const room = serverInstance.getOrCreateRoom(roomName);
  if (room) {
    room.projectDir = projectDir;
  }

  // 2. Start local disk sync engine directly sharing room.doc (single source of truth)
  const engine = new SyncEngine({
    projectDir,
    doc: room.doc,
    awareness: room.awareness,
    roomName,
    userName
  });
  await engine.start();
  if (room) {
    room.syncEngine = engine;
  }

  // 3. Optional Git sync
  let gitSync = null;
  if (opts.git) {
    gitSync = new GitSync(projectDir, 5);
    await gitSync.start();
  }

  const net = getNetworkInfo(port);
  const webUrl = `${net.localUrl}/?room=${encodeURIComponent(roomName)}`;

  console.log(`\n✨ Progetto pronto!`);
  console.log(`💻 Apri nel browser:  ${webUrl}`);
  if (net.tailscaleUrl) {
    console.log(`🔗 Link per il tuo amico (Tailscale): ${net.tailscaleUrl}/?room=${encodeURIComponent(roomName)}`);
  } else if (net.lanUrl) {
    console.log(`🌐 Link LAN: ${net.lanUrl}/?room=${encodeURIComponent(roomName)}`);
  }
  console.log(`📝 Puoi modificare i file anche da VS Code: la sincronizzazione è bidirezionale!\n`);

  // 4. Open default browser automatically
  if (opts.browser) {
    const startCmd = process.platform === 'win32' ? 'start' : (process.platform === 'darwin' ? 'open' : 'xdg-open');
    exec(`${startCmd} ${webUrl}`);
  }

  // Graceful shutdown
  const shutdown = async () => {
    console.log('\nChiusura di TeXSync...');
    if (gitSync) gitSync.stop();
    await engine.stop();
    await serverInstance.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[TeXSync] Fatal error:', err);
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  console.error('[TeXSync] Uncaught exception:', err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[TeXSync] Unhandled rejection:', reason?.message || reason);
});
