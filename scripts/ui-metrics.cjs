// npm run ui:metrics – in các dòng ở PLAN §1 đo được bằng công cụ (docs/ux-upgrade/PLAN.md, việc 0.4 và 1.8).
// Nguồn: ui_contrast.py, ui_census.py, ui_names_scan.py (--json) và manifest.json của lần chụp mới nhất.
// Cờ: --json, --write-baseline (ghi scripts/ui_metrics_baseline.json), --check (thoát 1 khi số đếm chỉ cho giảm vượt mốc
//     hoặc số chặn cứng của HARD_ZERO khác 0),
//     --desktop <thư mục ảnh>, --phone <thư mục ảnh>. Dòng "kiểm tay" không in (ghi ở PROGRESS.md).
'use strict'
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const BASELINE = path.join(__dirname, 'ui_metrics_baseline.json')
const NO_SHOTS = 'chưa có ảnh'
const PV = { desktop: 'máy tính', phone: 'điện thoại' }

// Chặn cứng (PLAN việc 1.8): số đếm phải bằng 0 kể từ phần đã làm xong việc đó, dù mốc ghi gì.
// Mỗi phần phát hành đổi HARD_PHASE sang phần vừa xong; số của phần sau chỉ chạy theo mốc (không vượt).
// Nút và thẻ tự dựng (rawButton, rawCard) không bao giờ chặn cứng: chỉ không được tăng (ExamKit được miễn).
const PHASES = ['GĐ1a', 'GĐ1b', 'GĐ1c', 'GĐ2', 'GĐ3', 'GĐ4', 'GĐ5', 'GĐ6']
const HARD_PHASE = 'GĐ5'
const HARD_ZERO = {
  'census.desktop.arbTextUnder12': 'GĐ1a',
  'census.phone.arbTextUnder12': 'GĐ1a',
  'contrast.textFails': 'GĐ1a',
  'contrast.controlBorderFails': 'GĐ1a',
  'contrast.chartFails': 'GĐ1a',
  'census.desktop.textWhiteOnAccent': 'GĐ1a',
  'census.phone.textWhiteOnAccent': 'GĐ1a',
  'census.phone.cardOverride': 'GĐ1b',
  'census.phone.bottomBar': 'GĐ1b',
  'census.phone.backdropBlur': 'GĐ1b',
  'census.desktop.cardOverride': 'GĐ1c',
  'census.desktop.backdropBlur': 'GĐ1c',
  'census.phone.scrollTo': 'GĐ1c',
  'census.desktop.hex': 'GĐ6',
  'census.phone.hex': 'GĐ6',
  // GĐ6 việc 6.1: cỡ chữ chỉ theo vai trò (styles.css đặt --text-*: initial), chỉ tên bo góc theo vai trò
  'census.desktop.twText': 'GĐ6',
  'census.phone.twText': 'GĐ6',
  'census.desktop.arbText': 'GĐ6',
  'census.phone.arbText': 'GĐ6',
  'census.desktop.oldRadius': 'GĐ6',
  'census.phone.oldRadius': 'GĐ6',
}
const hardActive = (k) => k in HARD_ZERO && PHASES.indexOf(HARD_ZERO[k]) <= PHASES.indexOf(HARD_PHASE)

function parseArgs(argv) {
  const a = { json: false, writeBaseline: false, resetBaseline: false, check: false, desktop: null, phone: null }
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i]
    if (v === '--json') a.json = true
    else if (v === '--write-baseline') a.writeBaseline = true
    else if (v === '--reset-baseline') a.writeBaseline = a.resetBaseline = true
    else if (v === '--check') a.check = true
    else if (v === '--desktop') a.desktop = argv[++i]
    else if (v === '--phone') a.phone = argv[++i]
    else if (v === '-h' || v === '--help') {
      console.log(
        'node scripts/ui-metrics.cjs [--json] [--write-baseline] [--reset-baseline] [--check] [--desktop <dir>] [--phone <dir>]',
      )
      process.exit(0)
    } else {
      console.error(`Cờ không rõ: ${v}`)
      process.exit(2)
    }
  }
  a.desktop = path.resolve(ROOT, a.desktop || 'test-results/ui-shots/current/desktop')
  a.phone = path.resolve(ROOT, a.phone || 'test-results/ui-shots/current/phone')
  return a
}

