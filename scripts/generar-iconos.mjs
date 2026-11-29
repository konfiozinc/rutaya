/**
 * RutaYa · genera los íconos PWA, el favicon y la imagen para redes (OG).
 *
 * Usa el monograma oficial de KONFÍO ZINC (#00E5FF sobre #050B14) y Chromium
 * (Playwright) para rasterizar. No requiere dependencias nuevas en el proyecto.
 *
 * Uso:  node scripts/generar-iconos.mjs
 */
import { chromium } from 'playwright-core';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const publico = path.join(aqui, '..', 'public');

/* Monograma oficial de KONFÍO ZINC (mismo trazo que la marca). */
const MONOGRAMA = 'M8 7h10v13L32 7h8L25 23l16 18H28L18 29v12H8z';
const NEGRO_MARCA = '#050B14';
const CIAN_MARCA = '#00E5FF';

function ejecutableChromium() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (existsSync(base)) {
    for (const carpeta of readdirSync(base).filter((d) => d.startsWith('chromium-'))) {
      for (const sub of ['chrome-win/chrome.exe', 'chrome-win64/chrome.exe']) {
        const ruta = path.join(base, carpeta, sub);
        if (existsSync(ruta)) return ruta;
      }
    }
  }
  return undefined; // deja que Playwright busque su propia copia
}

function htmlIcono(tamano, escala) {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    html,body{margin:0;padding:0;width:${tamano}px;height:${tamano}px;background:${NEGRO_MARCA};}
    .lienzo{width:${tamano}px;height:${tamano}px;background:${NEGRO_MARCA};display:flex;align-items:center;justify-content:center;}
    svg{width:${escala}%;height:${escala}%;display:block;}
  </style></head><body>
    <div class="lienzo">
      <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="${MONOGRAMA}" fill="${CIAN_MARCA}"/></svg>
    </div>
  </body></html>`;
}

function htmlOg() {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><style>
    *{margin:0;padding:0;box-sizing:border-box;}
    html,body{width:1200px;height:630px;}
    body{
      background:radial-gradient(1100px 620px at 78% 28%, #0E2136 0%, ${NEGRO_MARCA} 62%);
      font-family:'Segoe UI',system-ui,-apple-system,Arial,sans-serif;color:#FFFFFF;
      display:flex;flex-direction:column;justify-content:space-between;padding:64px 72px;position:relative;overflow:hidden;
    }
    .halo{position:absolute;right:-140px;top:-140px;width:660px;height:660px;border-radius:50%;
      background:radial-gradient(circle,#00E5FF22 0%,transparent 68%);}
    .fila{display:flex;align-items:center;gap:20px;position:relative;z-index:2;}
    .marca{display:flex;align-items:center;gap:16px;}
    .marca svg{width:64px;height:64px;}
    .marca .nombre{font-size:26px;font-weight:800;letter-spacing:1px;}
    .marca .nombre span{color:${CIAN_MARCA};}
    h1{font-size:104px;font-weight:800;letter-spacing:-2px;line-height:0.98;position:relative;z-index:2;}
    h1 span{color:${CIAN_MARCA};}
    .bajada{font-size:32px;font-weight:600;color:#C7D2E0;margin-top:14px;position:relative;z-index:2;}
    .chips{display:flex;gap:12px;margin-top:28px;position:relative;z-index:2;}
    .chip{border:1px solid #1E3A52;background:#0B1622;color:#9FB3C8;font-size:20px;font-weight:600;
      padding:10px 20px;border-radius:999px;}
    .chip.verde{border-color:#16A34A55;background:#0E2A1C;color:#4ADE80;}
    .chip.rojo{border-color:#DC262655;background:#2A1214;color:#F87171;}
    .pie{display:flex;align-items:center;justify-content:space-between;position:relative;z-index:2;}
    .pie .texto{font-size:20px;color:#8FA3B8;}
    .pie .texto b{color:#FFFFFF;}
    .flecha{font-size:26px;font-weight:800;color:${CIAN_MARCA};}
  </style></head><body>
    <div class="halo"></div>
    <div class="fila">
      <div class="marca">
        <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg"><path d="${MONOGRAMA}" fill="${CIAN_MARCA}"/></svg>
        <div class="nombre">KONFÍO <span>ZINC</span></div>
      </div>
    </div>

    <div>
      <h1>Ruta<span>Ya</span></h1>
      <div class="bajada">Despacho de pedidos en vivo para transportistas propios</div>
      <div class="chips">
        <div class="chip verde">Fila de libres</div>
        <div class="chip">Avisos con sonido</div>
        <div class="chip rojo">En ruta en tiempo real</div>
      </div>
    </div>

    <div class="pie">
      <div class="texto">Desarrollado por <b>KONFÍO ZINC</b></div>
      <div class="flecha">konfiozinc</div>
    </div>
  </body></html>`;
}

const tareas = [
  { nombre: 'icono-192.png', html: htmlIcono(192, 62), ancho: 192, alto: 192 },
  { nombre: 'icono-512.png', html: htmlIcono(512, 62), ancho: 512, alto: 512 },
  { nombre: 'icono-maskable-512.png', html: htmlIcono(512, 46), ancho: 512, alto: 512 },
  { nombre: 'apple-touch-icon.png', html: htmlIcono(180, 58), ancho: 180, alto: 180 },
  { nombre: 'favicon-32.png', html: htmlIcono(32, 70), ancho: 32, alto: 32 },
  { nombre: 'favicon-64.png', html: htmlIcono(64, 66), ancho: 64, alto: 64 },
  { nombre: 'og-image.png', html: htmlOg(), ancho: 1200, alto: 630 },
];

const navegador = await chromium.launch({ executablePath: ejecutableChromium(), headless: true });
try {
  for (const tarea of tareas) {
    const contexto = await navegador.newContext({
      viewport: { width: tarea.ancho, height: tarea.alto },
      deviceScaleFactor: 1,
    });
    const pagina = await contexto.newPage();
    await pagina.setContent(tarea.html, { waitUntil: 'load' });
    await pagina.waitForTimeout(120);
    const destino = path.join(publico, tarea.nombre);
    await pagina.screenshot({
      path: destino,
      clip: { x: 0, y: 0, width: tarea.ancho, height: tarea.alto },
    });
    await contexto.close();
    console.log('  generado ' + tarea.nombre + '  (' + tarea.ancho + '×' + tarea.alto + ')');
  }
} finally {
  await navegador.close();
}
console.log('Listo.');
