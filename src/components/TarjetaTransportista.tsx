/**
 * RutaYa · tarjeta de un transportista ocupado (en ruta o no disponible).
 * Muestra el avance de la carrera y las acciones del operador.
 */

import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ChevronDown, Clock, MapPin, Phone } from 'lucide-react';
import type { Pedido, Transportista } from '../tipos';
import {
  avancePorcentaje,
  dinero,
  enlaceTel,
  enlaceWhatsApp,
  minutosTexto,
  numeroPedido,
  viajeTexto,
} from '../utils/formato';
import { minutosDesde } from '../utils/fechas';

interface Props {
  transportista: Transportista;
  pedido?: Pedido | null;
  onEntregar: (t: Transportista) => void;
  onCancelar: (pedido: Pedido) => void;
  onPonerLibre: (t: Transportista) => void;
  ocupado?: boolean;
}

export default function TarjetaTransportista({
  transportista,
  pedido,
  onEntregar,
  onCancelar,
  onPonerLibre,
  ocupado,
}: Props) {
  const enRuta = transportista.estado === 'en_ruta';
  const [menu, setMenu] = useState(false);
  const caja = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menu) return;
    const cerrar = (evento: MouseEvent) => {
      if (caja.current && !caja.current.contains(evento.target as Node)) setMenu(false);
    };
    document.addEventListener('mousedown', cerrar);
    return () => document.removeEventListener('mousedown', cerrar);
  }, [menu]);

  const estimado = Number(pedido?.tiempoEstimado) || 0;
  const transcurridos = pedido?.designadoEn ? minutosDesde(pedido.designadoEn) : 0;
  const avance = avancePorcentaje(transcurridos, estimado);
  const atrasado = enRuta && estimado > 0 && transcurridos > estimado;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={`rounded-tarjeta border bg-white p-3 shadow-suave ${
        enRuta
          ? atrasado
            ? 'border-ruta animate-latido'
            : 'border-ruta/40'
          : 'border-ndborde'
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            enRuta ? 'bg-rutafondo text-ruta' : 'bg-ndfondo text-nd'
          }`}
          aria-hidden="true"
        >
          {enRuta ? '🚚' : '·'}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`truncate font-semibold ${enRuta ? 'text-tinta' : 'text-nd/80'}`}>
              {transportista.nombre}
            </p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                enRuta ? 'bg-rutafondo text-ruta' : 'bg-ndfondo text-nd'
              }`}
            >
              {enRuta ? 'En ruta' : 'No disponible'}
            </span>
          </div>

          {enRuta && pedido && (
            <>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-secundario">
                <span className="tnum font-bold text-tinta">{numeroPedido(pedido.numero)}</span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  <span className="truncate">{pedido.destino}</span>
                </span>
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                {viajeTexto(pedido) && (
                  <span
                    className={`rounded-full px-2 py-0.5 font-bold uppercase ${
                      String(pedido.tipoViaje || '').toLowerCase() === 'expreso'
                        ? 'bg-aviso/15 text-aviso'
                        : 'bg-lienzo text-secundario'
                    }`}
                  >
                    {viajeTexto(pedido)}
                  </span>
                )}
                {Number(pedido.valor) > 0 && (
                  <span className="tnum font-bold text-tinta">{dinero(pedido.valor)}</span>
                )}
              </p>

              <div className="mt-2">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span
                    className={
                      atrasado ? 'text-ruta' : avance >= 80 ? 'text-aviso' : 'text-secundario'
                    }
                  >
                    <Clock className="mr-1 inline h-3.5 w-3.5" />
                    {transcurridos} de {minutosTexto(estimado)}
                  </span>
                  <span
                    className={`tnum font-bold ${
                      atrasado ? 'text-ruta' : avance >= 80 ? 'text-aviso' : 'text-libre'
                    }`}
                  >
                    {avance}%
                  </span>
                </div>
                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-lienzo">
                  <motion.div
                    className={`h-full rounded-full ${
                      atrasado ? 'bg-ruta' : avance >= 80 ? 'bg-aviso' : 'bg-libre'
                    }`}
                    initial={{ width: 0 }}
                    animate={{ width: Math.min(100, avance) + '%' }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                  />
                </div>
              </div>
            </>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            {transportista.telefono && (
              <a
                href={enlaceTel(transportista.telefono)}
                className="inline-flex items-center gap-1 font-medium text-primario hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {transportista.telefono}
              </a>
            )}
            {transportista.telefono && (
              <a
                href={enlaceWhatsApp(transportista.telefono)}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-libre hover:underline"
              >
                WhatsApp transportista
              </a>
            )}
            {enRuta && pedido?.clienteTelefono ? (
              <a
                href={enlaceWhatsApp(
                  pedido.clienteTelefono,
                  `Hola ${pedido.cliente}, soy tu conductor de RutaYa y voy en camino con tu carrera ${numeroPedido(pedido.numero)}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-full bg-libre px-2 py-0.5 font-bold text-white"
                title="Escribirle al pasajero por WhatsApp"
              >
                WhatsApp pasajero
              </a>
            ) : null}
          </div>
        </div>

        <div className="relative shrink-0" ref={caja}>
          <button
            type="button"
            onClick={() => setMenu((v) => !v)}
            disabled={ocupado}
            aria-haspopup="menu"
            aria-expanded={menu}
            aria-label={`Acciones para ${transportista.nombre}`}
            className="flex h-11 w-11 items-center justify-center rounded-boton border border-borde bg-white text-secundario hover:bg-lienzo disabled:opacity-50"
          >
            <ChevronDown className="h-5 w-5" />
          </button>

          {menu && (
            <div
              role="menu"
              className="absolute right-0 z-20 mt-1 w-56 overflow-hidden rounded-boton border border-borde bg-white shadow-flotante"
            >
              {enRuta && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onEntregar(transportista);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-semibold text-tinta hover:bg-lienzo"
                >
                  <CheckCircle2 className="h-4 w-4 text-libre" />
                  Finalizar viaje
                </button>
              )}
              {enRuta && pedido && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onCancelar(pedido);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-semibold text-ruta hover:bg-lienzo"
                >
                  Cancelar carrera
                </button>
              )}
              {!enRuta && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu(false);
                    onPonerLibre(transportista);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-3 text-left text-sm font-semibold text-libre hover:bg-lienzo"
                >
                  Poner libre
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
