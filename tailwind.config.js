/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Palette de couleurs personnalisée Nzoo Immo
        primary: {
          // Thème « Nuit premium » : échelle inversée (fonds sombres en bas, textes clairs en haut)
          50: '#1A2438',
          100: '#24304A',
          200: '#2E3B57',
          300: '#6B7690',
          400: '#8A94A8',
          500: '#A7B0C0',
          600: '#C4CAD6',
          700: '#D7DCE5',
          800: '#E6E9EF',
          900: '#F2F4F8',
        },
        secondary: {
          50: '#fafafa',
          100: '#f5f5f5',
          200: '#eeeeee',
          300: '#e0e0e0',
          400: '#bdbdbd',
          500: '#9e9e9e',
          600: '#757575',
          700: '#616161',
          800: '#424242',
          900: '#212121',
        },
        accent: {
          50: '#f8f9fa',
          100: '#f1f3f4',
          200: '#e8eaed',
          300: '#dadce0',
          400: '#bdc1c6',
          500: '#9aa0a6',
          600: '#80868b',
          700: '#5f6368',
          800: '#3c4043',
          900: '#202124',
        },
        // Couleurs spécifiques du projet
        'nzoo-dark': '#F2F4F8',    // Texte principal (clair sur fond nuit)
        'nzoo-white': '#FFFFFF',   // Blanc pur
        'nzoo-gray': '#24304A',    // Lignes et bordures
        'nzoo-black': '#000000',   // Noir pur
        
        // Variations pour les états
        'nzoo-dark-light': '#E3E7EE',
        'nzoo-dark-lighter': '#C4CAD6',
        'nzoo-gray-dark': '#2E3B57',
        'nzoo-gray-darker': '#3A4760',
        // Accent chaud pour les actions (réserver, payer)
        'nzoo-sun': '#E3A43A',
        'nzoo-sun-dark': '#C98A22',
        // Nuit premium
        night: '#0B1220',
        surface: { DEFAULT: '#131C2E', 2: '#1A2438', 3: '#0F182A' },
        gold: { DEFAULT: '#E3A43A', dark: '#C98A22' },
        emerald: { 50: '#0F2A22', 100: '#123528', 200: '#1E4D3B', 600: '#4ADE9A', 700: '#6EE7B7', 800: '#A7F3D0', 900: '#D1FAE5' },
        amber: { 50: '#2A2110', 100: '#3A2D12', 200: '#5A4519', 700: '#FCD34D', 800: '#FDE68A', 900: '#FEF3C7', 950: '#FFFBEB' },
        red: { 50: '#2A1416', 100: '#3A1A1D', 200: '#5C2328', 400: '#F87171', 600: '#F06262', 700: '#FCA5A5' },
      },
      fontFamily: {
        'sans': ['Sora', 'system-ui', 'sans-serif'],
        'poppins': ['Sora', 'sans-serif'],
        'montserrat': ['Sora', 'sans-serif'],
        'heading': ['Sora', 'sans-serif'],
        'body': ['Sora', 'sans-serif'],
      },
      fontSize: {
        'xs': ['0.75rem', { lineHeight: '1.5' }],
        'sm': ['0.875rem', { lineHeight: '1.5' }],
        'base': ['1rem', { lineHeight: '1.5' }],
        'lg': ['1.125rem', { lineHeight: '1.5' }],
        'xl': ['1.25rem', { lineHeight: '1.4' }],
        '2xl': ['1.5rem', { lineHeight: '1.3' }],
        '3xl': ['1.875rem', { lineHeight: '1.2' }],
        '4xl': ['2.25rem', { lineHeight: '1.2' }],
        '5xl': ['3rem', { lineHeight: '1.1' }],
        '6xl': ['3.75rem', { lineHeight: '1.1' }],
      },
      animation: {
        'fadeIn': 'fadeIn 0.6s ease-in-out',
        'slideUp': 'slideUp 0.4s ease-out',
        'slideDown': 'slideDown 0.4s ease-out',
        'slideLeft': 'slideLeft 0.4s ease-out',
        'slideRight': 'slideRight 0.4s ease-out',
        'pulse-slow': 'pulse 3s infinite',
        'bounce-gentle': 'bounceGentle 2s infinite',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          '0%': { transform: 'translateY(-100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        slideLeft: {
          '0%': { transform: 'translateX(100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        slideRight: {
          '0%': { transform: 'translateX(-100%)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        bounceGentle: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-20px)' },
        }
      },
      spacing: {
        '18': '4.5rem',
        '88': '22rem',
        '128': '32rem',
      },
      borderRadius: {
        'xl': '1rem',
        '2xl': '1.5rem',
        '3xl': '2rem',
        '4xl': '2.5rem',
      },
      boxShadow: {
        'soft': '0 2px 15px -3px rgba(0, 0, 0, 0.1), 0 10px 20px -2px rgba(0, 0, 0, 0.05)',
        'medium': '0 4px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.08)',
        'strong': '0 10px 40px -10px rgba(0, 0, 0, 0.25), 0 4px 25px -5px rgba(0, 0, 0, 0.15)',
        'nzoo': '0 8px 32px -8px rgba(0, 0, 0, 0.3)',
        'nzoo-hover': '0 12px 40px -8px rgba(0, 0, 0, 0.4)',
      },
      backdropBlur: {
        'xs': '2px',
      },
      backgroundImage: {
        'gradient-nzoo': 'linear-gradient(180deg, #0B1220 0%, #0F182A 100%)',
        'gradient-nzoo-light': 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 50%, #dee2e6 100%)',
      }
    },
  },
  plugins: [],
};