/**
 * RutaYa · Cierre de Caja (admin y operador).
 *
 * Consolidado del día elegido: entregas, cancelados, dinero recaudado por medio
 * de pago y desglose por transportista. Todo se calcula en el navegador con la
 * zona horaria de Colombia.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  Download,
  RefreshCw,
  Smartphone,
  Truck,
  XCircle,
} from 'lucide-react';
import { list, mensajeDeError } from '../api';
import type { Pedido, Transportista } from '../tipos';
import { avisar } from '../components/Aviso';
import { formatearFechaHora, hoyClave, claveDia, ayerClave } from '../utils/fechas';
import { minutosTexto, numeroPedido, porcentaje, dinero, viajeTexto } from '../utils/formato';

/** Formato de dinero colombiano: 20000 -> $ 20.000 (vive en utils/formato). */
export { dinero };

function estaActivo(valor: boolean | string | number): boolean {
  if (valor === true || valor === 1) return true;
  if (valor === false || valor === 0) return false;
  const t = String(valor).trim().toLowerCase();
  return t !== '' && t !== 'false' && t !== 'no' && t !== '0';
}

export default function CierreCaja() {
  const [fecha, setFecha] = useState<string>(() => hoyClave());
  const [pedidos, setPedidos] = useState<Pedido[]>([]);
  const [transportistas, setTransportistas] = useState<Transportista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);

  const consultar = useCallback(
    async (conAviso = false) => {
      if (conAviso) setRefrescando(true);
      else setCargando(true);
      try {
        const [resP, resT] = await Promise.all([
          list<Pedido>('pedidos', { sort: 'numero', desc: true, limit: 500 }),
          list<Transportista>('transportistas', { sort: 'nombre', limit: 500 }),
        ]);
        setPedidos((resP.items || []).filter(Boolean));
        setTransportistas((resT.items || []).filter(Boolean));
      } catch (problema) {
        avisar(mensajeDeError(problema), 'error');
      } finally {
        setCargando(false);
        setRefrescando(false);
      }
    },
    [],
  );

  useEffect(() => {
    void consultar();
  }, [consultar]);

  /* ---------------- Datos del día elegido ---------------- */

  /**
   * El dinero se cuenta por el día en que el viaje se FINALIZÓ, no por el día en
   * que se creó la carrera: un viaje pedido a las 23:50 y terminado a las 00:20
   * pertenece a la caja del día siguiente.
   */
  const finalizadas = useMemo(
    () => pedidos.filter((p) => p.estado === 'entregado' && claveDia(p.entregadoEn) === fecha),
    [pedidos, fecha],
  );

  /** Lo que se abrió ese día: en espera, en ruta y canceladas. */
  const creadasDelDia = useMemo(
    () => pedidos.filter((p) => claveDia(p.creadoEn) === fecha),
    [pedidos, fecha],
  );

  const resumen = useMemo(() => {
    const entregados = finalizadas;
    const cancelados = creadasDelDia.filter((p) => p.estado === 'cancelado');
    const enRuta = creadasDelDia.filter((p) => p.estado === 'en_ruta');
    const pendientes = creadasDelDia.filter((p) => p.estado === 'pendiente');

    let efectivo = 0;
    let transferencia = 0;
    let sinMedio = 0;

    entregados.forEach((p) => {
      const v = Number(p.valor) || 0;
      const medio = String(p.metodoPago || '').toLowerCase();
      if (medio === 'transferencia') transferencia += v;
      else if (medio === 'efectivo') efectivo += v;
      else sinMedio += v;
    });

    const total = efectivo + transferencia + sinMedio;
    const aTiempo = entregados.filter(
      (p) => Number(p.minutosReales) <= Number(p.tiempoEstimado) && Number(p.tiempoEstimado) > 0,
    ).length;

    return {
      entregados,
      cancelados,
      enRuta,
      pendientes,
      efectivo,
      transferencia,
      sinMedio,
      total,
      ticket: entregados.length ? Math.round(total / entregados.length) : 0,
      aTiempo: porcentaje(aTiempo, entregados.length),
      valorCancelado: cancelados.reduce((suma, p) => suma + (Number(p.valor) || 0), 0),
    };
  }, [finalizadas, creadasDelDia]);

  const porTransportista = useMemo(() => {
    const mapa = new Map<string, { nombre: string; entregas: number; recaudado: number; efectivo: number; transferencia: number }>();
    resumen.entregados.forEach((p) => {
      const clave = p.transportistaId || 'sin';
      const actual = mapa.get(clave) || {
        nombre: p.transportistaNombre || 'Sin asignar',
        entregas: 0,
        recaudado: 0,
        efectivo: 0,
        transferencia: 0,
      };
      const v = Number(p.valor) || 0;
      actual.entregas += 1;
      actual.recaudado += v;
      if (String(p.metodoPago).toLowerCase() === 'transferencia') actual.transferencia += v;
      else actual.efectivo += v;
      mapa.set(clave, actual);
    });
    return Array.from(mapa.values()).sort((a, b) => b.recaudado - a.recaudado);
  }, [resumen.entregados]);

  const sinValor = resumen.entregados.filter((p) => !(Number(p.valor) > 0)).length;

  /* ---------------- CSV ---------------- */

  function descargarCsv() {
    const filas: string[][] = [
      ['Cierre de caja', fecha],
      [],
      ['Viajes finalizados', String(resumen.entregados.length)],
      ['Canceladas (creadas ese día)', String(resumen.cancelados.length)],
      ['En ruta (creadas ese día)', String(resumen.enRuta.length)],
      ['En espera (creadas ese día)', String(resumen.pendientes.length)],
      [],
      ['Recaudado efectivo', String(resumen.efectivo)],
      ['Recaudado transferencia', String(resumen.transferencia)],
      ['Recaudado sin medio', String(resumen.sinMedio)],
      ['Total recaudado', String(resumen.total)],
      ['Ticket promedio', String(resumen.ticket)],
      ['A tiempo (%)', String(resumen.aTiempo)],
      [],
      ['Nº', 'Hora de finalización', 'Pasajero', 'Destino', 'Transportista', 'Tipo de viaje', 'Pasajeros', 'Valor', 'Medio', 'Minutos reales', 'Estimado'],
    ];

    resumen.entregados.forEach((p) => {
      filas.push([
        numeroPedido(p.numero),
        formatearFechaHora(p.entregadoEn),
        p.cliente,
        p.destino,
        p.transportistaNombre || '',
        viajeTexto(p),
        String(Number(p.pasajeros) || ''),
        String(Number(p.valor) || 0),
        p.metodoPago || '',
        String(Number(p.minutosReales) || 0),
        String(Number(p.tiempoEstimado) || 0),
      ]);
    });

    const escapar = (valor: string) => '"' + String(valor).replace(/"/g, '""') + '"';
    const contenido = '\uFEFF' + filas.map((f) => f.map(escapar).join(';')).join('\r\n');
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = 'rutaya-cierre-' + fecha + '.csv';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(enlace.href);
    avisar('Descargamos el cierre del ' + fecha, 'ok');
  }

  const transportistasActivos = transportistas.filter((t) => estaActivo(t.activo));

  return (
    <div className="space-y-4">
      {/* Fecha y acciones */}
      <section className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">
            <span className="font-semibold text-tinta">Fecha del cierre</span>
            <input
              type="date"
              value={fecha}
              max={hoyClave()}
              onChange={(e) => setFecha(e.target.value || hoyClave())}
              className="mt-1 block min-h-[48px] rounded-boton border border-borde bg-white px-3 text-base font-semibold text-[#0F172A] outline-none focus:border-primario"
            />
          </label>
          <button
            type="button"
            onClick={() => setFecha(hoyClave())}
            className={`min-h-[48px] rounded-boton border px-3 text-sm font-bold ${
              fecha === hoyClave() ? 'border-primario bg-primario text-white' : 'border-borde bg-white text-tinta'
            }`}
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => setFecha(ayerClave())}
            className={`min-h-[48px] rounded-boton border px-3 text-sm font-bold ${
              fecha === ayerClave() ? 'border-primario bg-primario text-white' : 'border-borde bg-white text-tinta'
            }`}
          >
            Ayer
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void consultar(true)}
            disabled={refrescando}
            className="flex min-h-[48px] items-center gap-2 rounded-boton border border-borde bg-white px-4 text-sm font-bold text-tinta disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${refrescando ? 'animate-spin' : ''}`} />
            Actualizar
          </button>
          <button
            type="button"
            onClick={descargarCsv}
            disabled={!resumen.entregados.length}
            className="flex min-h-[48px] items-center gap-2 rounded-boton bg-primario px-4 text-sm font-bold text-white disabled:opacity-40"
          >
            <Download className="h-4 w-4" />
            Descargar CSV
          </button>
        </div>
      </section>

      {cargando ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-24 animate-pulse rounded-tarjeta bg-white" />
          ))}
        </div>
      ) : (
        <>
          {/* Dinero */}
          <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
                <Banknote className="h-5 w-5 text-libre" />
                Recaudado del día
              </h2>
              <span className="tnum font-titulo text-2xl font-extrabold text-libre">
                {dinero(resumen.total)}
              </span>
            </div>
            <p className="mt-1 text-xs text-secundario">
              Suma de las tarifas de las carreras finalizadas el {fecha}.
            </p>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-boton border border-borde px-3 py-2">
                <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-secundario">
                  <Banknote className="h-3.5 w-3.5" />
                  Efectivo
                </p>
                <p className="tnum font-titulo text-xl font-extrabold text-tinta">{dinero(resumen.efectivo)}</p>
              </div>
              <div className="rounded-boton border border-borde px-3 py-2">
                <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-secundario">
                  <Smartphone className="h-3.5 w-3.5" />
                  Transferencia
                </p>
                <p className="tnum font-titulo text-xl font-extrabold text-tinta">
                  {dinero(resumen.transferencia)}
                </p>
              </div>
              <div className="rounded-boton border border-borde px-3 py-2">
                <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-secundario">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Ticket promedio
                </p>
                <p className="tnum font-titulo text-xl font-extrabold text-tinta">{dinero(resumen.ticket)}</p>
              </div>
            </div>

            {resumen.sinMedio > 0 && (
              <p className="mt-2 rounded-boton bg-avisofondo px-3 py-2 text-xs font-medium text-aviso">
                {dinero(resumen.sinMedio)} de entregas sin medio de pago registrado.
              </p>
            )}
            {sinValor > 0 && (
              <p className="mt-2 text-xs text-secundario">
                {sinValor} viaje(s) sin valor a cobrar. No suman al total.
              </p>
            )}
          </section>

          {/* Conteos */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                clave: 'entregados',
                etiqueta: 'Finalizados',
                valor: resumen.entregados.length,
                icono: <CheckCircle2 className="h-5 w-5" />,
                color: 'text-libre',
              },
              {
                clave: 'cancelados',
                etiqueta: 'Canceladas',
                valor: resumen.cancelados.length,
                detalle: resumen.valorCancelado ? dinero(resumen.valorCancelado) + ' no cobrados' : '',
                icono: <XCircle className="h-5 w-5" />,
                color: 'text-ruta',
              },
              {
                clave: 'enruta',
                etiqueta: 'En ruta',
                valor: resumen.enRuta.length,
                icono: <Truck className="h-5 w-5" />,
                color: 'text-ruta',
              },
              {
                clave: 'pendientes',
                etiqueta: 'En espera',
                valor: resumen.pendientes.length,
                detalle: 'a tiempo ' + resumen.aTiempo + '%',
                icono: <CalendarDays className="h-5 w-5" />,
                color: 'text-aviso',
              },
            ].map((m, i) => (
              <motion.div
                key={m.clave}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.04 }}
                className="rounded-tarjeta border border-borde bg-superficie p-3 shadow-suave"
              >
                <p className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${m.color}`}>
                  {m.icono}
                  <span className="truncate">{m.etiqueta}</span>
                </p>
                <p className="tnum mt-2 font-titulo text-3xl font-extrabold text-tinta">{m.valor}</p>
                {'detalle' in m && m.detalle ? (
                  <p className="text-[11px] text-secundario">{m.detalle}</p>
                ) : null}
              </motion.div>
            ))}
          </section>

          {/* Por transportista */}
          <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
            <h2 className="font-titulo text-lg font-extrabold">Por transportista</h2>
            {porTransportista.length === 0 ? (
              <p className="mt-2 text-sm text-secundario">No hay entregas en esta fecha.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wide text-secundario">
                      <th className="pb-1 font-bold">Nombre</th>
                      <th className="pb-1 text-right font-bold">Entregas</th>
                      <th className="pb-1 text-right font-bold">Efectivo</th>
                      <th className="pb-1 text-right font-bold">Transfer.</th>
                      <th className="pb-1 text-right font-bold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {porTransportista.map((fila) => (
                      <tr key={fila.nombre} className="border-t border-borde">
                        <td className="max-w-[150px] truncate py-2 font-semibold text-tinta">{fila.nombre}</td>
                        <td className="tnum py-2 text-right">{fila.entregas}</td>
                        <td className="tnum py-2 text-right">{dinero(fila.efectivo)}</td>
                        <td className="tnum py-2 text-right">{dinero(fila.transferencia)}</td>
                        <td className="tnum py-2 text-right font-bold">{dinero(fila.recaudado)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Detalle de entregas */}
          <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
            <div className="flex items-center justify-between border-b border-borde px-4 py-3">
              <h2 className="font-titulo text-lg font-extrabold">Viajes finalizados</h2>
              <span className="rounded-full bg-base px-2 py-0.5 text-xs font-bold text-secundario">
                {resumen.entregados.length}
              </span>
            </div>

            {resumen.entregados.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Truck className="mx-auto mb-2 h-8 w-8 text-secundario" />
                <p className="font-semibold text-tinta">No hay viajes finalizados en esta fecha</p>
                <p className="mt-1 text-sm text-secundario">Elige otro día o revisa el historial.</p>
              </div>
            ) : (
              <ul className="divide-y divide-borde">
                {resumen.entregados.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="tnum text-sm font-bold text-tinta">
                        {numeroPedido(p.numero)} · {p.cliente}
                      </p>
                      <p className="truncate text-xs text-secundario">
                        {formatearFechaHora(p.entregadoEn)} · {p.transportistaNombre || 'sin asignar'} ·{' '}
                        {minutosTexto(p.minutosReales)}
                      </p>
                      <p className="text-[11px] font-semibold text-secundario">{viajeTexto(p)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tnum text-sm font-bold text-tinta">{dinero(p.valor)}</p>
                      <p className="text-[11px] font-semibold uppercase text-secundario">
                        {p.metodoPago || 'sin medio'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="pb-2 text-center text-[11px] text-secundario">
            {resumen.entregados.length} viajes finalizados el {fecha} · {creadasDelDia.length} carreras
            creadas ese día · {transportistasActivos.length} transportistas activos
          </p>
        </>
      )}
    </div>
  );
}
