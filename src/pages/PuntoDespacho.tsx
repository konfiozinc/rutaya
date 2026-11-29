/**
 * RutaYa · punto de despacho (solo administrador).
 *
 * RutaYa despacha viajes desde un sitio fijo (la Panadería Cabañas). Aquí el
 * dueño fija ese punto de dos maneras: con el GPS del teléfono estando en la
 * panadería, o escribiendo la latitud y la longitud que copió de Google Maps.
 * También decide si el viaje tiene tarifa fija.
 */

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Banknote, CheckCircle2, MapPin, Navigation, Store } from 'lucide-react';
import {
  fijarPunto,
  fijarTarifa,
  mensajeDeError,
  puntoDespacho,
  restablecerPunto,
  tarifa as leerTarifa,
} from '../api';
import type { PuntoDespacho } from '../tipos';
import { avisar } from '../components/Aviso';
import { guardarCache, leerCache } from '../store';
import { obtenerUbicacion, urlPunto } from '../utils/geo';
import { dinero } from '../utils/formato';

const CLAVE_PUNTO = 'punto-despacho';
const CLAVE_TARIFA = 'tarifa-por-defecto';

/** Precio por pasajero del viaje normal cuando el servidor no responde. */
const TARIFA_NORMAL = 3000;

/** Lee un número escrito a mano ("6,31" o "6.31"). Devuelve null si no sirve. */
function numeroEscrito(valor: string): number | null {
  const limpio = String(valor || '').replace(',', '.').trim();
  if (!limpio) return null;
  const n = Number(limpio);
  return isFinite(n) ? n : null;
}

