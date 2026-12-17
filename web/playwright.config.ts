import { defineConfig, devices } from "@playwright/test";

const npmCli = process.env.npm_execpath;
const viteCommand = npmCli
  ? `"${process.execPath}" "${npmCli}" run dev -- --host 127.0.0.1 --port 4173 --strictPort`
  : "npm run dev -- --host 127.0.0.1 --port 4173 --strictPort";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: "http://127.0.0.1:4173",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: viteCommand,
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
});
