import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const out = process.argv[2] ?? 'installer-release';
const stage = await mkdtemp(join(tmpdir(), 'diary-installer-'));
const appDir = join(stage, 'app');
await mkdir(appDir, { recursive: true });

const run = (command, args) => {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run('node', ['scripts/prepare-native.mjs']);
await cp('electron/main.cjs', join(appDir, 'main.cjs'));
await cp('native-dist', join(appDir, 'app'), { recursive: true });
await writeFile(join(appDir, 'package.json'), JSON.stringify({
  name: 'my-secret-diary',
  productName: 'My Secret Diary',
  version: '1.0.0',
  description: 'My Secret Diary para computador, com leitura offline',
  main: 'main.cjs',
}, null, 2));

const config = {
  appId: 'com.mysecretdiary.app',
  productName: 'My Secret Diary',
  electronVersion: '45.6.1',
  directories: { app: appDir, output: resolve(out) },
  files: ['main.cjs', 'app/**/*', 'package.json'],
  asar: true,
  win: { target: [{ target: 'nsis', arch: ['x64'] }], icon: resolve('electron/icon.ico') },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'My Secret Diary',
    uninstallDisplayName: 'My Secret Diary',
    artifactName: 'MySecretDiary-Setup-${version}.exe',
  },
};
await writeFile(join(stage, 'electron-builder.yml'), Object.entries(config).map(([key, value]) => `${key}: ${JSON.stringify(value)}\n`).join(''));

run('npx', ['--yes', 'electron-builder@26.0.12', '--projectDir', stage, '--config', join(stage, 'electron-builder.yml'), '--win', 'nsis', '--x64']);
console.log(`Windows installer ready in ${resolve(out)}.`);
await rm(stage, { recursive: true, force: true });
