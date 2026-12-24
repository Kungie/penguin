// The sandbox for commands: the system itself keeps them to the folder they work in and off the network, whatever they start.
// The gate asks before a command gets more. If the box cannot be made, the command does not run.
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { createBashToolDefinition, getShellConfig } from '@earendil-works/pi-coding-agent';
import { get } from '../settings.ts';
import { HOME } from '../state.ts';
import { programs, signIns } from './signins.ts';
import { forFriend } from './rights.ts';
import { canBox, LINUX_BOX, MAC_BOX } from './canbox.ts';
import { inside, real } from './gate.ts';

const MAC = process.platform === 'darwin';
export { canBox };
export const boxed = () => canBox && get<boolean>('box');

export type Reach = 'folder' | 'network' | 'mac';
/** How far a command wants to go. Anything that is not one of the two wider words is the folder. */
export const reachOf = (input: { reach?: unknown } | undefined): Reach => (input?.reach === 'network' || input?.reach === 'mac' ? input.reach : 'folder');
export const REACH = { reach: { type: 'string', enum: ['folder', 'network', 'mac'], description: 'folder, the default: in the sandbox. network: the internet too, for installs, git push or gh. mac: no sandbox. The user is asked for network and mac' } };

const q = (s: string) => { if (/[\x00-\x1f]/.test(s)) throw new Error('A folder with such a name cannot be put in the sandbox'); return `"${s.replace(/[\\"]/g, '\\$&')}"`; };
const names = (list: string[]) => list.map((n) => `(global-name "com.apple.${n}")`).join(' ');
/** What programs need to run at all. Not in it: starting apps and jobs, the clipboard, the screen, the keychain. */
const SERVICES = ['system.opendirectoryd.libinfo', 'system.opendirectoryd.membership', 'system.logger', 'logd', 'system.notification_center', 'bsd.dirhelper', 'SystemConfiguration.configd', 'SystemConfiguration.DNSConfiguration', 'FSEvents', 'fonts', 'FontObjectsServer', 'CoreServices.coreservicesd', 'lsd.mapdb'];
/** For certificates, and for what git and gh keep in the keychain. */
const ONLINE = ['trustd', 'trustd.agent', 'TrustEvaluationAgent', 'SecurityServer', 'securityd.xpc', 'networkd', 'cfnetwork.cfnetworkagent'];

/**
 * The git folder a project writes its commits to: its own, that of the repository around it, or that of the main folder when this one is a
 * branch of its own. A file `.git` can name any place, so it only counts when that place names this folder back.
 */
export function gitOf(cwd: string): string | undefined {
  for (let at = cwd; ; at = dirname(at)) {
    const git = join(at, '.git');
    try {
      if (lstatSync(git).isDirectory()) return existsSync(join(git, 'HEAD')) ? git : undefined;
      const to = real(resolve(at, /^gitdir: (.+)$/m.exec(readFileSync(git, 'utf8'))![1]!.trim())), all = dirname(dirname(to));
      return basename(dirname(to)) === 'worktrees' && basename(all) === '.git' && real(readFileSync(join(to, 'gitdir'), 'utf8').trim()) === real(git) ? all : undefined;
    } catch (e: any) { if (e?.code !== 'ENOENT' && e?.code !== 'ENOTDIR') return undefined; }
    if (dirname(at) === at) return undefined;
  }
}

/** Temporary files and caches, apart for each folder, so that one project cannot leave something for another. macOS clears it. */
function scratch(cwd: string) {
  const all = join(tmpdir(), MAC ? 'waddle-box' : `waddle-box-${process.getuid?.()}`), dir = join(all, createHash('sha256').update(cwd).digest('hex').slice(0, 16));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  // Others can write in `/tmp` too: neither folder may be theirs, or open to them.
  for (const d of [all, dir]) { const s = lstatSync(d); if (!s.isDirectory() || s.uid !== process.getuid?.() || s.mode & 0o022) throw new Error('The sandbox has no folder for temporary files'); }
  return real(dir);
}

