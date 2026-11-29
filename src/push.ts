/**
 * RutaYa · notificaciones push (Nivel B).
 *
 * Objetivo: que la alarma de nueva carrera llegue con el celular bloqueado o
 * la app en segundo plano. Mientras la app está abierta sigue funcionando la
 * alarma con sonido de `src/alarma.ts`; el push es la red de seguridad.
 *
 * Cómo funciona (sin el SDK de Firebase):
 *  1. Permiso de notificaciones.
 *  2. Suscripción del service worker con la clave pública VAPID (Push API).
 *  3. Chrome/Edge devuelven un endpoint de FCM; el token de registro es la
 *     última parte de ese endpoint. Se manda al backend, que pide a FCM el
 *     envío con la clave del service account.
 *
 * IMPORTANTE: cada paso se captura por separado. Si algo falla, el mensaje
 * dice EXACTAMENTE en qué paso fue y cómo se arregla. No hay "no diste
 * permiso" genérico.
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
  /** true solo si el backend confirmó que guardó el token. */
  guardado?: boolean;
  /** Paso exacto donde se quedó, para diagnóstico. */
  paso?: string;
}

const CLAVE_TOKEN_PUSH = 'rutaya_push_token';
const ESPERA_SW_MS = 8000;

/** ¿Este navegador puede recibir push? */
export function soportePush(): boolean {
  if (typeof window === 'undefined') return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return false;
  }
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const instalada =
    window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
  if (ios && !instalada) return false;
  return true;
}

/** Permiso actual de notificaciones: 'granted' | 'denied' | 'default' | '' */
export function estadoPermiso(): string {
  try {
    return typeof Notification !== 'undefined' ? Notification.permission : '';
  } catch (problema) {
    return '';
  }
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

/** El token de FCM es lo que va después de "/send/" en el endpoint. */
function tokenDesdeEndpoint(endpoint: string): string {
  const marca = '/send/';
  const posicion = endpoint.indexOf(marca);
  if (posicion === -1) return '';
  const token = endpoint.slice(posicion + marca.length);
  return /^[A-Za-z0-9_\-:.]+$/.test(token) && token.length > 20 ? token : '';
}

/** Espera el service worker con límite de tiempo (nunca se queda colgado). */
async function esperarServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) throw new Error('sin-service-worker');
  const listo = navigator.serviceWorker.ready;
  let temporizador: number | undefined;
  const limite = new Promise<never>((_, rechazar) => {
    temporizador = window.setTimeout(() => rechazar(new Error('timeout-service-worker')), ESPERA_SW_MS);
  });
  try {
    return (await Promise.race([listo, limite])) as ServiceWorkerRegistration;
  } finally {
    if (temporizador) window.clearTimeout(temporizador);
  }
}

/* ------------------------------------------------------------------ */
/* Diagnóstico                                                         */
/* ------------------------------------------------------------------ */

export interface DiagnosticoPush {
  url: string;
  esSeguro: boolean;
  protocolo: string;
  soporte: boolean;
  permiso: string;
  serviceWorker: { soporte: boolean; registrado: boolean; activo: string; alcance: string; error: string };
  push: { soporte: boolean; suscripcion: boolean; endpoint: string; error: string };
  configurado: boolean;
  tokenGuardado: boolean;
  problemas: string[];
  comoArreglar: string[];
}

