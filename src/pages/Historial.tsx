/**
 * RutaYa · historial de carreras (admin y operador).
 * Tabla en escritorio, tarjetas en celular, buscador, filtros, CSV y detalle con línea de tiempo.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Download, Search, X } from 'lucide-react';
import { batch, list, mensajeDeError } from '../api';
import type {
  EstadoPedido,
  ListaRespuesta,
  Pedido,
  ResultadoLote,
  Transportista,
} from '../tipos';
import { avisar } from '../components/Aviso';
import { minutosTexto, numeroPedido, dinero, etiquetaEstado, viajeTexto } from '../utils/formato';
import {
  ayerClave,
  claveDia,
  enUltimosDias,
  formatearFechaHora,
  hoyClave,
  mesClave,
} from '../utils/fechas';

const PAGINA = 300;

type Rango = 'todo' | 'hoy' | 'ayer' | '7d' | 'mes' | 'personalizado';

const ESTADOS: Array<{ valor: EstadoPedido | 'todos'; etiqueta: string }> = [
  { valor: 'todos', etiqueta: 'Todos' },
  { valor: 'pendiente', etiqueta: 'En espera' },
  { valor: 'en_ruta', etiqueta: 'En ruta' },
  { valor: 'entregado', etiqueta: 'Finalizado' },
  { valor: 'cancelado', etiqueta: 'Cancelado' },
];

const RANGOS: Array<{ valor: Rango; etiqueta: string }> = [
  { valor: 'todo', etiqueta: 'Todo' },
  { valor: 'hoy', etiqueta: 'Hoy' },
  { valor: 'ayer', etiqueta: 'Ayer' },
  { valor: '7d', etiqueta: 'Últimos 7 días' },
  { valor: 'mes', etiqueta: 'Este mes' },
  { valor: 'personalizado', etiqueta: 'Personalizado' },
];

function colorEstado(estado: EstadoPedido): string {
  if (estado === 'entregado') return 'bg-librefondo text-libre';
  if (estado === 'en_ruta') return 'bg-rutafondo text-ruta';
  if (estado === 'cancelado') return 'bg-lienzo text-secundario';
  return 'bg-avisofondo text-aviso';
}

export default function Historial() {
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [transportistas, setTransportistas] = useState<Transportista[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(0);
  const [cargando, setCargando] = useState(true);

  const [busqueda, setBusqueda] = useState('');
  const [busquedaAplicada, setBusquedaAplicada] = useState('');
  const [estado, setEstado] = useState<EstadoPedido | 'todos'>('todos');
  const [transportistaId, setTransportistaId] = useState('');
  const [rango, setRango] = useState<Rango>('todo');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const [detalle, setDetalle] = useState<Pedido | null>(null);

  /* Espera 300 ms tras la tecla antes de buscar. */
  useEffect(() => {
    const t = window.setTimeout(() => {
      setBusquedaAplicada(busqueda.trim());
      setPagina(0);
    }, 300);
    return () => window.clearTimeout(t);
  }, [busqueda]);

  const consultar = useCallback(async () => {
    setCargando(true);
    try {
      const opcionesPedidos: Record<string, any> = {
        sort: 'numero',
        desc: true,
        limit: PAGINA,
        offset: pagina * PAGINA,
      };
      if (busquedaAplicada) opcionesPedidos.search = busquedaAplicada;

      const [resT, resP] = await batch([
        { action: 'list', table: 'transportistas', sort: 'nombre', limit: 500 },
        { action: 'list', table: 'pedidos', ...opcionesPedidos },
      ]);

      const listaT = resT as ResultadoLote<ListaRespuesta<Transportista>>;
      const listaP = resP as ResultadoLote<ListaRespuesta<Pedido>>;

      if (listaT.ok && listaT.data) setTransportistas((listaT.data.items || []).filter(Boolean));
      if (listaP.ok && listaP.data) {
        setPedidos((listaP.data.items || []).filter(Boolean));
        setTotal(listaP.data.total || 0);
      } else if (!listaP.ok) {
        avisar(listaP.error || 'No se pudo cargar el historial', 'error');
      }
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setCargando(false);
    }
  }, [pagina, busquedaAplicada]);

  useEffect(() => {
    void consultar();
  }, [consultar]);

  /* ---------------- Filtros ---------------- */

  const filtrados = useMemo(() => {
    const soloLocal = total <= PAGINA;

    return pedidos.filter((p) => {
      if (estado !== 'todos' && p.estado !== estado) return false;
      if (transportistaId && p.transportistaId !== transportistaId) return false;

      const dia = claveDia(p.creadoEn);
      if (rango === 'hoy' && dia !== hoyClave()) return false;
      if (rango === 'ayer' && dia !== ayerClave()) return false;
      if (rango === '7d' && !enUltimosDias(p.creadoEn, 7)) return false;
      if (rango === 'mes' && claveDia(p.creadoEn).slice(0, 7) !== mesClave()) return false;
      if (rango === 'personalizado') {
        if (desde && dia < desde) return false;
        if (hasta && dia > hasta) return false;
      }

      if (soloLocal && busquedaAplicada) {
        const texto = busquedaAplicada.toLowerCase();
        const coincide =
          String(p.cliente || '').toLowerCase().includes(texto) ||
          String(p.destino || '').toLowerCase().includes(texto) ||
          String(p.numero || '').includes(texto) ||
          numeroPedido(p.numero).toLowerCase().includes(texto) ||
          String(p.transportistaNombre || '').toLowerCase().includes(texto);
        if (!coincide) return false;
      }
      return true;
    });
  }, [
    pedidos,
    estado,
    transportistaId,
    rango,
    desde,
    hasta,
    busquedaAplicada,
    total,
  ]);

  const transportistaDe = useCallback(
    (id: string) => transportistas.find((t) => t.id === id) || null,
    [transportistas],
  );

  /* ---------------- CSV ---------------- */

  function descargarCsv() {
    const cabecera = [
      'Número',
      'Fecha de la carrera',
      'Hora de finalización',
      'Pasajero',
      'Teléfono',
      'Destino',
      'Transportista',
      'Tipo de viaje',
      'Pasajeros',
      'Valor',
      'Medio de pago',
      'Estimado (min)',
      'Real (min)',
      'Estado',
      'A tiempo',
      'Notas',
    ];
    const filas = filtrados.map((p) => {
      const estimado = Number(p.tiempoEstimado) || 0;
      const real = Number(p.minutosReales) || 0;
      return [
        numeroPedido(p.numero),
        formatearFechaHora(p.creadoEn),
        p.estado === 'entregado' ? formatearFechaHora(p.entregadoEn) : '',
        p.cliente,
        p.clienteTelefono || '',
        p.destino,
        p.transportistaNombre || '',
        viajeTexto(p),
        String(Number(p.pasajeros) || ''),
        String(Number(p.valor) || 0),
        p.metodoPago || '',
        String(estimado),
        p.estado === 'entregado' ? String(real) : '',
        p.estado,
        p.estado === 'entregado' ? (real <= estimado ? 'Sí' : 'No') : '',
        p.notas || '',
      ];
    });

    const escapar = (valor: string) => '"' + String(valor).replace(/"/g, '""') + '"';
    const contenido =
      '\uFEFF' + [cabecera, ...filas].map((fila) => fila.map(escapar).join(';')).join('\r\n');

    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = 'rutaya-historial-' + hoyClave() + '.csv';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(enlace.href);
    avisar('Descargamos el CSV con las carreras filtradas', 'ok');
  }

  const totalPaginas = Math.max(1, Math.ceil(total / PAGINA));

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 rounded-boton border border-borde bg-white px-3 focus-within:border-primario">
            <Search className="h-5 w-5 text-secundario" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por pasajero, destino o número"
              className="min-h-[48px] w-full bg-transparent text-base outline-none placeholder:text-secundario/60"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                aria-label="Limpiar búsqueda"
                className="text-secundario"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <label className="text-sm">
              <span className="font-semibold text-tinta">Estado</span>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value as EstadoPedido | 'todos')}
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              >
                {ESTADOS.map((e) => (
                  <option key={e.valor} value={e.valor}>
                    {e.etiqueta}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm">
              <span className="font-semibold text-tinta">Transportista</span>
              <select
                value={transportistaId}
                onChange={(e) => setTransportistaId(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              >
                <option value="">Todos</option>
                {transportistas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-sm">
              <span className="font-semibold text-tinta">Fechas</span>
              <select
                value={rango}
                onChange={(e) => setRango(e.target.value as Rango)}
                className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              >
                {RANGOS.map((r) => (
                  <option key={r.valor} value={r.valor}>
                    {r.etiqueta}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {rango === 'personalizado' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">
                <span className="font-semibold text-tinta">Desde</span>
                <input
                  type="date"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                />
              </label>
              <label className="text-sm">
                <span className="font-semibold text-tinta">Hasta</span>
                <input
                  type="date"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                />
              </label>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-secundario">
              {cargando ? 'Cargando…' : `${filtrados.length} de ${total} carreras`}
            </p>
            <button
              type="button"
              onClick={descargarCsv}
              disabled={!filtrados.length}
              className="flex min-h-[48px] items-center gap-2 rounded-boton border border-borde px-4 text-sm font-bold text-tinta disabled:opacity-40"
            >
              <Download className="h-4 w-4" />
              Descargar CSV
            </button>
          </div>
        </div>
      </section>

      {/* Tabla / tarjetas */}
      <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
        {cargando && pedidos.length === 0 ? (
          <div className="space-y-2 p-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-boton bg-lienzo" />
            ))}
          </div>
        ) : filtrados.length === 0 ? (
          <div className="p-8 text-center">
            <Search className="mx-auto mb-2 h-8 w-8 text-secundario" />
            <p className="font-semibold text-tinta">No hay carreras con esos filtros</p>
            <p className="mt-1 text-sm text-secundario">Prueba con otro estado o cambia las fechas.</p>
          </div>
        ) : (
          <>
            {/* Escritorio */}
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead className="border-b border-borde bg-lienzo/60">
                  <tr className="text-left text-[11px] uppercase tracking-wide text-secundario">
                    <th className="px-3 py-2 font-bold">Nº</th>
                    <th className="px-3 py-2 font-bold">Fecha</th>
                    <th className="px-3 py-2 font-bold">Pasajero</th>
                    <th className="px-3 py-2 font-bold">Destino</th>
                    <th className="px-3 py-2 font-bold">Transportista</th>
                    <th className="px-3 py-2 font-bold">Viaje</th>
                    <th className="px-3 py-2 text-right font-bold">Valor</th>
                    <th className="px-3 py-2 text-right font-bold">Estimado</th>
                    <th className="px-3 py-2 text-right font-bold">Real</th>
                    <th className="px-3 py-2 font-bold">Estado</th>
                    <th className="px-3 py-2 font-bold">A tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map((p) => {
                    const estimado = Number(p.tiempoEstimado) || 0;
                    const real = Number(p.minutosReales) || 0;
                    const aTiempo = p.estado === 'entregado' && estimado > 0 && real <= estimado;
                    return (
                      <tr
                        key={p.id}
                        onClick={() => setDetalle(p)}
                        className="cursor-pointer border-b border-borde last:border-0 hover:bg-lienzo/60"
                      >
                        <td className="tnum px-3 py-2 font-bold">{numeroPedido(p.numero)}</td>
                        <td className="px-3 py-2 text-secundario">{formatearFechaHora(p.creadoEn)}</td>
                        <td className="max-w-[160px] truncate px-3 py-2 font-medium">{p.cliente}</td>
                        <td className="max-w-[200px] truncate px-3 py-2 text-secundario">{p.destino}</td>
                        <td className="max-w-[140px] truncate px-3 py-2">{p.transportistaNombre || '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-xs font-semibold text-secundario">
                          {viajeTexto(p) || '—'}
                        </td>
                        <td className="tnum px-3 py-2 text-right font-semibold">
                          {Number(p.valor) > 0 ? dinero(p.valor) : '—'}
                        </td>
                        <td className="tnum px-3 py-2 text-right">{minutosTexto(estimado)}</td>
                        <td className="tnum px-3 py-2 text-right">
                          {p.estado === 'entregado' ? minutosTexto(real) : '—'}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${colorEstado(p.estado)}`}
                          >
                            {etiquetaEstado(p.estado)}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          {p.estado === 'entregado' ? (
                            aTiempo ? (
                              <span className="font-bold text-libre">✓</span>
                            ) : (
                              <span className="font-bold text-aviso">Tarde</span>
                            )
                          ) : (
                            <span className="text-secundario">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Celular */}
            <ul className="divide-y divide-borde lg:hidden">
              {filtrados.map((p) => {
                const estimado = Number(p.tiempoEstimado) || 0;
                const real = Number(p.minutosReales) || 0;
                const aTiempo = p.estado === 'entregado' && estimado > 0 && real <= estimado;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setDetalle(p)}
                      className="w-full px-4 py-3 text-left"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="tnum font-bold text-tinta">{numeroPedido(p.numero)}</p>
                          <p className="truncate text-sm font-medium">{p.cliente}</p>
                          <p className="truncate text-xs text-secundario">{p.destino}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${colorEstado(p.estado)}`}
                        >
                          {etiquetaEstado(p.estado)}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-secundario">
                        <span>{formatearFechaHora(p.creadoEn)}</span>
                        {viajeTexto(p) && (
                          <span className="font-semibold text-tinta">{viajeTexto(p)}</span>
                        )}
                        {Number(p.valor) > 0 && (
                          <span className="tnum font-bold text-tinta">{dinero(p.valor)}</span>
                        )}
                        <span className="tnum">
                          {minutosTexto(estimado)} → {p.estado === 'entregado' ? minutosTexto(real) : '—'}
                        </span>
                        {p.estado === 'entregado' && (
                          <span className={aTiempo ? 'font-bold text-libre' : 'font-bold text-aviso'}>
                            {aTiempo ? '✓ A tiempo' : 'Tarde'}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {/* Paginación (solo si hay más de 300 pedidos) */}
        {total > PAGINA && (
          <div className="flex items-center justify-between gap-2 border-t border-borde px-4 py-3">
            <button
              type="button"
              onClick={() => setPagina((p) => Math.max(0, p - 1))}
              disabled={pagina === 0}
              className="min-h-[44px] rounded-boton border border-borde px-3 text-sm font-semibold disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="text-sm text-secundario">
              Página {pagina + 1} de {totalPaginas}
            </span>
            <button
              type="button"
              onClick={() => setPagina((p) => Math.min(totalPaginas - 1, p + 1))}
              disabled={pagina >= totalPaginas - 1}
              className="min-h-[44px] rounded-boton border border-borde px-3 text-sm font-semibold disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        )}
      </section>

      {/* Detalle con línea de tiempo */}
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
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="tnum font-titulo text-2xl font-extrabold">{numeroPedido(detalle.numero)}</p>
                  <p className="text-sm text-secundario">{detalle.cliente}</p>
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

              <div className="mt-3 space-y-1 rounded-boton bg-lienzo px-3 py-2 text-sm">
                <p>
                  <span className="font-semibold">Destino:</span> {detalle.destino}
                </p>
                <p>
                  <span className="font-semibold">Transportista:</span>{' '}
                  {detalle.transportistaNombre || 'sin asignar'}
                  {detalle.transportistaId && transportistaDe(detalle.transportistaId)?.telefono
                    ? ` · ${transportistaDe(detalle.transportistaId)?.telefono}`
                    : ''}
                </p>
                <p className="tnum">
                  <span className="font-semibold">Estimado:</span> {minutosTexto(detalle.tiempoEstimado)}
                  {detalle.estado === 'entregado' && ` · Real: ${minutosTexto(detalle.minutosReales)}`}
                </p>
                {detalle.notas && (
                  <p>
                    <span className="font-semibold">Notas:</span> {detalle.notas}
                  </p>
                )}
              </div>

              <ol className="mt-4 space-y-3">
                <li className="flex gap-3">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-secundario" />
                  <div>
                    <p className="text-sm font-bold text-tinta">Carrera creada</p>
                    <p className="text-xs text-secundario">{formatearFechaHora(detalle.creadoEn)}</p>
                  </div>
                </li>

                {detalle.designadoEn && (
                  <li className="flex gap-3">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-primario" />
                    <div>
                      <p className="text-sm font-bold text-tinta">Designado a {detalle.transportistaNombre}</p>
                      <p className="text-xs text-secundario">
                        {formatearFechaHora(detalle.designadoEn)}
                        {detalle.designadoPor ? ` · por ${detalle.designadoPor}` : ''}
                      </p>
                    </div>
                  </li>
                )}

                {detalle.estado === 'entregado' && (
                  <li className="flex gap-3">
                    <span className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center">
                      <CheckCircle2 className="h-4 w-4 text-libre" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-tinta">Entregado</p>
                      <p className="text-xs text-secundario">
                        {formatearFechaHora(detalle.entregadoEn)} · {minutosTexto(detalle.minutosReales)}
                      </p>
                    </div>
                  </li>
                )}

                {detalle.estado === 'cancelado' && (
                  <li className="flex gap-3">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-ruta" />
                    <div>
                      <p className="text-sm font-bold text-ruta">Cancelado</p>
                      <p className="text-xs text-secundario">{formatearFechaHora(detalle.actualizadoEn)}</p>
                    </div>
                  </li>
                )}

                {detalle.estado === 'pendiente' && (
                  <li className="flex gap-3">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-aviso" />
                    <div>
                      <p className="text-sm font-bold text-aviso">Esperando transportista</p>
                    </div>
                  </li>
                )}
              </ol>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
