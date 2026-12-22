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
        abyss: "#04151B",
        deep: "#07222B",
        panel: "#0B3240",
        teal: {
          DEFAULT: "#0E4A5C",
          mid: "#146B80",
        },
        cyanEnergy: "#38BDF8",
        aqua: "#5EEAD4",
        ice: "#7DD3FC",
        rechargeLime: "#A3E635",
        limeDeep: "#84CC16",
        sandstone: "#D97706",
        amber: "#F59E0B",
        warning: "#F59E0B",
        critical: "#EF4444",
        success: "#22C55E",
        inkLight: "#F8FAFC",
        inkMuted: "#CBD5E1",
        darkText: "#082F49",
      },
      fontFamily: {
        display: ["var(--font-display)", "Anton", "Oswald", "Impact", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "IBM Plex Mono", "monospace"],
      },
      borderRadius: {
        card: "24px",
        panel: "28px",
        control: "12px",
        dock: "20px",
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
