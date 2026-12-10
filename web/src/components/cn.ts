// Gộp class Tailwind: class đứng sau thắng class cùng nhóm đứng trước (PLAN 1.6).
// Tailwind 4 xếp utility theo thứ tự cố định nên nối chuỗi (cx) làm class ghi đè có thể mất;
// hàm này bỏ class trước bị ghi đè. Nhỏ, không thêm thư viện; chỉ biết các nhóm app đang dùng.

type Part = string | false | null | undefined

const TEXT_SIZES = new Set([
  'caption',
  'footnote',
  'body',
  'body-lg',
  'body-read',
  'subtitle',
  'title',
  'display',
  'tab',
  'xs',
  'sm',
  'base',
  'lg',
  'xl',
  '2xl',
  '3xl',
  '4xl',
  '5xl',
  '6xl',
  '7xl',
  '8xl',
  '9xl',
])
const TEXT_ALIGN = /^text-(left|center|right|justify|start|end)$/
const TEXT_WRAP = /^text-(wrap|nowrap|balance|pretty|ellipsis|clip)$/
const DISPLAY = /^(block|inline-block|inline|flex|inline-flex|grid|inline-grid|hidden|contents|table|flow-root)$/
const POSITION = /^(static|fixed|absolute|relative|sticky)$/
const BORDER_STYLE = /^border-(solid|dashed|dotted|double|none|hidden)$/
const BORDER_WIDTH = /^border(-[xytblrse])?(-\d+|-\[[^\]]+\])?$/
const BG_OTHER =
  /^bg-(none|cover|contain|auto|fixed|local|scroll|repeat.*|no-repeat|center|top|bottom|left|right|clip-.*|origin-.*|linear.*|radial.*|conic.*|gradient.*)$/
const FONT_WEIGHT = /^font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\d+)$/

// Cạnh nào bị một utility khoảng cách (p, m) phủ
const SIDES: Record<string, string[]> = {
  '': ['', 'x', 'y', 't', 'b', 'l', 'r', 's', 'e'],
  x: ['x', 'l', 'r', 's', 'e'],
  y: ['y', 't', 'b'],
}

/** Tách tiền tố biến thể (`active:`, `max-[359px]:`) khỏi utility. */
function split(cls: string): [string, string] {
  let depth = 0
  let cut = -1
  for (let i = 0; i < cls.length; i++) {
    const ch = cls[i]
    if (ch === '[') depth++
    else if (ch === ']') depth--
    else if (ch === ':' && depth === 0) cut = i
  }
  return cut < 0 ? ['', cls] : [cls.slice(0, cut + 1), cls.slice(cut + 1)]
}

/** Các khóa nhóm mà utility này chiếm (khóa đầu là nhóm của chính nó) và các khóa nó phủ. */
function groups(u: string): { own: string; covers: string[] } | null {
  const base = u.replace(/^!/, '').replace(/^-/, '')
  let m = /^([pm])([xytblrse]?)-/.exec(base)
  if (m) {
    const [, kind, side] = m
    const covered = SIDES[side!] ?? [side!]
    return { own: `${kind}${side}`, covers: covered.map((s) => `${kind}${s}`) }
  }
  if (base.startsWith('text-')) {
    const v = base.slice(5).split('/')[0]!
    if (TEXT_SIZES.has(v) || /^\[\d/.test(v) || /^\[length:/.test(v)) return { own: 'text-size', covers: ['text-size'] }
    if (TEXT_ALIGN.test(base)) return { own: 'text-align', covers: ['text-align'] }
    if (TEXT_WRAP.test(base)) return { own: 'text-wrap', covers: ['text-wrap'] }
    return { own: 'text-color', covers: ['text-color'] }
  }
  if (base.startsWith('bg-')) {
    const g = BG_OTHER.test(base) ? `bg:${base}` : 'bg-color'
    return { own: g, covers: [g] }
  }
  if (base === 'border' || base.startsWith('border-')) {
    if (BORDER_STYLE.test(base)) return { own: 'border-style', covers: ['border-style'] }
    const w = BORDER_WIDTH.exec(base)
    if (w) {
      const side = (w[1] ?? '').slice(1)
      const covered = SIDES[side] ?? [side]
      return { own: `border-w${side}`, covers: covered.map((s) => `border-w${s}`) }
    }
    const c = /^border-([xytblrse])-/.exec(base)
    if (c) return { own: `border-c${c[1]}`, covers: [`border-c${c[1]}`] }
    return { own: 'border-c', covers: SIDES['']!.map((s) => `border-c${s}`) }
  }
  // Bo góc: khóa nhóm là "radius" (không phải tên class) để ui_census không đếm nhầm tên bo góc cũ
  const radius = /^rounded(?:-(.+))?$/.exec(base)
  if (radius) {
    const side = /^(t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee)-/.exec(radius[1] ?? '')
    if (side) return { own: `radius-${side[1]}`, covers: [`radius-${side[1]}`] }
    return { own: 'radius', covers: ['radius', 'radius-t', 'radius-b', 'radius-l', 'radius-r'] }
  }
  if (base === 'shadow' || base.startsWith('shadow-')) return { own: 'shadow', covers: ['shadow'] }
  if (FONT_WEIGHT.test(base)) return { own: 'font-weight', covers: ['font-weight'] }
  if (/^font-(sans|serif|mono|display|code)$/.test(base)) return { own: 'font-family', covers: ['font-family'] }
  if (DISPLAY.test(base)) return { own: 'display', covers: ['display'] }
  if (POSITION.test(base)) return { own: 'position', covers: ['position'] }
  m =
    /^(gap|w|h|min-w|min-h|max-w|max-h|size|leading|tracking|opacity|z|items|justify|self|content|overflow|overflow-x|overflow-y|grid-cols|col-span|space-y|space-x|divide-y|top|bottom|left|right|inset|inset-x|inset-y|flex|shrink|grow|basis|order|cursor|whitespace|truncate)-/.exec(
      base,
    )
  if (m) {
    if (m[1] === 'flex' && !/^flex-(1|auto|initial|none|\d)/.test(base)) {
      const k = /^flex-(row|col)/.test(base) ? 'flex-dir' : /^flex-(wrap|nowrap)/.test(base) ? 'flex-wrap' : base
      return { own: k, covers: [k] }
    }
    return { own: m[1]!, covers: [m[1]!] }
  }
  return null
}

/** Nối class như `cx`, và bỏ class trước bị class sau cùng nhóm ghi đè. */
export function cn(...parts: Part[]): string {
  const list = parts.filter(Boolean).join(' ').split(/\s+/).filter(Boolean)
  const taken = new Set<string>()
  const out: string[] = []
  for (let i = list.length - 1; i >= 0; i--) {
    const cls = list[i]!
    const [variant, u] = split(cls)
    const g = groups(u)
    const own = `${variant}${g ? g.own : `=${u}`}`
    if (taken.has(own)) continue
    for (const k of g ? g.covers : [`=${u}`]) taken.add(`${variant}${k}`)
    out.push(cls)
  }
  return out.reverse().join(' ')
}
