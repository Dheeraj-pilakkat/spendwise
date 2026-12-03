import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: 0,
  timeout: 45_000,
  use: {
    baseURL: "http://localhost:3015",
    trace: "on-first-retry",
  },
  webServer: {
    command: "PORT=3015 node scripts/serve-static.mjs",
    url: "http://localhost:3015",
    reuseExistingServer: false,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          executablePath: "/usr/bin/google-chrome",
        },
      },
    },
  ],
});
