import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Packages the same local files Android uses into a desktop app.
// Usage: node scripts/build-desktop.mjs [win32|darwin|linux] [x64|arm64] [output folder]
const ELECTRON_VERSION = '45.6.1';
const [platform = process.platform, arch = 'x64', out = 'desktop-release'] = process.argv.slice(2);
const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run('node', ['scripts/prepare-native.mjs']);
const stage = await mkdtemp(join(tmpdir(), 'diary-desktop-'));
await mkdir(stage, { recursive: true });
await cp('electron/main.cjs', join(stage, 'main.cjs'));
await cp('electron/package.json', join(stage, 'package.json'));
await cp('native-dist', join(stage, 'app'), { recursive: true });
run('npx', ['-y', '@electron/packager@20', stage, 'MySecretDiary', `--platform=${platform}`, `--arch=${arch}`,
  `--electron-version=${ELECTRON_VERSION}`, `--out=${resolve(out)}`, '--overwrite', `--icon=${resolve('electron/icon')}`]);
await rm(stage, { recursive: true, force: true });
console.log(`Desktop app ready in ${resolve(out)}.`);
