// Máy chủ giả cho bản điện thoại (PLAN UX 0.2, 0.8): trả lời /rest/v1, /auth/v1, /functions/v1, /storage/v1
// trên tên miền giả bằng context.route của Playwright, kèm phiên đăng nhập giả trong localStorage.
// Không có gì rời khỏi máy: mọi yêu cầu không phải 127.0.0.1/localhost hay tên miền giả đều bị chặn.
// Trạng thái: 'ok' (đã đồng bộ), 'error' (HTTP 500), 'slow' (trả lời chậm), 'offline' (context.setOffline),
// 'pending' (đẩy dữ liệu bị treo: có việc chờ gửi).

// Giá trị giả chỉ để app vào được màn hình chính; không phải khóa hay tài khoản thật
const FAKE_URL = 'https://preview.invalid'
const FAKE_HOST = 'preview.invalid'
const FAKE_ANON = 'preview-only-anon-key-000000'
const FAKE_EMAIL = 'minh@example.test'

const json = (body, status = 200) => ({
  status,
  contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' },
  body: body === undefined ? '' : JSON.stringify(body),
})

// Phiên giả lưu trong localStorage (lq.cloud.session); hạn rất xa để app không làm mới token
function fakeSession(userId) {
  return {
    accessToken: `fake-access-${userId}`,
    refreshToken: `fake-refresh-${userId}`,
    expiresAt: 4102444800000,
    user: { id: userId, email: FAKE_EMAIL },
  }
}

// Kho dòng sync_rows trong bộ nhớ Node, mỗi context một bản sao
class FakeCloud {
  constructor({ userId, rows = [], state = 'ok', delayMs = 4000, look = null } = {}) {
    this.userId = userId
    this.state = state
    this.delayMs = delayMs
    /** Ghi đè ui / fontScale của account_prefs khi trả về (giao diện của lượt chụp). */
    this.look = look
    this.rows = new Map()
    this.seq = 0
    this.requests = []
    this.pushes = 0
    this.held = []
    this.pulled = false
    for (const r of rows) this.write(r)
  }

  write(r) {
    this.rows.set(`${r.tbl}\u0000${r.row_key}`, {
      tbl: r.tbl,
      row_key: r.row_key,
      data: r.data ?? {},
      deleted: !!r.deleted,
      client_updated_at: r.client_updated_at,
      seq: ++this.seq,
    })
  }

  // account_prefs trả về theo giao diện của lượt chụp (app đọc ui từ tài khoản sau mỗi lần đồng bộ)
  served(r) {
    if (r.tbl !== 'account_prefs' || !this.look) return r
    let p = {}
    try {
      p = JSON.parse(String(r.data.json ?? '{}'))
    } catch {
      p = {}
    }
    const next = { ...p }
    // Chế độ học giữ theo app (đổi khi mở trang của chế độ khác); ngôn ngữ và giao diện theo lượt chụp
    if (this.look.ui !== undefined)
      next.ui = this.look.ui && { mode: (p.ui && p.ui.mode) || 'english', ...this.look.ui }
    if (this.look.fontScale !== undefined) next.fontScale = this.look.fontScale
    return { ...r, data: { ...r.data, json: JSON.stringify(next) } }
  }

  // Thả các yêu cầu đang bị treo (trạng thái pending) trước khi đóng context
  release() {
    for (const h of this.held.splice(0)) h()
  }

  async handle(route) {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    const p = url.pathname
    this.requests.push(`${method} ${p}`)
    if (method === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
        },
      })
    if (this.state === 'slow') await new Promise((r) => setTimeout(r, this.delayMs))
    let body = null
    try {
      body = req.postData() ? JSON.parse(req.postData()) : null
    } catch {
      body = null
    }
    const res = await this.respond(method, url, p, body)
    if (res === 'hold') {
      // Treo tới khi đóng context (release) rồi trả lỗi để app giữ hàng đợi
      await new Promise((r) => this.held.push(r))
      return route.fulfill(json({ message: 'held' }, 503)).catch(() => undefined)
    }
    return route.fulfill(res).catch(() => undefined)
  }

  async respond(method, url, p, body) {
    // Xác thực: đăng nhập bằng mã luôn thành công với phiên giả
    if (p.startsWith('/auth/v1/')) {
      if (p === '/auth/v1/otp') return json({})
      if (p === '/auth/v1/verify' || p === '/auth/v1/token') {
        const s = fakeSession(this.userId)
        return json({
          access_token: s.accessToken,
          refresh_token: s.refreshToken,
          token_type: 'bearer',
          expires_in: 3600 * 24 * 365,
          user: s.user,
        })
      }
      if (p === '/auth/v1/logout') return { status: 204, body: '' }
      if (p === '/auth/v1/user') return json({ id: this.userId, email: FAKE_EMAIL })
      return json({})
    }
    if (this.state === 'error') return json({ message: 'fake server error' }, 500)
    if (p === '/rest/v1/rpc/sync_push') {
      // Treo sau lần kéo đầu (để app vẫn có dữ liệu), lượt đẩy sau đó nằm chờ
      if (this.state === 'pending' && this.pulled) return 'hold'
      const rows = Array.isArray(body?.rows) ? body.rows : []
      for (const r of rows) {
        const prev = this.rows.get(`${r.tbl}\u0000${r.row_key}`)
        if (prev && Date.parse(prev.client_updated_at) > Date.parse(r.client_updated_at)) continue
        this.write(r)
      }
      this.pushes++
      return json(rows.length)
    }
    if (p === '/rest/v1/sync_rows' && method === 'GET') {
      this.pulled = true
      const q = url.searchParams
      const gt = Number((q.get('seq') ?? 'gt.0').replace(/^gt\./, '')) || 0
      const limit = Number(q.get('limit') ?? 1000)
      const tbl = q.get('tbl') ?? ''
      const only = /^in\.\((.*)\)$/.exec(tbl)?.[1]?.split(',') ?? /^eq\.(.*)$/.exec(tbl)?.slice(1)
      const rowKey = /^eq\.(.*)$/.exec(q.get('row_key') ?? '')?.[1]
      // Truy vấn cột lẻ (select=settings:data->settings…) của cấu hình máy tính: không có
      if (/^settings:/.test(q.get('select') ?? '')) return json([])
      const out = [...this.rows.values()]
        .filter((r) => r.seq > gt && (!only || only.includes(r.tbl)) && (!rowKey || r.row_key === rowKey))
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((r) => this.served(r))
      return json(out)
    }
    if (p === '/rest/v1/sync_rows' && method === 'PATCH') return { status: 204, body: '' }
    if (p === '/rest/v1/devices' && method === 'POST') return json([{ id: '00000000-0000-4000-8000-0000000000d1' }], 201)
    if (p.startsWith('/rest/v1/rpc/')) return json(null)
    if (p.startsWith('/rest/v1/')) return method === 'GET' ? json([]) : json([], 201)
    // AI và hàm máy chủ: báo bận để app dùng bản offline (ảnh không phụ thuộc AI)
    if (p.startsWith('/functions/v1/')) return json({ error: 'Ảnh chụp thử: không gọi AI.' }, 503)
    if (p.startsWith('/storage/v1/object/list/')) return json([])
    if (p.startsWith('/storage/v1/')) return json({ message: 'Object not found' }, 404)
    return json({ message: `no route ${method} ${p}` }, 404)
  }
}

