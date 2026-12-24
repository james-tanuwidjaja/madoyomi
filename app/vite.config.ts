import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

const host = process.env.TAURI_DEV_HOST;
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],

  // The reader is a lazy route that imports the window API: pre-bundled up front, so its first open in
  // `pnpm dev` doesn't make Vite optimize it and reload the page mid-navigation.
  optimizeDeps: {
    include: [
      "@tauri-apps/api/window",
      "@tauri-apps/plugin-notification",
      "@tauri-apps/plugin-opener",
    ],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    // CHANGELOG.md, which the app shows (stores/changelog.ts), is outside this folder
    fs: { allow: [here("..")] },
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
});
