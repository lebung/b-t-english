// Luyện Java trên điện thoại (không chạy được Java): xếp dòng (Parsons) và tìm dòng lỗi, dựng từ lời giải mẫu Exercism
import { shuffled } from '@core/shuffle'
import { checkOrder } from '@modules/code/shared/check'
import { explainCompileError } from '@modules/code/shared/explain'
import type { TrackFile } from '@modules/code/shared/track'
import type { OrderStep } from '@modules/code/shared/types'
import { activityRows } from '../progress'
import type { PushRow } from '../sync'
import { methodsOf, PRACTICE, TRACK } from './content'

/** Đích học của một bài Java: khái niệm đầu của bài, giống máy tính, để hai nền tảng gỡ lỗi cho nhau */
export const javaTarget = (slug: string) =>
  'java:' +
  (TRACK.exercises.find((e) => e.slug === slug)?.concepts[0] ??
    PRACTICE.find((e) => e.slug === slug)?.practices[0] ??
    slug)

export interface ParsonsItem {
  kind: 'order'
  id: string
  signature: string
  step: OrderStep
}

export interface BugItem {
  kind: 'bug'
  id: string
  /** Khai báo phương thức, hoặc tên file khi `whole`. */
  signature: string
  /** Cả file (các phương thức đều một dòng). */
  whole: boolean
  /** Thân phương thức đã cài một lỗi. */
  lines: string[]
  /** Vị trí dòng lỗi. */
  bad: number
  /** Dòng đúng trong lời giải mẫu. */
  fixed: string
  type: 'compile' | 'logic'
  /** Thông báo javac (lỗi biên dịch) hoặc mô tả lỗi logic. */
  message: string
  vi: string
}

export type DrillItem = ParsonsItem | BugItem

interface Mutation {
  type: 'compile' | 'logic'
  apply: (line: string) => string | null
  message: string
  vi?: string
}

// Thay lần xuất hiện đầu tiên của toán tử (có khoảng trắng hai bên), null nếu không có
const swapOp = (from: string, to: string) => (l: string) => {
  const i = l.indexOf(` ${from} `)
  return i < 0 ? null : `${l.slice(0, i)} ${to} ${l.slice(i + from.length + 2)}`
}

