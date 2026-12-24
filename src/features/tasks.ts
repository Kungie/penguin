// /tasks: commands that keep running while the work goes on, such as a dev server.
import { spawn, type ChildProcess } from 'node:child_process';
import type { ExtensionAPI, ExtensionCommandContext } from '@earendil-works/pi-coding-agent';
import { ask } from '../ask.ts';
import { canBox, hint, REACH, reachOf, shellFor, type Reach } from './box.ts';
import { ago } from './rewind.ts';
import { forFriend } from './rights.ts';

type Task = { id: number; command: string; child: ChildProcess; output: string; started: number; code?: number | string };
const KEEP = 48 * 1024;

const every = new Set<Tasks>();
/** A command runs in the background of some session. */
export const running = () => [...every].some((t) => t.list.some((x) => x.code === undefined));

export class Tasks {
  #all = new Map<number, Task>();
  #next = 1;
  constructor() { every.add(this); }

  start(command: string, cwd: string, reach: Reach = 'folder', friend = false): Task {
    const { bin, args, env } = shellFor(command, cwd, reach, undefined, friend);
    const child = spawn(bin, args, { cwd, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const task: Task = { id: this.#next++, command, child, output: '', started: Date.now() };
    const add = (data: Buffer) => { task.output = (task.output + data.toString('utf8')).slice(-KEEP); };
    child.stdout!.on('data', add); child.stderr!.on('data', add);
    child.on('error', (e) => { task.code = e.message; });
    child.on('exit', (code, signal) => { task.code ??= code ?? signal ?? 0; });
    this.#all.set(task.id, task);
    return task;
  }
  get(id: number) { return this.#all.get(id); }
  get list() { return [...this.#all.values()].reverse(); }
  stop(task: Task) {
    if (task.code !== undefined || !task.child.pid) return;
    const kill = (signal: NodeJS.Signals) => { try { process.kill(-task.child.pid!, signal); } catch { /* gone */ } };
    kill('SIGTERM');
    setTimeout(() => { if (task.code === undefined) kill('SIGKILL'); }, 2000).unref();
  }
  stopAll(now = false) {
    for (const t of this.#all.values()) if (t.code === undefined && t.child.pid) try { process.kill(-t.child.pid, now ? 'SIGKILL' : 'SIGTERM'); } catch { /* gone */ }
  }
}

const status = (t: Task) => (t.code === undefined ? 'running' : t.code === 0 ? 'done' : `stopped, ${t.code}`);

export function tasks(pi: ExtensionAPI) {
  const all = new Tasks();
  process.once('exit', () => all.stopAll(true));
  pi.on('session_shutdown', (event) => { if (event.reason === 'quit') { all.stopAll(); every.delete(all); } });

  const text = (t: string) => ({ content: [{ type: 'text' as const, text: t }], details: undefined });
  pi.registerTool({
    name: 'task',
    label: 'task',
    description: 'Run a shell command in the background, for servers, watchers and long jobs. start returns an id at once, read gives the newest output, stop ends it. All end when Waddle closes.',
    promptSnippet: 'Run, read and stop background commands',
    parameters: { type: 'object', properties: { action: { type: 'string', enum: ['start', 'read', 'stop'] }, command: { type: 'string', description: 'For start' }, id: { type: 'integer', description: 'For read and stop' }, ...(canBox && { reach: { type: 'string', enum: REACH.reach.enum, description: 'As for bash' } }) }, required: ['action'] } as any,
    async execute(_id, params: any, _signal, _update, ctx) {
      if (params.action === 'start') {
        if (!params.command) throw new Error('start needs a command');
        const task = all.start(params.command, ctx.cwd, reachOf(params), forFriend(ctx));
        await new Promise((r) => setTimeout(r, 800));
        return text(`Task ${task.id}: ${status(task)}\n${task.output}${hint(task.output, reachOf(params))}`);
      }
      const task = all.get(params.id);
      if (!task) throw new Error(`No task ${params.id}`);
      if (params.action === 'stop') { all.stop(task); return text(`Task ${task.id}: stopping`); }
      return text(`Task ${task.id}: ${status(task)}\n${task.output || '(no output yet)'}`);
    },
  });

  pi.registerCommand('tasks', {
    description: 'Background work',
    handler: async (_args, ctx: ExtensionCommandContext) => {
      if (!all.list.length) return ctx.ui.notify('Nothing runs in the background', 'info');
      const task = await ask(ctx, all.list.map((t) => ({ name: t.command, note: `${status(t)}, ${ago(t.started)}`, value: t })), { typed: '/tasks' });
      if (!task) return;
      const running = task.code === undefined;
      const answer = await ask(ctx, [{ name: 'Back', value: 'back', key: 'b' }, ...(running ? [{ name: 'Stop', note: 'end this command', value: 'stop', key: 's' }] : [])], { title: task.command, body: task.output.trimEnd().split('\n').slice(-12).join('\n') || 'No output yet' });
      if (answer === 'stop') all.stop(task);
    },
  });
}
