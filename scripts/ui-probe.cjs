// Số đo bố cục dùng chung cho harness chụp máy tính và điện thoại (PLAN UX 0.1, 0.4).
// PROBE_SOURCE là mã của một hàm chạy trong trang: page.evaluate(`(${PROBE_SOURCE})()`).
// MASK_SELECTORS: vùng đổi theo giờ (đồng hồ, ngày, chuỗi ngày) che đi khi chụp.

const MASK_SELECTORS = [
  '[data-mask]',
  'time',
  '[data-testid="istqb-timer"]',
  '[data-testid="cert-timer"]',
  '[data-testid="ielts-timer"]',
  '[data-testid="writing-timer"]',
  '[data-testid="reading-timer"]',
  '[data-testid="chapter-timer"]',
  '[data-testid="game-streak"]',
  '[data-testid="book-stats-streak"]',
  '[data-testid="book-reminder-time"]',
  '[role="timer"]',
  // Video, audio gốc đang tải hay đã tải (khung đầu, "0:00 / 0:00") tùy lúc; che cả khung
  'video',
  'audio',
  // Thanh cuộn của Monaco hiện rồi mờ dần theo thời gian
  '.monaco-editor .scrollbar',
  // Ô "Mở ứng dụng" của Huấn luyện AI: đếm phút mở app thật trong lượt chụp
  '[data-testid="coach-kpis"] > :nth-child(4)',
]

