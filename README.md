# RutaYa · Despachador de pedidos

Frontend de **RutaYa**: la central registra un pedido en segundos y lo asigna al
transportista libre que lleva más tiempo en la fila. El transportista recibe la
carrera con alarma y sonido en su celular, y todo queda en el historial.

- **Stack:** Vite + React 18 + TypeScript + Tailwind CSS + framer-motion + lucide-react.
- **Routing:** hash router (`createHashRouter`), rutas como `#/pedidos`, `#/tablero`…
- **Backend:** Google Apps Script publicado como aplicación web `/exec` (ya existe; aquí no se toca).
- **Despliegue:** GitHub Pages en `https://<usuario>.github.io/rutaya/`.

---

## 1. Cómo correr en local

```bash
npm install
```

Abre `src/api.ts` y pega la URL de tu aplicación web de Apps Script (termina en `/exec`):

```ts
export const API_URL = 'https://script.google.com/macros/s/XXXXXXXX/exec';
```

Después:

```bash
npm run dev
```

Abre **http://localhost:5173/rutaya/** (ojo: incluye `/rutaya/`, porque
`vite.config.ts` tiene `base: '/rutaya/'`).

Para ver la versión compilada tal como quedará publicada:

```bash
npm run build
npm run preview
```

---

## 2. Cómo compilar

```bash
npm run build
```

Genera `dist/` con `index.html`, `assets/` y `sw.js`, ya con las rutas
`/rutaya/...`. El comando corre primero `tsc --noEmit`, así que **no compila si hay
errores de tipos**.

---

## 3. Despliegue a GitHub Pages (los 9 pasos)

1. **`npm install`**

2. **Abrir `src/api.ts` y pegar la URL `/exec` del Apps Script en `API_URL`.**

3. **Editar `package.json`** → `"homepage": "https://TU_USUARIO.github.io/rutaya"`

4. **`npm run dev`** → probar en **http://localhost:5173/rutaya/**

5. **Crear repo `rutaya` en GitHub.** `git init`, `git add .`, `git commit -m "init"`,
   `git remote add origin`, `git push -u origin main`.

6. **`npm run deploy`** (`predeploy` compila, `gh-pages` publica `dist/` en la rama `gh-pages`).

7. **GitHub → Settings → Pages → Source: branch "gh-pages" → Save.**

8. **Abrir `https://TU_USUARIO.github.io/rutaya/`** y probar con el correo del admin.

9. **Cada cambio futuro:** `npm run deploy`.

### Detalle de los pasos que suelen fallar

**Paso 3 · `homepage`.** El `package.json` trae un marcador de posición:

```json
"homepage": "https://<usuario>.github.io/rutaya"
```

Cámbialo por tu usuario real de GitHub (sin los signos `<` `>`), por ejemplo
`"https://konfiozinc.github.io/rutaya"`. gh-pages usa ese valor para construir las
URLs del sitio.

**Paso 5 · crear el repositorio.** En GitHub: *New repository* → nombre `rutaya`
(público). No marques "Add a README". Después, en la carpeta del proyecto:

```bash
git init
git add .
git commit -m "init"
git remote add origin git@github.com:TU_USUARIO/rutaya.git
git push -u origin main
```

**Paso 6 · publicar.** `npm run deploy` ejecuta tres cosas en orden: `predeploy`
(`npm run build`), crea/actualiza la rama `gh-pages` y sube el contenido de `dist/`
allí. La primera vez tarda un poco más.

**Paso 7 · activar Pages.** En el repositorio: *Settings* → *Pages* → en *Build and
deployment*, **Source: Deploy from a branch**, **Branch: `gh-pages`**, carpeta
`/ (root)`. Guarda y espera 1–2 minutos.

**Paso 8 · probar.** Debe aparecer la pantalla de acceso. Si sale el aviso *"Falta la
dirección del servidor…"*, falta el paso 2.

**Paso 9 · actualizar.** Después de cada cambio: `npm run deploy` y recarga con
`Ctrl + F5` (los archivos viejos se quedan en la caché del navegador unos minutos).

