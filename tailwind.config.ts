import type { Config } from "tailwindcss";

export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#0049db", 50: "#eef3ff", 100: "#dbe6ff", 600: "#0049db", 700: "#0039ad" },
        noite: "#050D1F",
      },
      fontFamily: { sans: ["var(--fonte)", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
} satisfies Config;
