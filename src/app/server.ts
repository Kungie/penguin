// The Mac app's other half: a server on this machine only, for one window that knows the key.
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { extname, join } from 'node:path';
import { ModelRuntime, SessionManager } from '@earendil-works/pi-coding-agent';
import { list as notesOf, readNote, saveNote } from '../context/rookery.ts';
import { familyOf, PREFERRED, PROVIDERS, type Family } from '../family.ts';
import { onAgents } from '../features/agents.ts';
import { hooks, saveHooks } from '../features/hooks.ts';
import { rests } from '../features/relay.ts';
import { saveServer, servers } from '../features/mcp.ts';
import { onSteps } from '../features/steps.ts';
import { onTouch } from '../features/together.ts';
import { recent } from '../ledger.ts';
import { discover, look, machine } from '../local.ts';
import { tally, Vault } from '../membrane/detect.ts';
import { isLocal } from '../membrane/guard.ts';
import { all, get, set, SPEC } from '../settings.ts';
import { Guest } from '../share/guest.ts';
import * as share from '../share/host.ts';
import { HOME, LEVELS, MODES, state, type Level, type Mode } from '../state.ts';
import { summary } from '../usage.ts';
import * as project from './project.ts';
import { agentDir, Room } from './room.ts';

const WEB = new URL('./web/', import.meta.url);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const KEEP_OPEN = 4;

