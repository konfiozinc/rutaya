/**
 * RutaYa · caché en memoria + localStorage.
 *
 * Guarda la última respuesta de cada list (clave = tabla + parámetros) para
 * pintar la pantalla al instante y pedir al backend en segundo plano.
 * Si dos pantallas piden lo mismo a la vez, comparten la misma petición.
 */

import { list, type ApiError } from './api';
import type { ListaRespuesta, OpcionLista, Rol } from './tipos';

const PREFIJO = 'rutaya:';
const CLAVE_ROL = 'rutaya_rol';

const memoria = new Map<string, any>();
const enCurso = new Map<string, Promise<any>>();

/** Clave estable para una lista (los parámetros se ordenan siempre igual). */
export function claveLista(tabla: string, opciones: OpcionLista = {}): string {
  const limpio: Record<string, any> = {};
  Object.keys(opciones)
    .sort()
    .forEach((k) => {
      const valor = (opciones as any)[k];
      if (valor === undefined || valor === null || valor === '') return;
      if (typeof valor === 'object' && Object.keys(valor).length === 0) return;
      limpio[k] = valor;
    });
  return 'lista:' + tabla + ':' + JSON.stringify(limpio);
}

/** Lee de memoria y, si no está, de localStorage. */
export function leerCache<T>(clave: string): T | null {
  if (memoria.has(clave)) return memoria.get(clave) as T;
  try {
    const bruto = localStorage.getItem(PREFIJO + clave);
    if (!bruto) return null;
    const valor = JSON.parse(bruto);
    memoria.set(clave, valor);
    return valor as T;
  } catch (problema) {
    return null;
  }
}

/** Guarda en memoria y en localStorage. Nunca lanza. */
export function guardarCache(clave: string, valor: any): void {
  memoria.set(clave, valor);
  try {
    localStorage.setItem(PREFIJO + clave, JSON.stringify(valor));
  } catch (problema) {
    // si el navegador no deja guardar, seguimos solo con memoria
  }
}

/** Borra una entrada de la caché. */
export function olvidarCache(clave: string): void {
  memoria.delete(clave);
  try {
    localStorage.removeItem(PREFIJO + clave);
  } catch (problema) {
    // nada que hacer
  }
}

/**
 * Ejecuta una petición compartiendo el resultado con cualquier otra
 * petición idéntica que esté en curso (y guarda el resultado en caché).
 */
export function compartir<T>(clave: string, pedir: () => Promise<T>): Promise<T> {
  const ya = enCurso.get(clave);
  if (ya) return ya as Promise<T>;

  const promesa = pedir().then(
    (valor) => {
      enCurso.delete(clave);
      guardarCache(clave, valor);
      return valor;
    },
    (problema) => {
      enCurso.delete(clave);
      throw problema;
    },
  );

  enCurso.set(clave, promesa);
  return promesa;
}

/** Lista con caché: devuelve lo guardado al instante y refresca en segundo plano. */
export async function listarConCache<T = any>(
  tabla: string,
  opciones: OpcionLista = {},
): Promise<ListaRespuesta<T>> {
  const clave = claveLista(tabla, opciones);
  return compartir<ListaRespuesta<T>>(clave, () => list<T>(tabla, opciones));
}

/** Última lista guardada para una tabla y unos parámetros (o null). */
export function listaGuardada<T = any>(
  tabla: string,
  opciones: OpcionLista = {},
): ListaRespuesta<T> | null {
  return leerCache<ListaRespuesta<T>>(claveLista(tabla, opciones));
}

/** Actualiza a mano lo guardado de una tabla tras crear, editar o borrar. */
export function refrescarGuardado(tabla: string, cambios: (items: any[]) => any[]): void {
  const inicio = 'lista:' + tabla + ':';
  memoria.forEach((valor, clave) => {
    if (!clave.startsWith(inicio)) return;
    if (!valor || !Array.isArray(valor.items)) return;
    const nuevos = cambios(valor.items.slice());
    memoria.set(clave, { ...valor, items: nuevos });
    try {
      localStorage.setItem(PREFIJO + clave, JSON.stringify({ ...valor, items: nuevos }));
    } catch (problema) {
      // nada que hacer
    }
  });
}

/* ------------------------------------------------------------------ */
/* Rol recordado                                                       */
/* ------------------------------------------------------------------ */

export function leerRol(): Rol | '' {
  try {
    const valor = localStorage.getItem(CLAVE_ROL);
    if (valor === 'admin' || valor === 'operador' || valor === 'usuario') return valor;
    return '';
  } catch (problema) {
    return '';
  }
}

export function guardarRol(rol: Rol): void {
  try {
    localStorage.setItem(CLAVE_ROL, rol);
  } catch (problema) {
    // nada que hacer
  }
}

export function borrarRol(): void {
  try {
    localStorage.removeItem(CLAVE_ROL);
  } catch (problema) {
    // nada que hacer
  }
}

/** Borra todo lo guardado de RutaYa (al cerrar sesión). */
export function limpiarCache(): void {
  memoria.clear();
  enCurso.clear();
  try {
    const borrar: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i);
      if (clave && clave.startsWith(PREFIJO)) borrar.push(clave);
    }
    borrar.forEach((clave) => localStorage.removeItem(clave));
  } catch (problema) {
    // nada que hacer
  }
}

/** Marca de tiempo del último refresco correcto de una pantalla. */
export function marcarRefresco(pantalla: string): void {
  memoria.set('refresco:' + pantalla, Date.now());
}

export function ultimoRefresco(pantalla: string): number {
  return (memoria.get('refresco:' + pantalla) as number) || 0;
}

export type { ApiError };
