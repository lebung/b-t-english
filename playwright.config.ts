import { defineConfig } from '@playwright/test'

// E2E chạy app Electron đã build (cần electron-vite build trước)
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/playwright.json' }]],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  outputDir: 'test-results/e2e-artifacts',
  // Thư mục dữ liệu app tạo dưới một thư mục tạm mỗi lần chạy, xong thì xoá
  globalSetup: './tests/e2e/global-setup.ts',
})
