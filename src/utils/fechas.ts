/**
 * RutaYa · fechas en hora de Colombia (America/Bogota, UTC-5 todo el año).
 * El backend guarda ISO en UTC; aquí se muestra dd/mm/aaaa y hora de 24 h.
 */

/** Zona horaria de referencia de la app. */
export const ZONA_HORARIA = 'America/Bogota';

/**
 * Colombia no aplica horario de verano: el desplazamiento es UTC-5 fijo,
 * así que basta restar 5 horas para obtener la hora "de pared" del país.
 */
const OFFSET_COLOMBIA_MIN = -5 * 60;

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Devuelve un Date desplazado para leer las partes "de pared" de Colombia
 * usando los getters UTC (getUTCHours, getUTCDate…).
 */
export function aHoraLocal(valor: string | Date | null | undefined): Date | null {
  if (valor === null || valor === undefined || valor === '') return null;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (isNaN(fecha.getTime())) return null;
  return new Date(fecha.getTime() + OFFSET_COLOMBIA_MIN * 60 * 1000);
}

/** Alias histórico (se mantiene por compatibilidad). */
export const aLaPaz = aHoraLocal;

function partes(valor: string | Date | null | undefined) {
  const d = aHoraLocal(valor);
  if (!d) return null;
  return {
    anio: d.getUTCFullYear(),
    mes: d.getUTCMonth() + 1,
    dia: d.getUTCDate(),
    hora: d.getUTCHours(),
    minuto: d.getUTCMinutes(),
  };
}

/** dd/mm/aaaa */
export function formatearFecha(valor: string | Date | null | undefined): string {
  const p = partes(valor);
  if (!p) return '—';
  return `${dosDigitos(p.dia)}/${dosDigitos(p.mes)}/${p.anio}`;
}

/** HH:mm (24 h) */
export function formatearHora(valor: string | Date | null | undefined): string {
  const p = partes(valor);
  if (!p) return '—';
  return `${dosDigitos(p.hora)}:${dosDigitos(p.minuto)}`;
}

/** dd/mm/aaaa HH:mm */
export function formatearFechaHora(valor: string | Date | null | undefined): string {
  const p = partes(valor);
  if (!p) return '—';
  return `${dosDigitos(p.dia)}/${dosDigitos(p.mes)}/${p.anio} ${dosDigitos(p.hora)}:${dosDigitos(p.minuto)}`;
}

/** 'YYYY-MM-DD' del día en La Paz (para agrupar "hoy", "ayer"…). */
export function claveDia(valor: string | Date | null | undefined = new Date()): string {
  const p = partes(valor);
  if (!p) return '';
  return `${p.anio}-${dosDigitos(p.mes)}-${dosDigitos(p.dia)}`;
}

export function hoyClave(): string {
  return claveDia(new Date());
}

export function ayerClave(): string {
  return claveDia(new Date(Date.now() - 24 * 60 * 60 * 1000));
}

export function esHoy(valor: string | Date | null | undefined): boolean {
  return claveDia(valor) === hoyClave();
}

/** Hora del día (0-23) en La Paz, o -1 si la fecha no sirve. */
export function horaDelDia(valor: string | Date | null | undefined): number {
  const p = partes(valor);
  return p ? p.hora : -1;
}

/** Minutos transcurridos entre dos instantes (por defecto, hasta ahora). */
export function minutosEntre(
  desde: string | Date | null | undefined,
  hasta?: string | Date | null,
): number {
  if (!desde) return 0;
  const a = desde instanceof Date ? desde : new Date(String(desde));
  const b =
    hasta === null || hasta === undefined
      ? new Date()
      : hasta instanceof Date
        ? hasta
        : new Date(String(hasta));
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  const minutos = Math.floor((b.getTime() - a.getTime()) / 60000);
  return minutos < 0 ? 0 : minutos;
}

/** Minutos enteros desde una fecha ISO hasta ahora. */
export function minutosDesde(valor: string | Date | null | undefined): number {
  return minutosEntre(valor, new Date());
}

/** Clave del mes en curso ('YYYY-MM'). */
export function mesClave(valor: string | Date | null | undefined = new Date()): string {
  const p = partes(valor);
  if (!p) return '';
  return `${p.anio}-${dosDigitos(p.mes)}`;
}

/** ¿La fecha cae en los últimos N días (incluyendo hoy)? */
export function enUltimosDias(valor: string | Date | null | undefined, dias: number): boolean {
  const d = valor instanceof Date ? valor : new Date(String(valor || ''));
  if (isNaN(d.getTime())) return false;
  const limite = Date.now() - dias * 24 * 60 * 60 * 1000;
  return d.getTime() >= limite;
}

/** Hora local de La Paz en texto corto para la fila: "14:05". */
export function horaCorta(valor: string | Date | null | undefined): string {
  return formatearHora(valor);
}

/** Nombre del día de la semana en español. */
export function nombreDia(valor: string | Date | null | undefined): string {
  const p = partes(valor);
  if (!p) return '';
  const fecha = new Date(Date.UTC(p.anio, p.mes - 1, p.dia));
  const dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  return dias[fecha.getUTCDay()];
}

/** Fecha y hora en formato ISO tal como la espera el backend (UTC). */
export function ahoraIso(): string {
  return new Date().toISOString();
}
