/**
 * RutaYa · rutas hash y sesión.
 *
 * El router se crea con createHashRouter (NO BrowserRouter) porque la app se
 * publica en GitHub Pages bajo https://usuario.github.io/rutaya/ y las rutas
 * quedan así: https://usuario.github.io/rutaya/#/pedidos
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Navigate, Outlet, useLocation, useNavigate, type RouteObject } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { batch, getToken, logout, me, setToken } from './api';
import { borrarRol, guardarCache, guardarRol, leerRol, limpiarCache } from './store';
import type {
  ListaRespuesta,
  MiPanel,
  Pedido,
  ResultadoLote,
  Sesion,
  Transportista,
  Usuario,
} from './tipos';
import { avisar } from './components/Aviso';
import Layout, { type RutaApp } from './components/Layout';
import Login from './pages/Login';
import PanelTransportista from './pages/PanelTransportista';
import PanelPedidos from './pages/PanelPedidos';
import Tablero from './pages/Tablero';
import Historial from './pages/Historial';
import Transportistas from './pages/Transportistas';
import Usuarios from './pages/Usuarios';
import { Privacidad, Terminos } from './pages/Legales';
import CierreCaja from './pages/CierreCaja';
import PuntoDespacho from './pages/PuntoDespacho';

const CLAVE_PANEL = 'panel-transportista';
const CLAVE_TRANSPORTISTAS = 'lista:transportistas:{"limit":500,"sort":"nombre"}';
const CLAVE_PEDIDOS = 'lista:pedidos:{"desc":true,"limit":300,"sort":"numero"}';

const RUTAS_STAFF: RutaApp[] = [
  'pedidos',
  'tablero',
  'caja',
  'historial',
  'transportistas',
  'punto',
  'usuarios',
];

/* ================================================================== */
/* Sesión                                                              */
/* ================================================================== */

interface ContextoSesion {
  usuario: Usuario | null;
  cargando: boolean;
  entrar: (sesion: Sesion) => void;
  salir: () => Promise<void>;
}

const SesionContext = createContext<ContextoSesion | null>(null);

/** Acceso a la sesión desde cualquier pantalla. */
export function useSesion(): ContextoSesion {
  const contexto = useContext(SesionContext);
  if (!contexto) throw new Error('useSesion debe usarse dentro de <ProveedorSesion>');
  return contexto;
}

/** Inicio de la app: sesión guardada, service worker y expiración de token. */
export function ProveedorSesion({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  /* Lote inicial: me + lo que necesita la primera pantalla. */
  useEffect(() => {
    let vigente = true;

    const arrancar = async () => {
      if (!getToken()) {
        setCargando(false);
        return;
      }

      const rolGuardado = leerRol();
      try {
        const operaciones: Array<Record<string, any>> = [{ action: 'me' }];
        if (rolGuardado === 'usuario') {
          operaciones.push({ action: 'miPanel' });
        } else {
          operaciones.push({ action: 'list', table: 'transportistas', sort: 'nombre', limit: 500 });
          operaciones.push({ action: 'list', table: 'pedidos', sort: 'numero', desc: true, limit: 300 });
        }

        const respuestas = await batch(operaciones);
        if (!vigente) return;

        const rMe = respuestas[0] as ResultadoLote<Usuario>;
        if (!rMe.ok || !rMe.data) {
          setToken('');
          return;
        }

        const cuenta = rMe.data;
        setUsuario(cuenta);
        guardarRol(cuenta.rol);

        // Aprovecha lo que ya vino en el lote para pintar al instante.
        if (cuenta.rol === 'usuario') {
          const rPanel = respuestas[1] as ResultadoLote<MiPanel>;
          if (rPanel.ok && rPanel.data) guardarCache(CLAVE_PANEL, rPanel.data);
        } else {
          const rT = respuestas[1] as ResultadoLote<ListaRespuesta<Transportista>>;
          const rP = respuestas[2] as ResultadoLote<ListaRespuesta<Pedido>>;
          if (rT.ok && rT.data) guardarCache(CLAVE_TRANSPORTISTAS, rT.data);
          if (rP.ok && rP.data) guardarCache(CLAVE_PEDIDOS, rP.data);
        }
      } catch (problema) {
        // Si el servidor no responde, se queda en el acceso.
      } finally {
        if (vigente) setCargando(false);
      }
    };

    void arrancar();
    return () => {
      vigente = false;
    };
  }, []);

  /* Sesión vencida en cualquier pantalla. */
  useEffect(() => {
    const alVencer = () => {
      limpiarCache();
      borrarRol();
      setUsuario(null);
      avisar('Tu sesión venció. Vuelve a entrar con tu PIN.', 'info');
    };
    window.addEventListener('auth:logout', alVencer);
    return () => window.removeEventListener('auth:logout', alVencer);
  }, []);

  /* Service worker (solo para las notificaciones del sistema). */
  useEffect(() => {
    try {
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js');
      }
    } catch (problema) {
      // sin service worker la app funciona igual
    }
  }, []);

  /* Si el admin cambia el rol, la pantalla se recoloca sola. */
  useEffect(() => {
    if (!usuario) return;
    let vigente = true;
    const revisar = async () => {
      try {
        const cuenta = await me();
        if (!vigente) return;
        if (cuenta.rol !== usuario.rol || cuenta.activo !== usuario.activo) {
          guardarRol(cuenta.rol);
          setUsuario(cuenta);
        }
      } catch (problema) {
        // el manejador de AUTH ya actúa
      }
    };
    const t = window.setInterval(() => void revisar(), 60000);
    return () => {
      vigente = false;
      window.clearInterval(t);
    };
  }, [usuario]);

  const entrar = useCallback((sesion: Sesion) => {
    setToken(sesion.token);
    guardarRol(sesion.usuario.rol);
    setUsuario(sesion.usuario);
  }, []);

  const salir = useCallback(async () => {
    try {
      await logout();
    } catch (problema) {
      // aunque falle en el servidor, cerramos en el dispositivo
    }
    setToken('');
    limpiarCache();
    borrarRol();
    setUsuario(null);
  }, []);

  return (
    <SesionContext.Provider value={{ usuario, cargando, entrar, salir }}>
      {children}
    </SesionContext.Provider>
  );
}

