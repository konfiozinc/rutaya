/* RutaYa · service worker mínimo.
   No guarda nada en caché (sin funcionamiento offline): solo permite que las
   notificaciones del sistema enfoquen la app cuando el transportista las toca. */

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (evento) {
  evento.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', function (evento) {
  evento.notification.close();

  var destino = '/';

  evento.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (ventanas) {
      for (var i = 0; i < ventanas.length; i++) {
        var ventana = ventanas[i];
        if ('focus' in ventana) {
          ventana.focus();
          if ('navigate' in ventana && destino) {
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
