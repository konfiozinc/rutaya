/**
 * RutaYa · panel del transportista (rol usuario). Mobile-first.
 * Se refresca solo cada 8 s con miPanel() y avisa de las carreras nuevas con sonido.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  Clock,
  History,
  LogOut,
  MapPin,
  Navigation,
  Store,
  Truck,
} from 'lucide-react';
import {
  ApiError,
  entregado,
  estoyLibre,
  mensajeDeError,
  miPanel,
  noDisponible,
  puntoDespacho,
} from '../api';
import { useSesion } from '../App';
import {
  activarAudio,
  audioListo,
  detenerAlarma,
  sonarAlarma,
  tonoPrueba,
} from '../alarma';
import { guardarCache, leerCache } from '../store';
import type { MiPanel, Pedido, PuntoDespacho, Usuario } from '../tipos';
import { avisar } from '../components/Aviso';
import NuevaCarrera from '../components/NuevaCarrera';
import EstadoVivo from '../components/EstadoVivo';
import PieDePagina from '../components/PieDePagina';
import { activarPush, diagnosticoPush, soportePush, textoDiagnostico, tokenGuardado, type EstadoPush } from '../push';
import { firebaseConfigurado } from '../firebase-config';
import { minutosEntre, minutosDesde, formatearHora, formatearFechaHora, esHoy } from '../utils/fechas';
import {
  dinero,
  minutosTexto,
  numeroPedido,
  plural,
  tiempoRestanteTexto,
  urlMapa,
  viajeTexto,
} from '../utils/formato';
import { distanciaMetros, obtenerUbicacion, urlPunto } from '../utils/geo';
import { useRefrescoVivo } from '../utils/useRefrescoVivo';

const CLAVE_PANEL = 'panel-transportista';
const CLAVE_ULTIMO_AVISO = 'rutaya_ultimo_aviso';
const CLAVE_PUNTO = 'punto-despacho';

/** Punto de despacho de referencia, por si el servidor no responde todavía. */
const PUNTO_DE_RESPALDO: PuntoDespacho = {
  nombre: 'Panadería Cabañas',
  direccion: 'Cra 73 # 25a-62, Barrio París, Medellín',
  lat: 6.3142402,
  lng: -75.5784407,
  radioMetros: 300,
  activa: true,
  exacto: false,
};

interface Props {
  onSalir: () => void;
}

