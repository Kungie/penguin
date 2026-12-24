// Waddle as a pi extension.
import { homedir } from 'node:os';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';
import { truncateToWidth, visibleWidth } from '@earendil-works/pi-tui';
import { huddle } from './context/huddle.ts';
import { rookery } from './context/rookery.ts';
import { agents } from './features/agents.ts';
import { box } from './features/box.ts';
import { checks } from './features/check.ts';
import { computer } from './features/computer.ts';
import { phone } from './features/phone.ts';
import { web } from './features/fetch.ts';
import { websearch } from './features/websearch.ts';
import { skills } from './features/skills.ts';
import { small, smallRules } from './features/small.ts';
import { onReading } from './local/speak.ts';
import { prompt, WORK } from './features/prompt.ts';
import { files } from './features/files.ts';
import { gate } from './features/gate.ts';
import { runHooks } from './features/hooks.ts';
import { chooseLogin, chooseModel, label } from './features/models.ts';
import { nextMode, plan } from './features/plan.ts';
import { privacy, setLevel } from './features/privacy.ts';
import { relay } from './features/relay.ts';
import { rewind } from './features/rewind.ts';
import { search } from './features/search.ts';
import { show } from './features/show.ts';
import { steps } from './features/steps.ts';
import { tasks } from './features/tasks.ts';
import { browser, terminal } from './features/desk.ts';
import { question } from './features/question.ts';
import { together } from './features/together.ts';
import { install } from './membrane/guard.ts';
import { isLoose } from './loose.ts';
import { idOf, LEVELS, modeOf, state, type Level } from './state.ts';
import { Composer } from './ui/composer.ts';
import { settings } from './ui/more.ts';
import { Header } from './ui/header.ts';
import { useBar } from './ui/list.ts';
import { dim } from './ui/theme.ts';
import { usage } from './usage.ts';

const COMMANDS: [string, string][] = [['plan', 'Plan before editing'], ['rewind', 'Back to a checkpoint'], ['compact', 'Older turns become a note'], ['model', 'Switch model'], ['mask', 'Cloud, mask or local'], ['tasks', 'Background work'], ['ledger', 'What left this machine'], ['login', 'Sign in with a subscription'], ['sessions', 'Go to another session'], ['settings', 'Permissions, accounts, agents'], ['extensions', 'Servers and skills'], ['machine', 'Work on another machine']];
/** pi commands that upload the session. */
const UPLOADS = /^\/(share|bug)(\s|$)/;

/** What every session has, an agent's too. */
function base(pi: ExtensionAPI) {
  install();
  gate(pi); files(pi); box(pi); runHooks(pi); checks(pi); rookery(pi); huddle(pi); search(pi); web(pi); websearch(pi); small(pi); usage(pi); skills(pi); prompt(pi);

  pi.on('before_agent_start', (event) => {
    const parts = (event.systemPromptOptions.sections ??= {});
    if (state.door) parts.waddle_command = '`waddle do` lists, starts, writes to and reads other sessions of this app, and schedules tasks; `waddle do help` shows how. Only when the user asks for that.';
    if (state.level !== 'Mask') return;
    parts.private_data = 'Private values are replaced by stand-ins such as ⟦EMAIL·n⟧, ⟦KEY·n⟧ or ⟦USER·n⟧, with a number for n. Write each exactly as it is, also in paths, commands and code: the real value is put back on this machine before anything runs. Never guess or ask for it, and do not invent stand-ins.';
  });

}

export default function waddle(pi: ExtensionAPI) {
  base(pi);
  pi.on('before_agent_start', (event) => { (event.systemPromptOptions.sections ??= {}).how_you_work = WORK; });
  pi.on('before_agent_start', (event, ctx) => { if (isLoose(ctx.cwd)) (event.systemPromptOptions.sections ??= {}).no_project = 'This session belongs to no project. The working folder is an empty one of its own: use it for files you need on the way. When the user wants to work on their files, ask which folder they mean.'; (event.systemPromptOptions.sections ??= {}).newest_message = 'A message of the user that arrives while you work is their newest wish and wins over what you were doing: before the next call, answer it or say in one line what you change, then act on it.'; });
  plan(pi); rewind(pi); tasks(pi); privacy(pi); steps(pi); show(pi); question(pi); terminal(pi); browser(pi); together(pi); computer(pi); phone(pi); relay(pi); agents(pi, base); smallRules(pi);
  pi.on('session_start', (_event, ctx) => {
    if (ctx.mode === 'tui') screen(pi, ctx);
  });
}

