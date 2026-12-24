// The Mac app's other half: a server on this machine only, for one window that knows the key.
import { execFile } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { basename, extname, isAbsolute, join } from 'node:path';
import { ModelRuntime, SessionManager } from '@earendil-works/pi-coding-agent';
import { list as notesOf, readNote, saveNote } from '../context/rookery.ts';
import { familyOf, PREFERRED, PROVIDERS, type Family } from '../family.ts';
import { onAgents } from '../features/agents.ts';
import { levels, onLevel } from '../levels.ts';
import { hooks, saveHooks } from '../features/hooks.ts';
import { byTool, forget as forgetServer, saveServer, servers, withTool } from '../features/mcp.ts';
import { MARKET } from '../features/market.ts';
import { ownSkills, projectSkills, trust, trusted } from '../features/skills.ts';
import { addPlugin, panelOf, plugins, removePlugin, setPlugin } from '../features/plugins.ts';
import { act, look as phoneLook, phone, phones, tools } from '../features/phones.ts';
import { setRelay } from '../features/relay.ts';
import { onSteps } from '../features/steps.ts';
import { onTouch } from '../features/together.ts';
import { clearLedger, recent } from '../ledger.ts';
import { clearLimits, onLimits, rests, restsUntil, windowsOf } from '../limits.ts';
import { add as addServer, away, answers, discover, machine, remember as lastSeen, remove as removeServer, serverOf } from '../local/find.ts';
import { tally, Vault } from '../membrane/detect.ts';
import { isLocal } from '../membrane/guard.ts';
import { ACCOUNTS, all, get, orderOf, reset, set, SPEC } from '../settings.ts';
import { Me } from '../share/me.ts';
import { decode } from '../share/wire.ts';
import { Inbox } from './inbox.ts';
import { Guest } from '../share/guest.ts';
import * as share from '../share/host.ts';
import { isLoose, LOOSE, looseFolder, sweep } from '../loose.ts';
import { HOME, LEVELS, MODES, state, type Level, type Mode } from '../state.ts';
import { budget, clearUsage, summary } from '../usage.ts';
import { lastProvider, look as search, type Place } from './find.ts';
import { papers, readPaper, removePaper, trash, writePaper } from './papers.ts';
import * as project from './project.ts';
import { short } from './items.ts';
import { agentDir, Room } from './room.ts';
import { Schedule } from './schedule.ts';
import { setDesk, plain, type Ran } from '../features/desk.ts';
import { shown } from './pictures.ts';
import { attached, pack, peek, store, tree } from './look.ts';
import { given } from '../features/gate.ts';
import { fork, move, nameIt } from './sessions.ts';
import { actions, Terminals } from './terminal.ts';
import { Door } from './door.ts';
import { editors, openIn } from './editors.ts';
import { bring, commit, fell, lastSubject, plant, pull, push, trees } from './git.ts';
import { Updater } from './update.ts';
import { Far } from '../far/far.ts';
import { running } from '../features/tasks.ts';

const WEB = new URL('./web/', import.meta.url);
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const KEEP_OPEN = 4;
/** What the overview on the right can hold. */
const TONES = ['cloud', 'mask', 'local', 'violet', 'rose'];
const WIDGETS = ['steps', 'context', 'limits', 'usage', 'changes', 'pulls', 'agents', 'people', 'schedule', 'local'];

