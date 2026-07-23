/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./entrypoints/**/*.{html,tsx,ts}",
    "./components/**/*.{tsx,ts}",
    "./pages/**/*.{tsx,ts}",
  ],
  theme: {
    extend: {
      colors: {
        xhs: {
          red: "#FF2442",
          "red-hover": "#E61F3C",
          bg: "#FAFAFA",
          text: "#333333",
          "text-secondary": "#999999",
          border: "#EEEEEE",
          "border-light": "#F5F5F5",
        },
      },
    },
  },
  plugins: [],
};
