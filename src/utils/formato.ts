/**
 * RutaYa · formatos de la interfaz: número de pedido, minutos, teléfono y mapas.
 */

/** 13 → "#0013" */
export function numeroPedido(valor: number | string | null | undefined): string {
  const n = Math.floor(Number(valor));
  if (!isFinite(n) || n <= 0) return '#—';
  return '#' + String(n).padStart(4, '0');
}

/** Número sin el símbolo de almohadilla: "0013". */
export function numeroPedidoPlano(valor: number | string | null | undefined): string {
  return numeroPedido(valor).replace('#', '');
}

/** 30 → "30 min" */
export function minutosTexto(valor: number | string | null | undefined): string {
  const n = Math.round(Number(valor));
  if (!isFinite(n) || n < 0) return '0 min';
  return n + ' min';
}

/** 95 → "1 h 35 min" */
export function duracionLarga(valor: number | string | null | undefined): string {
  const total = Math.max(0, Math.round(Number(valor) || 0));
  const horas = Math.floor(total / 60);
  const minutos = total % 60;
  if (horas <= 0) return minutos + ' min';
  return horas + ' h ' + String(minutos).padStart(2, '0') + ' min';
}

/** Solo dígitos (para teléfonos). */
export function soloDigitos(valor: string | null | undefined): string {
  return String(valor || '').replace(/\D/g, '');
}

/** Enlace tel: listo para tocar. */
export function enlaceTel(telefono: string | null | undefined): string {
  const d = soloDigitos(telefono);
  return d ? 'tel:' + d : '';
}

/** Indicativo del país para los enlaces de WhatsApp (57 = Colombia). */
export const INDICATIVO_PAIS = '57';

/**
 * Enlace de WhatsApp: limpia espacios, guiones, paréntesis y el signo +,
 * y antepone el indicativo del país solo si el número no lo trae ya.
 * Formato final: https://wa.me/57 + el número limpio.
 */
export function enlaceWhatsApp(telefono: string | null | undefined, mensaje?: string): string {
  let limpio = soloDigitos(telefono);
  if (!limpio) return '';
  // Si viene con el prefijo internacional 00 (ej. 0057 300…), se quita.
  if (limpio.startsWith('00')) limpio = limpio.slice(2);
  if (!limpio) return '';
  const numero = limpio.startsWith(INDICATIVO_PAIS) ? limpio : INDICATIVO_PAIS + limpio;
  const texto = mensaje ? '?text=' + encodeURIComponent(mensaje) : '';
  return 'https://wa.me/' + numero + texto;
}

/** ¿El texto es un enlace? */
export function esEnlace(texto: string | null | undefined): boolean {
  return /^https?:\/\//i.test(String(texto || '').trim());
}

/** País que se agrega al destino escrito para que Google Maps no se vaya a otro lado. */
export const PAIS_MAPA = 'Colombia';

/**
 * Destino que la central usa casi siempre: el barrio La Nueva Jerusalén.
 * El campo se puede editar; esto solo evita volver a escribirlo cada vez.
 */
export const DESTINO_POR_DEFECTO = 'La Nueva Jerusalén';

/**
 * Nombres que, si ya vienen escritos en el destino, hacen innecesario el sufijo
 * (para no escribir "…, Bogotá, Colombia" ni "…, Colombia, Colombia").
 */
const MENCIONES_MAPA = [
  'colombia',
  'bogota',
  'medellin',
  'cali',
  'barranquilla',
  'cartagena',
  'cucuta',
  'bucaramanga',
  'pereira',
  'santa marta',
  'ibague',
  'villavicencio',
  'manizales',
  'pasto',
  'neiva',
  'armenia',
  'monteria',
  'valledupar',
  'sincelejo',
  'tunja',
  'popayan',
  'riohacha',
  'quibdo',
  'florencia',
  'yopal',
  'soacha',
  'bello',
  'envigado',
  'itagui',
  'palmira',
  'buenaventura',
  'soledad',
];

