/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Palette de couleurs personnalisée Nzoo Immo
        primary: {
          // Thème « Chaleur de Kin » : sable, vert profond, terre cuite
          50: '#EFE5D3',
          100: '#E4D6BE',
          200: '#D6C4A6',
          300: '#B3A086',
          400: '#7D6F5F',
          500: '#5A5045',
          600: '#4A4136',
          700: '#3E3428',
          800: '#2C2A22',
          900: '#16332A',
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
        'nzoo-dark': '#16332A',    // Vert profond : texte principal et boutons
        'nzoo-white': '#FFFFFF',   // Blanc pur
        'nzoo-gray': '#DCCFB9',    // Lignes et bordures (sable foncé)
        'nzoo-black': '#000000',   // Noir pur
        
        // Variations pour les états
        'nzoo-dark-light': '#23463A',
        'nzoo-dark-lighter': '#2F5A4A',
        'nzoo-gray-dark': '#CDBEA4',
        'nzoo-gray-darker': '#B9A88B',
        // Accent chaud pour les actions (réserver, payer)
        'nzoo-sun': '#E39A2D',
        'nzoo-sun-dark': '#C98219',
        // Chaleur de Kin
        night: '#F3EBDD',      // fond de page (sable) et texte clair sur les boutons
        surface: { DEFAULT: '#FBF7F0', 2: '#EFE5D3', 3: '#EDE3D1' },
        gold: { DEFAULT: '#A8401F', dark: '#8C3519' },   // terre cuite : actions principales
        kin: { green: '#16332A', sand: '#E2C79A', clay: '#B4472A' },
      },
      fontFamily: {
        'sans': ['Outfit', 'system-ui', 'sans-serif'],
        'poppins': ['Outfit', 'sans-serif'],
        'montserrat': ['"Bricolage Grotesque"', 'sans-serif'],
        'heading': ['"Bricolage Grotesque"', 'sans-serif'],
        'body': ['Outfit', 'sans-serif'],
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
        'soft': '0 2px 15px -3px rgba(22, 51, 42, 0.1), 0 10px 20px -2px rgba(22, 51, 42, 0.05)',
        'medium': '0 4px 25px -5px rgba(22, 51, 42, 0.15), 0 10px 10px -5px rgba(22, 51, 42, 0.08)',
        'strong': '0 10px 40px -10px rgba(22, 51, 42, 0.25), 0 4px 25px -5px rgba(22, 51, 42, 0.15)',
        'nzoo': '0 8px 32px -8px rgba(22, 51, 42, 0.3)',
        'nzoo-hover': '0 12px 40px -8px rgba(22, 51, 42, 0.4)',
      },
      backdropBlur: {
        'xs': '2px',
      },
      backgroundImage: {
        'gradient-nzoo': 'linear-gradient(180deg, #F3EBDD 0%, #EFE5D3 100%)',
        'gradient-nzoo-light': 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 50%, #dee2e6 100%)',
      }
    },
  },
  plugins: [],
};