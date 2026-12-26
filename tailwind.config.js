/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Palette de couleurs personnalisée Nzoo Immo
        primary: {
          // Thème sobre : gris chauds, encre, un seul vert pour les actions
          50: '#F2F1EC',
          100: '#E7E5DF',
          200: '#D6D3CB',
          300: '#A8A49B',
          400: '#77736B',
          500: '#5E5A53',
          600: '#4A4741',
          700: '#38352F',
          800: '#2A2824',
          900: '#1F2328',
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
        'nzoo-dark': '#1F2328',    // Encre : texte principal
        'nzoo-white': '#FFFFFF',   // Blanc pur
        'nzoo-gray': '#E2DFD8',    // Lignes
        'nzoo-black': '#000000',   // Noir pur
        
        // Variations pour les états
        'nzoo-dark-light': '#33383E',
        'nzoo-dark-lighter': '#4A4741',
        'nzoo-gray-dark': '#D6D3CB',
        'nzoo-gray-darker': '#C9C5BC',
        // Accent chaud pour les actions (réserver, payer)
        'nzoo-sun': '#E39A2D',
        'nzoo-sun-dark': '#C98219',
        // Sobre
        night: '#FAFAF7',      // fond de page et texte des boutons
        surface: { DEFAULT: '#FFFFFF', 2: '#F2F1EC', 3: '#F2F1EC' },
        gold: { DEFAULT: '#2F5D50', dark: '#244A40' },   // vert sobre : actions et liens
        kin: { green: '#2F5D50', sand: '#F2F1EC', clay: '#2F5D50' },
      },
      fontFamily: {
        'sans': ['"Source Sans 3"', 'system-ui', 'sans-serif'],
        'poppins': ['"Source Sans 3"', 'sans-serif'],
        'montserrat': ['"Source Serif 4"', 'Georgia', 'serif'],
        'heading': ['"Source Serif 4"', 'Georgia', 'serif'],
        'body': ['"Source Sans 3"', 'sans-serif'],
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
        'xl': '0.5rem',
        '2xl': '0.5rem',
        '3xl': '0.625rem',
        '4xl': '0.75rem',
      },
      boxShadow: {
        // Pas d'ombres décoratives : un simple filet
        'soft': '0 0 0 1px #E2DFD8',
        'medium': '0 0 0 1px #E2DFD8',
        'strong': '0 0 0 1px #D6D3CB',
        'nzoo': '0 0 0 1px #E2DFD8',
        'nzoo-hover': '0 0 0 1px #C9C5BC',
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