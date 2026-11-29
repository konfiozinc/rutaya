/**
 * RutaYa · fila de transportistas libres (el que llegó antes va primero).
 * Se usa en el panel de despacho.
 */

import { AnimatePresence, motion } from 'framer-motion';
import { Bike, CheckCircle2, Clock, Phone } from 'lucide-react';
import type { Transportista } from '../tipos';
import { enlaceTel, enlaceWhatsApp, esperaTexto, vehiculoTexto } from '../utils/formato';
import { minutosDesde } from '../utils/fechas';

interface Props {
  libres: Transportista[];
  onDesignar: (transportista: Transportista) => void;
  designandoId?: string | null;
  deshabilitado?: boolean;
}

export default function FilaLibres({ libres, onDesignar, designandoId, deshabilitado }: Props) {
  if (!libres.length) {
    return (
      <div className="rounded-tarjeta border border-dashed border-borde bg-white px-4 py-8 text-center">
        <Bike className="mx-auto mb-2 h-8 w-8 text-secundario" />
        <p className="font-semibold text-tinta">No hay transportistas libres ahora</p>
        <p className="mt-1 text-sm text-secundario">
          Puedes dejar la carrera en espera y despacharla cuando alguien quede libre.
        </p>
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      <AnimatePresence initial={false}>
        {libres.map((t, indice) => {
          const siguiente = indice === 0;
          const esperando = minutosDesde(t.enColaDesde);
          return (
            <motion.li
              key={t.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              className={`rounded-tarjeta border bg-white p-3 shadow-suave ${
                siguiente ? 'border-libre ring-1 ring-libre/30' : 'border-borde'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    siguiente ? 'bg-librefondo text-libre' : 'bg-lienzo text-secundario'
                  }`}
                  aria-hidden="true"
                >
                  {indice + 1}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold text-tinta">{t.nombre}</p>
                    {siguiente && (
                      <span className="rounded-full bg-librefondo px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-libre">
                        Siguiente
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-primario">
                      <Bike className="h-3.5 w-3.5" />
                      {vehiculoTexto(t) || 'sin vehículo registrado'}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secundario">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {esperaTexto(esperando)}
                    </span>
                    {t.telefono && (
                      <a
                        href={enlaceTel(t.telefono)}
                        className="inline-flex items-center gap-1 font-medium text-primario hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Phone className="h-3.5 w-3.5" />
                        {t.telefono}
                      </a>
                    )}
                    {t.telefono && (
                      <a
                        href={enlaceWhatsApp(t.telefono)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-libre hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDesignar(t)}
                  disabled={deshabilitado || designandoId === t.id}
                  className="flex min-h-[48px] shrink-0 items-center gap-2 rounded-boton bg-primario px-4 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {designandoId === t.id ? 'Despachando…' : 'Despachar'}
                </button>
              </div>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
