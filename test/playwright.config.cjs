const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: __dirname,
  testMatch: '*.spec.cjs',
  fullyParallel: true,
  use: {
    baseURL: 'http://127.0.0.1:3000',
    viewport: { width: 1440, height: 1050 },
    headless: true,
    launchOptions: process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox','--disable-dev-shm-usage'] } : {}
  },
  webServer: { command: 'node server.cjs', cwd: require('node:path').join(__dirname,'..'), url: 'http://127.0.0.1:3000', reuseExistingServer: !process.env.CI }
});
