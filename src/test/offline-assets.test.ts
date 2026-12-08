import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('public/legacy/index.html', 'utf8');
const head = html.slice(0, html.indexOf('<style>'));

describe('Offline reading resources', () => {
  it('ships every reader and font the diary app loads, with no external host', () => {
    const refs = [...head.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1] ?? '').filter(ref => !ref.startsWith('data:'));
    expect(refs).toEqual(expect.arrayContaining(['vendor/fonts.css', 'vendor/supabase.js', 'vendor/tus.min.js', 'vendor/mammoth.browser.min.js', 'vendor/xlsx.full.min.js', 'vendor/jszip.min.js']));
    for (const ref of refs) {
      expect(ref).not.toMatch(/^(?:https?:)?\/\//);
      expect(existsSync(`public/legacy/${ref}`), ref).toBe(true);
    }
  });
  it('ships every font file named by the local stylesheet', () => {
    const fonts = [...readFileSync('public/legacy/vendor/fonts.css', 'utf8').matchAll(/url\(([^)]+)\)/g)].map(m => m[1] ?? '');
    expect(fonts.length).toBeGreaterThan(0);
    for (const font of fonts) {
      expect(font).not.toMatch(/^(?:https?:)?\/\//);
      expect(existsSync(`public/legacy/vendor/${font}`), font).toBe(true);
    }
  });
  it('ships the install icons named by the manifest', () => {
    const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { icons: { src: string }[] };
    for (const icon of manifest.icons) expect(existsSync(`public${icon.src}`), icon.src).toBe(true);
  });
  it('keeps the Android package on local files with microphone access', () => {
    expect(readFileSync('capacitor.config.ts', 'utf8')).not.toMatch(/^\s*(?:server|url)\s*:/m);
    const android = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
    expect(android).toContain('android.permission.RECORD_AUDIO');
    expect(android).toContain('android.permission.INTERNET');
  });
  it('keeps the desktop app on local files, with the microphone limited to the diary', () => {
    const main = readFileSync('electron/main.cjs', 'utf8');
    const loads = [...main.matchAll(/loadURL\(([^)]+)\)/g)].map(m => m[1] ?? '');
    expect(loads).toEqual(['`${own}/`']);
    expect(main).toContain('const HOST = `127.0.0.1:${PORT}`');
    expect(main).not.toMatch(/loadFile|nodeIntegration: true|contextIsolation: false/);
    expect(main).toContain('origin === own && ["media", "clipboard-sanitized-write"].includes(permission)');
    expect(readFileSync('scripts/build-desktop.mjs', 'utf8')).toContain("cp('native-dist', join(stage, 'app')");
  });
});
