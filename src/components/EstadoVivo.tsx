/**
 * RutaYa · indicador "En vivo" / "Reconectando…".
 * Verde cuando el último refresco salió bien; gris cuando falló 3 veces seguidas.
 */

import { useConexion } from '../utils/useRefrescoVivo';

export default function EstadoVivo({ compacto = false }: { compacto?: boolean }) {
  const vivo = useConexion();

  return (
    <div
      className="flex items-center gap-2 text-xs font-semibold tracking-wide"
      title={vivo ? 'Los datos se están actualizando solos' : 'Sin conexión con el servidor. Reintentando…'}
    >
      <span className="relative flex h-2.5 w-2.5">
        {vivo && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-libre opacity-60" />
        )}
        <span
          className={`relative inline-flex h-2.5 w-2.5 rounded-full ${vivo ? 'bg-libre' : 'bg-secundario'}`}
        />
      </span>
      <span className={vivo ? 'text-libre' : 'text-secundario'}>
        {vivo ? 'En vivo' : compacto ? 'Reconectando' : 'Reconectando…'}
      </span>
    </div>
  );
}
