// What the window knows. Screens read it and redraw their part when told.
export const S = {
  spec: [], settings: {}, level: 'Mask', seen: [], folders: [], last: null, home: '', models: { families: [], local: [], other: [] }, sessions: [], limits: [], levels: {}, tasks: [], me: { off: false, code: '', friends: [] }, around: new Map(), marks: new Map(), ends: new Map(),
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
export const loose = (cwd) => !!cwd && !!S.loose && cwd.startsWith(`${S.loose}/`);
export const ofProject = (cwd) => S.trees[cwd]?.parent ?? cwd;
export const extreme = (m) => !!m && m.effort === 'agentic' && m.mode === 'auto' && S.level === 'Cloud';
