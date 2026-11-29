/**
 * RutaYa · pie de página con la firma de la agencia y los enlaces legales.
 * Se muestra en el acceso, en los paneles y en el panel del transportista.
 */

import { Link } from 'react-router-dom';

/** Monograma oficial de KONFÍO ZINC. */
function Monograma({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className || 'h-4 w-4'}>
      <path d="M8 7h10v13L32 7h8L25 23l16 18H28L18 29v12H8z" fill="currentColor" />
    </svg>
  );
}

interface Props {
  /** Versión de una línea para pantallas con poco alto. */
  compacto?: boolean;
}

export default function PieDePagina({ compacto = false }: Props) {
  return (
    <footer className={`border-t border-borde text-center ${compacto ? 'mt-6 pt-3' : 'mt-8 pt-4'}`}>
      <a
        href="https://konfiozinc.github.io/card/"
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-2 text-xs font-semibold text-secundario transition-colors hover:text-tinta"
        title="KONFÍO ZINC · soluciones digitales"
      >
        <Monograma className="h-4 w-4 text-[#00E5FF]" />
        Desarrollado por <span className="font-bold text-tinta">KONFÍO ZINC</span>
      </a>

      <nav
        aria-label="Información legal"
        className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pb-1 text-xs text-secundario"
      >
        <Link to="/privacidad" className="underline-offset-2 hover:text-primario hover:underline">
          Política de Privacidad
        </Link>
        <span aria-hidden="true">·</span>
        <Link to="/terminos" className="underline-offset-2 hover:text-primario hover:underline">
          Términos y Condiciones
        </Link>
      </nav>
    </footer>
  );
}
