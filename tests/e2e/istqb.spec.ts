// Chế độ ISTQB qua UI thật: đề thi thử, báo cáo, ngân hàng câu hỏi, thuật ngữ, bài học, gia sư
import { expect, test } from '@playwright/test'
import { writeFakeSamplePack } from '../visual/fixtureData'
import {
  dismissRewards,
  expectNoSeriousErrors,
  launchApp,
  removeDataDir,
  switchMode,
  tempDataDir,
  type LaunchedApp,
} from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  lq = await launchApp()
  const res = await lq.page.evaluate(async () => [
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['movies'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    }),
    await window.lq.invoke('journey:placementSkip'),
  ])
  expect(
    res.map((r) => r.ok),
    JSON.stringify(res),
  ).toEqual([true, true])
  // Lần đầu chuyển về #/onboarding: reload trước để renderer đọc hồ sơ mới rồi về trang chủ
  await lq.page.reload()
  await lq.page.waitForSelector('#main-scroll')
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('mode-switcher')).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

test('ISTQB: mock exam, review, report, dashboard, history, bank', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  await expect(page).toHaveURL(/#\/istqb$/)
  await dismissRewards(page)
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  // Thanh bên ISTQB theo bảng ở PLAN 2.7: Hôm nay; Học; Luyện; Tiến độ. Đủ 8 mục, đường dẫn giữ nguyên
  const side = page.getByRole('navigation', { name: 'Main' })
  await expect(side.getByRole('link')).toHaveText([
    'Hôm nay',
    'Bài học',
    'Thuật ngữ',
    'Gia sư',
    'Ngân hàng câu hỏi',
    'Lịch sử',
    'Phân tích',
    'Báo cáo',
  ])
  await expect(side.getByRole('link', { name: 'Hôm nay' })).toHaveAttribute('href', '#/istqb')
  await expect(side.getByRole('link', { name: 'Ngân hàng câu hỏi' })).toHaveAttribute('href', '#/istqb/bank')
  // Chưa có đề chuẩn: trạng thái trung tính, không gắn "Chưa sẵn sàng" màu đỏ (PLAN 2.8)
  await expect(page.getByTestId('istqb-readiness')).toContainText('Chưa đủ dữ liệu – cần 1 đề chuẩn')
  await expect(page.getByTestId('istqb-readiness')).not.toContainText('Chưa sẵn sàng')
  await expect(page.getByTestId('istqb-level')).toContainText('Chưa đủ dữ liệu')
  // Việc tiếp theo (PLAN 2.2): chưa có đề chuẩn → đề thi thử chuẩn đầu tiên; cả trang chỉ một nút chính
  const nextStep = page.getByTestId('istqb-next-step')
  await expect(nextStep).toHaveAttribute('data-kind', 'plan')
  await expect(page.getByTestId('istqb-next-step-text')).toHaveText('Làm đề thi thử chuẩn đầu tiên (60 phút)')
  await expect(nextStep.getByRole('button', { name: 'Luyện thích ứng 10 câu' })).toBeVisible()
  await expect(page.getByTestId('page-istqb').locator('[data-variant="primary"]')).toHaveCount(1)
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb.png' })
  // Trang chủ (PLAN 2.3): hàng trạng thái thay dải Hôm nay; Sửa mở hộp thoại đặt ngày thi (dd/mm/yyyy) và mục tiêu
  const status = page.getByTestId('istqb-today')
  await expect(status.getByTestId('istqb-status-exam')).toContainText('Chưa đặt ngày')
  await expect(status.getByTestId('istqb-status-today')).toContainText('/10 câu')
  await expect(page.getByTestId('istqb-weakest')).toContainText('Yếu nhất:')
  await expect(page.getByTestId('istqb-progress')).toHaveCount(0)
  await page.getByTestId('istqb-plan-edit').click()
  const planDialog = page.getByRole('dialog', { name: 'Kế hoạch ôn thi' })
  const inMonth = new Date(Date.now() + 30 * 86400000)
  const dmy = (d: Date) =>
    `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  await planDialog.getByRole('textbox', { name: 'Ngày thi dự kiến' }).fill(dmy(inMonth))
  await planDialog.getByTestId('istqb-plan-goal').selectOption('20')
  await planDialog.getByTestId('istqb-plan-save').click()
  await expect(planDialog).toHaveCount(0)
  await expect(status.getByTestId('istqb-status-exam')).toContainText(/còn (29|30) ngày/)
  await expect(status.getByTestId('istqb-status-today')).toContainText('/20 câu')
  expect(await page.evaluate(() => localStorage.getItem('lq.istqb.dailyGoal'))).toBe('20')
  // Trả kế hoạch về như cũ cho các bước sau
  await page.evaluate(() => {
    localStorage.removeItem('lq.istqb.examDate')
    localStorage.removeItem('lq.istqb.dailyGoal')
  })
  await page.reload()
  await expect(page.getByTestId('istqb-status-exam')).toContainText('Chưa đặt ngày')
  // Một bộ chọn "Ngôn ngữ đề thi" (PLAN 2.4): hai lựa chọn, không Song ngữ; +25% chỉ khi Tiếng Anh; nhớ qua reload
  const langPicker = page.getByTestId('istqb-exam-lang')
  await expect(page.getByRole('tablist', { name: 'Ngôn ngữ đề thi' })).toHaveCount(1)
  await expect(langPicker.getByRole('tab')).toHaveText(['Tiếng Việt', 'Tiếng Anh'])
  await expect(page.getByTestId('page-istqb').getByText('Song ngữ')).toHaveCount(0)
  await expect(page.getByTestId('istqb-exam-lang-vi')).toHaveAttribute('aria-selected', 'true')
  await expect(langPicker.getByRole('switch')).toHaveCount(0)
  await page.getByTestId('istqb-exam-lang-en').click()
  await expect(langPicker.getByRole('switch', { name: 'Thêm 25% thời gian' })).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('istqb-exam-lang-en')).toHaveAttribute('aria-selected', 'true')
  // Giá trị Song ngữ cũ đọc như Tiếng Việt và không ghi lại
  await page.evaluate(() => {
    localStorage.removeItem('istqb.examLang')
    localStorage.setItem('lq.istqb.questionLang', 'bi')
  })
  await page.reload()
  await expect(page.getByTestId('istqb-exam-lang-vi')).toHaveAttribute('aria-selected', 'true')
  expect(await page.evaluate(() => localStorage.getItem('istqb.examLang'))).toBeNull()
  await page.evaluate(() => localStorage.removeItem('lq.istqb.questionLang'))

  // Đề thi thử chuẩn 40 câu: trả lời, đánh dấu, nộp bài
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByTestId('istqb-timer')).toBeVisible()
  await expect(page.getByTestId('istqb-navigator').getByRole('button')).toHaveCount(40)
  await page.getByTestId('istqb-option-a').click()
  await page.getByTestId('istqb-mark').click()
  await page.getByTestId('istqb-next').click()
  await page.getByTestId('istqb-option-b').click()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-exam.png' })
  // Reload tiếp tục lượt thi với đáp án đã lưu
  await page.reload()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByTestId('istqb-navigator').getByRole('button').nth(1)).toHaveClass(/text-accent/)
  await page.getByTestId('istqb-submit').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  await dismissRewards(page)
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  await expect(page.getByTestId('istqb-score')).toContainText('/40')
  await expect(page.getByTestId('istqb-review-2')).toBeVisible()
  // Thứ tự trang kết quả (PLAN 2.6): đề chuẩn có Đạt/Chưa đạt; mỗi câu gập sẵn; nút chính mở câu sai đầu tiên
  await expect(page.getByTestId('istqb-outcome')).toHaveText(/^(Đạt|Chưa đạt)$/)
  await expect(page.getByTestId('istqb-review-2')).toHaveAttribute('data-open', 'false')
  await expect(page.getByTestId('istqb-review-nav').getByRole('button')).toHaveCount(40)
  await expect(page.getByTestId('istqb-analysis')).not.toHaveAttribute('open')
  const reviewWrong = page.getByTestId('istqb-review-wrong')
  await expect(reviewWrong).toHaveText(/^Xem lại \d+ câu sai$/)
  await reviewWrong.click()
  const firstOpen = page.locator('[data-testid^="istqb-review-"][data-open="true"]')
  await expect(firstOpen).toHaveCount(1)
  await expect(firstOpen).toBeInViewport()
  // Lưới nhảy câu: bấm câu 3 thì mở câu 3; J sang câu sau trong danh sách đang lọc
  await page
    .getByTestId('istqb-review-nav')
    .getByRole('button', { name: /^Câu 3,/ })
    .click()
  await expect(page.getByTestId('istqb-review-2')).toHaveAttribute('data-open', 'true')
  await page.keyboard.press('j')
  await expect(page.getByTestId('istqb-review-3')).toHaveAttribute('data-open', 'true')
  await expect(page.getByTestId('istqb-review-3')).toBeInViewport()
  // Xem lại: không có hàng chọn ngôn ngữ hay Song ngữ trong thẻ câu (PLAN 2.4)
  await expect(page.getByTestId('page-istqb-result').getByRole('tablist', { name: 'Ngôn ngữ đề' })).toHaveCount(0)
  await expect(page.getByTestId('page-istqb-result').getByText('Song ngữ')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-result.png' })

  // Báo cáo nghiêm ngặt kèm dữ liệu kiểm toán
  await page.getByTestId('istqb-report').click()
  await expect(page.getByTestId('istqb-report-detail')).toBeVisible()
  await expect(page.getByTestId('istqb-report-audit')).toContainText('istqb.assess')
  await expect(page.getByTestId('istqb-report-detail')).not.toContainText(/xuất sắc|chắc chắn đỗ/)
  // Cấu trúc lỗ hổng học tập: đánh giá chung và kế hoạch ôn, nhãn tiếng Việt
  await expect(page.getByTestId('istqb-report-overall')).toBeVisible()
  await expect(page.getByTestId('istqb-report-plan')).toBeVisible()
  await expect(page.getByTestId('istqb-report-detail')).not.toContainText(
    /not_ready|borderline|approaching|likely_ready/,
  )
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-report.png', fullPage: true })

  // Dashboard và lịch sử
  // Phân tích chia ba tab (PLAN 2.7): Tổng quan · Theo chương và LO · Lỗ hổng
  await page.evaluate(() => (window.location.hash = '#/istqb/dashboard'))
  await expect(page.getByTestId('page-istqb-dashboard')).toBeVisible()
  await expect(page.getByTestId('istqb-stats')).toContainText('1 đề chuẩn 40 câu')
  // Mỗi tab tối đa một nút chính; Tổng quan không có
  await expect(page.getByTestId('page-istqb-dashboard').locator('[data-variant="primary"]')).toHaveCount(0)
  await page.getByTestId('istqb-dashboard-tab-lo').click()
  await expect(page).toHaveURL(/#\/istqb\/dashboard\?tab=lo$/)
  // Bảng LO mặc định ẩn LO chưa làm (đổi có chủ đích): bật "Hiện N LO chưa làm" rồi mới đủ 64 hàng
  const loRows = page.getByTestId('istqb-lo-table').locator('tbody tr')
  await expect(loRows.first()).toBeVisible()
  expect(await loRows.count()).toBeLessThan(64)
  await expect(page.getByTestId('istqb-lo-table')).not.toContainText('Chưa làm')
  await page.getByTestId('istqb-lo-show-unseen').click()
  await expect(loRows).toHaveCount(64)
  await expect(page.getByTestId('istqb-topic-table').locator('tbody tr').first()).toBeVisible()
  // Tên mục và chương tiếng Việt như trang chủ và kết quả (PLAN 2.8, d-istqb-08)
  await expect(page.getByTestId('istqb-topic-table')).toContainText('Kiểm thử là gì?')
  await expect(page.getByTestId('istqb-topic-table')).not.toContainText('What is Testing?')
  await expect(page.getByTestId('istqb-dashboard-lo')).toContainText('Cơ bản về kiểm thử')
  await expect(page.getByTestId('istqb-chapter-trend').locator('tbody tr')).toHaveCount(1)
  await expect(page.getByTestId('istqb-lo-trend')).toContainText('Cần ít nhất 4 bài')
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-dashboard-lo.png', fullPage: true })
  await page.getByTestId('istqb-dashboard-tab-gaps').click()
  await expect(page.getByTestId('istqb-critical')).toBeVisible()
  await expect(page.getByTestId('istqb-behaviour')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-dashboard.png', fullPage: true })
  // Bộ lọc không khớp thì số liệu về rỗng (bộ lọc chung cho cả ba tab)
  await page.getByTestId('istqb-dashboard-tab-overview').click()
  await page.getByTestId('istqb-dashboard-filter').getByLabel('Kiểu bài').selectOption('diagnostic')
  await expect(page.getByTestId('istqb-stats')).toContainText('0 đề chuẩn 40 câu')
  await page.getByTestId('istqb-dashboard-filter').getByRole('button', { name: 'Bỏ lọc' }).click()
  await expect(page.getByTestId('istqb-stats')).toContainText('1 đề chuẩn 40 câu')
  // Lịch sử: cả hàng mở bài; hàng lọc FilterBar, chương, ngày và điểm nằm trong "Bộ lọc" (PLAN 2.7)
  await page.evaluate(() => (window.location.hash = '#/istqb/history'))
  await expect(page.getByTestId('page-istqb-history')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(1)
  await expect(page.getByTestId('page-istqb-history').getByText(/\d+\/40 câu/)).toBeVisible()
  const hf = page.getByTestId('istqb-history-filter')
  const moreFilters = hf.getByRole('button', { name: /Bộ lọc/ })
  await moreFilters.click()
  await hf.getByLabel('Điểm từ').fill('90')
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(0)
  await hf.getByLabel('Điểm từ').fill('')
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(1)
  // Ô ngày gõ theo ngày/tháng/năm, không theo kiểu Mỹ của Windows
  const until = hf.getByLabel('Đến ngày')
  await until.fill('1/2/2020')
  await until.press('Tab')
  await expect(until).toHaveValue('01/02/2020')
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(0)
  await until.fill('31/02/2020')
  await until.press('Tab')
  await expect(until).toHaveAttribute('aria-invalid', 'true')
  // Bộ lọc ẩn đang bật thì nút "Bộ lọc" ghi số điều kiện
  await expect(moreFilters).toContainText('1')
  await hf.getByRole('button', { name: 'Bỏ lọc' }).click()
  await moreFilters.click()
  await expect(until).toHaveValue('')
  const d = new Date()
  const today = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  await hf.getByLabel('Từ ngày').fill(today)
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(1)
  await hf.getByRole('button', { name: 'Bỏ lọc' }).click()
  // Bấm vào ngày của hàng (không phải con số) cũng mở bài
  const row = page.getByTestId('istqb-history-row').first()
  const box = (await row.boundingBox())!
  await row.click({ position: { x: box.width - 70, y: box.height / 2 } })
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  // Trang kết quả sáng mục "Lịch sử" trên thanh bên
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Lịch sử' })).toHaveClass(
    /font-semibold/,
  )
  await page.goBack()
  await expect(page.getByTestId('page-istqb-history')).toBeVisible()

  // Chẩn đoán từ trang kết quả: câu chưa gặp theo LO làm sai, rồi huỷ
  await page
    .getByTestId('page-istqb-history')
    .getByText(/\d+\/40 câu/)
    .click()
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  await page.getByTestId('istqb-diagnose').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByText(/Bài chẩn đoán: FL-/)).toBeVisible()
  // Hủy bài nằm trong hộp thoại Thoát (PLAN 2.1), hỏi lại bằng ConfirmDialog 'Tiếp tục làm bài' · 'Xóa bài làm' (PLAN 2.5)
  await page.getByTestId('focus-exit').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy bài này' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Xóa bài làm' }).click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()

  // Ngân hàng: nhập câu hỏi từ văn bản dán (AI giả lập)
  await page.evaluate(() => (window.location.hash = '#/istqb/bank'))
  await expect(page.getByTestId('page-istqb-bank')).toBeVisible()
  // Số liệu duyệt câu chuyển từ trang chủ sang đây (PLAN 2.3)
  await expect(page.getByTestId('istqb-bank-stats')).toContainText('Chờ duyệt')
  // Mở tab đầu tiên có câu, không mở tab rỗng (PLAN 2.7)
  await expect(page.getByTestId('page-istqb-bank').getByText('Không có câu nào')).toHaveCount(0)
  await page.getByTestId('istqb-import-text').fill('Which of the following is a typical objective of testing?')
  await page.getByTestId('istqb-import').click()
  await expect(page.getByTestId('istqb-import-result')).toContainText('Đã thêm 1 câu')
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-bank.png' })

  // Nguồn không có đáp án: AI giải (gắn nhãn); hỏi gia sư rồi phản biện ngay trên thẻ câu
  await page.getByRole('tab', { name: 'Đã duyệt' }).click()
  const bankCard = page.locator('[data-testid^="istqb-bank-img-"]').first()
  await expect(bankCard.getByTestId('istqb-bank-ai-key')).toHaveText('Đáp án do AI giải')
  await bankCard.getByTestId('istqb-bank-discuss').click()
  await bankCard.getByTestId('istqb-bank-discuss-input').fill('Vì sao đáp án này đúng?')
  await bankCard.getByTestId('istqb-bank-ask').click()
  await expect(bankCard.getByTestId('istqb-tutor-answer')).toHaveCount(1)
  await expect(bankCard.getByTestId('istqb-bank-dispute')).toBeDisabled()
  await bankCard.getByTestId('istqb-option-b').click()
  await bankCard
    .getByTestId('istqb-bank-discuss-input')
    .fill('Theo syllabus mục 1.1.1, đánh giá sản phẩm công việc mới là mục tiêu.')
  await expect(bankCard.getByTestId('istqb-bank-dispute')).toHaveText('Phản biện: đáp án đúng là b')
  await bankCard.getByTestId('istqb-bank-dispute').click()
  await expect(bankCard.getByTestId('istqb-bank-dispute-outcome')).toContainText('AI đồng ý với bạn')
  await expect(bankCard.getByTestId('istqb-bank-dispute-outcome')).toContainText('Đáp án đã đổi thành b')
  await expect(bankCard.getByTestId('istqb-tutor-answer')).toHaveCount(2)
  await expect(bankCard).toContainText('Đáp án bạn chọn')
  await expect(bankCard).toContainText('v2')
  await bankCard.screenshot({ path: 'test-results/e2e-artifacts/istqb-bank-dispute.png' })

  // Thuật ngữ: tìm, mở ghi chú tiếng Việt, luyện thuật ngữ
  await page.evaluate(() => (window.location.hash = '#/istqb/glossary'))
  await expect(page.getByTestId('page-istqb-glossary')).toBeVisible()
  await expect(page.getByTestId('istqb-glossary-attribution')).toContainText('CC BY 4.0')
  await page.getByLabel('Tìm thuật ngữ').fill('boundary value analysis')
  // Phần giải thích tiếng Việt có nút mở rõ ràng (PLAN 2.9)
  await expect(page.getByTestId('istqb-term-boundary-value-analysis').getByTestId('istqb-term-explain')).toBeVisible()
  await page.getByTestId('istqb-term-boundary-value-analysis').getByRole('button').first().click()
  await expect(page.getByTestId('istqb-term-boundary-value-analysis')).toContainText('Ví dụ:')
  await page.getByRole('button', { name: 'Luyện thuật ngữ' }).click()
  await page.getByTestId('istqb-term-drill-start').click()
  await expect(page.getByTestId('istqb-term-drill')).toBeVisible()
  await expect(page.getByTestId('istqb-term-option')).toHaveCount(4)
  await page.getByTestId('istqb-term-option').first().click()
  await expect(page.getByTestId('istqb-term-feedback')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-glossary.png' })
  await page.getByTestId('istqb-term-next').click()
  await page.evaluate(() => (window.location.hash = '#/istqb/dashboard'))
  await expect(page.getByTestId('istqb-dashboard-terminology')).toContainText('1 câu')

  // Bài học: tiêu đề trùng nhãn điều hướng, thẻ "Học tiếp", chương gập được, ô tìm nhanh (PLAN 2.9)
  await page.evaluate(() => (window.location.hash = '#/istqb/learn'))
  await expect(page.getByTestId('page-istqb-learn')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bài học')
  await expect(page.getByTestId('istqb-learn-next-action')).toBeVisible()
  await page.getByTestId('istqb-learn-search').fill('FL-4.2.1')
  await expect(page.getByTestId('istqb-learn-chapter-4-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('istqb-learn-chapter-1')).toHaveCount(0)
  await page.getByTestId('istqb-lesson-FL-4.2.1').click()
  await expect(page.getByTestId('page-istqb-lesson')).toBeVisible()
  await expect(page.getByTestId('istqb-lesson-traps')).toBeVisible()
  await expect(page.getByTestId('istqb-lesson-tbok')).toBeVisible()
  // ReadingLayout: tiến độ đọc, nút "Luyện phần này" dính đáy, thuật ngữ gập lại thành danh sách
  await expect(page.getByTestId('istqb-reading-progress')).toBeVisible()
  await expect(page.getByTestId('istqb-lesson-practice')).toBeInViewport()
  await expect(page.getByTestId('istqb-lesson-term-list')).toHaveCount(0)
  await page.getByTestId('istqb-lesson-terms-toggle').click()
  await expect(page.getByTestId('istqb-lesson-term-list')).toBeVisible()
  // Nhớ chỗ đọc: cuộn tới mục con đầu tiên của bài, rời bài rồi mở lại thì mời "Đọc tiếp từ mục n"
  await page.evaluate(() => {
    const heads = document.querySelectorAll('[data-testid="istqb-reading"] [role="heading"]')
    heads[0]?.scrollIntoView({ block: 'start' })
  })
  await expect(page.getByTestId('istqb-reading-progress')).not.toHaveAttribute('aria-valuenow', '0')
  await page.waitForTimeout(800)
  await page.evaluate(() => (window.location.hash = '#/istqb/learn'))
  await expect(page.getByTestId('istqb-learn-next')).toContainText('Đọc tiếp')
  await page.getByTestId('istqb-learn-next-action').click()
  await expect(page).toHaveURL(/#\/istqb\/learn\/FL-4\.2\.1$/)
  await expect(page.getByTestId('istqb-reading-resume')).toHaveText(/^Đọc tiếp từ mục [\d.]+$/)
  await page.getByTestId('istqb-reading-resume').click()
  await expect(page.getByTestId('istqb-reading-resume-offer')).toHaveCount(0)
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-lesson.png' })
  // Cuối bài: khối Tự kiểm tra thay thanh dính đáy, bài tiếp theo ghi tên bài
  await page.getByTestId('istqb-lesson-selfcheck').scrollIntoViewIfNeeded()
  await expect(page.getByTestId('istqb-lesson-diagnose')).toBeVisible()
  await expect(page.getByTestId('istqb-reading-action')).toHaveCSS('opacity', '0')
  await page.getByTestId('istqb-lesson-next').click()
  await expect(page).toHaveURL(/#\/istqb\/learn\/FL-4\.2\.2$/)

  // Gia sư từ bài học: trả lời có nguồn, câu hỏi nối tiếp
  await page.getByTestId('istqb-lesson-tutor').click()
  await expect(page.getByTestId('page-istqb-tutor')).toBeVisible()
  await expect(page.getByTestId('istqb-tutor-context')).toContainText('FL-4.2.2')
  await page.getByTestId('istqb-tutor-input').fill('Boundary value analysis là gì, cho ví dụ?')
  await page.getByTestId('istqb-tutor-send').click()
  await expect(page.getByTestId('istqb-tutor-answer').last()).toContainText('FL-4.2.2')
  await expect(page.getByTestId('istqb-tutor-followup').last()).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-tutor.png' })

  // Ôn lại: giải thích sâu câu sai, câu kiểm chứng mới được chấm và lưu
  await page.evaluate(() => (window.location.hash = '#/istqb/history'))
  await page
    .getByTestId('page-istqb-history')
    .getByText(/\d+\/40 câu/)
    .click()
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  const card = page.getByTestId('istqb-review-2')
  // Câu gập sẵn (PLAN 2.6): mở câu trước khi bấm
  await page.getByTestId('istqb-review-toggle-2').click()
  await card.getByTestId('istqb-explain-2').click()
  const deep = card.getByTestId('istqb-deep-2')
  await expect(deep).toContainText('Câu kiểm chứng mới')
  await deep.getByTestId('istqb-option-a').click()
  await expect(deep.getByTestId('istqb-check-result')).toContainText('đã lưu làm bằng chứng')
  await page.reload()
  await page.getByTestId('istqb-review-toggle-2').click()
  await expect(page.getByTestId('istqb-review-2').getByTestId('istqb-check-result')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-deep.png' })
  await page.getByTestId('istqb-review-2').getByRole('button', { name: 'Hỏi gia sư về câu này' }).click()
  await expect(page.getByTestId('istqb-tutor-context')).toBeVisible()

  // Mức sẵn sàng: phủ LO, hành động tiếp theo, hành vi thi
  await page.evaluate(() => (window.location.hash = '#/istqb/dashboard'))
  await expect(page.getByTestId('istqb-readiness-actions').locator('li').first()).toBeVisible()
  await expect(page.getByTestId('istqb-readiness')).toContainText(/LO/)
  // Thang mới: một trong bốn mức, kèm khoảng điểm đề chuẩn gần nhất
  await expect(page.getByTestId('istqb-readiness-line')).toContainText(
    /Sẵn sàng: (Chưa sẵn sàng|Sát ngưỡng|Gần đạt|Có thể đạt) · (đề chuẩn gần nhất|\d đề gần nhất) \d+/,
  )
  // Thanh trên chỉ còn một chỉ báo của chế độ: nhãn 'Sẵn sàng thi' + mức (PLAN 3.4, sửa có chủ đích từ 'Sẵn sàng:')
  await expect(page.getByTestId('istqb-level')).toHaveAttribute(
    'aria-label',
    /^Sẵn sàng thi: (Chưa sẵn sàng|Sát ngưỡng|Gần đạt|Có thể đạt)$/,
  )
  await expect(page.getByTestId('topbar-streak')).toHaveCount(0)
  await expect(page.getByTestId('istqb-trend')).toContainText('65%')
  await page.getByTestId('istqb-dashboard-tab-gaps').click()
  await expect(page.getByTestId('istqb-behaviour')).toContainText('Bỏ trống')

  // Quay lại tiếng Anh
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Phím tắt màn thi (PLAN 2.1): chữ và số chọn phương án, mũi tên đổi câu, F đánh dấu. Giữ xanh suốt GĐ2
test('ISTQB: phím tắt màn thi (b, số, mũi tên, f)', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  await dismissRewards(page)
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  const nav = page.getByTestId('istqb-navigator').getByRole('button')
  await expect(nav.first()).toHaveAttribute('aria-current', 'step')
  // Bỏ focus khỏi nút vừa bấm để phím đi tới trang
  await page.locator('body').click({ position: { x: 1, y: 1 } })

  // b chọn phương án B, bấm lại thì bỏ chọn
  await page.keyboard.press('b')
  await expect(page.getByTestId('istqb-option-b')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('b')
  await expect(page.getByTestId('istqb-option-b')).toHaveAttribute('aria-pressed', 'false')
  // Phím số chọn phương án theo thứ tự: 3 là phương án thứ ba
  const third = page.locator('[data-testid^="istqb-option-"]').nth(2)
  await page.keyboard.press('3')
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  // f đánh dấu xem lại
  await page.keyboard.press('f')
  await expect(page.getByTestId('istqb-mark')).toHaveAttribute('aria-pressed', 'true')
  await expect(nav.first()).toHaveAccessibleName(/đánh dấu xem lại/)
  // Mũi tên phải sang câu 2, mũi tên trái về câu 1 (đáp án và dấu vẫn giữ)
  await page.keyboard.press('ArrowRight')
  await expect(nav.nth(1)).toHaveAttribute('aria-current', 'step')
  await expect(page.getByTestId('istqb-mark')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ArrowLeft')
  await expect(nav.first()).toHaveAttribute('aria-current', 'step')
  await expect(third).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('istqb-mark')).toHaveAttribute('aria-pressed', 'true')
  // Ở câu 1, mũi tên trái không đi đâu
  await page.keyboard.press('ArrowLeft')
  await expect(nav.first()).toHaveAttribute('aria-current', 'step')

  // Dọn: hủy bài qua hộp thoại Thoát
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Phím màn thi khi bị chặn (PLAN 2.5, trước khi tách ExamKit): có hộp thoại thì phím không đổi bài;
// phím có Ctrl không chọn phương án; chữ ngoài các phương án bị bỏ qua; ở câu cuối mũi tên phải không đi đâu
test('ISTQB: phím màn thi bị chặn khi có hộp thoại, Ctrl, chữ lạ và ở câu cuối', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  await dismissRewards(page)
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  const nav = page.getByTestId('istqb-navigator').getByRole('button')
  const options = page.locator('[data-testid^="istqb-option-"]')
  await page.locator('body').click({ position: { x: 1, y: 1 } })

  // Chữ không phải phương án (z) và Ctrl+B không chọn gì
  await page.keyboard.press('z')
  await page.keyboard.press('Control+b')
  await expect(options.and(page.locator('[aria-pressed="true"]'))).toHaveCount(0)

  // Hộp thoại Thoát đang mở: a, f, mũi tên không đổi bài
  await page.getByTestId('focus-exit').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Bài đã được lưu')
  for (const key of ['a', 'f', 'ArrowRight']) await page.keyboard.press(key)
  await dialog.getByTestId('focus-exit-resume').click()
  await expect(dialog).toHaveCount(0)
  await expect(nav.first()).toHaveAttribute('aria-current', 'step')
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByTestId('istqb-mark')).toHaveAttribute('aria-pressed', 'false')

  // Câu cuối: mũi tên phải không đi đâu, a vẫn chọn được
  await nav.last().click()
  await page.locator('body').click({ position: { x: 1, y: 1 } })
  await page.keyboard.press('ArrowRight')
  await expect(nav.last()).toHaveAttribute('aria-current', 'step')
  await page.keyboard.press('a')
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'true')

  // Dọn: hủy bài qua hộp thoại Thoát
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Chế độ tập trung (PLAN 2.1): không thanh bên, ô tìm; phím tắt toàn cục đi qua hộp thoại Thoát;
// Lưu và thoát rồi Làm tiếp giữ đáp án; câu cuối "Câu sau" thành "Nộp bài"
test('ISTQB: chế độ tập trung, Ctrl+R, thoát giữa chừng rồi làm tiếp, câu cuối là Nộp bài', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  await dismissRewards(page)
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.locator('[data-shell-layout="focus"]')).toBeVisible()
  await expect(page.getByTestId('mode-switcher')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tìm kiếm' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Hủy bài' })).toHaveCount(0)
  const examUrl = page.url()

  // Chọn đủ số đáp án câu yêu cầu (đề rút ngẫu nhiên: câu có thể là "Chọn 2 phương án"); chọn thiếu là chưa trả lời
  const answer = async (first: 'a' | 'b') => {
    const need = Number(/Chọn (\d) phương án/.exec(await page.getByTestId('page-istqb-exam').innerText())?.[1] ?? 1)
    const keys = first === 'a' ? ['a', 'b', 'c', 'd'] : ['b', 'c', 'd', 'a']
    for (const k of keys.slice(0, need)) await page.getByTestId(`istqb-option-${k}`).click()
  }
  // Ctrl+R là ôn thẻ của Tiếng Anh: ở ISTQB không làm gì, không hộp thoại, không rời màn thi (PLAN 3.3, sửa có chủ
  // đích – trước đây Ctrl+R mở hộp thoại Thoát rồi kéo sang /vocabulary/review)
  await answer('a')
  await page.keyboard.press('Control+r')
  const dialog = page.getByRole('dialog')
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(dialog).toHaveCount(0)
  expect(page.url()).toBe(examUrl)
  // Ctrl+, khi đang thi: hiện hộp thoại Thoát, không rời màn thi; focus ở nút mặc định
  await page.keyboard.press('Control+,')
  await expect(dialog).toContainText('Bài đã được lưu. Bạn muốn làm gì?')
  await expect(dialog.getByTestId('focus-exit-save')).toBeFocused()
  expect(page.url()).toBe(examUrl)
  await dialog.getByTestId('focus-exit-resume').click()
  await expect(dialog).toHaveCount(0)
  expect(page.url()).toBe(examUrl)
  // Các phím tắt khác cũng bị giữ lại; Esc đóng hộp thoại và ở lại màn thi
  for (const key of ['Control+k', 'Control+,', 'Control+2']) {
    await page.keyboard.press(key)
    await expect(dialog).toContainText('Bài đã được lưu')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    expect(page.url()).toBe(examUrl)
  }

  // Lưu và thoát: về trang chủ ISTQB, Làm tiếp mở lại đúng bài với đáp án đã chọn
  await page.getByTestId('istqb-next').click()
  await answer('b')
  await page.getByTestId('focus-exit').click()
  await dialog.getByTestId('focus-exit-save').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await expect(page.getByTestId('mode-switcher')).toBeVisible()
  // Bài dở: chính thẻ Việc tiếp theo là "Làm tiếp", ghi tiến độ thay cho tên bài (PLAN 2.2)
  await expect(page.getByTestId('istqb-next-step')).toHaveAttribute('data-kind', 'resume')
  await expect(page.getByTestId('istqb-next-step-text')).toHaveText(/^Đề thi thử .+ · đã làm 2\/40 · còn \d+ phút$/)
  await expect(page.getByTestId('page-istqb').locator('[data-variant="primary"]')).toHaveCount(1)
  await page.getByTestId('istqb-resume').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  expect(page.url()).toBe(examUrl)
  const nav = page.getByTestId('istqb-navigator').getByRole('button')
  await expect(nav.nth(0)).toHaveAccessibleName(/đã trả lời/)
  await expect(nav.nth(1)).toHaveAccessibleName(/đã trả lời/)

  // Sang câu mới thì vùng cuộn về đầu; câu cuối: "Câu sau" thành "Nộp bài" (nút chính duy nhất)
  await nav.nth(38).click()
  await page.evaluate(() => document.getElementById('main-scroll')?.scrollTo({ top: 400 }))
  await page.getByTestId('istqb-next').click()
  await expect(nav.nth(39)).toHaveAttribute('aria-current', 'step')
  await expect.poll(() => page.evaluate(() => document.getElementById('main-scroll')?.scrollTop ?? -1)).toBe(0)
  await expect(page.getByTestId('istqb-next')).toHaveCount(0)
  await expect(page.getByTestId('istqb-submit-last')).toHaveText('Nộp bài')
  await expect(page.locator('#main-scroll [data-variant="primary"]')).toHaveCount(1)
  await page.getByTestId('istqb-submit-last').click()
  await expect(dialog).toContainText('Nộp bài thi?')
  await dialog.getByRole('button', { name: 'Quay lại' }).click()

  // Dọn: hủy bài
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Màn làm bài (PLAN 2.5): đề chuẩn không lộ cấp K, LO; cỡ chữ đề Vừa/Lớn/Rất lớn; có bài dở thì nút bắt đầu không mờ
// mà hỏi Làm tiếp / Hủy bài cũ; kết quả tạm ẩn có lối làm tiếp; hộp thoại hủy bài "Tiếp tục làm bài" · "Xóa bài làm"
test('ISTQB: màn làm bài – ẩn K/LO ở đề chuẩn, cỡ chữ đề, bài dở hỏi Làm tiếp hoặc Hủy bài cũ', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  await dismissRewards(page)
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  const examUrl = page.url()
  const card = page.getByRole('region', { name: 'Câu 1' })
  await expect(card).toBeVisible()
  await expect(card).not.toContainText(/K[1-3] · /)
  await expect(card).not.toContainText(/FL-\d/)
  await expect(card).not.toContainText('không phải câu hỏi chính thức')
  await expect(page.getByTestId('istqb-exam-origin')).not.toBeEmpty()

  // Cỡ chữ đề: Rất lớn làm phương án 20px, không đổi cỡ gốc html; nhớ qua reload; về Vừa
  const option = page.getByTestId('istqb-option-a')
  const fontPx = () => option.evaluate((el) => getComputedStyle(el).fontSize)
  await expect.poll(fontPx).toBe('16px')
  await page.getByTestId('read-size-xl').click()
  await expect(page.locator('body')).toHaveAttribute('data-read-size', 'xl')
  await expect.poll(fontPx).toBe('20px')
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('16px')
  await page.reload()
  await expect(page.getByTestId('read-size-xl')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(fontPx).toBe('20px')
  await page.getByTestId('read-size-md').click()
  await expect.poll(fontPx).toBe('16px')

  // Lưu và thoát; nút bắt đầu khác không bị mờ, bấm thì hỏi; "Làm tiếp bài cũ" mở lại đúng bài
  await page.getByTestId('istqb-option-a').click()
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-save').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await expect(page.getByTestId('istqb-start-adaptive')).toBeEnabled()
  await expect(page.getByTestId('istqb-start-standard')).toBeEnabled()
  await page.getByTestId('istqb-start-adaptive').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Bạn đang có bài chưa nộp')
  await expect(dialog.getByTestId('istqb-inprogress-resume')).toBeFocused()
  await dialog.getByTestId('istqb-inprogress-resume').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  expect(page.url()).toBe(examUrl)

  // Kết quả bài cũ đang bị ẩn: có nút làm tiếp bài dở
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-save').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  const lastId = await page.evaluate(async () => {
    const r = (await window.lq.invoke('istqb:history', {})) as unknown as { data: { id: string }[] }
    return r.data[0]!.id
  })
  await page.evaluate((id) => (window.location.hash = `#/istqb/result/${id}`), lastId)
  await expect(page.getByTestId('istqb-result-hidden')).toContainText('Kết quả tạm ẩn')
  await page.getByTestId('istqb-result-resume').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  expect(page.url()).toBe(examUrl)

  // "Hủy bài cũ và bắt đầu đề này": bài cũ bị xóa, mở bài luyện thích ứng mới (bài luyện vẫn hiện cấp K)
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-save').click()
  await page.getByTestId('istqb-start-adaptive').click()
  await dialog.getByTestId('istqb-inprogress-replace').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  expect(page.url()).not.toBe(examUrl)
  await expect(page.getByRole('region', { name: 'Câu 1' })).toContainText(/K[1-3] · /)
  const overview = await page.evaluate(() => window.lq.invoke('istqb:overview', undefined))
  expect((overview as unknown as { data: { inProgress: { mode: string } } }).data.inProgress.mode).toBe('adaptive')

  // Hộp thoại hủy bài: "Tiếp tục làm bài" (nhận focus) ở lại màn thi; "Xóa bài làm" xóa bài
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  const discardDialog = page.getByRole('dialog', { name: 'Hủy bài này?' })
  await expect(discardDialog).toBeVisible()
  await expect(discardDialog.getByRole('button', { name: 'Tiếp tục làm bài' })).toBeFocused()
  await discardDialog.getByRole('button', { name: 'Tiếp tục làm bài' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await expect(page.getByTestId('focus-exit-discard-confirm')).toHaveText('Xóa bài làm')
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Mất mạng (PLAN 2.6): chỉ Báo cáo đánh giá và Giải thích bằng AI bị khóa, ghi "Cần mạng"; Luyện lại các LO sai vẫn
// bắt đầu được một bài bằng câu chưa làm trong ngân hàng. Bài luyện không mang nhãn Đạt/Chưa đạt.
test('ISTQB: kết quả khi mất mạng – Luyện lại các LO sai vẫn chạy', async () => {
  const { page } = lq
  const running = await page.evaluate(async () => {
    const r = await window.lq.invoke('istqb:overview')
    return r.ok ? (r.data as { inProgress: { attemptId: string } | null }).inProgress : null
  })
  if (running) await page.evaluate((id) => window.lq.invoke('istqb:discard', { attemptId: id }), running.attemptId)
  await page.evaluate(() => (window.location.hash = '#/istqb/history'))
  await expect(page.getByTestId('page-istqb-history')).toBeVisible()
  await page
    .getByTestId('page-istqb-history')
    .getByText(/\d+\/40 câu/)
    .first()
    .click()
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  try {
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
    const report = page.getByTestId('istqb-report')
    await expect(report).toBeDisabled()
    await expect(report).toContainText('Cần mạng')
    await page.getByTestId('istqb-review-wrong').click()
    // Mở câu sai cho tới khi gặp câu chưa có giải thích AI
    const explain = page.locator('[data-testid^="istqb-explain-"]:not([data-testid="istqb-explain-all"])')
    const toggles = page.locator('[data-testid^="istqb-review-toggle-"]')
    for (let i = 1; i < 6 && (await explain.count()) === 0; i++) await toggles.nth(i).click()
    await expect(explain.first()).toBeDisabled()
    await expect(explain.first()).toContainText('Cần mạng')
    const explainAll = page.getByTestId('istqb-explain-all')
    if (await explainAll.count()) await expect(explainAll).toBeDisabled()
    // Hỏi gia sư, bài học vẫn bấm được; chỉ nút AI ghi "Cần mạng"
    await expect(page.getByRole('button', { name: 'Hỏi gia sư về câu này' }).first()).toBeEnabled()
    const netButtons = await page
      .getByTestId('page-istqb-result')
      .getByRole('button', { name: /Cần mạng/ })
      .count()
    expect(netButtons).toBe(1 + (await explain.count()) + (await explainAll.count()))
    const diagnose = page.getByTestId('istqb-diagnose')
    await expect(diagnose).toBeEnabled()
    await diagnose.click()
    await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
    await expect(page.getByText(/Bài chẩn đoán: FL-/)).toBeVisible()
    // Làm một câu rồi nộp: bài luyện không có nhãn Đạt/Chưa đạt
    await page.getByTestId('istqb-option-a').click()
    await page.getByTestId('istqb-submit').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
    await dismissRewards(page)
    await expect(page.getByTestId('page-istqb-result')).toBeVisible()
    await expect(page.getByTestId('istqb-result-comment')).toContainText(/^Đúng \d+\/\d+/)
    await expect(page.getByTestId('istqb-outcome')).toHaveCount(0)
    await expect(page.getByTestId('page-istqb-result').getByText('Chưa đạt')).toHaveCount(0)
  } finally {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    })
    await cdp.detach()
  }
  await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(true)
  await expect(page.getByTestId('istqb-report')).toBeEnabled()
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Đề mẫu bằng gói đề giả của harness (PLAN 0.9, 2.5): không đề thật; bắt đầu từ trang chủ, ẩn cấp K và LO, nộp bài
test('ISTQB: bắt đầu đề mẫu từ gói đề giả', async () => {
  const dir = tempDataDir()
  writeFakeSamplePack(dir)
  const app = await launchApp(dir)
  try {
    const { page } = app
    const res = await page.evaluate(async () => [
      await window.lq.invoke('learner:updateProfile', {
        displayName: 'Huy',
        interests: ['movies'],
        purposes: ['ielts'],
        onboardingCompleted: true,
      }),
      await window.lq.invoke('journey:placementSkip'),
    ])
    expect(res.map((r) => r.ok)).toEqual([true, true])
    await page.reload()
    await page.waitForSelector('#main-scroll')
    await page.evaluate(() => (window.location.hash = '#/'))
    await switchMode(page, 'istqb')
    await dismissRewards(page)
    await page.getByTestId('istqb-start-sample-A').click()
    await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
    const card = page.getByRole('region', { name: 'Câu 1' })
    await expect(card).toContainText('Câu một?')
    await expect(card).not.toContainText(/K[1-3] · /)
    await expect(card).not.toContainText(/FL-\d/)
    await expect(page.getByTestId('istqb-exam-origin')).toContainText('ISTQB')
    await page.getByTestId('istqb-option-c').click()
    await page.getByTestId('istqb-next').click()
    await page.getByTestId('istqb-option-a').click()
    await page.getByTestId('istqb-option-e').click()
    await page.getByTestId('istqb-submit-last').click()
    await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
    await expect(page.getByTestId('page-istqb-result')).toBeVisible()
    await expect(page.getByTestId('istqb-score')).toHaveText('2/2')
    // Đề mẫu là bài thi: có Đạt / Chưa đạt (PLAN 2.6)
    await expect(page.getByTestId('istqb-outcome')).toHaveText('Đạt')
    await expectNoSeriousErrors(app.consoleErrors)
  } finally {
    await app.close()
    await removeDataDir(dir)
  }
})
