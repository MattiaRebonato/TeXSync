#!/usr/bin/env node
import path from 'node:path';
import { Command } from 'commander';
import { SyncEngine } from './syncEngine.js';
import { GitSync } from './gitSync.js';
import { DEFAULT_PORT, DEFAULT_ROOM } from './constants.js';

const program = new Command();

program
  .name('texsync-daemon')
  .description('Two-way CRDT LaTeX directory synchronizer for VS Code & local compilation')
  .argument('[projectDir]', 'Local project directory (positional fallback)')
  .argument('[roomName]', 'Room identifier (positional fallback)')
  .argument('[userName]', 'User display name (positional fallback)')
  .option('-d, --dir <path>', 'Local project directory to synchronize')
  .option('-s, --server <url>', 'TeXSync server URL (ws:// or wss://)', `ws://localhost:${DEFAULT_PORT}`)
  .option('-r, --room <name>', 'Project room identifier')
  .option('-u, --user <name>', 'User display name for collaboration')
  .option('-c, --color <hex>', 'User cursor/awareness color (e.g. #3b82f6)')
  .option('-g, --git', 'Enable automatic local Git commit checkpoints', false)
  .option('--git-interval <minutes>', 'Interval in minutes for Git checkpoints', '5')
  .allowUnknownOption(true)
  .parse(process.argv);

const opts = program.opts();
const [posDir, posRoom, posUser] = program.args;

// Determine final values with flexible fallback (flags > positional > defaults)
const rawDir = opts.dir || posDir || process.cwd();
const projectDir = path.resolve(rawDir);
const roomName = opts.room || posRoom || DEFAULT_ROOM;
const userName = opts.user || posUser || process.env.USERNAME || process.env.USER || 'Author';

console.log('\n======================================================');
console.log('🔄 TeXSync Collaborative Daemon');
console.log(`📁 Project Folder:  ${projectDir}`);
console.log(`🌐 Server Relay:   ${opts.server}`);
console.log(`🔑 Room:           ${roomName}`);
console.log(`👤 User:           ${userName}`);
console.log(`🌱 Git Auto-save:  ${opts.git ? `Enabled (every ${opts.gitInterval}m)` : 'Disabled'}`);
console.log('======================================================\n');

const engine = new SyncEngine({
  projectDir,
  serverUrl: opts.server,
  roomName,
  userName,
  userColor: opts.color
});

let gitSync = null;
if (opts.git) {
  gitSync = new GitSync(projectDir, Number(opts.gitInterval));
}

async function run() {
  await engine.start();
  if (gitSync) {
    await gitSync.start();
  }

  console.log('✨ Sync daemon running. Keep this terminal open while working in VS Code.\n');
}

const shutdown = async () => {
  console.log('\nStopping TeXSync daemon...');
  if (gitSync) gitSync.stop();
  await engine.stop();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

run().catch((err) => {
  console.error('Fatal error starting daemon:', err);
  process.exit(1);
});
