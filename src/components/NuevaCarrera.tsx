/**
 * RutaYa · pantalla completa de nueva carrera.
 * Rojo a pantalla completa, sacudida con cada tono y dos botones grandes.
 * La alarma la controla quien lo muestra (PanelTransportista) para no duplicarla.
 */

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, MapPin, Navigation } from 'lucide-react';
import type { Pedido } from '../tipos';
import { dinero, minutosTexto, numeroPedido, urlMapa, viajeTexto } from '../utils/formato';

interface Props {
  pedido: Pedido;
  onVer: () => void;
  /** Se llama en cada repetición de la alarma para sacudir la pantalla. */
  registrarSacudida?: (fn: () => void) => void;
}

export default function NuevaCarrera({ pedido, onVer, registrarSacudida }: Props) {
  const reducir = useReducedMotion();
  const [golpe, setGolpe] = useState(0);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  useEffect(() => {
    if (!registrarSacudida) return;
    registrarSacudida(() => {
      if (vivo.current) setGolpe((n) => n + 1);
    });
  }, [registrarSacudida]);

  const mapa = urlMapa(pedido.destino);

  return (
    <AnimatePresence>
      <motion.div
        key="nueva-carrera"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-[80] flex flex-col bg-ruta text-white"
        role="alertdialog"
        aria-modal="true"
        aria-label="Nueva carrera"
      >
        <motion.div
          key={golpe}
          animate={reducir ? { opacity: [1, 0.92, 1] } : { x: [0, -6, 6, -4, 0] }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
          className="zona-segura-arriba flex flex-1 flex-col overflow-y-auto px-5 py-6"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 300, damping: 20 }}
            className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center"
          >
            <p className="text-center text-sm font-bold uppercase tracking-[0.2em] text-white/80">
              Nueva carrera
            </p>
            <p className="mt-2 text-center font-titulo text-6xl font-extrabold leading-none">
              {numeroPedido(pedido.numero)}
            </p>

            {viajeTexto(pedido) ? (
              <p className="mx-auto mt-3 inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-sm font-bold text-white">
                {viajeTexto(pedido)}
              </p>
            ) : null}

            <div className="mt-8 rounded-tarjeta bg-white/15 p-4 backdrop-blur">
              <p className="text-xs font-bold uppercase tracking-wide text-white/70">Pasajero</p>
              <p className="mt-1 text-2xl font-bold leading-tight">{pedido.cliente}</p>

              <p className="mt-4 text-xs font-bold uppercase tracking-wide text-white/70">Destino</p>
              <p className="mt-1 flex items-start gap-2 text-2xl font-bold leading-snug">
                <MapPin className="mt-1 h-6 w-6 shrink-0" />
                <span>{pedido.destino}</span>
              </p>

              <p className="mt-4 text-lg font-semibold text-white/90">
                Tiempo estimado: {minutosTexto(pedido.tiempoEstimado)}
              </p>

              <p className="mt-1 text-lg font-bold text-white">
                Cobrar: {dinero(pedido.valor)}
              </p>

              {pedido.notas ? (
                <p className="mt-3 rounded-boton bg-white/10 px-3 py-2 text-sm text-white/90">
                  {pedido.notas}
                </p>
              ) : null}
            </div>
          </motion.div>

          <div className="mx-auto mt-6 w-full max-w-md space-y-3 pb-4">
            <button
              type="button"
              onClick={onVer}
              className="flex min-h-[64px] w-full items-center justify-center gap-3 rounded-boton bg-white text-xl font-extrabold text-ruta shadow-flotante active:scale-[0.99]"
            >
              <CheckCircle2 className="h-7 w-7" />
              Ver carrera
            </button>

            {mapa ? (
              <a
                href={mapa}
                target="_blank"
                rel="noreferrer"
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton border-2 border-white/70 text-lg font-bold text-white"
              >
                <Navigation className="h-5 w-5" />
                Abrir mapa
              </a>
            ) : null}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
