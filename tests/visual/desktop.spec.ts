// Chụp mọi màn bản máy tính theo bảng ma trận PLAN UX 0.1 và dữ liệu mẫu 0.9.
// Chạy: npm run ui:shots (build + chụp + ui_sheet.py). Không nằm trong npm run test:e2e.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, type CDPSession, type Page } from '@playwright/test'
import { dismissRewards, launchApp, removeDataDir } from '../e2e/fixtures'
import {
  completeProfile,
  type IstqbSeed,
  seedEnglishAndCode,
  seedPractice,
  seedStandardExam,
  STANDARD_TARGETS,
  takeIstqb,
  writeFakeSamplePack,
} from './fixtureData'
import { instrumentIpc, inv, setIpc, waitIpcIdle } from './ipc'
import { ROUTES } from './routes'
import { type Group, type Screen, Shooter } from './shots'

test.describe.configure({ mode: 'serial' })

// Ngày giả lập của lượt chụp (09:00 giờ Việt Nam); đổi ở đây là đổi mọi ảnh
const BASE = Date.parse('2026-12-07T02:00:00.000Z')
const DAY = 86_400_000
const iso = (t: number) => new Date(t).toISOString()
const localDate = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const sh = new Shooter()

// Mở app với seed và giờ cố định; đồng hồ renderer đặt cùng giờ nếu được
async function boot(userData: string, now: number) {
  // Không để URL/khóa cloud thật của shell lọt vào ảnh
  delete process.env.LQ_CLOUD_URL
  delete process.env.LQ_CLOUD_ANON_KEY
  process.env.LQ_E2E_SEED = '20261207'
  process.env.LQ_E2E_NOW = iso(now)
  const lq = await launchApp(userData)
  sh.lq = lq
  sh.resetLook()
  await instrumentIpc(lq.app)
  const v = await lq.app.evaluate(() => ({ electron: process.versions.electron, chrome: process.versions.chrome }))
  sh.meta.electron = v.electron
  sh.meta.chrome = v.chrome
  // Renderer: chỉ dời Date theo cùng giờ với main. Không dùng page.clock.install vì đồng hồ giả của
  // Playwright làm hoạt ảnh đóng hộp thoại của framer-motion đứng yên ở chế độ ISTQB (lớp phủ không tắt)
  try {
    await lq.app.context().addInitScript(shiftDate, now - Date.now())
    sh.meta.rendererClock = 'shifted-date'
  } catch (err) {
    sh.meta.rendererClock = `real (${String(err).slice(0, 120)})`
  }
  // Renderer: Math.random có seed, đặt lại theo tên màn trước mỗi màn (xáo câu, xáo đáp án giống nhau giữa hai lần chụp)
  await lq.app.context().addInitScript(seedRandom, 20261207)
  await sh.reload()
  sh.meta.rendererNow = await lq.page.evaluate(() => new Date().toISOString())
  return lq
}

// Chạy trong trang trước mã app: Date.now() và new Date() lệch `offset` ms, hẹn giờ và rAF giữ nguyên
function shiftDate(offset: number) {
  const Real = Date
  class Shifted extends Real {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(Real.now() + offset)
      else super(...(args as [string]))
    }
    static override now() {
      return Real.now() + offset
    }
  }
  globalThis.Date = Shifted as DateConstructor
}

// Chạy trong trang trước mã app: Math.random theo xorshift có seed; window.__lqReseed(tên) đặt lại seed
function seedRandom(seed0: number) {
  let s = seed0 >>> 0 || 1
  const w = window as unknown as { __lqReseed?: (key: string) => void }
  w.__lqReseed = (key: string) => {
    let h = seed0 >>> 0
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619) >>> 0
    s = h || 1
  }
  Math.random = () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

const press = (keys: string[]) => async (page: Page) => {
  for (const k of keys) {
    await page.keyboard.press(k)
    await page.waitForTimeout(60)
  }
}

// Đóng hộp thoại xác nhận bằng nút Hủy (Escape không phải lúc nào cũng tới hộp thoại)
const cancelDialog = async (page: Page) => {
  // Hộp thoại Thoát có hai bước (Hủy bài này → Quay lại → Tiếp tục làm bài): bấm tới khi đóng hẳn
  for (let n = 0; n < 3; n++) {
    const cancel = page.getByRole('button', { name: /^(Hủy|Quay lại|Tiếp tục làm bài)$/ })
    if (!(await cancel.isVisible().catch(() => false))) break
    // Hộp thoại đang mờ dần vẫn "visible": bấm hụt thì bỏ qua, vòng sau kiểm lại
    await cancel.click({ timeout: 2000 }).catch(() => undefined)
    await page.waitForTimeout(450)
  }
  await page.waitForTimeout(300)
}

// Đặt chế độ học đầu mỗi nhóm route (README harness: chế độ được nhớ giữa các route)
const modeGroup = (entry: string, screens: Screen[]): Group => ({
  before: async () => {
    // Lưu chế độ ở main (settings:update) rồi mở trang của chế độ để renderer cũng đổi theo
    const appMode = entry.startsWith('/istqb') ? 'istqb' : entry.startsWith('/code') ? 'code' : 'english'
    await inv(sh.page, 'settings:update', { appMode })
    // Lập trình: bỏ lượt luyện OCP dở và lộ trình vừa làm của giao diện trước, để Hôm nay giống nhau ở mọi giao diện
    if (appMode === 'code')
      await sh.page.evaluate(() => {
        localStorage.removeItem('lq.code.certPractice.v1')
        localStorage.removeItem('lq.code.lastTrack.v1')
      })
    await sh.go(entry)
    await sh.page.waitForTimeout(200)
  },
  screens,
})

