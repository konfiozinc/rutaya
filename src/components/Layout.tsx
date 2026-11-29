/**
 * RutaYa · estructura de la app para admin y operador.
 * Escritorio: barra lateral oscura. Celular: barra inferior con íconos.
 */

import type { ReactNode } from 'react';
import { Bike, History, LayoutDashboard, LogOut, Store, Truck, Users, Wallet } from 'lucide-react';
import EstadoVivo from './EstadoVivo';
import PieDePagina from './PieDePagina';
import type { Rol, Usuario } from '../tipos';

export type RutaApp =
  | 'pedidos'
  | 'tablero'
  | 'caja'
  | 'historial'
  | 'transportistas'
  | 'punto'
  | 'usuarios';

interface ItemMenu {
  ruta: RutaApp;
  etiqueta: string;
  /** Etiqueta corta para la barra inferior del celular, donde hay poco espacio. */
  corta: string;
  icono: ReactNode;
  soloAdmin?: boolean;
}

const MENU: ItemMenu[] = [
  { ruta: 'pedidos', etiqueta: 'Carreras', corta: 'Carreras', icono: <Truck className="h-5 w-5" /> },
  { ruta: 'tablero', etiqueta: 'Tablero', corta: 'Tablero', icono: <LayoutDashboard className="h-5 w-5" /> },
  { ruta: 'caja', etiqueta: 'Cierre de Caja', corta: 'Caja', icono: <Wallet className="h-5 w-5" /> },
  { ruta: 'historial', etiqueta: 'Historial', corta: 'Historial', icono: <History className="h-5 w-5" /> },
  { ruta: 'transportistas', etiqueta: 'Transportistas', corta: 'Conductores', icono: <Bike className="h-5 w-5" /> },
  { ruta: 'punto', etiqueta: 'Punto de despacho', corta: 'Punto', icono: <Store className="h-5 w-5" />, soloAdmin: true },
  { ruta: 'usuarios', etiqueta: 'Usuarios', corta: 'Usuarios', icono: <Users className="h-5 w-5" />, soloAdmin: true },
];

function etiquetaRol(rol: Rol): string {
  if (rol === 'admin') return 'Administrador total';
  if (rol === 'operador') return 'Operador de despacho';
  return 'Transportista';
}

interface Props {
  usuario: Usuario;
  ruta: RutaApp;
  onIr: (ruta: RutaApp) => void;
  onSalir: () => void;
  children: ReactNode;
}

export default function Layout({ usuario, ruta, onIr, onSalir, children }: Props) {
  const items = MENU.filter((item) => !item.soloAdmin || usuario.rol === 'admin');
  const actual = items.find((item) => item.ruta === ruta) || items[0];

  return (
    <div className="min-h-[100dvh] bg-lienzo">
      {/* Barra lateral (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-barra px-4 py-6 lg:flex">
        <div className="mb-8 flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-boton bg-libre/15">
            <Truck className="h-6 w-6 text-libre" />
          </span>
          <div>
            <p className="font-titulo text-lg font-extrabold leading-none text-white">RutaYa</p>
            <p className="mt-1 text-xs text-slate-400">Despacho de viajes</p>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {items.map((item) => {
            const activo = item.ruta === ruta;
            return (
              <button
                key={item.ruta}
                type="button"
                onClick={() => onIr(item.ruta)}
                aria-current={activo ? 'page' : undefined}
                className={`flex min-h-[48px] items-center gap-3 rounded-boton px-3 text-left text-sm font-semibold transition-colors ${
                  activo ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.icono}
                {item.etiqueta}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="truncate px-2 text-sm font-semibold text-white">{usuario.nombre}</p>
          <p className="px-2 text-xs text-slate-400">{etiquetaRol(usuario.rol)}</p>
          <button
            type="button"
            onClick={onSalir}
            className="mt-3 flex min-h-[44px] w-full items-center gap-3 rounded-boton px-3 text-sm font-semibold text-slate-300 transition-colors hover:bg-white/5 hover:text-white"
          >
            <LogOut className="h-5 w-5" />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Contenido */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-borde bg-white/90 backdrop-blur">
          <div className="mx-auto flex min-h-[60px] max-w-6xl items-center justify-between gap-3 px-4">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-boton bg-barra">
                <Truck className="h-5 w-5 text-libre" />
              </span>
              <div>
                <p className="font-titulo text-base font-extrabold leading-none">RutaYa</p>
                <p className="text-[11px] text-secundario">{actual?.etiqueta}</p>
              </div>
            </div>
            <h1 className="hidden font-titulo text-xl font-extrabold lg:block">{actual?.etiqueta}</h1>
            <EstadoVivo />
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 pb-28 pt-4 lg:pb-10">{children}
          <PieDePagina />
        </main>
      </div>

      {/* Barra inferior (celular) */}
      <nav className="zona-segura-abajo fixed inset-x-0 bottom-0 z-40 border-t border-borde bg-white lg:hidden">
        <div className="mx-auto flex max-w-2xl items-stretch justify-between px-1 pb-1">
          {items.map((item) => {
            const activo = item.ruta === ruta;
            return (
              <button
                key={item.ruta}
                type="button"
                onClick={() => onIr(item.ruta)}
                aria-current={activo ? 'page' : undefined}
                aria-label={item.etiqueta}
                className={`flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-boton px-0.5 text-[10px] font-semibold leading-tight transition-colors ${
                  activo ? 'text-primario' : 'text-secundario'
                }`}
              >
                <span className={activo ? 'text-primario' : 'text-secundario'}>{item.icono}</span>
                <span className="w-full truncate text-center">{item.corta}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={onSalir}
            className="flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 rounded-boton px-0.5 text-[10px] font-semibold leading-tight text-secundario"
          >
            <LogOut className="h-5 w-5" />
            Salir
          </button>
        </div>
      </nav>
    </div>
  );
}
