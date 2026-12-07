import { defineConfig, devices } from "@playwright/test";

/*
 * End-to-end tests against the real API. Start a local backend first (never a
 * production one), for example from backend/:
 *
 *   APP_ENV=local DATABASE_URL=sqlite+aiosqlite:///./crewww-e2e.db REDIS_URL= \
 *   REDIS_REQUIRED=false FRONTEND_ORIGINS=http://127.0.0.1:4174 \
 *   python -m alembic upgrade head && python -m app.seed && \
 *   python -m uvicorn app.main:app --port 8000
 *
 * then: npx playwright test -c playwright.api.config.ts
 */
const baseURL = process.env.PW_BASE_URL ?? "http://127.0.0.1:4174";
const api = process.env.PW_API_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /\.api\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium-api", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx vite --host 127.0.0.1 --port 4174 --strictPort",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { VITE_DATA_MODE: "api", VITE_API_BASE_URL: api, BUILD_TARGET: "docker" },
  },
});
