# RutaYa · Reporte de la misión

**Estado:** cerrada y en producción.
**Sistema:** despacho de viajes (shuttle) desde un punto fijo. No es una app de paquetería.
**Fecha de cierre:** noviembre de 2026.

---

## 1. Qué está en producción

| Pieza | Dónde | Versión |
|---|---|---|
| Frontend (React + Vite) | https://konfiozinc.github.io/rutaya/ | rama `main` del repo `rutaya` |
| Backend (Google Apps Script) | `/exec` publicado como aplicación web | **1.8.0** (37 acciones) |
| Datos | Google Sheets de la cuenta del negocio | hojas `transportistas`, `pedidos`, `_usuarios`, `_sesiones` |

Comprobación rápida de que todo está alineado:

```
GET <URL /exec>  ->  { "version": "1.8.0", "acciones": [ … 37 … ] }
```

Si la versión que responde no coincide con la de `Codigo.gs`, el Apps Script quedó
publicado con una versión anterior: hay que pegar el código y
**Implementar → Administrar implementaciones → editar → Nueva versión**
(guardar con Ctrl+S **no** cambia la versión publicada).

---

## 2. Módulos entregados

- **Geocerca del punto de despacho.** El backend mide (Haversine) la distancia entre el
  GPS del transportista y el punto. Fuera del radio (300 m) rechaza el turno con el
  mensaje exacto: «No puedes entrar a la fila. Debes estar en la Panadería Cabañas para
  hacer el turno.» La pantalla muestra además la distancia medida y el límite.
- **Punto de despacho** (`#/punto`, solo admin). Coordenadas de Cabañas fijadas o
  escritas a mano, con validación, vista previa en el mapa y opción de volver al punto de
  referencia del código.
- **Tarifas.** Viaje **Normal**: valor automático (precio por pasajero × pasajeros),
  campo bloqueado. Viaje **Expreso**: el operador escribe el valor. Precio por pasajero
  configurable sin republicar.
- **Registro con vehículo.** Nombre, cédula, WhatsApp, correo, tipo de vehículo
  (Moto/Motocarro/Carro/Otro), placa, marca, color y modelo. Obligatorios en el formulario
  y en el backend; la placa se guarda en mayúsculas y no se puede repetir.
- **Despacho** con fila por antigüedad, despacho en un toque y atajo `Ctrl + Enter`.
- **Cierre de Caja** por día de **finalización**, con efectivo/transferencia, ticket
  promedio, desglose por transportista y CSV.
- **Historial** con filtros y CSV (valor, medio de pago, tipo de viaje, pasajeros).
- **Push nativo** (VAPID, sin SDK de Firebase) para que la carrera suene con el teléfono
  bloqueado, con diagnóstico en el teléfono del conductor y modo de prueba para el admin.
- **PWA + legales.** Instalable, con política de privacidad (que dice la verdad sobre el
  GPS) y términos y condiciones.

---

## 3. Claves operativas (dónde vive cada cosa)

Propiedades del script (`PropertiesService`), todas editables desde la app:

| Clave | Para qué | Por defecto |
|---|---|---|
| `punto_lat` / `punto_lng` | Coordenadas del punto de despacho | 6.3142402 / -75.5784407 |
| `punto_radio` | Radio del turno en metros | 300 |
| `tarifa_normal_pasajero` | Precio por pasajero del viaje normal | 3000 |
| `fcm_proyecto`, `fcm_correo`, `fcm_clave_privada` | Envío de push (cuenta de servicio) | — |
| `contador_pedidos` | Último número de carrera usado | — |

El bloque `CONFIG` de `Codigo.gs` **no se tocó** en toda la misión: el dueño puede
editarlo sin miedo. Los datos nuevos (vehículo y viaje) se declaran aparte, en
`CAMPOS_VEHICULO` y `CAMPOS_VIAJE`, y la hoja agrega sus columnas sola.

---

