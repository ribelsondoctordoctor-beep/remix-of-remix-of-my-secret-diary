export const LEGACY_APP_PATH = '/legacy/index.html';

export function allowOfflineWorker(hostname: string, production: boolean, framed: boolean, search: string) {
  const host = hostname.toLowerCase();
  if (!production || framed || new URLSearchParams(search).get('sw') === 'off') return false;
  const managed = ['lovable.app', 'gpt-eng.com', 'gptengineer.run'].some(domain => host.endsWith('.' + domain));
  const label = host.split('.')[0] ?? '';
  if (managed && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))) return false;
  return !['lovableproject.com', 'lovableproject-dev.com', 'beta.lovable.dev'].some(domain => host === domain || host.endsWith('.' + domain));
}

export async function registerOfflineWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!allowOfflineWorker(location.hostname, import.meta.env.PROD, window.self !== window.top, location.search)) {
    for (const registration of await navigator.serviceWorker.getRegistrations()) {
      if ([registration.active, registration.waiting, registration.installing].some(worker => worker && new URL(worker.scriptURL).pathname === '/sw.js')) await registration.unregister();
    }
    return;
  }
  await navigator.serviceWorker.register('/sw.js');
  const registration = await navigator.serviceWorker.ready;
  if (!location.pathname.startsWith('/~oauth')) {
    // Prime the shell and the framed diary app: only pages loaded under the worker are cached.
    const cache = await caches.open(`workbox-runtime-${registration.scope}`).catch(() => null);
    for (const path of new Set([location.pathname, LEGACY_APP_PATH])) {
      try { if (cache && !await cache.match(path)) await cache.add(path); } catch { /* The next successful navigation primes offline use. */ }
    }
  }
}