// Bài thi thử OCP đang dở gieo vào localStorage như trang mở đầu lưu (7 câu đã trả lời, câu 3 đánh dấu, đang ở câu 8)
const seedMockRun = (page: Page) =>
  page.evaluate(async () => {
    const r = await window.lq.invoke('code:certMock')
    if (!r.ok) throw new Error('code:certMock')
    const m = r.data as { questions: { id: string; options: string[]; choose: number }[] }
    const answers: Record<string, number[]> = {}
    m.questions.slice(0, 7).forEach((q, i) => {
      answers[q.id] = Array.from({ length: q.choose }, (_, j) => (i + j) % q.options.length)
    })
    const run = { mock: m, answers, flags: [m.questions[2]!.id], i: 7, started: Date.now() - 600_000 }
    localStorage.setItem('lq.code.certMock.v1', JSON.stringify(run))
  })

// Giả lập mất mạng cho một màn (PLAN 2.6, 3.7). Phiên CDP giữ mở tới goOnline: tách phiên thì Chromium bỏ giả lập
let offlineCdp: CDPSession | null = null
const goOffline = async (page: Page) => {
  offlineCdp = await page.context().newCDPSession(page)
  await offlineCdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await page.waitForFunction(() => !navigator.onLine)
}
const goOnline = async (page: Page) => {
  await offlineCdp?.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 0,
    downloadThroughput: -1,
    uploadThroughput: -1,
  })
  await offlineCdp?.detach()
  offlineCdp = null
  await page.waitForFunction(() => navigator.onLine)
}
/** Màn chụp khi mất mạng (trạng thái __offline): hộp "Ngoại tuyến" và nút AI ghi "Cần mạng" (PLAN 3.7) */
const offlineScreen = (screen: Omit<Screen, 'act' | 'after'>, act?: (page: Page) => Promise<void>): Screen => ({
  noTall: true,
  ...screen,
  state: 'offline',
  act: async (page) => {
    await goOffline(page)
    await act?.(page)
  },
  after: goOnline,
})

