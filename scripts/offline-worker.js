/* SHELL is injected from the finished Vite build. Do not edit the generated worker. */
const prefix = 'tango-arranger:app-shell:';
const cacheName = prefix + SHELL.version;
const origin = self.location.origin;
const shellPaths = Object.keys(SHELL.entries);

async function checkedAsset(path) {
  const request = new Request(new URL(path, origin), {
    cache: 'no-store', credentials: 'omit', redirect: 'error'
  });
  const response = await fetch(request);
  if (!response.ok) throw Error('Offline app file unavailable: ' + path);
  const bytes = await response.clone().arrayBuffer();
  const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    value => value.toString(16).padStart(2, '0')).join('');
  if (sha !== SHELL.entries[path]) throw Error('Offline app file differs from its build: ' + path);
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      for (const path of shellPaths) await cache.put(path, await checkedAsset(path));
    } catch (error) {
      // Remove only this incomplete build. The prior active build stays usable.
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

// A new build waits normally. Do not force-reload a playing or recording tab.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'tango-offline-launch-status' || !port) return;
  event.waitUntil((async () => {
    let complete = false;
    try {
      complete = (await Promise.all(shellPaths.map(path => caches.match(path, {cacheName})))).every(Boolean);
    } catch { /* Missing or restricted browser storage is not offline readiness. */ }
    port.postMessage({ build: SHELL.build, complete });
  })());
});

async function navigate(request) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 2800);
  try {
    const online = await fetch(request, { signal: abort.signal });
    if (online.ok) return online;
  } catch { /* Disconnected or temporarily unreachable. */ }
  finally { clearTimeout(timer); }
  return await caches.match('/index.html', {cacheName}) ?? Response.error();
}

self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  // Exclude API/cloud calls, explicit updates, cache-busting URLs, other sites,
  // non-GET traffic and any range-based audio. Never record online HTML or requests.
  if (request.method !== 'GET' || url.origin !== origin || url.search || request.headers.has('range')) return;
  if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
    event.respondWith(navigate(request));
  } else if (Object.hasOwn(SHELL.entries, url.pathname)) {
    const path = url.pathname;
    event.respondWith((async () => {
      const cached = await caches.match(path, {cacheName});
      return cached ?? checkedAsset(path);
    })());
  }
});
