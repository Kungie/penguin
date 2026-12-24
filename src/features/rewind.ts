// /rewind: every message you send is a checkpoint of the files and the chat.
// Files are kept in a git repository of Waddle's own, next to your project's git and never in it.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import type { ExtensionAPI, ExtensionCommandContext } from '@earendil-works/pi-coding-agent';
import { CALM } from '../safegit.ts';
import { HOME } from '../state.ts';
import { ask } from '../ask.ts';

const TYPE = 'penguin.checkpoint';

export class Checkpoints {
  #cwd: string;
  #dir: string;
  constructor(cwd: string) {
    this.#cwd = realpathSync(cwd);
    this.#dir = join(HOME, 'checkpoints', createHash('sha256').update(this.#cwd).digest('hex').slice(0, 16));
  }

  /** A home folder or a disk is not a project. */
  get usable() { return this.#cwd !== realpathSync(homedir()) && this.#cwd !== resolve('/') && !HOME.startsWith(this.#cwd + sep); }

  #git(args: string[], input?: string): Promise<string> {
    const env: NodeJS.ProcessEnv = { ...process.env, GIT_DIR: this.#dir, GIT_WORK_TREE: this.#cwd, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0' };
    for (const k of ['GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_COMMON_DIR', 'GIT_NAMESPACE']) delete env[k];
    return new Promise((ok, no) => {
      const child = execFile('git', [...CALM.slice(0, 2), '-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', '-c', 'gc.auto=0', ...args], { cwd: this.#cwd, env, timeout: 20_000, maxBuffer: 64 << 20 }, (error, out, err) => (error ? no(new Error(err.trim() || error.message)) : ok(out)));
      child.stdin?.on('error', () => {});
      child.stdin?.end(input);
    });
  }

  async save(): Promise<string> {
    if (!existsSync(join(this.#dir, 'HEAD'))) {
      mkdirSync(this.#dir, { recursive: true, mode: 0o700 });
      await this.#git(['init', '-q']);
      mkdirSync(join(this.#dir, 'info'), { recursive: true });
      writeFileSync(join(this.#dir, 'info', 'exclude'), 'node_modules/\n.venv/\n.DS_Store\n.waddle/\n.penguin/\n');
    }
    await this.#git(['add', '-A', '--ignore-errors', '.']);
    const tree = (await this.#git(['write-tree'])).trim();
    // A ref keeps the files from being cleaned up.
    await this.#git(['update-ref', `refs/penguin/${tree}`, tree]);
    return tree;
  }

  /** Files that differ between a checkpoint and now. */
  async changed(tree: string): Promise<{ now: string; files: string[] }> {
    const now = await this.save();
    return { now, files: (await this.#git(['diff-tree', '-r', '--no-renames', '--name-only', '-z', tree, now])).split('\0').filter(Boolean) };
  }

  async restore(tree: string, now: string) {
    const added = (await this.#git(['diff-tree', '-r', '--no-renames', '--name-only', '--diff-filter=A', '-z', tree, now])).split('\0').filter(Boolean);
    const others = (await this.#git(['diff-tree', '-r', '--no-renames', '--name-only', '--diff-filter=d', '-z', now, tree])).split('\0').filter(Boolean);
    for (const file of added) try { unlinkSync(join(this.#cwd, file)); } catch { /* already gone, or a folder */ }
    await this.#git(['read-tree', tree]);
    if (others.length) await this.#git(['checkout-index', '-f', '-z', '--stdin'], others.join('\0') + '\0');
  }
}

export function rewind(pi: ExtensionAPI) {
  let points: Checkpoints | undefined;
  let told = false;
  pi.on('session_start', (_event, ctx) => { points = new Checkpoints(ctx.cwd); told = false; });

  pi.on('before_agent_start', async (_event, ctx) => {
    if (!points?.usable) return;
    try { pi.appendEntry(TYPE, { tree: await points.save() }); }
    catch (error) {
      if (!told && ctx.hasUI) ctx.ui.notify(`No checkpoint: ${error instanceof Error ? error.message.split('\n')[0] : error}`, 'warning');
      told = true;
    }
  });

  pi.registerCommand('rewind', {
    description: 'Back to a checkpoint',
    handler: async (_args, ctx: ExtensionCommandContext) => {
      await ctx.waitForIdle();
      let tree: string | undefined;
      const rows: { name: string; note: string; value: { id: string; tree: string | undefined } }[] = [];
      for (const entry of ctx.sessionManager.getBranch() as any[]) {
        if (entry.type === 'custom' && entry.customType === TYPE) tree = entry.data?.tree;
        if (entry.type !== 'message' || entry.message.role !== 'user') continue;
        const c = entry.message.content, text = typeof c === 'string' ? c : c.filter((b: any) => b.type === 'text').map((b: any) => b.text).join(' ');
        rows.unshift({ name: text.trim() || 'Image', note: ago(entry.message.timestamp), value: { id: entry.id, tree } });
        tree = undefined;
      }
      if (!rows.length) return ctx.ui.notify('No checkpoints yet', 'info');
      const point = await ask(ctx, rows, { typed: '/rewind' });
      if (!point) return;
      if (point.tree && points) {
        const { now, files } = await points.changed(point.tree);
        if (files.length) {
          const answer = await ask(ctx, [
            { name: 'Files and chat', note: `${files.length} ${files.length === 1 ? 'file goes' : 'files go'} back`, value: 'both', key: 'f' },
            { name: 'Chat only', note: 'files stay as they are', value: 'chat', key: 'c' },
            { name: 'Cancel', note: '', value: 'no', key: 'n' },
          ], { title: 'Go back to this point', body: files.join('\n') });
          if (!answer || answer === 'no') return;
          if (answer === 'both') await points.restore(point.tree, now);
        }
      }
      await ctx.navigateTree(point.id, { summarize: false });
    },
  });
}

export function ago(time: number) {
  const s = Math.max(0, Math.round((Date.now() - time) / 1000));
  return s < 60 ? 'just now' : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
}
