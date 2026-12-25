// Hàng rào token giao diện (docs/ux-upgrade/PLAN.md việc 1.8, mục 4.1, 4.2, 4.4).
// web/src/styles.css là bản chép tay của src/renderer/src/styles.css: test này bắt hai bản lệch nhau.
// - chỉ so màu, bo góc, bóng có ở cả hai file, theo từng giao diện; token riêng của từng nền tảng liệt kê dưới đây;
// - không so font, nhưng --font-sans của điện thoại phải còn -apple-system;
// - vai trò cỡ chữ: mỗi file so với cột của chính nền tảng đó ở bảng 4.2, không so hai file với nhau;
// - màu nhấn từng chế độ trên điện thoại khớp src/shared/modeAccents.ts.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MODE_ACCENTS } from '../../src/shared/modeAccents'

const ROOT = resolve(__dirname, '../..')
const read = (p: string) => readFileSync(resolve(ROOT, p), 'utf8')

type Blocks = Map<string, Map<string, string>>

/** Khối cấp ngoài cùng `selector { --a: b; … }` (gộp các khối trùng selector); khối lồng (@layer…) bỏ qua. */
export function parseCss(src: string): Blocks {
  const css = src.replace(/\/\*[\s\S]*?\*\//g, '')
  const out: Blocks = new Map()
  let i = 0
  while (i < css.length) {
    const open = css.indexOf('{', i)
    if (open < 0) break
    const selector = css
      .slice(i, open)
      .replace(/^[\s\S]*;/, '')
      .trim()
    // tìm dấu } khớp
    let depth = 1
    let j = open + 1
    while (j < css.length && depth) {
      if (css[j] === '{') depth++
      else if (css[j] === '}') depth--
      j++
    }
    const body = css.slice(open + 1, j - 1)
    if (!body.includes('{')) {
      const decls = out.get(selector) ?? new Map<string, string>()
      for (const d of splitDecls(body)) {
        const m = /^\s*(--[\w*-]+)\s*:\s*([\s\S]+?)\s*$/.exec(d)
        if (m?.[1] && m[2]) decls.set(m[1], m[2].replace(/\s+/g, ' '))
      }
      out.set(selector, decls)
    }
    i = j
  }
  return out
}

/** Tách khai báo theo `;` ngoài ngoặc và ngoài chuỗi (url("data:…") có thể chứa ký tự lạ). */
function splitDecls(body: string): string[] {
  const parts: string[] = []
  let depth = 0
  let q: string | null = null
  let cur = ''
  for (const c of body) {
    if (q) {
      if (c === q) q = null
    } else if (c === '"' || c === "'") q = c
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ';' && depth === 0) {
      parts.push(cur)
      cur = ''
      continue
    }
    cur += c
  }
  if (cur.trim()) parts.push(cur)
  return parts
}

const norm = (v: string) => v.toLowerCase().replace(/\s+/g, ' ').trim()

const desk = parseCss(read('src/renderer/src/styles.css'))
const phone = parseCss(read('web/src/styles.css'))

const DARK = ':root'
const LIGHT = ":root[data-theme='light']"
const block = (b: Blocks, sel: string) => {
  const m = b.get(sel)
  if (!m) throw new Error(`Không thấy khối ${sel}`)
  return m
}
/** Khối @theme (inline hoặc static) gộp lại */
const theme = (b: Blocks) => {
  const m = new Map<string, string>()
  for (const [sel, decls] of b) if (sel.startsWith('@theme')) for (const [k, v] of decls) m.set(k, v)
  return m
}

// Token chỉ có ở một nền tảng (PLAN 1.8). --cefr-* và --brand-* là tiền tố.
const DESKTOP_ONLY = [
  '--accent-2',
  '--color-accent-2',
  '--brand-bg',
  '--brand-mark',
  '--cefr-',
  '--chevron',
  '--display-font',
  '--shadow-flyout',
  // Ô chọn màu nhấn ở Cài đặt máy tính (PLAN 3.8); điện thoại không có bộ chọn màu nhấn
  '--swatch-',
]
const PHONE_ONLY = ['--font-code']
const only = (list: string[], k: string) => list.some((p) => (p.endsWith('-') ? k.startsWith(p) : k === p))

