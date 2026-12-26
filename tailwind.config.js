/** Couleur lue dans une variable CSS « r g b », compatible avec les opacités (bg-accent/20). */
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const shades = (family, steps) => Object.fromEntries(steps.map((step) => [step, v(`${family}-${step}`)]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Toutes les couleurs passent par des variables CSS (src/index.css) : la
      // version d'origine (sombre et verte) et la version rose (claire) partagent
      // les mêmes classes. Le blanc et le noir, qui servent de voiles sur le fond
      // sombre, deviennent des teintes de prune et de rose sur le fond clair.
      colors: {
        white: v('white'),
        black: v('black'),
        slate: shades('slate', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]),
        amber: shades('amber', [200, 300, 400]),
        emerald: shades('emerald', [300, 400]),
        green: shades('green', [600]),
        lime: shades('lime', [300, 400]),
        red: shades('red', [400]),
        rose: shades('rose', [300, 400]),
        sky: shades('sky', [300, 400]),
        // Fond très sombre légèrement bleuté (ou rose très pâle).
        ink: {
          DEFAULT: v('ink'),
          soft: v('ink-soft'),
        },
        surface: {
          DEFAULT: v('surface'),
          raised: v('surface-raised'),
          sunken: v('surface-sunken'),
        },
        line: 'var(--c-line)',
        accent: {
          DEFAULT: v('accent'),
          light: v('accent-light'),
          dark: v('accent-dark'),
          ink: v('accent-ink'),
        },
        // Seconde teinte du dégradé : cyan futuriste, ou lilas dans la version rose.
        cyan: {
          DEFAULT: v('cyan'),
          soft: v('cyan-soft'),
        },
      },
      fontFamily: {
        sans: ['var(--font-sans)'],
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        glow: 'var(--shadow-glow)',
        nav: 'var(--shadow-nav)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        // Sans transform : un conteneur transformé devient le référentiel de ses
        // enfants en position fixed, ce qui décalerait le minuteur de repos.
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'pulse-ring': {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
        // Lente dérive des halos de fond, façon aurore.
        aurora: {
          '0%, 100%': { transform: 'translate3d(-4%, 0, 0) scale(1)' },
          '50%': { transform: 'translate3d(4%, -2%, 0) scale(1.12)' },
        },
        'sweep': {
          '0%': { transform: 'translateX(-120%)' },
          '100%': { transform: 'translateX(220%)' },
        },
        'draw': {
          from: { strokeDashoffset: 'var(--dash)' },
          to: { strokeDashoffset: '0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.25s ease-out both',
        'fade-in': 'fade-in 0.25s ease-out both',
        'scale-in': 'scale-in 0.18s ease-out both',
        'pulse-ring': 'pulse-ring 1.6s ease-in-out infinite',
        aurora: 'aurora 18s ease-in-out infinite',
        'aurora-slow': 'aurora 26s ease-in-out infinite reverse',
        sweep: 'sweep 2.4s ease-in-out infinite',
        draw: 'draw 1.2s ease-out both',
      },
    },
  },
  plugins: [],
};
