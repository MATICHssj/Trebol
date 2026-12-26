// La app se mudó a /Trebol/: este archivo retira la versión que quedó guardada en los teléfonos.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const c of await caches.keys()) if (c.includes('/equipo/')) await caches.delete(c);
  await self.registration.unregister();
  for (const v of await self.clients.matchAll({ type: 'window' })) v.navigate("/Trebol/");
})()));
