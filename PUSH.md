# Nivel B · Notificaciones push con FCM

Rama: `feat/nivel-b-push`. **No está publicada**: `main` sigue sirviendo la versión estable.

Objetivo: que la alarma de nueva carrera llegue **con el celular bloqueado o la app cerrada**.
Mientras la app está abierta sigue funcionando la alarma con sonido de `src/alarma.ts`; el push
es la red que falta.

---

## 1. Qué ya está hecho en esta rama

| Pieza | Archivo | Estado |
|---|---|---|
| Manifest y PWA instalable | `public/manifest.webmanifest`, `public/sw.js` | ✅ |
| Service worker escucha `push` y muestra la notificación | `public/sw.js` (v3) | ✅ |
| Tocar la notificación enfoca/abre la app en `#/transportista` | `public/sw.js` | ✅ |
| Pedir permiso y obtener el token (`getToken`) | `src/push.ts` | ✅ |
| Configuración de Firebase (por `.env` o en el archivo) | `src/firebase-config.ts` | ✅ con marcadores |
| Botón «Activar avisos en segundo plano» | `src/pages/PanelTransportista.tsx` | ✅ |
| Envío del token al backend | `src/push.ts` → acción `registrarPush` | ⏳ falta el backend |

Sin configurar Firebase, todo se degrada en silencio: el botón no aparece y la app funciona
igual que hoy.

---

## 2. Lo que falta (backend, Apps Script)

Hoy el backend **no tiene dónde guardar** el token ni con qué enviar el push. Hay que añadir
tres cosas a `Codigo.gs` y volver a desplegar.

### 2.1 Columna nueva en `transportistas`

En `CONFIG.TABLAS.transportistas.campos` añade al final:

```js
'pushToken', 'pushPlataforma', 'pushActualizadoEn'
```

### 2.2 Acción nueva `registrarPush`

En el mapa `ACCIONES`:

```js
registrarPush: accionRegistrarPush,
```

Y la acción (valida el rol por sí misma, como el resto de las propias de RutaYa):

```js
function accionRegistrarPush(p, ctx) {
  var usuario = exigirSesion(ctx);
  var token = limpiar(p.token);
  if (!token) fallar('Falta el token del dispositivo.', 'BAD_REQUEST');

  return conBloqueo(function () {
    var transportista = transportistaFrescoDeUsuario(usuario.id);
    if (!transportista) fallar('Tu usuario no tiene ficha de transportista.', 'NOT_FOUND');

    // Solo se escriben estos campos: no se puede tocar nada más de la fila.
    var actualizado = actualizarRegistro('transportistas', transportista.id, {
      pushToken: token,
      pushPlataforma: limpiar(p.plataforma) || 'web',
      pushActualizadoEn: ahoraIso()
    }, ctx);

    return { transportista: actualizado };
  });
}
```

> Un transportista solo puede escribir su propia fila, y solo estas tres columnas.

### 2.3 Envío con FCM (HTTP v1)

```js
/** Pide un access token OAuth2 con el service account (RS256). */
function tokenFcm_() {
  var cache = CacheService.getScriptCache();
  var guardado = cache.get('fcm_token');
  if (guardado) return guardado;

  var props = PropertiesService.getScriptProperties();
  var correo = props.getProperty('fcm_correo');        // xxx@proyecto.iam.gserviceaccount.com
  var clave = props.getProperty('fcm_clave_privada');  // -----BEGIN PRIVATE KEY-----
  if (!correo || !clave) return '';

  var ahora = Math.floor(Date.now() / 1000);
  var cabecera = base64UrlTexto_({ alg: 'RS256', typ: 'JWT' });
  var cuerpo = base64UrlTexto_({
    iss: correo,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora,
    exp: ahora + 3600
  });

  var firma = Utilities.computeRsaSha256Signature(cabecera + '.' + cuerpo, clave);
  var jwt = cabecera + '.' + cuerpo + '.' + Utilities.base64EncodeWebSafe(firma).replace(/=+$/, '');

  var respuesta = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post',
    payload: {
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt
    },
    muteHttpExceptions: true
  });
  if (respuesta.getResponseCode() !== 200) return '';

  var datos = JSON.parse(respuesta.getContentText());
  var segundos = Math.max(60, (numero(datos.expires_in, 3600)) - 120);
  cache.put('fcm_token', datos.access_token, segundos);
  return datos.access_token;
}

function base64UrlTexto_(objeto) {
  return Utilities.base64EncodeWebSafe(JSON.stringify(objeto), Utilities.Charset.UTF_8).replace(/=+$/, '');
}

/** Manda el aviso de carrera al celular del transportista. Nunca lanza. */
function enviarPushCarrera(pedido, transportista) {
  try {
    var token = texto(transportista.pushToken);
    if (!token) return false;

    var acceso = tokenFcm_();
    var proyecto = PropertiesService.getScriptProperties().getProperty('fcm_proyecto');
    if (!acceso || !proyecto) return false;

    var respuesta = UrlFetchApp.fetch(
      'https://fcm.googleapis.com/v1/projects/' + proyecto + '/messages:send',
      {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + acceso },
        payload: JSON.stringify({
          message: {
            token: token,
            notification: {
              title: 'Nueva carrera ' + numeroPedidoTexto(pedido.numero),
              body: texto(pedido.destino) + ' · ' + texto(pedido.tiempoEstimado) + ' min'
            },
            data: {
              numero: String(pedido.numero),
              destino: texto(pedido.destino),
              minutos: String(pedido.tiempoEstimado),
              url: './#/transportista'
            },
            webpush: { headers: { Urgency: 'high', TTL: '600' } }
          }
        }),
        muteHttpExceptions: true
      }
    );

    var codigo = respuesta.getResponseCode();
    if (codigo === 404 || codigo === 400) {
      // Token viejo o inválido: se limpia para no reintentar en cada carrera.
      try {
        actualizarRegistro('transportistas', transportista.id, { pushToken: '' },
          nuevoContexto(''));
      } catch (problema) { /* se ignora */ }
    }
    return codigo === 200;
  } catch (problema) {
    return false;
  }
}
```

