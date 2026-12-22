import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Canonical Natural Documentary Palette
        parchment: "#F5F8F2",
        sage: "#EDF4EC",
        greenSoft: "#DCEBDD",
        greenMuted: "#B9D9CC",
        greenPrimary: "#398B78",
        forestDeep: "#344B45",
        inkPrimary: "#1E2F2A",
        inkSecondary: "#52645C",
        warmGold: "#E9B94D",
        clayDanger: "#D97868",

        // Harmonized App Platform Tokens (prevents dark/neon leakage across dashboards)
        abyss: "#F5F8F2",
        deep: "#EDF4EC",
        panel: "#FFFFFF",
        teal: {
          DEFAULT: "#344B45",
          mid: "#398B78",
        },
        cyanEnergy: "#398B78",
        aqua: "#344B45",
        ice: "#52645C",
        rechargeLime: "#2E7363",
        limeDeep: "#245B4E",
        sandstone: "#C98A1A",
        amber: "#E9B94D",
        warning: "#B87A14",
        critical: "#D97868",
        success: "#398B78",
        inkLight: "#1E2F2A",
        inkMuted: "#52645C",
        darkText: "#FFFFFF",
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        display: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        card: "20px",
        panel: "24px",
        control: "12px",
        dock: "18px",
      },
      spacing: {
        18: "72px",
        22: "88px",
      },
      transitionTimingFunction: {
        hydro: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
