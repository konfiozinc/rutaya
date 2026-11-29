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

/** Alcance que debería tener el service worker de esta app. */
function alcanceDeLaApp(): string {
  try {
    return new URL(import.meta.env.BASE_URL || '/', window.location.origin).href;
  } catch (problema) {
    return window.location.origin + '/rutaya/';
  }
}

/** ¿Este registro es de RutaYa y no de otro proyecto del mismo dominio? */
function esDeLaApp(alcance: string): boolean {
  const base = alcanceDeLaApp();
  return alcance === base || alcance.indexOf(base) === 0;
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
    const registro = (await Promise.race([listo, limite])) as ServiceWorkerRegistration;
    if (!esDeLaApp(registro.scope)) throw new Error('service-worker-ajeno');
    return registro;
  } finally {
    if (temporizador) window.clearTimeout(temporizador);
  }
}

/**
 * Devuelve el service worker DE ESTA APP.
 *
 * En GitHub Pages todos los proyectos comparten dominio (konfiozinc.github.io),
 * así que `getRegistrations()` puede devolver los de otros proyectos. Aquí se
 * filtra por alcance: solo vale el que empieza por la ruta de RutaYa.
 */
async function registroPropio(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) throw new Error('sin-service-worker');

  const registros = await navigator.serviceWorker.getRegistrations();
  const propios = registros.filter((registro) => esDeLaApp(registro.scope));
  const activo =
    propios.filter((r) => r.active && r.active.state === 'activated')[0] || propios[0] || null;

  if (activo) return activo;
  return esperarServiceWorker();
}

/** Todos los registros del dominio, separando los de RutaYa de los ajenos. */
async function inventarioServiceWorker(): Promise<{
  propios: Array<{ alcance: string; estado: string; script: string }>;
  ajenos: string[];
  error: string;
}> {
  const salida = { propios: [] as Array<{ alcance: string; estado: string; script: string }>, ajenos: [] as string[], error: '' };
  try {
    const registros = await navigator.serviceWorker.getRegistrations();
    registros.forEach((registro) => {
      const estado = registro.active ? registro.active.state : 'sin activar';
      const script = (registro.active && registro.active.scriptURL) ||
        (registro.installing && registro.installing.scriptURL) ||
        (registro.waiting && registro.waiting.scriptURL) || '';
      if (esDeLaApp(registro.scope)) {
        salida.propios.push({ alcance: registro.scope, estado: estado, script: script });
      } else {
        salida.ajenos.push(registro.scope);
      }
    });
  } catch (problema) {
    salida.error = problema instanceof Error ? problema.message : String(problema);
  }
  return salida;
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
  serviceWorker: {
    soporte: boolean;
    registrado: boolean;
    activo: string;
    alcance: string;
    script: string;
    controlador: string;
    otrosProyectos: string[];
    error: string;
  };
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
    serviceWorker: {
      soporte: 'serviceWorker' in navigator,
      registrado: false,
      activo: '',
      alcance: '',
      script: '',
      controlador: '',
      otrosProyectos: [],
      error: '',
    },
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

  // Service worker: solo cuenta el de RutaYa, no los de otros proyectos del dominio.
  if (informe.serviceWorker.soporte) {
    const inventario = await inventarioServiceWorker();
    informe.serviceWorker.error = inventario.error;
    informe.serviceWorker.otrosProyectos = inventario.ajenos;
    const propio = inventario.propios[0];
    if (propio) {
      informe.serviceWorker.registrado = true;
      informe.serviceWorker.alcance = propio.alcance;
      informe.serviceWorker.activo = propio.estado;
      informe.serviceWorker.script = propio.script;
      if (propio.estado !== 'activated') {
        informe.problemas.push('El service worker de RutaYa existe pero no está activo (' + propio.estado + ').');
        informe.comoArreglar.push('Cierra la app del todo y vuelve a abrirla desde el icono.');
      }
    } else {
      informe.problemas.push('No hay service worker de RutaYa registrado en este navegador.');
      informe.comoArreglar.push('Cierra la app, borra los datos del sitio konfiozinc.github.io y vuelve a abrirla.');
    }
  }
  try {
    const controlador = navigator.serviceWorker && navigator.serviceWorker.controller;
    informe.serviceWorker.controlador = controlador ? controlador.scriptURL : '(ninguno)';
  } catch (problema) {
    informe.serviceWorker.controlador = '(no se pudo leer)';
  }

  // Suscripción (usando SIEMPRE el service worker de RutaYa)
  try {
    if (informe.push.soporte) {
      const registro = await registroPropio();
      const suscripcion = await registro.pushManager.getSubscription();
      informe.push.suscripcion = !!suscripcion;
      informe.push.endpoint = suscripcion ? suscripcion.endpoint.slice(0, 90) : '';
    }
  } catch (problema) {
    const codigoError = problema instanceof Error ? problema.message : String(problema);
    informe.push.error = codigoError;
    if (codigoError === 'timeout-service-worker') {
      informe.problemas.push('El service worker de RutaYa no terminó de activarse en 8 segundos.');
      informe.comoArreglar.push('Cierra la app del todo y vuelve a abrirla desde el icono.');
    } else if (codigoError === 'service-worker-ajeno') {
      informe.problemas.push('El navegador está usando el service worker de otro proyecto del mismo dominio.');
      informe.comoArreglar.push('Abre konfiozinc.github.io en el navegador, borra los datos del sitio y vuelve a abrir RutaYa.');
    }
  }

  return informe;
}