// Hàm chạy trong trình duyệt; giữ thuần JS (không TypeScript) vì được chuyển thành chuỗi
function probe() {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const main = document.getElementById('main-scroll')
  const root = main || document.body
  const visible = (el) => {
    if (!el || !el.getClientRects || el.getClientRects().length === 0) return false
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) return false
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0
  }
  const box = (el) => {
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
  }
  const label = (el) =>
    ((el.getAttribute && el.getAttribute('aria-label')) || el.textContent || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 40)
  const cls = (el) =>
    typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || ''

  // Nút chính: data-variant=primary nếu app đã có, không thì nhận theo class
  const variantPrimary = [...document.querySelectorAll('[data-variant="primary"]')]
  const primaries = (
    variantPrimary.length
      ? variantPrimary
      : [...document.querySelectorAll('button, a[href], [role="button"]')].filter((el) => {
          const c = cls(el)
          return /(^|\s)bg-accent(\s|$)/.test(c) && /(text-accent-ink|text-on-accent|text-white)/.test(c)
        })
  ).filter(visible)
  const firstPrimary = primaries.length ? box(primaries[0]) : null

  // Thẻ: Card thư viện (data-card), hoặc bo góc + viền + nền surface/layer; đủ lớn
  const cards = [...root.querySelectorAll('div, section, article, a, button')].filter((el) => {
    const c = cls(el)
    // Card của thư viện có data-card (kể cả thẻ có tone, nền không còn là surface); còn lại nhận theo tập class
    const lib = el.hasAttribute('data-card')
    if (!lib && (!/rounded-/.test(c) || !/(^|\s)border(\s|$|-line)/.test(c) || !/(bg-surface|bg-layer)/.test(c)))
      return false
    if (!visible(el)) return false
    const r = el.getBoundingClientRect()
    return r.width * r.height >= 4000
  })
  const firstCard = cards.length ? { x: box(cards[0]).x, y: box(cards[0]).y } : null

  // Thanh bên tràn (cần cuộn)
  const aside = document.querySelector('aside')
  let sidebarOverflow = false
  if (aside) {
    for (const el of [aside, ...aside.querySelectorAll('*')]) {
      if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll|hidden)/.test(getComputedStyle(el).overflowY)) {
        sidebarOverflow = true
        break
      }
    }
  }

  // Tỉ lệ diện tích khung app (ngoài vùng nội dung) trên cửa sổ
  // Điện thoại không có #main-scroll: vùng nội dung là <main>
  let chromeRatio = 0
  const frame = main || document.querySelector('main')
  if (frame) {
    const r = frame.getBoundingClientRect()
    const inner =
      Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0)) *
      Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0))
    chromeRatio = Math.round((1 - inner / (vw * vh)) * 1000) / 1000
  }

  // Vùng cuộn lồng trong vùng nội dung
  let nestedScrollers = 0
  for (const el of root.querySelectorAll('*')) {
    if (el === main) continue
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1 && visible(el)) nestedScrollers++
  }

  // Nút gãy dòng: chữ trong nút nằm trên hơn một dòng. wrappedLibButtons chỉ đếm nút của thư viện (Button render
  // data-variant từ việc 1.2), vì wrappedButtons tính cả thẻ bấm được có tiêu đề và mô tả.
  let wrappedButtons = 0
  let wrappedLibButtons = 0
  for (const el of document.querySelectorAll('button, [role="button"], a[href]')) {
    if (!visible(el) || !(el.textContent || '').trim()) continue
    const range = document.createRange()
    const tops = new Set()
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    let n
    while ((n = walker.nextNode())) {
      if (!n.textContent.trim()) continue
      range.selectNodeContents(n)
      for (const r of range.getClientRects()) if (r.width > 1) tops.add(Math.round(r.top / 4))
    }
    if (tops.size > 1 && el.hasAttribute('data-variant')) wrappedLibButtons++
    if (tops.size > 1 && el.tagName !== 'A') wrappedButtons++
    else if (tops.size > 1 && /(^|\s)(inline-flex|flex)(\s|$)/.test(cls(el)) && el.getBoundingClientRect().height < 64)
      wrappedButtons++
  }

  // Số hàng của mỗi thanh tab
  const tabRows = []
  for (const list of document.querySelectorAll('[role="tablist"]')) {
    if (!visible(list)) continue
    const tabs = [...list.querySelectorAll('[role="tab"], button')].filter(visible)
    tabRows.push(new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top / 4))).size)
  }

  // Chênh chiều cao ô số liệu cùng hàng (StatTile: thẻ có số font-display text-2xl)
  let statTileHeightDelta = 0
  const tiles = [...root.querySelectorAll('.font-display.text-2xl')]
    .map((v) => v.parentElement)
    .filter((t) => t && visible(t) && /rounded-/.test(cls(t)))
  const rows = new Map()
  const parents = new Map()
  for (const t of tiles) {
    const r = t.getBoundingClientRect()
    if (!parents.has(t.parentElement)) parents.set(t.parentElement, parents.size)
    const key = `${parents.get(t.parentElement)}:${Math.round(r.top / 4)}`
    rows.set(key, [...(rows.get(key) || []), r.height])
  }
  for (const hs of rows.values())
    if (hs.length > 1)
      statTileHeightDelta = Math.max(statTileHeightDelta, Math.round(Math.max(...hs) - Math.min(...hs)))

  // Lề trái tiêu đề trang so với cột nội dung: khối rộng (>=200px) ngoài cùng bên trái nằm dưới tiêu đề
  // (không có thì mép vùng nội dung)
  let titleLeftOffset = null
  const h1 = [...root.querySelectorAll('h1')].find(visible)
  if (h1) {
    const hr = h1.getBoundingClientRect()
    const below = [...root.querySelectorAll('div, section, nav, form, ul')].filter((el) => {
      if (el.contains(h1)) return false
      const r = el.getBoundingClientRect()
      return r.width >= 200 && r.top >= hr.bottom && visible(el)
    })
    const lefts = below.map((el) => el.getBoundingClientRect().left)
    const left = lefts.length ? Math.min(...lefts) : root.getBoundingClientRect().left
    titleLeftOffset = Math.round(h1.getBoundingClientRect().left - left)
  }

  // Cỡ chữ hiển thị thật trên toàn trang (gồm portal); chữ SVG nhân với tỉ lệ thu phóng
  const fontSizes = {}
  const small = []
  let tabBarSmall = 0
  const seen = new Set()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node
  while ((node = walker.nextNode())) {
    const text = (node.textContent || '').trim()
    if (!text) continue
    const el = node.parentElement
    if (!el || seen.has(el)) continue
    seen.add(el)
    if (/^(SCRIPT|STYLE|NOSCRIPT|TITLE)$/.test(el.tagName)) continue
    if (!visible(el)) continue
    let size = parseFloat(getComputedStyle(el).fontSize) || 0
    if (el instanceof SVGElement && el.getScreenCTM) {
      const m = el.getScreenCTM()
      // Tỉ lệ thật của trục x (đúng cả khi chữ bị xoay: |a| chỉ đúng khi không xoay)
      if (m) size = size * Math.hypot(m.a, m.b)
    }
    const px = Math.round(size * 2) / 2
    fontSizes[px] = (fontSizes[px] || 0) + 1
    if (px < 12) {
      // Nhãn thanh tab dưới của điện thoại (11px theo iOS) là ngoại lệ được phép: đếm riêng
      const nav = el.closest('nav')
      const nr = nav && nav.getBoundingClientRect()
      if (nr && nr.bottom >= vh - 2 && nr.top > vh / 2) tabBarSmall++
      else small.push({ text: text.slice(0, 40), px, tag: el.tagName.toLowerCase() })
    }
  }

  // Vùng bấm thật: nút mở của thẻ (StretchedButton, PLAN UX 6.2) phủ cả thẻ bằng lớp ::after tuyệt đối,
  // nên vùng bấm là khung cha gần nhất có position chứ không phải dòng chữ của nút
  const hitRect = (el) => {
    const after = getComputedStyle(el, '::after')
    if (after.position === 'absolute' && after.content !== 'none' && after.content !== 'normal') {
      let p = el.parentElement
      while (p && getComputedStyle(p).position === 'static') p = p.parentElement
      if (p) return p.getBoundingClientRect()
    }
    return el.getBoundingClientRect()
  }
  // Vùng chạm nhỏ hơn 44px (chỉ dùng cho điện thoại, vẫn tính ở mọi nền tảng)
  const targets = [
    ...document.querySelectorAll(
      'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"]',
    ),
  ]
    .filter(visible)
    .map((el) => ({ el, r: hitRect(el) }))
    .filter(({ r }) => r.width < 44 || r.height < 44)

  const hOverflow =
    (main ? main.scrollWidth > main.clientWidth + 1 : false) ||
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1

  // Chữ bị cắt (PLAN UX 6.5): phần tử có chữ trực tiếp mà nội dung rộng/cao hơn khung và khung không cho tràn
  // (truncate, line-clamp, overflow hidden); và chữ lọt ra ngoài mép cửa sổ (không nằm trong vùng cuộn ngang)
  const clipped = []
  const offscreen = []
  const hScrollAncestor = (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX
      if (ox === 'auto' || ox === 'scroll') return true
    }
    return false
  }
  // Thanh bên thu gọn (≤ 900px) giấu nhãn bằng overflow: không tính
  const railAside = aside && aside.getBoundingClientRect().width < 100 ? aside : null
  for (const el of document.body.querySelectorAll('*')) {
    if (railAside && railAside.contains(el)) continue
    if (/^(SCRIPT|STYLE|NOSCRIPT|svg|path)$/i.test(el.tagName)) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own || !visible(el)) continue
    const cs = getComputedStyle(el)
    // Chữ chỉ cho trình đọc màn hình (sr-only: clip, khung 1px) không phải chữ bị cắt
    if (cs.clip !== 'auto' || cs.clipPath !== 'none' || el.getBoundingClientRect().width <= 1) continue
    const cutX = cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1
    const cutY =
      cs.overflowY !== 'visible' &&
      cs.overflowY !== 'auto' &&
      cs.overflowY !== 'scroll' &&
      el.scrollHeight > el.clientHeight + 2
    if ((cutX || cutY) && el.closest('[data-mask]') === null)
      clipped.push({ text: label(el), tag: el.tagName.toLowerCase() })
    const r = el.getBoundingClientRect()
    if ((r.right > vw + 1 || r.left < -1) && !hScrollAncestor(el))
      offscreen.push({ text: label(el), x: Math.round(r.x), w: Math.round(r.width) })
  }

  return {
    primaryButtons: primaries.length,
    firstPrimary,
    firstCard,
    sidebarOverflow,
    chromeRatio,
    nestedScrollers,
    wrappedButtons,
    wrappedLibButtons,
    tabRows,
    statTileHeightDelta,
    titleLeftOffset,
    smallText: { count: small.length, tabBar: tabBarSmall, samples: small.slice(0, 12) },
    smallTargets: {
      count: targets.length,
      samples: targets
        .slice(0, 12)
        .map(({ el, r }) => ({ label: label(el), w: Math.round(r.width), h: Math.round(r.height) })),
    },
    hOverflow,
    clippedText: { count: clipped.length, samples: clipped.slice(0, 12) },
    offscreenText: { count: offscreen.length, samples: offscreen.slice(0, 12) },
    fontSizes,
  }
}

module.exports = { MASK_SELECTORS, PROBE_SOURCE: probe.toString() }
