// What the window knows. Screens read it and redraw their part when told.
export const S = {
  spec: [], settings: {}, level: 'Mask', seen: [], folders: [], last: null, home: '', models: { families: [], local: [], other: [] }, sessions: [],
  rooms: new Map(), current: null, panel: 'context', open: true, page: null,
};
export const room = () => S.rooms.get(S.current);
export const meta = () => room()?.meta;

const told = new Map();
export const on = (what, f) => { for (const w of what.split(' ')) told.set(w, [...(told.get(w) ?? []), f]); };
export const tell = (what, data) => { for (const f of told.get(what) ?? []) f(data); };

/** Everything a room needs on this side. */
export function keep(whole) {
  const id = whole.meta?.id ?? whole.visit.id, old = S.rooms.get(id);
  const r = { draft: old?.draft ?? '', pics: old?.pics ?? [], id, meta: whole.meta ?? whole.visit.meta ?? null, visit: whole.visit, items: new Map(whole.items.map((i) => [i.id, i])), live: whole.live ?? [] };
  S.rooms.set(id, r);
  return r;
}
export const extreme = (m) => !!m && m.effort === 'max' && m.mode === 'auto' && S.level === 'Cloud';
