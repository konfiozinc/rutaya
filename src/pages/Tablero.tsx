/**
 * RutaYa · tablero en vivo (admin y operador).
 * Todo se calcula en el navegador con la zona de America/La Paz.
 */

import { useCallback, useMemo, useState } from 'react';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import { Bike, CheckCircle2, Clock, MapPin, Timer, TrendingUp, Truck, Users } from 'lucide-react';
import { batch } from '../api';
import type { ListaRespuesta, OpcionLista, Pedido, ResultadoLote, Transportista } from '../tipos';
import { claveLista, guardarCache, leerCache } from '../store';
import { avisar } from '../components/Aviso';
import { minutosTexto, numeroPedido, porcentaje } from '../utils/formato';
import { claveDia, horaDelDia, minutosDesde, hoyClave } from '../utils/fechas';
import { useRefrescoVivo } from '../utils/useRefrescoVivo';

const OPTS_TRANSPORTISTAS: OpcionLista = { sort: 'nombre', limit: 500 };
const OPTS_PEDIDOS: OpcionLista = { sort: 'numero', desc: true, limit: 500 };
const CLAVE_TRANSPORTISTAS = claveLista('transportistas', OPTS_TRANSPORTISTAS);
const CLAVE_PEDIDOS = claveLista('pedidos', OPTS_PEDIDOS);

const HORA_INICIO = 7;
const HORA_FIN = 23;

function estaActivo(valor: boolean | string | number): boolean {
  if (valor === true || valor === 1) return true;
  if (valor === false || valor === 0) return false;
  const t = String(valor).trim().toLowerCase();
  return t !== '' && t !== 'false' && t !== 'no' && t !== '0';
}

