// Asks before anything changes or leaves. What it asks depends on the mode, the rights and the permissions in settings.
import { lstatSync, readlinkSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { ask, canAsk } from '../ask.ts';
import { vault } from '../membrane/guard.ts';
import { near } from '../near.ts';
import { get as setting } from '../settings.ts';
import { HOME, idOf, state, type Mode } from '../state.ts';
import { boxed, reachOf } from './box.ts';
import { forFriend, rightsOf } from './rights.ts';
import { signIns } from './signins.ts';

const READS = new Set(['read', 'grep', 'find', 'ls']);
const WRITES = new Set(['edit', 'write']);
/** Waddle's own tools that touch nothing but Waddle's notes and lists. */
const OWN = new Set(['steps', 'recall', 'note', 'agent', 'show', 'question', 'tool_search']);
export const PLAN_TOOLS = ['read', 'grep', 'find', 'ls', 'recall', 'steps', 'agent', 'show', 'question'];

/** Commands that only look, with no way to write, chain or run something else. */
const LOOKS = /^(?:pwd|ls(?: -[alh1]+)?(?: (?!-)[\w./-]+)?|git status(?: (?:-s|--short))?|git log --oneline(?: -\d+)?)$/;


/**
 * Where a path really leads. The system is asked for the name as it is on the disk: on a Mac and on Windows `.WADDLE` opens
 * `.waddle`, and comparing the letters would not see that. A link leads where it points, also when nothing is there yet.
 */
export function real(path: string, links = 40): string {
  try { return realpathSync.native(path); } catch { /* not there, or a link to something that is not */ }
  let to: string | undefined; try { to = readlinkSync(path); } catch { /* no link */ }
  const up = dirname(path);
  if (to !== undefined) { if (!links) throw new Error('This link leads nowhere'); return real(resolve(real(up), to), links - 1); }
  return up === path ? path : join(real(up, links), basename(path));
}
export const inside = (path: string, dir: string) => { const r = relative(real(dir), path); return r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r); };

const WINDOWS = process.platform === 'win32';
/** The place a tool of pi goes to for what the model wrote. The same steps as `normalizePath` there, or the wrong place is judged. */
function place(cwd: string, p: string) {
  const drive = WINDOWS && !p.includes('\\') && /^\/(?:mnt\/|cygdrive\/)?([a-z])(?:\/(.*))?$/i.exec(p); if (drive) p = `${drive[1]}:\\${drive[2] ?? ''}`;
  if (p === '~' || p.startsWith('~/') || (WINDOWS && p.startsWith('~\\'))) p = join(homedir(), p.slice(1));
  else if (p.startsWith('file://')) p = fileURLToPath(p);
  return resolve(cwd, p);
}
/** What pi also tries when nothing has the name as it was written: other spaces, accents and apostrophes. */
function spellings(p: string) {
  const forms = (s: string) => { const nfd = s.normalize('NFD'); return [s, s.replace(/ (AM|PM)\./gi, '\u202F$1.'), nfd, s.replace(/'/g, '\u2019'), nfd.replace(/'/g, '\u2019')]; };
  return [...new Set([...forms(p), ...forms(p.replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' '))])];
}
/** Every place a call may open: the one that was written, and each other spelling that is there. All of them have to be allowed. */
function places(cwd: string, path: unknown) {
  const p = typeof path === 'string' && path ? path : '.', first = place(cwd, p), decoded = p.startsWith('file://') ? first : p;
  const more = [...spellings(decoded), ...(p.startsWith('@') ? spellings(p.slice(1) || '.') : [])].map((s) => place(cwd, s)).filter((x) => { try { lstatSync(x); return true; } catch { return false; } });
  return [...new Set([first, ...more].map((x) => real(x)))];
}

export function target(cwd: string, path: unknown) {
  const p = typeof path === 'string' && path ? path : '.';
  return real(place(cwd, p.startsWith('@') ? p.slice(1) || '.' : p));
}

