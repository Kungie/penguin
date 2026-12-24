// Being a friend in someone else's room.
import { searching } from '../features/websearch.ts';
import { connect, type TLSSocket } from 'node:tls';
import type { ModelRuntime } from '@earendil-works/pi-coding-agent';
import { label } from '../features/models.ts';
import { walk } from '../membrane/guard.ts';
import { shownYours } from '../levels.ts';
import { get } from '../settings.ts';
import { proofOf, type Person } from './host.ts';
import { fromHost, peopleFrom, plainName } from './tidy.ts';
import { CIPHERS, decode, line, type Invite, type Role } from './wire.ts';

type Model = Parameters<ModelRuntime['streamSimple']>[0];
export type Visit = { /** You work in a context of your own there. */ own?: boolean; id: string; role: Role; you: string; people: Person[]; here: boolean; meta?: any; pays: string };
const PER_MESSAGE = 200;
/** The host's stand-ins count from 1, and so do yours. Theirs get another form here, so that yours never take their place. */
const theirs = (v: any) => walk(v, (t) => t.replace(/⟦([A-Z]+)·(\d+)⟧/g, '⟦$1·h$2⟧')) as any;
const back = (v: any) => walk(v, (t) => t.replace(/⟦([A-Z]+)·h(\d+)⟧/g, '⟦$1·$2⟧')) as any;

export class Guest {
  readonly id: string;
  visit: Visit;
  items = new Map<string, any>(); live: any[] = [];
  #invite: Invite; #runtime: ModelRuntime; #model: () => Model | undefined; #tell: (event: any) => void;
  #socket?: TLSSocket; #send: (m: object) => void = () => {}; #over = false; #left = false; #asks = 0; #running = new Map<string, AbortController>(); #tries = 0;

  constructor(code: string, runtime: ModelRuntime, model: () => Model | undefined, tell: (event: any) => void) {
    this.#invite = decode(code); this.#runtime = runtime; this.#model = model; this.#tell = tell;
    this.id = `visit-${this.#invite.id}`;
    this.visit = { id: this.id, role: 'viewer', you: '', people: [], here: false, pays: '' };
  }

