/**
 * RutaYa · ubicación del celular.
 *
 * El turno solo se puede pedir estando en el punto de despacho (Panadería
 * Cabañas), así que la app necesita el GPS en el momento de tocar ESTOY LIBRE.
 * Aquí está el único lugar que habla con navigator.geolocation, para que cada
 * pantalla no tenga que repetir los mensajes de error.
 */

export interface Ubicacion {
  lat: number;
  lng: number;
  /** Precisión en metros que reporta el teléfono. */
  precision: number;
}

/** Error de ubicación con un mensaje ya escrito para mostrar en pantalla. */
export class ErrorUbicacion extends Error {
  codigo: 'SIN_SOPORTE' | 'SIN_PERMISO' | 'SIN_SENAL' | 'LENTO';

  constructor(mensaje: string, codigo: ErrorUbicacion['codigo']) {
    super(mensaje);
    this.name = 'ErrorUbicacion';
    this.codigo = codigo;
  }
}

function ubicacionDe(posicion: GeolocationPosition): Ubicacion {
  return {
    lat: Number(posicion.coords.latitude),
    lng: Number(posicion.coords.longitude),
    precision: Math.round(Number(posicion.coords.accuracy) || 0),
  };
}

/**
 * Ubicación actual del teléfono.
 *
 * Se pide dentro del toque del usuario (el navegador exige un gesto) y se
 * prefiere la ubicación exacta: con la aproximada por antenas, el margen de
 * error puede ser mayor que el radio del turno.
 */
export function obtenerUbicacion(esperaMs = 20000): Promise<Ubicacion> {
  return new Promise((resolver, rechazar) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      rechazar(
        new ErrorUbicacion(
          'Este navegador no puede dar tu ubicación. Abre RutaYa en Chrome o Safari.',
          'SIN_SOPORTE',
        ),
      );
      return;
    }

    let terminado = false;
    const reloj = window.setTimeout(() => {
      if (terminado) return;
      terminado = true;
      rechazar(
        new ErrorUbicacion(
          'No pudimos leer tu ubicación a tiempo. Sal a un espacio abierto e inténtalo otra vez.',
          'LENTO',
        ),
      );
    }, esperaMs);

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        if (terminado) return;
        terminado = true;
        window.clearTimeout(reloj);
        resolver(ubicacionDe(posicion));
      },
      (problema) => {
        if (terminado) return;
        terminado = true;
        window.clearTimeout(reloj);

        if (problema.code === problema.PERMISSION_DENIED) {
          rechazar(
            new ErrorUbicacion(
              'RutaYa no tiene permiso para tu ubicación. Actívalo en el candado de la barra del navegador y vuelve a intentarlo.',
              'SIN_PERMISO',
            ),
          );
          return;
        }

        rechazar(
          new ErrorUbicacion(
            'No pudimos obtener tu ubicación. Activa el GPS del teléfono e inténtalo otra vez.',
            'SIN_SENAL',
          ),
        );
      },
      { enableHighAccuracy: true, timeout: esperaMs, maximumAge: 0 },
    );
  });
}

/** Enlace de Google Maps a unas coordenadas (para el punto de despacho). */
export function urlPunto(lat: number, lng: number): string {
  return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
}