/** Minúsculas y sin tildes, para comparar sin depender de cómo se escriba. */
function normalizarTexto(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** ¿El destino ya dice la ciudad o el país? */
function yaTieneContexto(destino: string): boolean {
  const n = normalizarTexto(destino);
  return MENCIONES_MAPA.some((mencion) => new RegExp('(^|[^a-z])' + mencion + '($|[^a-z])').test(n));
}

/**
 * Texto que se manda a Google Maps: al destino escrito se le agrega el país
 * si no lo menciona, para que "Barrio París" no acabe en otro continente.
 */
export function destinoParaMapa(destino: string | null | undefined): string {
  const d = String(destino || '').replace(/\s+/g, ' ').trim();
  if (!d) return '';
  return yaTieneContexto(d) ? d : d + ', ' + PAIS_MAPA;
}

/** Enlace de Google Maps para el destino (link o dirección escrita). */
export function urlMapa(destino: string | null | undefined): string {
  const d = String(destino || '').trim();
  if (!d) return '';
  if (esEnlace(d)) return d;
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(destinoParaMapa(d));
}

/** 20000 → "$ 20.000" (formato de dinero colombiano). */
export function dinero(valor: number | string | null | undefined): string {
  const n = Math.round(Number(valor) || 0);
  return '$ ' + n.toLocaleString('es-CO');
}

/** Texto amable de cada estado del viaje para la interfaz. */
export function etiquetaEstado(estado: string | null | undefined): string {
  const e = String(estado || '').toLowerCase();
  if (e === 'entregado') return 'Finalizado';
  if (e === 'pendiente') return 'En espera';
  if (e === 'en_ruta') return 'En ruta';
  if (e === 'cancelado') return 'Cancelado';
  return e || '—';
}

/** "Normal (2 pasajeros)" / "Expreso" / "Normal" según la carrera. */
export function viajeTexto(p: {
  tipoViaje?: string | null;
  pasajeros?: number | string | null;
} | null | undefined): string {
  if (!p) return '';
  const tipo = String(p.tipoViaje || '').toLowerCase().trim();
  const pasajeros = Math.round(Number(p.pasajeros) || 0);
  if (tipo === 'expreso') return 'Expreso';
  if (tipo === 'normal') {
    if (pasajeros > 0) {
      return `Normal (${pasajeros} pasajero${pasajeros === 1 ? '' : 's'})`;
    }
    return 'Normal';
  }
  return pasajeros > 0 ? `Normal (${pasajeros} pasajeros)` : '';
}

export function vehiculoTexto(t: {
  tipoVehiculo?: string | null;
  marca?: string | null;
  modelo?: string | null;
  placa?: string | null;
} | null | undefined): string {
  if (!t) return '';
  const tipo = String(t.tipoVehiculo || '').toLowerCase().trim();
  const etiquetas: Record<string, string> = {
    moto: 'Moto',
    motocarro: 'Motocarro',
    carro: 'Carro',
    otro: 'Otro',
  };
  const partes: string[] = [];
  if (etiquetas[tipo]) partes.push(etiquetas[tipo]);
  const marca = String(t.marca || '').trim();
  if (marca) partes.push(marca);
  const modelo = String(t.modelo || '').trim();
  if (modelo) partes.push(modelo);
  const base = partes.join(' ');
  const placa = String(t.placa || '').trim().toUpperCase();
  if (!placa) return base;
  return base ? base + ' · ' + placa : placa;
}

/** "esperando hace 12 min" / "recién entró a la fila". */
export function esperaTexto(minutos: number): string {
  if (minutos <= 0) return 'recién entró a la fila';
  if (minutos === 1) return 'esperando hace 1 min';
  return 'esperando hace ' + minutos + ' min';
}

/** Texto del tiempo restante de una carrera. */
export function tiempoRestanteTexto(
  transcurridos: number,
  estimado: number,
): { texto: string; atrasado: boolean; porVencer: boolean } {
  const diferencia = estimado - transcurridos;
  if (diferencia >= 0) {
    return {
      texto: 'Te quedan ' + diferencia + ' min',
      atrasado: false,
      porVencer: diferencia <= Math.max(3, Math.round(estimado * 0.2)),
    };
  }
  return { texto: 'Atrasado ' + Math.abs(diferencia) + ' min', atrasado: true, porVencer: true };
}

/** Porcentaje (0-100+) de avance de una carrera. */
export function avancePorcentaje(transcurridos: number, estimado: number): number {
  if (!estimado || estimado <= 0) return 0;
  return Math.round((transcurridos / estimado) * 100);
}

/** Iniciales para el avatar de texto: "Juan Pérez" → "JP". */
export function iniciales(nombre: string | null | undefined): string {
  const partes = String(nombre || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!partes.length) return '·';
  if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
  return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
}

/** "3 entregas" / "1 entrega". */
export function plural(cantidad: number, singular: string, plural_: string): string {
  return cantidad === 1 ? cantidad + ' ' + singular : cantidad + ' ' + plural_;
}

/** Porcentaje entero seguro. */
export function porcentaje(parte: number, total: number): number {
  if (!total) return 0;
  return Math.round((parte / total) * 100);
}

/** Recorta un texto largo para listados. */
export function recortar(texto: string | null | undefined, maximo = 60): string {
  const t = String(texto || '').trim();
  if (t.length <= maximo) return t;
  return t.slice(0, maximo - 1) + '…';
}
