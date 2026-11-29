/**
 * RutaYa · usuarios (solo admin).
 * Separa "Equipo" (admin y operador) de "Transportistas" (rol usuario, solo lectura aquí).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Plus, ShieldCheck, Trash2, UserCog, Users, X } from 'lucide-react';
import { createUser, deleteUser, mensajeDeError, probarPush, updateUser, users } from '../api';
import type { Rol, Usuario } from '../tipos';
import { useSesion } from '../App';
import { avisar } from '../components/Aviso';

const ROLES: Array<{ valor: Rol; etiqueta: string; ayuda: string }> = [
  { valor: 'admin', etiqueta: 'Administrador total', ayuda: 'Todo, incluidos los usuarios.' },
  { valor: 'operador', etiqueta: 'Operador de despacho', ayuda: 'Carreras, tablero, cierre de caja, historial y transportistas.' },
];

function etiquetaRol(rol: Rol): string {
  if (rol === 'admin') return 'Administrador';
  if (rol === 'operador') return 'Operador';
  return 'Transportista';
}

export default function Usuarios() {
  const { usuario } = useSesion();
  const [lista, setLista] = useState<Usuario[]>([]);
  const [cargando, setCargando] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const [pruebaCargando, setPruebaCargando] = useState(false);
  const [pruebaTexto, setPruebaTexto] = useState('');
  const [pruebaBien, setPruebaBien] = useState<boolean | null>(null);

  const [alta, setAlta] = useState(false);
  const [nuevo, setNuevo] = useState<{ email: string; nombre: string; rol: Rol }>({
    email: '',
    nombre: '',
    rol: 'operador',
  });
  const [errorAlta, setErrorAlta] = useState('');

  const [aBorrar, setABorrar] = useState<Usuario | null>(null);
  const [pestana, setPestana] = useState<'equipo' | 'transportistas'>('equipo');

  const consultar = useCallback(async () => {
    try {
      const datos = await users();
      setLista(datos);
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void consultar();
  }, [consultar]);

  const equipo = useMemo(
    () => lista.filter((u) => u.rol === 'admin' || u.rol === 'operador'),
    [lista],
  );
  const transportistas = useMemo(() => lista.filter((u) => u.rol === 'usuario'), [lista]);

  async function crear() {
    if (
      nuevo.nombre.trim().length < 3 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nuevo.email.trim())
    ) {
      setErrorAlta('Escribe un nombre y un correo válido.');
      return;
    }
    setOcupado(true);
    setErrorAlta('');
    try {
      await createUser({
        email: nuevo.email.trim().toLowerCase(),
        nombre: nuevo.nombre.trim(),
        rol: nuevo.rol,
      });
      avisar('Listo. Ya puede entrar con su correo; le llegará un PIN.', 'ok');
      setAlta(false);
      setNuevo({ email: '', nombre: '', rol: 'operador' });
      await consultar();
    } catch (problema) {
      setErrorAlta(mensajeDeError(problema));
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarRol(cuenta: Usuario, rol: Rol) {
    if (rol === cuenta.rol) return;
    setOcupado(true);
    try {
      await updateUser(cuenta.id, { rol });
      avisar(`Ahora ${cuenta.nombre} es ${etiquetaRol(rol).toLowerCase()}`, 'ok');
      await consultar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  /** Manda un aviso de prueba a los celulares que ya tienen token guardado. */
  async function enviarPruebaPush() {
    if (pruebaCargando) return;
    setPruebaCargando(true);
    setPruebaTexto('');
    setPruebaBien(null);
    try {
      const resultado = await probarPush();
      const lineas = [
        'Dispositivos con aviso activado: ' + resultado.conToken + ' de ' + resultado.total + ' transportistas',
        'Servidor autenticado con Firebase: ' + (resultado.accesoFcm ? 'sí' : 'NO'),
        'Avisos enviados: ' + resultado.enviados,
      ];
      if (resultado.detalle && resultado.detalle.length) {
        lineas.push('');
        resultado.detalle.forEach((d) => {
          lineas.push('· ' + d.nombre + ': ' + (d.enviado ? 'enviado' : 'falló'));
        });
      }
      lineas.push('');
      lineas.push(resultado.mensaje || '');
      setPruebaTexto(lineas.join('\n'));
      setPruebaBien(resultado.enviados > 0);
      avisar(resultado.mensaje || 'Prueba enviada', resultado.enviados > 0 ? 'ok' : 'error');
    } catch (problema) {
      const mensaje = mensajeDeError(problema);
      setPruebaTexto(
        mensaje +
          '\n\nSi dice que la acción no existe, falta reponer el Apps Script con la versión 1.3.0.',
      );
      setPruebaBien(false);
      avisar(mensaje, 'error');
    } finally {
      setPruebaCargando(false);
    }
  }

  async function cambiarActivo(cuenta: Usuario, activo: boolean) {
    setOcupado(true);
    try {
      await updateUser(cuenta.id, { activo });
      avisar(activo ? `${cuenta.nombre} quedó activo` : `${cuenta.nombre} quedó desactivado`, 'ok');
      await consultar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  async function eliminar() {
    if (!aBorrar) return;
    setOcupado(true);
    try {
      await deleteUser(aBorrar.id);
      avisar(`${aBorrar.nombre} fue eliminado`, 'ok');
      setABorrar(null);
      await consultar();
    } catch (problema) {
      avisar(mensajeDeError(problema), 'error');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-col gap-3 rounded-tarjeta border border-borde bg-superficie p-4 shadow-suave sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-titulo text-lg font-extrabold">Equipo de la central</h2>
          <p className="text-sm text-secundario">
            Los transportistas entran solos con su correo; aquí no se crean.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorAlta('');
            setAlta(true);
          }}
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-boton bg-primario px-4 text-sm font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Crear usuario
        </button>
      </section>

      {/* Pestañas */}
      <div
        role="tablist"
        aria-label="Usuarios de la app"
        className="flex gap-1 rounded-tarjeta border border-borde bg-superficie p-1 shadow-suave"
      >
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'equipo'}
          onClick={() => setPestana('equipo')}
          className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-boton text-sm font-bold transition-colors ${
            pestana === 'equipo' ? 'bg-tinta text-white' : 'text-tinta hover:bg-lienzo'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Equipo
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              pestana === 'equipo' ? 'bg-white/15 text-white' : 'bg-lienzo text-secundario'
            }`}
          >
            {equipo.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'transportistas'}
          onClick={() => setPestana('transportistas')}
          className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-boton text-sm font-bold transition-colors ${
            pestana === 'transportistas' ? 'bg-tinta text-white' : 'text-tinta hover:bg-lienzo'
          }`}
        >
          <Users className="h-4 w-4" />
          Transportistas
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              pestana === 'transportistas' ? 'bg-white/15 text-white' : 'bg-lienzo text-secundario'
            }`}
          >
            {transportistas.length}
          </span>
        </button>
      </div>

      {/* Panel: Equipo */}
      {pestana === 'equipo' && (
        <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
          <div className="flex items-center gap-2 border-b border-borde px-4 py-3">
            <ShieldCheck className="h-5 w-5 text-primario" />
            <h3 className="font-titulo font-extrabold">Equipo</h3>
            <span className="ml-auto rounded-full bg-lienzo px-2 py-0.5 text-xs font-bold text-secundario">
              {equipo.length}
            </span>
          </div>

          {cargando && lista.length === 0 ? (
            <div className="space-y-2 p-4">
              {[0, 1].map((i) => (
                <div key={i} className="h-14 animate-pulse rounded-boton bg-lienzo" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-borde">
              {equipo.map((cuenta) => {
                const esYo = cuenta.id === usuario?.id;
                return (
                  <li key={cuenta.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold text-tinta">
                          <span className="truncate">{cuenta.nombre}</span>
                          {esYo && (
                            <span className="rounded-full bg-primario/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primario">
                              Tú
                            </span>
                          )}
                          {!cuenta.activo && (
                            <span className="rounded-full bg-lienzo px-2 py-0.5 text-[10px] font-bold uppercase text-secundario">
                              Desactivado
                            </span>
                          )}
                        </p>
                        <p className="truncate text-xs text-secundario">{cuenta.email}</p>
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={cuenta.rol}
                          disabled={ocupado}
                          onChange={(e) => void cambiarRol(cuenta, e.target.value as Rol)}
                          aria-label={`Rol de ${cuenta.nombre}`}
                          className="min-h-[40px] rounded-boton border border-borde bg-white px-2 text-sm font-semibold outline-none"
                        >
                          <option value="admin">Administrador</option>
                          <option value="operador">Operador</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => void cambiarActivo(cuenta, !cuenta.activo)}
                          disabled={ocupado || esYo}
                          className={`min-h-[40px] rounded-boton border px-3 text-xs font-bold disabled:opacity-40 ${
                            cuenta.activo
                              ? 'border-ruta/40 text-ruta'
                              : 'border-libre/40 text-libre'
                          }`}
                        >
                          {cuenta.activo ? 'Desactivar' : 'Activar'}
                        </button>

                        <button
                          type="button"
                          onClick={() => setABorrar(cuenta)}
                          disabled={ocupado || esYo}
                          aria-label={`Eliminar a ${cuenta.nombre}`}
                          className="flex h-10 w-10 items-center justify-center rounded-boton border border-borde text-ruta disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Panel: Transportistas (solo lectura aquí) */}
      {pestana === 'transportistas' && (
        <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
          <div className="flex items-center gap-2 border-b border-borde px-4 py-3">
            <Users className="h-5 w-5 text-libre" />
            <h3 className="font-titulo font-extrabold">Transportistas</h3>
            <span className="ml-auto rounded-full bg-lienzo px-2 py-0.5 text-xs font-bold text-secundario">
              {transportistas.length}
            </span>
          </div>
          <p className="border-b border-borde px-4 py-2 text-xs text-secundario">
            Se administran desde la pantalla Transportistas.
          </p>
          <ul className="divide-y divide-borde">
            {transportistas.map((cuenta) => (
              <li key={cuenta.id} className="px-4 py-2 text-sm">
                <span className="font-medium text-tinta">{cuenta.nombre}</span>
                <span className="ml-2 text-xs text-secundario">{cuenta.email}</span>
                {!cuenta.activo && (
                  <span className="ml-2 rounded-full bg-lienzo px-2 py-0.5 text-[10px] font-bold uppercase text-secundario">
                    Desactivado
                  </span>
                )}
              </li>
            ))}
            {!transportistas.length && (
              <li className="px-4 py-3 text-sm text-secundario">
                Todavía no hay transportistas registrados.
              </li>
            )}
          </ul>
        </section>
      )}

      {/* Modo de prueba · notificaciones */}
      <section className="rounded-tarjeta border border-borde bg-superficie shadow-suave">
        <div className="flex items-center gap-2 border-b border-borde px-4 py-3">
          <Bell className="h-5 w-5 text-aviso" />
          <h3 className="font-titulo font-extrabold">Prueba de notificaciones</h3>
        </div>
        <div className="px-4 py-3">
          <p className="text-sm text-secundario">
            Manda un aviso de prueba a los celulares que ya activaron los avisos. Sirve para saber si
            el problema está en el celular de cada transportista o en el envío desde el servidor.
          </p>
          <button
            type="button"
            onClick={() => void enviarPruebaPush()}
            disabled={pruebaCargando}
            className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-boton bg-aviso px-4 text-sm font-bold text-white disabled:opacity-60"
          >
            <Bell className="h-4 w-4" />
            {pruebaCargando ? 'Enviando…' : 'Enviar aviso de prueba'}
          </button>

          {pruebaTexto && (
            <div
              className={`mt-3 rounded-boton border px-3 py-2 ${
                pruebaBien ? 'border-libre/40 bg-librefondo' : 'border-aviso/40 bg-avisofondo'
              }`}
            >
              <pre className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-tinta">
                {pruebaTexto}
              </pre>
            </div>
          )}

          <p className="mt-2 text-[11px] text-secundario">
            Necesita que el Apps Script esté publicado (la actual es la 1.8.0). Si sale «acción no
            permitida», falta pegar el código y crear la nueva versión.
          </p>
        </div>
      </section>

      {/* Alta */}
      <AnimatePresence>
        {alta && (
          <motion.div
            className="fixed inset-0 z-[70] flex items-end justify-center bg-tinta/50 sm:items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAlta(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="w-full max-w-md rounded-t-[24px] bg-white p-4 pb-6 shadow-flotante sm:rounded-tarjeta"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <p className="font-titulo text-lg font-extrabold">Crear usuario</p>
                <button
                  type="button"
                  onClick={() => setAlta(false)}
                  aria-label="Cerrar"
                  className="flex h-10 w-10 items-center justify-center rounded-boton text-secundario"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="mt-3 space-y-3">
                <input
                  value={nuevo.nombre}
                  onChange={(e) => setNuevo((n) => ({ ...n, nombre: e.target.value }))}
                  placeholder="Nombre completo"
                  className="min-h-[48px] w-full rounded-boton border border-borde px-3 text-base outline-none focus:border-primario"
                />
                <input
                  value={nuevo.email}
                  onChange={(e) => setNuevo((n) => ({ ...n, email: e.target.value }))}
                  placeholder="correo@ejemplo.com"
                  type="email"
                  autoCapitalize="none"
                  className="min-h-[48px] w-full rounded-boton border border-borde px-3 text-base outline-none focus:border-primario"
                />

                <div className="space-y-2">
                  {ROLES.map((rol) => (
                    <button
                      key={rol.valor}
                      type="button"
                      onClick={() => setNuevo((n) => ({ ...n, rol: rol.valor }))}
                      className={`flex w-full items-start gap-2 rounded-boton border px-3 py-2 text-left ${
                        nuevo.rol === rol.valor ? 'border-primario bg-primario/5' : 'border-borde'
                      }`}
                    >
                      <UserCog
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          nuevo.rol === rol.valor ? 'text-primario' : 'text-secundario'
                        }`}
                      />
                      <span>
                        <span className="block text-sm font-bold text-tinta">{rol.etiqueta}</span>
                        <span className="block text-xs text-secundario">{rol.ayuda}</span>
                      </span>
                    </button>
                  ))}
                </div>

                {errorAlta && (
                  <p className="rounded-boton bg-ndfondo px-3 py-2 text-sm font-medium text-nd">{errorAlta}</p>
                )}

                <button
                  type="button"
                  onClick={() => void crear()}
                  disabled={ocupado}
                  className="flex min-h-[52px] w-full items-center justify-center rounded-boton bg-primario text-base font-bold text-white disabled:opacity-60"
                >
                  {ocupado ? 'Creando…' : 'Crear usuario'}
                </button>
                <p className="text-center text-xs text-secundario">
                  No se usa contraseña: la persona entra con su correo y un PIN.
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmar borrado */}
      <AnimatePresence>
        {aBorrar && (
          <motion.div
            className="fixed inset-0 z-[75] flex items-center justify-center bg-tinta/60 px-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setABorrar(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-tarjeta bg-white p-4 shadow-flotante"
            >
              <p className="font-titulo text-lg font-extrabold">Eliminar a {aBorrar.nombre}</p>
              <p className="mt-1 text-sm text-secundario">
                Se borra su cuenta de acceso. Si es transportista, desactívalo en la pestaña
                Transportistas para no perder su historial.
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() => void eliminar()}
                  disabled={ocupado}
                  className="min-h-[48px] flex-1 rounded-boton bg-ruta text-sm font-bold text-white disabled:opacity-60"
                >
                  {ocupado ? 'Eliminando…' : 'Sí, eliminar'}
                </button>
                <button
                  type="button"
                  onClick={() => setABorrar(null)}
                  className="min-h-[48px] flex-1 rounded-boton border border-borde text-sm font-bold text-tinta"
                >
                  Volver
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
