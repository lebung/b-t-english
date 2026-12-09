import { defineConfig } from '@playwright/test'

// Chụp ảnh giao diện bản máy tính (PLAN UX 0.1): npm run ui:shots. Không chạy trong npm run test:e2e.
export default defineConfig({
  testDir: 'tests/visual',
  // Không dùng outputDir mặc định: Playwright xóa thư mục đó mỗi lần chạy
  outputDir: 'test-results/ui-shots/.pw-output',
  timeout: 40 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { trace: 'off', screenshot: 'off' },
})