## 4. Bugs críticos que se cazaron

1. **CORS / `fetch` del backend.** Se centralizó toda llamada en `src/api.ts` con
   `Content-Type: text/plain` y `redirect: 'follow'`. Ningún componente hace `fetch`.
2. **Service Worker ajeno.** El diagnóstico de push leía el service worker de *otro*
   proyecto del mismo dominio (`/platoscan/`). Se corrigió filtrando por alcance.
3. **La caja a medianoche.** Sumaba por día de creación: un viaje de las 23:50 terminado a
   las 00:20 se perdía. Ahora suma por día de finalización.
4. **El rechazo del GPS desaparecía.** El refresco automático cada 8 s borraba el mensaje
   de error antes de poder leerlo.
5. **Aviso push con separador vacío** cuando la carrera no tenía tipo de viaje.

---

## 5. Pruebas

**553 comprobaciones automatizadas en verde** (345 en el backend simulado con Node y 208 en
navegador real con Playwright), más la puerta de calidad de la agencia (1/1) y cero errores
de consola en todas las pantallas.

Las suite viven fuera del repositorio (en `%TEMP%`, no se versionan):

- Backend: `geocerca.js`, `tarifas-viaje.js`, `registro-vehiculo.js`, `prueba.js`,
  `push.js`, `obligatorios.js`, `reconciliador.js`.
- Navegador: `tarifas-ui.js`, `registro-vehiculo-ui.js`, `punto-manual-tarifa.js`,
  `geocerca-ui.js`, `fase3-csv-caja.js`, `prueba2.js`, `obligatorios2.js`,
  `mapas-ui.js`, `compat-1.2.0.js`.

---

## 6. Pendiente: pruebas físicas

Dos cosas no se pueden automatizar y quedan en manos del dueño:

1. **GPS real en la panadería.** Pararse en Cabañas con un teléfono y tocar ESTOY LIBRE:
   debe entrar a la fila (≈0 m). Y probar desde lejos: debe rechazar con los metros
   exactos. Si el barrio da saltos de GPS, subir el radio a 350–400 m desde `#/punto`.
2. **Push con la pantalla bloqueada.** Activar los avisos en el teléfono de un conductor,
   bloquear la pantalla y despachar una carrera desde el panel. Si no suena, usar
   **Usuarios → Prueba de notificaciones** (dice si el problema es del teléfono o del
   servidor) y revisar el diagnóstico en el panel del conductor.

Aviso importante para la prueba 1: **ESTOY LIBRE solo lo puede tocar una cuenta de tipo
transportista**, no el administrador. Hay que registrar un conductor de prueba.

---

## 7. Para el futuro

- **Zonas con precio variable:** hoy hay dos tipos (Normal por pasajero, Expreso a mano).
  Si se definen tarifas por barrio o franja horaria, conviene decidirlo con un día real de
  operación a la vista.
- **Push en iPhone:** exige la PWA **instalada en la pantalla de inicio** (iOS 16.4+); en
  Android funciona sin instalar.
- **Reconciliador automático:** ejecutar `instalarReconciliacion()` una vez desde el editor
  de Apps Script para programarlo cada 15 minutos.
- **Refresco del conductor:** hoy consulta cada 8 s; si la operación crece, conviene
  espaciarlo.

---

## 8. Cómo revertir un cambio

- **Frontend:** `git revert <commit>` en el repo `rutaya` y `npm run deploy`.
- **Backend:** pegar la versión anterior de `Codigo.gs` y publicar una nueva versión. Apps
  Script guarda el historial de versiones, así que también se puede volver a una anterior
  desde *Administrar implementaciones*.
- **`VERSION_APP`** (arriba de todo en `Codigo.gs`) sirve para confirmar qué versión está
  realmente publicada: es lo que responde el `GET /exec`.

Desarrollado por **KONFÍO ZINC** · WhatsApp +57 320 641 1340 · konfiozinc@gmail.com
