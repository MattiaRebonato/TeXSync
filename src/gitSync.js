import { exec } from 'node:child_process';
import util from 'node:util';

const execAsync = util.promisify(exec);

export class GitSync {
  constructor(projectDir, intervalMinutes = 5) {
    this.projectDir = projectDir;
    this.intervalMs = Math.max(1, intervalMinutes) * 60 * 1000;
    this.timer = null;
    this.isStopping = false;
  }

  async isGitRepo() {
    try {
      await execAsync('git rev-parse --is-inside-work-tree', { cwd: this.projectDir });
      return true;
    } catch {
      return false;
    }
  }

  async initRepoIfMissing() {
    const isRepo = await this.isGitRepo();
    if (!isRepo) {
      try {
        console.log('[GitSync] Initializing local git repository for project history...');
        await execAsync('git init', { cwd: this.projectDir });
        await execAsync('git branch -M main', { cwd: this.projectDir }).catch(() => {});
      } catch (err) {
        console.warn('[GitSync] Could not initialize git repo:', err.message);
      }
    }
  }

  async getStatus() {
    const isRepo = await this.isGitRepo();
    if (!isRepo) {
      return { isRepo: false, branch: null, clean: true, files: [], remoteUrl: null };
    }

    try {
      let branch = 'main';
      try {
        const { stdout: branchOut } = await execAsync('git rev-parse --abbrev-ref HEAD', { cwd: this.projectDir });
        branch = branchOut.trim() || 'main';
      } catch {}

      let remoteUrl = null;
      try {
        const { stdout: remoteOut } = await execAsync('git remote get-url origin', { cwd: this.projectDir });
        remoteUrl = remoteOut.trim();
      } catch {}

      const { stdout: statusOut } = await execAsync('git status --porcelain', { cwd: this.projectDir });
      const files = statusOut
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const status = l.substring(0, 2).trim();
          const file = l.substring(2).trim();
          return { status, file };
        });

      return {
        isRepo: true,
        branch,
        clean: files.length === 0,
        files,
        remoteUrl
      };
    } catch (err) {
      return { isRepo: true, error: err.message, clean: false, files: [] };
    }
  }

  async setRemote(url) {
    try {
      const isRepo = await this.isGitRepo();
      if (!isRepo) await this.initRepoIfMissing();
      const cleanUrl = (url || '').trim();
      if (!cleanUrl) return { success: false, message: 'URL del remote GitHub non valido o vuoto.' };

      try {
        await execAsync(`git remote set-url origin "${cleanUrl}"`, { cwd: this.projectDir });
      } catch {
        await execAsync(`git remote add origin "${cleanUrl}"`, { cwd: this.projectDir });
      }
      return { success: true, message: `Remote origin impostato su: ${cleanUrl}` };
    } catch (err) {
      return { success: false, message: `Errore impostazione remote: ${err.message}` };
    }
  }

  async pull() {
    try {
      const isRepo = await this.isGitRepo();
      if (!isRepo) return { success: false, message: 'La cartella non è un repository Git.' };

      const { stdout, stderr } = await execAsync('git pull', { cwd: this.projectDir });
      const output = (stdout || stderr || 'Già aggiornato.').trim();
      return { success: true, message: output };
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  async push() {
    try {
      const isRepo = await this.isGitRepo();
      if (!isRepo) return { success: false, message: 'La cartella non è un repository Git.' };

      let branch = 'main';
      try {
        const { stdout } = await execAsync('git rev-parse --abbrev-ref HEAD', { cwd: this.projectDir });
        branch = stdout.trim() || 'main';
      } catch {}

      let pushCmd = `git push -u origin ${branch}`;
      try {
        const { stdout, stderr } = await execAsync(pushCmd, { cwd: this.projectDir });
        const output = (stdout || stderr || 'Push eseguito con successo!').trim();
        return { success: true, message: output };
      } catch (pushErr) {
        // Fallback to standard git push
        const { stdout, stderr } = await execAsync('git push', { cwd: this.projectDir });
        const output = (stdout || stderr || 'Push eseguito con successo!').trim();
        return { success: true, message: output };
      }
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  async commitAndPush(message) {
    try {
      const isRepo = await this.isGitRepo();
      if (!isRepo) {
        await this.initRepoIfMissing();
      }

      await execAsync('git add -A', { cwd: this.projectDir });
      const commitMsg = message && message.trim() ? message.trim() : `Aggiornamento TeXSync: ${new Date().toLocaleString('it-IT')}`;
      try {
        await execAsync(`git commit -m "${commitMsg.replace(/"/g, '\\"')}"`, { cwd: this.projectDir });
      } catch {
        // Nothing new to commit
      }

      const { stdout, stderr } = await execAsync('git push', { cwd: this.projectDir });
      const output = (stdout || stderr || 'Commit e Push eseguiti con successo!').trim();
      return { success: true, message: output };
    } catch (err) {
      return { success: false, message: err.message };
    }
  }

  async commitChanges() {
    try {
      const { stdout: status } = await execAsync('git status --porcelain', { cwd: this.projectDir });
      if (!status.trim()) {
        return; // Nothing changed
      }

      const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19);
      await execAsync('git add -A', { cwd: this.projectDir });
      await execAsync(`git commit -m "Auto-checkpoint: ${timestamp}"`, { cwd: this.projectDir });
      console.log(`[GitSync] Created Git checkpoint: "${timestamp}"`);
    } catch (err) {
      console.warn('[GitSync] Git commit skipped:', err.message);
    }
  }

  async start() {
    await this.initRepoIfMissing();
    this.timer = setInterval(() => {
      if (!this.isStopping) {
        this.commitChanges();
      }
    }, this.intervalMs);
  }

  stop() {
    this.isStopping = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