test('desktop screenshots', async () => {
  test.setTimeout(40 * 60_000)
  const started = Date.now()
  // Thư mục dữ liệu tạm có tên cố định: đường dẫn hiện ở trang Chẩn đoán phải giống nhau giữa hai lần chụp
  const userData = path.join(
    process.env.LQ_E2E_TMP && fs.existsSync(process.env.LQ_E2E_TMP) ? process.env.LQ_E2E_TMP : os.tmpdir(),
    'lq-vis-shots',
  )
  fs.rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
  fs.mkdirSync(userData, { recursive: true })
  writeFakeSamplePack(userData)
  const seed: IstqbSeed = { exams: [], practice: [], percents: [], known: [] }
  const ids: Record<string, unknown> = {}
  sh.meta.seed = ids
  sh.meta.istqb = seed
  sh.meta.renamed = {}
  try {
    // ── Lượt 1 (12 ngày trước): onboarding, trang ISTQB trống, đề chuẩn 1 và phiên luyện 1
    let lq = await boot(userData, BASE - 12 * DAY)
    // PLAN UX 4.4: 6 bước, tên và trình độ chung một bước, không còn bước khóa AI
    const steps = ['welcome', 'profile', 'goals', 'interests', 'schedule', 'placement']
    const renamed = sh.meta.renamed as Record<string, string>
    steps.forEach((s, i) => (renamed[`english__onboarding-${i}`] = `onboarding__step-${i}-${s}`))
    const wantOnboarding = steps.some((s, i) => sh.wants({ mode: 'onboarding', screen: `step-${i}-${s}` }))
    if (wantOnboarding) {
      for (const p of sh.passes()) {
        // App nhớ bước onboarding trong phiên: xóa để mỗi giao diện bắt đầu từ bước đầu
        await lq.page.evaluate(() => {
          for (const st of [sessionStorage, localStorage])
            for (const k of Object.keys(st)) if (k.includes('lq.journey.onboarding')) st.removeItem(k)
        })
        sh.resetLook()
        await sh.setLook(p.theme, p.lang)
        await sh.go('/onboarding')
        for (let i = 0; i < steps.length; i++) {
          const page = lq.page
          // Điền trước khi chụp: tên, trình độ, mục đích, sở thích
          if (steps[i] === 'profile') {
            await page.getByTestId('onboarding-name').fill('Minh')
            await page.getByTestId('level-elementary').click()
          }
          // Chọn mục đích/sở thích; bấm lại nếu lựa chọn mặc định bị bỏ mất (nút Tiếp tắt)
          const pick = async (sel: string) => {
            await page.locator(sel).first().click()
            if (await page.getByTestId('onboarding-next').isDisabled()) await page.locator(sel).first().click()
          }
          if (steps[i] === 'goals') await pick('[data-testid="purpose-ielts"]')
          if (steps[i] === 'interests') {
            await pick('[data-testid^="interest-"]')
            await page.locator('[data-testid^="interest-"]').nth(2).click()
            if (await page.getByTestId('onboarding-next').isDisabled())
              await page.locator('[data-testid^="interest-"]').nth(2).click()
          }
          await page.waitForTimeout(350)
          await sh.shoot({ mode: 'onboarding', screen: `step-${i}-${steps[i]}`, route: undefined })
          if (i === 0) await page.getByTestId('onboarding-start').click()
          else if (i < steps.length - 1) await page.getByTestId('onboarding-next').click()
        }
      }
      // Bỏ bài xếp lớp: app vào thẳng bài học đầu tiên (PLAN UX 4.4)
      await lq.page.getByTestId('onboarding-skip-test').click()
      await waitIpcIdle(lq.app)
      await lq.page.waitForTimeout(800)
    }
    await completeProfile(lq.page)
    await sh.reload()
    const course = await inv<unknown>(lq.page, 'journey:course')
    const lessonId = findLessonId(course)
    ids.lessonId = lessonId
    await sh.shootGroups([
      modeGroup('/journey', [
        { mode: 'onboarding', screen: 'journey-after', route: '/journey' },
        ...(lessonId
          ? [
              {
                mode: 'onboarding' as const,
                screen: 'first-lesson',
                // Đích thật của onboarding: bài chưa học đầu tiên ở cấp gợi ý (như pickFirstLesson), không phải bài A1 đầu
                route: `/journey/course/${firstLessonAt(course) ?? lessonId}`,
              },
            ]
          : []),
      ]),
      modeGroup('/istqb', [
        { mode: 'istqb', screen: 'home-empty', route: '/istqb', frame: true },
        { mode: 'istqb', screen: 'reports', state: 'empty', route: '/istqb/reports', noTall: true },
      ]),
      // Lần đầu mở trang số liệu và trang trống (PLAN 3.7): một câu giải thích và một hành động
      modeGroup('/journey', [
        { mode: 'english', screen: 'stats', state: 'first-run', route: '/stats' },
        { mode: 'english', screen: 'coach', state: 'first-run', route: '/coach', noTall: true },
        { mode: 'shared', screen: 'library', state: 'empty', route: '/library', noTall: true },
        { mode: 'shared', screen: 'vocab-review', state: 'empty', route: '/vocabulary/review', noTall: true },
      ]),
    ])
    await seedStandardExam(lq.page, seed, STANDARD_TARGETS[0]!)
    await seedPractice(lq.page, seed, 10, 5)
    await lq.close({ keepData: true })

    // ── Lượt 2 (5 ngày trước): đề chuẩn 2–4, phiên luyện 2
    lq = await boot(userData, BASE - 5 * DAY)
    for (const t of STANDARD_TARGETS.slice(1)) await seedStandardExam(lq.page, seed, t)
    await seedPractice(lq.page, seed, 15, 10)
    await lq.close({ keepData: true })

    // ── Lượt 3 (hôm nay): phiên luyện 3 (5 câu, mục tiêu ngày 10 → làm được một phần), dữ liệu Tiếng Anh/Code
    lq = await boot(userData, BASE)
    await seedPractice(lq.page, seed, 5, 3)
    Object.assign(ids, await seedEnglishAndCode(lq.page))
    try {
      const tutor = await inv<{ id: string }>(lq.page, 'tutor:create', { mode: 'friendly' })
      await inv(lq.page, 'tutor:send', {
        conversationId: tutor.id,
        text: 'Can you help me practise ordering food at a restaurant? I always forget what to say.',
      })
      ids.tutor = tutor.id
    } catch (err) {
      ids.tutorError = String(err).slice(0, 200)
    }
    try {
      ids.istqbReport = (
        await inv<{ id: number }>(lq.page, 'istqb:report', { kind: 'attempt', attemptIds: [seed.exams.at(-1)] })
      ).id
    } catch (err) {
      ids.istqbReportError = String(err).slice(0, 200)
    }
    // Ngày thi sau 30 ngày và mục tiêu ngày: chỉ trong hồ sơ tạm
    await lq.page.evaluate(
      ([d]) => {
        localStorage.setItem('lq.istqb.examDate', d!)
        localStorage.setItem('lq.istqb.dailyGoal', '10')
      },
      [localDate(BASE + 30 * DAY)],
    )
    await sh.reload()
    const lastExam = seed.exams.at(-1)
    const firstPractice = seed.practice[0]

    // Nhóm A: ISTQB "đang ôn", chưa có bài dở (đáp án mở)
    await sh.shootGroups([
      modeGroup('/istqb', [
        { mode: 'istqb', screen: 'home-after-exams', route: '/istqb', frame: true },
        // Ngôn ngữ đề thi Tiếng Anh: hiện công tắc +25% thời gian (PLAN 2.4)
        {
          mode: 'istqb',
          screen: 'home-after-exams',
          state: 'lang-en',
          route: '/istqb',
          noTall: true,
          act: async (page) => {
            await page.getByTestId('istqb-exam-lang-en').click()
          },
          actEach: async (page) => {
            await page.getByTestId('istqb-exam-lang').scrollIntoViewIfNeeded()
          },
          after: async (page) => {
            await page.getByTestId('istqb-exam-lang-vi').click()
          },
        },
        // Hộp thoại Kế hoạch ôn thi từ nút Sửa của hàng trạng thái (PLAN 2.3)
        {
          mode: 'istqb',
          screen: 'home-after-exams',
          state: 'plan-edit',
          route: '/istqb',
          noTall: true,
          act: async (page) => {
            await page.getByTestId('istqb-plan-edit').click()
            await page.waitForTimeout(350)
          },
          after: async (page) => {
            await page.keyboard.press('Escape')
          },
        },
        { mode: 'istqb', screen: 'result-ok', route: `/istqb/result/${lastExam}` },
        // Bài luyện (PLAN 2.6): không nhãn Đạt/Chưa đạt; mở sẵn phần Phân tích bài này
        {
          mode: 'istqb',
          screen: 'result-practice',
          route: `/istqb/result/${firstPractice}`,
          act: async (page) => {
            await page.getByTestId('istqb-analysis').locator('summary').click()
          },
        },
        // Mất mạng: Báo cáo đánh giá và Giải thích bằng AI ghi "Cần mạng"; Luyện lại các LO sai vẫn bấm được
        {
          mode: 'istqb',
          screen: 'result-ok',
          state: 'offline',
          route: `/istqb/result/${lastExam}`,
          noTall: true,
          act: async (page) => {
            await goOffline(page)
            await page.getByTestId('istqb-review-wrong').click()
            await waitIpcIdle(sh.lq.app)
          },
          after: goOnline,
        },
        {
          mode: 'istqb',
          screen: 'result-explain-open',
          route: `/istqb/result/${firstPractice}`,
          noTall: true,
          act: async (page) => {
            // Câu gập sẵn (PLAN 2.6): mở câu sai đầu tiên bằng nút chính rồi mới bấm giải thích
            await page.getByTestId('istqb-review-wrong').click()
            const btn = page.locator('[data-testid^="istqb-explain-"]:not([data-testid="istqb-explain-all"])').first()
            if (await btn.isVisible().catch(() => false)) {
              await btn.click()
              await waitIpcIdle(sh.lq.app)
            }
            await page
              .locator('[data-testid^="istqb-explain-"], [data-testid="istqb-explanation"]')
              .first()
              .scrollIntoViewIfNeeded()
              .catch(() => undefined)
          },
        },
        { mode: 'istqb', screen: 'history-with-data', route: '/istqb/history' },
        { mode: 'istqb', screen: 'dashboard-with-data', route: '/istqb/dashboard' },
        // Phân tích chia ba tab (PLAN 2.7): chụp thêm hai tab sau, tab nằm trên đường dẫn
        { mode: 'istqb', screen: 'dashboard-with-data', state: 'lo', route: '/istqb/dashboard?tab=lo' },
        { mode: 'istqb', screen: 'dashboard-with-data', state: 'gaps', route: '/istqb/dashboard?tab=gaps' },
        {
          mode: 'istqb',
          screen: 'history-with-data',
          state: 'filters',
          route: '/istqb/history',
          noTall: true,
          act: async (page) => {
            await page
              .getByTestId('istqb-history-filter')
              .getByRole('button', { name: /Bộ lọc/ })
              .click()
            await page.waitForTimeout(200)
          },
        },
        { mode: 'istqb', screen: 'bank-unlocked', route: '/istqb/bank' },
        ...(ids.istqbReport
          ? [{ mode: 'istqb' as const, screen: 'report-detail', route: `/istqb/reports/${ids.istqbReport}` }]
          : []),
      ]),
    ])

    // Bài làm dở: đề chuẩn, trả lời 12 câu, đánh dấu 2
    const running = await takeIstqb(
      lq.page,
      { mode: 'standard' },
      { target: 7, mark: [4, 9], submit: false, answer: 12 },
    )
    ids.running = running.attemptId
    sh.resetLook()

    // Nhóm B: mọi route của ba chế độ (ISTQB đang có bài dở), trạng thái và lớp phủ
    const english: Screen[] = [
      ...ROUTES.english,
      ...(lessonId
        ? [
            { mode: 'english' as const, screen: 'course-lesson', route: `/journey/course/${lessonId}` },
            { mode: 'english' as const, screen: 'course-lesson-ok', route: `/journey/course/${lessonId}` },
            // Phiên học có bước (PLAN UX 4.1): bước Nghe và chọn đã trả lời; thẻ hoàn thành khi xong các bước
            {
              mode: 'english' as const,
              screen: 'course-lesson',
              state: 'step-listen',
              route: `/journey/course/${lessonId}`,
              act: async (page: Page) => {
                await page.getByTestId('course-step-listen').click()
                await page.locator('[data-testid^="course-listen-option-"]').first().click()
              },
            },
            {
              mode: 'english' as const,
              screen: 'course-lesson',
              state: 'done',
              route: `/journey/course/${lessonId}`,
              act: async (page: Page) => {
                await page.evaluate((id) => {
                  const done = ['words', 'listen', 'speak', 'quiz']
                  const v = { v: 1, done, quiz: { correct: 4, total: 5 }, at: '2026-12-10T08:00:00.000Z' }
                  localStorage.setItem(`lq.course.steps.${id}`, JSON.stringify(v))
                  window.location.hash = '#/journey/course'
                }, lessonId)
                await page.getByTestId('course-continue').first().waitFor()
                await page.evaluate((id) => (window.location.hash = `#/journey/course/${id}`), lessonId)
                await page.getByTestId('course-session-done').waitFor()
              },
              after: async (page: Page) => {
                await page.evaluate((id) => localStorage.removeItem(`lq.course.steps.${id}`), lessonId)
              },
            },
          ]
        : []),
      ...(ids.tutor ? [{ mode: 'english' as const, screen: 'tutor-chat', route: `/tutor/${ids.tutor}` }] : []),
      ...(ids.writing
        ? [{ mode: 'english' as const, screen: 'writing-result', route: `/writing/result/${ids.writing}` }]
        : []),
      ...(ids.ielts ? [{ mode: 'english' as const, screen: 'ielts-result', route: `/ielts/result/${ids.ielts}` }] : []),
      ...(ids.book
        ? [
            { mode: 'english' as const, screen: 'reading-book', route: `/reading/book/${ids.book}` },
            { mode: 'english' as const, screen: 'reading-book-chapter', route: `/reading/book/${ids.book}/0` },
          ]
        : []),
      ...(ids.coachReport
        ? [{ mode: 'english' as const, screen: 'coach-report-detail', route: `/coach/reports/${ids.coachReport}` }]
        : []),
      { mode: 'english', screen: 'course-lesson', state: 'notfound', route: '/journey/course/khong-co' },
      // Từ vựng đang luyện (PLAN 4.7): ẩn tiêu đề trang và dải tóm tắt, bài tập lên đầu
      {
        mode: 'english',
        screen: 'vocabulary-practice',
        state: 'session',
        route: '/vocabulary/practice',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('practice-meaning').click()
          await page.getByTestId('practice-session').waitFor()
        },
      },
      // Phòng nói (PLAN 4.8): sau khi ghi một câu (kết quả chính trước, số đo gập), và màn tổng kết chung
      {
        mode: 'english',
        screen: 'speaking-practice',
        state: 'result',
        route: '/speaking/practice/sp-shadow-greetings',
        act: async (page) => {
          await page.getByRole('button', { name: /Bắt đầu ghi âm|Start recording/ }).click()
          await page.waitForTimeout(1500)
          await page.getByRole('button', { name: /Dừng ghi âm|Stop recording/ }).click()
          await page.getByTestId('speaking-result-main').waitFor({ timeout: 15_000 })
          await dismissRewards(page)
        },
      },
      {
        mode: 'english',
        screen: 'speaking-practice',
        state: 'summary',
        route: '/speaking/practice/sp-shadow-greetings',
        act: async (page) => {
          await page.getByRole('button', { name: /Bắt đầu ghi âm|Start recording/ }).click()
          await page.waitForTimeout(1500)
          await page.getByRole('button', { name: /Dừng ghi âm|Stop recording/ }).click()
          await page.getByTestId('speaking-result-main').waitFor({ timeout: 15_000 })
          await dismissRewards(page)
          await page.getByTestId('speaking-steps').locator('button').last().click()
          await page.getByTestId('speaking-finish').click()
          await page.getByTestId('speaking-summary').waitFor()
        },
      },
      // Việc cần AI khi mất mạng (PLAN 3.7): hộp Ngoại tuyến, nút khóa ghi "Cần mạng"
      ...(ids.tutor ? [offlineScreen({ mode: 'english', screen: 'tutor-chat', route: `/tutor/${ids.tutor}` })] : []),
      offlineScreen({ mode: 'english', screen: 'cinema', route: '/cinema' }),
      // Bài VOA mất mạng (PLAN 4.6): một câu báo thay video và âm thanh, lời thoại vẫn đọc được
      offlineScreen({ mode: 'english', screen: 'voa-lesson', route: '/voa/voa-l1-01' }),
      offlineScreen({
        mode: 'english',
        screen: 'ielts-writing',
        route: '/ielts/test/writing/wp_core_ac1_bar_transport_modes',
      }),
      // Biểu đồ đề Writing Task 1 cuộn vào giữa khung đề (P0 d-en-productive-01: kiểm chữ trục ở 1024 và 1280)
      {
        mode: 'english',
        screen: 'ielts-writing',
        state: 'chart',
        route: '/ielts/test/writing/wp_core_ac1_bar_transport_modes',
        noTall: true,
        actEach: async (page) => {
          // Chờ biểu đồ đo lại bề rộng sau khi đổi cỡ rồi mới cuộn
          await page.waitForTimeout(200)
          await page
            .locator('[data-testid="ielts-chart"]')
            .first()
            .evaluate((el) => el.scrollIntoView({ block: 'center' }))
            .catch(() => undefined)
        },
      },
      // Trang chủ IELTS có bài dở (PLAN 5.5): Việc tiếp theo thành "Làm tiếp" (bài Đọc lưu trên máy)
      {
        mode: 'english',
        screen: 'ielts',
        state: 'resume',
        route: '/ielts/mock/1',
        act: async (page) => {
          await page.evaluate(() => {
            const run = {
              v: 1,
              mockId: null,
              elapsed: 754,
              answers: { '1': 'TRUE', '2': 'water' },
              page: 0,
              savedAt: 1,
            }
            localStorage.setItem('ielts.run.reading.rt_academic_1', JSON.stringify(run))
            window.location.hash = '#/ielts'
          })
          await page.locator('[data-testid="ielts-home-next"][data-kind="resume"]').waitFor({ timeout: 5000 })
        },
        after: async (page) => {
          await page.evaluate(() => localStorage.removeItem('ielts.run.reading.rt_academic_1'))
        },
      },
      {
        mode: 'english',
        screen: 'dashboard',
        state: 'focus',
        route: '/',
        keepFocus: true,
        noTall: true,
        act: press(['Tab', 'Tab', 'Tab', 'Tab']),
      },
      {
        mode: 'shared',
        screen: 'modal-add-word',
        route: '/vocabulary',
        noTall: true,
        act: async (page) => {
          await page
            .getByRole('button', { name: /Thêm từ|Add word/ })
            .first()
            .click()
          await page.waitForTimeout(400)
        },
        after: press(['Escape']),
      },
      {
        mode: 'shared',
        screen: 'vocab-review-flipped',
        route: '/vocabulary/review',
        noTall: true,
        act: async (page) => {
          await page.keyboard.press('Space')
          await page.waitForTimeout(400)
        },
      },
    ]
    const shared: Screen[] = [
      ...ROUTES.shared,
      {
        mode: 'shared',
        screen: 'command-palette',
        route: '/',
        noTall: true,
        act: press(['Control+K']),
        after: press(['Escape']),
      },
      {
        mode: 'shared',
        screen: 'command-palette-query',
        route: '/',
        noTall: true,
        act: async (page) => {
          await page.keyboard.press('Control+K')
          await page.waitForTimeout(200)
          await page.keyboard.type('travel')
          await waitIpcIdle(sh.lq.app)
        },
        after: press(['Escape']),
      },
      { mode: 'shared', screen: 'shortcuts', route: '/', noTall: true, act: press(['F1']), after: press(['Escape']) },
      {
        mode: 'shared',
        screen: 'mode-switcher',
        route: '/',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('mode-switcher').click({ timeout: 5000 })
          await page.waitForTimeout(250)
        },
        after: press(['Escape']),
      },
      {
        mode: 'shared',
        screen: 'mode-switcher',
        state: 'focus',
        route: '/',
        noTall: true,
        keepFocus: true,
        act: async (page) => {
          await page.getByTestId('mode-switcher').focus()
          await page.keyboard.press('Enter')
          await page.waitForTimeout(250)
          await page.keyboard.press('ArrowDown')
        },
        after: press(['Escape']),
      },
      {
        mode: 'shared',
        screen: 'sidebar',
        state: 'focus',
        route: '/',
        noTall: true,
        keepFocus: true,
        act: async (page) => {
          await page.locator('aside a[href], aside button').first().focus()
          await page.keyboard.press('Tab')
          await page.keyboard.press('Tab')
        },
      },
      // Biểu tượng đồng bộ trên thanh trên (PLAN 3.4, d-shell-ds-17): giả trạng thái tài khoản bằng cách ghép trường
      // vào sync:status (chỉ trong lượt chụp), bấm biểu tượng để mở bảng Đồng bộ
      ...(
        [
          ['pending', { pending: 2, lastError: null }],
          ['failed', { pending: 1, lastError: 'Máy chủ đang lỗi. Thử lại sau.' }],
          ['offline', { pending: 3, lastError: 'Không kết nối được máy chủ. Kiểm tra Internet.' }],
        ] as const
      ).map(([state, patch]): Screen => ({
        mode: 'shared',
        screen: 'topbar-sync',
        state,
        route: '/',
        noTall: true,
        act: async (page) => {
          await setIpc(sh.lq.app, 'patch', 'sync:status', {
            signedIn: true,
            running: false,
            lastSyncAt: new Date(BASE - 40 * 60_000).toISOString(),
            ...patch,
          })
          await page.evaluate(() => window.dispatchEvent(new Event('focus')))
          await page.getByTestId('sync-button').click({ timeout: 5000 })
          await page.waitForTimeout(250)
        },
        after: async (page) => {
          await page.keyboard.press('Escape')
          await setIpc(sh.lq.app, 'patch', 'sync:status', null)
          await page.evaluate(() => window.dispatchEvent(new Event('focus')))
        },
      })),
      { mode: 'shared', screen: 'narrow-880-english', route: '/', at: { w: 880, h: 680 } },
      // Dải icon dưới 900px mở lại đủ nhãn bằng nút ☰ (PLAN 3.2, d-shell-ds-19)
      {
        mode: 'shared',
        screen: 'narrow-880-english-expanded',
        route: '/stats',
        at: { w: 880, h: 680 },
        noTall: true,
        act: async (page) => {
          await page.getByTestId('sidebar-expand').click({ timeout: 5000 })
          await page.waitForTimeout(200)
        },
        after: async (page) => {
          await page.keyboard.press('Escape')
        },
      },
    ]
    const code: Screen[] = [
      ...ROUTES.code,
      ...(ids.ocp ? [{ mode: 'code' as const, screen: 'cert-result', route: `/code/cert/result/${ids.ocp}` }] : []),
      // Xếp lớp Java đang làm: "Câu n / tối đa 12", tiến độ theo số câu (d-code-15)
      {
        mode: 'code',
        screen: 'placement-question',
        route: '/code/placement',
        act: async (page) => {
          await page.getByTestId('placement-start').click({ timeout: 5000 })
          await page.getByTestId('placement-question').waitFor({ timeout: 5000 })
        },
      },
      // Thi thử OCP đang làm ở chế độ tập trung (PLAN 5.2): bài dở gieo vào localStorage như trang mở đầu lưu
      // (7 câu đã trả lời, câu 3 đánh dấu, đang ở câu 8); dọn sau khi chụp để trang mở đầu ở giao diện sau vẫn trống
      ...[
        { screen: 'cert-mock-run', confirm: false },
        { screen: 'cert-mock-submit-confirm', confirm: true },
      ].map(({ screen, confirm }): Screen => ({
        mode: 'code',
        screen,
        route: '/code/cert/mock',
        noTall: confirm,
        act: async (page) => {
          await seedMockRun(page)
          await page.evaluate(() => (window.location.hash = '#/code/cert/mock/run'))
          await page.getByTestId('page-code-cert-mock-run').waitFor({ timeout: 5000 })
          if (confirm) {
            await page.getByTestId('cert-mock-submit').click({ timeout: 5000 })
            await page.waitForTimeout(350)
          }
        },
        after: async (page) => {
          if (confirm) await cancelDialog(page)
          await page.evaluate(() => localStorage.removeItem('lq.code.certMock.v1'))
        },
      })),
      // Hôm nay khi có bài thi thử OCP dở (PLAN 5.1): thẻ Việc tiếp theo là "Làm tiếp", Khóa Java là lối phụ
      {
        mode: 'code',
        screen: 'home',
        state: 'resume',
        route: '/code/cert',
        act: async (page) => {
          await seedMockRun(page)
          await page.evaluate(() => (window.location.hash = '#/code'))
          await page.getByTestId('code-resume').waitFor({ timeout: 5000 })
        },
        after: async (page) => {
          await page.evaluate(() => localStorage.removeItem('lq.code.certMock.v1'))
        },
      },
      // Bài tập Java ở chế độ tập trung (PLAN 5.3): tab Nhiệm vụ; hộp thoại hỏi lại "Làm lại từ đầu" (d-code-12)
      {
        mode: 'code',
        screen: 'exercise',
        state: 'tasks',
        route: '/code/lasagna',
        act: async (page) => {
          await page.getByTestId('code-to-tasks').click({ timeout: 5000 })
          await page.locator('.monaco-editor').first().waitFor({ timeout: 5000 })
        },
      },
      {
        mode: 'code',
        screen: 'exercise',
        state: 'reset-confirm',
        route: '/code/lasagna',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('code-reset').click({ timeout: 5000 })
          await page.waitForTimeout(350)
        },
        after: async (page) => {
          await page.getByRole('button', { name: /^(Giữ lại|Keep my code)$/ }).click({ timeout: 2000 })
          await page.waitForTimeout(350)
        },
      },
      { mode: 'shared', screen: 'narrow-880-code', route: '/code', at: { w: 880, h: 680 } },
      // Ctrl+K theo chế độ (PLAN 3.3): kết quả Lập trình trước, nhóm "Chế độ khác" có nhãn chế độ
      {
        mode: 'code',
        screen: 'command-palette-query',
        route: '/code',
        noTall: true,
        act: async (page) => {
          await page.keyboard.press('Control+K')
          await page.waitForTimeout(200)
          await page.keyboard.type('stream')
          await waitIpcIdle(sh.lq.app)
        },
        after: press(['Escape']),
      },
    ]
    const exam = `/istqb/exam/${running.attemptId}`
    const istqb: Screen[] = [
      ...ROUTES.istqb,
      offlineScreen({ mode: 'istqb', screen: 'tutor', route: '/istqb/tutor' }),
      { mode: 'istqb', screen: 'home-running', route: '/istqb' },
      { mode: 'istqb', screen: 'result-locked', route: `/istqb/result/${lastExam}` },
      { mode: 'istqb', screen: 'exam', route: exam },
      {
        mode: 'istqb',
        screen: 'exam-submit-confirm',
        route: exam,
        noTall: true,
        act: async (page) => {
          await page.getByTestId('istqb-submit').click({ timeout: 5000 })
          await page.waitForTimeout(350)
        },
        after: cancelDialog,
      },
      // Hộp thoại Thoát của chế độ tập trung (PLAN 2.1) và bước hỏi lại khi chọn "Hủy bài này"
      {
        mode: 'istqb',
        screen: 'exam-exit',
        route: exam,
        noTall: true,
        act: async (page) => {
          await cancelDialog(page)
          await page.getByTestId('focus-exit').click({ timeout: 5000 })
          await page.waitForTimeout(350)
        },
        after: cancelDialog,
      },
      {
        mode: 'istqb',
        screen: 'exam-discard-confirm',
        route: exam,
        noTall: true,
        act: async (page) => {
          await cancelDialog(page)
          await page.getByTestId('focus-exit').click({ timeout: 5000 })
          await page.getByTestId('focus-exit-discard').click({ timeout: 5000 })
          await page.waitForTimeout(350)
        },
        after: cancelDialog,
      },
      // Cỡ chữ đề "Rất lớn" (PLAN 2.5); chụp xong trả về "Vừa"
      {
        mode: 'istqb',
        screen: 'exam',
        state: 'read-xl',
        route: exam,
        act: async (page) => {
          await page.getByTestId('read-size-xl').click({ timeout: 5000 })
          await page.mouse.move(1, 1)
          await page.waitForTimeout(200)
        },
        after: async (page) => {
          await page.getByTestId('read-size-md').click({ timeout: 5000 })
        },
      },
      {
        mode: 'istqb',
        screen: 'exam',
        state: 'focus',
        route: exam,
        keepFocus: true,
        noTall: true,
        act: press(['Tab', 'Tab', 'Tab', 'Tab', 'Tab']),
      },
      { mode: 'istqb', screen: 'result', state: 'notfound', route: '/istqb/result/0' },
      { mode: 'istqb', screen: 'result', route: `/istqb/result/${lastExam}` },
      { mode: 'shared', screen: 'narrow-880-istqb', route: '/istqb', at: { w: 880, h: 680 } },
      // Ctrl+K, phím tắt F1 theo chế độ (PLAN 3.3): ô trống có lệnh nhanh; có chữ thì kết quả ISTQB trước
      {
        mode: 'istqb',
        screen: 'command-palette',
        route: '/istqb',
        noTall: true,
        act: press(['Control+K']),
        after: press(['Escape']),
      },
      {
        mode: 'istqb',
        screen: 'command-palette-query',
        route: '/istqb',
        noTall: true,
        act: async (page) => {
          await page.keyboard.press('Control+K')
          await page.waitForTimeout(200)
          await page.keyboard.type('test')
          await waitIpcIdle(sh.lq.app)
        },
        after: press(['Escape']),
      },
      {
        mode: 'istqb',
        screen: 'shortcuts',
        route: '/istqb',
        noTall: true,
        act: press(['F1']),
        after: press(['Escape']),
      },
    ]
    await sh.shootGroups([
      modeGroup('/journey', english),
      // Màn dùng chung chụp ở chế độ Tiếng Anh (kể cả khi UI_SHOTS_ONLY bỏ nhóm Tiếng Anh)
      modeGroup('/journey', shared),
      modeGroup('/code', code),
      modeGroup('/istqb', istqb),
    ])

    // Trạng thái đang tải: trả lời chậm 4 giây, chụp ngay
    const loading: [Screen, string][] = [
      [
        { mode: 'istqb', screen: 'home', state: 'loading', route: '/istqb', noIdle: true, noTall: true },
        'istqb:overview',
      ],
      [
        { mode: 'english', screen: 'dashboard', state: 'loading', route: '/', noIdle: true, noTall: true },
        'journey:dashboard',
      ],
    ]
    for (const [s, ch] of loading) {
      if (!sh.wants(s)) continue
      await sh.shootGroups([
        {
          before: async () => {
            await sh.go(s.route === '/' ? '/journey' : '/code')
            await setIpc(sh.lq.app, 'delay', ch, 4000)
          },
          screens: [
            { ...s, after: async () => setIpc(sh.lq.app, 'delay', ch, null).then(() => waitIpcIdle(sh.lq.app)) },
          ],
        },
      ])
      await setIpc(sh.lq.app, 'delay', ch, null)
    }

    // Lỗi khởi động, thông báo khôi phục dữ liệu, ErrorBoundary, banner cập nhật: dựng bằng IPC giả ở main
    await shootErrorStates()

    // Gói đề mẫu giả: bỏ bài dở, làm đề mẫu A, chụp câu hỏi và kết quả
    await inv(lq.page, 'istqb:discard', { attemptId: running.attemptId })
    try {
      const sample = await takeIstqb(
        lq.page,
        { mode: 'sample', sampleSet: 'A', examLang: 'vi' },
        { target: 1, submit: false, answer: 1 },
      )
      await sh.shootGroups([
        modeGroup('/istqb', [
          { mode: 'istqb', screen: 'home-sample', route: '/istqb' },
          { mode: 'istqb', screen: 'sample-exam', route: `/istqb/exam/${sample.attemptId}` },
        ]),
      ])
      await inv(lq.page, 'istqb:submit', { attemptId: sample.attemptId, elapsedSec: 120 })
      await sh.shootGroups([
        modeGroup('/istqb', [{ mode: 'istqb', screen: 'sample-result', route: `/istqb/result/${sample.attemptId}` }]),
      ])
    } catch (err) {
      sh.skip('istqb__sample-*', `sample pack: ${String(err)}`)
    }
    // Đề tiếng Việt đã nộp (sau các màn khác để không đổi chúng): câu sai đầu tiên có "Báo dịch chưa ổn" cạnh
    // "Xem bản gốc tiếng Anh"; bấm mở hộp chọn loại lỗi
    try {
      const vi = await takeIstqb(lq.page, { mode: 'standard', examLang: 'vi' }, { target: 26 })
      await sh.shootGroups([
        modeGroup('/istqb', [
          {
            mode: 'istqb',
            screen: 'result-vi',
            route: `/istqb/result/${vi.attemptId}`,
            noTall: true,
            act: async (page) => {
              await page.getByTestId('istqb-review-wrong').click()
            },
          },
          {
            mode: 'istqb',
            screen: 'result-vi',
            state: 'report-translation',
            route: `/istqb/result/${vi.attemptId}`,
            noTall: true,
            act: async (page) => {
              await page.getByTestId('istqb-review-wrong').click()
              await page.getByTestId('istqb-report-translation').first().click()
              await page.waitForTimeout(350)
            },
            after: async (page) => {
              await page.keyboard.press('Escape')
            },
          },
        ]),
      ])
    } catch (err) {
      sh.skip('istqb__result-vi*', `vi exam: ${String(err)}`)
    }
  } finally {
    sh.meta.seconds = Math.round((Date.now() - started) / 1000)
    sh.meta.shotCount = sh.count()
    sh.save()
    await sh.lq?.close({ keepData: true }).catch(() => undefined)
    await removeDataDir(userData)
    delete process.env.LQ_E2E_SEED
    delete process.env.LQ_E2E_NOW
  }
})