type Kind = 'folder' | 'network' | 'look';
/** `look` is for programs Waddle starts by itself, see check.ts: they write nothing, reach nothing and read nothing of yours but the project. */
export function profile(cwd: string, kind: Kind, tmp: string, reads: string[] = [], friend = false) {
  const home = real(homedir()), wide = inside(home, cwd), at = q(real(cwd)), own = q(real(HOME)), t = q(tmp), git = gitOf(real(cwd)), agent = process.env.SSH_AUTH_SOCK;
  // Above the home folder nothing is a project. In the home folder itself the files that start programs stay as they are.
  const writes = kind === 'look' || (wide && real(cwd) !== home) ? [] : [
    `(allow file-write* (subpath ${at})${git ? ` (subpath ${q(git)})` : ''})`,
    // Hooks, settings and what leads to other settings run code outside the box, the next time you or Waddle use git.
    ...(wide ? [`(deny file-write* (subpath ${q(join(home, 'Library'))}) (regex #"^${home.replace(/[^\w/]/g, '.')}/[.]"))`] : []),
    '(deny file-write* (regex #"/\\.git/(.*/)?(hooks|config|config\\.worktree|commondir)(/|$)" #"/\\.git/modules(/|$)"))',
    '(deny file-write-create file-write-unlink (regex #"/\\.git$" #"/\\.git/worktrees(/[^/]+)?$"))',
    // A branch may be called hooks.
    ...(git ? [`(allow file-write* (subpath ${q(join(git, 'refs'))}) (subpath ${q(join(git, 'logs'))}))`] : []),
  ];
  const net = kind === 'look' ? [] : [
    '(allow network-bind network-inbound (local ip "localhost:*"))', '(allow network-outbound (remote ip "localhost:*"))',
    `(allow network-bind network-inbound (local unix-socket (subpath ${at})) (local unix-socket (subpath ${t})))`, `(allow network-outbound (remote unix-socket (subpath ${at})) (remote unix-socket (subpath ${t})))`,
    ...(kind === 'network' ? ['(allow network-bind network-inbound (local ip "*:*"))', '(allow network-outbound (remote ip "*:*") (literal "/private/var/run/mDNSResponder"))', ...(agent ? [`(allow network-outbound (remote unix-socket (path-literal ${q(real(agent))})))`] : [])] : []),
  ];
  const see = kind === 'look' ? [`(deny file-read-data (subpath ${q(real(homedir()))}) (subpath "/Volumes"))`, `(allow file-read-data (subpath ${at}) ${reads.map((r) => real(r)).filter((r) => !inside(real(homedir()), r)).map((r) => `(subpath ${q(r)})`).join(' ')})`] : [];
  // Sign-ins of other programs are for no command here, and for one on the network only where it needs them. A friend sees the project and programs, nothing else of yours.
  const only = (p: string) => !inside(real(cwd), p), hide = kind === 'look' ? [] : [
    ...(friend ? [`(deny file-read-data (subpath ${q(home)}) (subpath "/Volumes"))`, `(allow file-read-data (subpath ${at}) (subpath ${t}) ${[...(git ? [git] : []), ...programs()].map((p) => `(subpath ${q(real(p))})`).join(' ')})`] : []),
    `(deny file-read-data ${signIns(kind === 'network' && !friend).map((p) => real(p)).filter(only).map((p) => `(subpath ${q(p)})`).join(' ')})`,
  ];
  return [
    '(version 1)', '(allow default)',
    '(deny file-write*)', ...writes, `(allow file-write* (subpath ${t}) (literal "/dev/null") (literal "/dev/zero") (literal "/dev/tty") (literal "/dev/ptmx") (literal "/dev/dtracehelper") (regex #"^/dev/fd/"))`,
    '(deny network*)', ...net, ...see, ...hide,
    // Other terminals, other programs, apps and jobs: each would act for the command outside the box.
    '(deny file-read-data file-ioctl file-write* (regex #"^/dev/ttys"))', '(allow file-read-data file-ioctl file-write* (require-all (regex #"^/dev/ttys") (extension "com.apple.sandbox.pty")))',
    '(deny lsopen appleevent-send job-creation)', '(deny signal)', '(allow signal (target same-sandbox))', '(deny mach-lookup mach-register mach-priv-task-port)',
    `(allow mach-lookup ${names(kind === 'network' ? [...SERVICES, ...ONLINE] : SERVICES)})`,
    // Waddle's own folder holds the sign-ins. Only the command `waddle do` and the way to the open app stay readable.
    `(deny file-read* file-write* (subpath ${own}))`, `(allow file-read-metadata (literal ${own}))`, ...(friend ? [] : [`(allow file-read* (subpath ${q(join(real(HOME), 'bin'))}) (literal ${q(join(real(HOME), 'door.json'))}))`]),
  ].join('\n');
}

