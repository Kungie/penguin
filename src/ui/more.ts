// What the window has pages for, as lists in the terminal: sessions, settings, extensions and other machines.
import { SessionManager, type ExtensionAPI, type ExtensionContext } from '@earendil-works/pi-coding-agent';
import { ask } from '../ask.ts';
import { known, goodHost } from '../far/ssh.ts';
import { heard, saveServer, servers } from '../features/mcp.ts';
import { projectSkills, trust, trusted } from '../features/skills.ts';
import { words } from './list.ts';
import { get, set, SPEC, type Spec } from '../settings.ts';

const ago = (at: number) => { const m = Math.round((Date.now() - at) / 60_000); return m < 1 ? 'now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const say = (ctx: ExtensionContext, e: unknown) => ctx.ui.notify(e instanceof Error ? e.message : String(e), 'error');

/** Settings that mean something without a window. */
const PAGES: Record<string, string> = { permissions: 'Permissions', models: 'Models', accounts: 'Accounts', agents: 'Agents', context: 'Context', general: 'General' };
const WINDOW = /^(?:startMode|sound|motion|effects|textSize|huddle\.view|relay\.order|may\.(?:computer|phone))$/;
export const mine = () => SPEC.filter((s) => s.page in PAGES && !WINDOW.test(s.key) && s.kind !== 'order');
const shown = (s: Spec) => { const v = get<string | boolean | number>(s.key); return s.kind === 'switch' ? (v ? 'On' : 'Off') : s.options?.find((o) => o.value === v)?.label ?? `${v}${s.own ?? ''}`; };

export async function settings(ctx: ExtensionContext) {
  const pages = [...new Set(mine().map((s) => s.page))]; let page = 0;
  for (;;) {
    const at = await ask(ctx, pages.map((p, value) => ({ name: PAGES[p]!, note: mine().filter((s) => s.page === p).map((s) => s.label).slice(0, 3).join(', '), value })), { typed: '/settings', selected: page });
    if (at === undefined) return;
    page = at; let row = 0;
    for (;;) {
      const list = mine().filter((s) => s.page === pages[page]), i = await ask(ctx, list.map((s, value) => ({ name: s.group && s.page !== 'permissions' ? `${s.label}, ${s.group.toLowerCase()}` : s.label, note: shown(s), value })), { typed: `/settings ${PAGES[pages[page]!]}`, selected: row });
      if (i === undefined) break;
      row = i; const s = list[i]!;
      try { await change(ctx, s); } catch (e) { say(ctx, e); }
    }
  }
}
async function change(ctx: ExtensionContext, s: Spec) {
  if (s.kind === 'switch') return set(s.key, !get<boolean>(s.key));
  if (s.options) { const now = s.options.findIndex((o) => o.value === get(s.key)), v = await ask(ctx, s.options.map((o) => ({ name: o.label, value: o.value })), { title: s.label, body: s.help, selected: Math.max(0, now) }); if (v !== undefined) set(s.key, v); return; }
  const text = (await words(ctx, s.label, String(get(s.key))))?.trim(); if (text) set(s.key, s.kind === 'number' ? Number(text) : text);
}

export function more(pi: ExtensionAPI) {
  // What pi says about the servers is said once, and kept for their list.
  pi.on('session_start', (_e, ctx) => {
    const ui = ctx.ui as any; if (ui.waddleHears) return; ui.waddleHears = true; const notify = ui.notify.bind(ui);
    ui.notify = (text: string, tone?: string) => { const said = heard(text); if (said !== null) notify(said ? `${said}. /extensions` : text, tone); };
  });
  pi.registerCommand('machine', {
    description: 'Work on another machine',
    async handler(args, ctx) {
      let [host = '', folder = ''] = args.trim().split(/\s+/);
      if (!host) {
        const picked = await ask(ctx, [...known().map((h) => ({ name: h, note: 'from your SSH settings', value: h })), { name: 'Another one', note: 'user@host', value: '' }], { typed: '/machine' }); if (picked === undefined) return;
        host = picked || ((await words(ctx, 'Name, or user@host')) ?? '').trim(); if (!host) return;
      }
      if (!goodHost(host)) return ctx.ui.notify('Write its name from your SSH settings, or user@host', 'error');
      folder ||= ((await words(ctx, `Folder on ${host}`, '~')) ?? '').trim() || '~';
      try {
        const { DOING, enter, prepare } = await import('../far/tui.ts'), there = await prepare(host, (s) => ctx.ui.notify(`${host}: ${DOING[s]}`, 'info'));
        // The screen is theirs until it ends there, then it is ours again.
        const code = await ctx.ui.custom<number>((tui, _t, _k, done) => { tui.stop(); void enter(host, there.node, folder).catch((e) => { say(ctx, e); return 0; }).then((c) => { tui.start(); tui.requestRender(true); done(c); }); return { render: () => [], invalidate() {} }; });
        if (code) ctx.ui.notify(code === 255 ? `The connection to ${host} ended. /machine ${host} ${folder} goes back` : `It ended there with ${code}`, 'warning');
      } catch (e) { say(ctx, e); }
    },
  });
  pi.registerCommand('sessions', {
    description: 'Go to another session',
    async handler(args, ctx) {
      for (let all = args.trim() === 'all'; ; all = true) {
      const list = (all ? await SessionManager.listAll() : await SessionManager.list(ctx.cwd)).filter((s) => s.messageCount > 0 && s.path !== ctx.sessionManager.getSessionFile()).sort((a, b) => +b.modified - +a.modified).slice(0, 200);
      const rows = [...list.map((s) => ({ name: s.name || s.firstMessage.split('\n')[0]!.slice(0, 80), note: `${ago(+s.modified)}${all && s.cwd ? `, ${s.cwd.split('/').at(-1)}` : ''}`, value: s.path })), ...(all ? [] : [{ name: 'Other folders', note: 'sessions of every project', value: '' }])];
      if (!rows.length) return ctx.ui.notify('No other session', 'info');
      const path = await ask(ctx, rows, { typed: '/sessions' });
      if (path === '') continue;
      if (path) await ctx.switchSession(path);
      return;
      }
    },
  });
  pi.registerCommand('extensions', {
    description: 'Servers and skills',
    async handler(_args, ctx) {
      for (;;) {
        const own = servers(), skills = projectSkills(ctx.cwd);
        const rows = [...own.map((s) => ({ name: s.title ?? s.name, note: !s.on ? 'off' : s.needs === 'signin' ? 'needs a sign-in' : s.needs ? 'no answer' : 'on', value: s.name })), ...(skills.length ? [{ name: 'Skills of this project', note: `${trusted(ctx.cwd) ? 'on' : 'off'}, ${skills.map((s) => s.name).join(', ')}`, value: ' skills' }] : []), { name: 'Add a server', note: 'address or command', value: ' add' }];
        const at = await ask(ctx, rows, { typed: '/extensions' }); if (at === undefined) return;
        try {
          if (at === ' skills') { trust(ctx.cwd, !trusted(ctx.cwd)); continue; }
          if (at === ' add') {
            const name = (await words(ctx, 'Name of the server'))?.trim(); if (!name) continue; const to = (await words(ctx, 'https:// address, or a command'))?.trim(); if (!to) continue;
            saveServer({ name, ...(/^https?:/.test(to) ? { url: to } : { command: to }) }); return void (await ctx.reload());
          }
          const s = own.find((x) => x.name === at)!, what = await ask(ctx, [{ name: 'Back', value: 'back', key: 'b' }, { name: s.on ? 'Switch off' : 'Switch on', value: 'turn', key: 's' }, ...(s.needs === 'signin' ? [{ name: 'Sign in', note: 'in your browser', value: 'login', key: 'i' }] : []), { name: 'Remove', value: 'remove', key: 'r' }], { title: s.title ?? s.name, body: s.url ?? [s.command, ...(s.args ?? [])].join(' ') });
          if (what === 'login') return void pi.sendUserMessage(`/mcp login ${s.name}`, { expandPromptTemplates: true } as any);
          if (what === 'turn' || what === 'remove') { saveServer(what === 'turn' ? { name: s.name, on: !s.on } : { name: s.name, remove: true }); return void (await ctx.reload()); }
        } catch (e) { say(ctx, e); }
      }
    },
  });
}
