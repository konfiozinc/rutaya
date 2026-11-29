/**
 * RutaYa · alarma sonora con Web Audio API (sin archivos de audio).
 *
 * Los navegadores bloquean el sonido hasta el primer toque del usuario,
 * por eso existe el aviso "Toca para activar el sonido".
 * Hay UN solo AudioContext compartido en toda la app.
 */

let contexto: AudioContext | null = null;
let temporizador: number | null = null;
let ciclos = 0;

const CICLOS_MAXIMOS = 40; // 40 × 1,5 s ≈ 60 s
const INTERVALO_MS = 1500;

function crearContexto(): AudioContext | null {
  if (contexto) return contexto;
  try {
    const Constructor: any =
      (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Constructor) return null;
    contexto = new Constructor() as AudioContext;
  } catch (problema) {
    contexto = null;
  }
  return contexto;
}

/** Desbloquea el audio. Devuelve true si ya se puede reproducir sonido. */
export function activarAudio(): boolean {
  const c = crearContexto();
  if (!c) return false;
  try {
    if (c.state === 'suspended') {
      c.resume().catch(() => {
        /* el navegador decidirá en el siguiente toque */
      });
    }
  } catch (problema) {
    // sin sonido; la app sigue funcionando
  }
  return true;
}

/** ¿El audio ya está desbloqueado y suena? */
export function audioListo(): boolean {
  return !!contexto && contexto.state === 'running';
}

/** Un tono corto. */
function tono(frecuencia: number, retraso: number, duracion: number, volumen: number): void {
  const c = crearContexto();
  if (!c) return;
  try {
    const oscilador = c.createOscillator();
    const ganancia = c.createGain();
    oscilador.type = 'sine';
    oscilador.frequency.value = frecuencia;

    const inicio = c.currentTime + retraso;
    ganancia.gain.setValueAtTime(0.0001, inicio);
    ganancia.gain.exponentialRampToValueAtTime(volumen, inicio + 0.02);
    ganancia.gain.exponentialRampToValueAtTime(0.0001, inicio + duracion);

    oscilador.connect(ganancia);
    ganancia.connect(c.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + duracion + 0.05);
  } catch (problema) {
    // si falla un tono, no se interrumpe la app
  }
}

function vibrar(): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([500, 200, 500, 200, 900]);
    }
  } catch (problema) {
    // algunos navegadores no permiten vibrar
  }
}

/** Tono de prueba corto (para confirmar que el sonido está activo). */
export function tonoPrueba(): void {
  activarAudio();
  tono(880, 0, 0.18, 0.5);
  tono(660, 0.22, 0.24, 0.5);
}

/**
 * Arranca la alarma de nueva carrera: "din-don" cada 1,5 s hasta 60 s.
 * `alTono` se ejecuta en cada repetición (sirve para la sacudida de la pantalla).
 */
export function sonarAlarma(alTono?: () => void): void {
  activarAudio();
  detenerAlarma();
  ciclos = 0;

  const unCiclo = () => {
    tono(880, 0, 0.25, 0.7);
    tono(660, 0.3, 0.25, 0.7);
    vibrar();
    if (alTono) {
      try {
        alTono();
      } catch (problema) {
        // nada
      }
    }
    ciclos++;
    if (ciclos >= CICLOS_MAXIMOS) detenerAlarma();
  };

  unCiclo();
  temporizador = window.setInterval(unCiclo, INTERVALO_MS);
}

/** Detiene la alarma (botón "Ver carrera" o cuando termina el máximo). */
export function detenerAlarma(): void {
  if (temporizador !== null) {
    window.clearInterval(temporizador);
    temporizador = null;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(0);
    }
  } catch (problema) {
    // nada
  }
}

/** ¿Hay una alarma sonando ahora mismo? */
export function alarmaActiva(): boolean {
  return temporizador !== null;
}