/**
 * The same on Linux, with bubblewrap. Everything is there to read, only the folder and its own temporary place to write. `/tmp` and `/run` are
 * empty, because the sockets of other programs in them would act for the command. A command has a `localhost` of its own unless it has the network.
 * Bubblewrap cannot forbid a name that is not there yet, so in a folder without git a command can make a `.git`; it cannot change one that is there.
 */
export function wrap(cwd: string, kind: Exclude<Kind, 'look'>, tmp: string, friend = false): string[] {
  const at = real(cwd), own = real(HOME), git = gitOf(at), agent = process.env.SSH_AUTH_SOCK, fixed = git ? ['hooks', 'config', 'config.worktree', 'commondir', 'modules'].map((n) => join(git, n)).filter(existsSync) : [];
  const read = (p: string) => ['--ro-bind-try', p, p], write = (p: string) => ['--bind', p, p];
  const home = real(homedir()), wide = inside(home, at), seen = (friend ? programs() : []).flatMap(read);
  // A folder of sign-ins is empty in there, and so is a file.
  const hide = signIns(kind === 'network' && !friend).map((p) => real(p)).filter((p) => !inside(at, p) && existsSync(p)).flatMap((p) => (statSync(p).isDirectory() ? ['--tmpfs', p] : ['--ro-bind', '/dev/null', p]));
  return ['--die-with-parent', '--new-session', '--unshare-pid', '--unshare-ipc', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--tmpfs', '/run', ...(friend ? ['--tmpfs', home, ...seen] : hide), ...(existsSync(own) ? ['--tmpfs', own, ...(friend ? [] : [...read(join(own, 'bin')), ...read(join(own, 'door.json'))])] : []),
    // The home folder, or one above it, is no project: there a command only reads.
    ...(wide ? [] : write(at)), ...write(tmp), ...(git ? write(git) : []), ...fixed.flatMap(read),
    ...(kind === 'network' ? [...read('/run/systemd/resolve'), ...read('/run/resolvconf'), ...(agent ? ['--bind-try', agent, agent] : [])] : ['--unshare-net']), '--chdir', at];
}

/** Programs that would not work in the box as they are. */
const OURS = fileURLToPath(new URL('./bin', import.meta.url));

