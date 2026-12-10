// Gộp class Tailwind: class đứng sau thắng class đứng trước cùng nhóm xung đột (PLAN 1.5).
// Tailwind 4 xếp utility theo thứ tự cố định trong CSS, nên chỉ nối chuỗi thì class ghi đè đứng trước
// class mặc định của component sẽ mất. Hàm này bỏ class cũ cùng nhóm (cùng biến thể như `hover:`),
// không thêm thư viện. Class không nhận ra nhóm thì luôn giữ.

type Part = string | false | null | undefined

// Nối class, bỏ giá trị rỗng (không xử lý xung đột)
export const cx = (...c: Part[]) => c.filter(Boolean).join(' ')

const TEXT_SIZES = new Set([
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
  'caption',
  'footnote',
  'body',
  'body-lg',
  'body-read',
  'subtitle',
  'title',
  'display',
  'tab',
])
const TEXT_ALIGN = new Set(['left', 'center', 'right', 'justify', 'start', 'end'])
const TEXT_WRAP = new Set(['wrap', 'nowrap', 'balance', 'pretty'])
const TEXT_OVERFLOW = new Set(['ellipsis', 'clip'])
const DISPLAY = new Set([
  'block',
  'inline-block',
  'inline',
  'flex',
  'inline-flex',
  'grid',
  'inline-grid',
  'hidden',
  'contents',
  'table',
  'flow-root',
  'list-item',
])
const POSITION = new Set(['static', 'fixed', 'absolute', 'relative', 'sticky'])
const FONT_WEIGHT = new Set([
  'thin',
  'extralight',
  'light',
  'normal',
  'medium',
  'semibold',
  'bold',
  'extrabold',
  'black',
])
const BORDER_STYLE = new Set(['solid', 'dashed', 'dotted', 'double', 'hidden', 'none'])
const BG_NON_COLOR =
  /^(?:none|cover|contain|auto|fixed|local|scroll|center|top|bottom|left|right|repeat|no-repeat|repeat-x|repeat-y|clip-|origin-|blend-|linear-|radial-|conic-|gradient-|left-|right-|top-|bottom-)/
