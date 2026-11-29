# Firebase paso a paso · notificaciones push de RutaYa

Guía para configurar el proyecto de Firebase que necesita el **Nivel B** (avisos con el celular
bloqueado). Tiempo total: **15–20 minutos**. No hace falta tarjeta de crédito: el plan gratuito
(Spark) alcanza de sobra para notificaciones push.

> Rama del código: `feat/nivel-b-push`. Contexto técnico: `PUSH.md`.

---

## Antes de empezar

| Necesitas | Detalle |
|---|---|
| Cuenta de Google | la misma del negocio |
| Navegador de escritorio | Chrome o Edge, por comodidad |
| Nada más | no hay que instalar software |

Vas a crear **una sola cosa**: un proyecto de Firebase. De ahí salen dos grupos de datos:

1. **6 valores públicos** → van al frontend (`apiKey`, `authDomain`, `projectId`, `senderId`, `appId`, `vapidKey`).
2. **3 valores secretos** → van al backend de Apps Script (`project_id`, `client_email`, `private_key`).

---

## Paso 1 · Crear el proyecto

1. Abre <https://console.firebase.google.com> con tu cuenta de Google.
2. Botón azul **«Crear un proyecto»** (o *Add project*).
3. **Nombre del proyecto:** escribe `rutaya`.
   - Debajo aparece un identificador tipo `rutaya-4f1c2`. **Anótalo**: ese es el `projectId`.
   - Si dice que ya existe, usa `rutaya-app` y anota el que te asigne.
4. **Google Analytics:** **desactívalo** (el interruptor). No lo necesitamos y solo añade pasos.
5. **«Crear proyecto»** → espera ~30 s → **«Continuar»**.

> Lo que verás: la pantalla *«Tu proyecto está listo»*. No cierres esta pestaña.

---

## Paso 2 · Registrar la app web (de aquí salen 5 valores)

1. En la página del proyecto, pulsa el **engranaje ⚙️** (arriba a la izquierda) → **«Configuración del proyecto»**.
2. Baja hasta **«Tus apps»**. Verás una fila de iconos de plataforma.
3. Pulsa el icono **`</>`** (Web).
4. **Apodo de la app:** `RutaYa web`.
5. **NO marques** «Configurar Firebase Hosting» (el sitio ya vive en GitHub Pages).
6. **«Registrar app»**.

Aparece un bloque de código así:

```js
const firebaseConfig = {
  apiKey: "AIzaSy...",
  authDomain: "rutaya-4f1c2.firebaseapp.com",
  projectId: "rutaya-4f1c2",
  storageBucket: "rutaya-4f1c2.appspot.com",
  messagingSenderId: "123456789012",
  appId: "1:123456789012:web:abcdef123456"
};
```

**Cópialo entero.** De aquí salen `apiKey`, `authDomain`, `projectId`, `messagingSenderId` y `appId`.
(`storageBucket` no lo usamos, puedes ignorarlo.)

> Si cierras sin copiar: ⚙️ *Configuración del proyecto* → pestaña **«General»** → sección
> *«Tus apps»* → tu app → *«Configuración del SDK»* → **«Configuración»**. Ahí está otra vez.

---

## Paso 3 · Activar Cloud Messaging y generar la clave VAPID

Esto es lo que permite que el navegador del transportista acepte avisos.

1. Menú lateral izquierdo → **«Messaging»** (o *Cloud Messaging*).
2. Si te pide «habilitar la API de Cloud Messaging», acepta.
3. En esa pantalla busca la pestaña o sección **«Web Push certificates»**
   (en español: **«Certificados push web»** o *«Credenciales push web»*).
4. Pulsa **«Generate key pair»** / **«Generar par de claves»**.
5. Aparece una fila nueva con una **clave pública** larguísima que empieza por **`B`**
   (unas 88 letras y números). Ese es tu `vapidKey`.

> ⚠️ Copia la **clave pública** (Key pair public key). No hay que copiar ninguna clave privada:
> FCM la guarda y firma por nosotros.

---

## Paso 4 · Crear la cuenta de servicio (para que Apps Script pueda enviar)