export async function serve(port = 0) {
  const key = process.env.PENGUIN_KEY || randomBytes(24).toString('base64url');
  const runtime = await ModelRuntime.create({ authPath: join(agentDir, 'auth.json'), modelsPath: join(agentDir, 'models.json') });
  await runtime.refresh({ allowNetwork: false });
  void discover(runtime).then(() => send({ type: 'models', models: models() })).catch(() => {});

  const windows = new Set<ServerResponse>(), rooms = new Map<string, Room>(), visits = new Map<string, Guest>();
  const send = (event: object) => { const data = `${JSON.stringify(event)}\n`; for (const w of windows) w.write(data); };
  const wasBusy = new Set<string>();
  const emit = (event: any) => {
    const room = rooms.get(event.room);
    if (event.type === 'meta' && room) {
      event = { ...event, meta: { ...event.meta, people: share.people(room), waits: share.waits(room) } };
      if (wasBusy.has(room.id) && !event.meta.busy) { wasBusy.delete(room.id); setTimeout(() => { if (!room.busy) share.nextWaiting(room); }, 50); }
      if (event.meta.busy) wasBusy.add(room.id);
    }
    send(event);
    if (room && event.type !== 'notice') share.pass(room, event);
  };
  share.onPeople((room) => { room.touch(); share.tellPeople(room); });
  for (const on of [onSteps, onAgents, onTouch]) on.add((id) => rooms.get(id)?.touch());

  // Your own choice of model for new sessions and for visits.
  let chosen: { provider: string; id: string } | undefined;
  const usable = () => runtime.getAvailableSnapshot().filter((m) => (m.provider as string) !== 'unknown');
  const mine = () => { const list = usable(); return list.find((m) => m.provider === chosen?.provider && m.id === chosen.id) ?? [...rooms.values()].at(-1)?.session.model ?? list.find((m) => PREFERRED[m.provider] === m.id) ?? list[0]; };

  function models() {
    // Dated names point at a model that is in the list already.
    const list = usable().filter((m, _i, l) => !(/-\d{8}$/.test(m.id) && l.some((x) => x.provider === m.provider && m.id.startsWith(`${x.id}-`))));
    const row = (m: (typeof list)[number]) => ({ provider: m.provider, id: m.id, name: (m.name ?? m.id).replace(/ \(latest\)$/, ''), window: m.contextWindow, in: m.cost?.input ?? 0, out: m.cost?.output ?? 0, local: isLocal(m) });
    return {
      families: (['claude', 'chatgpt', 'gemini'] as Exclude<Family, 'local'>[]).map((id) => { const on = PROVIDERS[id].find((p) => list.some((m) => m.provider === p)); return { id, provider: on ?? PROVIDERS[id][0]!, ready: !!on, plan: !!on && runtime.isUsingOAuth(on), rests: !!on && rests(on), allow: get(`allow.${id}`), models: on ? list.filter((m) => m.provider === on).map(row) : [] }; }),
      local: list.filter((m) => familyOf(m.provider) === 'local').map(row),
      other: list.filter((m) => !familyOf(m.provider)).map(row),
    };
  }

  const need = (id: unknown): Room => { const r = rooms.get(String(id)); if (!r) throw new Error('That session is not open'); r.used = Date.now(); return r; };
  const whole = (r: Room) => ({ meta: { ...r.meta(), people: share.people(r), waits: share.waits(r) }, items: [...r.items.values()], live: r.live });
  const dir = (cwd: unknown) => { const d = String(cwd ?? ''); if (!d.startsWith('/') || !existsSync(d) || !statSync(d).isDirectory()) throw new Error('That folder is not there'); return d; };
  const where = (a: any) => { const r = rooms.get(String(a.room)); if (r) return r.cwd; throw new Error('That session is not open'); };

  async function openRoom(at: { cwd: string; file?: string }) {
    const room = await Room.open(at, runtime, emit);
    rooms.set(room.id, room);
    if (!at.file && chosen) await room.model(runtime, chosen.provider, chosen.id).catch(() => {});
    // Few rooms stay in memory. The others are read again from disk when you go back.
    const idle = [...rooms.values()].filter((r) => r !== room && !r.busy && !share.shared(r)).sort((a, b) => a.used - b.used);
    while (idle.length && rooms.size > KEEP_OPEN) { const r = idle.shift()!; rooms.delete(r.id); await r.close(); send({ type: 'closed', room: r.id }); }
    return room;
  }

  // Sign-in: pi does it, the window shows its questions.
  let signing: { stop: AbortController; answer?: (v: string) => void; refuse?: (e: Error) => void } | undefined;
  async function login(provider: string, type: 'oauth' | 'api_key') {
    signing?.stop.abort(); signing?.refuse?.(new Error('Stopped'));
    const mineNow = (signing = { stop: new AbortController() } as NonNullable<typeof signing>);
    const show = (step: object) => { if (signing === mineNow) send({ type: 'login', step: { provider, ...step } }); };
    try {
      await runtime.login(provider, type, {
        signal: mineNow.stop.signal,
        notify: (e) => { show({ kind: e.type, ...e }); if (e.type === 'auth_url') openOutside(e.url); if (e.type === 'device_code') openOutside(e.verificationUri); },
        prompt: (p) => new Promise<string>((ok, no) => { mineNow.answer = ok; mineNow.refuse = no; p.signal?.addEventListener('abort', () => no(new Error('Not needed')), { once: true }); const { signal, ...rest } = p as any; show({ kind: 'prompt', prompt: rest }); }),
      });
      await runtime.refresh({ allowNetwork: false });
      if (signing === mineNow) signing = undefined;
      send({ type: 'login', step: { provider, kind: 'done' } }); send({ type: 'models', models: models() });
      const m = usable().find((x) => x.provider === provider);
      for (const r of rooms.values()) { if (m && (!r.session.model || (r.session.model.provider as string) === 'unknown')) await r.model(runtime, provider).catch(() => {}); r.touch(); }
      if (provider === 'anthropic' && type === 'oauth') send({ type: 'notice', text: 'Claude bills use outside its own apps as extra usage, per token. You set the limit at claude.ai/settings/usage', tone: 'warning' });
    } catch (e) {
      if (signing === mineNow) { signing = undefined; send({ type: 'login', step: { provider, kind: 'failed', text: mineNow.stop.signal.aborted ? '' : e instanceof Error ? e.message : String(e) } }); }
    }
  }
  const openOutside = (url: string) => { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error('Only web addresses'); execFile('/usr/bin/open', [u.href], () => {}); };

  const STATE = join(HOME, 'app.json');
  let kept: { seen: string[]; last?: string; folders: string[]; model?: { provider: string; id: string } } = { seen: [], folders: [] };
  try { kept = { ...kept, ...JSON.parse(readFileSync(STATE, 'utf8')) }; } catch { /* first start */ }
  chosen = kept.model;
  const keep = (o: Partial<typeof kept>) => { kept = { ...kept, ...o }; mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(STATE, JSON.stringify(kept), { mode: 0o600 }); };
  const remember = (cwd: string) => keep({ folders: [cwd, ...kept.folders.filter((f) => f !== cwd)].slice(0, 12), last: cwd });

  let known = new Map<string, { file: string; cwd: string }>();
  async function sessions() {
    const list = await SessionManager.listAll();
    known = new Map(list.map((s) => [s.id, { file: s.path, cwd: s.cwd }]));
    return list.filter((s) => s.messageCount && s.cwd).sort((a, b) => +b.modified - +a.modified).slice(0, 300).map((s) => ({ id: s.id, title: s.name ?? s.firstMessage.replace(/^From [^\n]*:\n/, '').split('\n')[0]!.slice(0, 60), cwd: s.cwd, at: +s.modified }));
  }

  const calls: Record<string, (a: any) => unknown> = {
    async boot() { return { spec: SPEC, settings: all(), level: state.level, seen: kept.seen, folders: kept.folders.filter(existsSync), last: kept.last && existsSync(kept.last) ? kept.last : null, home: homedir(), models: models(), sessions: await sessions(), rooms: [...rooms.values()].map(whole), visits: [...visits.values()].map((g) => ({ visit: g.visit, items: [...g.items.values()], live: g.live })) }; },
    sessions,
    async new(a) { const cwd = dir(a.cwd); remember(cwd); return whole(await openRoom({ cwd })); },
    async open(a) {
      const open = rooms.get(a.id); if (open) { open.used = Date.now(); return whole(open); }
      if (!known.has(a.id)) await sessions();
      const s = known.get(a.id); if (!s) throw new Error('That session is gone');
      return whole(await openRoom({ cwd: dir(s.cwd), file: s.file }));
    },
    async remove(a) {
      if (!known.has(a.id)) await sessions();
      const s = known.get(a.id), r = rooms.get(a.id);
      if (r) { share.revokeAll(r); rooms.delete(r.id); await r.close(); }
      const script = ['-e', 'on run a', '-e', 'tell application "Finder" to delete (POSIX file (item 1 of a) as alias)', '-e', 'end run'];
      if (s && existsSync(s.file)) await new Promise<void>((ok, no) => execFile(existsSync('/usr/bin/trash') ? '/usr/bin/trash' : '/usr/bin/osascript', [...(existsSync('/usr/bin/trash') ? [] : script), s.file], (e) => (e ? no(new Error('It could not be moved to the Trash')) : ok())));
      return sessions();
    },
    rename(a) { const r = need(a.room); r.session.setSessionName(String(a.name).trim().slice(0, 80)); r.touch(); },
    async send(a) { const visit = visits.get(a.room); if (visit) return visit.say(String(a.text)); const text = String(a.text).trim(); if (!text && !a.images?.length) return; const said = share.say(need(a.room), text, { images: (a.images ?? []).slice(0, 8).filter((i: any) => /^image\/(png|jpeg|gif|webp)$/.test(i.mimeType) && typeof i.data === 'string').map(({ data, mimeType }: any) => ({ data, mimeType })) });
      // The answer to this call is only that the message was taken. A problem that shows later comes as a notice.
      let late = false; said.catch((e) => { if (late) send({ type: 'notice', room: a.room, text: e.message, tone: 'error' }); });
      await Promise.race([said, new Promise((ok) => setTimeout(ok, 250))]); late = true;
    },
    async stop(a) { const visit = visits.get(a.room); if (visit) return visit.stop(); await need(a.room).stop(); },
    answer(a) { need(a.room).answer(a.id, Number.isInteger(a.at) ? a.at : null); },
    mode(a) { if (!MODES.includes(a.mode)) throw new Error('No such mode'); need(a.room).mode(a.mode as Mode); },
    effort(a) { need(a.room).effort(String(a.effort)); },
    async model(a) { chosen = { provider: String(a.provider), id: String(a.id) }; keep({ model: chosen }); if (rooms.has(a.room)) await need(a.room).model(runtime, chosen.provider, chosen.id); for (const g of visits.values()) g.changedModel(); },
    async level(a) {
      if (!LEVELS.includes(a.level)) throw new Error('No such level');
      state.setLevel(a.level as Level); send({ type: 'level', level: state.level });
      const r = rooms.get(a.room);
      if (a.level !== 'Local' || !r || (r.session.model && isLocal(r.session.model))) return;
      await discover(runtime);
      const m = usable().find(isLocal);
      if (m) { await r.model(runtime, m.provider, m.id); send({ type: 'models', models: models() }); } else return { none: true };
    },
    // What the guard would find in a draft: types and counts, before anything is sent.
    check: (a) => tally(new Vault().mask(String(a.text ?? '').slice(0, 50_000))),
    tasks(a) { void need(a.room).session.prompt('/tasks').catch((e) => send({ type: 'notice', room: a.room, text: e.message, tone: 'error' })); },
    points: (a) => need(a.room).points(), since: (a) => need(a.room).changedSince(String(a.id)), rewind: (a) => need(a.room).rewind(String(a.id), a.files === true),
    async compact(a) { const r = need(a.room); if (r.busy) throw new Error('Wait until the agent is done'); await r.session.compact(); r.touch(); },
    login(a) { void login(String(a.provider), a.kind === 'key' ? 'api_key' : 'oauth'); },
    loginAnswer(a) { signing?.answer?.(String(a.value ?? '')); }, loginStop() { signing?.stop.abort(); signing?.refuse?.(new Error('Stopped')); signing = undefined; },
    async logout(a) { await runtime.logout(String(a.provider)); await runtime.refresh({ allowNetwork: false }); send({ type: 'models', models: models() }); for (const r of rooms.values()) r.touch(); },
    set(a) { set(String(a.key), a.value); send({ type: 'settings', settings: all() }); send({ type: 'models', models: models() }); for (const r of rooms.values()) if (share.shared(r)) { r.touch(); share.tellPeople(r); } },
    seen(a) { keep({ seen: a.reset ? [] : [...new Set([...kept.seen, String(a.id).slice(0, 40)])] }); },
    usage: (a) => summary(a.days === 7 ? 7 : 30, a.room ? String(a.room) : undefined), ledger: () => recent(300),
    async local() { const found = await discover(runtime); send({ type: 'models', models: models() }); return { servers: found, machine: await machine() }; }, async watch() { return { servers: await look(), machine: await machine() }; },
    notes: (a) => notesOf(where(a)), note: (a) => readNote(where(a), String(a.file)) ?? '', saveNote(a) { saveNote(where(a), String(a.title), String(a.text)); return notesOf(where(a)); },
    changes: (a) => project.changes(where(a)), diff: (a) => project.diff(where(a), String(a.file)), pulls: (a) => project.pulls(where(a)), files: (a) => project.files(where(a), String(a.query ?? '').slice(0, 200)),
    hooks: () => hooks(), saveHooks(a) { saveHooks(a.hooks); return hooks(); },
    mcp: () => servers(), async saveMcp(a) { saveServer(a); for (const r of rooms.values()) if (!r.busy) await r.session.reload().catch(() => {}); return servers(); },
    invite: (a) => share.invite(need(a.room), a.role === 'editor' ? 'editor' : 'viewer'), revoke(a) { share.revoke(String(a.id)); }, role(a) { share.setRole(String(a.id), a.role === 'editor' ? 'editor' : 'viewer'); },
    async join(a) { const g = new Guest(String(a.code), runtime, mine as any, send); if (visits.has(g.id)) throw new Error('You are already there'); visits.set(g.id, g); try { await g.join(); } catch (e) { visits.delete(g.id); throw e; } return { id: g.id }; },
    leave(a) { visits.get(a.room)?.leave(); visits.delete(a.room); send({ type: 'closed', room: a.room }); }, typing(a) { visits.get(a.room)?.typing(a.on === true); },
    outside(a) { openOutside(String(a.url)); },
    folder: () => new Promise((ok) => execFile('/usr/bin/osascript', ['-e', 'POSIX path of (choose folder with prompt "Open a folder in Penguin")'], (e, out) => ok(e ? null : out.trim().replace(/\/$/, '')))),
  };

  let origin = '';
  const allowed = (given: unknown) => typeof given === 'string' && given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', origin);
    // Another website in a browser on this Mac must not be able to talk to us: the host, the origin and the key all have to fit.
    if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) return void res.writeHead(403).end();
    const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src http: https:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
    if (url.pathname.startsWith('/api/')) {
      if (!allowed(req.headers['x-penguin'])) return void res.writeHead(401, head).end();
      if (url.pathname === '/api/events') { res.writeHead(200, { ...head, 'content-type': 'application/x-ndjson' }); res.write('\n'); windows.add(res); const beat = setInterval(() => res.write('\n'), 20_000); res.on('close', () => { clearInterval(beat); windows.delete(res); }); return; }
      const call = Object.hasOwn(calls, url.pathname.slice(5)) ? calls[url.pathname.slice(5)] : undefined;
      if (!call || req.method !== 'POST') return void res.writeHead(404, head).end();
      try {
        let size = 0; const parts: Buffer[] = [];
        for await (const part of req) { size += part.length; if (size > 40e6) throw new Error('Too large'); parts.push(part); }
        const out = await call(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {});
        res.writeHead(200, { ...head, 'content-type': 'application/json' }).end(JSON.stringify(out ?? null));
      } catch (e) { res.writeHead(400, { ...head, 'content-type': 'application/json' }).end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) })); }
      return;
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!/^[\w-]+(?:\/[\w-]+)?\.\w+$/.test(name) || !TYPES[extname(name)] || !existsSync(new URL(name, WEB))) return void res.writeHead(404, head).end();
    res.writeHead(200, { ...head, 'content-type': TYPES[extname(name)]! }).end(readFileSync(new URL(name, WEB)));
  });
  await new Promise<void>((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok); });
  origin = `http://127.0.0.1:${(server.address() as any).port}`;
  return {
    url: `${origin}/#${key}`, origin, key, rooms,
    async close() { share.revokeAll(); for (const g of visits.values()) g.leave(); for (const r of rooms.values()) await r.close().catch(() => {}); for (const w of windows) w.end(); server.closeAllConnections(); server.close(); },
  };
}
