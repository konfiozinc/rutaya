/**
 * RutaYa · pantalla de acceso.
 * Nadie usa contraseña: se escribe el correo y llega un PIN de 6 dígitos.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Bike, Mail, ShieldCheck, Truck, UserPlus } from 'lucide-react';
import { ApiError, loginPin, mensajeDeError, requestPin } from '../api';
import { useSesion } from '../App';
import { activarAudio } from '../alarma';
import PieDePagina from '../components/PieDePagina';
import type { RegistroNuevo } from '../tipos';

type Paso = 'correo' | 'pin' | 'registro';

const SEGUNDOS_REENVIO = 60;

/** Vehículos que puede registrar un transportista. */
const VEHICULOS: Array<{ valor: string; etiqueta: string }> = [
  { valor: 'moto', etiqueta: 'Moto' },
  { valor: 'motocarro', etiqueta: 'Motocarro' },
  { valor: 'carro', etiqueta: 'Carro' },
  { valor: 'otro', etiqueta: 'Otro' },
];

const REGISTRO_VACIO = {
  nombre: '',
  ci: '',
  telefono: '',
  email: '',
  tipoVehiculo: '',
  placa: '',
  marca: '',
  color: '',
  modelo: '',
};

/** El teléfono debe tener al menos 7 dígitos. */
function digitos(valor: string): number {
  return String(valor || '').replace(/\D/g, '').length;
}