// Token so giữa hai bản: màu, bo góc, bóng. Font và cỡ chữ không so.
const isCompared = (k: string) => !/^--(font-|default-|text-|display-font)/.test(k)

/** So hai bộ token: khóa chỉ có ở một bên phải nằm trong danh sách riêng của bên đó; khóa chung phải cùng giá trị. */
function compareTokens(d: Map<string, string>, p: Map<string, string>, keep: (k: string) => boolean): string[] {
  const diff: string[] = []
  for (const [k, v] of d) {
    if (!keep(k)) continue
    if (!p.has(k)) {
      if (!only(DESKTOP_ONLY, k)) diff.push(`${k}: chỉ có ở máy tính`)
    } else if (norm(v) !== norm(p.get(k)!)) diff.push(`${k}: máy tính ${v} ≠ điện thoại ${p.get(k)}`)
  }
  for (const k of p.keys()) if (keep(k) && !d.has(k) && !only(PHONE_ONLY, k)) diff.push(`${k}: chỉ có ở điện thoại`)
  return diff.sort()
}

describe('token dùng chung giữa máy tính và điện thoại', () => {
  for (const [name, sel] of [
    ['tối', DARK],
    ['sáng', LIGHT],
  ] as const) {
    it(`giao diện ${name}: cùng token màu, bóng và cùng giá trị`, () => {
      expect(compareTokens(block(desk, sel), block(phone, sel), isCompared)).toEqual([])
    })
  }

  for (const sel of [
    ":root[data-mode='istqb']",
    ":root[data-mode='code']",
    ":root[data-theme='light'][data-mode='istqb']",
    ":root[data-theme='light'][data-mode='code']",
  ]) {
    it(`chế độ ${sel}: cùng nền và nhóm stage giữa hai bản`, () => {
      // Máy tính đặt --accent inline từ modeAccents.ts; các token còn lại phải khớp nhau
      expect(compareTokens(block(desk, sel), block(phone, sel), (k) => k !== '--accent')).toEqual([])
    })
  }

  it('@theme: cùng ánh xạ màu, bo góc theo vai trò, bóng', () => {
    const keep = (k: string) => /^--(color-|shadow-|radius-(control|card|stage)$)/.test(k)
    expect(compareTokens(theme(desk), theme(phone), keep)).toEqual([])
  })

  it('bo góc theo vai trò: control 10px, card 16px, stage 24px (2.0)', () => {
    for (const b of [desk, phone]) {
      const t = theme(b)
      expect(t.get('--radius-control')).toBe('10px')
      expect(t.get('--radius-card')).toBe('16px')
      expect(t.get('--radius-stage')).toBe('24px')
    }
  })

  it('cả hai bản: chỉ còn bo góc theo vai trò, thang bo góc mặc định của Tailwind đã xóa', () => {
    for (const b of [desk, phone]) {
      const t = theme(b)
      expect([...t.keys()].filter((k) => /^--radius-[\w-]+$/.test(k)).sort()).toEqual([
        '--radius-card',
        '--radius-control',
        '--radius-stage',
      ])
      expect(t.get('--radius-*')).toBe('initial')
    }
  })

  it('font: Be Vietnam Pro cho giao diện, --font-mono giữ font hệ thống cho IPA, điện thoại còn -apple-system', () => {
    for (const b of [desk, phone]) {
      const t = theme(b)
      expect(t.get('--font-sans')).toMatch(/^'Be Vietnam Pro'/)
      expect(t.get('--font-mono')).not.toContain('Be Vietnam Pro')
    }
    expect(theme(phone).get('--font-sans')).toContain('-apple-system')
  })
})

