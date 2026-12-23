// After an edit, the project's own language server reads the file and its errors go to the agent with the result of the edit.
// A server starts with the first edit it is needed for and ends two minutes after the last. Nothing is downloaded.
// It is code of the project that nobody was asked about, so it only runs in the sandbox: it writes nothing and reaches nothing.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { delimiter, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { get } from '../settings.ts';
import { canBox as any, inBox } from './box.ts';

/** Only the sandbox of macOS keeps a language server from reading what is yours. */
const canBox = any && process.platform === 'darwin';
import { inside, real, target } from './gate.ts';

export type Fault = { file: string; line: number; at: number; text: string; code?: string };
const IDLE = 120_000, FIRST = 12_000, NEXT = 5000, MOST = 12, SERVERS = 2, OPEN = 6;
const JS: Record<string, string> = { '.ts': 'typescript', '.mts': 'typescript', '.cts': 'typescript', '.tsx': 'typescriptreact', '.js': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript', '.jsx': 'javascriptreact' };
const C: Record<string, string> = { '.c': 'c', '.h': 'c', '.cc': 'cpp', '.cpp': 'cpp', '.cxx': 'cpp', '.hpp': 'cpp', '.m': 'objective-c', '.mm': 'objective-cpp' };

type Spec = { name: string; root: string; bin: string; args: string[]; /** `tsserver` speaks a language of its own. */ old?: boolean; settings?: Record<string, unknown>; skip?: RegExp; reads: string[] };

const has = (path: string) => { try { return statSync(path).isFile(); } catch { return false; } };
/** The folder itself and those above it, up to the top of the project: its repository, or the folder of the session. */
function upTo(from: string, cwd: string) {
  const all: string[] = []; let top = cwd;
  for (let at = cwd; ; at = dirname(at)) { if (existsSync(join(at, '.git'))) { top = at; break; } if (dirname(at) === at) break; }
  for (let at = from; ; at = dirname(at)) { all.push(at); if (at === top || dirname(at) === at) break; }
  return all;
}
const onPath = (name: string) => (process.env.PATH ?? '').split(delimiter).filter((d) => d.startsWith('/')).map((d) => join(d, name)).find(has);
/** Where a program was installed: the folder it lies in once every link is followed, and the package around it. */
const homeOf = (bin: string) => { const at = real(bin), m = /^(.*\/node_modules)\//.exec(at); return [dirname(bin), m ? m[1]! : dirname(dirname(at))]; };

/** The server for a file, or none: only what the project or the machine already has, and only where it can tell right from wrong. */
export function serverFor(file: string, cwd: string): Spec | undefined {
  const ext = extname(file).toLowerCase(), dirs = upTo(dirname(file), cwd), top = dirs.at(-1)!, node = homeOf(process.execPath);
  const first = (name: string) => dirs.map((d) => join(d, name)).find(has), around = (...marks: string[]) => dirs.find((d) => marks.some((m) => has(join(d, m)))) ?? top;
  if (JS[ext]) {
    const pack = first('node_modules/typescript/package.json'); if (!pack) return undefined;
    const lib = join(dirname(pack), 'lib'), root = around('tsconfig.json', 'jsconfig.json'), at = { root, bin: process.execPath, reads: [top, ...node, ...homeOf(pack)] };
    let version = 0; try { version = parseInt(JSON.parse(readFileSync(pack, 'utf8')).version, 10); } catch { return undefined; }
    if (version >= 7) return { ...at, name: 'TypeScript', args: [join(lib, 'tsc.js'), '--lsp', '--stdio'] };
    return has(join(lib, 'tsserver.js')) ? { ...at, name: 'TypeScript', old: true, args: ['--max-old-space-size=2048', join(lib, 'tsserver.js'), '--disableAutomaticTypingAcquisition', '--suppressDiagnosticEvents', '--useInferredProjectPerProjectRoot'] } : undefined;
  }
  if (ext === '.py' || ext === '.pyi') {
    const names = ['basedpyright-langserver', 'pyright-langserver'], bin = names.flatMap((n) => [first(`node_modules/.bin/${n}`), first(`.venv/bin/${n}`), onPath(n)]).find(Boolean); if (!bin) return undefined;
    const python = first('.venv/bin/python') ?? first('venv/bin/python');
    // Without the environment of the project every import would look wrong.
    return { name: 'Pyright', root: around('pyrightconfig.json', 'pyproject.toml', 'setup.py'), bin, args: ['--stdio'], settings: python ? { python: { pythonPath: python } } : {}, ...(!python && { skip: /^reportMissing(?:Imports|ModuleSource)$|^reportAttributeAccessIssue$/ }), reads: [top, ...node, ...homeOf(bin), ...(python ? homeOf(python) : [])] };
  }
  if (ext === '.go') {
    const bin = onPath('gopls'), mod = first('go.mod'), go = onPath('go'), home = process.env.GOPATH || join(process.env.HOME ?? '/', 'go');
    return bin && mod && go ? { name: 'gopls', root: dirname(mod), bin, args: [], reads: [top, ...homeOf(bin), ...homeOf(go), home] } : undefined;
  }
  if (C[ext]) {
    // It has to know how the file is built, or it finds errors that are none.
    const how = first('compile_commands.json') ?? first('build/compile_commands.json') ?? first('compile_flags.txt'), bin = how && onPath('clangd');
    return bin ? { name: 'clangd', root: dirname(how), bin, args: ['--background-index=false', '-j=2', '--log=error', '--pch-storage=memory', `--compile-commands-dir=${dirname(how)}`], reads: [top, ...homeOf(bin)] } : undefined;
  }
  return undefined;
}

/** One running server. It takes the text of a file and gives back the errors in it. */
class Server {
  #child: ChildProcess; #rest: Buffer = Buffer.alloc(0); #next = 1; #wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
  #open = new Map<string, number>(); #told = new Map<string, any[]>(); #heard = new Map<string, () => void>(); #pulls = false; #timer?: NodeJS.Timeout; #turn: Promise<unknown> = Promise.resolve();
  readonly spec: Spec; readonly ready: Promise<void>; dead = false; /** Ended by Waddle, not by a fault of its own. */ meant = false; used = Date.now();
  constructor(spec: Spec, over: () => void) {
    this.spec = spec;
    const s = inBox(spec.root, 'look', spec.bin, spec.args, clean(), spec.reads), child = this.#child = spawn(s.bin, s.args, { cwd: spec.root, env: s.env, detached: true, stdio: ['pipe', 'pipe', 'ignore'] });
    const end = () => { if (this.dead) return; this.dead = true; clearTimeout(this.#timer); for (const w of this.#wait.values()) w.no(new Error('The server ended')); this.#wait.clear(); over(); };
    child.on('error', end); child.on('exit', end); child.stdin!.on('error', () => {}); child.stdout!.on('data', (d) => this.#read(d)); child.unref();
    for (const p of [child.stdin, child.stdout]) (p as any).unref?.();
    this.ready = spec.old ? Promise.resolve() : this.#hello(); this.ready.catch(() => this.stop()); this.rest();
  }
  /** Two minutes without an edit, and its memory is free again. */
  rest() { this.used = Date.now(); clearTimeout(this.#timer); this.#timer = setTimeout(() => this.stop(), IDLE); this.#timer.unref(); }
  stop() { this.meant = true; if (!this.dead && this.#child.pid) try { process.kill(-this.#child.pid, 'SIGKILL'); } catch { /* gone */ } }

  async #hello() {
    const uri = pathToFileURL(this.spec.root).href;
    const r = await this.#ask('initialize', { processId: null, rootUri: uri, workspaceFolders: [{ uri, name: 'project' }], capabilities: { textDocument: { synchronization: {}, publishDiagnostics: {}, diagnostic: {} }, workspace: { configuration: true, workspaceFolders: true } }, initializationOptions: {} });
    this.#pulls = !!r.capabilities?.diagnosticProvider; this.#send({ method: 'initialized', params: {} });
  }
  #send(m: object) { const t = this.spec.old ? `${JSON.stringify(m)}\n` : JSON.stringify({ jsonrpc: '2.0', ...m }); this.#child.stdin!.write(this.spec.old ? t : `Content-Length: ${Buffer.byteLength(t)}\r\n\r\n${t}`); }
  #ask(method: string, params: object) {
    if (this.dead) return Promise.reject(new Error('The server ended')); const id = this.#next++;
    return new Promise<any>((ok, no) => { this.#wait.set(id, { ok, no }); this.#send(this.spec.old ? { seq: id, type: 'request', command: method, arguments: params } : { id, method, params }); });
  }
  #read(d: Buffer) {
    this.#rest = this.#rest.length ? Buffer.concat([this.#rest, d]) : d;
    for (;;) {
      const at = this.#rest.indexOf('\r\n\r\n'); if (at < 0) return; const size = Number(/content-length: *(\d+)/i.exec(this.#rest.subarray(0, at).toString('latin1'))?.[1]);
      if (!(size >= 0) || size > 64e6) return this.stop(); if (this.#rest.length < at + 4 + size) return;
      const text = this.#rest.subarray(at + 4, at + 4 + size).toString('utf8'); this.#rest = this.#rest.subarray(at + 4 + size);
      try { this.#got(JSON.parse(text)); } catch { /* not for us */ }
    }
  }
  #got(m: any) {
    const id = this.spec.old ? m.request_seq : m.id, wait = m.method === undefined ? this.#wait.get(id) : undefined;
    if (wait) { this.#wait.delete(id); return m.error || m.success === false ? wait.no(new Error(m.error?.message ?? m.message ?? 'No answer')) : wait.ok(this.spec.old ? m.body : m.result); }
    if (m.method === 'textDocument/publishDiagnostics') { this.#told.set(m.params.uri, m.params.diagnostics ?? []); this.#heard.get(m.params.uri)?.(); }
    // It may ask things too. It gets its settings, and otherwise nothing.
    else if (m.method && m.id !== undefined) this.#send({ id: m.id, result: m.method === 'workspace/configuration' ? (m.params?.items ?? []).map((i: any) => this.spec.settings?.[i.section] ?? null) : null });
  }

  /** The errors of the files given, the first of which was just changed. */
  faults(files: string[]): Promise<Fault[]> { const now = this.#turn.then(async () => { await this.ready; const all: Fault[] = []; for (const f of files) all.push(...(await this.#one(f))); return all; }); this.#turn = now.catch(() => {}); return now; }
  async #one(file: string): Promise<Fault[]> {
    const text = readFileSync(file, 'utf8'), { skip } = this.spec;
    if (this.spec.old) {
      if (this.#open.has(file)) this.#send({ seq: this.#next++, type: 'request', command: 'close', arguments: { file } }); this.#open.set(file, 1);
      this.#send({ seq: this.#next++, type: 'request', command: 'open', arguments: { file, fileContent: text } });
      const all = [...(await this.#ask('syntacticDiagnosticsSync', { file })), ...(await this.#ask('semanticDiagnosticsSync', { file }))];
      return all.filter((d) => d.category === 'error').map((d) => ({ file, line: d.start.line, at: d.start.offset, text: d.text, code: `TS${d.code}` }));
    }
    const uri = pathToFileURL(file).href, version = (this.#open.get(uri) ?? 0) + 1, ext = extname(file).toLowerCase();
    const heard = this.#pulls ? undefined : new Promise<void>((ok) => this.#heard.set(uri, ok));
    this.#send({ method: 'workspace/didChangeWatchedFiles', params: { changes: [{ uri, type: version > 1 ? 2 : 1 }] } });
    this.#send(version > 1 ? { method: 'textDocument/didChange', params: { textDocument: { uri, version }, contentChanges: [{ text }] } } : { method: 'textDocument/didOpen', params: { textDocument: { uri, version, languageId: JS[ext] ?? C[ext] ?? (ext === '.go' ? 'go' : 'python'), text } } });
    this.#open.set(uri, version); let all: any[];
    if (heard) { await heard; this.#heard.delete(uri); all = this.#told.get(uri) ?? []; } else all = (await this.#ask('textDocument/diagnostic', { textDocument: { uri } }))?.items ?? [];
    return all.filter((d) => (d.severity ?? 1) === 1 && !skip?.test(String(d.code ?? ''))).map((d) => ({ file: fileURLToPath(uri), line: d.range.start.line + 1, at: d.range.start.character + 1, text: String(d.message), ...(d.code !== undefined && { code: JS[ext] ? `TS${d.code}` : String(d.code) }) }));
  }
}
/** Your own environment, without what belongs to Waddle and without what looks like a key. */
const clean = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(?:WADDLE|PI)_|^NODE_OPTIONS$|TOKEN|SECRET|PASSWORD|_KEY$/i.test(k)));

const running = new Map<string, Server>(), broken = new Map<string, number>(), seen = new Map<string, string[]>();
export const servers = () => [...running.values()].filter((s) => !s.dead).map((s) => s.spec.name);
export const stopServers = () => { for (const s of running.values()) s.stop(); running.clear(); seen.clear(); };
process.once('exit', stopServers);

/** What is wrong after an edit of `file`, also in the files edited before it. Undefined when nobody can tell, or not in time. */
export async function check(file: string, cwd: string): Promise<{ by: string; faults: Fault[] } | undefined> {
  cwd = real(cwd); file = real(file); if (!canBox || !inside(file, cwd) || !has(file) || statSync(file).size > 1e6) return undefined;
  const spec = serverFor(file, cwd); if (!spec) return undefined;
  const key = `${spec.root}\n${spec.args.join('\n')}\n${spec.bin}`; if ((broken.get(key) ?? 0) > 1) return undefined;
  let s = running.get(key); const fresh = !s || s.dead;
  if (!s || s.dead) {
    for (const [k, o] of [...running].filter(([, o]) => !o.dead).sort((a, b) => a[1].used - b[1].used).slice(0, -SERVERS + 1 || undefined)) { o.stop(); running.delete(k); seen.delete(k); }
    const made: Server = new Server(spec, () => { if (running.get(key) === made) { running.delete(key); seen.delete(key); } }); s = made; running.set(key, s);
  }
  s.rest(); const files = [file, ...(seen.get(key) ?? []).filter((f) => f !== file && has(f))].slice(0, OPEN); seen.set(key, files);
  let timer: NodeJS.Timeout | undefined;
  try { const faults = await Promise.race([s.faults(files), new Promise<undefined>((ok) => { timer = setTimeout(() => ok(undefined), fresh ? FIRST : NEXT); })]); if (faults) broken.delete(key); return faults && { by: spec.name, faults }; }
  catch { if (!s.meant) broken.set(key, (broken.get(key) ?? 0) + 1); return undefined; } finally { clearTimeout(timer); }
}

export const told = ({ by, faults }: { by: string; faults: Fault[] }, cwd: string) => `${by} finds ${faults.length} ${faults.length === 1 ? 'error' : 'errors'} after this edit:\n${faults.slice(0, MOST).map((f) => `${relative(real(cwd), f.file)}:${f.line}:${f.at} ${f.text.slice(0, 600)}${f.code ? ` (${f.code})` : ''}`).join('\n')}${faults.length > MOST ? `\n… ${faults.length - MOST} more` : ''}`;

export function checks(pi: ExtensionAPI) {
  if (!canBox) return;
  // A command may have changed any file, installed packages or switched the branch. A new server reads it all anew.
  pi.on('tool_result', async (event, ctx) => {
    if (event.toolName === 'bash' || event.toolName === 'task') { stopServers(); return; }
    if (event.isError || (event.toolName !== 'edit' && event.toolName !== 'write') || !get<boolean>('check') || get('may.run') === 'off') return;
    const found = await check(target(ctx.cwd, (event.input as any).path), ctx.cwd).catch(() => undefined);
    if (found?.faults.length) return { content: [...event.content, { type: 'text' as const, text: told(found, ctx.cwd) }], details: { ...(event.details as object), faults: found.faults.length } };
  });
}
