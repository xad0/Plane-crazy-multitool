import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// The Android app's version lives in mobile/package.json; the app compares it with the newest release to offer updates.
const appVersion = (() => {
  try { return JSON.parse(readFileSync(new URL("../mobile/package.json", import.meta.url), "utf8")).version as string; } catch { return "0.0.0"; }
})();

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? "/Plane-crazy-multitool/",
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  test: { environment: "node", include: ["src/**/*.test.ts"], css: { include: [/container-fallback\.css/, /styles\.css/] } },
});
