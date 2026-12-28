import grammar from '../content/grammar.json'
import reading from '../content/reading.json'
import listening from '../content/listening.json'
import cadence from '../content/packs/cadence-pronunciation/conversations.json'
import vocab from '../content/packs/cefr-vocab/words.json'
import cinema from '../content/cinema.json'
import speaking from '../content/speaking-prompts.json'
import writing from '../content/writing-prompts.json'
import syllabus from '../content/packs/sprigo-en-syllabus/syllabus.json'
import voa from '../content/packs/voa-lle/lessons.json'
import type { Evidence } from '@shared/evidence'
import type { MasterySkill, MasteryTopic } from '@shared/mastery'
import { bank, byLesson, wordQuestion, words, type Question } from './questionBank'

type Topic = Pick<MasteryTopic, 'id' | 'skill' | 'title' | 'to'>
const targets = new Map<string, Topic>()
const wordPools = new Map<string, string[]>()
const pools = new Map<string, Question[]>()
const kinds: Record<string, string> = {
  sentence: 'Câu',
  grammar: 'Ngữ pháp',
  paragraph: 'Đoạn văn',
  journal: 'Nhật ký',
  email: 'Thư điện tử',
  business: 'Công việc',
  essay: 'Bài luận',
  creative: 'Sáng tạo',
  free: 'Tự do',
  shadowing: 'Nói đuổi',
  repeat: 'Nhắc lại',
  roleplay: 'Đóng vai',
  'real-world': 'Tình huống thực tế',
  challenge: 'Thử thách',
  scenario: 'Tình huống',
  pronunciation: 'Phát âm',
  ielts: 'IELTS',
  placement: 'Xếp lớp',
  tutor: 'Gia sư',
}

function topic(skill: MasterySkill, key: string, to: string | null, label = key): Topic {
  const [kind, level] = label === key ? key.split(':') : [label]
  // Giao diện luôn hiện kỹ năng bên cạnh, nên tên chỉ cần phần riêng.
  const bare = label === key && !kinds[kind!]
  const vi = bare ? 'Bậc ' + label : (kinds[kind!] ?? label)
  const en = bare
    ? 'Level ' + label
    : kind === 'ielts'
      ? 'IELTS'
      : kind![0]!.toUpperCase() + kind!.slice(1).replace('-', ' ')
  return {
    id: skill + ':' + key,
    skill,
    to,
    title: {
      vi: vi + (level ? ' ' + level : ''),
      en: en + (level ? ' ' + level : ''),
    },
  }
}

for (const g of grammar) targets.set('grammar:' + g.id, topic('grammar', g.id, '/grammar/' + g.id, g.title))
for (const l of reading) targets.set('reading:' + l.id, topic('reading', l.cefr, '/reading/' + l.id))
for (const l of listening) {
  const to = '/listening/' + l.id
  targets.set('track:' + l.id, topic('listening', l.cefr, to))
  targets.set('shadow:' + l.id, topic('speaking', 'shadowing:' + l.cefr, to))
}
for (const l of cinema) targets.set('cinema:' + l.id, topic('listening', l.cefr, '/cinema/' + l.id))
for (const l of voa.lessons) targets.set('voa:' + l.id, topic('listening', l.cefr, '/voa/' + l.id))
for (const p of cadence)
  targets.set('speaking:cadence-' + p.id, topic('speaking', 'roleplay:' + p.cefr, '/speaking?prompt=cadence-' + p.id))
for (const p of speaking)
  targets.set('speaking:' + p.id, topic('speaking', p.kind + ':' + p.cefr, '/speaking?prompt=' + p.id))
for (const p of writing)
  targets.set('writing:' + p.id, topic('writing', p.taskType + ':' + p.cefr, '/writing?prompt=' + p.id))