Esto es lo que autoriza a tu backend a pedir el envío del aviso. **Es secreto.**

1. Vuelve a **⚙️ → «Configuración del proyecto»**.
2. Pestaña **«Cuentas de servicio»**.
3. Pulsa **«Generar nueva clave privada»** → confirma **«Generar clave»**.
4. Se descarga un archivo `.json` con un nombre tipo `rutaya-4f1c2-firebase-adminsdk-xxxxx-1234.json`.

Ábrelo con el Bloc de notas. Dentro verás tres datos:

```json
{
  "type": "service_account",
  "project_id": "rutaya-4f1c2",
  "private_key_id": "...",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEv...\n-----END PRIVATE KEY-----\n",
  "client_email": "firebase-adminsdk-xxxxx@rutaya-4f1c2.iam.gserviceaccount.com",
  "client_id": "...",
  ...
}
```

- `project_id` → mismo valor que el `projectId` del paso 2.
- `client_email` → lo usarás en Apps Script.
- `private_key` → lo usarás en Apps Script.

> 🔒 **Este archivo no se comparte, no se pega en el chat y no entra al repositorio.**
> Si se filtra, cualquiera puede mandar notificaciones a nombre de tu proyecto. Se revoca en la
> misma pantalla (borrando la clave) y se genera otra.

---

## Paso 5 · Qué me tienes que pasar (y qué no)

### ✅ Pégame estos 6 valores (son públicos)

| # | Dato | Dónde está | Ejemplo |
|---|---|---|---|
| 1 | `apiKey` | bloque `firebaseConfig` del paso 2 | `AIzaSyB...` |
| 2 | `authDomain` | ídem | `rutaya-4f1c2.firebaseapp.com` |
| 3 | `projectId` | ídem | `rutaya-4f1c2` |
| 4 | `messagingSenderId` | ídem | `123456789012` |
| 5 | `appId` | ídem | `1:123456789012:web:abc123` |
| 6 | `vapidKey` | paso 3 | `BEl...` (empieza por B) |

Con esos seis relleno `src/firebase-config.ts` y el build queda listo.

### ❌ NO me pases esto

| Dato | Por qué | Dónde va |
|---|---|---|
| `private_key` | es un secreto de administrador | Propiedades del script en Apps Script |
| `client_email` | identifica la cuenta de servicio | Propiedades del script en Apps Script |

Esos dos los pegas tú directamente en Apps Script con el fragmento del paso 7.
Si me los mandas igual, tengo que pedirte que revoques la clave y generes otra.

---

## Paso 6 · Dónde va cada cosa

```
   CONSOLA DE FIREBASE
          │
          ├── 6 valores públicos ──►  src/firebase-config.ts  (o .env.local)
          │                              └─► viaja al navegador del transportista
          │
          └── private_key + client_email ──► Propiedades del script (Apps Script)
                                                 └─► nunca sale del backend
```

---

## Paso 7 · Pegar los secretos en Apps Script

En el editor de Apps Script, con el proyecto abierto, crea esta función, rellena los tres
valores y ejecútala **una vez**:

```js
function guardarClavesPush() {
  var props = PropertiesService.getScriptProperties();
  props.setProperty('fcm_proyecto', 'rutaya-4f1c2');                                  // project_id
  props.setProperty('fcm_correo', 'firebase-adminsdk-xxxxx@rutaya-4f1c2.iam.gserviceaccount.com'); // client_email
  props.setProperty('fcm_clave_privada', '-----BEGIN PRIVATE KEY-----\nMIIEv...\n-----END PRIVATE KEY-----\n');
  return 'Claves guardadas';
}
```

Detalles que importan:

- La clave privada va **entera**, con los `\n` tal cual aparecen en el JSON (en una sola línea de
  texto), incluyendo `-----BEGIN PRIVATE KEY-----` y `-----END PRIVATE KEY-----`.
- No la borres de la función hasta comprobar que `tokenFcm_()` funciona; luego sí, bórrala y
  deja solo el `setProperty`.
