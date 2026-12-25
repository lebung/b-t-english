// Quét UI: mọi route hiển thị tốt ở hai cỡ cửa sổ, hai giao diện, ảnh lưu vào docs/screenshots
import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'
import { setWindowSize } from './helpers'
import { takeIstqb } from '../visual/fixtureData'

// Quét route ghé /code làm app sang chế độ lập trình: bắt đầu lại từ tiếng Anh
async function englishMode(page: Page) {
  await switchMode(page, 'english')
  await expect(page.getByTestId('page-journey').first()).toBeVisible()
}

const ROUTES: { route: string; testId: string; name: string }[] = [
  { route: '/', testId: 'page-journey', name: 'dashboard' },
  { route: '/journey', testId: 'page-journey', name: 'journey' },
  { route: '/journey/course', testId: 'page-journey', name: 'course' },
  { route: '/skills', testId: 'page-skills', name: 'skills' },
  { route: '/listening', testId: 'page-listening', name: 'listening' },
  { route: '/speaking', testId: 'page-speaking', name: 'speaking' },
  { route: '/reading', testId: 'page-reading', name: 'reading' },
  { route: '/writing', testId: 'page-writing', name: 'writing' },
  { route: '/grammar', testId: 'page-grammar', name: 'grammar' },
  { route: '/vocabulary', testId: 'page-vocabulary', name: 'vocabulary' },
  { route: '/vocabulary/levels', testId: 'page-vocabulary', name: 'vocabulary-levels' },
  { route: '/cinema', testId: 'page-cinema', name: 'cinema' },
  { route: '/voa', testId: 'page-voa', name: 'voa' },
  { route: '/tutor', testId: 'page-tutor', name: 'tutor' },
  { route: '/game', testId: 'page-game', name: 'game' },
  { route: '/stats', testId: 'page-stats', name: 'stats' },
  { route: '/coach', testId: 'page-coach', name: 'coach' },
  { route: '/library', testId: 'page-library', name: 'library' },
  { route: '/code', testId: 'page-code', name: 'code' },
  { route: '/code/cert', testId: 'page-code-cert', name: 'code-cert' },
  { route: '/code/history', testId: 'page-code-history', name: 'code-history' },
  { route: '/ielts', testId: 'page-ielts', name: 'ielts' },
  // ISTQB (PLAN UX 2.x): trang kết quả thêm trong beforeAll khi đã có một đề chuẩn đã nộp
  { route: '/istqb', testId: 'page-istqb', name: 'istqb' },
  { route: '/istqb/history', testId: 'page-istqb-history', name: 'istqb-history' },
  { route: '/istqb/dashboard', testId: 'page-istqb-dashboard', name: 'istqb-dashboard' },
  { route: '/istqb/bank', testId: 'page-istqb-bank', name: 'istqb-bank' },
  { route: '/istqb/learn', testId: 'page-istqb-learn', name: 'istqb-learn' },
  { route: '/istqb/glossary', testId: 'page-istqb-glossary', name: 'istqb-glossary' },
  { route: '/istqb/tutor', testId: 'page-istqb-tutor', name: 'istqb-tutor' },
  { route: '/settings/general', testId: 'page-settings', name: 'settings' },
  { route: '/settings/ai', testId: 'page-settings', name: 'settings-ai' },
  { route: '/settings/about', testId: 'page-settings', name: 'settings-about' },
  { route: '/settings/telegram', testId: 'page-settings', name: 'settings-telegram' },
  { route: '/settings/account', testId: 'page-settings', name: 'settings-account' },
]

const SHOTS = path.resolve(__dirname, '../../docs/screenshots')
let lq: LaunchedApp

test.describe.configure({ mode: 'serial' })

let submittedId = ''

test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.evaluate(async () => {
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Minh',
      interests: ['travel'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    })
    await window.lq.invoke('journey:placementSkip')
  })
  // Một đề chuẩn đã nộp: các trang ISTQB có dữ liệu và có một trang kết quả để quét
  const { attemptId } = await takeIstqb(lq.page, { mode: 'standard' }, { target: 22, mark: [3] })
  submittedId = attemptId
  const at = ROUTES.findIndex((r) => r.route === '/istqb/tutor') + 1
  ROUTES.splice(at, 0, { route: `/istqb/result/${attemptId}`, testId: 'page-istqb-result', name: 'istqb-result' })
  await lq.page.reload()
  fs.mkdirSync(SHOTS, { recursive: true })
})

