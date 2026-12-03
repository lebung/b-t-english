// Mở app Electron với thư mục dữ liệu riêng và AI giả lập, gom lỗi console của renderer
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { _electron as electron, expect, type ElectronApplication, type Page } from '@playwright/test'
import { removeDir } from '../helpers/tempRoot'

export interface LaunchedApp {
  app: ElectronApplication
  page: Page
  userData: string
  consoleErrors: string[]
  close(opts?: { keepData?: boolean }): Promise<void>
}

const ROOT = path.resolve(__dirname, '../..')

// Thư mục dữ liệu do launchApp tạo, xoá khi app đóng
const ownedDirs = new Set<string>()

// Tạo thư mục dữ liệu trống trong thư mục tạm của lượt chạy
export function tempDataDir(prefix = 'lq-e2e-'): string {
  const parent = process.env.LQ_E2E_TMP && fs.existsSync(process.env.LQ_E2E_TMP) ? process.env.LQ_E2E_TMP : os.tmpdir()
  return fs.mkdtempSync(path.join(parent, prefix))
}

// Xoá thư mục dữ liệu trừ khi LQ_E2E_KEEP_DATA=1
export async function removeDataDir(dir: string): Promise<void> {
  if (process.env.LQ_E2E_KEEP_DATA === '1') return
  if (await removeDir(dir)) ownedDirs.delete(dir)
}

// Mở app Electron với thư mục dữ liệu mới hoặc đã có
export async function launchApp(userData?: string): Promise<LaunchedApp> {
  const dir = userData ?? tempDataDir()
  if (!userData) ownedDirs.add(dir)
  const env: Record<string, string> = { ...(process.env as Record<string, string>), LQ_E2E: '1', LQ_USER_DATA: dir }
  delete env.ELECTRON_RENDERER_URL
  delete env.ELECTRON_RUN_AS_NODE
  const flags = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream']
  // LQ_E2E_EXE=<đường dẫn exe> chạy cùng bộ test trên bản đóng gói
  const exe = process.env.LQ_E2E_EXE
  const app = await electron.launch(
    exe ? { executablePath: exe, args: flags, env } : { args: [ROOT, ...flags], cwd: ROOT, env },
  )
  const page = await app.firstWindow()
  const consoleErrors: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`))
  await page.waitForLoadState('domcontentloaded')
  return {
    app,
    page,
    userData: dir,
    consoleErrors,
    async close(opts) {
      await app.close()
      if (!opts?.keepData && ownedDirs.has(dir)) await removeDataDir(dir)
    },
  }
}

// Lọc các lỗi được phép trong test (vd không có giọng đọc trên CI)
export function seriousErrors(errors: string[]): string[] {
  return errors.filter((e) => !/Autofill|DevTools|speechSynthesis|net::ERR_FILE_NOT_FOUND.*favicon/i.test(e))
}

// Khẳng định không có lỗi renderer nghiêm trọng
export async function expectNoSeriousErrors(errors: string[]) {
  expect(seriousErrors(errors), seriousErrors(errors).join('\n')).toEqual([])
}

// Đóng hiệu ứng thưởng che trang
export async function dismissRewards(page: Page) {
  for (let i = 0; i < 8; i++) {
    const btn = page.getByTestId('reward-continue')
    if (!(await btn.isVisible().catch(() => false))) return
    // Thẻ đang animate ra vẫn "visible" nhưng bị tách giữa lúc click: không chờ
    await btn.click({ timeout: 2000 }).catch(() => undefined)
    await page.waitForTimeout(450)
  }
}

// Đổi chế độ học qua menu thương hiệu ở đầu sidebar
export async function switchMode(page: Page, mode: 'english' | 'code' | 'istqb') {
  await page.getByTestId('mode-switcher').click()
  await page.getByTestId(`mode-${mode}`).click()
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', mode)
}