/** Texto plano del diagnóstico, para copiar y pegar. */
export function textoDiagnostico(informe: DiagnosticoPush): string {
  const sw = informe.serviceWorker;
  const lineas = [
    'RutaYa · diagnóstico de notificaciones',
    'URL: ' + informe.url,
    'Contexto seguro: ' + (informe.esSeguro ? 'sí' : 'NO') + ' (' + informe.protocolo + ')',
    'Soporte push: ' + (informe.soporte ? 'sí' : 'NO'),
    'Permiso: ' + informe.permiso,
    'Service worker de RutaYa: ' + (sw.registrado ? 'registrado' : 'NO REGISTRADO') +
      ' · estado: ' + (sw.activo || '—'),
    'Alcance: ' + (sw.alcance || '—'),
    'Script: ' + (sw.script || '—'),
    'Service worker que controla esta página: ' + (sw.controlador || '—'),
    'Otros proyectos en el mismo dominio: ' + (sw.otrosProyectos.length ? sw.otrosProyectos.join(', ') : 'ninguno'),
    'Suscripción push: ' + (informe.push.suscripcion ? 'sí' : 'no') + (informe.push.error ? ' · error: ' + informe.push.error : ''),
    'Token guardado en el celular: ' + (informe.tokenGuardado ? 'sí' : 'no'),
    'Configuración de Firebase: ' + (informe.configurado ? 'ok' : 'FALTA'),
    informe.problemas.length ? 'Problemas: ' + informe.problemas.join(' | ') : 'Problemas: ninguno',
    informe.comoArreglar.length ? 'Cómo arreglar: ' + informe.comoArreglar.join(' | ') : '',
  ];
  return lineas.filter(Boolean).join('\n');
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

  // 3. Service worker DE ESTA APP (no el de otro proyecto del dominio)
  let registro: ServiceWorkerRegistration;
  try {
    registro = await registroPropio();
  } catch (problema) {
    const codigo = problema instanceof Error ? problema.message : String(problema);
    let mensaje = 'No se pudo preparar el service worker de la app. Cierra y vuelve a abrir.';
    if (codigo === 'timeout-service-worker') {
      mensaje = 'El service worker de RutaYa no terminó de activarse. Cierra la app del todo y vuelve a abrirla desde el icono.';
    } else if (codigo === 'service-worker-ajeno') {
      mensaje = 'El navegador está usando el service worker de otro proyecto del mismo dominio. Abre konfiozinc.github.io, borra los datos del sitio y vuelve a abrir RutaYa.';
    }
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
