/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cosmos: {
          900: "#040a12",
          800: "#091625",
          700: "#12263b",
          500: "#2a9d8f",
          300: "#9ad1d4",
          accent: "#ff9f1c"
        }
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(154, 209, 212, 0.2), 0 12px 30px rgba(4, 10, 18, 0.45)"
      }
    }
  },
  plugins: []
};