export default function PuntoDespachoScreen() {
  const [punto, setPunto] = useState<PuntoDespacho | null>(() => leerCache<PuntoDespacho>(CLAVE_PUNTO));
  const [radio, setRadio] = useState<number>(300);
  const [cargando, setCargando] = useState(true);
  const [ubicando, setUbicando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const [previa, setPrevia] = useState<{ lat: number; lng: number; origen: 'gps' | 'manual'; precision?: number } | null>(null);

  /* Escritura manual de las coordenadas. */
  const [latTexto, setLatTexto] = useState('');
  const [lngTexto, setLngTexto] = useState('');

  /* Tarifa fija. */
  const [tarifaGuardada, setTarifaGuardada] = useState<number | null>(() => leerCache<number>(CLAVE_TARIFA));
  const [tarifaTexto, setTarifaTexto] = useState('');
  const [guardandoTarifa, setGuardandoTarifa] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const datos = await puntoDespacho();
      setPunto(datos.punto);
      setRadio(Number(datos.punto.radioMetros) || 300);
      setLatTexto(String(datos.punto.lat));
      setLngTexto(String(datos.punto.lng));
      guardarCache(CLAVE_PUNTO, datos.punto);
      setError('');
    } catch (problema) {
      setError(mensajeDeError(problema));
    } finally {
      setCargando(false);
    }
  }, []);

  const cargarTarifa = useCallback(async () => {
    try {
      const datos = await leerTarifa();
      const valor = Number(datos.tarifaNormalPasajero || datos.tarifaPorDefecto || 0) || null;
      setTarifaGuardada(valor);
      setTarifaTexto(valor ? String(valor) : '');
      if (valor) guardarCache(CLAVE_TARIFA, valor);
    } catch (problema) {
      // con el valor por defecto la pantalla sigue sirviendo
    }
  }, []);

  useEffect(() => {
    void cargar();
    void cargarTarifa();
  }, [cargar, cargarTarifa]);

  /** Lee el GPS del teléfono y lo deja listo para guardar. */
  async function usarMiUbicacion() {
    if (ubicando) return;
    setUbicando(true);
    setError('');
    try {
      const ubicacion = await obtenerUbicacion();
      setPrevia({ lat: ubicacion.lat, lng: ubicacion.lng, origen: 'gps', precision: ubicacion.precision });
      setLatTexto(String(ubicacion.lat));
      setLngTexto(String(ubicacion.lng));
      avisar('Ubicación leída. Revisa el mapa y guarda.', 'info');
    } catch (problema) {
      const mensaje = problema instanceof Error ? problema.message : 'No pudimos leer tu ubicación.';
      setError(mensaje);
      avisar(mensaje, 'error');
    } finally {
      setUbicando(false);
    }
  }

  /** Toma las coordenadas escritas a mano (las de Google Maps). */
  function usarCoordenadasEscritas() {
    const lat = numeroEscrito(latTexto);
    const lng = numeroEscrito(lngTexto);

    if (lat === null || lng === null) {
      setError('Escribe la latitud y la longitud con números, por ejemplo 6.3142402 y -75.5784407.');
      return;
    }
    if (Math.abs(lat) > 90) {
      setError('La latitud debe estar entre -90 y 90.');
      return;
    }
    if (Math.abs(lng) > 180) {
      setError('La longitud debe estar entre -180 y 180.');
      return;
    }

    setError('');
    setPrevia({ lat, lng, origen: 'manual' });
    avisar('Coordenadas listas. Confirma en el mapa y guarda.', 'info');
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
      setLatTexto(String(datos.punto.lat));
      setLngTexto(String(datos.punto.lng));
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
      setRadio(Number(datos.punto.radioMetros) || 300);
      setLatTexto(String(datos.punto.lat));
      setLngTexto(String(datos.punto.lng));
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

  async function guardarTarifa(valor: number | null) {
    if (guardandoTarifa) return;
    setGuardandoTarifa(true);
    setError('');
    try {
      const datos = await fijarTarifa(valor);
      const efectiva = Number(datos.tarifaNormalPasajero || datos.tarifaPorDefecto || 0) || null;
      setTarifaGuardada(efectiva);
      setTarifaTexto(efectiva ? String(efectiva) : '');
      if (efectiva) guardarCache(CLAVE_TARIFA, efectiva);
      avisar(datos.mensaje, 'ok');
    } catch (problema) {
      setError(mensajeDeError(problema));
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setGuardandoTarifa(false);
    }
  }

  const tarifaNumerica = numeroEscrito(tarifaTexto);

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
          Cambiar el punto
        </h2>
        <p className="mt-1 text-sm text-secundario">
          Dos maneras: con el GPS del teléfono estando en la panadería, o escribiendo las
          coordenadas que copiaste de Google Maps.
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

        {/* Coordenadas escritas a mano */}
        <div className="mt-4 rounded-boton border border-borde bg-lienzo p-3">
          <p className="text-sm font-bold text-tinta">Escribir las coordenadas</p>
          <p className="mt-0.5 text-xs text-secundario">
            En Google Maps: mantén pulsado el sitio, copia el par de números y pégalo aquí.
          </p>

          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label htmlFor="latitud" className="text-sm">
              <span className="font-semibold text-tinta">Latitud</span>
              <input
                id="latitud"
                inputMode="decimal"
                autoComplete="off"
                value={latTexto}
                onChange={(e) => setLatTexto(e.target.value)}
                placeholder="6.3142402"
                className="tnum mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              />
            </label>
            <label htmlFor="longitud" className="text-sm">
              <span className="font-semibold text-tinta">Longitud</span>
              <input
                id="longitud"
                inputMode="decimal"
                autoComplete="off"
                value={lngTexto}
                onChange={(e) => setLngTexto(e.target.value)}
                placeholder="-75.5784407"
                className="tnum mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={usarCoordenadasEscritas}
            className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-boton border-2 border-primario px-4 text-sm font-extrabold text-primario"
          >
            <CheckCircle2 className="h-4 w-4" />
            Usar estas coordenadas
          </button>
        </div>

        {previa && (
          <div className="mt-3 rounded-boton border border-libre/40 bg-librefondo p-3">
            <p className="text-sm font-bold text-libre">
              {previa.origen === 'gps' ? 'Ubicación del teléfono' : 'Coordenadas escritas'}
            </p>
            <p className="tnum mt-1 text-xs font-semibold text-tinta">
              {previa.lat.toFixed(6)}, {previa.lng.toFixed(6)}
            </p>
            {previa.origen === 'gps' && previa.precision !== undefined && (
              <p className="mt-0.5 text-xs text-secundario">
                Precisión del teléfono: ±{previa.precision} m
              </p>
            )}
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
              Con 300 m nadie tiene que estar pegado al mostrador. Súbelo si la señal del GPS es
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

      {/* Tarifas */}
      <section className="rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave">
        <h2 className="flex items-center gap-2 font-titulo text-lg font-extrabold">
          <Banknote className="h-5 w-5 text-libre" />
          Tarifas del viaje
        </h2>
        <p className="mt-1 text-sm text-secundario">
          <strong className="text-tinta">Viaje normal:</strong> el valor se calcula solo, precio por
          pasajero × pasajeros. El operador no lo escribe.
        </p>
        <p className="mt-1 text-sm text-secundario">
          <strong className="text-tinta">Viaje expreso:</strong> el operador escribe el valor, porque
          depende de la distancia.
        </p>

        <p className="mt-2 inline-block rounded-full bg-librefondo px-2 py-0.5 text-[11px] font-bold uppercase text-libre">
          {tarifaGuardada
            ? 'Normal: ' + dinero(tarifaGuardada) + ' por pasajero'
            : 'Normal: ' + dinero(TARIFA_NORMAL) + ' por pasajero (estándar)'}
        </p>

        <label htmlFor="tarifa" className="mt-3 block text-sm font-semibold text-tinta">
          Precio por pasajero del viaje normal
        </label>
        <div className="mt-1 flex items-center gap-2">
          <div className="flex min-h-[48px] flex-1 items-center gap-2 rounded-boton border border-borde bg-white px-3">
            <span className="text-base font-bold text-secundario">$</span>
            <input
              id="tarifa"
              inputMode="numeric"
              autoComplete="off"
              value={tarifaTexto}
              onChange={(e) => setTarifaTexto(e.target.value)}
              placeholder={String(TARIFA_NORMAL)}
              className="tnum w-full bg-transparent text-base font-bold text-[#0F172A] outline-none"
            />
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void guardarTarifa(tarifaNumerica && tarifaNumerica > 0 ? tarifaNumerica : null)}
            disabled={guardandoTarifa || !(tarifaNumerica && tarifaNumerica > 0)}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-boton bg-primario px-4 text-sm font-extrabold text-white disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            {guardandoTarifa ? 'Guardando…' : 'Guardar precio por pasajero'}
          </button>
          <button
            type="button"
            onClick={() => void guardarTarifa(null)}
            disabled={guardandoTarifa}
            className="min-h-[48px] rounded-boton border border-borde bg-white px-3 text-sm font-bold text-secundario disabled:opacity-60"
          >
            Volver a {dinero(TARIFA_NORMAL)}
          </button>
        </div>

        <p className="mt-2 text-xs text-secundario">
          Ejemplos: 1 pasajero {dinero((tarifaGuardada || TARIFA_NORMAL) * 1)} · 2 pasajeros{' '}
          {dinero((tarifaGuardada || TARIFA_NORMAL) * 2)} · 3 pasajeros{' '}
          {dinero((tarifaGuardada || TARIFA_NORMAL) * 3)}.
        </p>
      </section>

      <p className="px-1 text-xs text-secundario">
        Si un transportista intenta entrar a la fila fuera de este punto, la app le responde: «No
        puedes entrar a la fila. Debes estar en la Panadería Cabañas para hacer el turno.» El
        administrador sí puede ponerlo en la fila a mano desde Transportistas.
      </p>
    </div>
  );
}
