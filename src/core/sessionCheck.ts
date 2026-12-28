// Chỉ nguồn đóng gói có đáp án, không dùng bài AI hay tự đánh giá.
import grammar from '../content/grammar.json'
import listening from '../content/listening.json'
import reading from '../content/reading.json'
import lessonChecks from '../content/lesson-checks.json'
import syllabus from '../content/packs/sprigo-en-syllabus/syllabus.json'
import vocab from '../content/packs/cefr-vocab/words.json'
import { answer, lessonCheckRef, openMistakes, type Evidence } from '@shared/evidence'
import type { SessionLeg, SessionCheck, SessionCheckItem } from '@shared/session'
import { hashString, parseDateKey } from './dates'
import { shuffled, rngFor } from './shuffle'

const source = 'session-check'
type Question = SessionCheckItem & { ref: string; skill: string }
const bank = new Map<string, Question>()
const byLesson = new Map<string, Question[]>()

function register(
  lesson: string,
  skill: string,
  ref: string,
  target: string,
  prompt: string,
  options: string[],
  index: number,
  vi: string,
  en: string,
) {
  if (!options[index] || !vi || !prompt || options.length < 2 || new Set(options).size !== options.length) return
  const id = hashString(skill + ':' + ref).toString(36)
  const q = { id, skill, ref, target, prompt, options, answer: index, explain: { vi, en } }
  bank.set(id, q)
  const list = byLesson.get(lesson) ?? []
  list.push(q)
  byLesson.set(lesson, list)
}
for (const g of grammar)
  for (const q of g.exercises) {
    if (q.type !== 'mcq') continue
    register(
      g.id,
      'grammar',
      g.id + ':' + q.id,
      'grammar:' + g.id,
      q.prompt,
      q.options,
      q.options.indexOf(q.answer),
      q.explanation,
      g.summaryEn,
    )
  }
for (const [skill, lessons] of [
  ['reading', reading],
  ['listening', listening],
] as const) {
  for (const l of lessons)
    l.questions.forEach((q, i) => {
      const ref = skill === 'reading' ? l.id + ':' + i : l.id + ':gist:' + i
      const target = skill === 'reading' ? 'reading:' + l.id : 'listening:gist'
      register(
        l.id,
        skill,
        ref,
        target,
        q.prompt,
        q.options,
        q.answerIndex,
        q.explanation,
        l.title + ' — ' + q.options[q.answerIndex],
      )
    })
}

for (const q of lessonChecks) {
  const { skill, ref, target } = lessonCheckRef(q.lessonId, q.id)
  register(q.lessonId, skill, ref, target, q.prompt, q.options, q.answerIndex, q.explanationVi, q.explanationEn)
}

const lessons = syllabus.flatMap((level) => level.units.flatMap((unit) => unit.lessons))
const words = new Map(vocab.words.filter((w) => w.vi.length).map((w) => [w.w.toLowerCase(), w]))
const wordById = new Map([...words.keys()].map((w) => [hashString('vocabulary:meaning:' + w).toString(36), w]))
// Lựa chọn chỉ giữ nghĩa chính: chú thích trong ngoặc làm lộ hoặc rối đáp án.
const gloss = (vi: string) => vi.replace(/\s*\([^)]*\)/g, '').trim()
// Dùng nghĩa đã biên soạn. Không tự đặt đáp án nếu thiếu từ.
function wordQuestion(word: string) {
  const key = word.toLowerCase()
  const target = 'word:' + key
  if (!byLesson.has(target)) {
    const w = words.get(key)
    if (!w) return []
    const right = gloss(w.vi[0]!)
    const known = new Set(w.vi.map((v: string) => gloss(v).toLowerCase()))
    // Cùng từ loại để không đoán được đáp án chỉ nhờ dạng từ
    const pool = vocab.words
      .filter((x) => x.cefr === w.cefr && x.pos[0] === w.pos[0] && x.vi[0])
      .map((x) => gloss(x.vi[0]!))
      .filter((v) => v && !known.has(v.toLowerCase()))
    const rng = rngFor(target)
    const choices = shuffled([...new Set(pool)], rng).slice(0, 3)
    if (!right || choices.length < 3) return []
    const options = shuffled([right, ...choices], rng)
    register(
      target,
      'vocabulary',
      'meaning:' + key,
      target,
      'What does “' + w.w + '” mean?',
      options,
      options.indexOf(right),
      w.w + ' — ' + w.vi.join(' / '),
      w.ex?.[0]?.en ?? w.w + ' — ' + w.vi[0],
    )
  }
  return byLesson.get(target) ?? []
}