// Các màn lỗi chỉ dựng được bằng IPC giả (không đổi hành vi bản cài)
async function shootErrorStates() {
  const app = sh.lq.app
  const startup: Screen = { mode: 'shared', screen: 'startup-error', noTall: true, noIdle: true }
  if (sh.wants(startup)) {
    await setIpc(app, 'fail', 'app:bootstrap', {
      code: 'db_error',
      message: 'Không mở được cơ sở dữ liệu (ảnh chụp thử).',
    })
    sh.resetLook()
    await sh.shootGroups([{ screens: [startup] }])
    await setIpc(app, 'fail', 'app:bootstrap', null)
    sh.resetLook()
  }
  const recovery: Screen = { mode: 'shared', screen: 'data-recovery', route: '/journey', noTall: true }
  if (sh.wants(recovery)) {
    await setIpc(app, 'patch', 'app:bootstrap', {
      dataRecovery: {
        kind: 'backup',
        corruptFile: 'C:\\Users\\minh\\AppData\\Roaming\\Lingua Quest\\data\\lingua-quest.corrupt.sqlite',
      },
    })
    sh.resetLook()
    await sh.shootGroups([{ screens: [recovery] }])
    await setIpc(app, 'patch', 'app:bootstrap', null)
    sh.resetLook()
  }
  const update: Screen = {
    mode: 'shared',
    screen: 'update-banner',
    route: '/journey',
    noTall: true,
    act: async (page) => {
      await sh.lq.app.evaluate(({ BrowserWindow }) => {
        BrowserWindow.getAllWindows()[0]?.webContents.send('lq:push', 'update-status', {
          state: 'available',
          currentVersion: '1.45.5',
          version: '1.46.0',
          notes: 'Sửa lỗi và cải thiện giao diện.',
          releaseDate: '2026-12-07T00:00:00.000Z',
          percent: null,
          reason: null,
          error: null,
          lastCheckedAt: '2026-12-07T02:00:00.000Z',
          installWhenReady: false,
        })
      })
      await page.waitForTimeout(400)
    },
  }
  if (sh.wants(update)) {
    await sh.shootGroups([{ screens: [update] }])
    if (
      !(await sh.page
        .getByTestId('update-banner')
        .isVisible()
        .catch(() => false))
    )
      sh.skip('shared__update-banner', 'banner không hiện với trạng thái giả qua lq:push')
  }
  // ErrorBoundary: không có cách dựng mà không thêm route vào app
  sh.skip(
    'shared__error-boundary',
    'chưa có route chỉ-cho-test (LQ_E2E=1) làm trang ném lỗi khi render; dữ liệu IPC hỏng được trang xử lý bằng ErrorState nên không tới ErrorBoundary',
  )
  await dismissRewards(sh.page)
}