/** Foto completa del estado del push en este dispositivo. Nunca lanza. */
export async function diagnosticoPush(): Promise<DiagnosticoPush> {
  const informe: DiagnosticoPush = {
    url: typeof location !== 'undefined' ? location.href : '',
    esSeguro: typeof window !== 'undefined' ? window.isSecureContext === true : false,
    protocolo: typeof location !== 'undefined' ? location.protocol : '',
    soporte: soportePush(),
    permiso: estadoPermiso(),
    serviceWorker: { soporte: 'serviceWorker' in navigator, registrado: false, activo: '', alcance: '', error: '' },
    push: { soporte: 'PushManager' in window && typeof window !== 'undefined', suscripcion: false, endpoint: '', error: '' },
    configurado: firebaseConfigurado(),
    tokenGuardado: !!tokenGuardado(),
    problemas: [],
    comoArreglar: [],
  };

  if (!informe.esSeguro) {
    informe.problemas.push('La página no es un contexto seguro (debe ser https://).');
    informe.comoArreglar.push('Abre la app desde https://konfiozinc.github.io/rutaya/ y no desde http.');
  }
  if (!informe.soporte) {
    informe.problemas.push('Este navegador no soporta notificaciones push (o es un iPhone sin la app instalada).');
    informe.comoArreglar.push('Usa Chrome en Android. En iPhone, añade la app a la pantalla de inicio con iOS 16.4 o superior.');
  }
  if (informe.permiso === 'denied') {
    informe.problemas.push('Chrome tiene BLOQUEADAS las notificaciones para este sitio (por eso no sale la ventanita).');
    informe.comoArreglar.push('Toca el candado junto a la dirección → Permisos → Notificaciones → Permitir → recarga.');
    informe.comoArreglar.push('Android: Ajustes del teléfono → Aplicaciones → Chrome → Notificaciones → activar, y Sitios → konfiozinc.github.io.');
  }
  if (!informe.configurado) {
    informe.problemas.push('Falta la configuración del proyecto de Firebase en esta build.');
  }

  // Service worker
  try {
    if (informe.serviceWorker.soporte) {
      const registros = await navigator.serviceWorker.getRegistrations();
      informe.serviceWorker.registrado = registros.length > 0;
      const principal = registros[0];
      if (principal) {
        informe.serviceWorker.alcance = principal.scope;
        informe.serviceWorker.activo = principal.active ? principal.active.state : 'sin activar';
        if (principal.active && principal.active.state !== 'activated') {
          informe.problemas.push('El service worker existe pero no está activo.');
        }
      }
      if (!registros.length) {
        informe.problemas.push('No hay service worker registrado: sin él el push no puede suscribirse.');
        informe.comoArreglar.push('Cierra la app, borra los datos del sitio y vuelve a abrirla.');
      }
    }
  } catch (problema) {
    informe.serviceWorker.error = problema instanceof Error ? problema.message : String(problema);
  }

  // Suscripción
  try {
    if (informe.push.soporte) {
      const registro = await esperarServiceWorker();
      const suscripcion = await registro.pushManager.getSubscription();
      informe.push.suscripcion = !!suscripcion;
      informe.push.endpoint = suscripcion ? suscripcion.endpoint.slice(0, 90) : '';
    }
  } catch (problema) {
    informe.push.error = problema instanceof Error ? problema.message : String(problema);
    if (informe.push.error === 'timeout-service-worker') {
      informe.problemas.push('El service worker no terminó de activarse en 8 segundos.');
      informe.comoArreglar.push('Cierra la app del todo y vuelve a abrirla desde el icono.');
    }
  }

  return informe;
}

