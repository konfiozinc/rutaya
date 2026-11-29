/* RutaYa · service worker (v3, rama Nivel B).
   No guarda nada en caché: no hay funcionamiento offline a propósito.
   Sirve para:
     1. Que la app sea instalable (Chrome exige un handler de fetch).
     2. Que las notificaciones del sistema enfoquen la app al tocarlas.
     3. Recibir notificaciones push con la app cerrada o el celular bloqueado.

   Versión: 3 (el cambio de nombre fuerza la actualización en los celulares). */

const VERSION = 'rutaya-v3';
const DESTINO_APP = './#/transportista';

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

/* ---------------- Nivel B: notificaciones push ---------------- */

/* Llega un mensaje con la app cerrada o en segundo plano. */
self.addEventListener('push', function (evento) {
  let datos = {
    titulo: 'Nueva carrera',
    cuerpo: 'Tienes una carrera asignada en RutaYa.',
    numero: '',
    destino: '',
    minutos: '',
    url: DESTINO_APP,
  };

  try {
    if (evento.data) {
      const recibido = evento.data.json();
      const aviso = recibido.notification || {};
      const extra = recibido.data || {};
      datos = {
        titulo: aviso.title || extra.title || datos.titulo,
        cuerpo: aviso.body || extra.body || datos.cuerpo,
        numero: extra.numero || '',
        destino: extra.destino || '',
        minutos: extra.minutos || '',
        url: extra.url || DESTINO_APP,
      };
    }
  } catch (error) {
    try {
      const texto = evento.data ? evento.data.text() : '';
      if (texto) datos.cuerpo = texto;
    } catch (errorTexto) {
      /* se queda el mensaje por defecto */
    }
  }

  const opciones = {
    body: datos.cuerpo,
    // Un aviso de carrera no debe desaparecer solo.
    requireInteraction: true,
    renotify: true,
    tag: 'rutaya-carrera',
    vibrate: [500, 200, 500, 200, 900],
    icon: './icono-192.png',
    badge: './favicon-64.png',
    lang: 'es',
    dir: 'ltr',
    data: { url: datos.url, numero: datos.numero },
    actions: [{ action: 'ver', title: 'Ver carrera' }],
  };

  evento.waitUntil(self.registration.showNotification(datos.titulo, opciones));
});

/* El transportista toca la notificación (o su botón "Ver carrera"). */
self.addEventListener('notificationclick', function (evento) {
  const accion = evento.action;
  evento.notification.close();

  if (accion === 'cerrar') return;

  let destino = DESTINO_APP;
  try {
    if (evento.notification.data && evento.notification.data.url) {
      destino = evento.notification.data.url;
    }
  } catch (error) {
    /* se usa el destino por defecto */
  }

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

self.RUTAYA_SW_VERSION = VERSION;
