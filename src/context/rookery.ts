// The rookery: a project's memory as small Markdown notes that any model, and Obsidian, can read.
// core.md is always sent. Other notes are known by their titles and read when needed.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { named } from '../home.ts';
import { vault } from '../membrane/guard.ts';

const CORE = 'core.md', CORE_MAX = 6000;
export const folder = (cwd: string) => join(named(cwd), 'rookery');

export function ready(cwd: string) {
  const dir = folder(cwd);
  mkdirSync(dir, { recursive: true });
  // Notes describe your work, so they stay out of git unless you decide otherwise.
  const ignore = join(named(cwd), '.gitignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '*\n');
  return dir;
}

export type Note = { file: string; title: string; at: number; size: number };
export function list(cwd: string): Note[] {
  const dir = folder(cwd);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.md')).map((f) => { const s = statSync(join(dir, f.name)); return { file: f.name, title: f.name.slice(0, -3), at: s.mtimeMs, size: s.size }; }).sort((a, b) => b.at - a.at);
}
const safeName = (title: string) => title.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80);

export function readNote(cwd: string, file: string) {
  const known = list(cwd).find((n) => n.file === file || n.title.toLowerCase() === file.replace(/\.md$/, '').toLowerCase());
  return known ? readFileSync(join(folder(cwd), known.file), 'utf8') : undefined;
}
/** Notes are files that can be copied anywhere, so they are written with stand-ins. */
export function writeNote(cwd: string, title: string, text: string, tags: string[] = []) {
  const name = safeName(title);
  if (!name) throw new Error('A note needs a title');
  const head = `---\ndate: ${new Date().toISOString()}\n${tags.length ? `tags: [${tags.map(safeName).join(', ')}]\n` : ''}---\n\n`;
  writeFileSync(join(ready(cwd), `${name}.md`), head + vault.mask(text.trim()) + '\n', { mode: 0o600 });
  return `${name}.md`;
}
/** What the user typed in the app, kept exactly as typed. */
export function saveNote(cwd: string, title: string, text: string) {
  const name = safeName(title);
  if (!name || text.length > 200_000) throw new Error('That note cannot be saved');
  writeFileSync(join(ready(cwd), `${name}.md`), text, { mode: 0o600 });
}

export function find(cwd: string, query: string) {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  return list(cwd).flatMap((n) => {
    const text = readFileSync(join(folder(cwd), n.file), 'utf8'), low = `${n.title}\n${text}`.toLowerCase();
    const score = words.reduce((s, w) => s + Math.min(5, low.split(w).length - 1) + (n.title.toLowerCase().includes(w) ? 5 : 0), 0);
    return score ? [{ note: n, text, score }] : [];
  }).sort((a, b) => b.score - a.score);
}

/** The part of the memory that goes along with every request. */
export function core(cwd: string) {
  const text = readNote(cwd, CORE)?.replace(/^---\n[\s\S]*?\n---\n/, '').trim();
  return text ? text.slice(0, CORE_MAX) : '';
}

export function rookery(pi: ExtensionAPI) {
  const say = (text: string) => ({ content: [{ type: 'text' as const, text }], details: undefined });
  pi.on('before_agent_start', (event, ctx) => {
    const sections = (event.systemPromptOptions.sections ??= {});
    const rules = core(ctx.cwd), titles = list(ctx.cwd).filter((n) => n.file !== CORE).slice(0, 30).map((n) => n.title);
    if (rules) sections.project_core = rules;
    if (titles.length) sections.project_notes = `Notes about this project. Read one with recall when it bears on the task:\n${titles.map((t) => `- ${t}`).join('\n')}`;
  });
  pi.registerTool({
    name: 'recall', label: 'recall', description: 'Search the project notes, or read one by its title.', promptSnippet: 'Search the project notes',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'A title, or words to look for' } }, required: ['query'] } as any,
    async execute(_id, p: any, _s, _u, ctx) {
      const exact = readNote(ctx.cwd, p.query);
      if (exact) return say(exact);
      const found = find(ctx.cwd, p.query).slice(0, 4);
      return say(found.length ? found.map((f) => `# ${f.note.title}\n${f.text.slice(0, 1500)}`).join('\n\n') : 'No note about that');
    },
  });
  pi.registerTool({
    name: 'note', label: 'note', description: 'Write a short project note that will still matter in a later session: a decision and its reason, how something works, what to avoid. The same title replaces the note. Link other notes with [[title]].', promptSnippet: 'Remember something about the project',
    parameters: { type: 'object', properties: { title: { type: 'string' }, text: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } }, required: ['title', 'text'] } as any,
    async execute(_id, p: any, _s, _u, ctx) {
      if (safeName(p.title).toLowerCase() === 'core') throw new Error('core.md belongs to the user');
      return say(`Kept as ${writeNote(ctx.cwd, p.title, p.text, p.tags)}`);
    },
  });
  pi.on('session_compact', (event, ctx) => {
    try { writeNote(ctx.cwd, `Session ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}`, event.compactionEntry.summary, ['compact']); }
    catch (error) { if (ctx.hasUI) ctx.ui.notify(`The note was not saved: ${error instanceof Error ? error.message : error}`, 'warning'); }
  });
}
