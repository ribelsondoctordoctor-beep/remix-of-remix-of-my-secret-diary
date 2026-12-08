import { cp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';

// Package the imported, browser-only app, not the SSR server output.
await rm('native-dist', { recursive: true, force: true });
await mkdir('native-dist', { recursive: true });
await cp('public/legacy', 'native-dist/legacy', { recursive: true });
const html = await readFile('public/legacy/index.html', 'utf8');
await writeFile('native-dist/index.html', html.replaceAll('src="vendor/', 'src="legacy/vendor/').replaceAll('href="vendor/', 'href="legacy/vendor/'));
console.log('Local Android assets ready in native-dist.');