  /** Tries each address; the first that answers with the right key wins. */
  async join() {
    let last: Error | undefined;
    for (const host of this.#invite.hosts) {
      try { return await this.#dial(host); } catch (e) { last = e as Error; }
    }
    throw new Error(`Could not reach your friend. You both need to be on the same network or VPN${last && /alert|handshake|decrypt|SSL/i.test(last.message) ? ', or the invite was taken back' : ''}.`);
  }
  #dial(host: string) {
    return new Promise<void>((ok, no) => {
      const socket = connect({ host, port: this.#invite.port, ...CIPHERS, rejectUnauthorized: false, checkServerIdentity: () => undefined, pskCallback: () => ({ psk: this.#invite.key, identity: this.#invite.id }) } as any);
      const timer = setTimeout(() => socket.destroy(new Error('No answer')), 5000);
      let welcomed = false;
      socket.on('error', (e) => { clearTimeout(timer); no(e); });
      socket.on('close', () => { clearTimeout(timer); if (!welcomed) return no(new Error('No answer')); if (this.#socket === socket) this.#lost(); });
      socket.on('secureConnect', () => {
        const send = line(socket, (m) => {
          if (m.t === 'welcome' && !welcomed) { welcomed = true; clearTimeout(timer); this.#socket = socket; this.#send = send; this.#tries = 0; this.visit = { ...this.visit, role: m.role === 'editor' ? 'editor' : 'viewer', you: plainName(m.you), here: true }; this.#show(); ok(); return; }
          if (welcomed) this.#hear(m);
        });
        const model = this.#model();
        send({ t: 'hello', id: this.#invite.id, proof: proofOf(socket, this.#invite.key), name: get('name'), bird: get('bird'), tone: get('tone'), level: shownYours(), pays: model && { provider: model.provider, label: label(model as any) } });
      });
    });
  }
  #lost() {
    this.visit.here = false; this.#stopAll(); this.#show();
    if (this.#over || this.#tries++ > 20) return;
    setTimeout(() => { if (!this.#over) void this.join().catch(() => this.#lost()); }, Math.min(30_000, 1000 * 2 ** this.#tries)).unref();
  }
  #show() { if (this.#left) return; const model = this.#model(); this.visit.pays = model ? label(model as any) : ''; this.#tell({ type: 'visit', visit: this.visit }); }
  #hear(m: any) {
    switch (m.t) {
      case 'event': {
        // Only the conversation and its state. Everything else a window listens to belongs to this Waddle.
        const said = fromHost(m.event); if (!said) return; const e = { ...said, room: this.id };
        if (e.type === 'items') { if (e.all) this.items = new Map(e.all.map((i: any) => [i.id, i])); for (const i of e.add ?? []) this.items.set(i.id, i); if (e.live) this.live = e.live; }
        if (e.type === 'meta') { if (this.visit.meta?.busy && !e.meta.busy) this.#asks = 0; e.meta = { ...e.meta, id: this.id }; this.visit.meta = e.meta; }
        return this.#tell(e);
      }
      case 'people': this.visit.people = peopleFrom(m.people) as Person[]; this.visit.own = m.own === true; return this.#show();
      case 'role': this.visit.role = m.role === 'editor' ? 'editor' : 'viewer'; return this.#show();
      case 'notice': return this.#tell({ type: 'notice', room: this.id, text: String(m.text).slice(0, 500), tone: m.tone === 'error' ? 'error' : undefined });
      case 'bye': this.#over = true; this.#tell({ type: 'notice', room: this.id, text: String(m.why).slice(0, 200) }); return;
      case 'forget': this.#running.get(m.request)?.abort(); return;
      case 'ask': return void this.#answer(m);
    }
  }
  /** The host's Waddle wants an answer from your model. It gets one only for a message you sent. */
  async #answer(m: any) {
    const no = (text: string) => this.#send({ t: 'fail', request: m.request, text });
    if (this.#asks <= 0) return no('This account is only used for messages of its owner');
    this.#asks--;
    const model = this.#model();
    if (!model) return no('No model is chosen on this side');
    if (m.options?.search === true && !searching(model as any)) return no('This model has no web search');
    const stop = new AbortController();
    this.#running.set(m.request, stop);
    try {
      // The same guard as for your own sessions: your level, your permissions, your ledger.
      const context = theirs(m.context);
      const stream = this.#runtime.streamSimple(model, { messages: context.messages, ...(context.systemPrompt && { systemPrompt: context.systemPrompt }), ...(context.tools && { tools: context.tools }) } as any, { signal: stop.signal, maxTokens: m.options?.maxTokens, ...(m.options?.search === true && { onPayload: searching(model as any) }), ...(model.reasoning && m.options?.reasoning && { reasoning: m.options.reasoning }) } as any);
      let last = 0;
      for await (const event of stream as any) {
        // Text comes in many small events that each carry the whole answer so far. A few a second are enough.
        if (/_delta$/.test(event.type) && Date.now() - last < 120) continue;
        last = Date.now(); this.#send({ t: 'part', request: m.request, event: back(event) });
      }
      this.#send({ t: 'end', request: m.request, message: back(await stream.result()) });
    } catch (e) { no(e instanceof Error ? e.message : String(e)); }
    finally { this.#running.delete(m.request); }
  }
  #stopAll() { for (const c of this.#running.values()) c.abort(); this.#running.clear(); this.#asks = 0; }
  say(text: string) { if (!this.visit.here) throw new Error('Not connected'); this.#asks = PER_MESSAGE; this.#send({ t: 'send', text }); }
  typing(on: boolean) { this.#send({ t: 'typing', on }); }
  stop() { this.#stopAll(); this.#send({ t: 'stop' }); }
  changedModel() { const model = this.#model(); this.#send({ t: 'pays', pays: model && { provider: model.provider, label: label(model as any) } }); this.#show(); }
  leave() { this.#over = this.#left = true; this.#stopAll(); this.#socket?.end(); }
}
