/**
 * RutaYa · transportistas (admin y operador).
 * El operador puede ver y agregar; solo el admin edita datos y activa/desactiva.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  CheckCircle2,
  Clock,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  X,
} from 'lucide-react';
import { batch, crearTransportista, list, mensajeDeError, update, updateUser } from '../api';
import type { EstadoTransportista, Pedido, ResultadoLote, Transportista, Usuario } from '../tipos';
import { useSesion } from '../App';
import { avisar } from '../components/Aviso';
import { enlaceTel, enlaceWhatsApp, minutosTexto, numeroPedido, porcentaje } from '../utils/formato';
import { claveDia, formatearFecha, minutosDesde, hoyClave } from '../utils/fechas';
import { useRefrescoVivo } from '../utils/useRefrescoVivo';

type Filtro = 'todos' | EstadoTransportista | 'desactivados';

const FILTROS: Array<{ valor: Filtro; etiqueta: string }> = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'libre', etiqueta: 'Libres' },
  { valor: 'en_ruta', etiqueta: 'En ruta' },
  { valor: 'no_disponible', etiqueta: 'No disponibles' },
  { valor: 'desactivados', etiqueta: 'Desactivados' },
];

function estaActivo(valor: boolean | string | number): boolean {
  if (valor === true || valor === 1) return true;
  if (valor === false || valor === 0) return false;
  const t = String(valor).trim().toLowerCase();
  return t !== '' && t !== 'false' && t !== 'no' && t !== '0';
}

function colorPunto(estado: EstadoTransportista, activo: boolean): string {
  if (!activo) return 'bg-secundario/40';
  if (estado === 'libre') return 'bg-libre';
  if (estado === 'en_ruta') return 'bg-ruta';
  return 'bg-nd';
}

export default function Transportistas() {
  const { usuario } = useSesion();
  const esAdmin = usuario?.rol === 'admin';

  const [transportistas, setTransportistas] = useState<Transportista[]>([]);
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [cargando, setCargando] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [detalle, setDetalle] = useState<Transportista | null>(null);
  const [historialDetalle, setHistorialDetalle] = useState<Pedido[]>([]);

  const [alta, setAlta] = useState(false);
  const [nuevo, setNuevo] = useState({
    nombre: '',
    ci: '',
    telefono: '',
    email: '',
    tipoVehiculo: '',
    placa: '',
    marca: '',
    color: '',
    modelo: '',
  });
  const [errorAlta, setErrorAlta] = useState('');

  const [editando, setEditando] = useState(false);
  const [edicion, setEdicion] = useState({ nombre: '', ci: '', telefono: '' });

  const [confirmarBaja, setConfirmarBaja] = useState<Transportista | null>(null);

  const consultar = useCallback(async () => {
    try {
      const [resT, resP] = await batch([
        { action: 'list', table: 'transportistas', sort: 'nombre', limit: 500 },
        { action: 'list', table: 'pedidos', sort: 'numero', desc: true, limit: 500 },
      ]);
      const listaT = resT as ResultadoLote<{ items: Transportista[]; total: number }>;
      const listaP = resP as ResultadoLote<{ items: Pedido[]; total: number }>;
      if (listaT.ok && listaT.data) setTransportistas(listaT.data.items || []);
      if (listaP.ok && listaP.data) setPedidos(listaP.data.items || []);
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setCargando(false);
    }
  }, []);

  useRefrescoVivo(consultar, 8000);

  /* Historial del transportista abierto. */
  useEffect(() => {
    if (!detalle) {
      setHistorialDetalle([]);
      return;
    }
    let vigente = true;
    void list<Pedido>('pedidos', {
      filter: { transportistaId: detalle.id },
      sort: 'numero',
      desc: true,
      limit: 100,
    })
      .then((respuesta) => {
        if (vigente) setHistorialDetalle(respuesta.items || []);
      })
      .catch(() => {
        if (vigente) setHistorialDetalle([]);
      });
    return () => {
      vigente = false;
    };
  }, [detalle?.id]);

  const entregasDeHoy = useMemo(() => {
    const mapa = new Map<string, Pedido[]>();
    pedidos.forEach((p) => {
      if (p.estado !== 'entregado') return;
      if (claveDia(p.entregadoEn) !== hoyClave()) return;
      const lista = mapa.get(p.transportistaId) || [];
      lista.push(p);
      mapa.set(p.transportistaId, lista);
    });
    return mapa;
  }, [pedidos]);

  const filtrados = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return transportistas.filter((t) => {
      const activo = estaActivo(t.activo);
      if (filtro === 'desactivados' && activo) return false;
      if (filtro !== 'desactivados' && filtro !== 'todos') {
        if (!activo || t.estado !== filtro) return false;
      }
      if (filtro === 'todos' && !activo) {
        // "Todos" muestra activos y desactivados
      }
      if (!texto) return true;
      return (
        String(t.nombre || '').toLowerCase().includes(texto) ||
        String(t.ci || '').toLowerCase().includes(texto) ||
        String(t.telefono || '').includes(texto)
      );
    });
  }, [transportistas, filtro, busqueda]);

  const estadisticasDe = useCallback(
    (transportistaId: string) => {
      const propios = pedidos.filter((p) => p.transportistaId === transportistaId && p.estado === 'entregado');
      const deHoy = entregasDeHoy.get(transportistaId) || [];
      const conDatos = propios.filter((p) => Number(p.tiempoEstimado) > 0);
      const aTiempo = conDatos.filter(
        (p) => Number(p.minutosReales) <= Number(p.tiempoEstimado),
      ).length;
      const suma = propios.reduce((total, p) => total + (Number(p.minutosReales) || 0), 0);
      return {
        total: propios.length,
        hoy: deHoy.length,
        promedio: propios.length ? Math.round(suma / propios.length) : 0,
        aTiempo: porcentaje(aTiempo, conDatos.length),
      };
    },
    [pedidos, entregasDeHoy],
  );

  /* ---------------- Acciones ---------------- */

  async function guardarAlta() {
    if (
      nuevo.nombre.trim().length < 3 ||
      nuevo.ci.trim().length < 4 ||
      nuevo.telefono.replace(/\D/g, '').length < 7 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nuevo.email.trim())
    ) {
      setErrorAlta('Revisa los datos: nombre, cédula, teléfono (7 dígitos) y un correo válido.');
      return;
    }
    if (
      !nuevo.tipoVehiculo ||
      nuevo.placa.trim().length < 4 ||
      !nuevo.marca.trim() ||
      !nuevo.color.trim() ||
      !nuevo.modelo.trim()
    ) {
      setErrorAlta('Faltan los datos del vehículo: tipo, placa, marca, color y modelo.');
      return;
    }
    setOcupado(true);
    setErrorAlta('');
    try {
      const respuesta = await crearTransportista({
        nombre: nuevo.nombre.trim(),
        ci: nuevo.ci.trim(),
        telefono: nuevo.telefono.trim(),
        email: nuevo.email.trim().toLowerCase(),
        tipoVehiculo: nuevo.tipoVehiculo,
        placa: nuevo.placa.trim().toUpperCase(),
        marca: nuevo.marca.trim(),
        color: nuevo.color.trim(),
        modelo: nuevo.modelo.trim(),
      });
      avisar(`${respuesta.transportista.nombre} ya puede entrar con su correo`, 'ok');
      setAlta(false);
      setNuevo({
        nombre: '',
        ci: '',
        telefono: '',
        email: '',
        tipoVehiculo: '',
        placa: '',
        marca: '',
        color: '',
        modelo: '',
      });
      await consultar();
    } catch (problema) {
      setErrorAlta(mensajeDeError(problema));
    } finally {
      setOcupado(false);
    }
  }

  async function guardarEdicion() {
    if (!detalle) return;
    setOcupado(true);
    try {
      const actualizado = await update<Transportista>('transportistas', detalle.id, {
        nombre: edicion.nombre.trim(),
        ci: edicion.ci.trim(),
        telefono: edicion.telefono.trim(),
      });
      avisar('Datos actualizados', 'ok');
      setDetalle(actualizado);
      setEditando(false);
      await consultar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarActivo(transportista: Transportista, activar: boolean) {
    setOcupado(true);
    try {
      const [resU, resT] = await batch([
        { action: 'updateUser', id: transportista.usuarioId, data: { activo: activar } },
        {
          action: 'update',
          table: 'transportistas',
          id: transportista.id,
          data: activar
            ? { activo: true, estado: 'no_disponible', enColaDesde: '' }
            : { activo: false, estado: 'no_disponible', enColaDesde: '' },
        },
      ]);
      const rU = resU as ResultadoLote<Usuario>;
      const rT = resT as ResultadoLote<Transportista>;
      if (!rU.ok && !rT.ok) {
        avisar(rU.error || rT.error || 'No se pudo cambiar el estado', 'error');
      } else {
        avisar(activar ? `${transportista.nombre} quedó activo` : `${transportista.nombre} quedó desactivado`, 'ok');
      }
      setDetalle(null);
      setConfirmarBaja(null);
      await consultar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <section className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 rounded-boton border border-borde bg-white px-3 focus-within:border-primario sm:max-w-xs">
          <Search className="h-5 w-5 text-secundario" />
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, CI o teléfono"
            className="min-h-[48px] w-full bg-transparent text-base outline-none placeholder:text-secundario/60"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorAlta('');
            setAlta(true);
          }}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-boton bg-primario px-4 text-sm font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Agregar transportista
        </button>
      </section>

      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button
            key={f.valor}
            type="button"
            onClick={() => setFiltro(f.valor)}
            className={`min-h-[44px] rounded-full border px-4 text-sm font-semibold transition-colors ${
              filtro === f.valor
                ? 'border-tinta bg-tinta text-white'
                : 'border-borde bg-white text-tinta hover:border-tinta/40'
            }`}
          >
            {f.etiqueta}
          </button>
        ))}
      </div>

      {/* Lista */}
      <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
        {cargando && transportistas.length === 0 ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-boton bg-lienzo" />
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <div className="p-8 text-center">
            <Bike className="mx-auto mb-2 h-8 w-8 text-secundario" />
            <p className="font-semibold text-tinta">No hay transportistas con ese filtro</p>
            <p className="mt-1 text-sm text-secundario">Prueba con “Todos” o agrega uno nuevo.</p>
          </div>
        ) : (
          <ul className="divide-y divide-borde">
            {filtrados.map((t) => {
              const activo = estaActivo(t.activo);
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setDetalle(t);
                      setEdicion({ nombre: t.nombre, ci: t.ci, telefono: t.telefono });
                      setEditando(false);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-lienzo/60"
                  >
                    <span
                      className={`h-3 w-3 shrink-0 rounded-full ${colorPunto(t.estado, activo)}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-semibold text-tinta">{t.nombre}</span>
                        {!activo && (
                          <span className="rounded-full bg-lienzo px-2 py-0.5 text-[10px] font-bold uppercase text-secundario">
                            Desactivado
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-secundario">
                        <span>CI {t.ci || '—'}</span>
                        <span>{t.telefono || '—'}</span>
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="tnum block text-sm font-bold text-tinta">
                        {Number(t.entregasTotal) || 0}
                      </span>
                      <span className="block text-[11px] text-secundario">entregas</span>
                      <span className="block text-[11px] text-secundario">
                        {t.ultimaEntregaEn ? formatearFecha(t.ultimaEntregaEn) : 'sin entregas'}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Alta */}
      <AnimatePresence>
        {alta && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAlta(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="w-full max-w-md rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <p className="font-titulo text-lg font-extrabold">Agregar transportista</p>
                <button
                  type="button"
                  onClick={() => setAlta(false)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-boton text-secundario"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-3 space-y-3">
                <input
                  value={nuevo.nombre}
                  onChange={(e) => setNuevo((n) => ({ ...n, nombre: e.target.value }))}
                  placeholder="Nombre completo"
                  autoComplete="off"
                  className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={nuevo.ci}
                    onChange={(e) => setNuevo((n) => ({ ...n, ci: e.target.value }))}
                    placeholder="CI"
                    inputMode="numeric"
                    autoComplete="off"
                    className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                  <input
                    value={nuevo.telefono}
                    onChange={(e) => setNuevo((n) => ({ ...n, telefono: e.target.value }))}
                    placeholder="Teléfono"
                    inputMode="tel"
                    autoComplete="off"
                    className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                </div>
                <input
                  value={nuevo.email}
                  onChange={(e) => setNuevo((n) => ({ ...n, email: e.target.value }))}
                  placeholder="correo@ejemplo.com"
                  type="email"
                  autoCapitalize="none"
                  autoComplete="off"
                  className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                />

                {/* Vehículo */}
                <p className="pt-1 text-xs font-bold uppercase tracking-wide text-secundario">
                  Vehículo
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { valor: 'moto', etiqueta: 'Moto' },
                    { valor: 'motocarro', etiqueta: 'Motocarro' },
                    { valor: 'carro', etiqueta: 'Carro' },
                    { valor: 'otro', etiqueta: 'Otro' },
                  ].map((v) => (
                    <button
                      key={v.valor}
                      type="button"
                      onClick={() => setNuevo((n) => ({ ...n, tipoVehiculo: v.valor }))}
                      aria-pressed={nuevo.tipoVehiculo === v.valor}
                      className={`min-h-[44px] rounded-boton border text-sm font-bold transition-colors ${
                        nuevo.tipoVehiculo === v.valor
                          ? 'border-primario bg-primario text-white'
                          : 'border-borde bg-white text-tinta hover:border-primario/50'
                      }`}
                    >
                      {v.etiqueta}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={nuevo.placa}
                    onChange={(e) => setNuevo((n) => ({ ...n, placa: e.target.value.toUpperCase() }))}
                    placeholder="Placa"
                    autoComplete="off"
                    aria-label="Placa del vehículo"
                    className="tnum min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium uppercase text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                  <input
                    value={nuevo.marca}
                    onChange={(e) => setNuevo((n) => ({ ...n, marca: e.target.value }))}
                    placeholder="Marca"
                    autoComplete="off"
                    aria-label="Marca del vehículo"
                    className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                  <input
                    value={nuevo.color}
                    onChange={(e) => setNuevo((n) => ({ ...n, color: e.target.value }))}
                    placeholder="Color"
                    autoComplete="off"
                    aria-label="Color del vehículo"
                    className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                  <input
                    value={nuevo.modelo}
                    onChange={(e) => setNuevo((n) => ({ ...n, modelo: e.target.value }))}
                    placeholder="Modelo"
                    autoComplete="off"
                    aria-label="Modelo del vehículo"
                    className="min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                  />
                </div>

                {errorAlta && (
                  <p className="rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">{errorAlta}</p>
                )}

                <button
                  type="button"
                  onClick={() => void guardarAlta()}
                  disabled={ocupado}
                  className="flex min-h-[52px] w-full items-center justify-center rounded-boton bg-primario text-base font-bold text-white disabled:opacity-60"
                >
                  {ocupado ? 'Guardando…' : 'Guardar transportista'}
                </button>
                <p className="text-center text-xs text-secundario">
                  Entrará con su correo y un PIN que le llegará por correo.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Detalle */}
      <AnimatePresence>
        {detalle && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDetalle(null)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-titulo text-xl font-extrabold">{detalle.nombre}</p>
                  <p className="text-sm text-secundario">
                    {detalle.estado === 'libre'
                      ? 'Libre'
                      : detalle.estado === 'en_ruta'
                        ? 'En ruta'
                        : estaActivo(detalle.activo)
                          ? 'No disponible'
                          : 'Desactivado'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetalle(null)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-boton text-secundario"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {editando ? (
                <div className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="ed-nombre" className="text-sm font-semibold text-tinta">
                      Nombre completo
                    </label>
                    <input
                      id="ed-nombre"
                      value={edicion.nombre}
                      onChange={(e) => setEdicion((v) => ({ ...v, nombre: e.target.value }))}
                      placeholder="Nombre completo"
                      autoComplete="off"
                      className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="ed-ci" className="text-sm font-semibold text-tinta">
                        CI
                      </label>
                      <input
                        id="ed-ci"
                        value={edicion.ci}
                        onChange={(e) => setEdicion((v) => ({ ...v, ci: e.target.value }))}
                        placeholder="CI"
                        inputMode="numeric"
                        autoComplete="off"
                        className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="ed-telefono" className="text-sm font-semibold text-tinta">
                        Teléfono
                      </label>
                      <input
                        id="ed-telefono"
                        value={edicion.telefono}
                        onChange={(e) => setEdicion((v) => ({ ...v, telefono: e.target.value }))}
                        placeholder="Teléfono"
                        inputMode="tel"
                        autoComplete="off"
                        className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base font-medium text-[#0F172A] caret-[#0F172A] placeholder:text-slate-400 outline-none focus:border-primario focus:ring-2 focus:ring-primario/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="ed-email" className="text-sm font-semibold text-tinta">
                      Correo electrónico
                    </label>
                    <input
                      id="ed-email"
                      type="email"
                      value={detalle.email || ''}
                      readOnly
                      aria-readonly="true"
                      title="El correo no se puede cambiar"
                      tabIndex={0}
                      className="mt-1 min-h-[48px] w-full cursor-not-allowed rounded-boton border border-borde bg-slate-100 px-3 text-base font-medium text-slate-700 caret-transparent outline-none"
                    />
                    <p className="mt-1 text-xs text-secundario">
                      El correo no se puede cambiar: es con el que el transportista entra a la app.
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void guardarEdicion()}
                      disabled={ocupado}
                      className="min-h-[48px] flex-1 rounded-boton bg-primario text-sm font-bold text-white disabled:opacity-60"
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditando(false)}
                      className="min-h-[48px] flex-1 rounded-boton border border-borde text-sm font-bold text-tinta"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-1 rounded-boton bg-lienzo px-3 py-2 text-sm">
                  <p>
                    <span className="font-semibold">CI:</span> {detalle.ci || '—'}
                  </p>
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">Teléfono:</span>
                    <a href={enlaceTel(detalle.telefono)} className="font-medium text-primario underline">
                      {detalle.telefono || '—'}
                    </a>
                    {detalle.telefono && (
                      <a
                        href={enlaceWhatsApp(detalle.telefono)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-libre underline"
                      >
                        WhatsApp
                      </a>
                    )}
                  </p>
                  <p className="truncate">
                    <span className="font-semibold">Correo:</span> {detalle.email || '—'}
                  </p>
                </div>
              )}

              {/* Estadísticas */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { etiqueta: 'Entregas totales', valor: String(estadisticasDe(detalle.id).total) },
                  { etiqueta: 'Hoy', valor: String(estadisticasDe(detalle.id).hoy) },
                  { etiqueta: 'Promedio', valor: minutosTexto(estadisticasDe(detalle.id).promedio) },
                  { etiqueta: 'A tiempo', valor: estadisticasDe(detalle.id).aTiempo + '%' },
                ].map((caja) => (
                  <div key={caja.etiqueta} className="rounded-boton border border-borde px-3 py-2">
                    <p className="text-[11px] uppercase tracking-wide text-secundario">{caja.etiqueta}</p>
                    <p className="tnum font-titulo text-xl font-extrabold">{caja.valor}</p>
                  </div>
                ))}
              </div>

              {/* Historial */}
              <p className="mt-4 font-titulo text-base font-extrabold">Últimas carreras</p>
              {historialDetalle.length === 0 ? (
                <p className="mt-1 text-sm text-secundario">Todavía no tiene carreras.</p>
              ) : (
                <ul className="mt-2 divide-y divide-borde rounded-boton border border-borde">
                  {historialDetalle.slice(0, 20).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                      <span className="tnum font-bold">{numeroPedido(p.numero)}</span>
                      <span className="min-w-0 flex-1 truncate text-secundario">{p.cliente}</span>
                      <span className="tnum text-xs text-secundario">
                        {p.estado === 'entregado' ? minutosTexto(p.minutosReales) : p.estado}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Acciones solo admin */}
              {esAdmin && (
                <div className="mt-4 space-y-2 border-t border-borde pt-4">
                  {!editando && (
                    <button
                      type="button"
                      onClick={() => setEditando(true)}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-boton border border-borde text-sm font-bold text-tinta"
                    >
                      <Pencil className="h-4 w-4" />
                      Editar datos
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmarBaja(detalle)}
                    disabled={ocupado}
                    className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-boton text-sm font-bold disabled:opacity-60 ${
                      estaActivo(detalle.activo)
                        ? 'border border-ruta/40 text-ruta'
                        : 'bg-libre text-white'
                    }`}
                  >
                    <Power className="h-4 w-4" />
                    {estaActivo(detalle.activo) ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmar desactivación */}
      <AnimatePresence>
        {confirmarBaja && (
          <motion.div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-tinta/60 px-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmarBaja(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-tarjeta bg-white p-4 shadow-flotante"
            >
              <p className="font-titulo text-lg font-extrabold">
                {estaActivo(confirmarBaja.activo) ? 'Desactivar' : 'Activar'} a {confirmarBaja.nombre}
              </p>
              <p className="mt-1 text-sm text-secundario">
                {estaActivo(confirmarBaja.activo)
                  ? 'No podrá entrar a la app ni recibir carreras hasta que lo actives de nuevo.'
                  : 'Podrá volver a entrar con su correo y un PIN.'}
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => void cambiarActivo(confirmarBaja, !estaActivo(confirmarBaja.activo))}
                  disabled={ocupado}
                  className={`min-h-[48px] flex-1 rounded-boton text-sm font-bold text-white disabled:opacity-60 ${
                    estaActivo(confirmarBaja.activo) ? 'bg-ruta' : 'bg-libre'
                  }`}
                >
                  {ocupado ? 'Guardando…' : 'Sí, continuar'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmarBaja(null)}
                  className="min-h-[48px] flex-1 rounded-boton border border-borde text-sm font-bold text-tinta"
                >
                  Volver
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
