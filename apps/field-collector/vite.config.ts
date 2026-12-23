import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const apiProxy = { "/api": { target: "http://localhost:8000", changeOrigin: true, rewrite: (path: string) => path.replace(/^\/api/, "") } };

export default defineConfig({
  plugins: [react(), VitePWA({
    registerType: "autoUpdate",
    includeAssets: ["icon.svg"],
    manifest: {
      name: "TAPAK Field Collector", short_name: "TAPAK Field", description: "Offline field evidence collection",
      start_url: "/", display: "standalone", theme_color: "#123d31", background_color: "#f7f5ef",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      ],
    },
    workbox: { navigateFallback: "/index.html", globPatterns: ["**/*.{js,css,html,svg,png}"] },
  })],
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
});
