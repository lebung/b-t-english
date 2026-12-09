import { defineConfig } from '@playwright/test'

// Test bản điện thoại (PLAN UX 0.8): npm run test:phone. Build PWA vào thư mục riêng, preview trên cổng trống,
// máy chủ giả (scripts/phone-fake-cloud.cjs). Không đụng web/dist, không dùng cổng 5180.
// Bỏ build khi đã có bản build: PHONE_NO_BUILD=1 npm run test:phone
export default defineConfig({
  testDir: 'tests/phone',
  outputDir: 'test-results/phone-artifacts',
  globalSetup: './tests/phone/globalSetup.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    channel: 'msedge',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    colorScheme: 'dark',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
})