// Các cách cài lỗi; lỗi biên dịch dùng đúng thông báo javac để kèm giải thích tiếng Việt chung với desktop
const MUTATIONS: Mutation[] = [
  {
    type: 'compile',
    apply: (l) => (/;\s*$/.test(l) && !/^\s*for\s*\(/.test(l) ? l.replace(/;\s*$/, '') : null),
    message: "';' expected",
  },
  {
    type: 'compile',
    apply: (l) => (/\bString\b/.test(l) ? l.replace(/\bString\b/, 'string') : null),
    message: 'cannot find symbol',
  },
  {
    type: 'compile',
    apply: (l) => {
      const i = l.lastIndexOf(')')
      return i > 0 && l.includes('(') && !/\{\s*$/.test(l) ? l.slice(0, i) + l.slice(i + 1) : null
    },
    message: "')' expected",
  },
  {
    type: 'compile',
    apply: (l) => (/"[^"]*"/.test(l) ? l.replace(/"([^"]*)"/, '"$1') : null),
    message: 'unclosed string literal',
  },
  { type: 'logic', apply: swapOp('<=', '<'), message: '<= thành <', vi: 'Sai điều kiện biên: <= bị đổi thành <.' },
  { type: 'logic', apply: swapOp('>=', '>'), message: '>= thành >', vi: 'Sai điều kiện biên: >= bị đổi thành >.' },
  { type: 'logic', apply: swapOp('<', '<='), message: '< thành <=', vi: 'Sai điều kiện biên: < bị đổi thành <=.' },
  { type: 'logic', apply: swapOp('>', '>='), message: '> thành >=', vi: 'Sai điều kiện biên: > bị đổi thành >=.' },
  { type: 'logic', apply: swapOp('==', '!='), message: '== thành !=', vi: 'So sánh bị đảo: == thành !=.' },
  { type: 'logic', apply: swapOp('!=', '=='), message: '!= thành ==', vi: 'So sánh bị đảo: != thành ==.' },
  {
    type: 'logic',
    apply: swapOp('&&', '||'),
    message: '&& thành ||',
    vi: 'Sai phép logic: && (và) bị đổi thành || (hoặc).',
  },
  {
    type: 'logic',
    apply: swapOp('||', '&&'),
    message: '|| thành &&',
    vi: 'Sai phép logic: || (hoặc) bị đổi thành && (và).',
  },
  {
    type: 'logic',
    apply: (l) => (l.includes('"') ? null : swapOp('+', '-')(l)),
    message: '+ thành -',
    vi: 'Sai phép tính: + bị đổi thành -.',
  },
  { type: 'logic', apply: swapOp('-', '+'), message: '- thành +', vi: 'Sai phép tính: - bị đổi thành +.' },
  { type: 'logic', apply: swapOp('*', '/'), message: '* thành /', vi: 'Sai phép tính: * bị đổi thành /.' },
  {
    type: 'logic',
    apply: (l) =>
      /\btrue\b/.test(l) ? l.replace(/\btrue\b/, 'false') : /\bfalse\b/.test(l) ? l.replace(/\bfalse\b/, 'true') : null,
    message: 'true/false bị đảo',
    vi: 'Giá trị boolean bị đảo (true ↔ false).',
  },
]

// Số dòng mã khác nhau (bỏ khoảng trắng)
const distinct = (lines: string[]) => new Set(lines.map((l) => l.trim())).size

// Dòng khai báo class/record/enum của file (làm tiêu đề cho câu ghép hai phương thức)
const classLine = (src: string) =>
  /^\s*(?:public\s+)?(?:final\s+|abstract\s+)?(?:class|record|enum|interface)\s+\w+[^{]*/m.exec(src)?.[0]?.trim() ??
  'class'

// Đoạn code để cài lỗi: thân phương thức 2–12 dòng; file ngắn (phương thức một dòng) thì lấy cả file
function bugSources(files: TrackFile[]): { signature: string; whole: boolean; lines: string[] }[] {
  const out: { signature: string; whole: boolean; lines: string[] }[] = []
  for (const f of files) {
    const methods = methodsOf(f.content).filter((m) => m.body.length >= 2 && m.body.length <= 12)
    for (const m of methods) out.push({ signature: m.signature, whole: false, lines: m.body })
    const lines = f.content
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/\s+$/, ''))
    while (lines.length && !lines[lines.length - 1]) lines.pop()
    if (!methods.length && lines.length <= 40)
      out.push({ signature: f.path.split('/').pop() ?? f.path, whole: true, lines })
  }
  return out
}

// Câu xếp dòng: mỗi phương thức một câu (≥ 3 dòng khác nhau); phương thức ngắn ghép từng cặp kể cả dòng khai báo
export function parsonsItems(exemplar: TrackFile[]): ParsonsItem[] {
  const out: ParsonsItem[] = []
  const add = (signature: string, lines: string[], prompt: string) => {
    const id = `order-${out.length}`
    out.push({
      kind: 'order',
      id,
      signature,
      step: {
        kind: 'order',
        id,
        prompt,
        lines,
        explanation: 'Đây là cách lời giải mẫu của Exercism viết đoạn code này.',
      },
    })
  }
  for (const f of exemplar) {
    const methods = methodsOf(f.content)
    for (const m of methods)
      if (m.body.length >= 3 && m.body.length <= 12 && distinct(m.body) >= 3)
        add(m.signature, m.body, 'Sắp xếp các dòng thành thân phương thức đúng.')
    // Như câu xếp lớp (probeFor): hai phương thức ngắn liền nhau thành một câu
    const short = methods.filter((m) => m.body.length >= 1 && m.body.length <= 3)
    for (let i = 0; i + 1 < short.length; i += 2) {
      const pair = [short[i]!, short[i + 1]!]
      const lines = pair.flatMap((m) => [`${m.signature} {`, ...m.body.map((l) => `    ${l}`), '}'])
      if (lines.length <= 10 && distinct(lines) >= 4)
        add(classLine(f.content), lines, 'Sắp xếp các dòng thành hai phương thức đúng (kể cả dòng khai báo).')
    }
  }
  return out
}

// Câu tìm dòng lỗi: mỗi đoạn một lỗi, chọn theo rng (lỗi biên dịch và lỗi logic xen kẽ)
export function bugItems(exemplar: TrackFile[], rng: () => number = Math.random): BugItem[] {
  const out: BugItem[] = []
  bugSources(exemplar).forEach((m, mi) => {
    const options: { line: number; mut: Mutation; text: string }[] = []
    m.lines.forEach((l, li) => {
      if (!l.trim() || /^\s*[{}]\s*$/.test(l) || /^\s*(\/\/|\*|\/\*|import\s|package\s|@)/.test(l)) return
      for (const mut of MUTATIONS) {
        const text = mut.apply(l)
        // Dòng lỗi phải khác dòng gốc và không trùng dòng nào khác (để chỉ có một đáp án)
        if (text && text !== l && !m.lines.some((x) => x.trim() === text.trim())) options.push({ line: li, mut, text })
      }
    })
    if (!options.length) return
    const wantCompile = mi % 2 === 0
    const pool = options.filter((o) => (o.mut.type === 'compile') === wantCompile)
    const list = pool.length ? pool : options
    const pick = list[Math.floor(rng() * list.length)] ?? list[0]
    if (!pick) return
    const lines = [...m.lines]
    lines[pick.line] = pick.text
    out.push({
      kind: 'bug',
      id: `bug-${mi}`,
      signature: m.signature,
      whole: m.whole,
      lines,
      bad: pick.line,
      fixed: m.lines[pick.line] ?? '',
      type: pick.mut.type,
      message: pick.mut.message,
      vi:
        pick.mut.type === 'compile'
          ? (explainCompileError({ line: pick.line + 1, message: pick.mut.message }) ?? '')
          : (pick.mut.vi ?? ''),
    })
  })
  return out
}

// Một lượt luyện: xen kẽ câu xếp dòng và câu tìm lỗi, tối đa `max` câu
export function drillFor(exemplar: TrackFile[], max = 8, rng: () => number = Math.random): DrillItem[] {
  const order = shuffled(parsonsItems(exemplar), rng)
  const bugs = shuffled(bugItems(exemplar, rng), rng)
  const out: DrillItem[] = []
  for (let i = 0; out.length < max && (i < order.length || i < bugs.length); i++) {
    const o = order[i]
    const b = bugs[i]
    if (o) out.push(o)
    if (b && out.length < max) out.push(b)
  }
  return out
}

// Xáo các dòng để xếp, tránh trùng thứ tự đúng
export function shuffleLines(lines: string[], rng: () => number = Math.random): { l: string; i: number }[] {
  const base = lines.map((l, i) => ({ l, i }))
  let s = shuffled(base, rng)
  for (let n = 0; n < 5 && s.every((x, k) => x.l.trim() === (lines[k] ?? '').trim()); n++) s = shuffled(base, rng)
  return s
}

export const checkDrillOrder = (item: ParsonsItem, given: string[]) => checkOrder(item.step, given)

// Ngày luyện trên điện thoại tính vào streak chung (không có XP: XP lập trình chỉ trao khi qua test trên máy tính)
export function drillActivityRows(
  slug: string,
  name: string,
  correct: number,
  total: number,
  seconds: number,
  now: Date,
  uuid?: () => string,
): PushRow[] {
  return activityRows(
    {
      module: 'code',
      action: 'code_drill',
      title: `Java: ${name}`,
      ref: slug,
      skill: null,
      minutes: Math.max(1, Math.round(seconds / 60)),
      xp: 0,
      score: total ? correct / total : null,
    },
    now,
    uuid,
  )
}
