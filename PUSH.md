# Nivel B · Notificaciones push (estado real)

Rama de trabajo: `feat/nivel-b-push`. **Frontend terminado y verificado.** Falta reponer el
backend con la versión **1.2.0**.

---

## 1. Cómo quedó (y por qué NO usamos el SDK de Firebase)

El primer intento usaba el SDK de `firebase/messaging`. Falló en el paso de
**Firebase Installations** (`Cannot read properties of undefined (reading 'token')`), porque esa
API exige dominios autorizados y una API key sin restricciones. Se descartó.

La versión final usa el **Push API nativo** del navegador:

1. Se pide permiso de notificaciones.
2. `pushManager.subscribe({ userVisibleOnly, applicationServerKey })` con la clave **VAPID**
   pública del proyecto.
3. Chrome y Edge devuelven un endpoint del tipo
   `https://fcm.googleapis.com/fcm/send/<TOKEN>` o `https://jmt17.google.com/fcm/send/<TOKEN>`.
   **El token de FCM es exactamente lo que va después de `/send/`**, así que se extrae de ahí.
4. El token se manda al backend (`registrarPush`), y el backend pide el envío a FCM con la clave
   del service account.

Ventajas: **−45 KB** de SDK, una dependencia menos (`firebase` ya no está en `package.json`), sin
Firebase Installations y sin dominios autorizados.

| Pieza | Archivo | Estado |
|---|---|---|
| Manifest e instalación PWA | `public/manifest.webmanifest` | publicado |
| Service worker escucha `push` y muestra la notificación | `public/sw.js` (v3) | publicado |
| Tocar la notificación abre la app en `#/transportista` | `public/sw.js` | publicado |
| Suscripción VAPID y token desde el endpoint | `src/push.ts` | verificado |
| Credenciales del proyecto | `.env.local` (no versionado) | puestas |
| Botón «Activar avisos en segundo plano» | `src/pages/PanelTransportista.tsx` | listo |
| Backend: `registrarPush` + envío FCM | `Codigo.gs` **1.2.0** | PENDIENTE de reponer |

### Verificación hecha (no es una suposición)

- La clave VAPID decodifica a **65 bytes** y Chrome **acepta la suscripción** (devuelve un endpoint
  de FCM real).
- Flujo completo en navegador: permiso → suscripción → token de FCM → envío al backend. **8/8 OK.**
- Con el backend todavía en 1.1.0 la app muestra el mensaje honesto
  *«El dispositivo quedó con token, pero el backend todavía no guarda tokens»* y deja el botón
  visible para reintentar.
- Backend 1.2.0 probado con servicios simulados: **30/30 OK** (`registrarPush`, `tokenFcm_` con
  RS256, `enviarPushCarrera`, `probarPush`, casos límite).

---

## 2. Lo único que falta: reponer el Apps Script (2 minutos)

`Codigo.gs` ya tiene **todo el Nivel B integrado** en la versión **1.2.0**: la acción
`registrarPush`, las columnas `pushToken/pushPlataforma/pushActualizadoEn`, la firma RS256 con el
service account, el envío a FCM v1 y la función de prueba. **No hay que editar nada a mano.**

1. Abre el proyecto en <https://script.google.com> → **Código**.
2. Selecciona todo (Ctrl+A) y pega el contenido completo de `20-APPS-SHEETS\APP DELIVERY\Codigo.gs`.
3. Guarda (Ctrl+S).
4. **Implementar → Administrar implementaciones → lápiz → Versión: `Nueva versión` → Implementar.**
5. Comprueba que `GET /exec` responda `"version": "1.2.0"` y que la lista de acciones incluya
   `registrarPush`.

---

## 3. Credenciales

- **Públicas** (van al navegador): `apiKey`, `authDomain`, `projectId`, `messagingSenderId`,
  `appId`, `vapidKey`. Están en `.env.local`, que **no se versiona**.
  Se comprueban con `node scripts/verificar-firebase.mjs`.
- **Secretas** (solo en Propiedades del script): `fcm_proyecto`, `fcm_correo`,
  `fcm_clave_privada`. Ya cargadas en el Paso 7.

---

## 4. Probar con el celular bloqueado

1. Abrir la app en el celular del transportista **desde la URL de GitHub Pages** (en local, el
   push no funciona en iPhone y es poco fiable en Chrome móvil).
2. Iniciar sesión con el PIN.
3. Tocar **ESTOY LIBRE** → aceptar **«Permitir notificaciones»**.
   *(O bajar hasta «Avisos con el celular bloqueado» → **Activar avisos en segundo plano**;
   debe decir «Activados en este dispositivo».)*
4. **Bloquear la pantalla.** No hace falta cerrar la app.
5. Como operador, desde otro dispositivo: crear un pedido y **Designar** a ese transportista.
6. Debe sonar y vibrar con la pantalla apagada; al tocarla, abre la carrera.

**Atajo de prueba sin crear pedidos:** en el editor de Apps Script ejecuta **`probarPush()`**.
Manda un aviso de prueba a todos los transportistas que ya tengan token y deja el detalle en el
registro de ejecuciones.

| Si no llega | Revisa |
|---|---|
| Nada en el celular | Columna `pushToken` del transportista debe tener un texto largo |
| Token vacío | Permiso de notificaciones del sitio → «Permitir» |
| El botón dice «no usa el servicio de notificaciones de Google» | Navegador sin FCM (Safari); usa Chrome o instala la PWA en iPhone |
| Hay token pero no suena | Apps Script → **Ejecuciones** → `accionDesignar` / `probarPush` sin error |
| Error 403 de FCM | Cloud Console → Credenciales → la API key → restricciones **Ninguna** |

---

## 5. Límites conocidos

- **iPhone**: el endpoint lo gestiona Apple y no es un token de FCM, así que la app lo detecta y
  avisa de que ese dispositivo no puede recibir el aviso con la app cerrada. Siguen funcionando la
  alarma en pantalla, el correo y WhatsApp. Para push real en iOS haría falta el SDK de Firebase
  con la PWA instalada (iOS 16.4+) y el dominio autorizado.
- **Costo**: FCM es gratuito. `UrlFetchApp` tiene cuota diaria (20.000 llamadas), de sobra.
- **Privacidad**: el aviso lleva número, destino y minutos; lo mismo que ya viaja en el correo.

---

## 6. Volver atrás

`git revert <commit>` y `npm run deploy`. O vaciar `.env.local`: la app vuelve al comportamiento
sin push sin tocar el backend.