// Chạy một script python với --json; lỗi thì trả { error }
function py(script) {
  const exe = process.env.PYTHON || 'python'
  const r = spawnSync(exe, ['-I', '-X', 'utf8', path.join(__dirname, script), '--json'], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  })
  if (r.error || r.status !== 0)
    return { error: (r.error && r.error.message) || (r.stderr || '').trim().split('\n').pop() }
  try {
    return JSON.parse(r.stdout)
  } catch (e) {
    return { error: `JSON hỏng: ${e.message}` }
  }
}

function readManifest(dir) {
  const p = path.join(dir, 'manifest.json')
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    return null
  }
}

// ---------- số từ ảnh (layoutProbe) ----------
const wh = (s) => {
  const m = /^(\d+)x(\d+)/.exec(String(s.size || ''))
  return m ? [Number(m[1]), Number(m[2])] : [0, 0]
}
const screenOf = (s) => s.screen || s.name
const isTall = (s) => Boolean(s.tall) || /-tall/.test(s.file || '')

// Mỗi (chế độ, màn, trạng thái, giao diện, cỡ) lấy một ảnh có probe, ưu tiên ảnh màn đầu (không tall)
function uniqueShots(man, filter) {
  const map = new Map()
  for (const s of man.shots || []) {
    // chỉ đo giao diện tiếng Việt (bộ tiếng Anh là bộ mở rộng)
    // bỏ ảnh cỡ chữ 0,9/1,3 của điện thoại (bộ mở rộng, trùng khóa với ảnh cỡ chữ thường)
    if (s.fontScale && s.fontScale !== 1) continue
    if (!s.file || !s.probe || s.probe.error || (s.lang && s.lang !== 'vi') || !filter(s)) continue
    const k = [s.mode, screenOf(s), s.state || '', s.theme, s.size].join('|')
    const old = map.get(k)
    if (!old || (isTall(old) && !isTall(s))) map.set(k, s)
  }
  return [...map.values()]
}

const HOME = { english: ['today', 'home', 'dashboard'], istqb: ['home'], code: ['home'] }
const LIBRARIES = {
  desktop: ['listening', 'reading', 'cinema', 'stories', 'voa', 'grammar', 'speaking', 'writing', 'vocabulary'],
  phone: ['listening', 'reading', 'stories', 'voa', 'grammar', 'speaking', 'writing', 'vocab'],
}
// Màn làm bài (tên màn của hai harness): ISTQB, OCP, bài tập Java, IELTS
const EXAM_RE =
  /^(exam|sample-exam|exam-adaptive-q\d+|mock|cert-mock|cert-practice|exercise|course-exercise|ielts-(mock|listening|reading|writing|speaking))$/
const SIZES = { desktopFirst: ['1024x680'], phoneFirst: ['390x844', '320x568'] }