function screen(pi: ExtensionAPI, ctx: ExtensionContext) {
  const { ui } = ctx;
  const bar = () => ({ model: label(ctx.model), mode: modeOf(ctx), level: state.level });
  let composer: Composer | undefined;
  const login = (provider?: string) => composer?.direct?.(provider ? `/login ${provider}` : '/login');
  const say = (error: unknown) => ui.notify(error instanceof Error ? error.message : String(error), 'error');

  useBar(bar);
  ui.setTitle('waddle');
  ui.setWorkingIndicator({ frames: [''] });
  ui.setWorkingMessage('Working');
  onReading((session, doing) => { if (session === idOf(ctx)) ui.setWorkingMessage(doing ?? 'Working'); });
  ui.setHeader(() => new Header(() => !!composer?.listOpen || ctx.sessionManager.getBranch().some((e) => e.type === 'message')));
  ui.setFooter(() => ({
    render(width: number) {
      const home = homedir(), folder = ctx.cwd === home || ctx.cwd.startsWith(`${home}/`) ? `~${ctx.cwd.slice(home.length)}` : ctx.cwd;
      const used = `${Math.round(ctx.getContextUsage()?.percent ?? 0)}%`;
      const left = truncateToWidth(process.env.WADDLE_ON ? `${process.env.WADDLE_ON}  ${folder}` : folder, Math.max(0, width - used.length - 2), '…');
      return ['', dim(left + ' '.repeat(Math.max(1, width - visibleWidth(left) - used.length)) + used)];
    },
    invalidate() {},
  }));

  ui.addAutocompleteProvider((base) => ({
    ...(base.triggerCharacters && { triggerCharacters: base.triggerCharacters }),
    applyCompletion: (...args) => base.applyCompletion(...args),
    shouldTriggerFileCompletion: (...args) => base.shouldTriggerFileCompletion?.(...args) ?? true,
    async getSuggestions(lines, row, col, options) {
      const typed = (lines[row] ?? '').slice(0, col).trimStart();
      const found = await base.getSuggestions(lines, row, col, options);
      if (options.force || !typed.startsWith('/') || typed.includes(' ')) return found;
      const start = typed.slice(1).toLowerCase();
      const ours = COMMANDS.filter(([name]) => name.startsWith(start)).map(([name, description]) => ({ value: name, label: name, description }));
      const names = new Set(COMMANDS.map(([name]) => name));
      // pi's other commands appear once you start typing their name.
      const theirs = start ? (found?.items ?? []).filter((i) => !names.has(i.value) && i.value.startsWith(start) && !UPLOADS.test(`/${i.value}`)) : [];
      const items = [...ours, ...theirs];
      return items.length ? { items, prefix: typed } : null;
    },
  }));

  ui.setEditorComponent((tui, theme, keys) => (composer = new Composer(tui, theme, keys, {
    bar,
    submit(text) {
      text = text.trim();
      const clear = () => composer?.setText('');
      if (text === '/model') { clear(); chooseModel(pi, ctx, login).catch(say); return true; }
      if (text === '/login') { clear(); chooseLogin(ctx, login).catch(say); return true; }
      if (text === '/settings') { clear(); settings(ctx).catch(say); return true; }
      if (UPLOADS.test(text)) { clear(); ui.notify('Off in Waddle: it uploads the session', 'warning'); return true; }
      if (text && !/^[/!]/.test(text) && (!ctx.model || ctx.model.provider === 'unknown')) { composer?.setText(text); chooseModel(pi, ctx, login).catch(say); return true; }
      return false;
    },
    act(id) {
      if (id === 'model') chooseModel(pi, ctx, login).catch(say);
      else if (id === 'mode') nextMode(pi, ctx);
      else if ((LEVELS as readonly string[]).includes(id)) setLevel(pi, ctx, id as Level).catch(say);
      tui.requestRender();
    },
  })));
}