### Por qué hash router

GitHub Pages sirve archivos estáticos: con la URL `…/rutaya/pedidos`, el servidor
respondería 404 al recargar. Con hash (`…/rutaya/#/pedidos`) el navegador no pide nada
al servidor, así que recargar y compartir enlaces funciona igual. Por eso
`BrowserRouter` está prohibido en este proyecto.

### Alternativa con Vercel o Netlify

También funciona (misma carpeta `dist/`), pero **el paso 3 cambia**: hay que quitar
`base: '/rutaya/'` de `vite.config.ts` (queda en la raíz) y publicar `dist/`.
El hash router sigue siendo necesario si no se configuran rewrites.

---

## 4. Cómo se usa

| Rol | Qué puede hacer | Ruta |
|---|---|---|
| **Admin** | Todo, más Usuarios y editar/desactivar transportistas | `#/pedidos` |
| **Operador** | Pedidos, tablero, historial y transportistas | `#/pedidos` |
| **Usuario** (transportista) | Solo su panel: fila, carrera y entregas | `#/transportista` |

1. El **primer correo** que entra queda como **Administrador total**.
2. Cada transportista toca **“Soy transportista nuevo”** y se registra con nombre, CI,
   teléfono y correo. **Nadie usa contraseña:** llega un PIN de 6 dígitos al correo.
3. El transportista toca **ESTOY LIBRE** y entra al final de la fila.
4. El operador escribe **cliente**, **destino** y **tiempo estimado** y toca
   **Designar** en el primero de la fila (o `Ctrl + Enter`).
5. Al transportista le suena la alarma y le aparece la carrera a pantalla completa.
6. Al terminar toca **YA ENTREGUÉ** y elige si queda libre o no disponible.

---

## 5. Notas técnicas

- **Todo pasa por `src/api.ts`.** Ningún componente hace `fetch`.
- **Caché con `src/store.ts`:** cada `list` se guarda en memoria y en `localStorage`
  con prefijo `rutaya:`. La pantalla pinta lo guardado y refresca en segundo plano.
- **Token:** `localStorage['rutaya_token']`; el rol recordado, `localStorage['rutaya_rol']`.
  Nunca se guarda PIN, hash ni contraseña.
- **Refresco en vivo:** `useRefrescoVivo(fn, 8000)`. Si falla 3 veces seguidas espera
  20 s y el encabezado muestra *“Reconectando…”*.
- **Alarma:** `src/alarma.ts` comparte un único `AudioContext`. Los navegadores
  bloquean el sonido hasta el primer toque, por eso existe el aviso
  *“🔔 Toca aquí para activar el sonido de avisos”*. Se detiene con “Ver carrera” y
  nunca pasa de 60 segundos.
- **Service worker:** se registra con
  `navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')` y solo sirve
  para enfocar la app al tocar una notificación. **No guarda caché offline.**
- **Fechas:** el backend guarda ISO en UTC; la interfaz muestra `dd/mm/aaaa HH:mm`
  (24 h) en `America/Bogota` (hora de Colombia). El número de pedido siempre con 4 dígitos: `#0013`.

---

## 6. Si algo no funciona

| Síntoma | Causa probable |
|---|---|
| *“Falta la dirección del servidor…”* | Falta pegar la URL `/exec` en `src/api.ts` (paso 2). |
| *“No hay conexión con el servidor”* | La implementación de Apps Script no está publicada con acceso “cualquier persona”, o la URL no termina en `/exec`. |
| Pantalla en blanco en GitHub Pages | `base` no es `'/rutaya/'`, o Pages no apunta a la rama `gh-pages`. |
| 404 al recargar | Se está usando `BrowserRouter` en vez del hash router. |
| No suena la alarma | Falta tocar el aviso de sonido: los navegadores exigen un toque antes de reproducir audio. |
| *“PIN incorrecto o vencido”* | El PIN dura 10 minutos y es de un solo uso: pide otro. |