export default function PanelTransportista() {
  const { usuario, salir } = useSesion();
  const nombre = usuario?.nombre || 'transportista';
  const [panel, setPanel] = useState<MiPanel | null>(() => leerCache<MiPanel>(CLAVE_PANEL));
  const [verHistorial, setVerHistorial] = useState(false);
  const [audioOk, setAudioOk] = useState<boolean>(() => audioListo());
  const [hojaEntrega, setHojaEntrega] = useState(false);
  const [enviando, setEnviando] = useState<'' | 'libre' | 'noDisponible' | 'entregado'>('');
  const [carrera, setCarrera] = useState<Pedido | null>(null);
  const [cancelada, setCancelada] = useState<string>('');
  const [error, setError] = useState('');
  const [pantallaEncendida, setPantallaEncendida] = useState(true);
  const [reloj, setReloj] = useState(0);
  const [punto, setPunto] = useState<PuntoDespacho>(
    () => leerCache<PuntoDespacho>(CLAVE_PUNTO) || PUNTO_DE_RESPALDO,
  );
  const [ubicando, setUbicando] = useState(false);
  const [distancia, setDistancia] = useState<number | null>(null);
  /** Distancia medida cuando el punto rechazó el turno, para poder explicarlo. */
  const [rechazo, setRechazo] = useState<{ distancia: number; limite: number } | null>(null);
  const [pushEstado, setPushEstado] = useState<EstadoPush | ''>('');
  const [pushGuardado, setPushGuardado] = useState(false);
  const [pushMensaje, setPushMensaje] = useState('');
  const [pushOcupado, setPushOcupado] = useState(false);
  const [diagnosticoTexto, setDiagnosticoTexto] = useState('');
  const [diagnosticoCargando, setDiagnosticoCargando] = useState(false);
  const [diagnosticoCopiado, setDiagnosticoCopiado] = useState(false);

  const reducir = useReducedMotion();
  const sacudir = useRef<() => void>(() => {});
  const ultimoPedido = useRef<Pedido | null>(null);
  const entregando = useRef(false);
  const wakeLock = useRef<any>(null);

  /* Reloj para refrescar los minutos transcurridos sin pedir datos. */
  useEffect(() => {
    const t = window.setInterval(() => setReloj((n) => n + 1), 15000);
    return () => window.clearInterval(t);
  }, []);

  /* Punto de despacho vigente: el transportista debe saber dónde es el turno. */
  useEffect(() => {
    let vigente = true;
    void (async () => {
      try {
        const datos = await puntoDespacho();
        if (!vigente || !datos || !datos.punto) return;
        setPunto(datos.punto);
        guardarCache(CLAVE_PUNTO, datos.punto);
      } catch (problema) {
        // con el punto de respaldo la pantalla sigue funcionando
      }
    })();
    return () => {
      vigente = false;
    };
  }, []);

  /* ---------------- Aviso de carrera nueva ---------------- */

  const notificarSistema = useCallback(async (pedido: Pedido) => {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const opciones: any = {
        body: `${pedido.destino} · ${minutosTexto(pedido.tiempoEstimado)}`,
        requireInteraction: true,
        vibrate: [500, 200, 500, 200, 900],
        tag: 'rutaya-carrera',
      };
      const registro = await navigator.serviceWorker?.getRegistration();
      const titulo = `Nueva carrera ${numeroPedido(pedido.numero)}`;
      if (registro) await registro.showNotification(titulo, opciones);
      else new Notification(titulo, opciones);
    } catch (problema) {
      // sin notificación del sistema seguimos con la alarma en pantalla
    }
  }, []);

  const revisarCarrera = useCallback(
    (datos: MiPanel) => {
      const actual = datos.pedidoActual;
      const anterior = ultimoPedido.current;

      if (actual && actual.id) {
        let ultimoAvisado = '';
        try {
          ultimoAvisado = localStorage.getItem(CLAVE_ULTIMO_AVISO) || '';
        } catch (problema) {
          ultimoAvisado = '';
        }
        if (ultimoAvisado !== actual.id && !carrera) {
          setCarrera(actual);
          setCancelada('');
          try {
            localStorage.setItem(CLAVE_ULTIMO_AVISO, actual.id);
          } catch (problema) {
            // nada
          }
          void notificarSistema(actual);
        }
        ultimoPedido.current = actual;
        return;
      }

      // El pedido desapareció de miPanel:
      if (anterior && !entregando.current) {
        setCancelada(`La carrera ${numeroPedido(anterior.numero)} fue cancelada`);
        try {
          localStorage.removeItem(CLAVE_ULTIMO_AVISO);
        } catch (problema) {
          // nada
        }
      }
      ultimoPedido.current = null;
      setCarrera(null);
      detenerAlarma();
    },
    [carrera, notificarSistema],
  );

  const consultar = useCallback(async () => {
    const datos = await miPanel();
    guardarCache(CLAVE_PANEL, datos);
    setPanel(datos);
    revisarCarrera(datos);
    // Ojo: aquí NO se borra el error. El refresco automático cada 8 s tapaba los
    // mensajes de "no puedes entrar a la fila" antes de que se pudieran leer.
  }, [revisarCarrera]);

  const { refrescar } = useRefrescoVivo(consultar, 8000);

  /* Alarma y parpadeo del título mientras haya carrera sin ver. */
  useEffect(() => {
    if (!carrera) {
      document.title = 'RutaYa · Despacho de viajes';
      return;
    }
    const arranque = window.setTimeout(() => {
      sonarAlarma(() => sacudir.current());
    }, 60);

    let encendido = false;
    const parpadeo = window.setInterval(() => {
      encendido = !encendido;
      document.title = encendido ? '🔔 Nueva carrera' : 'RutaYa · Despacho de viajes';
    }, 900);

    return () => {
      window.clearTimeout(arranque);
      window.clearInterval(parpadeo);
      document.title = 'RutaYa · Despacho de viajes';
      detenerAlarma();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carrera?.id]);

  /* ---------------- Pantalla encendida ---------------- */

  const pedirWakeLock = useCallback(async () => {
    try {
      const api = (navigator as any).wakeLock;
      if (!api || !pantallaEncendida) return;
      wakeLock.current = await api.request('screen');
    } catch (problema) {
      // el navegador puede negarlo; no es grave
    }
  }, [pantallaEncendida]);

  useEffect(() => {
    const estado = panel?.transportista?.estado;
    const debeEstar = pantallaEncendida && (estado === 'libre' || estado === 'en_ruta');
    if (!debeEstar) {
      try {
        wakeLock.current?.release?.();
      } catch (problema) {
        // nada
      }
      wakeLock.current = null;
      return;
    }
    void pedirWakeLock();
    return () => {
      try {
        wakeLock.current?.release?.();
      } catch (problema) {
        // nada
      }
      wakeLock.current = null;
    };
  }, [panel?.transportista?.estado, pantallaEncendida, pedirWakeLock]);

  /* ---------------- Acciones ---------------- */

  /** Pide permiso y registra el dispositivo para los avisos push (Nivel B). */
  async function activarAvisos(silencioso = false) {
    if (pushOcupado) return;
    if (!silencioso) setPushOcupado(true);
    try {
      const resultado = await activarPush();
      setPushEstado(resultado.estado);
      setPushGuardado(resultado.guardado === true);
      setPushMensaje(resultado.mensaje || '');
      if (!silencioso && resultado.guardado === true) {
        avisar('Avisos activados: te sonará aunque tengas el celular bloqueado', 'ok');
      }
      if (!silencioso && resultado.guardado !== true) {
        avisar('No se pudo activar el aviso. Toca «Ver diagnóstico».', 'error');
      }
    } finally {
      if (!silencioso) setPushOcupado(false);
    }
  }

  /** Revisa el estado real del navegador y lo muestra en pantalla. */
  async function verDiagnostico() {
    if (diagnosticoCargando) return;
    setDiagnosticoCargando(true);
    setDiagnosticoCopiado(false);
    try {
      const informe = await diagnosticoPush();
      setDiagnosticoTexto(textoDiagnostico(informe));
    } catch (problema) {
      setDiagnosticoTexto(
        'No se pudo completar el diagnóstico: ' +
          (problema instanceof Error ? problema.message : String(problema)),
      );
    } finally {
      setDiagnosticoCargando(false);
    }
  }

  async function copiarDiagnostico() {
    try {
      await navigator.clipboard.writeText(diagnosticoTexto);
      setDiagnosticoCopiado(true);
    } catch (problema) {
      setDiagnosticoCopiado(false);
      avisar('No se pudo copiar. Toca y mantén el texto para seleccionarlo.', 'info');
    }
  }

  async function alTocarLibre() {
    activarAudio();
    setAudioOk(audioListo());
    void prepararNotificaciones();
    // Primer toque del transportista: se aprovecha para pedir el push (Nivel B).
    if (firebaseConfigurado() && !tokenGuardado()) void activarAvisos(true);
    setError('');
    setRechazo(null);

    // 1) Ubicación. RutaYa despacha desde un punto fijo: sin GPS no hay turno.
    setUbicando(true);
    setEnviando('libre');
    let ubicacion;
    try {
      ubicacion = await obtenerUbicacion();
    } catch (problema) {
      const mensaje =
        problema instanceof Error ? problema.message : 'No pudimos leer tu ubicación.';
      setError(mensaje);
      avisar(mensaje, 'error');
      setUbicando(false);
      setEnviando('');
      return;
    }
    setUbicando(false);

    // 2) El backend mide la distancia al punto y decide si entra a la fila.
    try {
      const respuesta = await estoyLibre({ lat: ubicacion.lat, lng: ubicacion.lng });
      if (respuesta.punto) {
        setPunto(respuesta.punto);
        guardarCache(CLAVE_PUNTO, respuesta.punto);
      }
      setDistancia(typeof respuesta.distancia === 'number' ? respuesta.distancia : null);
      setPanel((previo) =>
        previo
          ? {
              ...previo,
              transportista: respuesta.transportista,
              posicion: respuesta.posicion,
              enCola: respuesta.enCola,
            }
          : previo,
      );
      avisar(
        `Estás en la fila: puesto ${respuesta.posicion ?? '—'} de ${respuesta.enCola}`,
        'ok',
      );
      setError('');
      await refrescar();
    } catch (problema) {
      setDistancia(null);
      setError(mensajeDeError(problema));

      // Si el rechazo es por estar lejos, se explica con la distancia medida.
      if (problema instanceof ApiError && problema.code === 'FORBIDDEN') {
        const medida = distanciaMetros(ubicacion.lat, ubicacion.lng, punto.lat, punto.lng);
        setRechazo(isFinite(medida) ? { distancia: Math.round(medida), limite: punto.radioMetros } : null);
      }

      avisar(mensajeDeError(problema), 'error');
      await refrescar();
    } finally {
      setEnviando('');
    }
  }

  async function alSalirDeLaFila() {
    setEnviando('noDisponible');
    setError('');
    try {
      const respuesta = await noDisponible();
      setPanel((previo) => (previo ? { ...previo, transportista: respuesta.transportista, posicion: null } : previo));
      avisar('Quedaste como no disponible', 'info');
      await refrescar();
    } catch (problema) {
      setError(mensajeDeError(problema));
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setEnviando('');
    }
  }

  async function alEntregar(libre: boolean) {
    setEnviando('entregado');
    entregando.current = true;
    setHojaEntrega(false);
    setCarrera(null);
    detenerAlarma();
    setError('');
    try {
      const respuesta = await entregado({ libre });
      setPanel((previo) =>
        previo
          ? {
              ...previo,
              transportista: respuesta.transportista,
              pedidoActual: null,
              posicion: respuesta.posicion,
            }
          : previo,
      );
      avisar(
        libre ? 'Viaje finalizado. Quedaste libre al final de la fila.' : 'Viaje finalizado. Quedas no disponible.',
        'ok',
      );
      ultimoPedido.current = null;
      try {
        localStorage.removeItem(CLAVE_ULTIMO_AVISO);
      } catch (problema) {
        // nada
      }
      await refrescar();
    } catch (problema) {
      setError(mensajeDeError(problema));
      avisar(mensajeDeError(problema), 'error');
      await refrescar();
    } finally {
      setEnviando('');
      entregando.current = false;
    }
  }

  /* ---------------- Datos derivados ---------------- */

  const transportista = panel?.transportista;
  const estado = transportista?.estado || 'no_disponible';
  const pedido = panel?.pedidoActual || null;

  const carreraTiempos = useMemo(() => {
    if (!pedido?.designadoEn) return null;
    const estimado = Number(pedido.tiempoEstimado) || 0;
    const transcurridos = minutosDesde(pedido.designadoEn);
    return { estimado, transcurridos, ...tiempoRestanteTexto(transcurridos, estimado) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido?.designadoEn, pedido?.tiempoEstimado, reloj]);

  const historial = panel?.historial || [];

  return (
    <div className="min-h-[100dvh] bg-lienzo">
      {/* Encabezado */}
      <header className="zona-segura-arriba sticky top-0 z-30 border-b border-borde bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[60px] max-w-md items-center justify-between gap-2 px-4">
          <div className="min-w-0">
            <p className="truncate font-titulo text-lg font-extrabold leading-tight">
              Hola, {nombre.split(' ')[0]}
            </p>
            <EstadoVivo compacto />
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setVerHistorial((v) => !v)}
              className="flex min-h-[44px] items-center gap-1 rounded-boton px-2 text-sm font-semibold text-primario"
            >
              <History className="h-4 w-4" />
              {verHistorial ? 'Volver' : 'Mi historial'}
            </button>
            <button
              type="button"
              onClick={() => void salir()}
              aria-label="Cerrar sesión"
              className="flex h-11 w-11 items-center justify-center rounded-boton text-secundario"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-md px-4 pb-10 pt-4">
        {!audioOk && (
          <button
            type="button"
            onClick={() => {
              activarAudio();
              tonoPrueba();
              setAudioOk(audioListo());
              void prepararNotificaciones();
            }}
            className="mb-3 flex w-full items-center gap-3 rounded-tarjeta border border-aviso/40 bg-avisofondo px-4 py-3 text-left"
          >
            <Bell className="h-5 w-5 shrink-0 text-aviso" />
            <span className="text-sm font-semibold text-aviso">
              🔔 Toca aquí para activar el sonido de avisos
            </span>
          </button>
        )}

        {cancelada && (
          <div className="mb-3 flex items-start justify-between gap-2 rounded-tarjeta border border-ruta/30 bg-rutafondo px-4 py-3">
            <p className="text-sm font-semibold text-ruta">{cancelada}</p>
            <button
              type="button"
              onClick={() => setCancelada('')}
              className="text-xs font-bold text-ruta underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-tarjeta bg-ndfondo px-4 py-3">
            <p className="text-sm font-medium text-nd">{error}</p>
            {rechazo && (
              <>
                <p className="tnum mt-1 text-xs font-semibold text-nd">
                  El GPS te ubica a {rechazo.distancia} m del punto. El límite es {rechazo.limite} m.
                </p>
                <a
                  href={urlPunto(punto.lat, punto.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-nd underline underline-offset-2"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Ver dónde es el punto ({punto.nombre})
                </a>
              </>
            )}
          </div>
        )}

        {verHistorial ? (
          <section>
            <h2 className="mb-3 font-titulo text-xl font-extrabold">Mi historial</h2>
            {historial.length === 0 ? (
              <div className="rounded-tarjeta border border-dashed border-borde bg-white px-4 py-10 text-center">
                <Truck className="mx-auto mb-2 h-8 w-8 text-secundario" />
                <p className="font-semibold text-tinta">Aún no tienes carreras.</p>
                <p className="mt-1 text-sm text-secundario">Toca ESTOY LIBRE para empezar.</p>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {historial.map((p) => {
                  const estimado = Number(p.tiempoEstimado) || 0;
                  const real = Number(p.minutosReales) || 0;
                  const aTiempo = p.estado === 'entregado' && real <= estimado;
                  return (
                    <li key={p.id} className="rounded-tarjeta border border-borde bg-white p-3 shadow-suave">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="tnum font-titulo text-base font-extrabold">
                            {numeroPedido(p.numero)}
                          </p>
                          <p className="truncate text-sm font-semibold text-tinta">{p.cliente}</p>
                          <p className="truncate text-xs text-secundario">{p.destino}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                            p.estado === 'entregado'
                              ? 'bg-librefondo text-libre'
                              : p.estado === 'cancelado'
                                ? 'bg-rutafondo text-ruta'
                                : 'bg-lienzo text-secundario'
                          }`}
                        >
                          {p.estado === 'entregado' ? 'Finalizado' : p.estado === 'cancelado' ? 'Cancelado' : p.estado}
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-secundario">
                        <span>{formatearFechaHora(p.designadoEn || p.creadoEn)}</span>
                        {viajeTexto(p) && (
                          <span className="font-semibold text-tinta">{viajeTexto(p)}</span>
                        )}
                        {Number(p.valor) > 0 && (
                          <span className="tnum font-bold text-tinta">{dinero(p.valor)}</span>
                        )}
                        <span className="tnum">
                          Estimado {minutosTexto(estimado)} · Real {p.estado === 'entregado' ? minutosTexto(real) : '—'}
                        </span>
                        {p.estado === 'entregado' && (
                          <span className={aTiempo ? 'font-bold text-libre' : 'font-bold text-aviso'}>
                            {aTiempo ? '✓ A tiempo' : 'Tarde'}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : (
          <>
            {/* ---------- Tarjeta de estado ---------- */}
            <AnimatePresence mode="wait" initial={false}>
              {estado === 'no_disponible' && (
                <motion.section
                  key="no_disponible"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="flex flex-col items-center rounded-tarjeta border border-borde bg-white px-4 py-8 shadow-suave"
                >
                  <p className="text-center font-titulo text-2xl font-extrabold text-secundario">
                    No estás en la fila
                  </p>
                  <p className="mt-1 text-center text-sm text-secundario">
                    El turno se hace en el punto de despacho.
                  </p>

                  <div className="mt-4 w-full rounded-tarjeta border border-borde bg-lienzo px-4 py-3 text-left">
                    <p className="flex items-center gap-2 text-sm font-bold text-tinta">
                      <Store className="h-4 w-4 shrink-0 text-primario" />
                      {punto.nombre}
                    </p>
                    <p className="mt-1 text-xs text-secundario">{punto.direccion}</p>
                    <p className="mt-1 text-[11px] font-semibold text-secundario">
                      Solo puedes entrar a la fila si estás a menos de {punto.radioMetros} m.
                    </p>
                    <a
                      href={urlPunto(punto.lat, punto.lng)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primario underline underline-offset-2"
                    >
                      <Navigation className="h-3.5 w-3.5" />
                      Ver el punto en el mapa
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => void alTocarLibre()}
                    disabled={enviando === 'libre'}
                    className="relative mt-6 flex h-[220px] w-[220px] flex-col items-center justify-center gap-2 rounded-full bg-libre text-white shadow-flotante transition-transform active:scale-95 disabled:opacity-70"
                  >
                    {!reducir && (
                      <motion.span
                        className="pointer-events-none absolute inset-0 rounded-full bg-libre/40"
                        animate={{ scale: [1, 1.25], opacity: [0.5, 0] }}
                        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeOut' }}
                      />
                    )}
                    <CheckCircle2 className="h-10 w-10" />
                    <span className="font-titulo text-[28px] font-extrabold leading-none">ESTOY LIBRE</span>
                    <span className="px-6 text-center text-sm font-semibold text-white/90">
                      Toca para entrar a la fila
                    </span>
                  </button>
                  {enviando === 'libre' && (
                    <p className="mt-4 text-center text-sm font-semibold text-secundario">
                      {ubicando ? 'Leyendo tu ubicación…' : 'Entrando a la fila…'}
                    </p>
                  )}
                </motion.section>
              )}

              {estado === 'libre' && (
                <motion.section
                  key="libre"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="relative overflow-hidden rounded-tarjeta border-2 border-libre bg-librefondo px-4 py-8 text-center shadow-suave"
                >
                  {!reducir && (
                    <motion.span
                      className="pointer-events-none absolute inset-0 rounded-tarjeta border-4 border-libre"
                      animate={{ scale: [1, 1.08], opacity: [0.6, 0] }}
                      transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
                    />
                  )}
                  <p className="font-titulo text-[28px] font-extrabold text-libre">ESTÁS LIBRE</p>
                  <p className="tnum mt-2 text-xl font-bold text-tinta">
                    Puesto #{panel?.posicion ?? '—'} de {panel?.enCola ?? 0} en la fila
                  </p>
                  <p className="mt-1 text-sm font-medium text-secundario">
                    En fila desde {formatearHora(transportista?.enColaDesde)}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-libre">
                    {typeof distancia === 'number'
                      ? `A ${distancia} m de ${punto.nombre}`
                      : `Turno en ${punto.nombre}`}
                  </p>
                  {panel?.posicion === 1 && (
                    <p className="mt-3 inline-block rounded-full bg-libre px-4 py-1.5 text-sm font-bold text-white">
                      ¡Eres el siguiente!
                    </p>
                  )}
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => void alSalirDeLaFila()}
                      disabled={enviando === 'noDisponible'}
                      className="text-sm font-bold text-libre underline underline-offset-4 disabled:opacity-60"
                    >
                      Salir de la fila (no disponible)
                    </button>
                  </div>
                </motion.section>
              )}

              {estado === 'en_ruta' && (
                <motion.section
                  key="en_ruta"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3, ease: 'easeOut' }}
                  className="overflow-hidden rounded-tarjeta border-2 border-ruta bg-rutafondo shadow-suave"
                >
                  <div className="bg-ruta px-4 py-4 text-white">
                    <p className="text-sm font-bold uppercase tracking-widest text-white/80">
                      En ruta · Carrera {numeroPedido(pedido?.numero)}
                    </p>
                    <p className="mt-1 text-2xl font-extrabold leading-tight">{pedido?.cliente || '—'}</p>
                    <p className="mt-1 text-sm font-semibold text-white/85">
                      {viajeTexto(pedido)} · Cobrar {dinero(pedido?.valor)}
                    </p>
                  </div>

                  <div className="px-4 py-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-secundario">Destino</p>
                    <p className="mt-1 flex items-start gap-2 text-[26px] font-extrabold leading-tight text-tinta">
                      <MapPin className="mt-1.5 h-6 w-6 shrink-0 text-ruta" />
                      <span>{pedido?.destino || '—'}</span>
                    </p>

                    {pedido?.notas ? (
                      <p className="mt-3 rounded-boton bg-white px-3 py-2 text-sm text-tinta">{pedido.notas}</p>
                    ) : null}

                    {carreraTiempos && (
                      <p
                        className={`mt-4 rounded-boton px-3 py-2 text-base font-bold ${
                          carreraTiempos.atrasado
                            ? 'bg-ruta text-white'
                            : carreraTiempos.porVencer
                              ? 'bg-avisofondo text-aviso'
                              : 'bg-white text-libre'
                        }`}
                      >
                        <Clock className="mr-1 inline h-4 w-4" />
                        Tiempo estimado {minutosTexto(carreraTiempos.estimado)} · {carreraTiempos.texto}
                      </p>
                    )}

                    <a
                      href={urlMapa(pedido?.destino)}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-boton bg-tinta text-lg font-bold text-white"
                    >
                      <Navigation className="h-5 w-5" />
                      Abrir mapa
                    </a>

                    <button
                      type="button"
                      onClick={() => setHojaEntrega(true)}
                      disabled={enviando === 'entregado'}
                      className="mt-3 flex min-h-[72px] w-full items-center justify-center gap-3 rounded-boton bg-libre text-[22px] font-extrabold text-white shadow-flotante active:scale-[0.99] disabled:opacity-70"
                    >
                      <CheckCircle2 className="h-7 w-7" />
                      FINALIZAR VIAJE
                    </button>
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* Resumen de hoy */}
            <div className="mt-4 rounded-tarjeta border border-borde bg-white px-4 py-3 text-center shadow-suave">
              <p className="tnum text-base font-bold text-tinta">
                {plural(panel?.hoy.entregas ?? 0, 'entrega', 'entregas')} ·{' '}
                {minutosTexto(panel?.hoy.minutos ?? 0)} en ruta
              </p>
              <p className="text-xs text-secundario">Tu resumen de hoy</p>
            </div>

            {/* Últimas carreras */}
            {historial.length > 0 && (
              <section className="mt-6">
                <h2 className="mb-2 font-titulo text-base font-extrabold text-tinta">Últimas carreras</h2>
                <ul className="flex flex-col gap-2">
                  {historial.slice(0, 5).map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-boton border border-borde bg-white px-3 py-2 text-sm"
                    >
                      <span className="tnum font-bold">{numeroPedido(p.numero)}</span>
                      <span className="min-w-0 flex-1 truncate text-secundario">{p.cliente}</span>
                      <span className="text-xs text-secundario">{formatearHora(p.designadoEn || p.creadoEn)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Pantalla encendida */}
            {(estado === 'libre' || estado === 'en_ruta') && (
              <label className="mt-6 flex items-center justify-between gap-3 rounded-tarjeta border border-borde bg-white px-4 py-3">
                <span className="text-sm font-semibold text-tinta">Mantener pantalla encendida</span>
                <input
                  type="checkbox"
                  checked={pantallaEncendida}
                  onChange={(e) => setPantallaEncendida(e.target.checked)}
                  className="h-6 w-6 accent-[#16A34A]"
                />
              </label>
            )}

            {/* Avisos con el celular bloqueado (Nivel B: push) */}
            <div className="mt-3 rounded-tarjeta border border-borde bg-white px-4 py-3">
              <p className="text-sm font-semibold text-tinta">Avisos con el celular bloqueado</p>

              <p
                className={`mt-1 rounded-boton px-3 py-2 text-xs font-medium ${
                  pushEstado === 'registrado' && pushGuardado
                    ? 'bg-librefondo text-libre'
                    : pushEstado === ''
                      ? 'bg-blanco text-secundario'
                      : 'bg-avisofondo text-aviso'
                }`}
              >
                {pushEstado === 'registrado' && pushGuardado
                  ? 'Activados en este dispositivo.'
                  : pushMensaje ||
                    'Actívalos para que la carrera te llegue aunque el teléfono esté bloqueado.'}
              </p>

              {!(pushEstado === 'registrado' && pushGuardado) && (
                <button
                  type="button"
                  onClick={() => void activarAvisos()}
                  disabled={pushOcupado}
                  className="mt-2 flex min-h-[48px] w-full items-center justify-center rounded-boton bg-primario text-sm font-bold text-white disabled:opacity-60"
                >
                  {pushOcupado ? 'Activando…' : 'Activar avisos en segundo plano'}
                </button>
              )}

              <button
                type="button"
                onClick={() => void verDiagnostico()}
                disabled={diagnosticoCargando}
                className="mt-2 w-full text-center text-xs font-semibold text-secundario underline underline-offset-2 disabled:opacity-60"
              >
                {diagnosticoCargando ? 'Revisando…' : '¿No funciona? Ver diagnóstico'}
              </button>

              {diagnosticoTexto && (
                <div className="mt-2 rounded-boton border border-borde bg-lienzo p-3">
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-relaxed text-tinta">
                    {diagnosticoTexto}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void copiarDiagnostico()}
                    className="mt-2 min-h-[40px] w-full rounded-boton border border-borde bg-white text-xs font-bold text-tinta"
                  >
                    {diagnosticoCopiado ? 'Copiado ✓' : 'Copiar diagnóstico'}
                  </button>
                </div>
              )}
            </div>

            <PieDePagina compacto />

            {!transportista && (
              <div className="mt-4 rounded-tarjeta border border-aviso/40 bg-avisofondo px-4 py-3 text-sm font-medium text-aviso">
                Tu usuario no tiene ficha de transportista. Pide al administrador que te registre.
              </div>
            )}
          </>
        )}
      </main>

      {/* Pantalla completa de nueva carrera */}
      {carrera && (
        <NuevaCarrera
          pedido={carrera}
          onVer={() => {
            detenerAlarma();
            setCarrera(null);
          }}
          registrarSacudida={(fn) => {
            sacudir.current = fn;
          }}
        />
      )}

      {/* Hoja inferior de entrega */}
      <AnimatePresence>
        {hojaEntrega && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setHojaEntrega(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
            >
              <p className="text-center font-titulo text-lg font-extrabold">¿Cómo quedas?</p>
              <p className="mt-1 text-center text-sm text-secundario">
                Carrera {numeroPedido(pedido?.numero)} finalizada
              </p>

              <button
                type="button"
                onClick={() => void alEntregar(true)}
                disabled={enviando === 'entregado'}
                className="mt-4 flex min-h-[64px] w-full flex-col items-center justify-center rounded-boton bg-libre px-4 text-lg font-extrabold text-white disabled:opacity-70"
              >
                Finalicé y quedo libre
                <span className="text-xs font-semibold text-white/85">Vuelves al final de la fila</span>
              </button>

              <button
                type="button"
                onClick={() => void alEntregar(false)}
                disabled={enviando === 'entregado'}
                className="mt-2 flex min-h-[56px] w-full items-center justify-center rounded-boton border-2 border-borde px-4 text-base font-bold text-tinta disabled:opacity-70"
              >
                Finalicé, no disponible
              </button>

              <button
                type="button"
                onClick={() => setHojaEntrega(false)}
                className="mt-2 flex min-h-[48px] w-full items-center justify-center text-sm font-semibold text-secundario"
              >
                Cancelar
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Pide permiso de notificaciones y registra el service worker (todo dentro de try). */
async function prepararNotificaciones(): Promise<void> {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    if (Notification.permission === 'granted' && 'serviceWorker' in navigator) {
      await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js');
    }
  } catch (problema) {
    // sin notificaciones del sistema; la alarma en pantalla sigue funcionando
  }
}
