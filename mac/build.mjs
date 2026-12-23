// Builds Waddle.app and puts it into ~/Applications. Nothing is downloaded.
// With --release it installs nothing and writes dist/Waddle-arm64.dmg (for people) and .zip (for updates), with the Node that runs this script inside.
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { image } from './disk.mjs';

if (process.arch !== 'arm64') throw new Error('Waddle.app is for Macs with Apple Silicon');

const root = new URL('..', import.meta.url).pathname, { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (bin, args, o = {}) => execFileSync(bin, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 64 << 20, ...o });
const work = mkdtempSync(join(tmpdir(), 'waddle-build-')), app = join(work, 'Waddle.app'), inside = join(app, 'Contents'), res = join(inside, 'Resources');
const release = process.argv.includes('--release'), ID = 'dev.waddle.app', target = join(homedir(), 'Applications', 'Waddle.app');
try {
  for (const d of ['MacOS', 'Resources/app']) mkdirSync(join(inside, d), { recursive: true });
  const swift = (out, ...files) => run('swiftc', ['-O', '-swift-version', '5', '-target', 'arm64-apple-macos14.0', '-o', out, ...files.map((f) => (f.startsWith('-') ? f : join('mac', f)))]);
  swift(join(inside, 'MacOS', 'Waddle'), '-parse-as-library', 'Waddle.swift'); swift(join(res, 'waddle-hand'), 'hand.swift');

  const icons = join(work, 'icon.iconset'); mkdirSync(icons);
  swift(join(work, 'icon'), 'icon.swift'); run(join(work, 'icon'), [join(root, 'brand/01-arch/assets/logo-transparent-dark.svg'), icons]); run('iconutil', ['-c', 'icns', '-o', join(res, 'icon.icns'), icons]);

  // The code, and only what it needs to run. Copies that iCloud makes ("name 2.ts") stay out.
  const wanted = (from) => !/(?: \d+(?:\.[^/]*)?|\.DS_Store|\.map|\.d\.[cm]?ts)$/.test(from);
  for (const d of ['bin', 'src', 'assets', 'package.json']) cpSync(join(root, d), join(res, 'app', d), { recursive: true, filter: wanted });
  const packages = run('npm', ['ls', '--omit=dev', '--all', '--parseable']).trim().split('\n').slice(1).map((p) => relative(root, p)).filter((p) => p.startsWith('node_modules/'));
  for (const p of packages) cpSync(join(root, p), join(res, 'app', p), { recursive: true, filter: (from) => wanted(from) && !relative(join(root, p), from).split('/').includes('node_modules') });

  if (release) {
    // Only a Node that stands on its own, like the one from nodejs.org. Homebrew's needs Homebrew.
    const node = realpathSync(process.execPath), license = join(dirname(node), '..', 'LICENSE');
    const own = run('otool', ['-L', node]).split('\n').slice(1).map((l) => l.trim()).filter((l) => l && !/^(\/usr\/lib|\/System)\//.test(l));
    if (own.length || !existsSync(license)) throw new Error('A release needs the Node from nodejs.org, with its LICENSE');
    cpSync(node, join(res, 'node')); chmodSync(join(res, 'node'), 0o755); cpSync(license, join(res, 'node-LICENSE'));
    cpSync(join(root, 'LICENSE'), join(res, 'LICENSE'));
  }

  const why = 'The agent works in the folder you choose.', x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const plist = { CFBundleIdentifier: ID, CFBundleName: 'Waddle', CFBundleDisplayName: 'Waddle', CFBundleExecutable: 'Waddle', CFBundleIconFile: 'icon', CFBundlePackageType: 'APPL', CFBundleShortVersionString: version, CFBundleVersion: version, LSMinimumSystemVersion: '14.0', LSApplicationCategoryType: 'public.app-category.developer-tools', ...(release ? {} : { WaddleNode: process.execPath }), NSMicrophoneUsageDescription: 'Waddle writes down what you say. The sound stays on this Mac.', NSSpeechRecognitionUsageDescription: 'Your words are written down on this Mac and sent nowhere.', NSDesktopFolderUsageDescription: why, NSDocumentsFolderUsageDescription: why, NSDownloadsFolderUsageDescription: why, NSRemovableVolumesUsageDescription: why, NSNetworkVolumesUsageDescription: why, NSLocalNetworkUsageDescription: 'Your friends reach your sessions over the local network.' };
  writeFileSync(join(inside, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n${Object.entries(plist).map(([k, v]) => `<key>${k}</key><string>${x(v)}</string>`).join('\n')}\n<key>NSHighResolutionCapable</key><true/>\n<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>\n</dict></plist>\n`);
  run('codesign', ['--force', '--sign', '-', join(res, 'waddle-hand')]); run('codesign', ['--force', '--sign', '-', app]); run('codesign', ['--verify', '--strict', app]);

  if (release) {
    const dist = join(root, 'dist'), name = join(dist, 'Waddle-arm64'), disk = join(work, 'disk');
    mkdirSync(dist, { recursive: true }); for (const e of ['dmg', 'zip']) rmSync(`${name}.${e}`, { force: true });
    // Without the attributes this Mac gave the files: each would be one more file in the zip.
    run('ditto', ['-c', '-k', '--norsrc', '--noextattr', '--keepParent', app, `${name}.zip`]);
    mkdirSync(disk); renameSync(app, join(disk, 'Waddle.app'));
    image(disk, `${name}.dmg`);
    console.log(run('du', ['-h', `${name}.dmg`, `${name}.zip`]).trim());
  } else install(packages.length);
} finally { rmSync(work, { recursive: true, force: true }); }

function install(packages) {
  mkdirSync(join(homedir(), 'Applications'), { recursive: true });
  if (existsSync(target)) {
    const old = run('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleIdentifier', join(target, 'Contents/Info.plist')]).trim();
    if (old !== ID) throw new Error(`${target} is another app. It stays as it is.`);
    renameSync(target, join(work, 'old.app'));
  }
  run('ditto', [app, target]);
  console.log(`${target}  ${run('du', ['-sh', target]).split('\t')[0].trim()}  ${packages} packages`);
}