// ---------- thang chữ (PLAN 4.2) ----------
/** Tính cỡ chữ ra px: hỗ trợ Npx, Nrem, Nvw (khổ thiết kế 390px), số trần (dòng cao, nhân với cỡ chữ), calc(a / b), max(a, b), min(a, b), var(--x, mặc định). */
function px(expr: string, rootPx: number): number {
  const e = expr.trim()
  let m = /^(-?[\d.]+)px$/.exec(e)
  if (m) return Number(m[1])
  m = /^(-?[\d.]+)rem$/.exec(e)
  if (m) return Number(m[1]) * rootPx
  m = /^(-?[\d.]+)vw$/.exec(e)
  if (m) return (Number(m[1]) * 390) / 100
  // Biến có giá trị dự phòng (cỡ đề người học chọn, PLAN 2.5): tính theo giá trị mặc định
  m = /^var\(--[\w-]+,\s*(.*)\)$/.exec(e)
  if (m?.[1] !== undefined) return px(m[1], rootPx)
  m = /^(max|min|calc)\((.*)\)$/.exec(e)
  if (m?.[2] !== undefined) {
    if (m[1] === 'calc') {
      const [a = '', b] = m[2].split('/').map((x) => x.trim())
      return b === undefined ? px(a, rootPx) : px(a, rootPx) / px(b, rootPx)
    }
    const args = m[2].split(',').map((x) => px(x, rootPx))
    return m[1] === 'max' ? Math.max(...args) : Math.min(...args)
  }
  if (/^-?[\d.]+$/.test(e)) return Number(e)
  throw new Error(`Không tính được ${expr}`)
}

type Role = [size: number, line: number, weight?: number]
// Bảng 4.2, cột của từng nền tảng (cỡ/dòng cao bằng px, độ đậm)
const DESKTOP_ROLES: Record<string, Role> = {
  caption: [12, 16],
  footnote: [13, 18],
  body: [14, 20],
  'body-lg': [16, 24],
  'body-read': [16, 28],
  subtitle: [20, 28, 600],
  title: [28, 36, 600],
  display: [40, 52, 600],
}
const PHONE_ROLES: Record<string, Role> = {
  caption: [12, 16],
  footnote: [13, 18],
  body: [15, 22],
  'body-lg': [17, 26],
  subtitle: [20, 26, 600],
  title: [24, 30, 600],
  display: [32, 40, 600],
  // nhãn thanh tab: ngoại lệ duy nhất dưới 12px (PLAN §1)
  tab: [11, 14],
}

const roles = (b: Blocks) => {
  const t = theme(b)
  const names = new Set<string>()
  for (const k of t.keys()) {
    const m = /^--text-([\w-]+?)(?:--[\w-]+)?$/.exec(k)
    if (m?.[1]) names.add(m[1])
  }
  return { t, names: [...names].sort() }
}