export function checkHistory(date: string, events: Evidence[]) {
  const prefix = source + ':' + date + ':'
  const today = events
    .filter((e) => e.mode === 'english' && e.source === source && e.id.startsWith(prefix))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
  const start = parseDateKey(date).getTime()
  // Lượt trong ngày không đảo câu, kể cả lúc vừa làm xong bài đọc.
  const past = events.filter((e) => e.mode === 'english' && Date.parse(e.at) < start)
  return {
    today,
    past,
    events,
    started: today.length > 0,
    skipped: today.some((e) => e.basis === 'self' && e.ref === 'skip'),
  }
}
export type CheckHistory = ReturnType<typeof checkHistory>

function candidates(date: string, legs: SessionLeg[], past: Evidence[]) {
  const pool = new Map<string, Question>()
  const include = (items: Question[]) => items.forEach((q) => pool.set(q.id, q))
  for (const { module, contentRef } of legs) {
    if (!contentRef) continue
    include(byLesson.get(contentRef) ?? [])
    if (module === 'journey') {
      const lesson = lessons.find((l) => l.id === contentRef)
      for (const w of lesson?.vocabulary ?? []) include(wordQuestion(w))
    }
  }
  for (const e of openMistakes(past)) {
    if (e.target.startsWith('word:')) include(wordQuestion(e.target.slice(5)))
    else if (
      e.target.startsWith('grammar:') ||
      e.target.startsWith('reading:') ||
      /^course:[^:]+:reading$/.test(e.target)
    )
      include(byLesson.get(e.target.split(':')[1]!) ?? [])
    else if (e.target === 'listening:gist') include(byLesson.get(e.ref.split(':')[0]!) ?? [])
  }
  const seen = new Set(past.map((e) => e.ref))
  const rank = (q: Question) => Number(seen.has(q.ref))
  return [...pool.values()]
    .sort((a, b) => rank(a) - rank(b) || hashString(date + a.id) - hashString(date + b.id) || a.id.localeCompare(b.id))
    .slice(0, 5)
}

// Mã câu ngắn trong sự kiện đầu giữ nguyên bộ câu qua đổi phút, kể cả trên máy khác.
export function checkForDay(date: string, legs: SessionLeg[], history: CheckHistory, enabled: boolean): SessionCheck {
  const result: SessionCheck = { date, items: [], answers: {} }
  if (!enabled) return result
  const first = history.today[0]
  let items: Question[]
  if (first) {
    const ids = first.id.split(':')[2]!.split(',')
    if (new Set(ids).size !== ids.length || ids.length > 5) return result
    for (const id of ids) {
      const word = wordById.get(id)
      if (word) wordQuestion(word)
    }
    items = ids.flatMap((id) => bank.get(id) ?? [])
  } else items = candidates(date, legs, history.past)
  if (items.length < 3 || items.length > 5) return result
  for (const q of items) {
    const id = date + ':' + q.id
    result.items.push({
      id,
      prompt: q.prompt,
      options: [...q.options],
      answer: q.answer,
      explain: { ...q.explain },
      target: q.target,
    })
    const e = history.today.find((e) => e.ref === q.ref && e.target === q.target && e.basis === 'answer')
    if (e) {
      const choice = Number(e.id.split(':')[4])
      if (Number.isInteger(choice) && q.options[choice]) result.answers[id] = choice
    }
  }
  return result
}

export function checkEvent(check: SessionCheck, history: CheckHistory, id: string, choice?: number) {
  if (!check.items.length || check.items.every((q) => check.answers[q.id] !== undefined)) return null
  const ids = check.items.map((q) => q.id.split(':')[1]).join(',')
  const prefix = [source, check.date, ids].join(':') + ':'
  // Đã bỏ qua mà mở lại thì vẫn trả lời được; trả lời đủ câu là xong
  if (id === 'check' && choice === undefined)
    return history.skipped
      ? null
      : {
          id: prefix + 'skip',
          draft: answer(source, 'review', 'choose', 'skip', 'session:' + check.date, null, 'self'),
          novel: false,
        }
  const item = check.items.find((q) => q.id === id)
  if (
    !item ||
    choice === undefined ||
    !Number.isInteger(choice) ||
    !item.options[choice] ||
    check.answers[id] !== undefined
  )
    return null
  const q = bank.get(id.split(':')[1]!)!
  const draft = answer(source, q.skill, 'choose', q.ref, q.target, Number(choice === q.answer))
  return { id: prefix + q.id + ':' + choice, draft, novel: !history.events.some((e) => e.ref === q.ref) }
}