### 2.4 Llamarlo fuera del bloqueo

En `accionDesignar` y en `accionCrearPedido`, justo donde ya se envía el correo:

```js
var correoEnviado = enviarCorreoCarrera(salida.pedido, salida.transportista);
enviarPushCarrera(salida.pedido, salida.transportista);   // ← nuevo
```

Y opcionalmente en `enviarCorreoCancelacion`, con un mensaje de carrera cancelada.

---

## 3. Configurar Firebase (15 minutos)

1. **Crear el proyecto** en <https://console.firebase.google.com> → nombre `rutaya`.
2. **Agregar una app web** (icono `</>`) → copiar los valores de `firebaseConfig`.
3. **Cloud Messaging** → pestaña *Web Push certificates* → **Generate key pair** → esa es la
   `vapidKey` (clave pública).
4. **Cuentas de servicio** (⚙️ Configuración del proyecto → Cuentas de servicio) →
   *Generar nueva clave privada* → descarga un `.json`. De ahí salen:
   - `client_email` → `fcm_correo`
   - `private_key` → `fcm_clave_privada`
   - `project_id` → `fcm_proyecto`

5. **Guardar las tres claves en el backend** (nunca en el repositorio). En el editor de
   Apps Script, ejecuta una vez:

```js
function guardarClavesPush() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('fcm_proyecto', 'rutaya-xxxxx');
  props.setProperty('fcm_correo', 'firebase-adminsdk-xxxx@rutaya-xxxxx.iam.gserviceaccount.com');
  props.setProperty('fcm_clave_privada', '-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n');
  return 'Listo';
}
```

6. **En el frontend**, crear `.env.local` (ignorado por git) o editar `src/firebase-config.ts`:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=rutaya-xxxxx.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=rutaya-xxxxx
VITE_FIREBASE_SENDER_ID=000000000000
VITE_FIREBASE_APP_ID=1:000000000000:web:xxxxx
VITE_FIREBASE_VAPID_KEY=BL...   (clave pública)
```

---

## 4. Probar con el celular bloqueado

1. Desplegar el backend republicado y esta rama del frontend.
2. En el celular del transportista: abrir la app → **ESTOY LIBRE** → aceptar el permiso de
   notificaciones (o tocar «Activar avisos en segundo plano»).
3. **Bloquear la pantalla** del celular.
4. Desde otro dispositivo, como operador: crear un pedido y **Designar** a ese transportista.
5. Debe llegar la notificación con sonido y vibración. Al tocarla, abre la carrera.

Comprobaciones rápidas si no llega:

- `curl` al `/exec` debe devolver `version` con el número nuevo.
- En el Sheet, la columna `pushToken` del transportista debe tener un token largo.
- En Apps Script → *Ejecuciones* debe aparecer el envío sin error.
- El permiso de notificaciones del navegador debe estar «Permitido» para el sitio.

---

## 5. Límites que hay que conocer

- **iPhone**: el push web solo funciona desde **iOS 16.4** y **con la app instalada en la
  pantalla de inicio**. Si un transportista tiene un iPhone viejo o no la instala, no habrá
  push: quedan el correo (ya funciona) y WhatsApp.
- **Android**: funciona con la app instalada o simplemente abierta en Chrome, aunque conviene
  instalarla para que el sistema no la cierre.
- **Costo**: FCM es gratuito y sin límite práctico. `UrlFetchApp` tiene cuota diaria
  (20.000 llamadas en cuentas gratuitas), de sobra para este volumen.
- **Batería**: el push usa la conexión del sistema, no necesita la app abierta.

---

## 6. Volver atrás

Esta rama no está publicada. Para descartarla basta `git checkout main`.
Si se publicara y hubiera que revertir: `git revert <commit>` y `npm run deploy`, o cambiar
`firebase-config.ts` a los marcadores `PEGA_AQUI` (la app vuelve al comportamiento actual sin
push, sin tocar el backend).
