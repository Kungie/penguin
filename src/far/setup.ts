// Puts Waddle on another machine: the code this window runs, over your SSH connection, into one folder there.
// Node comes from nodejs.org when that machine has none, and only when it is the file we know by its checksum.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Refused, run } from './ssh.ts';

const ROOT = fileURLToPath(new URL('../..', import.meta.url)), NODE = '24.24.0';
const SUMS: Record<string, string> = {
  'linux-x64': 'dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937', 'linux-arm64': 'b6f6681e3560e4d61ffbcd6686e25640624276f4b6b28015647bbeee0fb9a5a8',
  'darwin-x64': '584e8ea7a28ae61bd74d550c23883026b6febf7c0def35588a0ff62128875272', 'darwin-arm64': 'a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14',
};
/** Everything of Waddle on that machine is in here: the program, its data, its sign-ins. */
export const PLACE = '.waddle-there';

let stamped = '';
/** Names this very code, so that a new version is noticed even when its number stayed the same. */
export function stamp() {
  if (stamped) return stamped;
  const sum = createHash('sha256'), walk = (dir: string) => { for (const e of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const at = join(dir, e.name); if (e.isDirectory()) walk(at); else sum.update(relative(ROOT, at)).update(readFileSync(at)); } };
  walk(join(ROOT, 'src')); sum.update(readFileSync(join(ROOT, 'package.json')));
  return (stamped = `${JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version}-${sum.digest('hex').slice(0, 10)}`);
}