test.afterAll(async () => {
  await lq?.close()
})

// Chụp khi màn hình đã đứng yên (hai ảnh liền nhau giống hệt): ảnh tài liệu không bị chụp giữa hoạt ảnh vào trang
async function settledShot(page: Page, file: string) {
  let prev = await page.screenshot()
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(250)
    const next = await page.screenshot()
    if (next.equals(prev)) break
    prev = next
  }
  fs.writeFileSync(file, prev)
}

// Quét mọi route với một giao diện và cỡ cửa sổ, tuỳ chọn chụp ảnh
async function sweep(theme: 'dark' | 'light', width: number, height: number, shots: boolean) {
  const { page, app } = lq
  await setWindowSize(app, width, height)
  await page.evaluate(async (t) => {
    await window.lq.invoke('settings:update', { theme: t, uiLanguage: 'vi', appMode: 'english' })
  }, theme)
  await page.reload()
  for (const r of ROUTES) {
    await page.evaluate((route) => (window.location.hash = `#${route}`), r.route)
    await expect(page.getByTestId(r.testId).first(), r.route).toBeVisible()
    await page.waitForTimeout(400)
    await expect(page.getByText('Something went wrong'), r.route).toHaveCount(0)
    const overflow = await page.evaluate(() => {
      const main = document.getElementById('main-scroll')
      return main ? main.scrollWidth - main.clientWidth : 0
    })
    expect(overflow, `${r.route} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1)
    if (shots) await settledShot(page, path.join(SHOTS, `${r.name}-${theme}.png`))
  }
}

test('every route renders at 1280×800 in dark mode (screenshots)', async () => {
  await sweep('dark', 1280, 800, true)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('every route renders at the minimum window size 1024×680', async () => {
  await sweep('dark', 1024, 680, false)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('at 1024×680 skill cards, stat tiles and switches keep their labels, badges, icons and knobs inside (English, the longest labels)', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1024, 680)
  await page.evaluate(() => window.lq.invoke('settings:update', { uiLanguage: 'en', appMode: 'english' }))
  await page.reload()
  for (const [route, box] of [
    ['/journey', '[data-testid="journey-skills"] > div'],
    ['/vocabulary', '[data-testid="vocab-stats"] :is([data-testid="stat-tile"], [data-testid="vocab-forecast"])'],
  ] as const) {
    await page.evaluate((r) => (window.location.hash = `#${r}`), route)
    // Khối thống kê Kho từ gập sẵn (duyệt GĐ4): mở ra để đo
    if (route === '/vocabulary') await page.getByTestId('vocab-stats-toggle').click()
    await expect(page.locator(box).first(), route).toBeVisible()
    await page.waitForTimeout(300)
    // Thẻ nào có nội dung rộng hơn chính nó (nhãn CEFR bị cắt, biểu tượng bị bóp) thì liệt kê ra
    const spilled = await page.evaluate(
      (sel) =>
        [...document.querySelectorAll<HTMLElement>(sel)].flatMap((card) =>
          [card, ...card.querySelectorAll<HTMLElement>('div')]
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => `${(card.textContent ?? '').slice(0, 30)} +${el.scrollWidth - el.clientWidth}px`),
        ),
      box,
    )
    expect(spilled, `${route}: content wider than its card`).toEqual([])
    const squeezed = await page.evaluate(
      (sel) =>
        [...document.querySelectorAll<SVGElement>(`${sel} svg.lucide`)]
          .filter((svg) => svg.getBoundingClientRect().width < 14)
          .map((svg) => svg.closest('div')?.textContent?.slice(0, 40) ?? ''),
      box,
    )
    expect(squeezed, `${route}: icons squeezed`).toEqual([])
  }
  // Công tắc (Toggle) không bị co trong hàng hẹp: núm luôn nằm trong rãnh 44px
  for (const mode of ['english', 'istqb'] as const) {
    await switchMode(page, mode)
    if (mode === 'english') await page.evaluate(() => (window.location.hash = '#/settings/general'))
    // Trang chủ ISTQB: công tắc "Thêm 25% thời gian" chỉ hiện khi chọn thi tiếng Anh (bộ chọn Ngôn ngữ đề thi)
    if (mode === 'istqb') await page.getByTestId('istqb-exam-lang-en').click()
    await expect(page.getByRole('switch').first()).toBeVisible()
    const narrow = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[role="switch"]')]
        .filter((s) => s.offsetParent !== null && s.clientWidth < 44)
        .map((s) => `${s.getAttribute('aria-label') ?? ''} ${s.clientWidth}px`),
    )
    expect(narrow, `${mode}: switches shrunk below their 44px track`).toEqual([])
    // Trả ngôn ngữ thi về mặc định (lựa chọn được lưu lại)
    if (mode === 'istqb') await page.getByTestId('istqb-exam-lang-vi').click()
  }
  await englishMode(page)
  await page.evaluate(() => window.lq.invoke('settings:update', { uiLanguage: 'vi' }))
  await page.reload()
})