/** Texto plano del diagnóstico, para copiar y pegar. */
export function textoDiagnostico(informe: DiagnosticoPush): string {
  return [
    'RutaYa · diagnóstico de notificaciones',
    'URL: ' + informe.url,
    'Contexto seguro: ' + (informe.esSeguro ? 'sí' : 'NO') + ' (' + informe.protocolo + ')',
    'Soporte push: ' + (informe.soporte ? 'sí' : 'NO'),
    'Permiso: ' + informe.permiso,
    'Service worker: ' + (informe.serviceWorker.registrado ? 'registrado' : 'NO REGISTRADO') +
      ' · estado: ' + (informe.serviceWorker.activo || '—') +
      ' · alcance: ' + (informe.serviceWorker.alcance || '—'),
    'Suscripción push: ' + (informe.push.suscripcion ? 'sí' : 'no') + (informe.push.error ? ' · error: ' + informe.push.error : ''),
    'Token guardado en el celular: ' + (informe.tokenGuardado ? 'sí' : 'no'),
    'Configuración de Firebase: ' + (informe.configurado ? 'ok' : 'FALTA'),
    informe.problemas.length ? 'Problemas: ' + informe.problemas.join(' | ') : 'Problemas: ninguno',
    informe.comoArreglar.length ? 'Cómo arreglar: ' + informe.comoArreglar.join(' | ') : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/* ------------------------------------------------------------------ */
/* Activación                                                          */
/* ------------------------------------------------------------------ */

const AYUDA_BLOQUEO =
  'Chrome tiene bloqueadas las notificaciones para esta app, y por eso no aparece la ventanita. ' +
  'Toca el candado junto a la dirección → Permisos → Notificaciones → Permitir, y vuelve a intentar. ' +
  'En Android también: Ajustes → Aplicaciones → Chrome → Notificaciones.';

/** Pide permiso y registra el dispositivo para push. Nunca lanza. */
export async function activarPush(): Promise<ResultadoPush> {
  // 1. Contexto seguro y soporte
  if (typeof window !== 'undefined' && window.isSecureContext !== true) {
    return {
      estado: 'sin-soporte',
      paso: 'contexto',
      mensaje: 'La app tiene que abrirse por https:// para poder pedir notificaciones.',
    };
  }
  if (!soportePush()) {
    return {
      estado: 'sin-soporte',
      paso: 'soporte',
      mensaje:
        'Este navegador no puede recibir avisos en segundo plano. En iPhone, añade la app a la pantalla de inicio con iOS 16.4 o superior.',
    };
  }
  if (!firebaseConfigurado()) {
    return {
      estado: 'sin-configurar',
      paso: 'configuracion',
      mensaje: 'Esta versión de la app no tiene la configuración de notificaciones. Avisa al administrador.',
    };
  }

  // 2. Permiso. Si ya está bloqueado NO se puede pedir: hay que avisar.
  let permiso = estadoPermiso();
  if (permiso === 'denied') {
    return { estado: 'permiso-denegado', paso: 'permiso', mensaje: AYUDA_BLOQUEO };
  }
  if (permiso !== 'granted') {
    try {
      permiso = await Notification.requestPermission();
    } catch (problema) {
      const detalle = problema instanceof Error ? problema.message : String(problema);
      return {
        estado: 'permiso-denegado',
        paso: 'permiso',
        mensaje: 'El navegador rechazó la petición de permiso: ' + detalle,
      };
    }
    if (permiso !== 'granted') {
      return {
        estado: 'permiso-denegado',
        paso: 'permiso',
        mensaje:
          permiso === 'denied'
            ? AYUDA_BLOQUEO
            : 'No confirmaste el permiso de notificaciones. Vuelve a tocar el botón y elige «Permitir».',
      };
    }
  }

  // 3. Service worker listo
  let registro: ServiceWorkerRegistration;
  try {
    registro = await esperarServiceWorker();
  } catch (problema) {
    const mensaje =
      problema instanceof Error && problema.message === 'timeout-service-worker'
        ? 'El service worker no terminó de activarse. Cierra la app del todo y vuelve a abrirla desde el icono.'
        : 'No se pudo preparar el service worker de la app. Cierra y vuelve a abrir.';
    return { estado: 'error', paso: 'service-worker', mensaje };
  }
  if (!registro.pushManager) {
    return { estado: 'sin-soporte', paso: 'push-manager', mensaje: 'Este navegador no expone el Push API.' };
  }

  // 4. Suscripción con la clave VAPID
  let suscripcion: PushSubscription | null = null;
  try {
    suscripcion = await registro.pushManager.getSubscription();
    if (!suscripcion) {
      suscripcion = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: claveABytes(CONFIG_PUSH.vapidKey) as unknown as BufferSource,
      });
    }
  } catch (problema) {
    const detalle = problema instanceof Error ? problema.name + ': ' + problema.message : String(problema);
    return {
      estado: 'error',
      paso: 'suscripcion',
      mensaje: 'El navegador no pudo suscribir el aviso a Google: ' + detalle,
    };
  }

  // 5. Token de FCM
  const token = tokenDesdeEndpoint(suscripcion.endpoint);
  if (!token) {
    return {
      estado: 'sin-soporte',
      paso: 'token',
      mensaje:
        'Este navegador no usa el servicio de notificaciones de Google, así que no puede recibir el aviso con la app cerrada. Abre la app en Chrome o instálala en iPhone.',
    };
  }
  try {
    localStorage.setItem(CLAVE_TOKEN_PUSH, token);
  } catch (problema) {
    // si no se puede guardar, igual se registra en el backend
  }

  // 6. Guardar en el backend
  let guardado = false;
  let mensajeBackend = '';
  try {
    await api('registrarPush', {
      token,
      plataforma: /iPad|iPhone|iPod/.test(navigator.userAgent) ? 'ios' : 'web',
    });
    guardado = true;
  } catch (problema) {
    if (problema instanceof ApiError) {
      mensajeBackend =
        problema.code === 'BAD_REQUEST'
          ? 'El servidor todavía no sabe guardar tokens de aviso (hace falta reponer el backend).'
          : 'El servidor no guardó el aviso: ' + problema.message;
    } else {
      mensajeBackend = 'No se pudo contactar al servidor para guardar el aviso.';
    }
  }

  return {
    estado: 'registrado',
    paso: 'listo',
    token,
    guardado,
    mensaje: guardado ? 'Avisos en segundo plano activados.' : mensajeBackend,
  };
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
