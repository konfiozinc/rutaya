/**
 * RutaYa · configuración de Firebase para las notificaciones push (Nivel B).
 *
 * ⚠️ Estos valores NO son secretos: la configuración web de Firebase viaja al
 * navegador por diseño. Lo que nunca debe estar aquí es la clave del service
 * account (esa vive en el backend, en Propiedades del script).
 *
 * Se pueden dejar aquí o definir por variables de entorno al compilar:
 *   VITE_FIREBASE_API_KEY, VITE_FIREBASE_PROJECT_ID,
 *   VITE_FIREBASE_APP_ID, VITE_FIREBASE_VAPID_KEY
 */

const entorno = (import.meta.env || {}) as Record<string, string | undefined>;

export interface ConfigPush {
  apiKey: string;
  authDomain: string;
  projectId: string;
  messagingSenderId: string;
  appId: string;
  /** Clave pública VAPID (Console → Cloud Messaging → Certificados push web). */
  vapidKey: string;
}

export const CONFIG_PUSH: ConfigPush = {
  apiKey: entorno.VITE_FIREBASE_API_KEY || 'PEGA_AQUI_API_KEY',
  authDomain: entorno.VITE_FIREBASE_AUTH_DOMAIN || 'PEGA_AQUI.firebaseapp.com',
  projectId: entorno.VITE_FIREBASE_PROJECT_ID || 'PEGA_AQUI_PROJECT_ID',
  messagingSenderId: entorno.VITE_FIREBASE_SENDER_ID || 'PEGA_AQUI_SENDER_ID',
  appId: entorno.VITE_FIREBASE_APP_ID || 'PEGA_AQUI_APP_ID',
  vapidKey: entorno.VITE_FIREBASE_VAPID_KEY || 'PEGA_AQUI_VAPID_KEY',
};

/**
 * Marcas de "esto sigue siendo un ejemplo". Si alguna aparece, la configuración
 * cuenta como vacía: es mejor que el botón no aparezca a que falle al pulsarlo.
 */
const MARCAS_DE_RELLENO = [
  'PEGA_AQUI',
  'PEGAAQUI',
  'PEGA AQU',
  'TU_API',
  'TU API',
  'TU_PROJECT',
  'TU PROJECT',
  'TU_SENDER',
  'TU SENDER',
  'TU_APP',
  'TU APP',
  'TU_VAPID',
  'TU VAPID',
  'TU_AUTH',
  'TU AUTH',
  'XXXX',
  '[',
  ']',
  '<',
  '>',
];

function pareceReal(valor: string): boolean {
  const limpio = (valor || '').trim();
  if (limpio.length < 8) return false;
  const mayusculas = limpio.toUpperCase();
  return !MARCAS_DE_RELLENO.some((marca) => mayusculas.indexOf(marca) !== -1);
}

/** ¿Ya se reemplazaron los marcadores por los valores reales del proyecto? */
export function firebaseConfigurado(): boolean {
  return (
    pareceReal(CONFIG_PUSH.apiKey) &&
    pareceReal(CONFIG_PUSH.authDomain) &&
    pareceReal(CONFIG_PUSH.projectId) &&
    pareceReal(CONFIG_PUSH.messagingSenderId) &&
    pareceReal(CONFIG_PUSH.appId) &&
    pareceReal(CONFIG_PUSH.vapidKey)
  );
}

/** Lista de lo que falta o está mal, para diagnóstico. Vacía = todo bien. */
export function revisarConfigPush(): string[] {
  const problemas: string[] = [];
  const campos: Array<[keyof ConfigPush, string]> = [
    ['apiKey', 'apiKey'],
    ['authDomain', 'authDomain'],
    ['projectId', 'projectId'],
    ['messagingSenderId', 'messagingSenderId'],
    ['appId', 'appId'],
    ['vapidKey', 'vapidKey'],
  ];

  for (const [campo, etiqueta] of campos) {
    const valor = CONFIG_PUSH[campo];
    if (!valor || !valor.trim()) {
      problemas.push(etiqueta + ': falta');
    } else if (!pareceReal(valor)) {
      problemas.push(etiqueta + ': sigue con un valor de ejemplo');
    }
  }

  if (problemas.length === 0) {
    if (!/^B[A-Za-z0-9_-]{80,}$/.test(CONFIG_PUSH.vapidKey)) {
      problemas.push('vapidKey: no parece una clave VAPID (debe empezar por "B" y ser larga)');
    }
    if (CONFIG_PUSH.authDomain.indexOf('.') === -1) {
      problemas.push('authDomain: debería ser algo como proyecto.firebaseapp.com');
    }
  }

  return problemas;
}
