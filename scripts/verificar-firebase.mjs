/**
 * RutaYa · comprueba que las credenciales de Firebase estén completas.
 *
 * Se ejecuta ANTES de compilar para no publicar una app que parece tener push
 * y en realidad no lo tiene.
 *
 * Uso:  node scripts/verificar-firebase.mjs
 * Sale con código 1 si falta algo o si algún valor sigue siendo un ejemplo.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.join(aqui, '..');

const CAMPOS = [
  { clave: 'VITE_FIREBASE_API_KEY', etiqueta: 'apiKey', pista: 'empieza por AIza' },
  { clave: 'VITE_FIREBASE_AUTH_DOMAIN', etiqueta: 'authDomain', pista: 'algo.firebaseapp.com' },
  { clave: 'VITE_FIREBASE_PROJECT_ID', etiqueta: 'projectId', pista: 'rutaya-xxxxx' },
  { clave: 'VITE_FIREBASE_SENDER_ID', etiqueta: 'messagingSenderId', pista: 'solo dígitos' },
  { clave: 'VITE_FIREBASE_APP_ID', etiqueta: 'appId', pista: '1:1234:web:abcd' },
  { clave: 'VITE_FIREBASE_VAPID_KEY', etiqueta: 'vapidKey', pista: 'empieza por B y es larga' },
];

const MARCAS_DE_RELLENO = [
  'PEGA_AQUI', 'PEGAAQUI', 'PEGA AQU', 'TU_API', 'TU API', 'TU_PROJECT', 'TU PROJECT',
  'TU_SENDER', 'TU SENDER', 'TU_APP', 'TU APP', 'TU_VAPID', 'TU VAPID', 'TU_AUTH',
  'TU AUTH', 'XXXX', '[', ']', '<', '>',
];

/** Lee .env.local (o .env) como pares clave=valor. */
function leerEntorno() {
  for (const nombre of ['.env.local', '.env']) {
    const ruta = path.join(raiz, nombre);
    if (!existsSync(ruta)) continue;
    const valores = {};
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
      const limpia = linea.trim();
      if (!limpia || limpia.startsWith('#')) continue;
      const corte = limpia.indexOf('=');
      if (corte < 1) continue;
      valores[limpia.slice(0, corte).trim()] = limpia.slice(corte + 1).trim().replace(/^["']|["']$/g, '');
    }
    return { nombre, valores };
  }
  return { nombre: null, valores: {} };
}

function pareceReal(valor) {
  if (!valor || valor.trim().length < 8) return false;
  const mayusculas = valor.toUpperCase();
  return !MARCAS_DE_RELLENO.some((marca) => mayusculas.includes(marca));
}

const { nombre, valores } = leerEntorno();
const problemas = [];

console.log('\n═══ RutaYa · configuración de Firebase ═══\n');

if (!nombre) {
  console.log('  No existe .env.local. Cópialo de .env.example y rellénalo.\n');
  process.exit(1);
}

console.log('  Leyendo ' + nombre + '\n');

for (const campo of CAMPOS) {
  const valor = valores[campo.clave];
  if (!valor) {
    problemas.push(campo.etiqueta + ': falta ' + campo.clave);
    console.log('  ✗ ' + campo.etiqueta.padEnd(18) + '(vacío)');
  } else if (!pareceReal(valor)) {
    problemas.push(campo.etiqueta + ': sigue siendo un valor de ejemplo');
    console.log('  ✗ ' + campo.etiqueta.padEnd(18) + '(valor de ejemplo)');
  } else {
    const muestra = valor.length > 14 ? valor.slice(0, 10) + '…' + valor.slice(-4) : valor;
    console.log('  ✓ ' + campo.etiqueta.padEnd(18) + muestra);
  }
}

/* Comprobaciones de forma. */
const vapid = valores.VITE_FIREBASE_VAPID_KEY || '';
if (vapid && !/^B[A-Za-z0-9_-]{80,}$/.test(vapid)) {
  problemas.push('vapidKey: no parece una clave VAPID (debe empezar por "B" y pasar de 80 caracteres)');
}
const auth = valores.VITE_FIREBASE_AUTH_DOMAIN || '';
if (auth && !auth.includes('.')) {
  problemas.push('authDomain: debería ser algo como proyecto.firebaseapp.com');
}

console.log('');
if (problemas.length) {
  console.log('  RESULTADO: FALTA CONFIGURAR (' + problemas.length + ' problema(s))\n');
  problemas.forEach((p) => console.log('    · ' + p));
  console.log('\n  Mientras falte algo, el botón de avisos no aparece y la app');
  console.log('  funciona igual que hoy (sin push). Es el comportamiento esperado.\n');
  process.exit(1);
}

console.log('  RESULTADO: OK — las 6 credenciales están puestas.\n');
console.log('  Siguiente paso: comprobar que el backend tenga la acción registrarPush.');
console.log('  Abre la app y mira en el celular: «Activar avisos en segundo plano».\n');
process.exit(0);
