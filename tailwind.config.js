/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        lienzo: '#F5F7FA',
        superficie: '#FFFFFF',
        tinta: '#0F172A',
        secundario: '#64748B',
        borde: '#E2E8F0',
        primario: '#1D4ED8',
        barra: '#0F172A',
        libre: '#16A34A',
        librefondo: '#DCFCE7',
        ruta: '#DC2626',
        rutafondo: '#FEE2E2',
        nd: '#B91C1C',
        ndfondo: '#FEF2F2',
        ndborde: '#FECACA',
        aviso: '#D97706',
        avisofondo: '#FEF3C7',
      },
      fontFamily: {
        titulo: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        texto: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        tarjeta: '16px',
        boton: '12px',
      },
      boxShadow: {
        suave: '0 1px 2px rgba(15,23,42,0.04), 0 4px 16px rgba(15,23,42,0.05)',
        flotante: '0 10px 30px rgba(15,23,42,0.12)',
      },
      spacing: {
        18: '4.5rem',
      },
      keyframes: {
        latido: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0.35)' },
          '50%': { boxShadow: '0 0 0 6px rgba(220,38,38,0)' },
        },
        aro: {
          '0%': { transform: 'scale(1)', opacity: '0.6' },
          '100%': { transform: 'scale(1.08)', opacity: '0' },
        },
      },
      animation: {
        latido: 'latido 1.5s ease-in-out infinite',
        aro: 'aro 2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
