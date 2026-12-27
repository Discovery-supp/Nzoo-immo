/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Palette de couleurs personnalisée Nzoo Immo
        primary: {
          // Thème « hôtel » : beige, blanc cassé, doré
          50: '#EFE8DC',
          100: '#E5DCCC',
          200: '#D6CBB7',
          300: '#ADA190',
          400: '#7E7466',
          500: '#625A4F',
          600: '#4E473E',
          700: '#3B352E',
          800: '#2F2A24',
          900: '#2B2620',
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
        'nzoo-dark': '#2B2620',    // Encre chaude : texte principal
        'nzoo-white': '#FFFFFF',   // Blanc pur
        'nzoo-gray': '#E5DCCC',    // Lignes
        'nzoo-black': '#000000',   // Noir pur
        
        // Variations pour les états
        'nzoo-dark-light': '#3B352E',
        'nzoo-dark-lighter': '#4E473E',
        'nzoo-gray-dark': '#D6CBB7',
        'nzoo-gray-darker': '#D0C4AF',
        // Accent chaud pour les actions (réserver, payer)
        'nzoo-sun': '#E39A2D',
        'nzoo-sun-dark': '#C98219',
        // Hôtel
        night: '#F7F3EC',      // fond de page et texte clair des boutons
        surface: { DEFAULT: '#FFFFFF', 2: '#EFE8DC', 3: '#EFE8DC' },
        gold: { DEFAULT: '#8C6428', dark: '#74521F', light: '#C9A46A' },   // doré : actions
        kin: { green: '#8C6428', sand: '#EFE8DC', clay: '#8C6428' },
      },
      fontFamily: {
        'sans': ['"Source Sans 3"', 'system-ui', 'sans-serif'],
        'poppins': ['"Source Sans 3"', 'sans-serif'],
        'montserrat': ['"Cormorant Garamond"', 'Georgia', 'serif'],
        'heading': ['"Cormorant Garamond"', 'Georgia', 'serif'],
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
        'xl': '0.625rem',
        '2xl': '0.75rem',
        '3xl': '1rem',
        '4xl': '1.25rem',
      },
      boxShadow: {
        'soft': '0 1px 2px rgba(43, 38, 32, 0.05), 0 4px 14px rgba(43, 38, 32, 0.06)',
        'medium': '0 1px 2px rgba(43, 38, 32, 0.06), 0 8px 24px rgba(43, 38, 32, 0.08)',
        'strong': '0 2px 4px rgba(43, 38, 32, 0.06), 0 12px 32px rgba(43, 38, 32, 0.12)',
        'nzoo': '0 4px 14px rgba(43, 38, 32, 0.08)',
        'nzoo-hover': '0 8px 24px rgba(43, 38, 32, 0.12)',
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