export type There = { os: string; home: string; node: string; has: string[] };
const LOOK = `cd || exit 1
echo "os $(uname -s)-$(uname -m)"
echo "home $PWD"
if ldd --version 2>&1 | grep -qi musl; then echo "musl yes"; fi
ok() { [ -n "$1" ] && [ -x "$1" ] && "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=19)?0:1)' 2>/dev/null; }
for n in "$PWD/${PLACE}/node/bin/node" "$(command -v node 2>/dev/null)" "$("\${SHELL:-/bin/sh}" -lc 'command -v node' 2>/dev/null </dev/null | tail -1)"; do if ok "$n"; then echo "node $n"; break; fi; done
for a in ${PLACE}/app/*/ready; do [ -f "$a" ] && echo "has $(basename "$(dirname "$a")")"; done
exit 0
`;
export async function look(host: string, signal?: AbortSignal): Promise<There> {
  const said = (await run(host, 'sh -s', { input: LOOK, signal })).split('\n'), of = (k: string) => said.filter((l) => l.startsWith(`${k} `)).map((l) => l.slice(k.length + 1));
  const os = (of('os')[0] ?? '').toLowerCase().replace('x86_64', 'x64').replace('aarch64', 'arm64'), node = of('node')[0] ?? '', home = of('home')[0] ?? '';
  if (!home.startsWith('/') || /[\n'"\\]/.test(home)) throw new Refused(`${host} did not say where your folder is`, true);
  if (!node && !(os in SUMS && !of('musl').length)) throw new Refused(`${host} needs Node 22.19 or newer. Install it there first`, true);
  return { os, home, node, has: of('has') };
}

const NODES = (os: string) => `set -e
cd; mkdir -p ${PLACE}; cd ${PLACE}; rm -rf node.new; mkdir node.new; f=node.new/node.tgz; u=https://nodejs.org/dist/v${NODE}/node-v${NODE}-${os}.tar.gz
if command -v curl >/dev/null; then curl -fsSL --proto =https "$u" -o $f; elif command -v wget >/dev/null; then wget -q "$u" -O $f; else echo "It has neither curl nor wget to load Node" >&2; exit 1; fi
s=$( (sha256sum $f 2>/dev/null || shasum -a 256 $f) | cut -d' ' -f1)
[ "$s" = ${SUMS[os]} ] || { rm -rf node.new; echo "The Node that came is not the right one" >&2; exit 1; }
tar xzf $f -C node.new --strip-components=1; rm $f; rm -rf node; mv node.new node
`;

/** What goes over: the code and the packages it runs with. In the app that is all there is; in a checkout the tools for building stay here. */
async function cargo(): Promise<string[]> {
  const code = ['bin', 'src', 'assets', 'package.json'];
  if (!existsSync(join(ROOT, 'node_modules', 'typescript'))) return [...code, 'node_modules'];
  const list = await new Promise<string>((ok, no) => execFile('npm', ['ls', '--omit=dev', '--all', '--parseable'], { cwd: ROOT, maxBuffer: 16 << 20 }, (e, out) => (out ? ok(out) : no(e))));
  const all = list.trim().split('\n').map((p) => relative(ROOT, p)).filter((p) => p.startsWith('node_modules/'));
  return [...code, ...all.filter((p) => !all.some((o) => p !== o && p.startsWith(`${o}/`)))];
}

export type Step = 'look' | 'node' | 'send' | 'start' | 'ready';
/** Everything that is missing, and nothing twice. */
export async function setup(host: string, tell: (s: Step) => void, signal?: AbortSignal): Promise<There> {
  tell('look'); let there = await look(host, signal);
  if (!there.node) { tell('node'); await run(host, 'sh -s', { input: NODES(there.os), timeout: 600_000, signal }); there = await look(host, signal); if (!there.node) throw new Refused(`Node does not run on ${host}`, true); }
  const name = stamp();
  if (!there.has.includes(name)) {
    tell('send');
    const tar = spawn('tar', ['czf', '-', '--exclude=*.map', '--exclude=*.d.ts', '-C', ROOT, ...(await cargo())], { env: { ...process.env, COPYFILE_DISABLE: '1' }, stdio: ['ignore', 'pipe', 'ignore'], signal }); tar.on('error', () => {});
    const packed = new Promise<void>((ok, no) => tar.on('close', (code) => (code ? no(new Refused('Waddle could not be packed')) : ok()))); packed.catch(() => {});
    const at = `${PLACE}/app/${name}`;
    // Half a copy never counts: the mark is written when all of it arrived. Older ones go, but not the one that may still run.
    await run(host, `sh -c 'cd && umask 077 && rm -rf ${at}.new && mkdir -p ${at}.new && tar xzf - -C ${at}.new && rm -rf ${at} && mv ${at}.new ${at}'`, { input: tar.stdout, timeout: 900_000, signal });
    await packed;
    await run(host, `sh -c 'cd && : > ${at}/ready && cd ${PLACE}/app && ls -1t | tail -n +4 | while read -r d; do rm -rf "./$d"; done'`, { signal });
  }
  return there;
}

export type Runs = { key: string; sock: string; stamp: string; old?: boolean };
/** Starts it there, or finds the one that runs. It goes on when the connection ends. */
export async function start(host: string, there: There, signal?: AbortSignal): Promise<Runs> {
  if (/['\n]/.test(there.node)) throw new Refused('Node is in a folder with a name that cannot be used', true);
  const out = await run(host, `sh -c 'cd && exec "${there.node}" --no-warnings "${there.home}/${PLACE}/app/${stamp()}/bin/waddle.mjs" there ${stamp()}'`, { timeout: 90_000, signal });
  const said = /^there (\{.*\})$/m.exec(out)?.[1]; if (!said) throw new Refused(`Waddle did not start on ${host}`);
  return JSON.parse(said);
}
/** Ends it there. With `all` everything of Waddle on that machine goes, conversations and sign-ins included. */
export const remove = (host: string, all: boolean) => run(host, 'sh -s', { input: `cd || exit 1
p=$(sed -n 's/.*"pid":\\([0-9]*\\).*/\\1/p' ${PLACE}/there.json 2>/dev/null)
if [ -n "$p" ] && ps -o command= -p "$p" 2>/dev/null | grep -q waddle; then kill "$p"; for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$p" 2>/dev/null || break; sleep 0.5; done; fi
${all ? `rm -rf ${PLACE}` : ''}
exit 0
` });
