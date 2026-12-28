// Chỉ nguồn đóng gói có đáp án, không dùng bài AI hay tự đánh giá.
import grammar from '../content/grammar.json'
import listening from '../content/listening.json'
import reading from '../content/reading.json'
import lessonChecks from '../content/lesson-checks.json'
import syllabus from '../content/packs/sprigo-en-syllabus/syllabus.json'
import vocab from '../content/packs/cefr-vocab/words.json'
import { lessonCheckRef } from '@shared/evidence'
import type { SessionCheckItem } from '@shared/session'
import { hashString } from './dates'
import { shuffled, rngFor } from './shuffle'

export type Question = SessionCheckItem & { ref: string; skill: string }
export const bank = new Map<string, Question>()
export const byLesson = new Map<string, Question[]>()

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

export const lessons = syllabus.flatMap((level) => level.units.flatMap((unit) => unit.lessons))
export const words = new Map(vocab.words.filter((w) => w.vi.length).map((w) => [w.w.toLowerCase(), w]))
const wordById = new Map([...words.keys()].map((w) => [hashString('vocabulary:meaning:' + w).toString(36), w]))
// Lựa chọn chỉ giữ nghĩa chính: chú thích trong ngoặc làm lộ hoặc rối đáp án.
const gloss = (vi: string) => vi.replace(/\s*\([^)]*\)/g, '').trim()
const meanings = new Map<string, Set<string>>()
const poolKey = (w: (typeof vocab.words)[number]) => w.cefr + ':' + w.pos[0]
for (const w of vocab.words) {
  if (!w.vi[0]) continue
  const key = poolKey(w)
  const pool = meanings.get(key) ?? new Set<string>()
  pool.add(gloss(w.vi[0]))
  meanings.set(key, pool)
}
// Dùng nghĩa đã biên soạn. Không tự đặt đáp án nếu thiếu từ.
export function wordQuestion(word: string) {
  const key = word.toLowerCase()
  const target = 'word:' + key
  if (!byLesson.has(target)) {
    const w = words.get(key)
    if (!w) return []
    const right = gloss(w.vi[0]!)
    const known = new Set(w.vi.map((v: string) => gloss(v).toLowerCase()))
    // Cùng từ loại để không đoán được đáp án chỉ nhờ dạng từ
    const pool = [...(meanings.get(poolKey(w)) ?? [])].filter((v) => v && !known.has(v.toLowerCase()))
    const rng = rngFor(target)
    const choices = shuffled(pool, rng).slice(0, 3)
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

export function questionById(id: string) {
  const word = wordById.get(id)
  if (word) wordQuestion(word)
  return bank.get(id)
}

export function quizItem(q: Question) {
  const passage = q.target.startsWith('reading:') ? reading.find((l) => l.id === q.target.slice(8)) : null
  return {
    id: q.id,
    prompt: passage ? passage.body + '\n\n' + q.prompt : q.prompt,
    options: [...q.options],
    answer: q.answer,
    explain: { ...q.explain },
  }
}