// Chỉ nối các bài có chủ điểm rõ. Đổi tên bài hoặc thứ tự gợi ý không đổi mã nhóm.
const links: Record<string, string[]> = {
  'present-simple': ['a1-present-simple'],
  'present-continuous': ['a1-present-continuous'],
  'there-is-are': ['a1-there-is-there-are'],
  'prepositions-time-place': ['a1-prepositions-of-place'],
  'past-simple': ['a1-was-were', 'a1-past-regular', 'a1-past-irregular', 'a1-last-weekend'],
  'comparatives-superlatives': ['a2-comparatives', 'a2-superlatives', 'a2-comparing-places'],
  'plurals-countable': ['a2-countable-uncountable', 'a2-much-many'],
  'future-will-going-to': ['a2-going-to-future', 'a2-will-future', 'a2-predictions'],
  'past-continuous': ['a2-past-continuous-form', 'a2-past-continuous-questions', 'a2-interrupted-actions'],
  'present-perfect': [
    'a2-present-perfect-intro',
    'a2-ever-never',
    'a2-already-yet',
    'b1-present-perfect-vs-past-simple',
    'b1-since-and-for',
  ],
  'modal-verbs': [
    'a1-can-ability',
    'a2-must-mustnt',
    'a2-have-to',
    'a2-could-for-suggestions',
    'b1-should-and-ought-to',
  ],
  'conditionals-first-second': ['b1-first-conditional-practice', 'b1-second-conditional', 'b1-comparing-conditionals'],
  'third-mixed-conditionals': ['b2-third-conditional', 'b2-mixed-conditionals', 'c1-advanced-mixed-conditionals'],
  'passive-voice': [
    'b1-passive-present',
    'b1-passive-past',
    'b1-active-vs-passive',
    'b1-passive-in-the-news',
    'b2-passive-with-modals',
    'c1-complex-passives',
  ],
  'reported-speech': [
    'b1-reported-statements',
    'b1-reported-questions',
    'b1-reporting-a-conversation',
    'b2-reported-speech-with-modals',
  ],
  'relative-clauses': ['b1-who-which-that', 'b1-where-whose', 'b1-defining-people-and-things'],
}
function addWord(key: string, t: Topic) {
  if (targets.has('word:' + key)) return
  targets.set('word:' + key, t)
  if (!words.has(key)) return
  const list = wordPools.get(t.id) ?? []
  list.push(key)
  wordPools.set(t.id, list)
}
for (const { units } of syllabus)
  for (const unit of units) {
    for (const skill of ['grammar', 'vocabulary'] as const) {
      const to = '/journey/course/' + unit.lessons[0]!.id
      const group = topic(skill, 'unit:' + unit.id, to, unit.title)
      targets.set('unit:' + unit.id + ':' + skill, group)
      for (const l of unit.lessons) {
        const lesson = { ...group, to: '/journey/course/' + l.id }
        targets.set('course:' + l.id + ':' + skill, lesson)
        if (skill === 'vocabulary') for (const w of l.vocabulary) addWord(w.toLowerCase(), lesson)
      }
    }
    for (const l of unit.lessons) {
      for (const skill of ['reading', 'listening', 'speaking'] as const)
        targets.set(
          'course:' + l.id + ':' + skill,
          topic(skill, skill === 'speaking' ? 'repeat:' + l.cefr : l.cefr, '/journey/course/' + l.id),
        )
    }
  }
for (const [key, ids] of Object.entries(links)) {
  const g = targets.get('grammar:gr-' + key)
  if (g) for (const id of ids) targets.set('course:' + id + ':grammar', g)
}
for (const entry of vocab.words) addWord(entry.w.toLowerCase(), topic('vocabulary', entry.cefr, '/vocabulary'))

