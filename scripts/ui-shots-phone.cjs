// npm run ui:shots:phone: build bản điện thoại (PWA) vào thư mục riêng, mở preview trên cổng trống, chụp mọi màn
// theo bảng ma trận PLAN UX 0.1 (hàng điện thoại) với máy chủ giả, rồi chạy ui_sheet.py.
// Cờ: --no-build. Biến: UI_SHOTS_OUT, UI_SHOTS_ONLY, SIZES, THEMES, LANG, UI_SHOTS_FULL.
// Không đụng web/dist, không dùng cổng 5180, không gửi gì ra ngoài máy (phone-fake-cloud.cjs chặn hết).
const { execFileSync, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const { chromium } = require(require.resolve('playwright', { paths: [ROOT] }))
const server = require('./web-test-server.cjs')
const { FakeCloud, attachFakeCloud, stabilize } = require('./phone-fake-cloud.cjs')
const { buildFixture } = require('./phone-fixture.cjs')
const probeLib = require('./ui-probe.cjs')

// Giờ giả lập của lượt chụp (09:00 giờ Việt Nam), trùng bên máy tính
const NOW = Date.parse('2026-12-07T02:00:00.000Z')
const DSF = 2
const LESSON_ID = 'a1-basic-greetings'
const UNIT_ID = 'a1-greetings'
// Đồng hồ làm bài trên điện thoại không có data-testid: che theo nhãn
const MASKS = [
  ...probeLib.MASK_SELECTORS,
  '[aria-label="Thời gian còn lại"]',
  '[aria-label="Thời gian đã làm"]',
  '[aria-label="Time remaining"]',
  '[aria-label="Time elapsed"]',
]
// Màn chụp thêm ở cỡ chữ 0,9 và 1,3 (bộ mở rộng); ba màn có ActionBar để kiểm tiêu chí GĐ1b (thanh vẫn thấy ở "Rất lớn")
const FONT_SCREENS =
  /^(english__today|english__learn-hub|istqb__home|code__home|istqb__exam|english__review|shared__settings|english__vocab-levels|english__grammar-topic|english__speaking-pron-lesson)$/

const args = process.argv.slice(2)
const env = process.env
const OUT = path.resolve(ROOT, env.UI_SHOTS_OUT || 'test-results/ui-shots/current/phone')
const ONLY = env.UI_SHOTS_ONLY ? new RegExp(env.UI_SHOTS_ONLY) : null

// ── Bảng ma trận (hàng điện thoại), lọc theo SIZES / THEMES / LANG / UI_SHOTS_FULL
function variantsFromEnv() {
  const v = (theme, lang, w, h, tall = false, fontScale = 1) => ({ theme, lang, w, h, tall, fontScale })
  const std = [v('dark', 'vi', 390, 844, true), v('light', 'vi', 390, 844), v('dark', 'vi', 320, 568)]
  const full =
    env.UI_SHOTS_FULL === '1'
      ? [
          v('light', 'vi', 320, 568),
          v('dark', 'en', 390, 844),
          v('dark', 'vi', 390, 844, false, 0.9),
          v('dark', 'vi', 320, 568, false, 0.9),
          v('dark', 'vi', 390, 844, false, 1.3),
          v('dark', 'vi', 320, 568, false, 1.3),
        ]
      : []
  const list = (s, allowed) => {
    const xs = s
      ?.split(',')
      .map((x) => x.trim())
      .filter((x) => x && (!allowed || allowed.includes(x)))
    return xs?.length ? xs : undefined
  }
  const sizes = list(env.SIZES)
  const themes = list(env.THEMES)
  // LANG của hệ (vd en_US.UTF-8) không tính; chỉ nhận vi / en
  const langs = list(env.LANG, ['vi', 'en'])
  if (langs?.includes('en') && !full.some((x) => x.lang === 'en')) full.push(v('dark', 'en', 390, 844))
  return [...std, ...full].filter(
    (x) =>
      (!sizes || sizes.includes(`${x.w}x${x.h}`)) &&
      (!themes || themes.includes(x.theme)) &&
      (!langs || langs.includes(x.lang)),
  )
}

const shotName = (s) => `${s.mode}__${s.screen}${s.state ? `__${s.state}` : ''}`
const wants = (s) => !ONLY || ONLY.test(shotName(s))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const secs = (ms) => `${Math.round(ms / 1000)} s`

// ── Danh sách route (tên màn giữ như đợt rà soát 08/12/2026, thư mục phone/)
const R = (mode, screen, route, extra = {}) => ({ mode, screen, route, ...extra })
const ROUTES = [
  R('english', 'today', '/'),
  R('english', 'learn-hub', '/learn'),
  R('english', 'review', '/review'),
  R('english', 'tutor', '/tutor'),
  R('english', 'stats', '/stats'),
  R('english', 'reports', '/reports'),
  R('shared', 'settings', '/settings'),
  R('english', 'session', '/session'),
  R('english', 'session-check', '/session/check'),
  R('english', 'progress', '/progress'),
  R('english', 'progress-mistakes', '/progress/mistakes'),
  R('english', 'progress-topic', '/progress/topic/grammar%3Agr-present-simple'),
  R('shared', 'search', '/search'),
  R('english', 'journey', '/journey'),
  R('english', 'journey-onboarding', '/journey/onboarding'),
  R('english', 'journey-assessment', '/journey/assessment'),
  R('english', 'journey-roadmap', '/journey/roadmap'),
  R('english', 'journey-course', '/journey/course'),
  R('english', 'journey-lesson', `/journey/course/${LESSON_ID}`),
  R('english', 'journey-unit-test', `/journey/test?unit=${UNIT_ID}`),
  R('english', 'journey-level-test', '/journey/test?level=A1'),
  R('english', 'vocab', '/vocab'),
  R('english', 'vocab-add', '/vocab/add'),
  R('english', 'vocab-levels', '/vocab/levels'),
  R('english', 'vocab-practice', '/vocab/practice'),
  R('english', 'vocab-dictionary', '/vocab/dictionary'),
  R('english', 'grammar', '/grammar'),
  R('english', 'grammar-topic', '/grammar/gr-to-be'),
  R('english', 'reading', '/reading'),
  R('english', 'reading-reader', '/reading/rd-a1-new-neighbour'),
  R('english', 'listening', '/listening'),
  R('english', 'listening-track', '/listening/ls-a1-directions'),
  R('english', 'voa', '/voa'),
  R('english', 'voa-lesson', '/voa/voa-l1-01'),
  R('english', 'stories', '/stories'),
  R('english', 'stories-player', '/stories/the-lost-key'),
  R('english', 'speaking', '/speaking'),
  R('english', 'speaking-practice', '/speaking/practice/sp-shadow-greetings'),
  R('english', 'speaking-pron-path', '/speaking/pronunciation'),
  R('english', 'speaking-pron-lesson', '/speaking/pronunciation/m1-theory'),
  R('english', 'speaking-history', '/speaking/history'),
  R('english', 'writing', '/writing'),
  R('english', 'writing-editor', '/writing/write'),
  R('english', 'writing-history', '/writing/history'),
  R('english', 'ielts', '/ielts'),
  R('english', 'ielts-mock', '/ielts/mock/1'),
  R('english', 'ielts-listening', '/ielts/test/listening/lt_test_1'),
  R('english', 'ielts-reading', '/ielts/test/reading/rt_academic_1'),
  R('english', 'ielts-writing', '/ielts/test/writing/wp_core_ac1_bar_transport_modes'),
  R('english', 'ielts-speaking', '/ielts/test/speaking/set_festival_celebration_801'),
  R('english', 'ielts-history', '/ielts/history'),
  R('english', 'adventure', '/adventure'),
  R('english', 'adventure-stats', '/adventure/stats'),
  R('english', 'coach', '/coach'),
  R('english', 'coach-reports', '/coach/reports'),
  R('english', 'coach-ask', '/coach/ask'),
  R('english', 'coach-schedule', '/coach/schedule'),
  R('istqb', 'home', '/istqb'),
  R('istqb', 'practice', '/istqb/practice'),
  R('istqb', 'exam', '/istqb/exam'),
  R('istqb', 'learn', '/istqb/learn'),
  R('istqb', 'lesson', '/istqb/learn/FL-1.1.1'),
  R('istqb', 'glossary', '/istqb/glossary'),
  R('istqb', 'history', '/istqb/history'),
  R('istqb', 'dashboard', '/istqb/dashboard'),
  R('istqb', 'reports', '/istqb/reports'),
  R('istqb', 'tutor', '/istqb/tutor'),
  R('istqb', 'bank', '/istqb/bank'),
  R('code', 'home', '/code'),
  R('code', 'course', '/code/course'),
  R('code', 'course-placement', '/code/course/placement'),
  R('code', 'course-exercise', '/code/course/ex/lasagna'),
  R('code', 'learn', '/code/learn'),
  R('code', 'lesson', '/code/learn/values'),
  R('code', 'practice', '/code/practice'),
  R('code', 'mock', '/code/mock'),
  R('code', 'history', '/code/history'),
]

// ── Thao tác dùng chung
const backdrop = async (page) => {
  // Đóng sheet bằng cách bấm nền phía trên (không bấm Escape)
  const vp = page.viewportSize()
  await page.mouse.click(Math.round(vp.width / 2), 24)
  await sleep(250)
}
const press = (keys) => async (page) => {
  for (const k of keys) {
    await page.keyboard.press(k)
    await sleep(60)
  }
}
const clickText = (re) => async (page) => {
  await page.getByRole('button', { name: re }).first().click({ timeout: 5000 })
  await sleep(350)
}

class PhoneShooter {
  constructor(browser, baseUrl, fx) {
    this.browser = browser
    this.base = baseUrl
    this.fx = fx
    this.variants = variantsFromEnv()
    this.shots = []
    this.skipped = []
    this.meta = { now: new Date(NOW).toISOString(), fixture: fx.meta, renamed: {} }
    this.cloud = null
    this.page = null
    this.ctx = null
    this.inflight = new Set()
    this.errors = []
    fs.mkdirSync(OUT, { recursive: true })
    // Xóa ảnh cũ của lượt trước trong cùng thư mục (giữ thư mục con)
    for (const f of fs.readdirSync(OUT)) if (/\.(png|md)$|^manifest\.json$/.test(f)) fs.rmSync(path.join(OUT, f))
  }

  skip(screen, reason) {
    this.skipped.push({
      screen,
      reason: String(reason)
        .replace(/\[\d+m/g, '')
        .slice(0, 1000),
    })
  }

  // Các lượt (giao diện, ngôn ngữ, cỡ chữ); mỗi lượt một context cho từng bộ dữ liệu
  passes() {
    const m = new Map()
    for (const v of this.variants) {
      const k = `${v.theme}-${v.lang}-${v.fontScale}`
      if (!m.has(k)) m.set(k, { theme: v.theme, lang: v.lang, fontScale: v.fontScale, sizes: [] })
      m.get(k).sizes.push(v)
    }
    return [...m.values()]
  }

  // Mở context mới với máy chủ giả và dữ liệu đã chọn
  async open(pass, o = {}) {
    await this.close()
    const v0 = pass.sizes[0]
    this.ctx = await this.browser.newContext({
      viewport: { width: v0.w, height: v0.h },
      deviceScaleFactor: DSF,
      isMobile: true,
      hasTouch: true,
      locale: pass.lang === 'en' ? 'en-US' : 'vi-VN',
      timezoneId: 'Asia/Ho_Chi_Minh',
      colorScheme: pass.theme,
      reducedMotion: 'reduce',
      serviceWorkers: 'block',
    })
    const ui = { lang: pass.lang, theme: pass.theme }
    this.cloud = new FakeCloud({
      userId: this.fx.userId,
      rows: this.fx.datasets[o.dataset ?? 'main'],
      state: o.state ?? 'ok',
      look: { ui: o.noAccountUi ? null : ui, fontScale: pass.fontScale },
    })
    const local = { 'lq.istqb.prefs': JSON.stringify({ nonNative: true, instant: true, size: 20 }), ...(o.local ?? {}) }
    await attachFakeCloud(this.ctx, {
      cloud: this.cloud,
      signedIn: o.signedIn !== false,
      configured: o.configured !== false,
      prefs: { lang: pass.lang, theme: pass.theme, mode: 'english' },
      local,
      session: o.session ?? {},
    })
    await stabilize(this.ctx, { now: NOW })
    this.page = await this.ctx.newPage()
    this.inflight = new Set()
    const page = this.page
    page.on('request', (r) => this.inflight.add(r))
    page.on('requestfinished', (r) => this.inflight.delete(r))
    page.on('requestfailed', (r) => this.inflight.delete(r))
    page.on('pageerror', (e) => this.errors.push(`pageerror: ${String(e).slice(0, 300)}`))
    page.on('console', (m) => {
      if (m.type() === 'error') this.errors.push(m.text().slice(0, 300))
    })
    const route = o.route ?? '/'
    await page.goto(`${this.base}#${route}`)
    await page.waitForLoadState('domcontentloaded')
    if (!o.noIdle) await this.idle(6000)
    return page
  }

  async close() {
    if (this.cloud) this.cloud.release()
    if (this.ctx) await this.ctx.close().catch(() => undefined)
    this.ctx = null
    this.page = null
  }

  // Chờ không còn yêu cầu đang chạy (tối đa maxMs); bỏ qua yêu cầu bị treo có chủ đích
  async idle(maxMs = 4000) {
    const end = Date.now() + maxMs
    let quiet = 0
    while (Date.now() < end) {
      const busy = [...this.inflight].filter((r) => !/sync_push/.test(r.url()) || this.cloud?.state !== 'pending')
      if (busy.length === 0) {
        quiet += 50
        if (quiet >= 150) return
      } else quiet = 0
      await sleep(50)
    }
  }

  async go(route, idle = true) {
    await this.page.evaluate((r) => {
      if (window.location.hash !== `#${r}`) window.location.hash = `#${r}`
    }, route)
    await sleep(150)
    if (idle) await this.idle()
  }

  // Đóng sheet còn mở từ màn trước bằng cách bấm nền
  async closeOverlays() {
    for (let i = 0; i < 3; i++) {
      const open = await this.page
        .locator('[role="dialog"]')
        .count()
        .catch(() => 0)
      if (!open) return
      await backdrop(this.page)
    }
  }

  async size(w, h) {
    const cur = this.page.viewportSize()
    if (cur?.width === w && cur?.height === h) return
    await this.page.setViewportSize({ width: w, height: h })
    await sleep(80)
  }

  // Bỏ focus, dời chuột ra góc trên trái
  async calm(keepFocus) {
    if (!keepFocus) await this.page.evaluate(() => document.activeElement?.blur?.())
    await this.page.mouse.move(0, 0)
  }

  // Chụp tới khi hai ảnh liền nhau giống hệt (tối đa ~2,5 giây)
  async still() {
    const opts = {
      animations: 'disabled',
      caret: 'hide',
      mask: MASKS.map((s) => this.page.locator(s)),
      scale: 'device',
    }
    let prev = await this.page.screenshot(opts)
    for (let i = 0; i < 12; i++) {
      await sleep(i < 2 ? 100 : 200)
      const next = await this.page.screenshot(opts)
      if (next.equals(prev)) return next
      prev = next
    }
    return prev
  }

  async probe() {
    return this.page.evaluate(`(${probeLib.PROBE_SOURCE})()`).catch((e) => ({ error: String(e).slice(0, 200) }))
  }

  async maskRects() {
    return this.page.evaluate((sels) => {
      const out = []
      for (const el of document.querySelectorAll(sels.join(','))) {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0)
          out.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) })
      }
      return out
    }, MASKS)
  }

  record(s, v, file, tall, probe, masks) {
    const errs = this.errors.splice(0)
    this.shots.push({
      file,
      mode: s.mode,
      screen: s.screen,
      state: s.state ?? null,
      theme: v.theme,
      lang: v.lang,
      fontScale: v.fontScale,
      size: `${v.w}x${v.h}`,
      tall,
      route: s.route ?? null,
      probe,
      masks,
      consoleErrors: errs,
    })
  }

  // Chụp một biến thể của màn đang mở
  async snap(s, v) {
    const look = `${v.theme}-${v.w}x${v.h}${v.lang === 'en' ? '-en' : ''}${v.fontScale !== 1 ? `-fs${v.fontScale}` : ''}`
    const base = shotName(s)
    try {
      await this.size(v.w, v.h)
      // actEach: thao tác lặp lại sau khi đổi cỡ (cuộn tới một khối theo bố cục của cỡ đó)
      if (s.actEach) await s.actEach(this.page, this)
      if (!s.noIdle) await this.idle()
      await this.calm(s.keepFocus)
      const buf = await this.still()
      const file = `${base}__${look}.png`
      fs.writeFileSync(path.join(OUT, file), buf)
      this.record(s, v, file, false, await this.probe(), await this.maskRects())
      if (v.tall && !s.noTall) {
        const extra = await this.page.evaluate(() => {
          const m = document.querySelector('main')
          return m && m.scrollHeight > m.clientHeight + 60 ? m.scrollHeight - m.clientHeight : 0
        })
        if (extra) {
          await this.size(v.w, Math.min(v.h + extra, 6000))
          await this.calm(s.keepFocus)
          const tall = await this.still()
          const tfile = `${base}__${look}-tall.png`
          fs.writeFileSync(path.join(OUT, tfile), tall)
          this.record(s, v, tfile, true, await this.probe(), await this.maskRects())
          await this.size(v.w, v.h)
        }
      }
    } catch (err) {
      this.skip(`${base}__${look}`, err)
    }
  }

  // Các cỡ của lượt mà màn này cần (cỡ chữ 0,9/1,3 chỉ cho vài màn)
  sizesFor(pass, s) {
    if (pass.fontScale !== 1 && !FONT_SCREENS.test(shotName(s))) return []
    return pass.sizes
  }

  // Mở màn và chụp mọi cỡ của lượt
  async shoot(pass, s) {
    if (!wants(s)) return
    const vs = this.sizesFor(pass, s)
    if (!vs.length) return
    await this.size(vs[0].w, vs[0].h)
    try {
      if (!s.keepOverlay) await this.closeOverlays()
      if (s.route) await this.go(s.route, !s.noIdle)
      if (s.act) await s.act(this.page, this)
    } catch (err) {
      this.skip(shotName(s), `prepare: ${String(err)}`)
      return
    }
    for (const v of vs) await this.snap(s, v)
    if (s.after) await s.after(this.page, this).catch((err) => this.skip(shotName(s), `after: ${String(err)}`))
  }

  // Một nhóm màn trong một context (bỏ qua nếu UI_SHOTS_ONLY không giữ màn nào)
  async group(pass, ctxOpts, screens) {
    const todo = screens.filter((s) => wants(s) && this.sizesFor(pass, s).length)
    if (!todo.length) return
    try {
      await this.open(pass, ctxOpts)
    } catch (err) {
      for (const s of todo) this.skip(shotName(s), `open: ${String(err)}`)
      return
    }
    for (const s of todo) await this.shoot(pass, s)
    await this.close()
  }

  save(extra = {}) {
    Object.assign(this.meta, extra)
    const manifest = {
      platform: 'phone',
      app: appInfo(),
      browser: this.browserInfo,
      deviceScaleFactor: DSF,
      viewportSet: this.variants.map(
        (v) =>
          `${v.theme}-${v.lang}-${v.w}x${v.h}${v.tall ? '-tall' : ''}${v.fontScale !== 1 ? `-fs${v.fontScale}` : ''}`,
      ),
      env: {
        UI_SHOTS_ONLY: env.UI_SHOTS_ONLY ?? null,
        SIZES: env.SIZES ?? null,
        THEMES: env.THEMES ?? null,
        LANG: env.LANG ?? null,
        UI_SHOTS_FULL: env.UI_SHOTS_FULL ?? null,
      },
      meta: this.meta,
      shots: this.shots,
      skipped: this.skipped,
    }
    fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1))
  }
}

