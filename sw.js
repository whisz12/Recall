// Recall offline cache (20270102185628): the app loads even without internet; cards sync when you're back online
const C = 'recall-20270102185628', SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/dist/umd/supabase.js', 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js',
  // the maths in Notes and the question bank, so it shows with no internet too
  ...['katex.min.css', 'katex.min.js', 'contrib/auto-render.min.js', ...['Main-Regular', 'Main-Bold', 'Main-Italic', 'Math-Italic', 'AMS-Regular', 'Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular'].map(f => 'fonts/KaTeX_' + f + '.woff2')].map(f => 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/' + f)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && !k.endsWith('-img') && k !== 'transformers-cache').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  const same = u.origin === location.origin, cdn = /cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.host);
  // card images: keep a copy so they show offline (stored by file path, since the access link changes)
  if (/supabase\.co$/.test(u.host) && u.pathname.includes('/storage/v1/object/')){
    const key = u.origin + u.pathname.replace('/object/sign/', '/object/');
    return e.respondWith(caches.open('recall-img').then(c => c.match(key).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; }))));
  }
  if (!same && !cdn) return;
  if (same && u.pathname.includes('/qbank/')) return;   // the question bank: fetched in pieces (byte ranges) and kept by the page itself
  if (u.pathname.includes('/@huggingface/')) return;   // speech recognition runtime: large, left to the browser's own cache
  if (same && /\/(version\.json|desktop\.html)$/.test(u.pathname)) return;   // update checks always go to GitHub
  if (e.request.mode === 'navigate' && !/\/(index\.html)?$/.test(u.pathname)) return;   // other pages (like download.html) never replace the cached app
  if (e.request.mode === 'navigate') return e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(C).then(c => c.put('index.html', cp)); return r; }).catch(() => caches.match('index.html')));
  e.respondWith(caches.match(e.request).then(hit => { const net = fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => hit); return hit || net; }));
});
// study group notifications (sent by the "notify" Supabase function)
self.addEventListener('push', e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch { m = { body: e.data && e.data.text() }; }
  const tag = m.tag || (m.kind === 'remind' ? 'remind' : (m.kind || 'n') + (m.group || ''));
  const show = self.registration.showNotification(m.title || 'Recall', { body: m.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag, data: { url: m.url || './', group: m.group || null, go: m.go || null } });
  // "your timer stopped" arriving after you're already back in Recall: show it (a push must), then take it away
  e.waitUntil(m.kind !== 'left' ? show : show.then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true })).then(cs => cs.some(c => c.visibilityState === 'visible') ? self.registration.getNotifications({ tag }).then(ns => ns.forEach(n => n.close())) : null));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const d = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs[0]; if (c){ if (d.go !== 'stay') c.postMessage({ go: d.group ? 'group' : 'decks', g: d.group }); return c.focus(); }
    return self.clients.openWindow(d.url || './');
  }));
});