function harness(plat, man) {
  if (!man) return null
  const out = {}
  const sizesFirst = plat === 'desktop' ? SIZES.desktopFirst : SIZES.phoneFirst
  const plain = (s) => !s.state && !isTall(s)

  // Trang đầu: đúng một nút chính, nằm trong màn đầu
  out.home = []
  for (const [mode, names] of Object.entries(HOME)) {
    const shots = uniqueShots(man, (s) => s.mode === mode && plain(s) && sizesFirst.includes(s.size))
    const name = names.find((n) => shots.some((s) => screenOf(s) === n))
    if (!name) {
      out.home.push({ mode, ok: null, detail: 'không có ảnh' })
      continue
    }
    const det = shots
      .filter((s) => screenOf(s) === name)
      .map((s) => {
        const [, h] = wh(s)
        const fp = s.probe.firstPrimary
        const inView = fp ? fp.y + fp.h <= h : false
        return {
          size: s.size,
          theme: s.theme,
          n: s.probe.primaryButtons,
          y: fp ? Math.round(fp.y) : null,
          ok: s.probe.primaryButtons === 1 && inView,
        }
      })
    out.home.push({ mode, screen: name, ok: det.every((d) => d.ok), detail: det })
  }

  // Thư viện: thẻ đầu trong màn đầu
  const libSize = plat === 'desktop' ? '1024x680' : '390x844'
  out.libraries = uniqueShots(
    man,
    (s) => s.mode === 'english' && plain(s) && s.size === libSize && LIBRARIES[plat].includes(screenOf(s)),
  ).map((s) => {
    const fc = s.probe.firstCard
    return { screen: screenOf(s), theme: s.theme, y: fc ? Math.round(fc.y) : null, ok: Boolean(fc) && fc.y < wh(s)[1] }
  })

  // Màn làm bài: tỉ lệ khung app
  out.focus = uniqueShots(man, (s) => plain(s) && s.theme === 'dark' && EXAM_RE.test(screenOf(s) || '')).map((s) => ({
    shot: `${s.mode}/${screenOf(s)}@${s.size}`,
    chromeRatio: s.probe.chromeRatio,
  }))

  // Thanh bên Tiếng Anh ở 1024×680 (máy tính)
  if (plat === 'desktop') {
    const sb = uniqueShots(man, (s) => s.mode === 'english' && s.size === '1024x680' && !isTall(s))
    out.sidebar = { shots: sb.length, overflow: sb.filter((s) => s.probe.sidebarOverflow).map((s) => screenOf(s)) }
  }

  // Chữ dưới 12px: máy tính tối 1280×800 và 1024×680; điện thoại tối 390×844
  const stSizes = plat === 'desktop' ? ['1280x800', '1024x680'] : ['390x844']
  const st = uniqueShots(man, (s) => s.theme === 'dark' && stSizes.includes(s.size))
  out.smallText = {
    elements: st.reduce((n, s) => n + ((s.probe.smallText && s.probe.smallText.count) || 0), 0),
    pages: st.filter((s) => s.probe.smallText && s.probe.smallText.count > 0).length,
    // nhãn thanh tab dưới (ngoại lệ được phép), không tính vào elements
    tabBar: st.reduce((n, s) => n + ((s.probe.smallText && s.probe.smallText.tabBar) || 0), 0),
    total: st.length,
  }
  if (plat === 'phone') {
    const tg = uniqueShots(man, (s) => s.theme === 'dark' && s.size === '390x844')
    out.smallTargets = {
      controls: tg.reduce((n, s) => n + ((s.probe.smallTargets && s.probe.smallTargets.count) || 0), 0),
      pages: tg.filter((s) => s.probe.smallTargets && s.probe.smallTargets.count > 0).length,
      total: tg.length,
    }
  }
  // Nút của thư viện gãy dòng (probe từ việc 1.8; bộ ảnh cũ chưa có số này)
  const wl = uniqueShots(man, (s) => typeof s.probe.wrappedLibButtons === 'number')
  out.wrappedLib = wl.length
    ? {
        count: wl.reduce((n, s) => n + s.probe.wrappedLibButtons, 0),
        shots: wl.filter((s) => s.probe.wrappedLibButtons > 0).map((s) => `${s.mode}/${screenOf(s)}@${s.size}`),
        total: wl.length,
      }
    : null
  const hv = uniqueShots(man, () => true)
  out.hOverflow = {
    shots: hv.filter((s) => s.probe.hOverflow).map((s) => `${s.mode}/${screenOf(s)}@${s.size}`),
    total: hv.length,
  }
  out.app = man.app || {}
  out.browser = man.browser || {}
  return out
}

// ---------- gom số ----------
function collect(args) {
  const contrast = py('ui_contrast.py')
  const census = py('ui_census.py')
  const names = py('ui_names_scan.py')
  const shots = {
    desktop: harness('desktop', readManifest(args.desktop)),
    phone: harness('phone', readManifest(args.phone)),
  }

  // Số đếm chỉ cho giảm (ratchet): vượt mốc là lỗi khi --check
  const ratchet = {}
  if (!contrast.error) {
    ratchet['contrast.textFails'] = contrast.summary.textFails
    ratchet['contrast.controlBorderFails'] = contrast.summary.controlBorderFails
    ratchet['contrast.chartFails'] = contrast.summary.chartFails ?? 0
  }
  if (!census.error) {
    for (const plat of ['desktop', 'phone']) {
      for (const [k, v] of Object.entries(census[plat].counters)) {
        if (k === 'errorState') continue
        if (plat === 'desktop' && k === 'scrollTo') continue
        ratchet[`census.${plat}.${k}`] = v.outside
      }
    }
  }
  if (!names.error) ratchet['names.outside'] = names.outside

  // Số chỉ báo cáo: phụ thuộc bộ ảnh, không làm --check đỏ
  const report = {}
  for (const plat of ['desktop', 'phone']) {
    const h = shots[plat]
    if (!h) continue
    report[`shots.${plat}.homeOk`] = h.home.filter((x) => x.ok).length
    report[`shots.${plat}.libraryOk`] = h.libraries.filter((x) => x.ok).length
    report[`shots.${plat}.smallTextElements`] = h.smallText.elements
    report[`shots.${plat}.smallTextPages`] = h.smallText.pages
    report[`shots.${plat}.hOverflow`] = h.hOverflow.shots.length
    if (h.wrappedLib) report[`shots.${plat}.wrappedLibButtons`] = h.wrappedLib.count
    if (h.sidebar) report[`shots.${plat}.sidebarOverflow`] = h.sidebar.overflow.length
    if (h.smallTargets) report[`shots.${plat}.smallTargets`] = h.smallTargets.controls
  }
  return { contrast, census, names, shots, ratchet, report }
}