test('every route renders in light mode', async () => {
  await sweep('light', 1280, 800, true)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('keyboard: Ctrl+K opens search, F1 opens shortcuts, Ctrl+, opens settings', async () => {
  const { page } = lq
  await englishMode(page)
  await page.evaluate(() => (window.location.hash = '#/'))
  // '/' mở trang chủ của chế độ hiện tại (có thể đang ở lập trình): chờ nó
  await expect(page.locator('[data-testid^="page-"]').first()).toBeVisible()
  await page.keyboard.press('Control+K')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('F1')
  await expect(page.getByRole('dialog')).toContainText(/Phím tắt|Keyboard shortcuts/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+,')
  await expect(page.getByTestId('page-settings')).toBeVisible()
})

// Quét một màn: điều khiển đang hiện không có tên truy cập, và điều khiển lồng trong điều khiển khác
// (nút trong liên kết, liên kết trong thẻ bấm được): trình đọc màn hình đọc hai lần, Tab dừng hai lần
async function scanControls(page: Page): Promise<{ unnamed: string[]; nested: string[] }> {
  return page.evaluate(() => {
    // Tên đọc được: aria-label/labelledby, title, <label> gắn kèm, chữ bên trong hoặc ảnh có alt
    const named = (el: Element): boolean => {
      if (el.getAttribute('aria-label')?.trim() || el.getAttribute('title')?.trim()) return true
      const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
      if (ids.some((id) => document.getElementById(id)?.textContent?.trim())) return true
      const id = el.getAttribute('id')
      if (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim()) return true
      if (el.closest('label')?.textContent?.trim()) return true
      // Ô nhập chỉ có placeholder thì trình đọc màn hình không chắc đọc: phải có nhãn thật
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return false
      return !!(el as HTMLElement).innerText?.trim() || !!el.querySelector('img[alt]:not([alt=""])')
    }
    const SEL =
      'button, a[href], [role=button], [role=switch], [role=tab], [role=checkbox], [role=radio], input:not([type=hidden]):not([type=file]), select, textarea'
    const shown = [...document.querySelectorAll(SEL)]
      .filter((el) => (el as HTMLElement).offsetParent !== null && !el.closest('[aria-hidden="true"]'))
      // Nội dung của <details> đang đóng không hiện (Chromium vẫn trả offsetParent nhưng innerText rỗng)
      .filter((el) => !el.closest('details:not([open]) > :not(summary)'))
    const OUTER = 'button, a[href], [role=button], [role=switch], [role=tab], [role=checkbox], [role=radio]'
    return {
      unnamed: shown.filter((el) => !named(el)).map((el) => el.outerHTML.slice(0, 160)),
      nested: shown
        .filter((el) => el.parentElement?.closest(OUTER))
        .map((el) => `${el.parentElement!.closest(OUTER)!.outerHTML.slice(0, 80)} ⊃ ${el.outerHTML.slice(0, 80)}`),
    }
  })
}

// Gom lỗi của mọi route rồi báo một lần: một lượt chạy thấy hết chỗ cần sửa
async function collectControls(page: Page, route: string, out: { unnamed: string[]; nested: string[] }) {
  const { unnamed, nested } = await scanControls(page)
  out.unnamed.push(...unnamed.map((x) => `${route}: ${x}`))
  out.nested.push(...[...new Set(nested)].map((x) => `${route}: ${x}`))
}

function expectClean(found: { unnamed: string[]; nested: string[] }) {
  expect(found.unnamed, 'controls without accessible names').toEqual([])
  expect(found.nested, 'controls nested inside other controls').toEqual([])
}

test('every visible button, link, field and switch on every route has an accessible name', async () => {
  const { page } = lq
  await englishMode(page)
  const found = { unnamed: [] as string[], nested: [] as string[] }
  for (const r of ROUTES) {
    await page.evaluate((route) => (window.location.hash = `#${route}`), r.route)
    await expect(page.getByTestId(r.testId).first()).toBeVisible()
    await page.waitForTimeout(300)
    await collectControls(page, r.route, found)
  }
  expectClean(found)
})

// PLAN UX 6.2: mọi route ISTQB, kể cả route có tham số (bài học, báo cáo đánh giá, bài làm dở), ở chế độ ISTQB
test('every ISTQB route, including the exam, a lesson and a report, has named and unnested controls', async () => {
  const { page } = lq
  await switchMode(page, 'istqb')
  // Báo cáo đánh giá của đề chuẩn đã nộp (không có AI thì dùng lời theo luật)
  const report = await page.evaluate(async (id) => {
    const res = await window.lq.invoke('istqb:report', { kind: 'attempt', attemptIds: [id] })
    if (!res.ok) throw new Error(JSON.stringify(res.error))
    return (res.data as { id: number }).id
  }, submittedId)
  const found = { unnamed: [] as string[], nested: [] as string[] }
  const visit = async (r: { route: string; testId: string }) => {
    await page.evaluate((route) => (window.location.hash = `#${route}`), r.route)
    await expect(page.getByTestId(r.testId).first(), r.route).toBeVisible()
    await page.waitForTimeout(300)
    await collectControls(page, r.route, found)
  }
  for (const r of [
    ...ROUTES.filter((r) => r.route.startsWith('/istqb')),
    { route: '/istqb/learn/FL-1.1.1', testId: 'page-istqb-lesson' },
    { route: '/istqb/reports', testId: 'page-istqb-reports' },
    { route: `/istqb/reports/${report}`, testId: 'page-istqb-reports' },
  ])
    await visit(r)
  // Bài làm dở cuối cùng: khi có bài dở, trang kết quả ẩn đáp án (đúng thiết kế) nên quét sau các trang trên
  const running = await takeIstqb(page, { mode: 'standard' }, { target: 3, mark: [1], submit: false, answer: 4 })
  try {
    await visit({ route: `/istqb/exam/${running.attemptId}`, testId: 'page-istqb-exam' })
  } finally {
    // Nộp bài làm dở để các test sau thấy trang chủ ISTQB như trước
    await page.evaluate((id) => window.lq.invoke('istqb:submit', { attemptId: id, elapsedSec: 60 }), running.attemptId)
    await page.evaluate(() => (window.location.hash = '#/istqb'))
    await expect(page.getByTestId('page-istqb')).toBeVisible()
    await englishMode(page)
  }
  expectClean(found)
})

test('the Reduce motion setting stops sliding and popping on every screen, not only in the game', async () => {
  const { page } = lq
  await englishMode(page)
  await page.evaluate(async () => {
    await window.lq.invoke('settings:update', { reduceMotion: true })
  })
  await page.reload()
  for (const route of ['/', '/cinema', '/grammar', '/reading', '/game']) {
    await page.evaluate(() => (window.location.hash = '#/settings/about'))
    await expect(page.getByTestId('page-settings')).toBeVisible()
    // Vào trang rồi theo dõi vị trí từng phần tử qua vài khung hình: không có gì đang trượt hay phóng to
    const moving = await page.evaluate(async (r) => {
      window.location.hash = `#${r}`
      const frame = () => new Promise((res) => requestAnimationFrame(res))
      // Chỉ so phần tử có mặt ở cả hai lúc: phần tử mới hiện khi dữ liệu tải xong không tính là chuyển động
      const snapshot = () =>
        new Map([...document.querySelectorAll<HTMLElement>('#main-scroll *')].map((el) => [el, el.style.transform]))
      // Phần tử đã có ở khung 4 có đủ thời gian về vị trí cuối; nếu nó còn đổi từ khung 9 đến 14 là đang chuyển động
      for (let i = 0; i < 4; i++) await frame()
      const early = snapshot()
      for (let i = 0; i < 5; i++) await frame()
      const mid = snapshot()
      for (let i = 0; i < 5; i++) await frame()
      return [...snapshot()]
        .filter(([el, t]) => early.has(el) && mid.has(el) && mid.get(el) !== t)
        .map(([el, t]) => `${el.tagName} ${mid.get(el)} → ${t}`)
    }, route)
    expect(moving, `${route} still animates with Reduce motion on`).toEqual([])
  }
  await page.evaluate(async () => {
    await window.lq.invoke('settings:update', { reduceMotion: false })
  })
  await page.reload()
})