export default function Login() {
  const { entrar: iniciarSesion } = useSesion();
  const navegar = useNavigate();
  const [paso, setPaso] = useState<Paso>('correo');
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState<string[]>(['', '', '', '', '', '']);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [noRegistrado, setNoRegistrado] = useState(false);
  const [primeraVez, setPrimeraVez] = useState(false);
  const [faltan, setFaltan] = useState(SEGUNDOS_REENVIO);

  const [registro, setRegistro] = useState({ ...REGISTRO_VACIO });
  const [errorRegistro, setErrorRegistro] = useState('');

  const casillas = useRef<Array<HTMLInputElement | null>>([]);
  const enviandoPin = useRef(false);

  const correoValido = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()), [email]);
  const pinCompleto = pin.every((d) => d !== '');

  /* Cuenta regresiva del botón "Reenviar PIN". */
  useEffect(() => {
    if (paso !== 'pin') return;
    setFaltan(SEGUNDOS_REENVIO);
    const t = window.setInterval(() => {
      setFaltan((n) => (n > 0 ? n - 1 : 0));
    }, 1000);
    return () => window.clearInterval(t);
  }, [paso]);

  const pedirPin = useCallback(
    async (correo: string, datos?: RegistroNuevo) => {
      setCargando(true);
      setError('');
      setAviso('');
      setNoRegistrado(false);
      try {
        const respuesta = await requestPin(correo.trim().toLowerCase(), datos);
        setPrimeraVez(!!respuesta.primeraVez);
        setPaso('pin');
        setPin(['', '', '', '', '', '']);
        window.setTimeout(() => casillas.current[0]?.focus(), 120);
      } catch (problema) {
        const codigo = problema instanceof ApiError ? problema.code : 'ERROR';
        if (codigo === 'NOT_FOUND') {
          setNoRegistrado(true);
          setError(mensajeDeError(problema));
        } else if (codigo === 'RATE_LIMIT') {
          setError('Demasiados intentos, espera 10 minutos');
        } else if (codigo === 'FORBIDDEN' || codigo === 'CONFLICT' || codigo === 'BAD_REQUEST') {
          setError(mensajeDeError(problema));
        } else {
          setError(mensajeDeError(problema));
        }
      } finally {
        setCargando(false);
      }
    },
    [],
  );

  const entrar = useCallback(
    async (codigo?: string) => {
      const valor = (codigo ?? pin.join('')).replace(/\D/g, '');
      if (valor.length !== 6) return;
      if (enviandoPin.current) return;
      enviandoPin.current = true;
      setCargando(true);
      setError('');
      try {
        // El primer toque real del usuario aprovecha para desbloquear el audio.
        activarAudio();
        const sesion = await loginPin(email.trim().toLowerCase(), valor);
        iniciarSesion(sesion);
        navegar(sesion.usuario.rol === 'usuario' ? '/transportista' : '/pedidos', {
          replace: true,
        });
      } catch (problema) {
        const codigoError = problema instanceof ApiError ? problema.code : 'ERROR';
        if (codigoError === 'AUTH_FAILED') setError('PIN incorrecto o vencido');
        else if (codigoError === 'RATE_LIMIT') setError('Demasiados intentos, espera 10 minutos');
        else setError(mensajeDeError(problema));
        setPin(['', '', '', '', '', '']);
        window.setTimeout(() => casillas.current[0]?.focus(), 60);
      } finally {
        setCargando(false);
        enviandoPin.current = false;
      }
    },
    [email, pin, iniciarSesion, navegar],
  );

  /* Entra solo al completar los 6 dígitos. */
  useEffect(() => {
    if (paso === 'pin' && pinCompleto && !cargando) void entrar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinCompleto, paso]);

  function escribirDigito(indice: number, valor: string) {
    const limpio = valor.replace(/\D/g, '');
    if (!limpio) {
      setPin((previos) => previos.map((d, i) => (i === indice ? '' : d)));
      return;
    }
    setPin((previos) => {
      const nuevos = previos.slice();
      let posicion = indice;
      for (const caracter of limpio.split('')) {
        if (posicion > 5) break;
        nuevos[posicion] = caracter;
        posicion += 1;
      }
      return nuevos;
    });
    const siguiente = Math.min(5, indice + limpio.length);
    casillas.current[siguiente]?.focus();
  }

  function pegarPin(texto: string) {
    const soloNumeros = texto.replace(/\D/g, '').slice(0, 6);
    if (!soloNumeros) return;
    const nuevos = ['', '', '', '', '', ''];
    soloNumeros.split('').forEach((d, i) => {
      nuevos[i] = d;
    });
    setPin(nuevos);
    casillas.current[Math.min(5, soloNumeros.length - 1)]?.focus();
  }

  function alRetroceder(indice: number, evento: React.KeyboardEvent<HTMLInputElement>) {
    if (evento.key === 'Backspace' && !pin[indice] && indice > 0) {
      casillas.current[indice - 1]?.focus();
    }
    if (evento.key === 'ArrowLeft' && indice > 0) casillas.current[indice - 1]?.focus();
    if (evento.key === 'ArrowRight' && indice < 5) casillas.current[indice + 1]?.focus();
  }

  /**
   * Todos los datos son obligatorios. El registro solo se habilita cuando están
   * completos: sin vehículo no se puede despachar.
   */
  const faltantes = useMemo(() => {
    const lista: string[] = [];
    if (registro.nombre.trim().length < 3) lista.push('nombre completo');
    if (registro.ci.trim().length < 4) lista.push('cédula');
    if (digitos(registro.telefono) < 7) lista.push('teléfono con al menos 7 dígitos');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(registro.email.trim())) lista.push('correo válido');
    if (!registro.tipoVehiculo) lista.push('tipo de vehículo');
    if (registro.placa.trim().length < 4) lista.push('placa');
    if (!registro.marca.trim()) lista.push('marca');
    if (!registro.color.trim()) lista.push('color');
    if (!registro.modelo.trim()) lista.push('modelo');
    return lista;
  }, [registro]);

  const cuerpoRegistroValido = faltantes.length === 0;

  /** Arma el registro listo para el backend. */
  function registroParaEnviar(): RegistroNuevo {
    return {
      nombre: registro.nombre.trim(),
      ci: registro.ci.trim(),
      telefono: registro.telefono.trim(),
      tipoVehiculo: registro.tipoVehiculo,
      placa: registro.placa.trim().toUpperCase(),
      marca: registro.marca.trim(),
      color: registro.color.trim(),
      modelo: registro.modelo.trim(),
    };
  }

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-lienzo px-4 py-8">
      <div className="w-full max-w-md">
        {/* Marca */}
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-tarjeta bg-barra">
            <Truck className="h-8 w-8 text-libre" />
          </span>
          <h1 className="mt-3 font-titulo text-3xl font-extrabold tracking-tight">RutaYa</h1>
          <p className="mt-1 text-sm font-medium text-secundario">Despacho de viajes</p>
        </div>

        <div className="rounded-tarjeta border border-borde bg-superficie p-5 shadow-suave">
          <AnimatePresence mode="wait" initial={false}>
            {/* PASO 1 · correo */}
            {paso === 'correo' && (
              <motion.div
                key="correo"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="font-titulo text-xl font-extrabold">Entra con tu correo</h2>
                <p className="mt-1 text-sm text-secundario">
                  Te enviamos un PIN de 6 dígitos. Sin contraseñas.
                </p>

                <form
                  className="mt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!correoValido || cargando) return;
                    void pedirPin(email);
                  }}
                >
                  <label htmlFor="correo" className="text-sm font-semibold text-tinta">
                    Correo electrónico
                  </label>
                  <div className="mt-1 flex items-center gap-2 rounded-boton border border-borde bg-white px-3 focus-within:border-primario">
                    <Mail className="h-5 w-5 text-secundario" />
                    <input
                      id="correo"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tucorreo@ejemplo.com"
                      className="min-h-[48px] w-full bg-transparent text-base outline-none placeholder:text-secundario/60"
                    />
                  </div>

                  {error && (
                    <p className="mt-2 rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">
                      {error}
                    </p>
                  )}

                  {noRegistrado && (
                    <button
                      type="button"
                      onClick={() => {
                        setRegistro((r) => ({ ...r, email }));
                        setError('');
                        setPaso('registro');
                      }}
                      className="mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-boton border border-primario px-4 text-sm font-bold text-primario"
                    >
                      <UserPlus className="h-4 w-4" />
                      Registrarme como transportista
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={!correoValido || cargando}
                    className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-boton bg-primario px-4 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {cargando ? 'Enviando…' : 'Enviarme PIN'}
                    {!cargando && <ArrowRight className="h-5 w-5" />}
                  </button>
                </form>

                <div className="mt-5 border-t border-borde pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setRegistro((r) => ({ ...r, email: '' }));
                      setErrorRegistro('');
                      setPaso('registro');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 text-sm font-semibold text-primario"
                  >
                    <UserPlus className="h-4 w-4" />
                    Soy transportista nuevo
                  </button>
                </div>
              </motion.div>
            )}

            {/* PASO 2 · PIN */}
            {paso === 'pin' && (
              <motion.div
                key="pin"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="font-titulo text-xl font-extrabold">Revisa tu correo</h2>
                <p className="mt-1 text-sm text-secundario">
                  Te enviamos un PIN a <span className="font-semibold text-tinta">{email}</span>
                </p>

                {primeraVez && (
                  <p className="mt-3 flex items-start gap-2 rounded-boton bg-librefondo px-3 py-2 text-sm font-medium text-libre">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                    Eres el primero en entrar: quedarás como Administrador total.
                  </p>
                )}

                <form
                  className="mt-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void entrar();
                  }}
                >
                  <div
                    className="flex justify-between gap-2"
                    onPaste={(e) => {
                      const texto = e.clipboardData.getData('text');
                      if (/\d{3,}/.test(texto)) {
                        e.preventDefault();
                        pegarPin(texto);
                      }
                    }}
                  >
                    {pin.map((digito, indice) => (
                      <input
                        key={indice}
                        ref={(el) => {
                          casillas.current[indice] = el;
                        }}
                        value={digito}
                        onChange={(e) => escribirDigito(indice, e.target.value)}
                        onKeyDown={(e) => alRetroceder(indice, e)}
                        onFocus={(e) => e.target.select()}
                        inputMode="numeric"
                        autoComplete={indice === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        aria-label={`Dígito ${indice + 1} del PIN`}
                        className="tnum h-14 w-full rounded-boton border border-borde bg-white text-center text-2xl font-extrabold outline-none focus:border-primario"
                      />
                    ))}
                  </div>

                  {error && (
                    <p className="mt-3 rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!pinCompleto || cargando}
                    className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-boton bg-primario px-4 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {cargando ? 'Entrando…' : 'Entrar'}
                  </button>
                </form>

                <p className="mt-3 text-center text-xs text-secundario">Revisa también Spam.</p>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-borde pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setPaso('correo');
                      setPin(['', '', '', '', '', '']);
                      setError('');
                    }}
                    className="flex min-h-[44px] items-center gap-1 text-sm font-semibold text-secundario"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Cambiar correo
                  </button>

                  <button
                    type="button"
                    disabled={faltan > 0 || cargando}
                    onClick={() => void pedirPin(email)}
                    className="flex min-h-[44px] items-center text-sm font-semibold text-primario disabled:text-secundario/60"
                  >
                    {faltan > 0 ? `Reenviar PIN en ${faltan} s` : 'Reenviar PIN'}
                  </button>
                </div>
              </motion.div>
            )}

            {/* PASO 3 · registro de transportista */}
            {paso === 'registro' && (
              <motion.div
                key="registro"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
              >
                <h2 className="font-titulo text-xl font-extrabold">Soy transportista nuevo</h2>
                <p className="mt-1 text-sm text-secundario">
                  Llena tus datos y los de tu vehículo una sola vez. Después entras con tu correo
                  y un PIN.
                </p>

                <form
                  className="mt-4 space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!cuerpoRegistroValido) {
                      setErrorRegistro('Faltan datos: ' + faltantes.join(', ') + '.');
                      return;
                    }
                    setErrorRegistro('');
                    void pedirPin(registro.email, registroParaEnviar());
                  }}
                >
                  <div>
                    <label htmlFor="r-nombre" className="text-sm font-semibold text-tinta">
                      Nombre completo <span className="text-ruta" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="r-nombre"
                      value={registro.nombre}
                      onChange={(e) => setRegistro((r) => ({ ...r, nombre: e.target.value }))}
                      autoComplete="name"
                      required
                      aria-required="true"
                      placeholder="Juan Pérez"
                      className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="r-ci" className="text-sm font-semibold text-tinta">
                        Cédula <span className="text-ruta" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="r-ci"
                        value={registro.ci}
                        onChange={(e) => setRegistro((r) => ({ ...r, ci: e.target.value }))}
                        inputMode="numeric"
                        required
                        aria-required="true"
                        placeholder="7654321"
                        className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                      />
                    </div>
                    <div>
                      <label htmlFor="r-tel" className="text-sm font-semibold text-tinta">
                        WhatsApp <span className="text-ruta" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="r-tel"
                        type="tel"
                        value={registro.telefono}
                        onChange={(e) => setRegistro((r) => ({ ...r, telefono: e.target.value }))}
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        aria-required="true"
                        placeholder="320 641 1340"
                        aria-describedby="r-tel-ayuda"
                        className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                      />
                    </div>
                  </div>
                  <p id="r-tel-ayuda" className="-mt-1 text-xs text-secundario">
                    Es el número por el que te vamos a ubicar. Mínimo 7 dígitos.
                  </p>

                  <div>
                    <label htmlFor="r-email" className="text-sm font-semibold text-tinta">
                      Correo electrónico <span className="text-ruta" aria-hidden="true">*</span>
                    </label>
                    <input
                      id="r-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={registro.email}
                      onChange={(e) => setRegistro((r) => ({ ...r, email: e.target.value }))}
                      required
                      aria-required="true"
                      placeholder="tucorreo@ejemplo.com"
                      className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                    />
                  </div>

                  {/* Vehículo */}
                  <div className="rounded-boton border border-borde bg-lienzo p-3">
                    <p className="flex items-center gap-2 text-sm font-bold text-tinta">
                      <Bike className="h-4 w-4 text-primario" />
                      Tu vehículo
                    </p>

                    <label htmlFor="r-tipo" className="mt-2 block text-sm font-semibold text-tinta">
                      Tipo de vehículo <span className="text-ruta" aria-hidden="true">*</span>
                    </label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      {VEHICULOS.map((v) => (
                        <button
                          key={v.valor}
                          type="button"
                          onClick={() => setRegistro((r) => ({ ...r, tipoVehiculo: v.valor }))}
                          aria-pressed={registro.tipoVehiculo === v.valor}
                          className={`min-h-[48px] rounded-boton border text-sm font-bold transition-colors ${
                            registro.tipoVehiculo === v.valor
                              ? 'border-primario bg-primario text-white'
                              : 'border-borde bg-white text-tinta hover:border-primario/50'
                          }`}
                        >
                          {v.etiqueta}
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="r-placa" className="text-sm font-semibold text-tinta">
                          Placa <span className="text-ruta" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="r-placa"
                          value={registro.placa}
                          onChange={(e) => setRegistro((r) => ({ ...r, placa: e.target.value.toUpperCase() }))}
                          autoComplete="off"
                          autoCapitalize="characters"
                          required
                          aria-required="true"
                          placeholder="ABC12D"
                          className="tnum mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base uppercase outline-none focus:border-primario"
                        />
                      </div>
                      <div>
                        <label htmlFor="r-marca" className="text-sm font-semibold text-tinta">
                          Marca <span className="text-ruta" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="r-marca"
                          value={registro.marca}
                          onChange={(e) => setRegistro((r) => ({ ...r, marca: e.target.value }))}
                          autoComplete="off"
                          required
                          aria-required="true"
                          placeholder="Bajaj, Honda…"
                          className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                        />
                      </div>
                      <div>
                        <label htmlFor="r-color" className="text-sm font-semibold text-tinta">
                          Color <span className="text-ruta" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="r-color"
                          value={registro.color}
                          onChange={(e) => setRegistro((r) => ({ ...r, color: e.target.value }))}
                          autoComplete="off"
                          required
                          aria-required="true"
                          placeholder="Negro"
                          className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                        />
                      </div>
                      <div>
                        <label htmlFor="r-modelo" className="text-sm font-semibold text-tinta">
                          Modelo <span className="text-ruta" aria-hidden="true">*</span>
                        </label>
                        <input
                          id="r-modelo"
                          value={registro.modelo}
                          onChange={(e) => setRegistro((r) => ({ ...r, modelo: e.target.value }))}
                          autoComplete="off"
                          required
                          aria-required="true"
                          placeholder="2021 / Boxer"
                          className="mt-1 min-h-[48px] w-full rounded-boton border border-borde bg-white px-3 text-base outline-none focus:border-primario"
                        />
                      </div>
                    </div>
                  </div>

                  {(errorRegistro || error) && (
                    <p className="rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">
                      {errorRegistro || error}
                    </p>
                  )}

                  {!cuerpoRegistroValido && faltantes.length > 0 && (
                    <p className="text-xs font-semibold text-secundario">
                      Falta: {faltantes.join(', ')}.
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={!cuerpoRegistroValido || cargando}
                    className="flex min-h-[52px] w-full items-center justify-center rounded-boton bg-primario px-4 text-base font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {cargando ? 'Enviando…' : 'Enviarme PIN'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaso('correo');
                      setError('');
                      setErrorRegistro('');
                    }}
                    className="flex min-h-[44px] w-full items-center justify-center gap-1 text-sm font-semibold text-secundario"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Volver
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <p className="mt-4 text-center text-xs text-secundario">
          {aviso || 'Tu sesión se mantiene abierta 30 días en este dispositivo.'}
        </p>

        <PieDePagina compacto />
      </div>
    </div>
  );
}