/* ================================================================== */
/* Pantallas de apoyo                                                  */
/* ================================================================== */

function PantallaCargando() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-lienzo">
      <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-tarjeta bg-barra">
        <Truck className="h-8 w-8 text-libre" />
      </span>
      <p className="font-titulo text-lg font-extrabold text-tinta">RutaYa</p>
      <p className="text-sm text-secundario">Cargando…</p>
    </div>
  );
}

function inicioSegunRol(usuario: Usuario): string {
  return usuario.rol === 'usuario' ? '/transportista' : '/pedidos';
}

function Inicio() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <PantallaCargando />;
  if (!usuario) return <Navigate to="/login" replace />;
  return <Navigate to={inicioSegunRol(usuario)} replace />;
}

function RutaLogin() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <PantallaCargando />;
  if (usuario) return <Navigate to={inicioSegunRol(usuario)} replace />;
  return <Login />;
}

function RutaTransportista() {
  const { usuario, cargando } = useSesion();
  if (cargando) return <PantallaCargando />;
  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol !== 'usuario') return <Navigate to="/pedidos" replace />;
  return <PanelTransportista />;
}

/** Estructura con barra lateral para admin y operador. */
function RutaStaff() {
  const { usuario, cargando, salir } = useSesion();
  const navegar = useNavigate();
  const ubicacion = useLocation();

  if (cargando) return <PantallaCargando />;
  if (!usuario) return <Navigate to="/login" replace />;
  if (usuario.rol === 'usuario') return <Navigate to="/transportista" replace />;

  const cruda = ubicacion.pathname.replace(/^\//, '');
  const ruta = (RUTAS_STAFF.indexOf(cruda as RutaApp) >= 0 ? cruda : 'pedidos') as RutaApp;

  return (
    <Layout
      usuario={usuario}
      ruta={ruta}
      onIr={(nueva) => navegar('/' + nueva)}
      onSalir={() => void salir()}
    >
      <Outlet />
    </Layout>
  );
}

function RutaSoloAdmin({ children }: { children: ReactNode }) {
  const { usuario } = useSesion();
  if (!usuario || usuario.rol !== 'admin') return <Navigate to="/pedidos" replace />;
  return <>{children}</>;
}

/* ================================================================== */
/* Rutas hash                                                          */
/* ================================================================== */

export const rutas: RouteObject[] = [
  { path: '/', element: <Inicio /> },
  { path: '/login', element: <RutaLogin /> },
  { path: '/transportista', element: <RutaTransportista /> },
  { path: '/privacidad', element: <Privacidad /> },
  { path: '/terminos', element: <Terminos /> },
  {
    element: <RutaStaff />,
    children: [
      { path: '/pedidos', element: <PanelPedidos /> },
      { path: '/tablero', element: <Tablero /> },
      { path: '/caja', element: <CierreCaja /> },
      { path: '/historial', element: <Historial /> },
      { path: '/transportistas', element: <Transportistas /> },
      {
        path: '/punto',
        element: (
          <RutaSoloAdmin>
            <PuntoDespacho />
          </RutaSoloAdmin>
        ),
      },
      {
        path: '/usuarios',
        element: (
          <RutaSoloAdmin>
            <Usuarios />
          </RutaSoloAdmin>
        ),
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
];

export default rutas;
