import { defineConfig, devices } from '@playwright/test';

// End-to-end tests for the "Wokół osoby" view (version 4). They run against the
// Vite dev server in local mode: no Firebase config, so every test starts from
// its own browser storage and nothing leaves the machine.
const PORT = 8016;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/drzewo_genealogiczne/`,
    trace: 'off',
    locale: 'pl-PL',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'telefon', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/drzewo_genealogiczne/`,
    reuseExistingServer: !process.env.CI,
    env: { VITE_FIREBASE_CONFIG: '' },
  },
});