// ---------- in ----------
function rows(d) {
  const r = []
  const c = d.census
  const both = (k) =>
    c.error
      ? `lỗi: ${c.error}`
      : `máy tính ${c.desktop.counters[k].outside} (thô ${c.desktop.counters[k].raw}) · điện thoại ${c.phone.counters[k].outside} (thô ${c.phone.counters[k].raw})`
  const shot = (plat, f) => (d.shots[plat] ? f(d.shots[plat]) : `${PV[plat]} ${NO_SHOTS}`)

  r.push([
    'Trang đầu có đúng một nút chính trong màn đầu',
    ['desktop', 'phone']
      .map((p) =>
        shot(p, (h) => {
          const ok = h.home.filter((x) => x.ok).length
          const bad = h.home
            .filter((x) => !x.ok)
            .map(
              (x) =>
                `${x.mode}: ${Array.isArray(x.detail) ? x.detail.map((t) => `${t.size} ${t.n} nút${t.y != null ? ` y=${t.y}` : ''}`).join(', ') : x.detail}`,
            )
          return `${PV[p]} ${ok}/3` + (bad.length ? ` (${bad.join('; ')})` : '')
        }),
      )
      .join(' · '),
    '6/6',
  ])
  r.push([
    'Thư viện: thẻ đầu trong màn đầu',
    ['desktop', 'phone']
      .map((p) =>
        shot(p, (h) => {
          const bad = h.libraries
            .filter((x) => !x.ok)
            .map((x) => `${x.screen}${x.y != null ? ` y=${x.y}` : ' không thấy thẻ'}`)
          return (
            `${PV[p]} ${h.libraries.length - bad.length}/${h.libraries.length}` +
            (bad.length ? ` (${bad.join(', ')})` : '')
          )
        }),
      )
      .join(' · '),
    'mọi thư viện',
  ])
  r.push([
    'Màn làm bài: tỉ lệ khung app',
    ['desktop', 'phone']
      .map((p) =>
        shot(
          p,
          (h) =>
            `${PV[p]} ` +
            (h.focus
              .map((x) => `${x.shot} ${x.chromeRatio != null ? Number(x.chromeRatio).toFixed(2) : '?'}`)
              .join(', ') || 'không có màn làm bài'),
        ),
      )
      .join(' · '),
    'chế độ tập trung (kèm kiểm tay)',
  ])
  r.push([
    'Thanh bên Tiếng Anh vừa 1024×680',
    shot('desktop', (h) =>
      h.sidebar.shots
        ? h.sidebar.overflow.length
          ? `tràn ở ${h.sidebar.overflow.length}/${h.sidebar.shots} màn`
          : `vừa (${h.sidebar.shots} màn)`
        : 'không có ảnh 1024×680',
    ),
    'vừa, không cuộn',
  ])
  const ct = d.contrast
  r.push([
    'Chữ đạt tương phản 4,5:1 (danh sách §4.1)',
    ct.error ? `lỗi: ${ct.error}` : `${ct.summary.textFails}/${ct.summary.textPairs} cặp chưa đạt`,
    '0',
  ])
  r.push([
    'Viền control đạt 3:1',
    ct.error
      ? `lỗi: ${ct.error}`
      : `${ct.summary.controlBorderFails}/${ct.summary.controlBorderPairs} cặp chưa đạt (${(ct.summary.controlBorderRange || []).join('–')})`,
    '0',
  ])
  r.push([
    'Màu dữ liệu biểu đồ đạt 3:1',
    ct.error ? `lỗi: ${ct.error}` : `${ct.summary.chartFails ?? 0}/${ct.summary.chartPairs ?? 0} cặp chưa đạt`,
    '0',
  ])
  r.push([
    'Chữ nhỏ hơn 12px đang hiển thị',
    ['desktop', 'phone']
      .map((p) =>
        shot(
          p,
          (h) =>
            `${PV[p]} ${h.smallText.elements} phần tử trên ${h.smallText.pages}/${h.smallText.total} trang` +
            (h.smallText.tabBar ? ` (+${h.smallText.tabBar} nhãn thanh tab, được phép)` : ''),
        ),
      )
      .join(' · '),
    '0 (trừ nhãn thanh tab điện thoại)',
  ])
  r.push([
    'Cỡ chữ tùy ý trong mã',
    both('arbText') +
      (c.error
        ? ''
        : ` · dưới 12px: ${c.desktop.counters.arbTextUnder12.outside}/${c.phone.counters.arbTextUnder12.outside}`),
    '0 ngoài danh sách',
  ])
  r.push(['Cỡ Tailwind mặc định chưa có vai trò', both('twText'), '0'])
  r.push([
    'Vùng bấm điện thoại nhỏ hơn 44px',
    shot(
      'phone',
      (h) => `${h.smallTargets.controls} control trên ${h.smallTargets.pages}/${h.smallTargets.total} trang`,
    ),
    '0 với nút chính; < 5% tổng',
  ])
  r.push([
    'Nút của thư viện gãy dòng (data-variant)',
    ['desktop', 'phone']
      .map((p) =>
        shot(p, (h) =>
          h.wrappedLib
            ? `${PV[p]} ${h.wrappedLib.count} nút trên ${h.wrappedLib.shots.length}/${h.wrappedLib.total} ảnh` +
              (h.wrappedLib.shots.length ? ` (${h.wrappedLib.shots.slice(0, 6).join(', ')})` : '')
            : `${PV[p]} bộ ảnh chưa có số này`,
        ),
      )
      .join(' · '),
    '0',
  ])
  r.push(['Thanh nút đáy tự dựng', both('bottomBar'), '0'])
  r.push(['Kính mờ (backdrop-blur)', both('backdropBlur'), '0'])
  r.push(['Card mang class p-/py-/bg-/border-', both('cardOverride'), '0 từ cuối GĐ1'])
  r.push([
    'window.scrollTo trên điện thoại',
    c.error ? `lỗi: ${c.error}` : `${c.phone.counters.scrollTo.outside}`,
    '0 từ cuối GĐ1',
  ])
  r.push(['Tên bo góc cũ', both('oldRadius'), '0'])
  r.push(['Nút tự dựng (<button> thô) – không được tăng', both('rawButton'), 'chỉ báo cáo'])
  r.push(['Thẻ tự dựng – không được tăng', both('rawCard'), 'chỉ báo cáo'])
  r.push([
    'Mã màu hex',
    both('hex') +
      (c.error
        ? ''
        : ` · text-white ${c.desktop.counters.textWhite.outside}/${c.phone.counters.textWhite.outside} (trên nền nhấn ${c.desktop.counters.textWhiteOnAccent.outside}/${c.phone.counters.textWhiteOnAccent.outside}) · bg-white ${c.desktop.counters.bgWhite.outside}/${c.phone.counters.bgWhite.outside}`),
    '0 ngoài danh sách',
  ])
  r.push(['Màn lỗi tự dựng', both('errorScreen'), '0'])
  r.push([
    'Trạng thái lỗi điện thoại dùng ErrorState',
    c.error
      ? `lỗi: ${c.error}`
      : `ErrorState ${c.phone.counters.errorState.raw} chỗ · lỗi tự hiển thị ${c.phone.counters.errorScreen.outside}`,
    'mọi màn tải dữ liệu',
  ])
  const n = d.names
  r.push([
    'Một khái niệm một tên (bảng 4.7)',
    n.error ? `lỗi: ${n.error}` : `${n.outside} chỗ ngoài danh sách cho phép (${Object.keys(n.byFile).length} file)`,
    '0',
  ])
  r.push([
    'Tràn ngang',
    ['desktop', 'phone']
      .map((p) =>
        shot(
          p,
          (h) =>
            `${PV[p]} ${h.hOverflow.shots.length}/${h.hOverflow.total}` +
            (h.hOverflow.shots.length ? ` (${h.hOverflow.shots.slice(0, 6).join(', ')})` : ''),
        ),
      )
      .join(' · '),
    '0',
  ])
  return r
}