/** For finding a path in a command, however its letters and slashes are written. */
const flat = (s: string) => s.toLowerCase().replaceAll('\\', '/');

/** The places that the gate let a writing call through to, see files.ts. */
export const cleared = new Map<string, string[]>();

/** In the home folder these files decide what runs later: when a shell, an app or the Mac starts. */
function startsLater(path: string, cwd: string) {
  const home = real(homedir()); if (!inside(home, cwd)) return false;
  return real(cwd) !== home || /^(?:\.|Library(?:[\\/]|$))/.test(relative(home, path));
}
/** Where sign-ins of other programs are, unless that is the folder you opened. */
const signInAt = (all: string[], cwd: string, below = false) => { const places = signIns().map((p) => real(p)).filter((p) => !inside(real(cwd), p)); return all.find((x) => places.some((p) => inside(x, p) || (below && inside(p, x)))); };

export type Verdict = { do: 'allow' } | { do: 'block'; why: string } | { do: 'ask'; title: string; body: string; always?: string; note?: string; diff?: boolean };
const yes: Verdict = { do: 'allow' };
const no = (why: string): Verdict => ({ do: 'block', why });

/** Files and folders you attached to a session: those may be read there. */
export const given = new Map<string, Set<string>>();

/** Waddle's own folder, as a command names it. The command `waddle do` in it is for everyone. */
const ours = (command: string) => { const c = flat(command).replace(/\.(?:waddle|penguin)\/bin\/waddle(?![\w./-])/g, ''); return c.includes(flat(HOME)) || /(?:~|\$home|\$\{home\})"?\/\.(?:waddle|penguin)\b/.test(c) || /\.(?:waddle|penguin)\b.*\bauth\.json/.test(c); };

/** Decides without asking, so that it can be tested on its own. In bypass every question is a yes. What is closed or off stays so. */
export function judge(tool: string, input: Record<string, any>, cwd: string, mode: Mode, allowed?: ReadonlySet<string>, theirs?: ReadonlySet<string>, friend = false): Verdict {
  const verdict = weigh(tool, input, cwd, mode, allowed, theirs, friend);
  if (mode !== 'bypass' || verdict.do !== 'ask') return verdict;
  // In the sandbox the system keeps a command out of there. Outside it, only this does.
  const command = tool === 'terminal' ? input.command ?? input.text : tool === 'bash' || tool === 'task' ? input.command : '', free = tool === 'terminal' || !boxed() || reachOf(input) === 'mac';
  return free && ours(String(command ?? '')) ? no("Waddle's own folder holds sign-ins and is closed to tools") : yes;
}
function weigh(tool: string, input: Record<string, any>, cwd: string, mode: Mode, allowed: ReadonlySet<string> = new Set(), theirs: ReadonlySet<string> = new Set(), friend = false): Verdict {
  if (OWN.has(tool)) return yes;
  // What you allowed for good, you allowed yourself. A friend in a shared session works in the folder; for the rest you are asked.
  const get = (key: string) => { const v = setting(key); return friend && v === 'allow' && key !== 'may.edit' && key !== 'may.run' ? 'ask' : v; };

  if (READS.has(tool)) {
    const all = places(cwd, input.path).filter((x) => ![...theirs].some((g) => inside(x, real(g)))), may = get('may.outside');
    if (all.some((x) => inside(x, HOME))) return no("Waddle's own folder holds sign-ins and is closed to tools");
    // A search reads everything below, hidden folders too.
    if (tool === 'grep' && all.some((x) => inside(real(HOME), x))) return no("Waddle's own folder with the sign-ins is in there. Search a folder further in");
    const path = all.find((x) => !inside(x, cwd) && !allowed.has(`read ${x}`)), key = signInAt(all.filter((x) => !allowed.has(`read ${x}`)), cwd, tool === 'grep');
    if (path && may === 'off') return no('Reading outside the folder is off in settings');
    if (key) return { do: 'ask', title: 'Read where other programs keep sign-ins', body: key, always: `read ${key}`, note: 'this path' };
    if (!path || may === 'allow') return yes;
    return mode === 'auto' && !friend ? yes : { do: 'ask', title: 'Read outside this folder', body: path, always: `read ${path}`, note: 'this path' };
  }

  if (tool === 'task' && input.action !== 'start') return yes;

  if (WRITES.has(tool)) {
    const all = places(cwd, input.path), path = all.find((x) => !inside(x, cwd)) ?? all[0]!, out = !inside(path, cwd);
    if (all.some((x) => inside(x, HOME))) return no("Waddle's own folder holds sign-ins and is closed to tools");
    if (mode === 'plan') return no('Plan mode: nothing is changed until the plan is approved');
    // A hook or a git setting runs code later, without anyone asked. Those always get a question.
    // `.GIT`, `.git.` and `.git::$DATA` are the same folder to a Mac or to Windows. A file `.git` points to a folder of settings.
    const runs = all.some((x) => /(?:^|[\\/])\.git[. ]*(?::[^\\/]*)?(?:[\\/]|$)/i.test(relative(real(cwd), x)) || startsLater(x, cwd));
    if (!out && !runs && (mode === 'auto' || get('may.edit') === 'allow' || allowed.has('edits'))) return yes;
    return { do: 'ask', title: `${tool === 'edit' ? 'Edit' : 'Write'}${out ? ' outside this folder' : ''} ${out ? path : relative(real(cwd), path)}`, body: change(tool, input), always: out || runs ? undefined : 'edits', note: 'edits in this folder', diff: true };
  }

  if (tool === 'bash' || tool === 'task') {
    const command = String(input.command ?? ''), may = get('may.run');
    if (mode === 'plan') return no('Plan mode: commands wait until the plan is approved');
    if (may === 'off') return no('Commands are off in settings');
    // Where the sandbox is on, more than the folder is always a question of its own, in auto mode too.
    const reach = boxed() ? reachOf(input) : 'folder', wide = reach !== 'folder', net = wide ? get('may.net') : 'ask';
    if (reach === 'network' && net === 'off') return no('Commands on the network are off in settings');
    const secret = vault.holds(command) || /auth\.json|\.(?:waddle|penguin)\b/i.test(command) || flat(command).includes(flat(HOME));
    // Without the sandbox git would also run what the settings of this repository name.
    const looks = LOOKS.test(command.trim()) && (boxed() || !/^git/.test(command.trim())) && !/(?:^|[ /])\.\.(?:\/|$)| \//.test(command);
    const key = `${wide ? reach : 'run'} ${command}`;
    // What a friend starts is held by the sandbox. Where that does not hold it, you are asked.
    const loose = friend && (wide || !boxed());
    if (!secret && (allowed.has(key) || (loose ? false : wide ? reach === 'network' && net === 'allow' && (mode === 'auto' || may === 'allow') : mode === 'auto' || may === 'allow' || looks))) return yes;
    const title = reach === 'mac' ? (secret ? 'Run a command that holds private data, outside the sandbox' : 'Run outside the sandbox') : reach === 'network' ? (secret ? 'Run a command that holds private data, on the network' : 'Run on the network') : secret ? 'Run a command that holds private data' : tool === 'task' ? 'Run in the background' : 'Run';
    return { do: 'ask', title, body: command, always: secret ? undefined : key, note: 'this exact command' };
  }

  if (tool === 'fetch') {
    const url = String(input.url ?? ''), may = get('may.web');
    let host: string, lan: boolean;
    try { const u = new URL(url); host = u.host; lan = near(u.hostname); } catch { return no('That is not an address'); }
    if (may === 'off') return no('Web pages are off in settings');
    if (state.level === 'Local' && !/^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])(?::\d+)?$/.test(host)) return no('The level is Local: nothing is fetched from outside');
    const secret = vault.holds(url) || vault.holds(decode(url));
    if (!secret && ((may === 'allow' && !lan) || allowed.has(`open ${host}`))) return yes;
    return { do: 'ask', title: secret ? `Send private data to ${host}` : lan ? `Open ${host} on your own network` : `Open ${host}`, body: url, always: secret ? undefined : `open ${host}`, note: host };
  }

  // It goes to the company that has the conversation anyway, so it needs no question of its own.
  if (tool === 'web_search') {
    const query = String(input.query ?? '');
    if (get('may.web') === 'off') return no('Web pages are off in settings');
    if (state.level === 'Local') return no('The level is Local: nothing is looked up outside');
    return vault.holds(query) ? { do: 'ask', title: 'Search the web for private data', body: query } : yes;
  }

  if (tool === 'terminal') {
    const action = String(input.action ?? ''), may = get('may.run');
    if (action === 'list' || action === 'read') return yes;
    if (mode === 'plan') return no('Plan mode: commands wait until the plan is approved');
    if (may === 'off') return no('Commands are off in settings');
    // The user presses the button, or does not.
    if (action === 'ask') return yes;
    // A terminal is yours, so it has no sandbox.
    if (action === 'open') return judge('bash', { command: input.command, reach: 'mac' }, cwd, mode, allowed, theirs, friend);
    const words = String(input.text ?? ''), secret = vault.holds(words);
    if (!secret && ((!boxed() && !friend && (mode === 'auto' || may === 'allow')) || allowed.has(`type ${input.id}`))) return yes;
    return { do: 'ask', title: secret ? 'Type private data into the terminal' : 'Type into the terminal', body: words, always: secret ? undefined : `type ${input.id}`, note: 'this terminal' };
  }

  if (tool === 'browser') {
    const may = get('may.web'), text = `${input.url ?? ''}\n${input.text ?? ''}`, action = String(input.action ?? '');
    if (mode === 'plan') return no('Plan mode: the browser is not used until the plan is approved');
    if (may === 'off') return no('Web pages are off in settings');
    if (action === 'open' && state.level === 'Local' && !/^(?:https?:\/\/)?(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])(?::\d+)?(?:[/?#]|$)/i.test(String(input.url ?? ''))) return no('The level is Local: nothing is opened from outside');
    const secret = vault.holds(text) || vault.holds(decode(text));
    // Pages of this Mac are what you build. Another machine of your network is a question.
    let lan = false; if (action === 'open') try { const h = new URL(/^https?:\/\//i.test(String(input.url)) ? input.url : `http://${input.url}`).hostname; lan = near(h) && !/^(?:localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(h); } catch { /* the browser says so */ }
    if (!secret && ((may === 'allow' && !lan) || allowed.has('browser'))) return yes;
    return { do: 'ask', title: secret ? 'Give private data to a web page' : 'Use the browser', body: [action, input.url ?? '', input.text ?? ''].filter(Boolean).join(' '), always: secret ? undefined : 'browser', note: 'the browser' };
  }

  if (tool === 'computer') {
    if (mode === 'plan') return no('Plan mode: the screen is not used until the plan is approved');
    if (get('may.computer') !== 'ask') return no('Using the screen is off in settings');
    return { do: 'ask', title: 'Use the screen', body: [input.action, input.x !== undefined ? `at ${input.x}, ${input.y}` : '', input.text ?? input.key ?? input.app ?? ''].filter(Boolean).join(' ') };
  }

  if (tool === 'phone') {
    if (input.action === 'list') return yes;
    if (mode === 'plan') return no('Plan mode: the phone is not used until the plan is approved');
    if (get('may.phone') === 'off') return no('Using a phone is off in settings');
    const words = String(input.text ?? ''), secret = vault.holds(words);
    if (input.action === 'open' && state.level === 'Local' && /^https?:/i.test(words) && !/^https?:\/\/(?:localhost|127\.\d+\.\d+\.\d+|10\.0\.2\.2)(?:[:/]|$)/i.test(words)) return no('The level is Local: nothing is opened from outside');
    if (!secret && allowed.has('phone')) return yes;
    return { do: 'ask', title: secret ? 'Give private data to the phone' : 'Use the phone', body: [input.action, input.x !== undefined ? `at ${input.x}, ${input.y}` : '', input.text ?? '', input.phone ? `on ${input.phone}` : ''].filter(Boolean).join(' '), always: secret ? undefined : 'phone', note: 'the phone' };
  }

  const mcp = /^mcp__(.+?)__(.+)$/.exec(tool);
  const text = JSON.stringify(input, null, 2);
  if (mcp) {
    const may = get('may.mcp');
    if (may === 'off') return no('MCP servers are off in settings');
    if (mode === 'plan') return no('Plan mode: MCP tools wait until the plan is approved');
    const secret = vault.holds(text);
    if (!secret && (may === 'allow' || allowed.has(`use ${tool}`))) return yes;
    return { do: 'ask', title: secret ? `Send private data to ${mcp[1]}` : `Use ${mcp[2]} from ${mcp[1]}`, body: text, always: secret ? undefined : `use ${tool}`, note: 'this tool' };
  }
  if (mode === 'plan') return no('Plan mode: this tool waits until the plan is approved');
  return { do: 'ask', title: `Use ${tool}`, body: text };
}

function decode(url: string) { try { return decodeURIComponent(url.replaceAll('+', ' ')); } catch { return url; } }

function change(tool: string, input: Record<string, any>) {
  const lines = (text: unknown, sign: string) => String(text ?? '').split('\n').map((l) => `${sign} ${l}`);
  if (tool === 'write') return lines(input.content, '+').join('\n');
  const edits = Array.isArray(input.edits) ? input.edits : [input];
  return edits.flatMap((e: any) => [...lines(e.oldText, '-'), ...lines(e.newText, '+')]).join('\n');
}

/** Letters that hide themselves or turn a line around would show another command than the one that runs. They are written out. */
export const seen = (text: string) => text.replace(/\r(?=\n)/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb]|[\u{e0000}-\u{e007f}]/gu, (c) => `‹U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}›`);

export function gate(pi: ExtensionAPI) {
  // A yes for the whole session counts for the one it was given for.
  const yours = new Set<string>(), friends = new Set<string>();
  pi.on('tool_call', async (event, ctx: ExtensionContext) => {
    try {
      const input = event.input as Record<string, any>, friend = forFriend(ctx), allowed = friend ? friends : yours, files = READS.has(event.toolName) || WRITES.has(event.toolName);
      const at = () => (files ? places(ctx.cwd, input.path) : []), before = at(), pass = () => { if (!WRITES.has(event.toolName)) return; if (cleared.size > 50) cleared.delete(cleared.keys().next().value!); cleared.set(event.toolCallId, before); };
      const verdict = judge(event.toolName, input, ctx.cwd, rightsOf(ctx), allowed, given.get(idOf(ctx)), friend);
      if (verdict.do === 'allow') return pass();
      if (verdict.do === 'block') return { block: true, reason: verdict.why };
      if (!canAsk(ctx)) return { block: true, reason: 'This needs a yes from the user, and there is no screen to ask on' };
      const rows = [{ name: 'Yes', note: 'once', value: 'yes', key: 'y' }, ...(verdict.always ? [{ name: 'Always', note: `${verdict.note}, this session`, value: 'always', key: 'a' }] : []), { name: 'No', note: 'and stop', value: 'no', key: 'n' }];
      const answer = await ask(ctx, rows, { title: seen(verdict.title), body: seen(verdict.body), diff: verdict.diff });
      if (answer === 'always') allowed.add(verdict.always!);
      if (answer === 'yes' || answer === 'always') {
        if (at().join('\n') !== before.join('\n')) return { block: true, reason: 'This path leads somewhere else than when the user was asked. Look again, then try once more' };
        return pass();
      }
      ctx.abort();
      return { block: true, reason: 'The user said no' };
    } catch (error) {
      return { block: true, reason: `Not run: ${error instanceof Error ? error.message : error}` };
    }
  });
}
