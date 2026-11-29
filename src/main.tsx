import { createRoot } from 'react-dom/client';
import { createHashRouter, RouterProvider } from 'react-router-dom';
import { ProveedorSesion, rutas } from './App';
import { Avisos } from './components/Aviso';
import './estilos.css';

const contenedor = document.getElementById('root');

if (!contenedor) {
  throw new Error('Falta el elemento #root en index.html');
}

// Hash router obligatorio: GitHub Pages sirve estático en /rutaya/ y las rutas
// quedan como https://usuario.github.io/rutaya/#/pedidos (nunca BrowserRouter).
const router = createHashRouter(rutas);

createRoot(contenedor).render(
  <ProveedorSesion>
    <RouterProvider router={router} />
    <Avisos />
  </ProveedorSesion>,
);