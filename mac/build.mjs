// Builds Penguin.app and puts it into ~/Applications. Nothing is downloaded.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname, { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const run = (bin, args, o = {}) => execFileSync(bin, args, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 64 << 20, ...o });
const work = mkdtempSync(join(tmpdir(), 'penguin-build-')), app = join(work, 'Penguin.app'), inside = join(app, 'Contents'), res = join(inside, 'Resources');
const ID = 'dev.penguin.app', target = join(homedir(), 'Applications', 'Penguin.app');
try {
  for (const d of ['MacOS', 'Resources/app']) mkdirSync(join(inside, d), { recursive: true });
  const swift = (out, ...files) => run('swiftc', ['-O', '-swift-version', '5', '-target', `${process.arch === 'arm64' ? 'arm64' : 'x86_64'}-apple-macos14.0`, '-o', out, ...files.map((f) => (f.startsWith('-') ? f : join('mac', f)))]);
  swift(join(inside, 'MacOS', 'Penguin'), '-parse-as-library', 'Penguin.swift'); swift(join(res, 'penguin-hand'), 'hand.swift');

  const icons = join(work, 'icon.iconset'); mkdirSync(icons);
  swift(join(work, 'icon'), 'icon.swift'); run(join(work, 'icon'), [join(root, 'brand/01-arch/assets/logo-transparent-dark.svg'), icons]); run('iconutil', ['-c', 'icns', '-o', join(res, 'icon.icns'), icons]);

  // The code, and only what it needs to run. Copies that iCloud makes ("name 2.ts") stay out.
  const wanted = (from) => !/(?: \d+(?:\.[^/]*)?|\.DS_Store|\.map|\.d\.[cm]?ts)$/.test(from);
  for (const d of ['bin', 'src', 'assets', 'package.json']) cpSync(join(root, d), join(res, 'app', d), { recursive: true, filter: wanted });
  const packages = run('npm', ['ls', '--omit=dev', '--all', '--parseable']).trim().split('\n').slice(1).map((p) => relative(root, p)).filter((p) => p.startsWith('node_modules/'));
  for (const p of packages) cpSync(join(root, p), join(res, 'app', p), { recursive: true, filter: (from) => wanted(from) && !relative(join(root, p), from).split('/').includes('node_modules') });

  const why = 'The agent works in the folder you choose.', x = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const plist = { CFBundleIdentifier: ID, CFBundleName: 'Penguin', CFBundleDisplayName: 'Penguin', CFBundleExecutable: 'Penguin', CFBundleIconFile: 'icon', CFBundlePackageType: 'APPL', CFBundleShortVersionString: version, CFBundleVersion: version, LSMinimumSystemVersion: '14.0', LSApplicationCategoryType: 'public.app-category.developer-tools', PenguinNode: process.execPath, NSDesktopFolderUsageDescription: why, NSDocumentsFolderUsageDescription: why, NSDownloadsFolderUsageDescription: why, NSRemovableVolumesUsageDescription: why, NSNetworkVolumesUsageDescription: why, NSLocalNetworkUsageDescription: 'Your other Macs and your friends reach your sessions over the local network.' };
  writeFileSync(join(inside, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict>\n${Object.entries(plist).map(([k, v]) => `<key>${k}</key><string>${x(v)}</string>`).join('\n')}\n<key>NSHighResolutionCapable</key><true/>\n<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/><key>NSAllowsArbitraryLoadsInWebContent</key><true/></dict>\n</dict></plist>\n`);
  run('codesign', ['--force', '--sign', '-', join(res, 'penguin-hand')]); run('codesign', ['--force', '--sign', '-', app]); run('codesign', ['--verify', '--strict', app]);

  mkdirSync(join(homedir(), 'Applications'), { recursive: true });
  if (existsSync(target)) {
    const old = run('/usr/libexec/PlistBuddy', ['-c', 'Print CFBundleIdentifier', join(target, 'Contents/Info.plist')]).trim();
    if (old !== ID) throw new Error(`${target} is another app. It stays as it is.`);
    renameSync(target, join(work, 'old.app'));
  }
  run('ditto', [app, target]);
  console.log(`${target}  ${run('du', ['-sh', target]).split('\t')[0].trim()}  ${packages.length} packages`);
} finally { rmSync(work, { recursive: true, force: true }); }
