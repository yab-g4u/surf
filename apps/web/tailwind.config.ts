import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          '"Helvetica Neue"',
          "Arial",
          "sans-serif"
        ],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          '"Liberation Mono"',
          '"Courier New"',
          "monospace"
        ]
      },
      colors: {
        surf: {
          bg: "#fafafa",
          surface: "#ffffff",
          panel: "#f4f4f5",
          border: "#e4e4e7",
          borderSubtle: "#f1f1f4",
          text: "#09090b",
          textSecondary: "#52525b",
          textMuted: "#71717a",
          textSubtle: "#a1a1aa",
          accent: "#2563eb",
          accentHover: "#1d4ed8",
          accentLight: "#eff6ff"
        }
      },
      boxShadow: {
        subtle: "0 1px 2px 0 rgba(0, 0, 0, 0.04)",
        elevated: "0 4px 12px 0 rgba(0, 0, 0, 0.05), 0 1px 2px 0 rgba(0, 0, 0, 0.04)",
        command: "0 16px 40px 0 rgba(0, 0, 0, 0.12), 0 0 0 1px rgba(0, 0, 0, 0.06)"
      }
    }
  },
  plugins: []
};

export default config;
