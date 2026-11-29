/**
 * RutaYa · notificaciones push (Nivel B, en preparación).
 *
 * Objetivo: que la alarma de nueva carrera llegue con el celular bloqueado o
 * la app en segundo plano. Mientras la app está abierta sigue funcionando la
 * alarma con sonido de `src/alarma.ts`; el push es la red de seguridad.
 *
 * Reglas de diseño:
 *  - Sin configuración de Firebase, este módulo NO rompe nada: devuelve
 *    'sin-configurar' y la app sigue igual que antes.
 *  - `firebase` se carga con import() dinámico, así que no engorda el bundle
 *    mientras no se use.
 *  - El token del dispositivo se registra en el backend con la acción
 *    `registrarPush` (pendiente de añadir en Apps Script, ver PUSH.md).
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
  const instalada = window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as any).standalone === true;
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

/**
 * Pide permiso y registra el dispositivo para push.
 * Devuelve el estado resultante; nunca lanza.
 */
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

    const { initializeApp } = await import('firebase/app');
    const { getMessaging, getToken, onMessage } = await import('firebase/messaging');

    const app = initializeApp({
      apiKey: CONFIG_PUSH.apiKey,
      authDomain: CONFIG_PUSH.authDomain,
      projectId: CONFIG_PUSH.projectId,
      messagingSenderId: CONFIG_PUSH.messagingSenderId,
      appId: CONFIG_PUSH.appId,
    });

    // Usamos el MISMO service worker de la app (public/sw.js), que ya escucha 'push'.
    const registro = await navigator.serviceWorker.ready;
    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: CONFIG_PUSH.vapidKey,
      serviceWorkerRegistration: registro,
    });

    if (!token) {
      return { estado: 'error', mensaje: 'Firebase no devolvió un token para este dispositivo.' };
    }

    try {
      localStorage.setItem(CLAVE_TOKEN_PUSH, token);
    } catch (problema) {
      // si no se puede guardar, igual queda registrado en el backend
    }

    // Mensajes que llegan con la app abierta (el SW no los muestra).
    try {
      onMessage(messaging, (payload: any) => {
        window.dispatchEvent(new CustomEvent('rutaya:push', { detail: payload }));
      });
    } catch (problema) {
      // opcional
    }

    const registrado = await registrarEnBackend(token);
    return {
      estado: 'registrado',
      token,
      mensaje: registrado
        ? 'Avisos en segundo plano activados.'
        : 'El dispositivo quedó con token, pero el backend todavía no guarda tokens (falta republicar Apps Script).',
    };
  } catch (problema) {
    const detalle = problema instanceof Error ? problema.message : String(problema);
    return { estado: 'error', mensaje: 'No se pudo activar el push: ' + detalle };
  }
}

/**
 * Manda el token al backend. La acción `registrarPush` todavía no existe en el
 * Apps Script desplegado: si responde BAD_REQUEST la tratamos como "pendiente".
 */
async function registrarEnBackend(token: string): Promise<boolean> {
  try {
    await api('registrarPush', {
      token,
      plataforma: /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'ios' : 'web',
    });
    return true;
  } catch (problema) {
    if (problema instanceof ApiError && (problema.code === 'BAD_REQUEST' || problema.code === 'NOT_FOUND')) {
      return false;
    }
    return false;
  }
}

/** Desactiva el push en este dispositivo (borra el token guardado). */
export async function desactivarPush(): Promise<void> {
  try {
    localStorage.removeItem(CLAVE_TOKEN_PUSH);
  } catch (problema) {
    // nada
  }
  try {
    if (firebaseConfigurado()) {
      const { initializeApp, deleteApp } = await import('firebase/app');
      const app = initializeApp({
        apiKey: CONFIG_PUSH.apiKey,
        authDomain: CONFIG_PUSH.authDomain,
        projectId: CONFIG_PUSH.projectId,
        messagingSenderId: CONFIG_PUSH.messagingSenderId,
        appId: CONFIG_PUSH.appId,
      });
      const { getMessaging, deleteToken } = await import('firebase/messaging');
      await deleteToken(getMessaging(app));
      await deleteApp(app);
    }
  } catch (problema) {
    // si falla, basta con haber borrado el token local
  }
}