export function topicOf({ target, ref, skill }: Pick<Evidence, 'target' | 'ref' | 'skill'>) {
  if (target.startsWith('mistake:')) return
  if (target.startsWith('listening:'))
    return targets.get((target === 'listening:shadow' ? 'shadow:' : 'track:') + ref.split(':')[0])
  if (target.startsWith('cinema:')) return targets.get(target.split('#')[0]!)
  const direct = targets.get(target)
  if (direct) return direct
  if (!['grammar', 'vocabulary', 'writing', 'speaking', 'reading', 'listening'].includes(skill)) return
  const s = skill as MasterySkill
  if (target.startsWith('ielts:')) {
    const task = target.split(':')[2]
    return topic(s, task && /^(ac1|gt1|task[12])$/.test(task) ? 'ielts:' + task : 'ielts', '/ielts')
  }
  if (target.startsWith('placement:') || target.startsWith('unit:checkpoint-')) {
    const level = target.startsWith('placement:')
      ? target.split(':')[2]
      : target.split(':')[1]?.slice('checkpoint-'.length).toUpperCase()
    if (level && /^[ABC][12]$/.test(level)) return topic(s, level, '/' + s)
  }
  if (s === 'speaking' || s === 'writing') {
    if (ref.startsWith(s + '-task')) return topic(s, 'placement', '/' + s)
    if (target === 'tutor:' + s) return topic(s, 'tutor', '/tutor')
    if (target.startsWith('pronunciation:')) return topic(s, 'pronunciation', '/speaking')
    if (target === s + ':' + ref && Object.hasOwn(kinds, ref)) return topic(s, ref, '/' + s)
  }
  if (/^grammar:gr-[a-z0-9-]+$/.test(target)) return topic('grammar', target.slice(8), null)
}

// RetryItem không kèm âm thanh hay bài đọc: câu nghe, câu đọc hiểu chỉ hỏi ở chặng kiểm tra của bài vừa học.
for (const q of bank.values()) {
  const t = topicOf(q)
  if (!t || t.skill === 'listening' || t.skill === 'vocabulary' || q.target.startsWith('reading:')) continue
  const list = pools.get(t.id) ?? []
  list.push(q)
  pools.set(t.id, list)
}
// Thi vượt cấp dùng lại câu xếp lớp và câu hỏi nghĩa với tiền tố khác.
export function questionKey(ref: string) {
  if (ref.startsWith('cefr-')) return ref.replace(/^cefr-[abc][12]-/, 'v-')
  if (ref.startsWith('meaning:')) return 'v-' + ref.slice(8).replace(/[^a-z0-9]+/g, '-')
  return ref.startsWith('g-') ? ref.slice(2) : ref
}

export function* questions(id: string, seen: Set<string>) {
  const pool = pools.get(id) ?? []
  const words = wordPools.get(id) ?? []
  for (const old of [false, true]) {
    for (const q of pool) if (seen.has(questionKey(q.ref)) === old) yield q
    for (const word of words) if (seen.has(questionKey('meaning:' + word)) === old) yield* wordQuestion(word)
  }
}

export function questionInfo(e: Evidence) {
  if (e.target.startsWith('word:')) {
    const w = words.get(e.target.slice(5))
    if (w) return { prompt: 'What does “' + w.w + '” mean?', correction: w.vi.join(' / '), explain: null }
  }
  const [lesson, item] = e.ref.split(':')
  const q = byLesson.get(lesson!)?.find((q) => q.ref === e.ref && q.target === e.target)
  if (q) return { prompt: q.prompt, correction: q.options[q.answer]!, explain: q.explain }
  if (e.target === 'grammar:' + lesson) {
    const g = grammar.find((g) => g.id === lesson)
    const x = g?.exercises.find((x) => x.id === item)
    if (x && g) return { prompt: x.prompt, correction: x.answer, explain: { vi: x.explanation, en: g.summaryEn } }
  }
  if (e.target.startsWith('listening:')) {
    const line = listening.find((l) => l.id === lesson)?.lines[Number(e.ref.split(':')[2])]
    if (line) return { prompt: line.text, correction: null, explain: null }
  }
  return { prompt: null, correction: null, explain: null }
}
