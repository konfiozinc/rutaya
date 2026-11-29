/**
 * RutaYa · tipos del contrato del backend.
 * Nada de aquí inventa campos: son exactamente los que devuelve Google Apps Script.
 */

export type Rol = 'admin' | 'operador' | 'usuario';

export type EstadoTransportista = 'libre' | 'en_ruta' | 'no_disponible';

/** Vehículos que despacha el negocio. */
export type TipoVehiculo = 'moto' | 'motocarro' | 'carro' | 'otro';

/**
 * Tipo de viaje:
 * - `normal`: el valor se calcula solo (precio por pasajero × pasajeros).
 * - `expreso`: el operador escribe el valor (depende de la distancia).
 */
export type TipoViaje = 'normal' | 'expreso';

export type EstadoPedido = 'pendiente' | 'en_ruta' | 'entregado' | 'cancelado';

/** Columnas de sistema que agrega el backend a todo registro. */
export interface Registro {
  id: string;
  creadoEn: string;
  actualizadoEn: string;
  creadoPor: string;
}

export interface Transportista extends Registro {
  usuarioId: string;
  nombre: string;
  ci: string;
  telefono: string;
  email: string;
  estado: EstadoTransportista;
  /** ISO en UTC, o vacío si no está en la fila. */
  enColaDesde: string;
  pedidoActualId: string;
  activo: boolean | string | number;
  entregasTotal: number | string;
  ultimaEntregaEn: string;
  /** Vehículo con el que hace los viajes. */
  tipoVehiculo?: TipoVehiculo | string;
  placa?: string;
  marca?: string;
  color?: string;
  modelo?: string;
}

export interface Pedido extends Registro {
  numero: number | string;
  cliente: string;
  /** Teléfono del cliente (opcional). Se usa para el botón de WhatsApp. */
  clienteTelefono: string;
  destino: string;
  tiempoEstimado: number | string;
  /** Dinero a cobrar por el pedido (domicilio o producto). */
  valor: number | string;
  /** 'efectivo' | 'transferencia'. */
  metodoPago: string;
  /** `normal` (valor automático) o `expreso` (valor escrito por el operador). */
  tipoViaje?: TipoViaje | string;
  /** Pasajeros del viaje normal; vacío en los expresos. */
  pasajeros?: number | string;
  notas: string;
  estado: EstadoPedido;
  transportistaId: string;
  transportistaNombre: string;
  /** ISO en UTC. */
  designadoEn: string;
  designadoPor: string;
  /** ISO en UTC. */
  entregadoEn: string;
  minutosReales: number | string;
  /** ISO en UTC que tenía el transportista cuando se le designó. */
  colaAnterior: string;
}

export interface Usuario {
  id: string;
  email: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  creadoEn: string;
}

export interface Sesion {
  token: string;
  usuario: Usuario;
  expira: string;
}

export interface RespuestaPin {
  enviado: boolean;
  primeraVez: boolean;
  nuevo: boolean;
}

/** Datos que se piden al registrarse como transportista. */
export interface RegistroNuevo {
  nombre: string;
  ci: string;
  telefono: string;
  tipoVehiculo: TipoVehiculo | string;
  placa: string;
  marca: string;
  color: string;
  modelo: string;
}

export interface ListaRespuesta<T> {
  items: T[];
  total: number;
}

export interface OpcionLista {
  filter?: Record<string, any>;
  search?: string;
  sort?: string;
  desc?: boolean;
  limit?: number;
  offset?: number;
  fields?: string;
}

/** Lo que devuelve miPanel() al transportista. */
export interface MiPanel {
  transportista: Transportista;
  /** 1 = el siguiente de la fila; null si no está libre. */
  posicion: number | null;
  enCola: number;
  pedidoActual: Pedido | null;
  hoy: { entregas: number; minutos: number };
  historial: Pedido[];
}

/** Punto de despacho: el sitio fijo desde donde salen los viajes. */
export interface PuntoDespacho {
  nombre: string;
  direccion: string;
  lat: number;
  lng: number;
  /** Radio en metros dentro del cual se permite hacer turno. */
  radioMetros: number;
  /** Si es false, el turno no exige estar en el punto. */
  activa: boolean;
  /** true si las coordenadas las fijó el administrador desde su teléfono. */
  exacto: boolean;
}

export interface RespuestaEstoyLibre {
  transportista: Transportista;
  posicion: number | null;
  enCola: number;
  /** Punto de despacho vigente cuando se pidió el turno. */
  punto?: PuntoDespacho;
  /** Metros medidos entre el transportista y el punto (null si no aplica). */
  distancia?: number | null;
  /** false cuando la geocerca está desactivada. */
  geocercaActiva?: boolean;
}

export interface RespuestaEntregado {
  transportista: Transportista;
  pedido: Pedido | null;
  posicion: number | null;
}

export interface RespuestaPedidoAsignado {
  pedido: Pedido;
  transportista: Transportista | null;
  correoEnviado: boolean;
}

export interface RespuestaCancelar {
  pedido: Pedido;
  transportista: Transportista | null;
}

/** Resultado individual de una operación dentro de un lote. */
export interface ResultadoLote<T = any> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}

/** Códigos de error del contrato. */
export type CodigoError =
  | 'AUTH'
  | 'AUTH_FAILED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'BAD_REQUEST'
  | 'INVALID'
  | 'TOO_LARGE'
  | 'RATE_LIMIT'
  | 'BUSY'
  | 'ERROR';
