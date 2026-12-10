// Cài đặt máy tính theo mẫu Windows Settings (PLAN UX 3.8, d-shell-ds-10) và lịch thông báo khi Telegram chưa kết nối
// (d-en-home-21): mọi tab dùng SettingsCard/SettingRow, công tắc khay chỉ ở một nơi, ô màu nhấn đúng theme,
// Chẩn đoán không hiện tên bảng CSDL, đăng xuất có hộp xác nhận. Kiểm hiển thị của hai component ở
// tests/renderer/desktop-settings.test.ts.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCENT_UNLOCKS } from '../../src/core/game'

const ROOT = path.resolve(__dirname, '../..')
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const SETTINGS = path.join(ROOT, 'src/renderer/src/pages/settings')
const pages = fs
  .readdirSync(SETTINGS)
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => [f, fs.readFileSync(path.join(SETTINGS, f), 'utf8')] as const)

describe('mọi tab Cài đặt cùng một mẫu', () => {
  it('không còn tiêu đề thẻ tự viết (h3, font-display text-lg) hay helper hàng cục bộ', () => {
    for (const [file, src] of pages) {
      expect(src, file).not.toMatch(/<h3\b/)
      expect(src, file).not.toContain('font-display text-lg')
      expect(src, file).not.toMatch(/function (Row|SectionTitle)\b/)
    }
    expect(read('src/renderer/src/components/shell/Updates.tsx')).not.toMatch(/<h3\b/)
  })

  it('dưới 1200px mục cài đặt là thanh tab trên đầu; mục đang chọn có vạch nhấn', () => {
    const src = read('src/renderer/src/pages/settings/SettingsPage.tsx')
    expect(src).toContain("'(min-width: 1200px)'")
    expect(src).toContain('<TabList')
    expect(src).toContain('before:bg-accent')
  })

  it('công tắc chạy ngầm và khởi động cùng Windows chỉ ở tab Chung › Hệ thống', () => {
    for (const [file, src] of pages) {
      const toggles = (src.match(/checked=\{settings\.(runInBackground|launchAtLogin)\}/g) ?? []).length
      expect(toggles, file).toBe(file === 'GeneralSettings.tsx' ? 2 : 0)
    }
    const tg = read('src/renderer/src/pages/settings/TelegramSettings.tsx')
    expect(tg).toContain("navigate('/settings/general#system')")
    expect(read('src/renderer/src/pages/settings/GeneralSettings.tsx')).toContain('id="system"')
  })

  it('ô màu nhấn lấy biến --swatch-* có giá trị cho cả theme tối và sáng, không mã hex trong trang', () => {
    const general = read('src/renderer/src/pages/settings/GeneralSettings.tsx')
    expect(general).not.toMatch(/#[0-9a-f]{6}\b/i)
    expect(general).toContain('var(--swatch-${a.key})')
    const css = read('src/renderer/src/styles.css')
    const dark = css.slice(css.indexOf('--swatch-aurora'))
    const at = css.search(/:root\[data-theme='light'\] \{\s*--swatch-aurora/)
    expect(at).toBeGreaterThan(0)
    const light = css.slice(at)
    for (const { key } of ACCENT_UNLOCKS) {
      expect(dark, key).toMatch(new RegExp(`--swatch-${key}: #[0-9a-f]{6};`))
      expect(light, key).toMatch(new RegExp(`--swatch-${key}: #[0-9a-f]{6};`))
      // Giá trị ô bằng đúng --accent của màu đó (khối data-accent trong cùng file), theme tối
      if (key !== 'aurora') {
        const accent = css.match(new RegExp(`:root\\[data-accent='${key}'\\] \\{\\s*--accent: (#[0-9a-f]{6})`))?.[1]
        expect(dark).toContain(`--swatch-${key}: ${accent};`)
      }
    }
  })

  it('Chẩn đoán: mọi bảng đếm có nhãn tiếng Việt, phần kỹ thuật thu gọn', () => {
    const about = read('src/renderer/src/pages/settings/AboutSettings.tsx')
    const handlers = read('src/main/ipc/kernelHandlers.ts')
    const list = handlers.slice(handlers.indexOf("r.handle('app:diagnostics'"))
    const tables = [...list.slice(0, list.indexOf(']')).matchAll(/'([a-z_]+)'/g)].map((m) => m[1])
    expect(tables.length).toBeGreaterThan(5)
    for (const t of tables) expect(about, t).toMatch(new RegExp(`\\b${t}: \\{ en: '[^']+', vi: '[^']+' \\}`))
    expect(about).toContain('<details')
    expect(about).toContain('Chi tiết kỹ thuật')
    // Màn hình không hiện huy hiệu tên bảng thô nữa
    expect(about).not.toContain('<Badge')
  })

  it('đăng xuất là hàng riêng, bấm mở hộp xác nhận nêu việc chưa gửi và việc cần mạng', () => {
    const acc = read('src/renderer/src/pages/settings/AccountSettings.tsx')
    const btn = acc.slice(acc.indexOf('data-testid="account-signout"'))
    expect(btn.slice(0, 200)).toContain('onClick={() => setAskOut(true)}')
    expect(acc).toContain('function SignOutDialog')
    expect(acc).toContain("useApi('sync:status', undefined, [open])")
    expect(acc).toContain('việc chưa gửi')
    expect(acc).toContain('sẽ cần mạng để đăng nhập lại')
    expect(acc).toContain('confirmTestId="account-signout-confirm"')
  })
})

describe('lịch thông báo khi Telegram chưa kết nối (d-en-home-21)', () => {
  const src = read('src/modules/coach/renderer/components/ScheduleTab.tsx')
  it('không cho Gửi thử Telegram, chip Telegram không trông như đang bật, có nút Kết nối Telegram', () => {
    expect(src).toMatch(/\{st\.telegramConnected && \(\s*<Button[\s\S]{0,200}data-testid="coach-test-telegram"/)
    expect(src).toMatch(/unavailable=\{\s*st\.telegramConnected\s*\? undefined/)
    expect(src).toContain('border-dashed')
    expect(src).toContain("L('Connect Telegram', 'Kết nối Telegram')")
  })
})
