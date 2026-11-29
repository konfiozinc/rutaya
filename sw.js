/* RutaYa · service worker mínimo (Nivel A de PWA).
   No guarda nada en caché: no hay funcionamiento offline a propósito.
   Sirve para tres cosas:
     1. Que la app sea instalable (Chrome exige un handler de fetch).
     2. Que las notificaciones del sistema enfoquen la app al tocarlas.
     3. Dejar listo el terreno para Web Push (Nivel B).

   Versión: 2 (el cambio de nombre fuerza la actualización en los celulares). */

const VERSION = 'rutaya-v2';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (evento) {
  evento.waitUntil(self.clients.claim());
});

/* Handler de fetch obligatorio para que la app sea instalable.
   Pasa todo a la red: no intercepta ni cachea nada. */
self.addEventListener('fetch', function (evento) {
  if (evento.request.method !== 'GET') return;
  evento.respondWith(fetch(evento.request));
});

/* Cuando el transportista toca una notificación, se abre o enfoca la app. */
self.addEventListener('notificationclick', function (evento) {
  evento.notification.close();

  const destino = './';

  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ventanas) {
      for (let i = 0; i < ventanas.length; i++) {
        const ventana = ventanas[i];
        if ('focus' in ventana) {
          ventana.focus();
          if ('navigate' in ventana) {
            try {
              ventana.navigate(destino);
            } catch (error) {
              /* si el navegador no deja navegar, basta con enfocar */
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(destino);
      }
    })
  );
});

/* Nivel B (pendiente): aquí irá el listener de 'push' cuando se conecte FCM. */
self.RUTAYA_SW_VERSION = VERSION;
