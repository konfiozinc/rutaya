/**
 * RutaYa · panel de despacho (admin y operador). Pantalla principal.
 * Izquierda: nueva carrera. Derecha: fila de libres, en espera y ocupados.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Clock,
  Link2,
  MapPin,
  Send,
  Truck,
  X,
} from 'lucide-react';
import {
  ApiError,
  batch,
  cancelarPedido,
  cambiarEstado,
  crearPedido,
  designar,
  entregado,
  mensajeDeError,
  tarifa as leerTarifa,
} from '../api';
import type {
  ListaRespuesta,
  OpcionLista,
  Pedido,
  ResultadoLote,
  TipoViaje,
  Transportista,
} from '../tipos';
import { claveLista, guardarCache, leerCache } from '../store';
import { avisar } from '../components/Aviso';
import FilaLibres from '../components/FilaLibres';
import TarjetaTransportista from '../components/TarjetaTransportista';
import {
  destinoParaMapa,
  enlaceWhatsApp,
  minutosTexto,
  numeroPedido,
  urlMapa,
  dinero,
  DESTINO_POR_DEFECTO,
} from '../utils/formato';
import { minutosDesde } from '../utils/fechas';
import { useRefrescoVivo } from '../utils/useRefrescoVivo';

const OPTS_TRANSPORTISTAS: OpcionLista = { sort: 'nombre', limit: 500 };
const OPTS_PEDIDOS: OpcionLista = { sort: 'numero', desc: true, limit: 300 };
const CLAVE_TRANSPORTISTAS = claveLista('transportistas', OPTS_TRANSPORTISTAS);
const CLAVE_PEDIDOS = claveLista('pedidos', OPTS_PEDIDOS);

const TIEMPOS_RAPIDOS = [15, 20, 30, 45, 60];

/** Se recuerda el precio por pasajero para que el formulario abra con el valor puesto. */
const CLAVE_TARIFA = 'tarifa-por-defecto';

/** Precio por pasajero del viaje normal si el servidor aún no responde. */
const TARIFA_NORMAL = 3000;

/** Pasajeros que admite un viaje normal. */
const PASAJEROS_MAX = 20;

function estaActivo(valor: boolean | string | number): boolean {
  if (valor === true || valor === 1) return true;
  if (valor === false || valor === 0) return false;
  const t = String(valor).trim().toLowerCase();
  return t !== '' && t !== 'false' && t !== 'no' && t !== '0';
}

