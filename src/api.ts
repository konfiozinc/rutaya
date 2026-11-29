/**
 * RutaYa · ÚNICO punto de contacto con el backend de Google Apps Script.
 * Ningún componente hace fetch: todo pasa por aquí.
 *
 * PEGA AQUÍ la URL de tu aplicación web (termina en /exec).
 */
import type {
  EstadoTransportista,
  ListaRespuesta,
  MiPanel,
  OpcionLista,
  Pedido,
  PuntoDespacho,
  RegistroNuevo,
  RespuestaCancelar,
  RespuestaEntregado,
  RespuestaEstoyLibre,
  RespuestaPedidoAsignado,
  RespuestaPin,
  Rol,
  Sesion,
  Transportista,
  Usuario,
} from './tipos';

export const API_URL = 'https://script.google.com/macros/s/AKfycbyme0xtO6kgLj92nD9JYvdKEjdgxiWHbJMfBW77BIKbrpj6AIxVdOxbgH2HlzO_CVeecA/exec';

const TOKEN_KEY = 'rutaya_token';
const ESPERA_REINTENTO_BUSY = 1000;

export class ApiError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY) || '';

export const setToken = (t: string) =>
  t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY);

function servidorConfigurado(): boolean {
  return !!API_URL && API_URL.indexOf('PEGA_AQUI') === -1 && /^https?:\/\//i.test(API_URL);
}

/** Una sola petición al backend, sin reintentos. */
async function unaVez<T>(action: string, params: Record<string, any>): Promise<T> {
  if (!servidorConfigurado()) {
    throw new ApiError(
      'Falta la dirección del servidor. Abre src/api.ts y pega tu URL /exec del backend.',
      'SIN_CONFIGURAR',
    );
  }

  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, token: getToken() || undefined, ...params }),
      redirect: 'follow',
    });
  } catch (problema) {
    throw new ApiError('No hay conexión con el servidor. Revisa tu internet e inténtalo otra vez.', 'SIN_RED');
  }

  let json: any = null;
  try {
    json = await res.json();
  } catch (problema) {
    throw new ApiError('El servidor respondió algo que no entendemos. Inténtalo de nuevo.', 'ERROR');
  }

  if (!json || json.ok !== true) {
    const code: string = (json && json.code) || 'ERROR';
    if (code === 'AUTH') {
      setToken('');
      window.dispatchEvent(new Event('auth:logout'));
    }
    throw new ApiError((json && json.error) || 'Error desconocido', code);
  }

  return json.data as T;
}

/**
 * Ejecuta una acción del contrato. Si el backend responde BUSY
 * (ocupado), reintenta UNA sola vez después de 1 segundo.
 */
export async function api<T = any>(action: string, params: Record<string, any> = {}): Promise<T> {
  try {
    return await unaVez<T>(action, params);
  } catch (problema) {
    if (problema instanceof ApiError && problema.code === 'BUSY') {
      await new Promise((listo) => setTimeout(listo, ESPERA_REINTENTO_BUSY));
      return await unaVez<T>(action, params);
    }
    throw problema;
  }
}

/** Lote: cada operación puede fallar por su cuenta. Nunca falla el lote entero. */
export const batch = (ops: Array<Record<string, any>>) =>
  api<Array<{ ok: boolean; data?: any; error?: string; code?: string }>>('batch', { ops });

/* ------------------------------------------------------------------ */
/* Acceso con PIN                                                      */
/* ------------------------------------------------------------------ */

export const requestPin = (email: string, registro?: RegistroNuevo) =>
  api<RespuestaPin>('requestPin', registro ? { email, registro } : { email });

export const loginPin = (email: string, pin: string) => api<Sesion>('loginPin', { email, pin });

export const logout = () => api<{ ok: boolean }>('logout');

export const me = () => api<Usuario>('me');

/* ------------------------------------------------------------------ */
/* Cuentas (solo admin)                                                */
/* ------------------------------------------------------------------ */

export const users = () => api<Usuario[]>('users');

export const createUser = (p: { email: string; nombre: string; rol: Rol }) =>
  api<Usuario>('createUser', { ...p, password: uuid() });

export const updateUser = (
  id: string,
  data: { nombre?: string; rol?: Rol; activo?: boolean },
) => api<Usuario>('updateUser', { id, data });

export const deleteUser = (id: string) => api<{ id: string }>('deleteUser', { id });

/* ------------------------------------------------------------------ */
/* Tablas                                                              */
/* ------------------------------------------------------------------ */

export const list = <T = any>(table: string, opciones: OpcionLista = {}) =>
  api<ListaRespuesta<T>>('list', { table, ...opciones });

export const get = <T = any>(table: string, id: string) => api<T>('get', { table, id });

export const create = <T = any>(table: string, data: Record<string, any>) =>
  api<T>('create', { table, data });

export const update = <T = any>(table: string, id: string, data: Record<string, any>) =>
  api<T>('update', { table, id, data });

export const remove = (table: string, id: string) => api<{ id: string }>('delete', { table, id });

/* ------------------------------------------------------------------ */
/* Acciones propias de RutaYa                                          */
/* ------------------------------------------------------------------ */

export const miPanel = () => api<MiPanel>('miPanel');