// Bài chưa học đầu tiên ở cấp gợi ý (cùng luật với pickFirstLesson của app; duyệt GĐ4)
function firstLessonAt(v: unknown): string | null {
  const c = v as {
    recommendedLevel?: string
    levels?: { cefr: string; units: { lessons: { id: string; completed?: boolean }[] }[] }[]
  } | null
  if (!c?.levels) return null
  const ordered = [
    ...c.levels.filter((l) => l.cefr === c.recommendedLevel),
    ...c.levels.filter((l) => l.cefr !== c.recommendedLevel),
  ]
  for (const level of ordered)
    for (const unit of level.units) for (const lesson of unit.lessons) if (!lesson.completed) return lesson.id
  return null
}

// Id bài học thật đầu tiên trong giáo trình (không phải id chương)
function findLessonId(v: unknown, depth = 0): string | null {
  if (!v || typeof v !== 'object' || depth > 8) return null
  if (Array.isArray(v)) {
    for (const x of v) {
      const r = findLessonId(x, depth + 1)
      if (r) return r
    }
    return null
  }
  const o = v as Record<string, unknown>
  const lessons = o.lessons as { id?: string }[] | undefined
  if (Array.isArray(lessons) && lessons[0]?.id) return String(lessons[0].id)
  for (const k of Object.keys(o)) {
    const r = findLessonId(o[k], depth + 1)
    if (r) return r
  }
  return null
}
