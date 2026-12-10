// Lời chữ trong các phòng (PLAN UX 4.11; d-en-productive-18, d-en-receptive-18, p-en-b-21): khung giao diện
// tiếng Việt, nội dung học giữ tiếng Anh, không lặp tên loại bài, không còn đơn vị và viết tắt tiếng Anh.
import { expect, test } from './phone'

test('Phòng nói: tiêu đề bài không lặp tên loại bài', async ({ phone }) => {
  const { page } = phone
  await phone.open('/speaking')
  const main = page.locator('main')
  await expect(main.getByText('Everyday Greetings').first()).toBeVisible()
  await expect(main).not.toContainText(/Shadowing:|Repeat:|Role-play:|Real World:|Challenge:/)
  expect(phone.errors).toEqual([])
})

test('Lộ trình phát âm: tên chặng, mô tả và tên bài bằng tiếng Việt', async ({ phone }) => {
  const { page } = phone
  await phone.open('/speaking/pronunciation')
  const main = page.locator('main')
  await expect(main.getByText('Nguyên âm ngắn cơ bản')).toBeVisible()
  await expect(main.getByText('Bài kiểm tra chặng').first()).toBeVisible()
  await expect(main).not.toContainText(/Module Exam|Practice [AB]|Basic Short Vowels|Master the five/)
  // Ký hiệu âm vẫn giữ nguyên
  await expect(main.getByText(/Luyện A — \/æ\//)).toBeVisible()
})

test('VOA: dòng ghi nguồn tiếng Việt, không còn nhãn "Public domain"', async ({ phone }) => {
  const { page } = phone
  await phone.open('/voa')
  const main = page.locator('main')
  await expect(main.getByText(/thuộc phạm vi công cộng/)).toBeVisible()
  await expect(main).not.toContainText('Public domain')
})

test('Từ theo cấp độ: từ loại viết tiếng Việt', async ({ phone }) => {
  const { page } = phone
  await phone.open('/vocab/levels')
  const main = page.locator('main')
  await expect(main.getByText('danh từ', { exact: true }).first()).toBeVisible()
  await expect(main.locator('span.italic', { hasText: /^(noun|verb|adj|adv|det|conj|prep|pron)(,|$)/ })).toHaveCount(0)
})

test('Kịch bản hội thoại: tóm tắt và chủ đề tiếng Việt, ghi nguồn ở chân trang thay chip', async ({ phone }) => {
  const { page } = phone
  await phone.open('/speaking/practice/cadence-coffee-chat-introductions')
  const main = page.locator('main')
  await expect(main.getByText(/Mở đầu một cuộc trò chuyện công việc ngắn/)).toBeVisible()
  await expect(main.getByText('Làm quen công việc')).toBeVisible()
  await expect(main).not.toContainText('Open a short professional conversation')
  await expect(main.getByText('Kịch bản hội thoại chuyển thể từ Cadence (MIT).')).toBeVisible()
  expect(phone.errors).toEqual([])
})