export default function PanelPedidos() {
  const guardadoT = leerCache<ListaRespuesta<Transportista>>(CLAVE_TRANSPORTISTAS);
  const guardadoP = leerCache<ListaRespuesta<Pedido>>(CLAVE_PEDIDOS);

  const [transportistas, setTransportistas] = useState<Transportista[]>(guardadoT?.items || []);
  const [pedidos, setPedidos] = useState<Pedido[]>(guardadoP?.items || []);

  const [cliente, setCliente] = useState('');
  const [telefonoCliente, setTelefonoCliente] = useState('');
  const [destino, setDestino] = useState(DESTINO_POR_DEFECTO);
  const [tiempo, setTiempo] = useState(30);
  /** Precio por pasajero del viaje normal (lo fija el dueño; por defecto 3000). */
  const [baseNormal, setBaseNormal] = useState<number>(() => leerCache<number>(CLAVE_TARIFA) || TARIFA_NORMAL);
  const [tipoViaje, setTipoViaje] = useState<TipoViaje>('normal');
  const [pasajeros, setPasajeros] = useState(1);
  /** Solo se usa en el viaje expreso: en el normal el valor lo pone el sistema. */
  const [valor, setValor] = useState('');
  const [metodoPago, setMetodoPago] = useState('efectivo');
  const [notas, setNotas] = useState('');
  const [verNotas, setVerNotas] = useState(false);
  const [errorForm, setErrorForm] = useState('');

  const [designandoId, setDesignandoId] = useState<string | null>(null);
  const [guardandoPendiente, setGuardandoPendiente] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const [pendientePara, setPendientePara] = useState<Pedido | null>(null);
  const [cancelando, setCancelando] = useState<Pedido | null>(null);
  const [motivo, setMotivo] = useState('');

  const refCliente = useRef<HTMLInputElement | null>(null);
  const formulario = useRef<HTMLFormElement | null>(null);

  /* ---------------- Datos derivados ---------------- */

  const libres = useMemo(
    () =>
      transportistas
        .filter((t) => estaActivo(t.activo) && t.estado === 'libre')
        .sort((a, b) => String(a.enColaDesde || '').localeCompare(String(b.enColaDesde || ''))),
    [transportistas],
  );

  const enRuta = useMemo(
    () => transportistas.filter((t) => estaActivo(t.activo) && t.estado === 'en_ruta'),
    [transportistas],
  );

  const noDisponibles = useMemo(
    () => transportistas.filter((t) => estaActivo(t.activo) && t.estado === 'no_disponible'),
    [transportistas],
  );

  const pendientes = useMemo(
    () =>
      pedidos
        .filter((p) => p.estado === 'pendiente')
        .sort((a, b) => Number(a.numero) - Number(b.numero)),
    [pedidos],
  );

  const siguienteNumero = useMemo(() => {
    let maximo = 0;
    pedidos.forEach((p) => {
      const n = Number(p.numero);
      if (isFinite(n) && n > maximo) maximo = n;
    });
    return maximo + 1;
  }, [pedidos]);

  const pedidoDe = useCallback(
    (id: string) => pedidos.find((p) => p.id === id) || null,
    [pedidos],
  );

  /* ---------------- Refresco en vivo ---------------- */

  const consultar = useCallback(async () => {
    const [resT, resP] = await batch([
      { action: 'list', table: 'transportistas', ...OPTS_TRANSPORTISTAS },
      { action: 'list', table: 'pedidos', ...OPTS_PEDIDOS },
    ]);

    const listaT = resT as ResultadoLote<ListaRespuesta<Transportista>>;
    const listaP = resP as ResultadoLote<ListaRespuesta<Pedido>>;

    if (listaT.ok && listaT.data) {
      setTransportistas((listaT.data.items || []).filter(Boolean));
      guardarCache(CLAVE_TRANSPORTISTAS, listaT.data);
    }
    if (listaP.ok && listaP.data) {
      setPedidos((listaP.data.items || []).filter(Boolean));
      guardarCache(CLAVE_PEDIDOS, listaP.data);
    }
    if (!listaT.ok && !listaP.ok) {
      throw new Error('No se pudieron cargar los datos');
    }
  }, []);

  const { refrescar } = useRefrescoVivo(consultar, 8000);

  /* Precio por pasajero del viaje normal: si el dueño lo cambió, manda el servidor. */
  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const datos = await leerTarifa();
        if (!vigente) return;
        const base = Number(datos.tarifaNormalPasajero || datos.tarifaPorDefecto || TARIFA_NORMAL);
        if (base > 0) {
          setBaseNormal(base);
          guardarCache(CLAVE_TARIFA, base);
        }
      } catch (problema) {
        // con el valor por defecto el formulario sigue funcionando
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  /* ---------------- Formulario ---------------- */

  /** El teléfono del cliente es obligatorio: se exigen al menos 7 dígitos. */
  const digitosTelefono = telefonoCliente.replace(/\D/g, '').length;
  const telefonoValido = digitosTelefono >= 7;

  /** Valor escrito a mano: se ignoran puntos, comas y símbolos de moneda. */
  const valorNumerico = Math.max(0, Number(String(valor).replace(/\D/g, '')) || 0);

  /** En el viaje normal el valor lo pone el sistema: precio por pasajero × pasajeros. */
  const valorNormal = baseNormal * pasajeros;
  const esNormal = tipoViaje === 'normal';
  const valorACobrar = esNormal ? valorNormal : valorNumerico;

  const formularioValido =
    cliente.trim().length > 0 &&
    telefonoValido &&
    destino.trim().length > 0 &&
    Number(tiempo) > 0 &&
    (esNormal ? pasajeros >= 1 : valorNumerico > 0);

  const destinoEsEnlace = /^https?:\/\//i.test(destino.trim());

  function limpiarFormulario() {
    setCliente('');
    setTelefonoCliente('');
    setDestino(DESTINO_POR_DEFECTO);
    setTiempo(30);
    setTipoViaje('normal');
    setPasajeros(1);
    setValor('');
    setMetodoPago('efectivo');
    setNotas('');
    setVerNotas(false);
    setErrorForm('');
    window.setTimeout(() => refCliente.current?.focus(), 60);
  }

  async function guardarPedido(transportista?: Transportista) {
    if (!formularioValido) {
      if (!telefonoValido) {
        setErrorForm('El teléfono del pasajero es obligatorio: escribe al menos 7 dígitos.');
      } else if (!esNormal && valorNumerico <= 0) {
        setErrorForm('Escribe el valor del viaje expreso.');
      } else {
        setErrorForm('Faltan datos obligatorios: pasajero, destino y un tiempo mayor que cero.');
      }
      return;
    }
    setErrorForm('');

    if (transportista) setDesignandoId(transportista.id);
    else setGuardandoPendiente(true);
    setOcupado(true);

    try {
      const respuesta = await crearPedido({
        cliente: cliente.trim(),
        clienteTelefono: telefonoCliente.trim() || undefined,
        destino: destino.trim(),
        tiempoEstimado: Number(tiempo),
        valor: valorACobrar,
        metodoPago: metodoPago,
        tipoViaje: tipoViaje,
        pasajeros: esNormal ? pasajeros : undefined,
        notas: notas.trim() || undefined,
        transportistaId: transportista?.id,
      });

      if (transportista) {
        avisar(
          `Carrera ${numeroPedido(respuesta.pedido.numero)} despachada a ${transportista.nombre} · ${
            respuesta.correoEnviado ? 'correo enviado ✓' : '⚠ no se pudo enviar el correo'
          }`,
          respuesta.correoEnviado ? 'ok' : 'info',
        );
      } else {
        avisar(`Carrera ${numeroPedido(respuesta.pedido.numero)} guardada en espera`, 'ok');
      }

      limpiarFormulario();
      await refrescar();
    } catch (problema) {
      const mensaje = mensajeDeError(problema);
      setErrorForm(mensaje);
      avisar(mensaje, 'error');
      if (problema instanceof ApiError && problema.code === 'CONFLICT') {
        // La fila cambió: refrescamos, pero NO borramos lo escrito.
        await refrescar();
      }
    } finally {
      setDesignandoId(null);
      setGuardandoPendiente(false);
      setOcupado(false);
    }
  }

  /* Atajo Ctrl + Enter → despachar al siguiente. */
  useEffect(() => {
    const atajo = (evento: KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key === 'Enter') {
        evento.preventDefault();
        if (libres.length && formularioValido && !ocupado) {
          void guardarPedido(libres[0]);
        }
      }
    };
    window.addEventListener('keydown', atajo);
    return () => window.removeEventListener('keydown', atajo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libres, formularioValido, ocupado, cliente, destino, tiempo, notas]);

  /* ---------------- Acciones de la fila ---------------- */

  async function designarPendiente(pedido: Pedido, transportista: Transportista) {
    setOcupado(true);
    setDesignandoId(transportista.id);
    try {
      const respuesta = await designar(pedido.id, transportista.id);
      avisar(
        `Carrera ${numeroPedido(respuesta.pedido.numero)} despachada a ${transportista.nombre} · ${
          respuesta.correoEnviado ? 'correo enviado ✓' : '⚠ no se pudo enviar el correo'
        }`,
        respuesta.correoEnviado ? 'ok' : 'info',
      );
      setPendientePara(null);
      await refrescar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
      if (problema instanceof ApiError && problema.code === 'CONFLICT') await refrescar();
    } finally {
      setOcupado(false);
      setDesignandoId(null);
    }
  }

  async function confirmarCancelacion() {
    if (!cancelando) return;
    setOcupado(true);
    try {
      const respuesta = await cancelarPedido(cancelando.id, motivo.trim() || undefined);
      avisar(`Carrera ${numeroPedido(respuesta.pedido.numero)} cancelada`, 'ok');
      setCancelando(null);
      setMotivo('');
      await refrescar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  async function marcarEntregado(transportista: Transportista) {
    setOcupado(true);
    try {
      const respuesta = await entregado({ transportistaId: transportista.id });
      avisar(
        `Viaje finalizado${respuesta.pedido ? ' de la carrera ' + numeroPedido(respuesta.pedido.numero) : ''}`,
        'ok',
      );
      await refrescar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  async function ponerLibre(transportista: Transportista) {
    setOcupado(true);
    try {
      await cambiarEstado(transportista.id, 'libre');
      avisar(`${transportista.nombre} quedó libre al final de la fila`, 'ok');
      await refrescar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  /* ---------------- Render ---------------- */

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
      {/* ---------- Columna izquierda: nueva carrera ---------- */}
      <section className="order-1">
        <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-titulo text-xl font-extrabold">Nueva carrera</h2>
            <div className="text-right">
              <p className="tnum font-titulo text-2xl font-extrabold text-primario">
                {numeroPedido(siguienteNumero)}
              </p>
              <p className="text-[11px] text-secundario">se asigna al guardar</p>
            </div>
          </div>

          <form
            ref={formulario}
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (libres.length) void guardarPedido(libres[0]);
              else void guardarPedido();
            }}
          >
            <div>
              <label htmlFor="cliente" className="text-sm font-semibold text-tinta">
                Pasajero
              </label>
              <input
                id="cliente"
                ref={refCliente}
                autoFocus
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                placeholder="Nombre del pasajero"
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              />
            </div>

            <div>
              <label htmlFor="telefonoCliente" className="text-sm font-semibold text-tinta">
                Teléfono del pasajero <span className="text-ruta" aria-hidden="true">*</span>
              </label>
              <input
                id="telefonoCliente"
                value={telefonoCliente}
                onChange={(e) => setTelefonoCliente(e.target.value)}
                inputMode="tel"
                autoComplete="off"
                required
                aria-required="true"
                placeholder="300 123 4567"
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              />
              <p className="mt-1 text-xs text-secundario">
                Hace falta para avisarle al pasajero por WhatsApp.
              </p>
            </div>

            <div>
              <label htmlFor="destino" className="text-sm font-semibold text-tinta">
                Destino <span className="text-ruta" aria-hidden="true">*</span>
              </label>
              <textarea
                id="destino"
                value={destino}
                onChange={(e) => setDestino(e.target.value)}
                rows={2}
                required
                aria-required="true"
                placeholder={DESTINO_POR_DEFECTO}
                aria-describedby="destino-ayuda"
                className="mt-1 w-full resize-none rounded-boton border border-borde bg-white px-3 py-2 text-base outline-none focus:border-primario"
              />

              <p id="destino-ayuda" className="mt-1 text-xs text-secundario">
                Ya viene «{DESTINO_POR_DEFECTO}», que es el viaje de siempre. Cámbialo si el
                pasajero va a otro lado, o pega el link de Google Maps.
              </p>

              {destinoEsEnlace && (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-semibold text-primario">
                    <Link2 className="h-3.5 w-3.5" />
                    Link de mapa
                  </span>
                  <a
                    href={urlMapa(destino)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-libre underline"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Probar enlace
                  </a>
                </div>
              )}

              {!destinoEsEnlace && destino.trim() !== '' && (
                <p className="mt-1 flex items-start gap-1 text-xs text-secundario">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Se buscará en el mapa: <span className="font-semibold text-tinta">«{destinoParaMapa(destino)}»</span>
                  </span>
                </p>
              )}
            </div>

            <div>
              <span className="text-sm font-semibold text-tinta">Tiempo estimado</span>
              <div className="mt-1 flex flex-wrap gap-2">
                {TIEMPOS_RAPIDOS.map((valor) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setTiempo(valor)}
                    className={`tnum min-h-[48px] min-w-[64px] rounded-boton border px-3 text-base font-bold transition-colors ${
                      Number(tiempo) === valor
                        ? 'border-primario bg-primario text-white'
                        : 'border-borde bg-white text-tinta hover:border-primario/50'
                    }`}
                  >
                    {valor}
                  </button>
                ))}
                <div className="flex min-h-[48px] items-center gap-2 rounded-boton border border-borde bg-white px-3">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={Number.isFinite(tiempo) ? tiempo : ''}
                    onChange={(e) => setTiempo(Number(e.target.value))}
                    aria-label="Minutos estimados"
                    className="tnum w-16 bg-transparent text-base font-bold outline-none"
                  />
                  <span className="text-sm text-secundario">min</span>
                </div>
              </div>
            </div>

            {/* Tipo de viaje y cobro */}
            <div className="rounded-boton border border-borde bg-lienzo p-3">
              <span className="text-sm font-semibold text-tinta">Tipo de viaje</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {[
                  { id: 'normal' as TipoViaje, etiqueta: 'Normal', ayuda: 'Ruta fija' },
                  { id: 'expreso' as TipoViaje, etiqueta: 'Expreso', ayuda: 'Valor a mano' },
                ].map((opcion) => (
                  <button
                    key={opcion.id}
                    type="button"
                    onClick={() => setTipoViaje(opcion.id)}
                    aria-pressed={tipoViaje === opcion.id}
                    className={`flex min-h-[56px] flex-col items-center justify-center rounded-boton border text-sm font-extrabold transition-colors ${
                      tipoViaje === opcion.id
                        ? 'border-primario bg-primario text-white'
                        : 'border-borde bg-white text-tinta hover:border-primario/50'
                    }`}
                  >
                    {opcion.etiqueta}
                    <span
                      className={`text-[11px] font-semibold ${
                        tipoViaje === opcion.id ? 'text-white/80' : 'text-secundario'
                      }`}
                    >
                      {opcion.ayuda}
                    </span>
                  </button>
                ))}
              </div>

              {esNormal && (
                <div className="mt-3">
                  <span className="text-sm font-semibold text-tinta">Cantidad de pasajeros</span>
                  <div className="mt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPasajeros((n) => Math.max(1, n - 1))}
                      disabled={pasajeros <= 1}
                      aria-label="Quitar un pasajero"
                      className="min-h-[48px] w-14 rounded-boton border border-borde bg-white text-xl font-extrabold text-tinta disabled:opacity-40"
                    >
                      −
                    </button>
                    <input
                      id="pasajeros"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={PASAJEROS_MAX}
                      value={pasajeros}
                      onChange={(e) => {
                        const n = Math.round(Number(e.target.value) || 0);
                        setPasajeros(Math.min(PASAJEROS_MAX, Math.max(1, n)));
                      }}
                      aria-label="Cantidad de pasajeros"
                      className="tnum min-h-[48px] w-20 rounded-boton border border-borde bg-white text-center text-lg font-extrabold text-[#0F172A] outline-none focus:border-primario"
                    />
                    <button
                      type="button"
                      onClick={() => setPasajeros((n) => Math.min(PASAJEROS_MAX, n + 1))}
                      disabled={pasajeros >= PASAJEROS_MAX}
                      aria-label="Agregar un pasajero"
                      className="min-h-[48px] w-14 rounded-boton border border-borde bg-white text-xl font-extrabold text-tinta disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              <div className="mt-3">
                <label htmlFor="valor" className="text-sm font-semibold text-tinta">
                  {esNormal ? 'Valor de la carrera (automático)' : 'Valor de la carrera'}
                </label>
                <div
                  className={`mt-1 flex min-h-[56px] items-center gap-2 rounded-boton border px-3 ${
                    esNormal ? 'border-libre/40 bg-librefondo' : 'border-borde bg-white'
                  }`}
                >
                  <span className="text-base font-bold text-secundario">$</span>
                  {esNormal ? (
                    <output
                      id="valor"
                      aria-label="Valor de la carrera"
                      className="tnum w-full text-lg font-extrabold text-libre"
                    >
                      {valorNormal.toLocaleString('es-CO')}
                    </output>
                  ) : (
                    <input
                      id="valor"
                      inputMode="numeric"
                      autoComplete="off"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      placeholder="20.000"
                      className="tnum w-full bg-transparent text-lg font-extrabold text-[#0F172A] outline-none"
                    />
                  )}
                </div>
                {esNormal ? (
                  <p className="mt-1 text-xs font-semibold text-libre">
                    {dinero(baseNormal)} × {pasajeros} pasajero{pasajeros === 1 ? '' : 's'} ={' '}
                    {dinero(valorNormal)}. No se puede cambiar a mano: cambia los pasajeros o elige
                    Expreso.
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-secundario">
                    Escribe lo que se cobra en este viaje (depende de la distancia).
                  </p>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                {[
                  { id: 'efectivo', etiqueta: 'Efectivo' },
                  { id: 'transferencia', etiqueta: 'Transferencia' },
                ].map((opcion) => (
                  <button
                    key={opcion.id}
                    type="button"
                    onClick={() => setMetodoPago(opcion.id)}
                    aria-pressed={metodoPago === opcion.id}
                    className={`min-h-[48px] rounded-boton border text-sm font-bold transition-colors ${
                      metodoPago === opcion.id
                        ? 'border-primario bg-primario text-white'
                        : 'border-borde bg-white text-tinta hover:border-primario/50'
                    }`}
                  >
                    {opcion.etiqueta}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-xs text-secundario">
                Se usa en el Cierre de Caja para saber cuánto se recaudó y por qué medio.
              </p>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setVerNotas((v) => !v)}
                className="flex min-h-[40px] items-center gap-1 text-sm font-semibold text-secundario"
              >
                <ChevronDown className={`h-4 w-4 transition-transform ${verNotas ? 'rotate-180' : ''}`} />
                Notas {notas ? '(1)' : '(opcional)'}
              </button>
              {verNotas && (
                <textarea
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  rows={2}
                  placeholder="Ej. portón negro, llamar al llegar…"
                  className="mt-1 w-full resize-none rounded-boton border border-borde bg-white px-3 py-2 text-base outline-none focus:border-primario"
                />
              )}
            </div>

            {errorForm && (
              <p className="flex items-start gap-2 rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {errorForm}
              </p>
            )}

            {libres.length > 0 ? (
              <button
                type="submit"
                disabled={!formularioValido || ocupado}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton bg-primario px-4 text-base font-extrabold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-5 w-5" />
                Despachar a: {libres[0].nombre}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void guardarPedido()}
                disabled={!formularioValido || ocupado}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton border-2 border-primario px-4 text-base font-extrabold text-primario transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Clock className="h-5 w-5" />
                {guardandoPendiente ? 'Guardando…' : 'Dejar en espera'}
              </button>
            )}

            <p className="text-center text-[11px] text-secundario">
              Atajo: Ctrl + Enter despacha al primero de la fila
            </p>
          </form>
        </div>

        {/* Pendientes */}
        <div className="mt-4 rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
            En espera
            <span className="rounded-full bg-avisofondo px-2 py-0.5 text-xs font-bold text-aviso">
              {pendientes.length}
            </span>
          </h2>

          {pendientes.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">No hay carreras esperando transportista.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {pendientes.map((p) => (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className="rounded-boton border border-avisofondo bg-avisofondo/40 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="tnum font-bold text-tinta">
                          {numeroPedido(p.numero)} · {p.cliente}
                        </p>
                        <p className="truncate text-sm text-secundario">{p.destino}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secundario">
                          <span>{minutosTexto(p.tiempoEstimado)} estimados</span>
                          {p.clienteTelefono ? (
                            <a
                              href={enlaceWhatsApp(
                                p.clienteTelefono,
                                `Hola ${p.cliente}, tu carrera ${numeroPedido(p.numero)} sale ya para ${p.destino}.`,
                              )}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-full bg-libre px-2 py-0.5 font-bold text-white"
                              title="Escribirle al pasajero por WhatsApp"
                            >
                              WhatsApp pasajero
                            </a>
                          ) : null}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => setPendientePara(p)}
                          disabled={ocupado || !libres.length}
                          className="min-h-[40px] rounded-boton bg-primario px-3 text-sm font-bold text-white disabled:opacity-40"
                        >
                          Despachar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCancelando(p);
                            setMotivo('');
                          }}
                          disabled={ocupado}
                          className="min-h-[40px] rounded-boton border border-ruta/40 px-3 text-sm font-bold text-ruta disabled:opacity-40"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </section>

      {/* ---------- Columna derecha: fila y ocupados ---------- */}
      <section className="order-2 flex flex-col gap-4">
        <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="flex items-center justify-between gap-2 font-titulo text-lg font-extrabold">
            Transportistas libres
            <span className="rounded-full bg-librefondo px-2 py-0.5 text-xs font-bold text-libre">
              {libres.length}
            </span>
          </h2>
          <div className="mt-3">
            <FilaLibres
              libres={libres}
              designandoId={designandoId}
              deshabilitado={ocupado || !formularioValido}
              onDesignar={(t) => void guardarPedido(t)}
            />
          </div>
        </div>

        <div className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="flex items-center justify-between gap-2 font-titulo text-lg font-extrabold">
            Ocupados
            <span className="rounded-full bg-rutafondo px-2 py-0.5 text-xs font-bold text-ruta">
              {enRuta.length + noDisponibles.length}
            </span>
          </h2>

          {enRuta.length === 0 && noDisponibles.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">Todos están libres o desactivados.</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {enRuta.map((t) => (
                  <TarjetaTransportista
                    key={t.id}
                    transportista={t}
                    pedido={pedidoDe(t.pedidoActualId)}
                    ocupado={ocupado}
                    onEntregar={(tr) => void marcarEntregado(tr)}
                    onCancelar={(p) => {
                      setCancelando(p);
                      setMotivo('');
                    }}
                    onPonerLibre={(tr) => void ponerLibre(tr)}
                  />
                ))}
                {noDisponibles.map((t) => (
                  <TarjetaTransportista
                    key={t.id}
                    transportista={t}
                    ocupado={ocupado}
                    onEntregar={(tr) => void marcarEntregado(tr)}
                    onCancelar={() => undefined}
                    onPonerLibre={(tr) => void ponerLibre(tr)}
                  />
                ))}
              </AnimatePresence>
            </ul>
          )}
        </div>
      </section>

      {/* ---------- Hoja: elegir transportista para un pendiente ---------- */}
      <AnimatePresence>
        {pendientePara && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPendientePara(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-titulo text-lg font-extrabold">
                    Despachar {numeroPedido(pendientePara.numero)}
                  </p>
                  <p className="text-sm text-secundario">{pendientePara.cliente}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendientePara(null)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-boton text-secundario"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ul className="mt-3 flex flex-col gap-2">
                {libres.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => void designarPendiente(pendientePara, t)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-2 rounded-boton border border-borde px-3 text-left hover:border-primario disabled:opacity-50"
                    >
                      <span className="flex items-center gap-2">
                        <Truck className="h-4 w-4 text-libre" />
                        <span className="font-semibold">{t.nombre}</span>
                      </span>
                      <span className="text-xs text-secundario">
                        {designandoId === t.id ? 'Despachando…' : 'Despachar'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- Hoja: cancelar carrera ---------- */}
      <AnimatePresence>
        {cancelando && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCancelando(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
            >
              <p className="font-titulo text-lg font-extrabold">
                Cancelar {numeroPedido(cancelando.numero)}
              </p>
              <p className="mt-1 text-sm text-secundario">
                {cancelando.cliente} · {cancelando.destino}
              </p>

              <label htmlFor="motivo" className="mt-4 block text-sm font-semibold text-tinta">
                Motivo (opcional)
              </label>
              <input
                id="motivo"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ej. el pasajero canceló"
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              />

              <button
                type="button"
                onClick={() => void confirmarCancelacion()}
                disabled={ocupado}
                className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton bg-ruta text-base font-extrabold text-white disabled:opacity-60"
              >
                <CheckCircle2 className="h-5 w-5" />
                {ocupado ? 'Cancelando…' : 'Confirmar cancelación'}
              </button>
              <button
                type="button"
                onClick={() => setCancelando(null)}
                className="mt-2 flex min-h-[48px] w-full items-center justify-center text-sm font-semibold text-secundario"
              >
                Volver
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
