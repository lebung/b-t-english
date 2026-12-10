// Gia sư AI (PLAN UX 4.10; p-shell-core-18, d-en-productive-05, d-en-productive-22): "Lỗi của tôi" có nhãn chữ,
// phong cách gia sư chọn bằng danh sách gọn, lỗi AI viết bằng lời thường kèm nút "Thử lại" gửi lại tin còn trong ô.
// Máy chủ giả trả 503 cho mọi function (máy chủ chưa bật AI); lần thử lại trả một câu trả lời giả trong trang.
import { expect, test } from './phone'

const SHOTS = process.env.LQ_TUTOR_SHOTS

test('Gia sư: Lỗi của tôi có chữ, chọn phong cách gọn, lỗi AI lời thường và Thử lại gửi lại tin', async ({ phone }) => {
  const { page } = phone
  await phone.open('/tutor')
  const main = page.locator('main')

  // "Lỗi của tôi" là nút có chữ (không còn biểu tượng mũi tên vòng không nhãn), mở danh sách lỗi
  const mistakes = page.getByTestId('tutor-mistakes')
  await expect(mistakes).toHaveText(/^Lỗi của tôi( \(\d+\))?$/)
  await mistakes.click()
  await expect(page.getByRole('dialog')).toContainText('Lỗi hay lặp lại của tôi')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Phong cách gia sư: danh sách gọn mỗi kiểu một dòng, kiểu đang dùng được đánh dấu
  const style = page.getByTestId('tutor-style')
  await expect(style).toContainText('Gia sư thân thiện')
  await style.click()
  const list = page.getByRole('radiogroup')
  await expect(list.getByRole('radio')).toHaveCount(7)
  await expect(page.getByTestId('tutor-style-friendly')).toHaveAttribute('aria-checked', 'true')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/english__tutor__style-sheet__dark-390x844.png` })
  await page.getByTestId('tutor-style-ielts').click()
  await expect(style).toContainText('Giám khảo IELTS')

  // Gửi khi máy chủ chưa bật AI: câu thường, không lộ lệnh hay tên khóa; tin nhắn vẫn còn trong ô soạn
  const box = page.getByPlaceholder('Viết một câu tiếng Anh…')
  await box.fill('I has a cat.')
  await page.getByRole('button', { name: 'Gửi' }).click()
  const err = page.getByTestId('tutor-error')
  await expect(err).toContainText('Gia sư AI tạm thời chưa trả lời được')
  await expect(err).not.toContainText(/GEMINI|secret|supabase/i)
  await expect(box).toHaveValue('I has a cat.')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/english__tutor__error__dark-390x844.png` })

  // Thử lại: máy chủ trả lời được thì tin nhắn và câu trả lời hiện, báo lỗi biến mất
  await page.route('**/functions/v1/tutor', (route) =>
    route.fulfill({
      json: {
        reply: 'Nice! You have a cat. What is its name?',
        corrections: [{ original: 'I has', corrected: 'I have', category: 'grammar', explanation: 'I đi với have.' }],
      },
    }),
  )
  await err.getByRole('button', { name: 'Thử lại' }).click()
  await expect(main).toContainText('Nice! You have a cat.')
  await expect(main).toContainText('I have')
  await expect(err).toHaveCount(0)
  await expect(box).toHaveValue('')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/english__tutor-chat__dark-390x844.png` })
  expect(phone.errors).toEqual([])
})
