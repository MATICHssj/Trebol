// Parte del service worker (la importa sw.js): muestra los avisos con la app cerrada y abre la pantalla que toca.
self.addEventListener('push', (e) => {
  let a = {};
  try {
    a = e.data ? e.data.json() : {};
  } catch {
    /* aviso sin datos: se muestra el texto general */
  }
  e.waitUntil(
    Promise.all([
      self.registration.showNotification(a.title || 'Tienes un aviso nuevo', { body: a.body || '', icon: 'icono-192.png', lang: 'es-MX', data: { link: a.link || '/avisos' } }),
      self.clients.matchAll({ type: 'window' }).then((v) => v.forEach((x) => x.postMessage({ tipo: 'aviso' }))),
    ]),
  );
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Solo se abren pantallas de la app
  const link = String((e.notification.data && e.notification.data.link) || '/');
  const url = new URL(link.startsWith('/') && !link.startsWith('//') ? link : '/', self.location.origin).href;
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (v) => {
      const abierta = v[0];
      if (!abierta) return self.clients.openWindow(url);
      await abierta.focus();
      return abierta.navigate(url).catch(() => self.clients.openWindow(url));
    }),
  );
});