/**
 * Gắn máy chủ giả vào một BrowserContext.
 * opts: { cloud, signedIn=true, configured=true, prefs:{lang,theme,mode}, local:{key:value}, session:{key:value}, now, seed }
 * - chặn mọi yêu cầu ra ngoài (trừ 127.0.0.1/localhost và tên miền giả)
 * - ghi cấu hình + phiên giả + lq.prefs vào localStorage trước khi app chạy
 */
async function attachFakeCloud(context, opts) {
  const { cloud } = opts
  await context.route('**/*', async (route) => {
    let u
    try {
      u = new URL(route.request().url())
    } catch {
      return route.abort()
    }
    if (u.hostname === FAKE_HOST) return cloud.handle(route)
    if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && /^https?:$/.test(u.protocol)) {
      // Bản thử không được nhận cấu hình máy chủ đóng gói
      if (u.pathname.endsWith('/cloud-config.json')) return route.fulfill({ status: 404, body: '' })
      return route.continue()
    }
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue()
    return route.abort()
  })
  const init = {
    config: opts.configured === false ? null : JSON.stringify({ url: FAKE_URL, anonKey: FAKE_ANON }),
    session: opts.signedIn === false ? null : JSON.stringify(fakeSession(cloud.userId)),
    prefs: JSON.stringify(opts.prefs ?? { lang: 'vi', theme: 'dark', mode: 'english' }),
    local: opts.local ?? {},
    sessionStore: opts.session ?? {},
  }
  await context.addInitScript((v) => {
    // Chỉ ghi một lần cho mỗi trang mới (giữ thay đổi của app khi nạp lại)
    if (sessionStorage.getItem('__lq_fake_init')) return
    sessionStorage.setItem('__lq_fake_init', '1')
    if (v.config) localStorage.setItem('lq.cloud.config', v.config)
    else localStorage.removeItem('lq.cloud.config')
    if (v.session) localStorage.setItem('lq.cloud.session', v.session)
    else localStorage.removeItem('lq.cloud.session')
    localStorage.setItem('lq.prefs', v.prefs)
    for (const [k, val] of Object.entries(v.local)) {
      if (val === null) localStorage.removeItem(k)
      else localStorage.setItem(k, val)
    }
    for (const [k, val] of Object.entries(v.sessionStore)) sessionStorage.setItem(k, val)
  }, init)
}

// Ảnh ổn định: Math.random và crypto.randomUUID có seed, Date đứng ở giờ giả lập (hẹn giờ, rAF giữ nguyên)
async function stabilize(context, { now, seed = 20261207 }) {
  await context.addInitScript(
    ([fixedNow, s0]) => {
      let s = s0 >>> 0 || 1
      const next = () => {
        s ^= s << 13
        s ^= s >>> 17
        s ^= s << 5
        return (s >>> 0) / 4294967296
      }
      Math.random = next
      let n = 0
      try {
        Object.defineProperty(crypto, 'randomUUID', {
          configurable: true,
          value: () => `0a9e0000-0000-4000-8000-${(++n).toString(16).padStart(12, '0')}`,
        })
      } catch {
        // trình duyệt không cho ghi đè: giữ uuid thật
      }
      // Đồng hồ đứng yên ở giờ giả lập: đồng hồ làm bài, "còn mm:ss" không đổi giữa hai lần chụp
      const Real = Date
      class Fixed extends Real {
        constructor(...args) {
          if (args.length === 0) super(fixedNow)
          else super(...args)
        }
        static now() {
          return fixedNow
        }
      }
      globalThis.Date = Fixed
    },
    [now, seed],
  )
}

module.exports = { FAKE_URL, FAKE_HOST, FAKE_ANON, FAKE_EMAIL, FakeCloud, attachFakeCloud, stabilize, fakeSession }
