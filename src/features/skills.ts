// Skills that come with a project, from .agents/skills and .claude/skills. They are instructions somebody else may have written,
// so they are used only after you said so, once for each project.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadSkillsFromDir, type ExtensionAPI, type Skill } from '@earendil-works/pi-coding-agent';
import { ask, canAsk } from '../ask.ts';
import { rightsOf } from './rights.ts';
import { HOME } from '../state.ts';
import { real } from './gate.ts';

const FILE = join(HOME, 'skills.json'), PLACES = ['.agents/skills', '.claude/skills'], MOST = 40, LONG = 240, WAIT = 60_000;
const read = (): Record<string, boolean> => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return {}; } };

/** The project a folder belongs to: up to where git starts, or the folder itself. */
function rootOf(cwd: string) { for (let d = real(cwd); ; d = dirname(d)) { if (existsSync(join(d, '.git'))) return d; if (dirname(d) === d) return real(cwd); } }
export const trusted = (cwd: string): boolean | undefined => read()[rootOf(cwd)];
export function trust(cwd: string, on: boolean) { writeFileSync(FILE, JSON.stringify({ ...read(), [rootOf(cwd)]: on }), { mode: 0o600 }); }

export function projectSkills(cwd: string): Skill[] {
  const found = new Map<string, Skill>();
  for (const at of new Set([real(cwd), rootOf(cwd)])) for (const place of PLACES) {
    const dir = join(at, place); if (!existsSync(dir)) continue;
    for (const s of loadSkillsFromDir({ dir, source: 'project' }).skills) if (!found.has(s.name) && found.size < MOST) found.set(s.name, s);
  }
  return [...found.values()];
}

/** Yours, for every project. pi loads them by itself. */
export const ownSkills = (agentDir: string): Skill[] => { const dir = join(agentDir, 'skills'); return existsSync(dir) ? loadSkillsFromDir({ dir, source: 'user' }).skills : []; };

export function skills(pi: ExtensionAPI) {
  const asked = new Set<string>();
  pi.on('before_agent_start', async (event, ctx) => {
    const list = projectSkills(ctx.cwd); if (!list.length) return;
    const root = rootOf(ctx.cwd), free = rightsOf(ctx) === 'bypass';
    if (trusted(ctx.cwd) === undefined && !free && !asked.has(root) && canAsk(ctx)) {
      asked.add(root);
      const answer = ask(ctx, [{ name: 'Use', value: true, key: 'y' }, { name: 'Do not use', value: false, key: 'n' }], { title: list.length === 1 ? 'This project brings a skill' : `This project brings ${list.length} skills`, body: `Instructions the agent reads when a task fits:\n${list.map((s) => `${s.name}: ${s.description.slice(0, 120)}`).join('\n')}` }).then((on) => { if (on !== undefined) trust(ctx.cwd, on); });
      // A session nobody watches goes on without them.
      let timer: NodeJS.Timeout | undefined; await Promise.race([answer, new Promise<void>((ok) => { timer = setTimeout(ok, WAIT); timer.unref(); })]); clearTimeout(timer);
    }
    // In bypass they are used without a question, and a no from before still counts.
    if (!(trusted(ctx.cwd) ?? free)) return;
    const have = new Set(event.systemPromptOptions.skills?.map((s) => s.name));
    (event.systemPromptOptions.skills ??= []).push(...list.filter((s) => !have.has(s.name)).map((s) => ({ ...s, description: s.description.length > LONG ? `${s.description.slice(0, LONG - 1)}…` : s.description })));
  });
}