/**
 * Entrar a la fila. La ubicación GPS es obligatoria: el backend mide la
 * distancia al punto de despacho y rechaza el turno si está a más de 250 m.
 */
export const estoyLibre = (ubicacion: { lat: number; lng: number }) =>
  api<RespuestaEstoyLibre>('estoyLibre', ubicacion);

/** Punto de despacho vigente (Panadería Cabañas) y su radio de turno. */
export const puntoDespacho = () =>
  api<{ punto: PuntoDespacho; radioTurno: number }>('puntoDespacho');

/** El administrador fija el punto con las coordenadas de su propio teléfono. */
export const fijarPunto = (p: {
  lat: number;
  lng: number;
  radioMetros?: number;
  nombre?: string;
  direccion?: string;
}) => api<{ punto: PuntoDespacho; fijadoEn: string; por: string }>('fijarPunto', p);

/** Vuelve a las coordenadas de referencia del código. */
export const restablecerPunto = () =>
  api<{ punto: PuntoDespacho; restablecidoEn: string }>('restablecerPunto');

/** Estructura de tarifas vigente: el viaje normal se cobra por pasajero. */
export const tarifa = () =>
  api<{
    tarifaNormalPasajero: number;
    tarifaPorDefecto?: number;
    tarifaNormalPorDefecto?: number;
    tiposViaje?: string[];
    pasajerosMax?: number;
  }>('tarifa');

/** El administrador cambia el precio por pasajero del viaje normal; 0 lo deja en 3000. */
export const fijarTarifa = (valor: number | null) =>
  api<{
    tarifaNormalPasajero: number;
    tarifaPorDefecto?: number;
    modo: 'fija' | 'estandar';
    mensaje: string;
    fijadaEn?: string;
    por?: string;
  }>('fijarTarifa', { valor: valor === null ? '' : valor });

export const noDisponible = () => api<{ transportista: Transportista }>('noDisponible');

export const entregado = (opciones: { libre?: boolean; transportistaId?: string } = {}) =>
  api<RespuestaEntregado>('entregado', opciones);

export const crearPedido = (p: {
  cliente: string;
  destino: string;
  tiempoEstimado: number;
  valor?: number;
  metodoPago?: string;
  tipoViaje?: string;
  pasajeros?: number;
  notas?: string;
  clienteTelefono?: string;
  transportistaId?: string;
}) => api<RespuestaPedidoAsignado>('crearPedido', p);

export const designar = (pedidoId: string, transportistaId: string) =>
  api<RespuestaPedidoAsignado>('designar', { pedidoId, transportistaId });

export const cancelarPedido = (pedidoId: string, motivo?: string) =>
  api<RespuestaCancelar>('cancelarPedido', motivo ? { pedidoId, motivo } : { pedidoId });

export const cambiarEstado = (transportistaId: string, estado: EstadoTransportista) =>
  api<{ transportista: Transportista }>('cambiarEstado', { transportistaId, estado });

export const crearTransportista = (p: {
  nombre: string;
  ci: string;
  telefono: string;
  email: string;
  tipoVehiculo: string;
  placa: string;
  marca: string;
  color: string;
  modelo: string;
}) => api<{ usuario: Usuario; transportista: Transportista }>('crearTransportista', p);

/** Diagnóstico del push (solo admin): manda un aviso de prueba a los tokens guardados. */
export const probarPush = () =>
  api<{
    total: number;
    conToken: number;
    accesoFcm: boolean;
    enviados: number;
    detalle: Array<{ nombre: string; enviado: boolean }>;
    mensaje: string;
  }>('probarPush');

/* ------------------------------------------------------------------ */
/* Ayudas                                                              */
/* ------------------------------------------------------------------ */

/** Contraseña interna aleatoria: en RutaYa se entra con PIN, no con contraseña. */
function uuid(): string {
  const cripto: any = typeof crypto !== 'undefined' ? crypto : null;
  if (cripto && typeof cripto.randomUUID === 'function') {
    return cripto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Texto amable para cada código de error del contrato. */
export function mensajeDeError(problema: unknown): string {
  if (problema instanceof ApiError) {
    switch (problema.code) {
      case 'AUTH':
        return 'Tu sesión venció. Vuelve a entrar con tu PIN.';
      case 'AUTH_FAILED':
        return 'PIN incorrecto o vencido';
      case 'RATE_LIMIT':
        return 'Demasiados intentos, espera 10 minutos';
      case 'BUSY':
        return 'El sistema está ocupado. Inténtalo otra vez en un segundo.';
      case 'TOO_LARGE':
        return 'El contenido es demasiado grande. Acórtalo y vuelve a intentarlo.';
      case 'BAD_REQUEST':
        return problema.message || 'Faltan datos o están mal escritos.';
      case 'CONFLICT':
        return problema.message || 'Alguien se adelantó. Actualizamos los datos.';
      default:
        return problema.message || 'No se pudo completar la operación.';
    }
  }
  if (problema instanceof Error) return problema.message;
  return 'No se pudo completar la operación.';
}

/** ¿Vale la pena volver a intentar? (red o servidor ocupado) */
export function esReintentable(problema: unknown): boolean {
  return problema instanceof ApiError && (problema.code === 'BUSY' || problema.code === 'SIN_RED');
}
