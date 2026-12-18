/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    // Some Stellar dependencies expect Node's `global`.
    global: "globalThis",
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2500,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    // Let Vite transform the wallet kit, whose dependencies mix ESM and CommonJS.
    server: { deps: { inline: [/@creit\.tech/, /@stellar\/freighter-api/] } },
  },
});
