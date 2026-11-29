/**
 * RutaYa · hook de refresco en vivo (un único intervalo por pantalla).
 *
 * - No lanza una llamada si la anterior sigue en curso.
 * - Se ejecuta al instante al volver a la pestaña o al recuperar conexión.
 * - Si falla 3 veces seguidas, espera 20 s entre intentos y avisa "Reconectando…".
 */

import { useCallback, useEffect, useRef, useState } from 'react';

const ESPERA_NORMAL_MS = 8000;
const ESPERA_TRAS_FALLOS_MS = 20000;
const FALLOS_PARA_ESPERA = 3;

/* Estado global del indicador "En vivo" (lo comparte toda la app). */
let vivoGlobal = true;
const oyentes = new Set<(vivo: boolean) => void>();

function marcarConexion(vivo: boolean): void {
  if (vivoGlobal === vivo) return;
  vivoGlobal = vivo;
  oyentes.forEach((avisar) => {
    try {
      avisar(vivo);
    } catch (problema) {
      // nada
    }
  });
}

/** Hook para el indicador "En vivo / Reconectando…". */
export function useConexion(): boolean {
  const [vivo, setVivo] = useState(vivoGlobal);
  useEffect(() => {
    const escuchar = (valor: boolean) => setVivo(valor);
    oyentes.add(escuchar);
    setVivo(vivoGlobal);
    return () => {
      oyentes.delete(escuchar);
    };
  }, []);
  return vivo;
}

/**
 * Refresco periódico.
 * @param fn tarea a ejecutar (normalmente un batch de listas)
 * @param ms milisegundos entre refrescos (por defecto 8000)
 */
export function useRefrescoVivo(
  fn: () => Promise<void> | void,
  ms: number = ESPERA_NORMAL_MS,
): { refrescar: () => Promise<void>; activo: boolean } {
  const tarea = useRef(fn);
  const enCurso = useRef(false);
  const fallos = useRef(0);
  const temporizador = useRef<number | null>(null);
  const montado = useRef(true);
  const [activo, setActivo] = useState(true);

  tarea.current = fn;

  const ejecutar = useCallback(async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    try {
      await tarea.current();
      fallos.current = 0;
      marcarConexion(true);
    } catch (problema) {
      fallos.current += 1;
      if (fallos.current >= FALLOS_PARA_ESPERA) marcarConexion(false);
    } finally {
      enCurso.current = false;
    }
  }, []);

  useEffect(() => {
    montado.current = true;

    const planear = () => {
      const espera = fallos.current >= FALLOS_PARA_ESPERA ? ESPERA_TRAS_FALLOS_MS : ms;
      temporizador.current = window.setTimeout(() => {
        if (!montado.current) return;
        void ejecutar().then(() => {
          if (montado.current) planear();
        });
      }, espera);
    };

    void ejecutar().then(() => {
      if (montado.current) planear();
    });

    const alVolver = () => {
      if (document.visibilityState === 'visible') void ejecutar();
    };
    const alRecuperarRed = () => {
      fallos.current = 0;
      void ejecutar();
    };

    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alRecuperarRed);
    window.addEventListener('focus', alVolver);

    return () => {
      montado.current = false;
      setActivo(false);
      if (temporizador.current !== null) window.clearTimeout(temporizador.current);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alRecuperarRed);
      window.removeEventListener('focus', alVolver);
    };
  }, [ejecutar, ms]);

  return { refrescar: ejecutar, activo };
}
