// Màn làm bài và trang kết quả IELTS (PLAN UX 5.6), chung cho máy tính và điện thoại: nhãn giới hạn từ ngắn,
// lời trình phát Listening (chỉ nghe một lần trong đề thi thử), số câu đúng theo Part/Passage và "Việc tiếp theo"
// của trang kết quả. Chỉ là lời hiển thị: không đổi cách chấm band, không đọc hay ghi dữ liệu.
import { NEXT_STEP_MAX_LINKS, type NextStepPlan } from './nextStep'

import { practicePool, suggestedSkill, SKILL_ORDER as ORDER, type IeltsHomeSkill as Skill } from './ieltsHome'

const SKILL_VI: Record<Skill, string> = { listening: 'Nghe', reading: 'Đọc', writing: 'Viết', speaking: 'Nói' }
const SKILL_MIN: Record<Skill, number> = { listening: 30, reading: 60, writing: 60, speaking: 14 }

/**
 * Nhãn ngắn của giới hạn từ, đặt cạnh câu hướng dẫn gốc tiếng Anh (p-en-b-10: không in lại cả câu dài).
 * Ví dụ "Tối đa 1 từ + 1 số", "Tối đa 2 từ". Không có giới hạn thì null.
 */
export function limitChip(limit: { words: number; numbers: boolean } | null | undefined): string | null {
  if (!limit || !(limit.words > 0)) return null
  return `Tối đa ${limit.words} từ${limit.numbers ? ' + 1 số' : ''}`
}

/** Trạng thái phát một Part Listening. */
export type PartPlayState = 'idle' | 'playing' | 'stopped' | 'done'

/**
 * Dòng trạng thái của trình phát ở thanh dưới (p-en-b-03): luôn nói đang phát tới đâu hoặc vì sao không phát được.
 * once: đề thi thử, chỉ nghe một lần; heard: Part này đã phát (kể cả đã dừng giữa chừng).
 */
export function playerStatus(o: {
  part: number
  state: PartPlayState
  line: number
  lines: number
  once: boolean
  heard: boolean
}): string {
  if (o.state === 'playing') return `Part ${o.part} · đang phát câu ${Math.max(1, o.line + 1)}/${o.lines}`
  if (o.once && o.heard) return `Part ${o.part} · đã nghe – thi thật chỉ nghe một lần`
  if (o.state === 'stopped') return `Part ${o.part} · đã dừng`
  if (o.state === 'done') return `Part ${o.part} · đã phát xong`
  return o.once ? `Part ${o.part} · đọc trước câu hỏi rồi bấm phát (chỉ một lần)` : `Part ${o.part} · chưa phát`
}

/** Nhãn nút của trình phát theo trạng thái (đề thi thử: nút dừng là "Dừng hẳn" vì không nghe lại được). */
export function playerAction(o: { part: number; state: PartPlayState; once: boolean; heard: boolean }): string {
  if (o.state === 'playing') return o.once ? 'Dừng hẳn' : 'Dừng'
  if (o.once && o.heard) return 'Đã nghe'
  if (o.state === 'stopped' || o.state === 'done') return 'Nghe lại từ đầu'
  return `Phát Part ${o.part}`
}

/** Lời hỏi lại khi dừng hoặc đổi Part lúc đang phát (PLAN 5.6). to: Part muốn sang; không có là bấm dừng. */
export function playerConfirm(o: { part: number; to?: number; once: boolean }): {
  title: string
  message: string
  confirm: string
  cancel: string
} {
  if (o.to === undefined)
    return {
      title: `Dừng hẳn Part ${o.part}?`,
      message: 'Như thi thật, mỗi Part chỉ được nghe một lần: dừng rồi thì không nghe lại được Part này.',
      confirm: 'Dừng hẳn',
      cancel: 'Nghe tiếp',
    }
  return {
    title: `Sang Part ${o.to}?`,
    message: o.once
      ? `Part ${o.part} đang phát. Sang Part ${o.to} sẽ dừng hẳn Part ${o.part} và bạn không nghe lại được.`
      : `Part ${o.part} đang phát. Sang Part ${o.to} sẽ dừng bài nghe; bạn có thể nghe lại sau.`,
    confirm: `Sang Part ${o.to}`,
    cancel: `Ở lại Part ${o.part}`,
  }
}

/** Số câu đúng theo Part (Listening) hoặc Passage (Reading), đọc từ chỗ trích của từng câu ("Part 2: …", "Passage 1, …"). */
export function reviewByPart(
  skill: Skill,
  review: readonly { where: string; correct: boolean }[],
): { label: string; correct: number; total: number }[] {
  const out = new Map<number, { correct: number; total: number }>()
  for (const r of review) {
    const m = /^(?:Part|Passage)\s+(\d+)/.exec(r.where)
    if (!m) continue
    const k = Number(m[1])
    const cur = out.get(k) ?? { correct: 0, total: 0 }
    cur.total += 1
    if (r.correct) cur.correct += 1
    out.set(k, cur)
  }
  const name = skill === 'reading' ? 'Bài đọc' : 'Part'
  return [...out.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ label: `${name} ${k}`, ...v }))
}

