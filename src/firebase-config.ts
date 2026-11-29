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

/** ¿Ya se reemplazaron los marcadores por los valores reales del proyecto? */
export function firebaseConfigurado(): boolean {
  const valores = Object.values(CONFIG_PUSH);
  return valores.every((valor) => !!valor && valor.indexOf('PEGA_AQUI') === -1);
}