function main() {
  const args = parseArgs(process.argv.slice(2))
  const d = collect(args)
  const table = rows(d)
  let failed = []
  let base = null
  if (args.check) {
    if (!fs.existsSync(BASELINE)) {
      console.error(`Chưa có mốc ${path.relative(ROOT, BASELINE)}; chạy --write-baseline trước (việc 0.5).`)
      process.exit(1)
    }
    base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'))
    for (const [k, v] of Object.entries(d.ratchet)) {
      const b = base.ratchet && base.ratchet[k]
      if (hardActive(k) && v > 0) failed.push({ key: k, baseline: 0, now: v, hard: HARD_ZERO[k] })
      else if (typeof b === 'number' && v > b) failed.push({ key: k, baseline: b, now: v })
    }
    // Số chặn cứng phải có trong lượt đo (python lỗi hay bộ đếm bị đổi tên cũng là lỗi)
    for (const k of Object.keys(HARD_ZERO))
      if (hardActive(k) && !(k in d.ratchet) && !(k in (base.ratchet || {})))
        failed.push({ key: k, baseline: 0, now: 'thiếu', hard: HARD_ZERO[k] })
    // Số đếm có trong mốc mà lượt này không đo được cũng là lỗi
    for (const k of Object.keys(base.ratchet || {}))
      if (!(k in d.ratchet)) failed.push({ key: k, baseline: base.ratchet[k], now: 'thiếu' })
  }
  if (args.writeBaseline) {
    const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim()
    const out = {
      _doc: 'Mốc chỉ cho giảm của npm run ui:metrics -- --check (PLAN việc 1.8). ratchet: vượt là lỗi; report: chỉ ghi lại, không kiểm.',
      generatedAt: new Date().toISOString(),
      sha,
      ratchet: d.ratchet,
      report: d.report,
    }
    // Chỉ cho giảm: giữ min(cũ, mới) từng số, trừ khi --reset-baseline
    if (!args.resetBaseline && fs.existsSync(BASELINE)) {
      const old = JSON.parse(fs.readFileSync(BASELINE, 'utf8')).ratchet || {}
      const merged = { ...old }
      for (const [k, v] of Object.entries(d.ratchet)) merged[k] = typeof old[k] === 'number' ? Math.min(old[k], v) : v
      out.ratchet = merged
    }
    fs.writeFileSync(BASELINE, JSON.stringify(out, null, 1) + '\n')
  }
  if (args.json) {
    console.log(
      JSON.stringify(
        {
          rows: table.map(([label, now, target]) => ({ label, now, target })),
          ratchet: d.ratchet,
          report: d.report,
          hardZero: Object.fromEntries(
            Object.entries(HARD_ZERO).map(([k, from]) => [k, { from, active: hardActive(k), now: d.ratchet[k] }]),
          ),
          failed,
        },
        null,
        1,
      ),
    )
  } else {
    const appOf = (p) => (d.shots[p] ? `${d.shots[p].app.version || '?'} sha ${d.shots[p].app.sha || '?'}` : NO_SHOTS)
    console.log(`Ảnh máy tính: ${appOf('desktop')} · ảnh điện thoại: ${appOf('phone')}\n`)
    for (const [label, now, target] of table) console.log(`- ${label}\n    hiện tại: ${now}\n    mục tiêu: ${target}`)
    console.log('\n(Truy cập: đo bằng routes.spec.ts và tests/phone. Dòng "kiểm tay" ghi ở PROGRESS.md.)')
    if (args.writeBaseline)
      console.log(`Đã ghi mốc ${path.relative(ROOT, BASELINE)} (${Object.keys(d.ratchet).length} số đếm).`)
    const active = Object.keys(HARD_ZERO).filter(hardActive)
    console.log(
      `\nChặn cứng bằng 0 (tới ${HARD_PHASE}): ` +
        active.map((k) => `${k} = ${k in d.ratchet ? d.ratchet[k] : '?'}`).join(', '),
    )
    if (args.check) {
      if (failed.length) {
        console.log(`\nVƯỢT MỐC (${failed.length}):`)
        for (const f of failed)
          console.log(`  ${f.key}: ${f.hard ? `phải bằng 0 từ ${f.hard}` : f.baseline} → ${f.now}`)
      } else
        console.log(
          `\nKiểm mốc: không số đếm nào vượt (${Object.keys(base.ratchet || {}).length} số, ${active.length} số chặn cứng bằng 0).`,
        )
    }
  }
  const pyErr = ['contrast', 'census', 'names'].filter((k) => d[k].error)
  if (pyErr.length) console.error(`Lỗi chạy python: ${pyErr.join(', ')}`)
  if (failed.length || (args.check && pyErr.length)) process.exit(1)
}

main()
