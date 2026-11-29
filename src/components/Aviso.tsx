/**
 * RutaYa · avisos flotantes (toasts).
 * Se llaman desde cualquier lugar con avisar('texto', 'ok' | 'error' | 'info').
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export type TipoAviso = 'ok' | 'error' | 'info';

interface Item {
  id: number;
  texto: string;
  tipo: TipoAviso;
}

let empujar: ((item: Item) => void) | null = null;
let secuencia = 0;

/** Muestra un aviso. No lanza nunca. */
export function avisar(texto: string, tipo: TipoAviso = 'ok'): void {
  if (!empujar) {
    // si la app aún no montó los avisos, al menos queda en consola
    if (tipo === 'error') console.warn(texto);
    return;
  }
  empujar({ id: ++secuencia, texto, tipo });
}

const estilos: Record<TipoAviso, { caja: string; icono: React.ReactNode }> = {
  ok: {
    caja: 'bg-white border-libre/40 text-tinta',
    icono: <CheckCircle2 className="h-5 w-5 shrink-0 text-libre" />,
  },
  error: {
    caja: 'bg-white border-ruta/40 text-tinta',
    icono: <AlertTriangle className="h-5 w-5 shrink-0 text-ruta" />,
  },
  info: {
    caja: 'bg-white border-primario/30 text-tinta',
    icono: <Info className="h-5 w-5 shrink-0 text-primario" />,
  },
};

export function Avisos() {
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    empujar = (item: Item) => {
      setItems((previos) => [...previos.slice(-2), item]);
      window.setTimeout(() => {
        setItems((previos) => previos.filter((i) => i.id !== item.id));
      }, 4500);
    };
    return () => {
      empujar = null;
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-20 z-[90] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:items-end sm:px-0"
      role="status"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {items.map((item) => (
          <motion.div
            key={item.id}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-tarjeta border px-4 py-3 shadow-flotante ${estilos[item.tipo].caja}`}
          >
            {estilos[item.tipo].icono}
            <p className="text-sm font-medium leading-snug">{item.texto}</p>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
