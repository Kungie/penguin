// What the window knows. Screens read it and redraw their part when told.
export const S = {
  spec: [], settings: {}, level: 'Mask', seen: [], folders: [], last: null, home: '', models: { families: [], local: [], other: [] }, sessions: [], machines: [], servers: [], limits: [], levels: {}, tasks: [], me: { off: false, code: '', friends: [] }, around: new Map(), marks: new Map(), ends: new Map(),
  rooms: new Map(), current: null, panel: 'mine', open: true, page: null, mine: ['steps', 'context', 'limits', 'changes', 'pulls', 'agents', 'local'], width: 340, left: true, near: 248, shut: [], pinned: [], projects: [], tones: {}, pulls: new Map(), inbox: { list: [], new: 0 },
};
export const room = () => S.rooms.get(S.current);
/** The session waits for you: for an answer, or for a command only you can run. */
export const asks = (m) => !!(m?.ask || m?.hand);
export const meta = () => room()?.meta;

const told = new Map();
export const on = (what, f) => { for (const w of what.split(' ')) told.set(w, [...(told.get(w) ?? []), f]); };
export const tell = (what, data) => { for (const f of told.get(what) ?? []) f(data); };

/** Everything a room needs on this side. */
export function keep(whole) {
  const id = whole.meta?.id ?? whole.visit.id, old = S.rooms.get(id);
  const r = { draft: old?.draft ?? '', pics: old?.pics ?? [], files: old?.files ?? [], id, meta: whole.meta ?? whole.visit.meta ?? null, visit: whole.visit, items: new Map(whole.items.map((i) => [i.id, i])), live: whole.live ?? [] };
  S.rooms.set(id, r);
  return r;
}
/** A session on its own branch belongs to the project it came from. */
/** A session without a project: its folder is Waddle's, and nobody needs to see it. */
export const loose = (cwd) => !!cwd && [S.loose, ...S.machines.map((m) => m.loose)].some((at) => at && cwd.startsWith(`${at}/`));
/** The other machine a folder is on, or nothing when it is on this Mac. */
export const hostOf = (cwd) => /^ssh:\/\/([^/]+)\//.exec(cwd ?? '')?.[1] ?? '';
export const machineOf = (m) => (m?.host ? S.machines.find((x) => x.host === m.host) : undefined);
/** The models a session can use: those of the machine it runs on. */
export const modelsOf = (m) => machineOf(m)?.models ?? S.models;
/** A folder as it is said to you. */
export const tidy = (cwd) => { const host = hostOf(cwd); if (!host) return cwd.replace(S.home, '~'); const home = S.machines.find((m) => m.host === host)?.home, at = cwd.slice(6 + host.length); return `${host}  ${home && at.startsWith(home) ? `~${at.slice(home.length)}` : at}`; };
export const ofProject = (cwd) => S.trees[cwd]?.parent ?? cwd;
export const extreme = (m) => !!m && m.effort === 'agentic' && (m.mode === 'auto' || m.mode === 'bypass') && S.level === 'Cloud';
