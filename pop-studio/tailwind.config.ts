import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { booth: "#130F18", panel: "#1C1624", line: "#2E2539", alex: "#FFB020", sam: "#5EEAD4", mute: "#9A90A8" },
      fontFamily: { display: ["var(--font-display)"], sans: ["var(--font-body)"] },
    },
  },
  plugins: [],
} satisfies Config;