const SHADOW_SIZE = /^(?:2xs|xs|sm|md|lg|xl|2xl|none|card|flyout|\[)/

// Nhóm của phần sau dấu `-` cho các tiền tố chỉ có một nhóm
const SIMPLE = [
  'min-w',
  'max-w',
  'min-h',
  'max-h',
  'w',
  'h',
  'size',
  'gap-x',
  'gap-y',
  'gap',
  'opacity',
  'z',
  'leading',
  'tracking',
  'cursor',
  'items',
  'justify',
  'self',
  'content',
  'grow',
  'shrink',
  'basis',
  'order',
  'inset-x',
  'inset-y',
  'inset',
  'top',
  'right',
  'bottom',
  'left',
  'line-clamp',
  'aspect',
  'whitespace',
  'overflow-x',
  'overflow-y',
  'overflow',
  'grid-cols',
  'grid-rows',
  'col-span',
  'row-span',
  'object',
  'decoration',
  'underline-offset',
  'outline-offset',
  'ring-offset',
]

// Nhóm của một class (không kể biến thể); null = không xử lý xung đột
export function classGroup(cls: string): string | null {
  const c = cls.replace(/^-/, '')
  if (DISPLAY.has(c)) return 'display'
  if (POSITION.has(c)) return 'position'
  if (c === 'truncate') return 'text-overflow'
  if (c === 'border') return 'border-w'
  if (/^rounded$/.test(c)) return 'radius'
  if (c === 'shadow') return 'shadow'
  if (c === 'grow' || c === 'shrink') return c
  // Đệm và lề: nhóm theo cạnh; quan hệ bao trùm (p ⊃ px ⊃ pl) xử lý ở COVERS
  const pm = /^([pm])([xytrblse]?)-/.exec(c)
  if (pm) return `${pm[1]}${pm[2]}`
  const dash = c.indexOf('-')
  if (dash < 0) return null
  const head = c.slice(0, dash)
  const rest = c.slice(dash + 1)
  if (head === 'text') {
    const v = rest.replace(/\/.*$/, '')
    if (TEXT_SIZES.has(v) || /^\[\d*\.?\d+(?:px|rem|em)\]$/.test(v)) return 'text-size'
    if (TEXT_ALIGN.has(v)) return 'text-align'
    if (TEXT_WRAP.has(v)) return 'text-wrap'
    if (TEXT_OVERFLOW.has(v)) return 'text-overflow'
    return 'text-color'
  }
  if (head === 'bg') return BG_NON_COLOR.test(rest) ? null : 'bg-color'
  if (head === 'border') {
    if (/^(?:\d+|\[\d+px\])$/.test(rest)) return 'border-w'
    if (BORDER_STYLE.has(rest)) return 'border-style'
    if (/^[xytrblse](?:-|$)/.test(rest)) return null
    return 'border-color'
  }
  if (/^rounded$/.test(head)) return /^(?:t|r|b|l|s|e|tl|tr|bl|br|ss|se|es|ee)(?:-|$)/.test(rest) ? null : 'radius'
  if (head === 'shadow') return SHADOW_SIZE.test(rest) ? 'shadow' : 'shadow-color'
  if (head === 'font') return FONT_WEIGHT.has(rest) ? 'font-weight' : 'font-family'
  if (head === 'ring') return /^(?:\d+|inset)$/.test(rest) ? 'ring-w' : 'ring-color'
  if (head === 'outline') return /^(?:\d+|none|hidden)$/.test(rest) ? 'outline-w' : 'outline-color'
  for (const p of SIMPLE) if (c.startsWith(`${p}-`)) return p
  return null
}

// Nhóm đứng sau xóa cả các nhóm hẹp hơn đứng trước (p-4 sau px-2 thì px-2 hết tác dụng)
const COVERS: Record<string, string[]> = {
  p: ['px', 'py', 'pt', 'pr', 'pb', 'pl', 'ps', 'pe'],
  px: ['pl', 'pr', 'ps', 'pe'],
  py: ['pt', 'pb'],
  m: ['mx', 'my', 'mt', 'mr', 'mb', 'ml', 'ms', 'me'],
  mx: ['ml', 'mr', 'ms', 'me'],
  my: ['mt', 'mb'],
  inset: ['inset-x', 'inset-y', 'top', 'right', 'bottom', 'left'],
  'inset-x': ['left', 'right'],
  'inset-y': ['top', 'bottom'],
  gap: ['gap-x', 'gap-y'],
  overflow: ['overflow-x', 'overflow-y'],
}

// Tách biến thể (hover:, md:, [&>svg]:…) và dấu ! khỏi class
function split(token: string): { variant: string; base: string } {
  let depth = 0
  let cut = -1
  for (let i = 0; i < token.length; i++) {
    const ch = token[i]
    if (ch === '[' || ch === '(') depth++
    else if (ch === ']' || ch === ')') depth--
    else if (ch === ':' && depth === 0) cut = i
  }
  const variant = cut >= 0 ? token.slice(0, cut + 1) : ''
  const base = (cut >= 0 ? token.slice(cut + 1) : token).replace(/^!|!$/g, '')
  return { variant, base }
}

// Nối class như cx, rồi bỏ class cũ bị class sau cùng nhóm ghi đè
export function cm(...parts: Part[]): string {
  const tokens = parts.filter(Boolean).join(' ').split(/\s+/).filter(Boolean)
  const keep: boolean[] = tokens.map(() => true)
  const seen = new Map<string, number>()
  for (let i = tokens.length - 1; i >= 0; i--) {
    const { variant, base } = split(tokens[i] ?? '')
    const g = classGroup(base)
    if (!g) continue
    const key = variant + g
    if (seen.has(key)) {
      keep[i] = false
      continue
    }
    seen.set(key, i)
    for (const narrow of COVERS[g] ?? []) if (!seen.has(variant + narrow)) seen.set(variant + narrow, i)
  }
  // Giữ class đứng sau cùng của mỗi nhóm; bỏ trùng lặp y hệt
  const out: string[] = []
  const dup = new Set<string>()
  tokens.forEach((t, i) => {
    if (!keep[i] || dup.has(t)) return
    dup.add(t)
    out.push(t)
  })
  return out.join(' ')
}