- Propiedades del script ≠ Propiedades del usuario. Usa **Propiedades del script**.

---

## Paso 8 · Probar el push con el celular bloqueado

Requisito previo: **backend republicado** (que `GET /exec` diga `"version": "1.1.0"`) y, si vas a
probar ya el envío, las piezas de `PUSH.md` §2 añadidas al Apps Script.

1. **Desplegar** esta rama del frontend (o probar en local con `npm run dev` y el celular en la
   misma wifi, entrando por `http://<IP-del-PC>:5173/rutaya/`).
   - ⚠️ En local el push **no funciona** en iPhone y puede fallar en Chrome: Web Push exige
     `https://` o `localhost`. Para la prueba real usa la URL de GitHub Pages.
2. En el celular del transportista, abrir la app e iniciar sesión con su PIN.
3. Tocar **ESTOY LIBRE** → aceptar el permiso **«Permitir notificaciones»**.
   - Alternativa: bajar en su panel hasta **«Avisos con el celular bloqueado»** →
     **«Activar avisos en segundo plano»**.
   - Debe decir: *«Activados en este dispositivo.»*
4. **Bloquear la pantalla** del celular (botón de encendido). No hace falta cerrar la app.
5. Desde otro dispositivo, como operador: crear un pedido y pulsar **Designar** en ese transportista.
6. **Resultado esperado:** la notificación aparece con sonido y vibración aunque la pantalla esté
   apagada. Al tocarla, abre la app en la carrera.

### Si no llega nada, revisa en este orden

| Comprobación | Cómo |
|---|---|
| ¿Hay token? | En el Sheet, columna `pushToken` del transportista debe tener un texto largo |
| ¿El backend envió? | Apps Script → **Ejecuciones** → busca `accionDesignar` sin error |
| ¿Permiso dado? | En el celular: ajustes del navegador → notificaciones del sitio → «Permitir» |
| ¿Proyecto correcto? | `projectId` del frontend === `fcm_proyecto` del backend |
| ¿Clave VAPID correcta? | Vuelve a copiarla del paso 3 (empieza por `B`, ~88 caracteres) |
| ¿Error 403 de la API key? | Google Cloud Console → *APIs y servicios* → *Credenciales* → tu API key → **Restricciones de aplicación: Ninguna** |
| ¿iPhone? | Necesita **iOS 16.4+** y la app **añadida a la pantalla de inicio** |

---

## Limitaciones que conviene decirle al Director

- **iPhone**: el push web solo existe desde iOS 16.4 y solo si la app está instalada en la
  pantalla de inicio. Un iPhone con iOS 15 no recibirá push nunca.
- **Android**: funciona sin instalar, pero instalada es más fiable (el sistema la cierra menos).
- **Costo**: FCM es gratis y sin límite práctico. No hay tarjeta asociada.
- **Privacidad**: el push no lleva ubicación ni datos del cliente más allá del destino escrito;
  es la misma información que ya viaja en el correo.

---

## Anexo · Atajo para automatizar los despliegues de Apps Script

Para no volver a pegar el código a mano, se puede usar `clasp` (la CLI oficial de Apps Script).

| ID | Dónde se obtiene | Para qué |
|---|---|---|
| **Script ID** (empieza por `1`) | URL del editor: `.../projects/<SCRIPT_ID>/edit`, o ⚙️ *Configuración del proyecto* → **IDs** | `.clasp.json` → `clasp push` sube el código |
| **Deployment ID** (empieza por `AKfycb`) | Ya lo tenemos: es el tramo del `/exec` | `clasp deploy --deploymentId …` **mantiene la misma URL** |

Secuencia, una sola vez:

```bash
npx @google/clasp login                       # abre el navegador y autoriza
npx @google/clasp clone <SCRIPT_ID> rutaya-be # baja el proyecto (sin tocar la implementación)
cd rutaya-be && npx @google/clasp push        # sube Codigo.gs
npx @google/clasp deploy --deploymentId <AKfycb…> --description "RutaYa 1.1.0"
```

Con el **Script ID** y una autorización puntual, los siguientes republicados son un comando.
