// Small models write a tool call as text now and then, or their thoughts into the answer. Both are found here while the text streams.

type Call = { name: string; args: object };
const MARKS = ['<tool_call>', '<function=', '[TOOL_CALLS]'], OPEN = '<think>', END = '</think>';
/** The start of a message that is a call and nothing else. */
const BARE = /^\s*(?:```(?:json|tool_call)?\s*)?[{[]\s*(?:\{\s*)?"(?:name|tool|function|type|arguments|parameters)"/, COULD = /^\s*(?:`{0,3}|```[a-z_]{0,9}\s*)(?:[{[][\s{]*(?:"[a-z]{0,10}"?)?)?$/;

const call = (j: any, names: string[]): Call | undefined => {
  if (j?.type === 'function' && typeof j.function === 'object') j = j.function;
  const name = j?.name ?? j?.tool ?? j?.function; let args = j?.arguments ?? j?.parameters ?? j?.args ?? {};
  if (typeof args === 'string') try { args = JSON.parse(args); } catch { return; }
  return names.includes(name) && args && typeof args === 'object' && !Array.isArray(args) ? { name, args } : undefined;
};
const json = (text: string, names: string[]): Call[] | undefined => {
  let j; try { j = JSON.parse(text); } catch { return; }
  const all = [j].flat().map((x) => call(x, names)); return all.length && all.every(Boolean) ? all as Call[] : undefined;
};
const value = (v: string) => { const s = v.replace(/^\n|\n$/g, ''); if (/^(?:true|false|null|-?\d+(?:\.\d+)?|[[{][\s\S]*[\]}])$/.test(s)) try { return JSON.parse(s); } catch { /* text */ } return s; };

/** The calls a text ends with, and what stands before them. Undefined unless all of it can be read and every tool exists. */
export function leak(text: string, names: string[]): { before: string; calls: Call[] } | undefined {
  const bare = /^\s*```(?:json|tool_call)?\s*([\s\S]*?)\s*```\s*$/.exec(text)?.[1] ?? text.trim(), whole = /^[{[]/.test(bare) ? json(bare, names) : undefined;
  if (whole) return { before: '', calls: whole };
  const from = Math.min(...MARKS.map((m) => text.indexOf(m)).filter((i) => i >= 0)); if (!Number.isFinite(from)) return;
  const before = text.slice(0, from); let rest = text.slice(from).trim(); const calls: Call[] = [];
  // In a code block or in quotes it is an example.
  if ((before.match(/```/g)?.length ?? 0) % 2 || /[`"']$/.test(before)) return;
  while (rest) {
    let m;
    if ((m = /^\[TOOL_CALLS\]\s*(\[[\s\S]*\])$/.exec(rest))) { const l = json(m[1]!, names); if (!l) return; calls.push(...l); rest = ''; }
    else if ((m = /^\[TOOL_CALLS\]\s*([\w-]+)\s*(?:\[ARGS\])?\s*(\{[\s\S]*?\})\s*(?=\[TOOL_CALLS\]|$)/.exec(rest))) { const l = json(`{"name":${JSON.stringify(m[1])},"arguments":${m[2]}}`, names); if (!l) return; calls.push(...l); rest = rest.slice(m[0].length); }
    else if ((m = /^(?:<tool_call>\s*)?<function=([\w-]+)>([\s\S]*?)(?:<\/function>|$)\s*(?:<\/tool_call>)?\s*/.exec(rest))) {
      const args = m[2]!.trim(), at = args.startsWith('{') ? json(`{"name":${JSON.stringify(m[1])},"arguments":${args}}`, names) : names.includes(m[1]!) ? [{ name: m[1]!, args: Object.fromEntries([...args.matchAll(/<parameter=([\w-]+)>([\s\S]*?)<\/parameter>/g)].map((p) => [p[1]!, value(p[2]!)])) }] : undefined;
      if (!at || (!args.startsWith('{') && args.replace(/<parameter=([\w-]+)>[\s\S]*?<\/parameter>/g, '').trim())) return;
      calls.push(...at); rest = rest.slice(m[0].length);
    } else if ((m = /^<tool_call>\s*([\s\S]*?)\s*(?:<\/tool_call>\s*|$)/.exec(rest))) { const l = json(m[1]!, names); if (!l) return; calls.push(...l); rest = rest.slice(m[0].length); }
    else return;
  }
  return { before, calls };
}

/** Passes text on as it comes, but keeps back what may become a call, and sends thoughts where they belong. */
export class Sieve {
  /** The whole answer so far, without its thoughts. */
  held = ''; #sent = 0; #raw = ''; #thinks = false; #begun = false; #fresh = false;
  #write: (type: 'text' | 'thinking', delta: string) => void;
  constructor(write: (type: 'text' | 'thinking', delta: string) => void) { this.#write = write; }
  add(delta: string) {
    this.#raw += delta;
    if (!this.#begun) { const s = this.#raw.trimStart(); if (!s || (OPEN.startsWith(s) && s !== OPEN)) return; this.#begun = true; if (s.startsWith(OPEN)) { this.#thinks = true; this.#raw = s.slice(OPEN.length); } }
    if (this.#thinks) {
      const at = this.#raw.indexOf(END);
      if (at < 0) { const keep = tail(this.#raw, [END]); this.#write('thinking', this.#raw.slice(0, this.#raw.length - keep)); this.#raw = this.#raw.slice(this.#raw.length - keep); return; }
      this.#write('thinking', this.#raw.slice(0, at)); this.#raw = this.#raw.slice(at + END.length); this.#thinks = false; this.#fresh = true;
    }
    if (this.#fresh) { this.#raw = this.#raw.trimStart(); if (!this.#raw) return; this.#fresh = false; }
    this.held += this.#raw; this.#raw = '';
    if (BARE.test(this.held) || COULD.test(this.held)) return;
    const mark = Math.min(...MARKS.map((m) => this.held.indexOf(m)).filter((i) => i >= 0));
    this.#to(Number.isFinite(mark) ? mark : this.held.length - tail(this.held, MARKS));
  }
  #to(end: number) { if (end > this.#sent) { this.#write('text', this.held.slice(this.#sent, end)); this.#sent = end; } }
  /** It was text after all. */
  end() { if (this.#raw) { if (this.#thinks) this.#write('thinking', this.#raw); else this.held += this.#raw; this.#raw = ''; } this.#to(this.held.length); }
  /** What was kept back is a call. */
  drop(before: string) { this.#to(before.length); this.#sent = this.held.length; }
}
/** How much of the end could be the beginning of one of these. */
function tail(text: string, marks: string[]) { let most = 0; for (const m of marks) for (let n = Math.min(m.length - 1, text.length); n > most; n--) if (text.endsWith(m.slice(0, n))) { most = n; break; } return most; }
