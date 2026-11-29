/**
 * RutaYa · páginas legales públicas (#/privacidad y #/terminos).
 * No requieren sesión: cualquiera puede leerlas antes de entrar.
 */

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Truck } from 'lucide-react';
import PieDePagina from '../components/PieDePagina';

const CONTACTO_WHATSAPP = '+57 320 641 1340';
const CONTACTO_CORREO = 'konfiozinc@gmail.com';
const ACTUALIZADO = 'noviembre de 2026 (ubicación GPS)';

function Envoltura({ titulo, resumen, children }: { titulo: string; resumen: string; children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-base">
      <header className="border-b border-borde bg-white">
        <div className="mx-auto flex min-h-[60px] max-w-3xl items-center justify-between gap-3 px-4">
          <Link to="/" className="flex items-center gap-2 text-sm font-bold text-tinta">
            <ArrowLeft className="h-4 w-4" />
            Volver
          </Link>
          <span className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-boton bg-barra">
              <Truck className="h-4 w-4 text-libre" />
            </span>
            <span className="font-titulo text-base font-extrabold">RutaYa</span>
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6">
        <h1 className="font-titulo text-2xl font-extrabold leading-tight text-tinta sm:text-3xl">{titulo}</h1>
        <p className="mt-1 text-sm text-secundario">Última actualización: {ACTUALIZADO}</p>
        <p className="mt-3 rounded-tarjeta border border-borde bg-white px-4 py-3 text-sm font-medium text-tinta">
          {resumen}
        </p>

        <article className="mt-5 space-y-5 rounded-tarjeta border border-borde bg-white px-4 py-5 text-[15px] leading-relaxed text-tinta sm:px-6">
          {children}
        </article>

        <PieDePagina compacto />
      </main>
    </div>
  );
}

function Apartado({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="font-titulo text-base font-extrabold text-tinta">{titulo}</h2>
      <div className="mt-1.5 space-y-2 text-secundario">{children}</div>
    </section>
  );
}