/** For one window on this Mac, or with `sock` for a window that comes over SSH, see src/far. */
export async function serve(on: number | { sock: string } = 0) {
  const sock = typeof on === 'object' ? on.sock : undefined;
  const key = process.env.WADDLE_KEY || randomBytes(24).toString('base64url'); delete process.env.WADDLE_KEY; // not for what the agent starts
  const runtime = await ModelRuntime.create({ authPath: join(agentDir, 'auth.json'), modelsPath: join(agentDir, 'models.json') });
  await runtime.refresh({ allowNetwork: false });
  const found = () => { send({ type: 'models', models: models() }); send({ type: 'servers-away', servers: away() }); for (const r of rooms.values()) void r.renew(runtime).catch(() => {}); };

  const windows = new Set<ServerResponse>(), rooms = new Map<string, Room>(), visits = new Map<string, Guest>();
  lastSeen(runtime); void discover(runtime, () => found()).then(() => found()).catch(() => {});
  const far = sock ? undefined : new Far((e) => send(e), (url) => openOutside(url));
  const send = (event: any) => {
    // Three lists hold what is here and what is on other machines.
    if (far && event.type === 'terms') event = { type: 'terms', terms: far.terms(terms.list()) }; else if (far && event.type === 'trees') event = { type: 'trees', trees: far.trees(trees()) }; else if (far && event.type === 'schedule') event = { type: 'schedule', tasks: far.tasks(schedule.list) };
    const data = `${JSON.stringify(event)}\n`; for (const w of windows) w.write(data); };
  const wasBusy = new Set<string>(), stale = new Set<string>();
  /** The files that go with every request changed: rooms read them again, a busy one when it is done. */
  const reread = async () => { for (const r of rooms.values()) if (r.busy) stale.add(r.id); else await r.session.reload().catch(() => {}); };
  const emit = (event: any) => {
    const room = rooms.get(event.room);
    if (event.type === 'meta' && room) {
      event = { ...event, meta: { ...event.meta, people: share.people(room), waits: share.waits(room) } };
      if (wasBusy.has(room.id) && !event.meta.busy) { wasBusy.delete(room.id); tellLimits(); setTimeout(async () => { if (room.busy) return; if (stale.delete(room.id)) await room.session.reload().catch(() => {}); if (!room.busy) share.nextWaiting(room); }, 50); }
      if (event.meta.busy) wasBusy.add(room.id);
    }
    send(event);
    if (room && event.type !== 'notice') share.pass(room, event);
  };
  share.setLane(async (room, name) => { const lane = await openRoom({ cwd: room.cwd }), m = room.session.model; if (m) await lane.model(runtime, m.provider, m.id).catch(() => {}); lane.mode(room.meta().mode === 'bypass' ? 'auto' : room.meta().mode); lane.session.setSessionName(name); send({ type: 'room', ...whole(lane) }); return lane; });
  share.onPeople((room) => { room.touch(); share.tellPeople(room); });
  onLevel.add((bird, up, you) => send({ type: 'levels', levels: levels(), bird, up, you }));
  for (const on of [onSteps, onAgents, onTouch]) on.add((id) => rooms.get(id)?.touch());

  // Your own choice of model for new sessions and for visits.
  let chosen: { provider: string; id: string } | undefined;
  const usable = () => runtime.getAvailableSnapshot().filter((m) => (m.provider as string) !== 'unknown' && (familyOf(m.provider) !== 'local' || answers(m.provider) || (m.provider === chosen?.provider && m.id === chosen.id)));
  const mine = () => { const list = usable(); return list.find((m) => m.provider === chosen?.provider && m.id === chosen.id) ?? [...rooms.values()].at(-1)?.session.model ?? list.find((m) => PREFERRED[m.provider] === m.id) ?? list[0]; };

  function models() {
    // Dated names point at a model that is in the list already.
    const list = usable().filter((m, _i, l) => !(/-\d{8}$/.test(m.id) && l.some((x) => x.provider === m.provider && m.id.startsWith(`${x.id}-`))));
    const row = (m: (typeof list)[number]) => ({ provider: m.provider, id: m.id, name: (m.name ?? m.id).replace(/ \(latest\)$/, ''), window: m.contextWindow, ...(m.provider.startsWith('away-') && { at: serverOf(m.provider) }), in: m.cost?.input ?? 0, out: m.cost?.output ?? 0, local: isLocal(m) });
    return {
      families: (['claude', 'chatgpt', 'gemini'] as Exclude<Family, 'local'>[]).map((id) => { const on = PROVIDERS[id].find((p) => list.some((m) => m.provider === p)); return { id, provider: on ?? PROVIDERS[id][0]!, ready: !!on, plan: !!on && runtime.isUsingOAuth(on), rests: !!on && rests(on), allow: get(`allow.${id}`), models: on ? list.filter((m) => m.provider === on).map(row) : [] }; }),
      local: list.filter((m) => familyOf(m.provider) === 'local').map(row),
      other: list.filter((m) => !familyOf(m.provider)).map(row),
    };
  }

  /** Every account in the order in which they take over, with what is used of it. */
  async function limits() {
    const list = usable(), said = new Set<string>();
    return Promise.all(orderOf(get('relay.order')).map(async ({ id, on }) => {
      const family = familyOf(id), ready = list.some((m) => (id === 'local' ? isLocal(m) : m.provider === id)), own = ready && family && !said.has(family);
      if (own) said.add(family);
      return { id, on, name: ACCOUNTS[id], family, ready, plan: ready && id !== 'local' && runtime.isUsingOAuth(id), rest: restsUntil(id), windows: windowsOf(id), budget: own ? await budget(family) ?? null : null };
    }));
  }
  let telling: NodeJS.Timeout | undefined;
  const tellLimits = () => { telling ??= setTimeout(() => { telling = undefined; void limits().then((l) => send({ type: 'limits', limits: l })); }, 200); };
  onLimits.add(tellLimits);

  const need = (id: unknown): Room => { const r = rooms.get(String(id)); if (!r) throw new Error('That session is not open'); r.used = Date.now(); return r; };
  const whole = (r: Room) => ({ meta: { ...r.meta(), people: share.people(r), waits: share.waits(r) }, items: [...r.items.values()], live: r.live });
  const dir = (cwd: unknown) => { const d = String(cwd ?? ''); if (!isAbsolute(d) || !existsSync(d) || !statSync(d).isDirectory()) throw new Error('That folder is not there'); return d; };
  /** A session without a project gets its folder back if an empty one was swept away. */
  const home = (cwd: string) => (isLoose(cwd) ? looseFolder(cwd) : dir(cwd));
  const at = (a: any) => rooms.get(String(a.room))?.cwd ?? dir(a.cwd);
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

  const schedule = new Schedule(async (t, opened) => {
    const room = await openRoom({ cwd: dir(t.cwd) });
    room.session.setSessionName(t.name); room.mode(t.mode);
    send({ type: 'room', ...whole(room) }); opened(room.id);
    await room.send(t.prompt);
    const last: any = room.session.messages.findLast((m) => m.role === 'assistant');
    if (last?.stopReason === 'error' || last?.stopReason === 'aborted') throw new Error(last.errorMessage || 'Stopped');
  }, () => send({ type: 'schedule', tasks: schedule.list }));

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
  const openOutside = (url: string) => { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error('Only web addresses'); if (sock) return send({ type: 'outside', url: u.href }); execFile('/usr/bin/open', [u.href], () => {}); };

  const STATE = join(HOME, 'app.json');
  let kept: { seen: string[]; last?: string; folders: string[]; model?: { provider: string; id: string }; layout?: { mine: string[]; width: number; left: boolean; near: number; shut: string[] }; /** The overview was given pull requests. */ pulls?: true; pinned: string[]; projects?: string[]; tones?: Record<string, string> } = { seen: [], folders: [], pinned: [] };
  try { kept = { ...kept, ...JSON.parse(readFileSync(STATE, 'utf8')) }; } catch { /* first start */ }
  // Pull requests came later: an overview from before gets them once, and what you take out after that stays out.
  if (kept.layout && !kept.pulls) { const mine = kept.layout.mine.filter((w) => w !== 'pulls'), after = mine.indexOf('changes'); mine.splice(after < 0 ? mine.length : after + 1, 0, 'pulls'); kept = { ...kept, layout: { ...kept.layout, mine }, pulls: true }; }
  chosen = kept.model;
  const keep = (o: Partial<typeof kept>) => { kept = { ...kept, ...o }; mkdirSync(HOME, { recursive: true, mode: 0o700 }); writeFileSync(STATE, JSON.stringify(kept), { mode: 0o600 }); };
  const remember = (cwd: string) => isLoose(cwd) || keep({ folders: [cwd, ...kept.folders.filter((f) => f !== cwd)].slice(0, 12), last: cwd });

  let known = new Map<string, { file: string; cwd: string }>();
  async function sessions() {
    const list = await SessionManager.listAll();
    known = new Map(list.map((s) => [s.id, { file: s.path, cwd: s.cwd }]));
    places = list.filter((s) => s.messageCount && s.cwd).sort((a, b) => +b.modified - +a.modified).map((s) => ({ id: s.id, title: titleOf(s), cwd: s.cwd, at: +s.modified, file: s.path }));
    return Promise.all(places.slice(0, 300).map(async ({ file, ...s }) => {
      // Who answered last is at the end of the file; it is read again only when the file changed.
      const old = payers.get(s.id), by = old?.at === s.at ? old.by : await lastProvider(file).then((p) => (p ? familyOf(p) : undefined)); payers.set(s.id, { at: s.at, by });
      return { ...s, by };
    }));
  }
  /** The projects in the left side. Only you add one; at the first start they are the folders you already worked in. */
  async function projects(): Promise<string[]> {
    if (!kept.projects) { const t = trees(); await sessions(); keep({ projects: [...new Set([...places.map((p) => t[p.cwd]?.parent ?? p.cwd), ...kept.folders.map((f) => t[f]?.parent ?? f)])].filter((f) => existsSync(f) && !isLoose(f)) }); }
    return kept.projects!.filter((f) => far?.has(f) || existsSync(f));
  }
  /** A session that is on disk, with where it is. */
  async function saved(id: unknown) {
    if (!known.has(String(id))) await sessions();
    const s = known.get(String(id)); if (!s || !existsSync(s.file)) throw new Error('That session is gone');
    return { id: String(id), ...s };
  }
  /** The same, closed first: nobody may write to a file that is about to go. */
  async function resting(id: unknown, what: string) {
    const s = await saved(id), r = rooms.get(s.id);
    if (r?.busy) throw new Error('Wait until the agent is done');
    if (r && share.shared(r)) throw new Error(`A shared session cannot be ${what}`);
    if (r) { rooms.delete(r.id); await r.close(); }
    return s;
  }
  const pin = (id: string, on: boolean) => keep({ pinned: [...(on ? [id] : []), ...kept.pinned.filter((p) => p !== id)].slice(0, 40) });
  const titleOf = (s: { name?: string; firstMessage: string }) => s.name ?? short(s.firstMessage.replace(/^From [^\n]*:\n/, ''));
  let places: Place[] = [], hunt = 0; const payers = new Map<string, { at: number; by?: Family }>();

  /** Hooks and servers are read when a session starts; the ones that rest start again. */
  const again = async () => { forgetServer(); for (const r of rooms.values()) if (!r.busy) await r.session.reload().catch(() => {}); };
  const changed = async () => { await again(); return plugins(); };
  const terms = new Terminals(send);
  // What the agent can do with the panels beside the conversation, see features/desk.ts.
  const hands = new Map<string, { room: string; command: string; done: (r: Ran | null) => void }>(), looks = new Map<number, (r: any) => void>(); let nextLook = 1;
  const mineOf = (cwd: string, id: string) => { if (!terms.list().some((t) => t.id === id && t.cwd === cwd)) throw new Error('No terminal of this folder has that id'); return id; };
  setDesk({
    list: (cwd) => terms.list().filter((t) => t.cwd === cwd), open: (cwd, run) => terms.open({ cwd, run }).id, type: (cwd, id, text) => { terms.type(mineOf(cwd, id), text); },
    read: async (cwd, id, wait, signal) => terms.said(mineOf(cwd, id), wait, signal),
    hand: (room, call, command, signal) => new Promise((ok) => {
      const r = rooms.get(room); if (!r || signal?.aborted) return ok(null);
      const done = (x: Ran | null) => { if (!hands.delete(call)) return; r.hand = [...hands.values()].find((h) => h.room === room)?.command ?? null; r.touch(); ok(x); };
      hands.set(call, { room, command, done }); r.hand = command; r.touch(); signal?.addEventListener('abort', () => done(null), { once: true });
    }),
    // Only the window of the Mac app has a browser that can be worked.
    ...(process.env.WADDLE_APP && { browse: (room: string, what: Record<string, unknown>, signal?: AbortSignal) => new Promise((ok) => {
      const ask = nextLook++, end = (r: any) => { clearTimeout(late); looks.delete(ask); ok(r); }, late = setTimeout(() => end({ error: 'The browser did not answer' }), 30_000);
      looks.set(ask, end); signal?.addEventListener('abort', () => end({ error: 'Stopped' }), { once: true }); send({ type: 'web', ask, room, what: { ...what, local: state.level === 'Local' } });
    }) }),
  });
  const awake = async (id: string) => { const open = rooms.get(id); if (open) { open.used = Date.now(); return open; } const s = await saved(id); return openRoom({ cwd: home(s.cwd), file: s.file }); };
  const door = new Door({ rooms, schedule, send, dir, list: sessions, tell: (r) => send({ type: 'room', ...whole(r) }), open: awake, start: (cwd) => { remember(cwd); return openRoom({ cwd }); } });

  const calls: Record<string, (a: any) => unknown> = {
    async boot(a) { if (a?.small) return { spec: SPEC }; const has = tools(); return { servers: away(), machines: far?.list() ?? [], phone: has.iphone || has.android, plugins: plugins(), trees: far ? far.trees(trees()) : trees(), projects: await projects(), tones: kept.tones ?? {}, loose: LOOSE, spec: SPEC, settings: all(), level: state.level, seen: kept.seen, folders: kept.folders.filter(existsSync), last: kept.last && existsSync(kept.last) ? kept.last : null, home: homedir(), models: models(), limits: await limits(), levels: levels(), tasks: far ? far.tasks(schedule.list) : schedule.list, me: me.list(), inbox: inbox.list(), update: updates.now, layout: kept.layout ?? null, pinned: kept.pinned, sessions: await sessions(), rooms: [...rooms.values()].map(whole), visits: [...visits.values()].map((g) => ({ visit: g.visit, items: [...g.items.values()], live: g.live })) }; },
    sessions,
    // A new search ends the one before it.
    search(a) { const mine = ++hunt; return search(String(a.q ?? '').slice(0, 200), places, () => mine === hunt); },
    async new(a) { const cwd = a.cwd ? dir(a.cwd) : looseFolder(); remember(cwd); return whole(await openRoom({ cwd })); },
    /** A session in a folder and on a branch of its own. */
    async branch(a) { const cwd = await plant(dir(a.cwd)); send({ type: 'trees', trees: trees() }); return whole(await openRoom({ cwd })); },
    open: async (a) => whole(await awake(String(a.id))),
    async remove(a) {
      if (!known.has(a.id)) await sessions();
      const s = known.get(a.id), r = rooms.get(a.id);
      if (kept.pinned.includes(a.id)) pin(a.id, false);
      if (r) { share.revokeAll(r); rooms.delete(r.id); await r.close(); }
      if (s && existsSync(s.file)) await trash(s.file);
      const cwd = s?.cwd ?? r?.cwd, left = await sessions(); sweep((f) => [...rooms.values()].some((x) => x.cwd === f));
      if (cwd && trees()[cwd] && !left.some((x) => x.cwd === cwd) && ![...rooms.values()].some((x) => x.cwd === cwd)) {
        if (await fell(cwd)) send({ type: 'trees', trees: trees() }); else send({ type: 'notice', room: a.id, text: `Not everything in ${cwd.replace(homedir(), '~')} is committed, so the folder stays` });
      }
      return left;
    },
    async rename(a) {
      const name = String(a.name).trim().slice(0, 80), r = rooms.get(String(a.room)); if (!name) throw new Error('A session needs a name');
      if (r) { r.session.setSessionName(name); r.touch(); } else nameIt((await saved(a.room)).file, name);
    },
    /** The color you gave a project. White takes it away. */
    projectTone(a) { const { [String(a.cwd)]: _old, ...rest } = kept.tones ?? {}; keep({ tones: TONES.includes(a.tone) && kept.projects?.includes(a.cwd) ? { ...rest, [a.cwd]: a.tone } : rest }); return kept.tones; },
    async project(a) {
      const cwd = String(a.cwd), all = await projects(), at = a.on !== true ? cwd : far?.has(cwd) ? far.trees({})[cwd]?.parent ?? cwd : trees()[dir(cwd)]?.parent ?? dir(cwd);
      keep({ projects: a.on === true ? (all.includes(at) ? all : [at, ...all]) : all.filter((p) => p !== at) }); if (a.on === true && !far?.has(at)) remember(at);
      return kept.projects;
    },
    /** Your order. A project that the window did not name keeps its place at the end. */
    async projectOrder(a) {
      await projects(); const all = kept.projects!, first = [...new Set<string>(Array.isArray(a.projects) ? a.projects : [])].filter((p) => all.includes(p));
      keep({ projects: [...first, ...all.filter((p) => !first.includes(p))] }); return projects();
    },
    pin(a) { pin(String(a.id), a.on === true); return kept.pinned; },
    async move(a) {
      const cwd = dir(a.cwd), s = await resting(a.id, 'moved');
      if (s.cwd !== cwd) { await move(s, cwd); remember(cwd); }
      return sessions();
    },
    async fork(a) {
      const r = rooms.get(String(a.id)); if (r?.busy) throw new Error('Wait until the agent is done');
      const s = await saved(a.id), made = fork(s, places.find((p) => p.id === s.id)?.title ?? 'Session');
      return whole(await openRoom({ cwd: home(s.cwd), file: made.file }));
    },
    async send(a) { const visit = visits.get(a.room); if (visit) return visit.say(String(a.text)); const files = attached(a.files), text = String(a.text).trim(); if (!text && !a.images?.length && !files.length) return; const r = need(a.room); if (files.length) given.set(r.id, new Set([...(given.get(r.id) ?? []), ...files.map((f) => f.path)]));
      const said = share.say(r, pack(text, files), { images: (a.images ?? []).slice(0, 8).filter((i: any) => /^image\/(png|jpeg|gif|webp)$/.test(i.mimeType) && typeof i.data === 'string').map(({ data, mimeType }: any) => ({ data, mimeType })) });
      // The answer to this call is only that the message was taken. A problem that shows later comes as a notice.
      let late = false; said.catch((e) => { if (late) send({ type: 'notice', room: a.room, text: e.message, tone: 'error' }); });
      await Promise.race([said, new Promise((ok) => setTimeout(ok, 250))]); late = true;
    },
    attach: (a) => store(String(a.name), String(a.data)),
    tree: (a) => tree(dir(a.dir)),
    peek: (a) => peek(String(a.path)),
    pick: (a) => new Promise((ok) => { const what = a.kind === 'folder' ? 'folder' : `file${a.kind === 'photos' ? ' of type {"public.image"}' : ''}`; execFile('/usr/bin/osascript', ['-e', `set l to choose ${what} with prompt "Attach" with multiple selections allowed`, '-e', 'set o to ""', '-e', 'repeat with f in l', '-e', 'set o to o & POSIX path of f & linefeed', '-e', 'end repeat', '-e', 'o'], (e, out) => ok(e ? [] : out.split('\n').filter(Boolean).map((p) => p.replace(/(.)\/$/, '$1')))); }),
    reveal(a) { const path = String(a.path); if (!existsSync(path)) throw new Error('It is not there any more'); if (process.platform === 'darwin') execFile('/usr/bin/open', ['-R', path]); },
    async stop(a) { const visit = visits.get(a.room); if (visit) { visit.stop(); return []; } return need(a.room).stop(); },
    async hurry(a) { const r = need(a.room); void r.hurry().catch((e) => send({ type: 'notice', room: a.room, text: e.message, tone: 'error' })); },
    async unsay(a) { return { text: await need(a.room).unsay(Number(a.at)) }; },
    answer(a) { need(a.room).answer(a.id, Number.isInteger(a.at) ? a.at : null, a.more && { at: (Array.isArray(a.more.at) ? a.more.at : []).filter(Number.isInteger), text: String(a.more.text ?? '').trim().slice(0, 20_000), back: !!a.more.back }); },
    shown(a) { const r = need(a.room); return shown(r.session.sessionManager.getEntries(), String(a.id), r.cwd); },
    /** Runs a command of the conversation in the terminal. What it wrote goes to the agent that waits for it, or else into the conversation. */
    deskRun(a) {
      const r = need(a.room), h = hands.get(String(a.id)), command = (h?.command ?? String(a.command ?? '')).trim(); if (!command) throw new Error('No command');
      const { id } = terms.open({ cwd: r.cwd, run: command });
      void terms.ended(id).then((x) => { if (h) return h.done(x); const text = plain(x.text).slice(-20_000).replaceAll('```', "'''"); return share.say(r, `I ran this in the terminal${x.code === undefined ? ' and closed it' : `, it ended with exit code ${x.code}`}:\n\`\`\`\n${command}\n\`\`\`\n\nIts output:\n\`\`\`\n${text || '(none)'}\n\`\`\``, {}); }).catch((e) => send({ type: 'notice', room: r.id, text: e.message, tone: 'error' }));
      return { id };
    },
    deskSkip(a) { need(a.room); hands.get(String(a.id))?.done(null); },
    webDone(a) { looks.get(a.ask)?.(a.result ?? {}); },
    mode(a) { if (!MODES.includes(a.mode)) throw new Error('No such mode'); need(a.room).mode(a.mode as Mode); },
    effort(a) { need(a.room).effort(String(a.effort)); },
    async model(a) { chosen = { provider: String(a.provider), id: String(a.id) }; keep({ model: chosen }); if (rooms.has(a.room)) await need(a.room).model(runtime, chosen.provider, chosen.id); for (const g of visits.values()) g.changedModel(); },
    async level(a) {
      if (!LEVELS.includes(a.level)) throw new Error('No such level');
      state.setLevel(a.level as Level); send({ type: 'level', level: state.level });
      const there = await far?.level(a.room); await me.sync(); send({ type: 'me', me: me.list() }); if (there) return there;
      const r = rooms.get(a.room);
      if (a.level !== 'Local' || !r || (r.session.model && isLocal(r.session.model))) return;
      await discover(runtime);
      const m = usable().find((x) => isLocal(x) && (familyOf(x.provider) !== 'local' || answers(x.provider)));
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
    /** What Waddle keeps about you, one kind at a time. Conversations go to the Trash; the rest is gone. */
    async wipe(a) {
      if (a.what === 'sessions') {
        if ([...rooms.values()].some((r) => r.busy)) throw new Error('Wait until the agent is done');
        await sessions(); for (const r of [...rooms.values()]) { share.revokeAll(r); rooms.delete(r.id); await r.close(); }
        for (const s of known.values()) if (existsSync(s.file)) await trash(s.file);
        keep({ pinned: [] }); sweep(() => false);
        for (const cwd of new Set([...known.values()].map((s) => s.cwd))) if (trees()[cwd]) await fell(cwd);
        send({ type: 'trees', trees: trees() });
      }
      else if (a.what === 'usage') { clearUsage(); clearLedger(); clearLimits(); }
      else if (a.what === 'accounts') { for (const c of await runtime.listCredentials()) await runtime.logout(c.providerId); await runtime.refresh({ allowNetwork: false }); send({ type: 'models', models: models() }); for (const r of rooms.values()) r.touch(); }
      else if (a.what === 'settings') { reset(); send({ type: 'settings', settings: all() }); send({ type: 'models', models: models() }); tellLimits(); }
      else throw new Error('Unknown');
      return sessions();
    },
    set(a) { set(String(a.key), a.value); if (/^local\./.test(String(a.key))) void discover(runtime, found, true).then(found, () => {}); far?.setting(String(a.key), a.value); send({ type: 'settings', settings: all() }); send({ type: 'models', models: models() }); tellLimits(); for (const r of rooms.values()) if (share.shared(r)) { r.touch(); share.tellPeople(r); } },
    updateCheck() { void updates.check(); },
    limits, relay(a) { const r = need(a.room); if (![null, 'ask', 'auto', 'off'].includes(a.how)) throw new Error('No such choice'); setRelay(r.session.sessionManager, a.how ?? undefined); r.touch(); },
    layout(a) { keep({ pulls: true, layout: { mine: [...new Set<string>(a.mine)].filter((w) => WIDGETS.includes(w)), width: Math.round(Math.max(160, Math.min(10_000, Number(a.width) || 340))), left: a.left !== false, near: Math.round(Math.max(200, Math.min(420, Number(a.near) || 248))), shut: (Array.isArray(a.shut) ? a.shut : []).filter((f: unknown) => typeof f === 'string').slice(-60) } }); },
    schedule: () => schedule.list, scheduleSave(a) { return schedule.save({ ...a, cwd: dir(a.cwd) }); }, scheduleRemove: (a) => schedule.remove(a.id), scheduleRun: (a) => schedule.run(a.id),
    commit: (a) => commit(where(a), String(a.message ?? ''), { push: a.push === true, sure: a.sure === true }),
    push: (a) => push(where(a)), bring: (a) => bring(where(a)), subject: (a) => lastSubject(where(a)), pull: (a) => pull(where(a), String(a.title ?? ''), String(a.body ?? '')),
    editors: () => editors(), openIn: (a) => openIn(String(a.editor), String(a.path)),
    async around(a) { const cwd = where(a), c = await project.changes(cwd).catch(() => null); return { branch: c?.branch ?? '', changed: c?.files.length ?? 0, core: !!readNote(cwd, 'core.md')?.trim() }; },
    seen(a) { keep({ seen: a.reset ? [] : [...new Set([...kept.seen, String(a.id).slice(0, 40)])] }); },
    usage: (a) => summary(a.days === 7 ? 7 : 30, a.room ? String(a.room) : undefined), ledger: () => recent(300),
    async local() { const list = await discover(runtime, found); found(); return { servers: list, machine: await machine() }; }, async watch() { return { servers: await discover(runtime, found), machine: await machine() }; },
    async serverAdd(a) { await addServer(runtime, String(a.at ?? ''), found); return away(); }, serverDrop(a) { removeServer(runtime, String(a.at), found); return away(); },
    notes: (a) => notesOf(where(a)), note: (a) => readNote(where(a), String(a.file)) ?? '', saveNote(a) { saveNote(where(a), String(a.title), String(a.text)); return notesOf(where(a)); },
    papers(a) { const cwd = at(a), r = rooms.get(String(a.room)); return { cwd, list: papers(cwd, agentDir), now: r?.session.systemPrompt ?? '' }; },
    paper: (a) => readPaper(at(a), agentDir, String(a.path)),
    async savePaper(a) { const when = writePaper(at(a), agentDir, String(a.path), String(a.text ?? ''), Number(a.at) || 0); await reread(); return { at: when }; },
    async removePaper(a) { await removePaper(at(a), agentDir, String(a.path)); await reread(); },
    changes: (a) => project.changes(where(a)), diff: (a) => project.diff(where(a), String(a.file)), pulls(a) { const cwd = where(a); return project.pulls(cwd, trees()[cwd]?.parent ?? cwd); },
    // The signs of a project. At Local nothing asks GitHub by itself, only the panel you open.
    async signs(a) { const cwd = dir(a.cwd), list = isLoose(cwd) ? null : await project.signs(cwd, { quiet: state.level === 'Local', fresh: a.fresh === true }); return { branch: list ? await project.branchOf(cwd) : '', list }; },
    files: (a) => project.files(where(a), String(a.query ?? '').slice(0, 200)),
    terms: () => (far ? far.terms(terms.list()) : terms.list()), termOpen(a) { const cwd = at(a); return terms.open({ cwd, run: a.run && String(a.run).slice(0, 4000), name: a.name && String(a.name), cols: a.cols, rows: a.rows }); }, termRead: (a) => terms.read(a.id), termType(a) { terms.type(a.id, a.data); }, termSize(a) { terms.resize(a.id, a.cols, a.rows); }, termShut(a) { terms.shut(a.id); }, actions: (a) => actions(at(a)),
    phones: async () => ({ tools: tools(), list: await phones() }), phoneLook: async (a) => phoneLook(await phone(a.id)), phoneDo: async (a) => { await act(await phone(a.id), a); return {}; },
    plugins: () => plugins(),
    skills(a) { const cwd = at(a), say = (s: { name: string; description: string }) => ({ name: s.name, about: s.description }); return { on: trusted(cwd) === true, list: isLoose(cwd) ? [] : projectSkills(cwd).map(say), own: ownSkills(agentDir).map(say) }; },
    trust(a) { trust(at(a), a.on === true); return {}; },
    async pluginAdd(a) { await addPlugin(String(a.from ?? '')); return changed(); }, async pluginSet(a) { setPlugin(String(a.name), a.on === true); return changed(); }, async pluginRemove(a) { removePlugin(String(a.name)); return changed(); },
    hooks: () => hooks(), saveHooks(a) { saveHooks(a.hooks); return hooks(); },
    mcp: () => servers(), market: () => MARKET,
    async mcpFix(a) {
      const name = String(a.name), it = servers().find((s) => s.name === name && s.on); if (!it) throw new Error('That server is off');
      const r = rooms.get(a.room) ?? [...rooms.values()][0]; if (!r) throw new Error('Open a session first');
      if (it.needs === 'signin' && byTool(name)) { await withTool(name); await again(); return servers(); }
      forgetServer(name); await r.server(it.needs === 'signin' ? 'login' : 'reconnect', name); await again(); return servers();
    },
    async saveMcp(a) { saveServer(a); await again(); return servers(); },
    invite: (a) => share.invite(need(a.room), a.role === 'editor' ? 'editor' : 'viewer'), revoke(a) { share.revoke(String(a.id)); }, role(a) { share.setRole(String(a.id), a.role === 'editor' ? 'editor' : 'viewer'); },
    async join(a) { const g = new Guest(String(a.code), runtime, mine as any, send); if (visits.has(g.id)) throw new Error('You are already there'); visits.set(g.id, g); try { await g.join(); } catch (e) { visits.delete(g.id); throw e; } return { id: g.id }; },
    async myCode(a) { if (a.on === false) me.drop(); else await me.renew(); return me.list(); }, async befriend(a) { await me.befriend(String(a.code ?? '').slice(0, 4000)); return me.list(); }, unfriend(a) { me.forget(String(a.id)); return me.list(); },
    async callIn(a) {
      const r = need(a.room), code = await share.invite(r, a.role === 'editor' ? 'editor' : 'viewer', me.nameOf(String(a.id)));
      try { return await me.call(String(a.id), r.meta().title, code); } catch (e) { share.revoke(decode(code).id); throw e; }
    },
    async inbox(a) { if (a.read) inbox.read(); else await inbox.look(newest()); return inbox.list(); }, decline(a) { inbox.take(String(a.id)); },
    async accept(a) { const v = await calls.join!({ code: inbox.codeOf(String(a.id)) }); inbox.take(String(a.id)); return v; },
    leave(a) { visits.get(a.room)?.leave(); visits.delete(a.room); send({ type: 'closed', room: a.room }); }, typing(a) { visits.get(a.room)?.typing(a.on === true); },
    outside(a) { openOutside(String(a.url)); },
    /** Other machines, see src/far. */
    machines: () => ({ list: far?.list() ?? [], known: far?.hosts() ?? [] }), machineAdd: (a) => far!.add(String(a.host ?? '')), machineNow(a) { far!.now(String(a.host)); }, machineDrop: (a) => far!.drop(String(a.host), a.all === true),
    /** The folders in a folder, to choose one on a machine that has no window. */
    here(a) { const path = String(a.path || homedir()); if (!isAbsolute(path)) throw new Error('That folder is not there'); const list = tree(dir(path)).filter((f) => f.dir && (a.hidden || !f.name.startsWith('.'))); return { path, home: homedir(), dirs: list.map((f) => f.name) }; },
    still: () => still(),
    folder: () => new Promise((ok) => execFile('/usr/bin/osascript', ['-e', 'POSIX path of (choose folder with prompt "Open a folder in Waddle")'], (e, out) => ok(e ? null : out.trim().replace(/\/$/, '')))),
  };

  const inbox: Inbox = new Inbox(() => send({ type: 'inbox', inbox: inbox.list() }));
  const me: Me = new Me({ tell: () => send({ type: 'me', me: me.list() }), called(c) { inbox.called(c); send({ type: 'notice', text: `${c.name} calls you into ${c.title || 'a session'}`, page: 'inbox' }); } });
  void me.sync().catch(() => {});

  // A new version, only for the installed app. Nothing leaves this Mac on its own while the level is Local.
  const bundle = process.env.WADDLE_BUNDLE; delete process.env.WADDLE_BUNDLE; // not for what the agent starts
  const updates = new Updater(bundle, (update) => { send({ type: 'update', update }); if (update.state === 'ready') void inbox.look(update.next); }), newest = () => updates.now.next ?? updates.now.version;
  const lookNew = () => { if (!sock && get<boolean>('update') && state.level !== 'Local') { void updates.check(); if (bundle) void inbox.look(newest()); } };
  const soon = setTimeout(lookNew, 20_000), daily = setInterval(lookNew, 24 * 3600_000); soon.unref(); daily.unref();

  /** What keeps it going when nobody looks: work, commands in the background, and tasks for later. */
  const still = () => ({ watched: windows.size > 0, works: [...rooms.values()].some((r) => r.busy) || running() || terms.list().some((t) => t.code === undefined && t.run), later: schedule.list.some((t) => t.on) });

  let origin = '';
  const allowed = (given: unknown) => typeof given === 'string' && given.length === key.length && timingSafeEqual(Buffer.from(given), Buffer.from(key));
  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', origin);
    // Another website in a browser on this Mac must not be able to talk to us: the host, the origin and the key all have to fit.
    if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin)) return void res.writeHead(403).end();
    const head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': `default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src ${process.env.WADDLE_APP ? "'self' blob:" : 'http: https: blob:'}; base-uri 'none'; form-action 'none'; frame-ancestors 'self'` };
    const outside = url.pathname.startsWith('/door/'); // `waddle do …`, with a key of its own
    if (outside || url.pathname.startsWith('/api/')) {
      if (!(outside ? door.allowed(req.headers['x-waddle-door']) : allowed(req.headers['x-waddle']))) return void res.writeHead(401, head).end();
      if (url.pathname === '/api/events') { res.writeHead(200, { ...head, 'content-type': 'application/x-ndjson' }); res.write('\n'); windows.add(res); const beat = setInterval(() => res.write('\n'), 20_000); res.on('close', () => { clearInterval(beat); windows.delete(res); }); return; }
      const set = outside ? door.calls : calls, name = url.pathname.slice(outside ? 6 : 5), call = Object.hasOwn(set, name) ? set[name] : undefined;
      if (!call || req.method !== 'POST') return void res.writeHead(404, head).end();
      try {
        let size = 0; const parts: Buffer[] = [];
        for await (const part of req) { size += part.length; if (size > 40e6) throw new Error('Too large'); parts.push(part); }
        const args = parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}, took = outside ? undefined : await far?.take(name, args);
        let out: any = took ? took.out : await call(args);
        if (far && !outside) {
          if (name === 'sessions') await Promise.race([far.refresh(), new Promise((ok) => setTimeout(ok, 1500))]);
          if (/^(?:sessions|remove|move|wipe)$/.test(name)) out = far.sessions(took ? await sessions() : out); else if (/^schedule/.test(name)) out = far.tasks(schedule.list);
          else if (name === 'boot') out = { ...out, sessions: far.sessions(out.sessions) }; else if (name === 'search') out = [...out, ...(await far.search(String(args.q ?? '').slice(0, 200)))].sort((a, b) => b.at - a.at).slice(0, 40);
        }
        res.writeHead(200, { ...head, 'content-type': 'application/json' }).end(JSON.stringify(out ?? null));
      } catch (e) { res.writeHead(400, { ...head, 'content-type': 'application/json' }).end(JSON.stringify({ error: e instanceof Error ? e.message : String(e) })); }
      return;
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const plug = /^plugin\/([a-z0-9-]+)\/([\w/-]+\.html)$/.exec(name), panel = plug && panelOf(plug[1]!, plug[2]!);
    if (panel) return void res.writeHead(200, { ...head, 'content-security-policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'", 'content-type': TYPES['.html']! }).end(panel);
    if (!/^[\w-]+(?:\/[\w-]+)?\.\w+$/.test(name) || !TYPES[extname(name)] || !existsSync(new URL(name, WEB))) return void res.writeHead(404, head).end();
    const file = readFileSync(new URL(name, WEB));
    // The first picture is already in the right light and language.
    res.writeHead(200, { ...head, 'content-type': TYPES[extname(name)]! }).end(name === 'index.html' ? file.toString('utf8').replace('<html lang="en">', `<html lang="${get('language')}" data-theme="${get('theme')}">`) : file);
  });
  await new Promise<void>((ok, no) => { server.once('error', no); sock ? server.listen(sock, ok) : server.listen(on as number, '127.0.0.1', ok); });
  origin = sock ? 'http://waddle' : `http://127.0.0.1:${(server.address() as any).port}`;
  // The command `waddle do` finds only a window's own Waddle.
  if (!sock) door.opened(origin); far?.begin();
  return {
    url: `${origin}/#${key}`, origin, key, rooms, updates, still,
    async close() { far?.close(); door.close(); terms.close(); clearTimeout(soon); clearInterval(daily); me.close(); schedule.close(); onLimits.delete(tellLimits); clearTimeout(telling); share.revokeAll(); for (const g of visits.values()) g.leave(); for (const r of rooms.values()) await r.close().catch(() => {}); for (const w of windows) w.end(); server.closeAllConnections(); server.close(); },
  };
}