export type Start = { bin: string; args: string[]; env: NodeJS.ProcessEnv };
/** Without what looks like a key, for what a friend starts. */
const nameless = (env: NodeJS.ProcessEnv) => Object.fromEntries(Object.entries(env).filter(([k]) => !/TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|_KEY$|_KEY_ID$|^SSH_AUTH_SOCK$/i.test(k)));
/** The same program, started inside the box. */
export function inBox(cwd: string, kind: Kind, bin: string, args: string[], env: NodeJS.ProcessEnv = process.env, reads?: string[], friend = false): Start {
  if (!canBox) throw new Error('There is no sandbox on this system');
  if (!statSync(cwd).isDirectory()) throw new Error('The folder is gone');
  const tmp = scratch(real(cwd)), cache = (name: string) => join(tmp, 'cache', name);
  if (!MAC && kind === 'look') throw new Error('There is no such sandbox on this system');
  return { ...(MAC ? { bin: MAC_BOX, args: ['-p', profile(cwd, kind, tmp, reads, friend), bin, ...args] } : { bin: LINUX_BOX, args: [...wrap(cwd, kind as 'folder' | 'network', tmp, friend), bin, ...args] }), env: { ...(friend ? nameless(env) : env), ...(MAC && { PATH: `${OURS}:${env.PATH ?? ''}` }), TMPDIR: `${tmp}/`, npm_config_cache: cache('npm'), PIP_CACHE_DIR: cache('pip'), UV_CACHE_DIR: cache('uv'), GOCACHE: cache('go'), CLANG_MODULE_CACHE_PATH: cache('clang'),
    // Without a network npm would try again for most of a minute.
    ...(kind !== 'network' && { npm_config_fetch_retries: '0' }) } };
}
/** A shell command as it is started, boxed when the setting says so. */
export function shellFor(command: string, cwd: string, reach: Reach, env?: NodeJS.ProcessEnv, friend = false): Start {
  const { shell, args } = getShellConfig();
  return boxed() && reach !== 'mac' ? inBox(cwd, reach, shell, [...args, command], env, undefined, friend) : { bin: shell, args: [...args, command], env: env ?? process.env };
}

const STOPPED = /operation not permitted|\bEPERM\b|sandbox_apply|could not resolve host|\bENOTFOUND\b|\bEAI_AGAIN\b|nodename nor servname|name resolution|network is unreachable|failed to connect to|dial tcp|connection error|read-only file system/i;
/** Said after a command that failed the way the box makes commands fail, so that the model does not look for the reason elsewhere. */
export const hint = (out: string, reach: Reach) => (boxed() && reach !== 'mac' && STOPPED.test(out) ? `\n\nThe sandbox may have stopped this. Here a command writes only in this folder and in $TMPDIR${reach === 'folder' ? ', and has no network' : ''}. If it needs more, run it again with reach ${reach === 'folder' ? '"network" or ' : ''}"mac", and the user is asked.` : '');

const sh = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`;
export function box(pi: ExtensionAPI) {
  if (!canBox) return;
  const plain = createBashToolDefinition(process.cwd());
  pi.registerTool({
    ...plain,
    parameters: { ...plain.parameters, properties: { ...plain.parameters.properties, ...REACH } } as any,
    async execute(id: string, params: any, signal: any, update: any, ctx: any) {
      const reach = reachOf(params), friend = forFriend(ctx);
      const tool = createBashToolDefinition(ctx.cwd, { spawnHook: (s) => { if (!boxed() || reach === 'mac') return s; const b = shellFor(s.command, s.cwd, reach, s.env, friend); return { cwd: s.cwd, env: b.env, command: `exec ${[b.bin, ...b.args].map(sh).join(' ')}` }; } });
      const { reach: _, ...rest } = params;
      try {
        // A command that failed is a result that says so, not an exception.
        const r: any = await tool.execute(id, rest, signal, update, ctx), more = r.isError ? hint(r.content.map((c: any) => c.text ?? '').join('\n'), reach) : '';
        return more ? { ...r, content: [...r.content, { type: 'text', text: more.trim() }] } : r;
      } catch (e) { if (e instanceof Error) e.message += hint(e.message, reach); throw e; }
    },
  } as any);
  pi.on('before_agent_start', (event) => {
    if (boxed()) (event.systemPromptOptions.sections ??= {}).sandbox = `Commands write only in the working folder and $TMPDIR, and reach only this machine, not the internet.${MAC ? '' : ' Each command has its own localhost, and /tmp is empty: use $TMPDIR.'} Set reach to "network" for one that needs the internet, and to "mac" for one that must write elsewhere, change git settings, clone or start an app. Do not try to get around it.`;
  });
}