/** Lista con viñetas simple. */
function Lista({ items }: { items: string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function Privacidad() {
  return (
    <Envoltura
      titulo="Política de Privacidad"
      resumen="RutaYa despacha carreras desde un punto fijo: guarda quién las lleva, a dónde van y cuándo terminan. Usa la ubicación del transportista solo para comprobar que está en el punto de despacho."
    >
      <Apartado titulo="1. Quién es el responsable">
        <p>
          El responsable de los datos es el negocio que usa RutaYa. La aplicación fue desarrollada y es
          mantenida por <strong className="text-tinta">KONFÍO ZINC</strong>, que actúa como proveedor
          tecnológico.
        </p>
        <p>
          Para cualquier consulta sobre tus datos:{' '}
          <a className="font-semibold text-primario underline" href={`mailto:${CONTACTO_CORREO}`}>
            {CONTACTO_CORREO}
          </a>{' '}
          o WhatsApp {CONTACTO_WHATSAPP}.
        </p>
      </Apartado>

      <Apartado titulo="2. Qué datos tratamos">
        <Lista
          items={[
            'Cuentas de acceso: correo electrónico, nombre y rol (administrador, operador o transportista). No se guarda ninguna contraseña visible.',
            'Transportistas: nombre, cédula de identidad, teléfono, correo, estado en la fila de espera, número de carreras y última carrera.',
            'Carreras: nombre del pasajero, teléfono del pasajero (solo si la central lo escribe), destino o enlace del mapa, notas, tiempo estimado y estado.',
            'Ubicación del transportista: se lee únicamente cuando toca «ESTOY LIBRE», para medir a qué distancia está del punto de despacho (ver punto 6).',
            'Registro de actividad: fecha y hora de cada creación o cambio, y qué usuario lo hizo.',
          ]}
        />
      </Apartado>

      <Apartado titulo="3. Para qué los usamos">
        <Lista
          items={[
            'Verificar que el transportista está en el punto de despacho antes de darle turno.',
            'Despachar cada carrera al transportista que lleva más tiempo libre en la fila.',
            'Avisar al transportista por correo y dentro de la app cuando le toca una carrera.',
            'Calcular tiempos de viaje, carreras del día y estadísticas del tablero.',
            'Mantener el historial de carreras y atender reclamos o aclaraciones.',
          ]}
        />
        <p>No usamos los datos para publicidad ni los vendemos a terceros.</p>
      </Apartado>

      <Apartado titulo="4. Dónde se guardan">
        <p>
          La información se almacena en servicios de <strong className="text-tinta">Google</strong>
          (Google Sheets, Google Apps Script y Google Drive) bajo la cuenta del negocio, y los correos de
          aviso salen desde esa misma cuenta. Google actúa como encargado del tratamiento según sus propias
          condiciones.
        </p>
      </Apartado>

      <Apartado titulo="5. Qué queda en tu dispositivo">
        <Lista
          items={[
            'El token de sesión (para no pedirte el PIN en cada visita) y el último rol usado.',
            'Una copia temporal de las listas que ya viste, para que la pantalla abra rápido.',
            'Nada de analítica, publicidad ni rastreadores de terceros.',
          ]}
        />
        <p>
          Al cerrar sesión se borra todo lo anterior del dispositivo. También puedes borrarlo desde la
          configuración del navegador.
        </p>
      </Apartado>

      <Apartado titulo="6. Ubicación (GPS)">
        <p>
          RutaYa despacha viajes desde un punto fijo:{' '}
          <strong className="text-tinta">Panadería Cabañas, Cra 73 # 25a-62, Barrio París, Medellín</strong>.
          Para que el turno sea justo, la aplicación <strong className="text-tinta">sí usa la ubicación
          del teléfono del transportista</strong>, con una finalidad única: comprobar que está físicamente
          en ese punto.
        </p>
        <Lista
          items={[
            'Cuándo se lee: solo cuando el transportista toca «ESTOY LIBRE», nunca en segundo plano ni de forma continua.',
            'Para qué: el servidor mide la distancia en línea recta entre su posición y el punto de despacho. Si supera el radio permitido (250 metros), no puede entrar a la fila.',
            'Qué se guarda: el resultado (dentro o fuera del punto y la distancia aproximada) y el momento del turno. No se guarda un historial de recorridos ni se rastrea el trayecto del viaje.',
            'Con quién se comparte: con nadie. La ubicación no se envía a terceros ni se usa para publicidad.',
            'Control: el transportista puede negar el permiso de ubicación en cualquier momento; si lo niega, la aplicación se lo indica y no puede entrar a la fila.',
          ]}
        />
        <p>
          El destino de cada carrera es el texto o el enlace de mapa que escribe la central; la aplicación
          solo lo convierte en un enlace para abrir Google Maps.
        </p>
      </Apartado>

      <Apartado titulo="7. Cuánto tiempo se conservan">
        <p>
          Las carreras y los viajes se conservan como historial mientras el negocio los necesite. La
          sesión de acceso caduca a los 30 días. El responsable puede eliminar registros en cualquier
          momento desde la propia aplicación.
        </p>
      </Apartado>

      <Apartado titulo="8. Tus derechos">
        <p>
          Puedes pedir acceso, corrección o eliminación de tus datos escribiendo al contacto del punto 1.
          Si eres pasajero de una carrera, la solicitud debe dirigirse al negocio que la tomó, que es el
          responsable de esos datos.
        </p>
      </Apartado>

      <Apartado titulo="9. Seguridad">
        <Lista
          items={[
            'Se entra con un PIN de 6 dígitos enviado al correo, de un solo uso y con vencimiento de 10 minutos.',
            'Cada sesión usa un token propio; en la hoja de sesiones se guarda solo su huella cifrada, nunca el PIN.',
            'Los permisos son por rol: un transportista solo ve su propio panel.',
            'Las escrituras se hacen con bloqueo para evitar que dos personas pisen el mismo dato.',
            'La ubicación se envía al backend solo al pedir turno, viaja cifrada por HTTPS y el servidor no guarda recorridos.',
          ]}
        />
      </Apartado>

      <Apartado titulo="10. Menores de edad">
        <p>
          RutaYa es una herramienta de trabajo para adultos. No está dirigida a menores de edad y no
          recogemos datos de menores de forma consciente.
        </p>
      </Apartado>

      <Apartado titulo="11. Cambios en esta política">
        <p>
          Si cambia algo importante, se actualizará esta página y la fecha del encabezado. El uso de la
          aplicación después de un cambio implica aceptarlo.
        </p>
      </Apartado>
    </Envoltura>
  );
}

export function Terminos() {
  return (
    <Envoltura
      titulo="Términos y Condiciones"
      resumen="RutaYa es una herramienta de despacho: no presta el servicio de transporte, solo organiza las carreras que el negocio toma desde su punto de despacho."
    >
      <Apartado titulo="1. Qué es RutaYa">
        <p>
          RutaYa es una aplicación web para registrar carreras (viajes) y despacharlas a los
          transportistas propios de un negocio, desde un punto de despacho fijo. El negocio es el único
          responsable del servicio que presta a sus pasajeros; RutaYa no es un transportista ni una
          plataforma de intermediación.
        </p>
      </Apartado>

      <Apartado titulo="2. Cuenta de acceso y PIN">
        <Lista
          items={[
            'Se entra únicamente con el correo y un PIN de 6 dígitos enviado a ese correo. No hay contraseñas de usuario.',
            'El PIN es personal, de un solo uso y vence a los 10 minutos. No debe compartirse.',
            'La primera persona que entra queda como administrador total y es quien crea las demás cuentas.',
            'Quien controle el correo controla la cuenta: el administrador debe desactivar las cuentas que ya no correspondan.',
          ]}
        />
      </Apartado>

      <Apartado titulo="3. Uso aceptable">
        <p>Queda prohibido:</p>
        <Lista
          items={[
            'Suplantar a otro usuario o usar una cuenta ajena.',
            'Marcar como finalizada una carrera que no se hizo, o alterar tiempos y estados.',
            'Extraer, copiar o divulgar los datos de pasajeros y transportistas.',
            'Usar la aplicación para fines distintos al despacho de carreras del negocio.',
            'Manipular la ubicación del teléfono para aparentar que se está en el punto de despacho.',
          ]}
        />
      </Apartado>

      <Apartado titulo="4. Obligaciones del transportista">
        <Lista
          items={[
            'Mantener actualizados sus datos de contacto.',
            'Entrar a la fila solo cuando esté realmente en el punto de despacho y pueda tomar carreras.',
            'Permitir la ubicación del teléfono al tocar «ESTOY LIBRE»; sin ese permiso el sistema no puede darle turno.',
            'Finalizar el viaje en la aplicación al terminar cada carrera.',
            'Tratar con cuidado los datos del pasajero que lleva (nombre, destino, teléfono).',
          ]}
        />
      </Apartado>

      <Apartado titulo="5. Datos de los pasajeros">
        <p>
          El negocio declara que cuenta con base legal y autorización para tratar los datos de sus
          pasajeros que registra en RutaYa, y que los usa solo para gestionar el viaje. El tratamiento se
          describe en la{' '}
          <Link to="/privacidad" className="font-semibold text-primario underline">
            Política de Privacidad
          </Link>
          .
        </p>
      </Apartado>

      <Apartado titulo="6. Disponibilidad del servicio">
        <p>
          RutaYa funciona sobre servicios de Google (Google Sheets y Google Apps Script), que pueden
          aplicar límites de uso o presentar interrupciones ajenas a este proyecto. Se recomienda tener a
          mano un canal alterno (teléfono o WhatsApp) para las carreras urgentes. No se garantiza una
          disponibilidad del 100 % ni un tiempo de respuesta determinado.
        </p>
      </Apartado>

      <Apartado titulo="7. Propiedad intelectual">
        <p>
          El software, la marca RutaYa y el diseño pertenecen a KONFÍO ZINC. Los datos que el negocio
          carga (pasajeros, carreras, transportistas) son del negocio y no se comparten con terceros ajenos
          a la prestación del servicio.
        </p>
      </Apartado>

      <Apartado titulo="8. Límite de responsabilidad">
        <p>
          KONFÍO ZINC responde por el correcto funcionamiento de la herramienta según lo pactado, pero no
          por los daños derivados de un uso incorrecto, de la pérdida de acceso al correo del
          administrador, de la desactivación de la cuenta de Google del negocio ni de decisiones de
          despacho tomadas por sus operadores.
        </p>
      </Apartado>

      <Apartado titulo="9. Suspensión de la cuenta">
        <p>
          El administrador puede desactivar cuentas en cualquier momento. Una cuenta desactivada no puede
          entrar ni recibir carreras hasta que se vuelva a activar.
        </p>
      </Apartado>

      <Apartado titulo="10. Ley aplicable">
        <p>
          Estos términos se rigen por la ley de la República de Colombia. Cualquier controversia se
          resolverá primero de buena fe entre las partes.
        </p>
      </Apartado>

      <Apartado titulo="11. Contacto">
        <p>
          Escríbenos a{' '}
          <a className="font-semibold text-primario underline" href={`mailto:${CONTACTO_CORREO}`}>
            {CONTACTO_CORREO}
          </a>{' '}
          o por WhatsApp al {CONTACTO_WHATSAPP}.
        </p>
      </Apartado>
    </Envoltura>
  );
}