// Phiên bản PWA, sha của HEAD và giờ build (theo bản build riêng)
function appInfo() {
  let version = '?'
  try {
    version = /APP_VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(ROOT, 'web/src/store.ts'), 'utf8'))?.[1] ?? '?'
  } catch {
    // giữ '?'
  }
  let sha = 'unknown'
  try {
    sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
    const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    if (dirty.trim()) sha += '-dirty'
  } catch {
    // không có git
  }
  let builtAt = null
  try {
    builtAt = fs.statSync(path.join(server.OUT_DIR, 'index.html')).mtime.toISOString()
  } catch {
    builtAt = null
  }
  return { version, sha, builtAt }
}

// ── Kịch bản chụp
async function run(sh) {
  const fx = sh.fx
  const uid = fx.userId
  const runKey = `lq.istqb.run.${uid}`
  const running = fx.running ? { [runKey]: JSON.stringify(fx.running) } : {}
  const firstWord = fx.datasets.main.find((r) => r.tbl === 'vocabulary')?.row_key
  const enc = encodeURIComponent
  // 6 bước (PLAN UX 4.4): tên và trình độ cùng một bước, không còn bước AI
  const steps = ['welcome', 'profile', 'goals', 'interests', 'schedule', 'placement']
  const draft = (i) => ({
    displayName: i >= 1 ? 'Minh' : '',
    selfReportedLevel: i >= 1 ? 'elementary' : 'beginner',
    purposes: i >= 2 ? ['ielts', 'work'] : ['ielts'],
    targetCefr: 'B2',
    targetIelts: 6.5,
    interests: i >= 3 ? ['travel', 'technology'] : [],
    dailyMinutes: 20,
    learningStyle: 'mixed',
  })
  steps.forEach((s, i) => (sh.meta.renamed[`english__onboarding-${i}`] = `onboarding__step-${i}-${s}`))
  sh.meta.renamed['istqb__home-with-data'] = 'istqb__home-after-exams (chụp cả hai tên)'

  for (const pass of sh.passes()) {
    const t = Date.now()
    // 1) Tài khoản mới: 6 bước onboarding (điền sẵn tên, trình độ, mục đích, sở thích qua bản nháp của app)
    await sh.group(
      pass,
      { dataset: 'fresh', route: '/learn' },
      steps.map((name, i) => ({
        mode: 'onboarding',
        screen: `step-${i}-${name}`,
        act: async (page, s) => {
          await page.evaluate(
            ([k, v]) => sessionStorage.setItem(k, v),
            ['lq.journey.onboarding', JSON.stringify({ step: steps[i], draft: draft(i) })],
          )
          await s.go('/learn')
          await s.go('/journey/onboarding')
        },
      })),
    )
    // 2) Hồ sơ xong, chưa có gì khác: trang Hành trình, bài học đầu tiên, trang ISTQB trống
    await sh.group(pass, { dataset: 'empty' }, [
      { mode: 'onboarding', screen: 'journey-after', route: '/journey' },
      { mode: 'onboarding', screen: 'first-lesson', route: `/journey/course/${LESSON_ID}` },
      { mode: 'istqb', screen: 'home-empty', route: '/istqb' },
      // Trạng thái rỗng và lần đầu của trang số liệu (PLAN UX 3.7)
      { mode: 'english', screen: 'today', state: 'empty', route: '/' },
      { mode: 'english', screen: 'review', state: 'empty', route: '/review' },
      { mode: 'english', screen: 'stats', state: 'first-run', route: '/stats' },
      { mode: 'english', screen: 'coach', state: 'first-run', route: '/coach' },
      { mode: 'english', screen: 'ielts', state: 'first-run', route: '/ielts' },
      { mode: 'english', screen: 'ielts-history', state: 'empty', route: '/ielts/history' },
      { mode: 'code', screen: 'history', state: 'empty', route: '/code/history' },
    ])
    // 3) Chưa đăng nhập: màn đăng nhập và bước nhập mã; chưa có máy chủ: màn Setup
    await sh.group(pass, { dataset: 'fresh', signedIn: false }, [
      { mode: 'shared', screen: 'login' },
      {
        mode: 'shared',
        screen: 'login-code',
        act: async (page) => {
          await page.locator('input[type="email"]').fill('minh@example.test')
          await page.locator('form button[type="submit"]').click()
          await page.locator('input[inputmode="numeric"], input[autocomplete="one-time-code"]').first().waitFor({
            timeout: 5000,
          })
        },
      },
    ])
    await sh.group(pass, { dataset: 'fresh', signedIn: false, configured: false }, [
      { mode: 'shared', screen: 'setup' },
    ])

    // 4) Bộ "đang ôn", chưa có bài dở: các trạng thái ISTQB có dữ liệu, báo cáo, rồi luyện thích ứng câu 1
    const exams = fx.meta.istqb.exams
    const lastExam = exams[exams.length - 1]
    await sh.group(pass, { dataset: 'main' }, [
      { mode: 'istqb', screen: 'home-after-exams', route: '/istqb' },
      { mode: 'istqb', screen: 'home-with-data', route: '/istqb' },
      { mode: 'istqb', screen: 'result-ok', route: `/istqb/result/${lastExam}` },
      // Trang kết quả (PLAN UX 2.6): bài luyện không dán nhãn Đạt/Chưa đạt; nút chính mở câu sai đầu tiên; mất mạng
      { mode: 'istqb', screen: 'result-practice', route: `/istqb/result/${fx.meta.istqb.practice.at(-1)}` },
      {
        mode: 'istqb',
        screen: 'result-review-wrong',
        route: `/istqb/result/${lastExam}`,
        noTall: true,
        act: async (page) => {
          await page.getByTestId('istqb-review-wrong').click({ timeout: 5000 })
          await sleep(300)
        },
      },
      {
        mode: 'istqb',
        screen: 'result-ok',
        state: 'offline',
        route: `/istqb/result/${lastExam}`,
        act: async (_page, s) => {
          await s.ctx.setOffline(true)
          await sleep(300)
        },
        after: async (_page, s) => {
          await s.ctx.setOffline(false)
          await s.idle()
        },
      },
      { mode: 'istqb', screen: 'history-with-data', route: '/istqb/history' },
      { mode: 'istqb', screen: 'dashboard-with-data', route: '/istqb/dashboard' },
      // Phân tích chia 3 tab (PLAN UX 2.7): hai tab sau
      { mode: 'istqb', screen: 'dashboard-chapters', route: '/istqb/dashboard?tab=chapters' },
      { mode: 'istqb', screen: 'dashboard-gaps', route: '/istqb/dashboard?tab=gaps' },
      { mode: 'istqb', screen: 'bank-unlocked', route: '/istqb/bank' },
      { mode: 'istqb', screen: 'practice-idle', route: '/istqb/practice' },
      ...(fx.meta.istqbReport
        ? [{ mode: 'istqb', screen: 'report-detail', route: `/istqb/reports/r/${enc(fx.meta.istqbReport)}` }]
        : []),
      { mode: 'istqb', screen: 'reports-new', route: '/istqb/reports/new' },
      {
        mode: 'istqb',
        screen: 'exam-adaptive-q1',
        route: '/istqb/practice',
        act: async (page, s) => {
          await page.getByTestId('istqb-start-adaptive').click({ timeout: 5000 })
          await page.waitForURL(/#\/istqb\/exam/, { timeout: 8000 })
          await s.idle()
        },
      },
      {
        mode: 'istqb',
        screen: 'exam-instant-feedback',
        route: '/istqb/exam',
        act: async (page) => {
          const opt = page.locator('main button[aria-pressed]')
          await opt.first().click({ timeout: 5000 })
          const need = await page.getByRole('button', { name: 'Kiểm tra' }).isDisabled()
          if (need) await opt.nth(1).click()
          await page.getByRole('button', { name: 'Kiểm tra' }).click({ timeout: 5000 })
          await sleep(300)
        },
      },
    ])

    // 5) Có bài ISTQB dở: mọi route của ba chế độ, các sheet, trạng thái, màn bổ sung, biến thể đồng bộ
    const istqbExtra = [
      { mode: 'istqb', screen: 'home-running', route: '/istqb' },
      { mode: 'istqb', screen: 'result-locked', route: `/istqb/result/${lastExam}` },
      {
        mode: 'istqb',
        screen: 'exam-grid-sheet',
        route: '/istqb/exam',
        noTall: true,
        act: async (page) => {
          await page.getByRole('button', { name: 'Danh sách câu' }).click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'istqb',
        screen: 'exam-submit-confirm',
        route: '/istqb/exam',
        noTall: true,
        act: async (page) => {
          await page.getByRole('button', { name: 'Danh sách câu' }).click({ timeout: 5000 })
          await sleep(250)
          await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        // Chế độ tập trung (PLAN UX 2.1): nút lùi ở header thu gọn mở hộp thoại Thoát
        mode: 'istqb',
        screen: 'exam-exit-dialog',
        route: '/istqb/exam',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('focus-exit').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'istqb',
        screen: 'practice-discard-confirm',
        route: '/istqb/practice',
        noTall: true,
        act: clickText(/Huỷ bài|Hủy bài/),
        after: backdrop,
      },
      {
        mode: 'istqb',
        screen: 'exam',
        state: 'focus',
        route: '/istqb/exam',
        keepFocus: true,
        noTall: true,
        act: press(['Tab', 'Tab', 'Tab', 'Tab', 'Tab']),
      },
      { mode: 'istqb', screen: 'result', state: 'notfound', route: '/istqb/result/0' },
      {
        mode: 'istqb',
        screen: 'tutor',
        state: 'offline',
        route: '/istqb/tutor',
        noTall: true,
        act: async (_page, s) => {
          await s.ctx.setOffline(true)
          await sleep(300)
        },
        after: async (_page, s) => {
          await s.ctx.setOffline(false)
          await s.idle()
        },
      },
      {
        mode: 'shared',
        screen: 'mode-sheet',
        route: '/',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('mode-switch').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'shared',
        screen: 'mode-sheet',
        state: 'focus',
        route: '/',
        noTall: true,
        keepFocus: true,
        act: async (page) => {
          await page.getByTestId('mode-switch').focus()
          await page.keyboard.press('Enter')
          await sleep(250)
          await page.keyboard.press('Tab')
          await page.keyboard.press('Tab')
        },
        after: backdrop,
      },
    ]
    const englishExtra = [
      {
        mode: 'english',
        screen: 'today',
        state: 'focus',
        route: '/',
        keepFocus: true,
        noTall: true,
        act: press(['Tab', 'Tab', 'Tab', 'Tab']),
      },
      { mode: 'english', screen: 'journey-lesson', state: 'notfound', route: '/journey/course/khong-co' },
      // Đăng xuất có hộp xác nhận (PLAN UX 3.8): nói việc chưa gửi, bài thi dở, cần mạng để đăng nhập lại
      {
        mode: 'shared',
        screen: 'settings',
        state: 'signout-confirm',
        route: '/settings',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('settings-sign-out').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      { mode: 'english', screen: 'journey-unit-test', state: 'notfound', route: '/journey/test' },
      // Việc cần AI báo trước khi ngoại tuyến (PLAN UX 3.7): mở trang khi có mạng rồi mới tắt mạng
      ...[
        ['stories', '/stories'],
        ['ielts-writing', '/ielts/test/writing/wp_core_ac1_bar_transport_modes'],
        ['speaking-practice', '/speaking/practice/sp-shadow-greetings'],
      ].map(([screen, route]) => ({
        mode: 'english',
        screen,
        state: 'offline',
        route,
        noTall: true,
        act: async (_page, s) => {
          await s.ctx.setOffline(true)
          await sleep(300)
        },
        after: async (_page, s) => {
          await s.ctx.setOffline(false)
          await s.idle()
        },
      })),
      // Biểu đồ đề Writing Task 1 cuộn vào giữa màn (P0 d-en-productive-01: kiểm chữ trục ở 390 và 320)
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
      ...(fx.meta.ielts
        ? [{ mode: 'english', screen: 'ielts-result', route: `/ielts/result/${enc(fx.meta.ielts)}` }]
        : []),
      ...(fx.meta.writing
        ? [{ mode: 'english', screen: 'writing-result', route: `/writing/result/${enc(fx.meta.writing)}` }]
        : []),
      ...(fx.meta.coachReport
        ? [{ mode: 'english', screen: 'coach-report-detail', route: `/coach/reports/${enc(fx.meta.coachReport)}` }]
        : []),
      ...(firstWord
        ? [
            { mode: 'english', screen: 'vocab-word', route: `/vocab/word/${enc(firstWord)}` },
            { mode: 'english', screen: 'vocab-edit', route: `/vocab/edit/${enc(firstWord)}` },
          ]
        : []),
      { mode: 'english', screen: 'ielts-result', state: 'notfound', route: '/ielts/result/khong-co' },
      // Màn làm bài IELTS (PLAN UX 5.6): Listening của đề thi thử (chỉ nghe một lần), Sheet câu hỏi của Reading,
      // lưới câu chia theo Part, hộp Thoát
      {
        mode: 'english',
        screen: 'ielts-listening',
        state: 'mock',
        route: '/ielts/test/listening/lt_test_1?mock=ma1-shot0001',
      },
      {
        mode: 'english',
        screen: 'ielts-reading',
        state: 'questions-sheet',
        route: '/ielts/test/reading/rt_academic_1',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('ielts-questions-sheet').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'english',
        screen: 'ielts-listening',
        state: 'grid',
        route: '/ielts/test/listening/lt_test_1',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('ielts-grid-open').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'english',
        screen: 'ielts-writing',
        state: 'exit',
        route: '/ielts/test/writing/wp_core_ac1_bar_transport_modes',
        noTall: true,
        act: async (page) => {
          await page.getByTestId('focus-exit').click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
    ]
    // Mở lượt luyện OCP: có lượt dở thì "Làm tiếp", không thì "Bắt đầu 10 câu · …"
    const openPractice = async (page) => {
      const resume = page.getByTestId('code-practice-resume')
      if (await resume.count()) await resume.click()
      else await page.getByTestId('code-practice-start').click({ timeout: 5000 })
      await page.waitForURL(/#\/code\/practice\/run/, { timeout: 8000 })
    }
    const codeExtra = [
      ...(fx.meta.ocp ? [{ mode: 'code', screen: 'mock-result', route: `/code/result/${enc(fx.meta.ocp)}` }] : []),
      { mode: 'code', screen: 'mock-result', state: 'notfound', route: '/code/result/khong-co' },
      {
        mode: 'code',
        screen: 'mock-run',
        route: '/code/mock',
        act: async (page, s) => {
          await page.getByRole('button', { name: /Bắt đầu thi thử/ }).click({ timeout: 5000 })
          await page.waitForURL(/#\/code\/mock\/run/, { timeout: 8000 })
          await s.idle()
          const opt = page.locator('main button[aria-pressed]')
          if (await opt.count()) await opt.first().click()
          await sleep(200)
        },
      },
      {
        mode: 'code',
        screen: 'mock-grid-sheet',
        route: '/code/mock/run',
        noTall: true,
        act: async (page) => {
          await page.getByRole('button', { name: 'Danh sách câu' }).click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      {
        mode: 'code',
        screen: 'mock-submit-confirm',
        route: '/code/mock/run',
        noTall: true,
        act: async (page) => {
          await page.getByRole('button', { name: 'Danh sách câu' }).click({ timeout: 5000 })
          await sleep(250)
          await page
            .getByRole('dialog')
            .getByRole('button', { name: /Nộp bài/ })
            .click({ timeout: 5000 })
          await sleep(300)
        },
        after: backdrop,
      },
      // Lượt luyện OCP (PLAN UX 5.2): chế độ tập trung, thanh đáy chung với ISTQB; tổng kết sau khi nộp
      {
        mode: 'code',
        screen: 'practice-run',
        route: '/code/practice',
        act: async (page, s) => {
          await openPractice(page)
          await s.idle()
          await page.locator('main button[aria-pressed]').first().click()
          await sleep(200)
        },
      },
      {
        mode: 'code',
        screen: 'practice-result',
        route: '/code/practice',
        act: async (page, s) => {
          await openPractice(page)
          await s.idle()
          const options = page.locator('main button[aria-pressed]')
          const check = page.getByTestId('exam-check')
          for (let k = 0; k < 4 && !(await check.isEnabled()); k++) await options.nth(k).click()
          await check.click()
          await page.getByTestId('exam-counter').click()
          await sleep(250)
          await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
          await sleep(250)
          await page.getByTestId('code-practice-submit').click({ timeout: 5000 })
          await page.waitForURL(/#\/code\/practice\/result/, { timeout: 8000 })
          await s.idle()
        },
      },
      {
        mode: 'code',
        screen: 'mock-discard-confirm',
        route: '/code/mock',
        noTall: true,
        act: clickText(/Huỷ bài|Hủy bài/),
        after: backdrop,
      },
    ]
    // Biến thể đồng bộ: mất mạng, lỗi máy chủ, có việc chờ gửi (Hôm nay, Cài đặt, một màn ISTQB)
    const SYNC_SCREENS = [
      ['english', 'today', '/'],
      ['shared', 'settings', '/settings'],
      ['istqb', 'home', '/istqb'],
    ]
    const toggleNet = async (s) => {
      await s.ctx.setOffline(true)
      await sleep(150)
      await s.ctx.setOffline(false)
      await sleep(200)
      await s.idle()
    }
    const syncStates = [
      ...SYNC_SCREENS.map(([mode, screen, route]) => ({
        mode,
        screen,
        state: 'offline',
        route,
        noTall: true,
        act: async (_page, s) => {
          await s.ctx.setOffline(true)
          await sleep(300)
        },
        after: async (_page, s) => {
          await s.ctx.setOffline(false)
          await s.idle()
        },
      })),
      ...SYNC_SCREENS.map(([mode, screen, route]) => ({
        mode,
        screen,
        state: 'sync-error',
        route,
        noTall: true,
        act: async (_page, s) => {
          s.cloud.state = 'error'
          await toggleNet(s)
        },
        after: async (_page, s) => {
          s.cloud.state = 'ok'
          await toggleNet(s)
        },
      })),
    ]
    await sh.group(pass, { dataset: 'main', local: running }, [
      ...ROUTES.filter((s) => !(s.mode === 'code' && s.screen === 'mock')),
      ...istqbExtra,
      ...englishExtra,
      ...codeExtra,
      // Trang Thi thử OCP chụp sau khi đã có bài dở (giống đợt rà soát: route /code/mock)
      R('code', 'mock', '/code/mock'),
      ...syncStates,
    ])
    // Có việc chờ gửi: tài khoản chưa lưu giao diện → app tự lưu, lượt đẩy bị treo
    for (const [mode, screen, route] of SYNC_SCREENS)
      await sh.group(pass, { dataset: 'main', local: running, state: 'pending', noAccountUi: true, route }, [
        { mode, screen, state: 'pending', route, noTall: true, act: async (_p, s) => s.idle(2500) },
      ])
    // Đang tải: lần đồng bộ đầu trả lời chậm, chụp ngay
    for (const [mode, screen, route] of SYNC_SCREENS)
      await sh.group(pass, { dataset: 'main', local: running, state: 'slow', route, noIdle: true }, [
        { mode, screen, state: 'loading', noIdle: true, noTall: true, act: () => sleep(700) },
      ])

    // 6) Đề mẫu giả: thẻ đề mẫu, một câu, trang kết quả
    if (fx.sampleRun)
      await sh.group(pass, { dataset: 'sample', local: { [runKey]: JSON.stringify(fx.sampleRun) } }, [
        { mode: 'istqb', screen: 'home-sample', route: '/istqb' },
        { mode: 'istqb', screen: 'practice-sample', route: '/istqb/practice' },
        { mode: 'istqb', screen: 'sample-exam', route: '/istqb/exam' },
      ])
    if (fx.meta.sampleResult)
      await sh.group(pass, { dataset: 'sampleDone' }, [
        { mode: 'istqb', screen: 'sample-result', route: `/istqb/result/${fx.meta.sampleResult}` },
      ])

    // 7) Sách EPUB: nhập file .epub tự dựng qua ô chọn file của trang Đọc
    await sh.group(pass, { dataset: 'main' }, [
      {
        mode: 'english',
        screen: 'reading-books',
        route: '/reading?tab=books',
        act: async (page, s) => {
          const file = await epubFile()
          await page.locator('input[type="file"]').first().setInputFiles(file, { timeout: 5000 })
          const link = page.locator('main a[href*="/reading/book/"]').first()
          await link.waitFor({ timeout: 10_000 })
          s.meta.bookRoute = (await link.getAttribute('href')).replace(/^.*#/, '')
          await s.idle()
        },
      },
      {
        mode: 'english',
        screen: 'reading-book',
        act: async (_page, s) => {
          if (!s.meta.bookRoute) throw new Error('chưa nhập được sách')
          await s.go(s.meta.bookRoute)
        },
      },
      {
        mode: 'english',
        screen: 'reading-book-chapter',
        act: async (_page, s) => {
          if (!s.meta.bookRoute) throw new Error('chưa nhập được sách')
          await s.go(`${s.meta.bookRoute}/0`)
        },
      },
    ])
    console.warn(`[ui:shots:phone] lượt ${pass.theme}-${pass.lang}-fs${pass.fontScale}: ${secs(Date.now() - t)}`)
    sh.save()
  }

  // Màn không dựng được trên điện thoại
  const noRoute = [
    [
      'shared__startup-error',
      'bản điện thoại không có màn lỗi khởi động riêng (lỗi đồng bộ hiện ở dải cảnh báo, đã chụp __sync-error)',
    ],
    [
      'shared__error-boundary',
      'chưa có route chỉ-cho-test làm trang ném lỗi khi render; không thêm route vào web/ ở GĐ0',
    ],
    ['shared__data-recovery', 'DataRecoveryNotice chỉ có ở bản máy tính (SQLite); điện thoại không có'],
    [
      'shared__update-banner',
      'banner bản mới chỉ hiện trong app iOS (isNativeApp) sau khi hỏi máy chủ phát hành; trình duyệt không dựng được',
    ],
    ['english__tutor-chat', 'gia sư trên điện thoại cần AI máy chủ; máy chủ giả không gọi AI'],
  ]
  for (const [s, why] of noRoute) if (!ONLY || ONLY.test(s)) sh.skip(s, why)
}

// File EPUB nhỏ dựng bằng tests/helpers/epub.ts (đóng gói esbuild, không tải gì)
let epubCache = null
async function epubFile() {
  if (epubCache) return epubCache
  const esbuild = require(require.resolve('esbuild', { paths: [ROOT] }))
  const out = path.join(ROOT, 'test-results', 'ui-shots', '.phone-epub.cjs')
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'tests/helpers/epub.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: out,
    logLevel: 'error',
  })
  delete require.cache[out]
  const { makeEpub } = require(out)
  const filler = (i) =>
    `The river was quiet in the morning, and Lan walked along the bank to the old bridge. ${'She watched the boats and listened to the birds. '.repeat(4 + (i % 3))}`
  const buf = makeEpub({
    title: 'River Days',
    author: 'Minh Anh',
    chapters: Array.from({ length: 6 }, (_, i) => ({
      title: `Chapter ${i + 1}`,
      paragraphs: [filler(i), filler(i + 1), filler(i + 2)],
    })),
  })
  epubCache = { name: 'river-days.epub', mimeType: 'application/epub+zip', buffer: buf }
  return epubCache
}

async function main() {
  const started = Date.now()
  server.hookSignals()
  if (!args.includes('--no-build')) {
    const t = Date.now()
    server.buildWeb()
    console.warn(`[ui:shots:phone] build: ${secs(Date.now() - t)}`)
  }
  const fx = await buildFixture({ now: NOW })
  const srv = await server.startPreview()
  let browser = null
  let sh = null
  let code = 0
  try {
    browser = await chromium.launch({ channel: 'msedge' })
    sh = new PhoneShooter(browser, srv.url, fx)
    sh.browserInfo = { name: 'msedge', version: browser.version() }
    const t = Date.now()
    await run(sh)
    console.warn(
      `[ui:shots:phone] chụp: ${secs(Date.now() - t)}, ${sh.shots.length} ảnh, ${sh.skipped.length} bỏ qua → ${OUT}`,
    )
  } catch (e) {
    console.error(e)
    code = 1
  } finally {
    if (sh) {
      await sh.close()
      sh.save({ seconds: Math.round((Date.now() - started) / 1000), shotCount: sh.shots.length })
    }
    if (browser) await browser.close().catch(() => undefined)
    srv.stop()
  }
  const sheet = path.join(ROOT, 'scripts', 'ui_sheet.py')
  if (fs.existsSync(sheet) && fs.existsSync(path.join(OUT, 'manifest.json'))) {
    const s = Date.now()
    const r = spawnSync('python', ['-I', '-X', 'utf8', sheet, OUT], { cwd: ROOT, stdio: 'inherit' })
    console.warn(`[ui:shots:phone] ui_sheet.py: ${secs(Date.now() - s)}${r.status ? ` (lỗi ${r.status})` : ''}`)
    code ||= r.status ?? 1
  }
  console.warn(`[ui:shots:phone] tổng thời gian: ${secs(Date.now() - started)}`)
  process.exit(code)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
