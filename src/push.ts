/**
 * RutaYa · notificaciones push (Nivel B).
 *
 * Objetivo: que la alarma de nueva carrera llegue con el celular bloqueado o
 * la app en segundo plano. Mientras la app está abierta sigue funcionando la
 * alarma con sonido de `src/alarma.ts`; el push es la red de seguridad.
 *
 * Cómo funciona (sin cargar el SDK completo de Firebase):
 *  1. Se pide permiso de notificaciones.
 *  2. Se suscribe el service worker con la clave pública VAPID del proyecto,
 *     usando el Push API del navegador.
 *  3. Chrome/Edge devuelven un endpoint de FCM; el token de registro es la
 *     última parte de ese endpoint. Se manda al backend, que es quien pide a
 *     FCM el envío con la clave del service account.
 *
 * Así se evita depender de Firebase Installations (que exige dominios
 * autorizados y restricciones de la API key) y no se descargan ~45 KB.
 *
 * Límite conocido: en iPhone el endpoint lo gestiona Apple y no es un token de
 * FCM, así que ahí el push queda como "no disponible" y siguen la alarma, el
 * correo y WhatsApp.
 */

import { api, ApiError } from './api';
import { CONFIG_PUSH, firebaseConfigurado } from './firebase-config';

export type EstadoPush =
  | 'sin-soporte'
  | 'sin-configurar'
  | 'permiso-denegado'
  | 'registrado'
  | 'error';

export interface ResultadoPush {
  estado: EstadoPush;
  token?: string;
  mensaje?: string;
  /** true solo si el backend confirm� que guard� el token. */
  guardado?: boolean;
}

const CLAVE_TOKEN_PUSH = 'rutaya_push_token';

/** ¿Este navegador puede recibir push? */
export function soportePush(): boolean {
  if (typeof window === 'undefined') return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return false;
  }
  // iOS solo con la PWA instalada en la pantalla de inicio (iOS 16.4+).
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const instalada =
    window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (ios && !instalada) return false;
  return true;
}

/** Token guardado en este dispositivo (si ya se registró). */
export function tokenGuardado(): string {
  try {
    return localStorage.getItem(CLAVE_TOKEN_PUSH) || '';
  } catch (problema) {
    return '';
  }
}

/** Convierte la clave VAPID (base64url) en bytes, como pide el Push API. */
function claveABytes(base64url: string): Uint8Array {
  const relleno = '='.repeat((4 - (base64url.length % 4)) % 4);
  const normal = (base64url + relleno).replace(/-/g, '+').replace(/_/g, '/');
  const crudo = atob(normal);
  const bytes = new Uint8Array(crudo.length);
  for (let i = 0; i < crudo.length; i++) bytes[i] = crudo.charCodeAt(i);
  return bytes;
}

/**
 * El endpoint de Chrome/Edge es algo como
 *   https://fcm.googleapis.com/fcm/send/<TOKEN>
 *   https://jmt17.google.com/fcm/send/<TOKEN>
 * y el token de FCM es justo lo que va después de "/send/".
 * En otros navegadores (Safari) el endpoint no es de FCM y no sirve.
 */
function tokenDesdeEndpoint(endpoint: string): string {
  const marca = '/send/';
  const posicion = endpoint.indexOf(marca);
  if (posicion === -1) return '';
  const token = endpoint.slice(posicion + marca.length);
  return /^[A-Za-z0-9_\-:.]+$/.test(token) && token.length > 20 ? token : '';
}

/** Pide permiso y registra el dispositivo para push. Nunca lanza. */
export async function activarPush(): Promise<ResultadoPush> {
  if (!soportePush()) {
    return {
      estado: 'sin-soporte',
      mensaje:
        'Este navegador no puede recibir avisos en segundo plano. En iPhone, añade la app a la pantalla de inicio con iOS 16.4 o superior.',
    };
  }
  if (!firebaseConfigurado()) {
    return {
      estado: 'sin-configurar',
      mensaje: 'Falta configurar Firebase. Revisa src/firebase-config.ts y PUSH.md.',
    };
  }

  try {
    const permiso = await Notification.requestPermission();
    if (permiso !== 'granted') {
      return { estado: 'permiso-denegado', mensaje: 'No diste permiso para las notificaciones.' };
    }

    const registro = await navigator.serviceWorker.ready;
    if (!registro.pushManager) {
      return { estado: 'sin-soporte', mensaje: 'Este navegador no expone el Push API.' };
    }

    let suscripcion = await registro.pushManager.getSubscription();
    if (!suscripcion) {
      suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: claveABytes(CONFIG_PUSH.vapidKey) as unknown as BufferSource,
      });
    }

    const token = tokenDesdeEndpoint(suscripcion.endpoint);
    if (!token) {
      return {
        estado: 'sin-soporte',
        mensaje:
          'Este navegador no usa el servicio de notificaciones de Google, así que no puede recibir el aviso con la app cerrada. En iPhone, ábrela desde el icono instalado.',
      };
    }

    try {
      localStorage.setItem(CLAVE_TOKEN_PUSH, token);
    } catch (problema) {
      // si no se puede guardar, igual queda registrado en el backend
    }

    const registrado = await registrarEnBackend(token);
    return {
      estado: 'registrado',
      token,
      guardado: registrado,
      mensaje: registrado
        ? 'Avisos en segundo plano activados.'
        : 'El dispositivo quedó con token, pero el backend todavía no guarda tokens (falta reponer el Apps Script con la versión 1.2.0).',
    };
  } catch (problema) {
    const detalle = problema instanceof Error ? problema.message : String(problema);
    // Traza para diagnóstico: no se muestra al transportista, queda en consola.
    if (problema instanceof Error && problema.stack) {
      try {
        console.error('[RutaYa][push] ' + problema.stack);
      } catch (errorConsola) {
        // nada
      }
    }
    return { estado: 'error', mensaje: 'No se pudo activar el push: ' + detalle };
  }
}

/**
 * Manda el token al backend. Si la acción `registrarPush` todavía no existe en
 * el Apps Script desplegado, se trata como "pendiente" y no como error.
 */
async function registrarEnBackend(token: string): Promise<boolean> {
  try {
    await api('registrarPush', {
      token,
      plataforma: /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'ios' : 'web',
    });
    return true;
  } catch (problema) {
    if (problema instanceof ApiError) return false;
    return false;
  }
}

/** Desactiva el push en este dispositivo. */
export async function desactivarPush(): Promise<void> {
  try {
    localStorage.removeItem(CLAVE_TOKEN_PUSH);
  } catch (problema) {
    // nada
  }
  try {
    if (!('serviceWorker' in navigator)) return;
    const registro = await navigator.serviceWorker.ready;
    const suscripcion = await registro.pushManager?.getSubscription();
    if (suscripcion) await suscripcion.unsubscribe();
  } catch (problema) {
    // si falla, basta con haber borrado el token local
  }
}
