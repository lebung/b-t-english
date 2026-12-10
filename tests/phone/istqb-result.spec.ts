// Trang kết quả ISTQB (PLAN UX 2.6): thẻ điểm → "Xem lại N câu sai" → lưới nhảy câu, câu gập sẵn, lọc → Bước tiếp theo
// → Phân tích (gập). Mất mạng: chỉ Báo cáo đánh giá và Giải thích bằng AI ghi "Cần mạng"; "Luyện lại các LO sai" vẫn
// bắt đầu được một bài bằng câu chưa làm có sẵn (p-istqb-04, p-istqb-05, d-istqb-19)
import { expect, test, type Phone } from './phone'

interface Rec {
  id: string
  mode: string
  submittedAt: string
  items: { given: string[]; correct: string[] }[]
}
const attemptsOf = (phone: Phone): Rec[] =>
  phone.fx.datasets.main
    .filter((r) => r.tbl === 'istqb_attempts')
    .map((r) => JSON.parse(String(r.data.data)) as Rec)
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
const ok = (it: Rec['items'][number]) =>
  it.given.length === it.correct.length && it.given.every((g) => it.correct.includes(g))

test('kết quả đề chuẩn: nút chính mở câu sai đầu tiên, lưới nhảy câu, tóm tắt không lộ ký hiệu bảng', async ({
  phone,
}) => {
  const { page } = phone
  const exam = attemptsOf(phone)
    .filter((a) => a.mode === 'standard')
    .at(-1)!
  const firstWrong = exam.items.findIndex((it) => !ok(it))
  const notCorrect = exam.items.filter((it) => !ok(it)).length
  await phone.open(`/istqb/result/${exam.id}`)
  await expect(page.getByTestId('istqb-outcome')).toBeVisible()
  // Một nút chính trên màn đầu: "Xem lại N câu sai" (báo cáo AI không còn là nút chính)
  const review = page.getByTestId('istqb-review-wrong')
  await expect(review).toHaveText(`Xem lại ${notCorrect} câu sai`)
  await expect(review).toHaveAttribute('data-variant', 'primary')
  await expect(page.getByTestId('istqb-report')).not.toHaveAttribute('data-variant', 'primary')
  // Câu gập sẵn; phần phân tích gập
  await expect(page.locator('[data-testid^="istqb-review-"][open]')).toHaveCount(0)
  await expect(page.getByTestId('istqb-analysis')).not.toHaveAttribute('open', '')
  await review.click()
  const card = page.getByTestId(`istqb-review-${firstWrong}`)
  await expect(card).toHaveAttribute('open', '')
  await expect(card).toBeInViewport()
  // Lưới: chạm một câu đúng khi đang lọc Sai thì chuyển sang Tất cả và mở câu đó
  const right = exam.items.findIndex(ok)
  await page.getByTestId('review-grid').getByRole('button', { name: `Câu ${right + 1}:` }).click()
  await expect(page.getByRole('radio', { name: `Tất cả ${exam.items.length}` })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByTestId(`istqb-review-${right}`)).toHaveAttribute('open', '')
  await expect(page.getByTestId(`istqb-review-${right}`)).toBeInViewport()
  // Dòng tóm tắt là chữ trơn: không còn | hay --- của bảng Markdown
  const summaries = await page.locator('[data-testid^="istqb-review-"] summary p.line-clamp-2').allTextContents()
  expect(summaries.length).toBe(exam.items.length)
  for (const s of summaries) expect(s).not.toMatch(/\||---/)
  // Cấp K kèm nghĩa như Bài học và Phân tích (PLAN 2.8): "K2 · Hiểu", không còn "K2" trơn
  await expect(card.locator('summary')).toContainText(/K[1-3] · (Nhớ|Hiểu|Áp dụng)/)
  expect(phone.errors).toEqual([])
})

test('bài luyện không dán nhãn Đạt / Chưa đạt', async ({ phone }) => {
  const { page } = phone
  const practice = attemptsOf(phone)
    .filter((a) => a.mode === 'adaptive')
    .at(-1)!
  await phone.open(`/istqb/result/${practice.id}`)
  const card = page.getByTestId('istqb-score-card')
  await expect(card).toBeVisible()
  await expect(card).not.toContainText('Chưa đạt')
  await expect(page.getByTestId('istqb-outcome')).toHaveCount(0)
  await expect(page.getByTestId('istqb-summary')).toHaveText(/^Đúng \d+\/\d+ · /)
  // Lịch sử: hàng bài luyện không có chip Đạt / Chưa đạt
  await phone.go('/istqb/history')
  await expect(page.getByText('Luyện thích ứng').first()).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('mất mạng: AI ghi "Cần mạng", "Luyện lại các LO sai" vẫn bắt đầu được một bài', async ({ phone, context }) => {
  const { page } = phone
  const exam = attemptsOf(phone)
    .filter((a) => a.mode === 'standard')
    .at(-1)!
  // Nạp trước các màn sẽ mở khi mất mạng (bản test chặn service worker nên không có bộ đệm ngoại tuyến)
  await phone.open('/istqb/practice')
  await phone.go('/istqb/exam')
  await page.waitForTimeout(300)
  await phone.go(`/istqb/result/${exam.id}`)
  await expect(page.getByTestId('istqb-review-wrong')).toBeVisible()
  await context.setOffline(true)
  const report = page.getByTestId('istqb-report')
  await expect(report).toBeDisabled()
  await expect(page.getByTestId('istqb-next-steps')).toContainText('Cần mạng')
  await page.getByTestId('istqb-review-wrong').click()
  const firstWrong = exam.items.findIndex((it) => !ok(it))
  await expect(page.getByTestId(`istqb-explain-${firstWrong}`)).toBeDisabled()
  await expect(page.getByTestId('istqb-explain-all')).toBeDisabled()
  // Luyện lại các LO sai không cần mạng
  const retry = page.getByTestId('istqb-retry-los')
  await expect(retry).toBeEnabled()
  await retry.click()
  await expect(page).toHaveURL(/#\/istqb\/practice\?diag=.*src=result/)
  await expect(page.getByRole('heading', { name: 'Luyện lại các LO sai' })).toBeVisible()
  await expect(page.getByText('Đang ngoại tuyến: chỉ dùng câu mới có sẵn trên máy.', { exact: false })).toBeVisible()
  await page.getByTestId('istqb-start-diag').click()
  await expect(page).toHaveURL(/#\/istqb\/exam/)
  await expect(page.getByTestId('exam-counter')).toHaveText(/^1\/\d+$/)
  await context.setOffline(false)
  expect(phone.errors).toEqual([])
})
