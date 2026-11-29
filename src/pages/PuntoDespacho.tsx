/**
 * RutaYa · punto de despacho (solo administrador).
 *
 * RutaYa despacha viajes desde un sitio fijo (la Panadería Cabañas). Aquí el
 * dueño fija ese punto con las coordenadas del teléfono que tiene en la mano:
 * se para en la panadería, toca el botón y queda guardado. No hay que editar
 * latitud ni longitud a mano.
 */

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, MapPin, Navigation, Store } from 'lucide-react';
import { ApiError, fijarPunto, mensajeDeError, puntoDespacho, restablecerPunto } from '../api';
import type { PuntoDespacho } from '../tipos';
import { avisar } from '../components/Aviso';
import { guardarCache, leerCache } from '../store';
import { obtenerUbicacion, urlPunto } from '../utils/geo';

const CLAVE_PUNTO = 'punto-despacho';

export default function PuntoDespachoScreen() {
  const [punto, setPunto] = useState<PuntoDespacho | null>(() => leerCache<PuntoDespacho>(CLAVE_PUNTO));
  const [radio, setRadio] = useState<number>(250);
  const [cargando, setCargando] = useState(true);
  const [ubicando, setUbicando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [previa, setPrevia] = useState<{ lat: number; lng: number; precision: number } | null>(null);

  const cargar = useCallback(async () => {
    try {
      const datos = await puntoDespacho();
      setPunto(datos.punto);
      setRadio(Number(datos.punto.radioMetros) || 250);
      guardarCache(CLAVE_PUNTO, datos.punto);
      setError('');
    } catch (problema) {
      setError(mensajeDeError(problema));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  /** Lee el GPS del teléfono y lo deja listo para guardar. */
  async function usarMiUbicacion() {
    if (ubicando) return;
    setUbicando(true);
    setError('');
    try {
      const ubicacion = await obtenerUbicacion();
      setPrevia(ubicacion);
      avisar('Ubicación leída. Revisa el mapa y guarda.', 'info');
    } catch (problema) {
      const mensaje = problema instanceof Error ? problema.message : 'No pudimos leer tu ubicación.';
      setError(mensaje);
      avisar(mensaje, 'error');
    } finally {
      setUbicando(false);
    }
  }

  async function guardar() {
    if (!previa || guardando) return;
    setGuardando(true);
    setError('');
    try {
      const datos = await fijarPunto({ lat: previa.lat, lng: previa.lng, radioMetros: radio });
      setPunto(datos.punto);
      guardarCache(CLAVE_PUNTO, datos.punto);
      setPrevia(null);
      avisar('Punto de despacho guardado', 'ok');
    } catch (problema) {
      setError(mensajeDeError(problema));
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setGuardando(false);
    }
  }

  async function volverAlDeFabrica() {
    if (guardando) return;
    setGuardando(true);
    setError('');
    try {
      const datos = await restablecerPunto();
      setPunto(datos.punto);
      setRadio(Number(datos.punto.radioMetros) || 250);
      guardarCache(CLAVE_PUNTO, datos.punto);
      setPrevia(null);
      avisar('Se volvió al punto de referencia del sistema', 'info');
    } catch (problema) {
      setError(mensajeDeError(problema));
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Punto vigente */}
      <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
        <h2 className="flex items-center gap-2 font-titulo text-xl font-extrabold">
          <Store className="h-5 w-5 text-primario" />
          Punto de despacho
        </h2>
        <p className="mt-1 text-sm text-secundario">
          Los transportistas solo pueden entrar a la fila si están en este sitio. El sistema mide
          la distancia desde su celular.
        </p>

        {cargando && !punto ? (
          <p className="mt-4 text-sm text-secundario">Cargando…</p>
        ) : punto ? (
          <div className="mt-4 rounded-boton border border-borde bg-lienzo p-3">
            <p className="font-bold text-tinta">{punto.nombre}</p>
            <p className="mt-0.5 text-sm text-secundario">{punto.direccion}</p>
            <p className="tnum mt-2 text-xs font-semibold text-secundario">
              {punto.lat.toFixed(6)}, {punto.lng.toFixed(6)} · radio {punto.radioMetros} m
            </p>
            <p
              className={`mt-2 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                punto.exacto ? 'bg-librefondo text-libre' : 'bg-avisofondo text-aviso'
              }`}
            >
              {punto.exacto ? 'Fijado desde el teléfono' : 'Coordenada de referencia'}
            </p>
            {!punto.exacto && (
              <p className="mt-2 flex items-start gap-2 text-xs font-medium text-aviso">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                Esta coordenada es aproximada. Ve a la panadería y toca «Usar mi ubicación actual»
                para dejar el punto exacto.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={urlPunto(punto.lat, punto.lng)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[40px] items-center gap-1 rounded-boton border border-borde bg-white px-3 text-sm font-bold text-primario"
              >
                <Navigation className="h-4 w-4" />
                Ver en el mapa
              </a>
              {punto.exacto && (
                <button
                  type="button"
                  onClick={() => void volverAlDeFabrica()}
                  disabled={guardando}
                  className="min-h-[40px] rounded-boton border border-borde bg-white px-3 text-sm font-bold text-secundario disabled:opacity-60"
                >
                  Volver al de referencia
                </button>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-nd">{error || 'No se pudo leer el punto de despacho.'}</p>
        )}
      </section>

      {/* Fijar el punto */}
      <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
        <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
          <MapPin className="h-5 w-5 text-libre" />
          Fijar el punto desde mi teléfono
        </h2>
        <p className="mt-1 text-sm text-secundario">
          Párate en la panadería con este teléfono en la mano y toca el botón. Las coordenadas
          quedan guardadas para todos los transportistas.
        </p>

        <button
          type="button"
          onClick={() => void usarMiUbicacion()}
          disabled={ubicando}
          className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton bg-libre px-4 text-base font-extrabold text-white disabled:opacity-60"
        >
          <Navigation className="h-5 w-5" />
          {ubicando ? 'Leyendo tu ubicación…' : 'Usar mi ubicación actual'}
        </button>

        {previa && (
          <div className="mt-3 rounded-boton border border-libre/40 bg-librefondo p-3">
            <p className="text-sm font-bold text-libre">Ubicación leída</p>
            <p className="tnum mt-1 text-xs font-semibold text-tinta">
              {previa.lat.toFixed(6)}, {previa.lng.toFixed(6)}
            </p>
            <p className="mt-0.5 text-xs text-secundario">
              Precisión del teléfono: ±{previa.precision} m
            </p>
            <a
              href={urlPunto(previa.lat, previa.lng)}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-libre underline underline-offset-2"
            >
              <MapPin className="h-3.5 w-3.5" />
              Confirmar en el mapa antes de guardar
            </a>

            <label htmlFor="radio" className="mt-3 block text-sm font-semibold text-tinta">
              Radio permitido
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="radio"
                type="number"
                min={25}
                max={2000}
                value={radio}
                onChange={(e) => setRadio(Number(e.target.value))}
                className="tnum min-h-[48px] w-28 rounded-boton border border-borde bg-white px-3 text-base font-bold outline-none focus:border-primario"
              />
              <span className="text-sm text-secundario">metros</span>
            </div>
            <p className="mt-1 text-xs text-secundario">
              Con 250 m nadie tiene que estar pegado al mostrador. Súbelo si la señal del GPS es
              imprecisa en el barrio.
            </p>

            <button
              type="button"
              onClick={() => void guardar()}
              disabled={guardando}
              className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton bg-primario px-4 text-base font-extrabold text-white disabled:opacity-60"
            >
              <CheckCircle2 className="h-5 w-5" />
              {guardando ? 'Guardando…' : 'Guardar este punto'}
            </button>
          </div>
        )}

        {error && (
          <p className="mt-3 flex items-start gap-2 rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
        )}
      </section>

      <p className="px-1 text-xs text-secundario">
        Si un transportista intenta entrar a la fila fuera de este punto, la app le responde: «No
        puedes entrar a la fila. Debes estar en la Panadería Cabañas para hacer el turno.» El
        administrador sí puede ponerlo en la fila a mano desde Transportistas.
      </p>
    </div>
  );
}