/** Việc của trang kết quả; tầng giao diện ánh xạ sang đường dẫn hoặc hành động. */
export type IeltsResultKind = 'mock-next' | 'mock-done' | 'review' | 'practice' | 'home'

/**
 * "Việc tiếp theo" của trang kết quả IELTS (PLAN 5.6, theo mẫu 4.6): một việc, một nút chính.
 * Thứ tự: phần kế tiếp của đề thi thử đang làm → đã xong đề (xem band tổng) → xem lại câu sai (Nghe/Đọc)
 * → luyện kỹ năng thấp nhất (chưa làm kỹ năng nào thì kỹ năng đó trước).
 */
interface IeltsResultInput {
  skill: Skill
  /** Số đề thi thử nếu phần này thuộc một lượt thi thử. */
  mockN: number | null
  /** Kỹ năng đã xong trong lượt thi thử này (kể cả phần vừa nộp). */
  mockDone: readonly Skill[]
  /** Band tổng của lượt khi đã đủ 4 kỹ năng. */
  mockOverall: number | null
  wrong: number
  /** Band gần nhất của từng kỹ năng (null: chưa làm). */
  latest: Record<Skill, number | null>
}

/** aiAvailable = false: bài luyện chỉ gợi ý Nghe/Đọc, để nút chính không bị khóa (như trang chủ IELTS). */
export function chooseIeltsResult(o: Omit<IeltsResultInput, 'mockOverall'> & { aiAvailable?: boolean }) {
  if (o.mockN !== null) {
    const next = ORDER.find((s) => !o.mockDone.includes(s))
    return next ? { kind: 'mock-next' as const, skill: next } : { kind: 'mock-done' as const }
  }
  if (o.wrong > 0 && (o.skill === 'listening' || o.skill === 'reading')) return { kind: 'review' as const }
  return { kind: 'practice' as const, skill: practiceSkill(o) }
}

export function ieltsResultNext(o: IeltsResultInput): NextStepPlan<IeltsResultKind> {
  const choice = chooseIeltsResult(o)
  const home = { kind: 'home' as const, label: 'Về trang IELTS' }
  const review = o.wrong > 0 ? [{ kind: 'review' as const, label: `Xem lại ${o.wrong} câu sai` }] : []
  if (choice.kind === 'mock-next') {
    const next = choice.skill
    return {
      kind: 'mock-next',
      title: `Phần tiếp theo của đề thi thử ${o.mockN}: ${SKILL_VI[next]}`,
      detail: `Làm liền các phần để band sát thực tế · ${SKILL_MIN[next]} phút`,
      action: `Làm phần ${SKILL_VI[next]}`,
      links: [...review, home].slice(0, NEXT_STEP_MAX_LINKS),
    }
  }
  if (choice.kind === 'mock-done') {
    return {
      kind: 'mock-done',
      title: `Đã xong đề thi thử ${o.mockN}${o.mockOverall !== null ? ` · band tổng ${o.mockOverall.toFixed(1)}` : ''}`,
      detail: 'Xem band 4 kỹ năng của lượt này và chọn đề tiếp theo',
      action: `Xem kết quả đề ${o.mockN}`,
      links: [...review, home].slice(0, NEXT_STEP_MAX_LINKS),
    }
  }
  if (choice.kind === 'review')
    return {
      kind: 'review',
      title: `Xem lại ${o.wrong} câu sai`,
      detail: 'Đọc đáp án, giải thích và câu trích để biết vì sao sai · khoảng 10 phút',
      action: `Xem lại ${o.wrong} câu sai`,
      links: [{ kind: 'practice', label: 'Luyện phần khác' }, home],
    }
  const pick = choice.skill
  const todo = o.latest[pick] === null
  return {
    kind: 'practice',
    title: todo ? `Làm thử phần ${SKILL_VI[pick]}` : `Luyện ${SKILL_VI[pick]} – kỹ năng thấp nhất`,
    detail: todo
      ? `Chưa có band ${SKILL_VI[pick]} · đủ 4 kỹ năng mới có band tổng ước tính`
      : `Band gần nhất ${(o.latest[pick] ?? 0).toFixed(1)} · ${SKILL_MIN[pick]} phút`,
    action: `Chọn đề ${SKILL_VI[pick]}`,
    links: [home],
  }
}

/** Kỹ năng mà nút "practice" của ieltsResultNext muốn mở (cùng luật chọn). */
export function practiceSkill(o: { skill: Skill; latest: Record<Skill, number | null>; aiAvailable?: boolean }): Skill {
  return suggestedSkill(o.latest, practicePool(o.aiAvailable), o.skill)
}
