// Cache only the offline document. Never persist an authenticated response.
const cacheName = 'workflow-static-1';
self.addEventListener('install', (event) =>
  event.waitUntil(caches.open(cacheName).then((cache) => cache.add('/offline.html'))),
);
self.addEventListener('fetch', (event) => {
  if (
    event.request.mode === 'navigate' &&
    new URL(event.request.url).origin === self.location.origin &&
    !new URL(event.request.url).pathname.startsWith('/api/')
  ) {
    event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')));
  }
});
self.addEventListener('push', (event) => {
  const { count, more } = event.data.json();
  event.waitUntil(
    self.registration.showNotification('WorkFlow · New job matches', {
      body:
        String(count) +
        (more ? '+' : '') +
        ' new ' +
        (count === 1 ? 'role matches' : 'roles match') +
        ' your searches.',
      icon: '/icon-192.png',
      tag: 'workflow-matches',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow('/alerts'));
});