describe('thang chữ theo vai trò', () => {
  for (const [name, b, table] of [
    ['máy tính', desk, DESKTOP_ROLES],
    ['điện thoại', phone, PHONE_ROLES],
  ] as const) {
    it(`${name}: khai báo đúng các vai trò của bảng 4.2`, () => {
      expect(roles(b).names).toEqual(Object.keys(table).sort())
    })
    it(`${name}: cỡ, dòng cao, độ đậm khớp bảng 4.2 (gốc 16px)`, () => {
      const { t } = roles(b)
      const diff: string[] = []
      for (const [role, [size, line, weight]] of Object.entries(table)) {
        const s = px(t.get(`--text-${role}`) ?? 'NaN', 16)
        const lhRaw = t.get(`--text-${role}--line-height`) ?? 'NaN'
        // dòng cao không đơn vị là hệ số của cỡ chữ
        const lh = /(px|rem)/.test(lhRaw) ? px(lhRaw, 16) : px(lhRaw, 16) * s
        if (Math.abs(s - size) > 0.01) diff.push(`${role}: cỡ ${s} ≠ ${size}`)
        if (Math.abs(lh - line) > 0.05) diff.push(`${role}: dòng cao ${lh.toFixed(2)} ≠ ${line}`)
        const w = t.get(`--text-${role}--font-weight`)
        if ((w ? Number(w) : undefined) !== weight) diff.push(`${role}: độ đậm ${w} ≠ ${weight}`)
      }
      expect(diff).toEqual([])
    })
  }

  it('điện thoại: thang cỡ mặc định của Tailwind (text-xs…9xl) đã xóa, chỉ còn vai trò (GĐ6 6.1)', () => {
    expect(read('web/src/styles.css')).toMatch(/@theme static \{\s*--text-\*:\s*initial;/)
  })

  it('máy tính: @theme xóa cỡ Tailwind mặc định và tên bo góc cũ (đã dọn token tạm TutorAnswer)', () => {
    const t = theme(desk)
    expect(t.get('--text-*')).toBe('initial')
    expect(t.get('--radius-*')).toBe('initial')
    expect(t.has('--text-xs')).toBe(false)
    expect(t.has('--text-sm')).toBe(false)
  })

  it('điện thoại mức "Nhỏ" (gốc 14,4px): chữ không dưới 12px, ô nhập (body-lg) không dưới 16px', () => {
    const { t } = roles(phone)
    for (const role of Object.keys(PHONE_ROLES).filter((r) => r !== 'tab'))
      expect(px(t.get(`--text-${role}`)!, 16 * 0.9), role).toBeGreaterThanOrEqual(12)
    expect(px(t.get('--text-body-lg')!, 16 * 0.9)).toBeGreaterThanOrEqual(16)
  })
})

// ---------- màu nhấn từng chế độ (PLAN 4.1) ----------
describe('màu nhấn từng chế độ khớp src/shared/modeAccents.ts', () => {
  const val = (b: Blocks, sel: string, k: string) => norm(block(b, sel).get(k) ?? '')

  it('Tiếng Anh: màu mặc định của hai bản', () => {
    for (const b of [desk, phone]) {
      expect(val(b, DARK, '--accent')).toBe(norm(MODE_ACCENTS.english.dark))
      expect(val(b, DARK, '--accent-ink')).toBe(norm(MODE_ACCENTS.english.inkDark))
      expect(val(b, LIGHT, '--accent')).toBe(norm(MODE_ACCENTS.english.light))
      expect(val(b, LIGHT, '--accent-ink')).toBe(norm(MODE_ACCENTS.english.inkLight))
    }
  })

  for (const mode of ['istqb', 'code'] as const) {
    it(`điện thoại data-mode='${mode}'`, () => {
      const a = MODE_ACCENTS[mode]
      const dark = `:root[data-mode='${mode}']`
      const light = `:root[data-theme='light'][data-mode='${mode}']`
      expect(val(phone, dark, '--accent')).toBe(norm(a.dark))
      expect(val(phone, dark, '--accent-ink')).toBe(norm(a.inkDark))
      expect(val(phone, light, '--accent')).toBe(norm(a.light))
      expect(val(phone, light, '--accent-ink')).toBe(norm(a.inkLight))
    })
  }
})

// ---------- danh sách cho phép (PLAN 1.8) ----------
describe('scripts/ui_allowlist.json', () => {
  it('mỗi mục ghi file, bộ đếm và lý do', () => {
    const data = JSON.parse(read('scripts/ui_allowlist.json')) as { entries: Record<string, unknown>[] }
    const bad = data.entries.filter(
      (e) =>
        typeof e.file !== 'string' ||
        !e.counter ||
        typeof e.reason !== 'string' ||
        (e.reason as string).trim().length < 10 ||
        e.file === '**' ||
        e.counter === '*',
    )
    expect(bad).toEqual([])
  })
})