/** Número que cuenta hasta su valor en 600 ms. */
function NumeroAnimado({ valor, sufijo = '' }: { valor: number; sufijo?: string }) {
  const [mostrado, setMostrado] = useState(0);

  useEffect(() => {
    let cuadro = 0;
    const inicio = performance.now();
    const duracion = 600;
    const paso = (ahora: number) => {
      const avance = Math.min(1, (ahora - inicio) / duracion);
      const suavizado = 1 - Math.pow(1 - avance, 3);
      setMostrado(Math.round(valor * suavizado));
      if (avance < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [valor]);

  return (
    <span className="tnum">
      {mostrado}
      {sufijo}
    </span>
  );
}

interface Metrica {
  clave: string;
  etiqueta: string;
  valor: number;
  sufijo?: string;
  detalle?: string;
  icono: React.ReactNode;
  color: string;
}

export default function Tablero() {
  const guardadoT = leerCache<ListaRespuesta<Transportista>>(CLAVE_TRANSPORTISTAS);
  const guardadoP = leerCache<ListaRespuesta<Pedido>>(CLAVE_PEDIDOS);

  const [transportistas, setTransportistas] = useState<Transportista[]>(guardadoT?.items || []);
  const [pedidos, setPedidos] = useState<Pedido[]>(guardadoP?.items || []);
  const [reloj, setReloj] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setReloj((n) => n + 1), 20000);
    return () => window.clearInterval(t);
  }, []);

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
    if (!listaT.ok && !listaP.ok) throw new Error('Sin datos');
  }, []);

  useRefrescoVivo(consultar, 8000);

  const activos = useMemo(() => transportistas.filter((t) => estaActivo(t.activo)), [transportistas]);

  const libres = useMemo(
    () =>
      activos
        .filter((t) => t.estado === 'libre')
        .sort((a, b) => String(a.enColaDesde || '').localeCompare(String(b.enColaDesde || ''))),
    [activos],
  );
  const enRuta = useMemo(() => activos.filter((t) => t.estado === 'en_ruta'), [activos]);
  const noDisponibles = useMemo(() => activos.filter((t) => t.estado === 'no_disponible'), [activos]);

  const pendientes = useMemo(
    () => pedidos.filter((p) => p.estado === 'pendiente'),
    [pedidos],
  );

  const entregadosHoy = useMemo(
    () =>
      pedidos.filter(
        (p) => p.estado === 'entregado' && claveDia(p.entregadoEn) === hoyClave(),
      ),
    [pedidos],
  );

  const estadisticas = useMemo(() => {
    const total = entregadosHoy.length;
    if (!total) {
      return { total: 0, promedioReal: 0, promedioEstimado: 0, aTiempo: 0 };
    }
    let sumaReal = 0;
    let sumaEstimado = 0;
    let aTiempo = 0;
    entregadosHoy.forEach((p) => {
      const real = Number(p.minutosReales) || 0;
      const estimado = Number(p.tiempoEstimado) || 0;
      sumaReal += real;
      sumaEstimado += estimado;
      if (estimado > 0 && real <= estimado) aTiempo += 1;
    });
    return {
      total,
      promedioReal: Math.round(sumaReal / total),
      promedioEstimado: Math.round(sumaEstimado / total),
      aTiempo: porcentaje(aTiempo, total),
    };
  }, [entregadosHoy]);

  const porHora = useMemo(() => {
    const barras: Array<{ hora: number; cuantas: number }> = [];
    for (let h = HORA_INICIO; h <= HORA_FIN; h += 1) barras.push({ hora: h, cuantas: 0 });
    entregadosHoy.forEach((p) => {
      const h = horaDelDia(p.entregadoEn);
      const posicion = barras.findIndex((b) => b.hora === h);
      if (posicion >= 0) barras[posicion].cuantas += 1;
    });
    return barras;
  }, [entregadosHoy]);

  const maxHora = useMemo(
    () => porHora.reduce((maximo, b) => Math.max(maximo, b.cuantas), 0),
    [porHora],
  );

  const porTransportista = useMemo(() => {
    const mapa = new Map<string, { nombre: string; entregas: number; suma: number; aTiempo: number }>();
    entregadosHoy.forEach((p) => {
      const clave = p.transportistaId || 'sin';
      const actual = mapa.get(clave) || {
        nombre: p.transportistaNombre || 'Sin nombre',
        entregas: 0,
        suma: 0,
        aTiempo: 0,
      };
      const real = Number(p.minutosReales) || 0;
      const estimado = Number(p.tiempoEstimado) || 0;
      actual.entregas += 1;
      actual.suma += real;
      if (estimado > 0 && real <= estimado) actual.aTiempo += 1;
      mapa.set(clave, actual);
    });
    return Array.from(mapa.values())
      .map((v) => ({
        nombre: v.nombre,
        entregas: v.entregas,
        promedio: Math.round(v.suma / v.entregas),
        aTiempo: porcentaje(v.aTiempo, v.entregas),
      }))
      .sort((a, b) => b.entregas - a.entregas);
  }, [entregadosHoy]);

  const pedidoDe = useCallback(
    (id: string) => pedidos.find((p) => p.id === id) || null,
    [pedidos],
  );

  const metricas: Metrica[] = [
    {
      clave: 'libres',
      etiqueta: 'Libres',
      valor: libres.length,
      icono: <Bike className="h-5 w-5" />,
      color: 'text-libre',
    },
    {
      clave: 'ruta',
      etiqueta: 'En ruta',
      valor: enRuta.length,
      icono: <Truck className="h-5 w-5" />,
      color: 'text-ruta',
    },
    {
      clave: 'nd',
      etiqueta: 'No disponibles',
      valor: noDisponibles.length,
      icono: <Users className="h-5 w-5" />,
      color: 'text-nd',
    },
    {
      clave: 'pend',
      etiqueta: 'Pendientes',
      valor: pendientes.length,
      icono: <Clock className="h-5 w-5" />,
      color: 'text-aviso',
    },
    {
      clave: 'hoy',
      etiqueta: 'Entregados hoy',
      valor: estadisticas.total,
      icono: <CheckCircle2 className="h-5 w-5" />,
      color: 'text-libre',
    },
    {
      clave: 'prom',
      etiqueta: 'Tiempo promedio hoy',
      valor: estadisticas.promedioReal,
      sufijo: ' min',
      detalle: estadisticas.total ? `estimado ${minutosTexto(estadisticas.promedioEstimado)}` : 'sin entregas',
      icono: <Timer className="h-5 w-5" />,
      color: 'text-primario',
    },
    {
      clave: 'pct',
      etiqueta: 'A tiempo hoy',
      valor: estadisticas.aTiempo,
      sufijo: '%',
      detalle: estadisticas.total ? `${estadisticas.total} entregas` : 'sin datos',
      icono: <TrendingUp className="h-5 w-5" />,
      color: 'text-libre',
    },
  ];

  return (
    <div className="space-y-4">
      {/* Métricas */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {metricas.map((m, indice) => (
          <motion.div
            key={m.clave}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: indice * 0.04, ease: 'easeOut' }}
            className="rounded-tarjeta border border-borde bg-superficie p-3 shadow-suave"
          >
            <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${m.color}`}>
              {m.icono}
              <span className="truncate">{m.etiqueta}</span>
            </div>
            <p className="mt-2 font-titulo text-3xl font-extrabold text-tinta">
              <NumeroAnimado valor={m.valor} sufijo={m.sufijo} />
            </p>
            {m.detalle && <p className="text-[11px] text-secundario">{m.detalle}</p>}
          </motion.div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* En ruta ahora */}
        <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="font-titulo text-lg font-extrabold">En ruta ahora</h2>
          {enRuta.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">Nadie está en ruta en este momento.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {enRuta.map((t) => {
                const pedido = pedidoDe(t.pedidoActualId);
                const estimado = Number(pedido?.tiempoEstimado) || 0;
                const transcurridos = pedido?.designadoEn ? minutosDesde(pedido.designadoEn) : 0;
                const avance = estimado > 0 ? Math.min(100, Math.round((transcurridos / estimado) * 100)) : 0;
                const atrasado = estimado > 0 && transcurridos > estimado;
                return (
                  <li key={t.id} className="rounded-boton border border-borde p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-tinta">{t.nombre}</p>
                        <p className="truncate text-xs text-secundario">
                          {pedido ? `${numeroPedido(pedido.numero)} · ${pedido.cliente}` : 'Sin carrera'}
                        </p>
                      </div>
                      <span
                        className={`tnum shrink-0 text-sm font-bold ${atrasado ? 'text-ruta' : 'text-secundario'}`}
                      >
                        {transcurridos}/{estimado} min
                      </span>
                    </div>
                    {pedido?.destino && (
                      <p className="mt-1 flex items-center gap-1 truncate text-xs text-secundario">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {pedido.destino}
                      </p>
                    )}
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-lienzo">
                      <div
                        className={`h-full rounded-full ${
                          atrasado ? 'bg-ruta' : avance >= 80 ? 'bg-aviso' : 'bg-libre'
                        }`}
                        style={{ width: avance + '%' }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Fila actual */}
        <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="font-titulo text-lg font-extrabold">Fila actual</h2>
          {libres.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">La fila está vacía.</p>
          ) : (
            <ol className="mt-3 space-y-1.5">
              {libres.map((t, i) => (
                <li
                  key={t.id}
                  className={`flex items-center justify-between gap-2 rounded-boton px-3 py-2 ${
                    i === 0 ? 'bg-librefondo' : 'bg-lienzo'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={`tnum flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        i === 0 ? 'bg-libre text-white' : 'bg-white text-secundario'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="truncate text-sm font-semibold text-tinta">{t.nombre}</span>
                  </span>
                  <span className="shrink-0 text-xs text-secundario">
                    hace {minutosDesde(t.enColaDesde)} min
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Hoy por transportista */}
        <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="font-titulo text-lg font-extrabold">Hoy por transportista</h2>
          {porTransportista.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">Todavía no hay entregas hoy.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-secundario">
                  <th className="pb-1 font-bold">Nombre</th>
                  <th className="pb-1 text-right font-bold">Entregas</th>
                  <th className="pb-1 text-right font-bold">Prom.</th>
                  <th className="pb-1 text-right font-bold">A tiempo</th>
                </tr>
              </thead>
              <tbody>
                {porTransportista.map((fila) => (
                  <tr key={fila.nombre} className="border-t border-borde">
                    <td className="max-w-[140px] truncate py-2 font-semibold text-tinta">{fila.nombre}</td>
                    <td className="tnum py-2 text-right">{fila.entregas}</td>
                    <td className="tnum py-2 text-right">{fila.promedio} min</td>
                    <td
                      className={`tnum py-2 text-right font-bold ${
                        fila.aTiempo >= 80 ? 'text-libre' : fila.aTiempo >= 50 ? 'text-aviso' : 'text-ruta'
                      }`}
                    >
                      {fila.aTiempo}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Entregas por hora */}
        <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
          <h2 className="font-titulo text-lg font-extrabold">Entregas por hora (hoy)</h2>
          <div className="mt-3 flex h-32 items-end gap-1" aria-hidden="true">
            {porHora.map((b) => {
              const altura = maxHora > 0 ? Math.max(4, Math.round((b.cuantas / maxHora) * 100)) : 4;
              return (
                <div key={b.hora} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <div
                    className={`w-full rounded-t ${b.cuantas > 0 ? 'bg-primario' : 'bg-lienzo'}`}
                    style={{ height: altura + '%' }}
                    title={`${b.hora}:00 · ${b.cuantas}`}
                  />
                  {b.hora % 2 === 1 && <span className="tnum text-[9px] text-secundario">{b.hora}</span>}
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-secundario">
            De {HORA_INICIO}:00 a {HORA_FIN}:00, hora de Colombia.
          </p>
        </section>
      </div>
    </div>
  );
}
