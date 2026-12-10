// Một bộ chọn "Ngôn ngữ đề thi" ở trang Luyện thi (PLAN UX 2.4): Tiếng Việt / Tiếng Anh, +25% thời gian chỉ khi
// chọn Tiếng Anh; 'bi' (Song ngữ) đã lưu đọc như Tiếng Việt và không bị ghi lại vào hồ sơ đồng bộ
import { expect, NOW, test, type Phone } from './phone'

const prefsJson = (rows: Iterable<{ tbl: string; data: Record<string, unknown> }>) => {
  const r = [...rows].find((x) => x.tbl === 'account_prefs')
  return JSON.parse(String(r?.data.json ?? '{}')) as { istqbLang?: string; nonNative?: boolean }
}

// Hồ sơ tài khoản như một máy khác vừa lưu, lần mở sau app kéo về. Đồng hồ trang đứng yên ở NOW và dòng
// cùng giờ thì dòng đến sau thắng, nên dòng giả ghi giờ NOW để lần chọn sau trong app vẫn ghi đè được
function pushPrefs(phone: Phone, patch: Record<string, unknown>, at: string) {
  const row = [...phone.cloud.rows.values()].find((x) => x.tbl === 'account_prefs')!
  const json = JSON.stringify({ ...JSON.parse(String(row.data.json)), ...patch, updatedAt: at })
  phone.cloud.write({ ...row, data: { json, updated_at: at }, client_updated_at: at })
}

test("ISTQB: Ngôn ngữ đề thi – 'bi' cũ là Tiếng Việt, đổi sang Tiếng Anh thì hiện +25%", async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/practice')
  const group = page.getByRole('radiogroup', { name: 'Ngôn ngữ đề thi' })
  const vi = group.getByRole('radio', { name: 'Tiếng Việt' })
  const en = group.getByRole('radio', { name: 'Tiếng Anh' })
  const extra = page.getByRole('switch', { name: /Thêm 25% thời gian/ })
  await expect(group.getByRole('radio')).toHaveCount(2)
  await expect(page.getByText('Song ngữ')).toHaveCount(0)

  // Tài khoản đang lưu Tiếng Anh: lần mở sau đọc đúng (chứng tỏ hồ sơ đã kéo về)
  pushPrefs(phone, { istqbLang: 'en', nonNative: true }, new Date(NOW).toISOString())
  await page.reload()
  await expect(en).toHaveAttribute('aria-checked', 'true')
  await expect(extra).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId('istqb-exam-lang')).toContainText('75 phút')

  // 'bi' (Song ngữ của bản cũ) đọc như Tiếng Việt: không có +25%, đề chuẩn 60 phút
  pushPrefs(phone, { istqbLang: 'bi' }, new Date(NOW).toISOString())
  const pushes = phone.cloud.pushes
  await page.reload()
  await expect(vi).toHaveAttribute('aria-checked', 'true')
  await expect(extra).toHaveCount(0)
  await expect(page.getByTestId('istqb-exam-lang')).toContainText('60 phút')
  // Chỉ đọc: không đẩy gì lên, hồ sơ trên máy chủ vẫn giữ 'bi'
  expect(phone.cloud.pushes).toBe(pushes)
  expect(prefsJson(phone.cloud.rows.values()).istqbLang).toBe('bi')

  // Chọn Tiếng Anh: chỉ ghi 'en', công tắc +25% hiện với mặc định đang có (bật)
  await en.click()
  await expect(en).toHaveAttribute('aria-checked', 'true')
  await expect(extra).toHaveAttribute('aria-checked', 'true')
  await expect.poll(() => prefsJson(phone.cloud.rows.values()).istqbLang).toBe('en')
  expect(phone.errors).toEqual([])
})

test('ISTQB: thẻ thiết lập lộ trình không còn chỗ chọn ngôn ngữ thứ hai', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb', { prefs: { setup: { istqb: false, code: true } } })
  // Thiết lập là dải gọn (PLAN UX 2.2); form nằm trong Sheet
  await page.getByTestId('setup-open-istqb').click()
  const setup = page.getByTestId('setup-sheet-istqb')
  await expect(setup).toBeVisible()
  await expect(setup.getByText('Song ngữ')).toHaveCount(0)
  await expect(setup.getByRole('switch')).toHaveCount(0)
  await expect(setup).toContainText('Ngôn ngữ đề thi chọn ở trang Luyện thi')
  expect(phone.errors).toEqual([])
})
