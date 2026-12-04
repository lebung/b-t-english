// Việc AI cho điện thoại – nhóm en-media: viết truyện tương tác (stories.generate) và bài nghe (listening.generate)
// Prompt chép từ desktop (src/modules/cinema/main/prompts.ts, src/modules/listening/main/prompts.ts), giữ đúng dạng JSON
// để dòng lưu trên điện thoại giống dòng desktop. Bundle Edge không có zod: kiểm tra bằng tay và cho model sửa một lần.
import { generateJson, InvalidOutput, isObj, objList, str } from '../gemini.ts'
import { BadInput, inEnum, inObj, inStr, task, type AiTask } from './types.ts'

const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
type Cefr = (typeof CEFR)[number]

export const STORY_GENRES = [
  'new-york-life',
  'travel',
  'detective',
  'sci-fi',
  'job-interview',
  'office',
  'business',
  'social',
  'real-life',
] as const
type Genre = (typeof STORY_GENRES)[number]

export const BACKDROPS = [
  'city-night',
  'cafe',
  'office',
  'airport',
  'train',
  'lab',
  'street-rain',
  'interview-room',
  'apartment',
  'spaceship',
  'park',
  'hotel-lobby',
  'market',
  'museum',
] as const
const MOODS = ['calm', 'tense', 'warm', 'mysterious', 'upbeat', 'serious'] as const
const QUALITIES = ['great', 'ok', 'awkward'] as const
const ENDINGS = ['good', 'neutral', 'bad'] as const
const ACCENTS = ['en-US', 'en-GB', 'en-AU'] as const
type Accent = (typeof ACCENTS)[number]
const KINDS = ['dialogue', 'monologue', 'announcement'] as const
type Kind = (typeof KINDS)[number]

const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'

// Ràng buộc trình độ như desktop (cefrConstraintBlock), bỏ phần sửa lỗi vì không dùng ở đây
const LEVEL_RULES: Record<Cefr, [string, string, string]> = {
  A1: [
    'Use very short sentences (5–8 words). One idea per sentence.',
    'Use only the ~800 most common English words. Avoid idioms and phrasal verbs.',
    'Present simple, present continuous, can, imperatives. No passive, no conditionals.',
  ],
  A2: [
    'Use short sentences (8–12 words), joined with and / but / because.',
    'Use everyday words (~1,500 most common). Explain any less common word in brackets.',
    'Past simple, going to, comparatives, simple modals. Avoid perfect tenses and passives.',
  ],
  B1: [
    'Use clear sentences up to ~15 words; some complex sentences with when / if / that.',
    'Common words plus topic vocabulary. Introduce at most 2 new useful words per answer.',
    'Present perfect, first/second conditionals, simple passive, relative clauses.',
  ],
  B2: [
    'Natural sentences of varied length, including complex sentences.',
    'Wider vocabulary, common collocations, some phrasal verbs and idioms (explain idioms).',
    'All common structures including third conditional, passive forms, reported speech.',
  ],
  C1: [
    'Fluent, idiomatic sentences; vary rhythm and structure.',
    'Precise and nuanced vocabulary, collocations, idiomatic expressions.',
    'Advanced structures: inversion, cleft sentences, mixed conditionals.',
  ],
  C2: [
    'Native-like, natural English of any complexity.',
    'Full range including low-frequency and idiomatic language.',
    'Any structure.',
  ],
}

function constraints(level: Cefr): string {
  const [sentence, vocabulary, grammar] = LEVEL_RULES[level]
  return [
    `LEARNER LEVEL: CEFR ${level}. Every English sentence you write for the learner must respect these limits:`,
    `- Sentences: ${sentence}`,
    `- Vocabulary: ${vocabulary}`,
    `- Grammar: ${grammar}`,
  ].join('\n')
}

const LEARNER_LINE = 'The learner is Vietnamese, aiming for B2 (≈ IELTS 6.5).'

// True khi đáp án xuất hiện nguyên từ trong văn bản (như desktop)
export function leaksAnswer(text: string, answer: string): boolean {
  const a = answer.trim().toLowerCase()
  if (a.length < 2) return false
  const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i').test(text)
}

// Tiêu đề → slug cho id
export function slugify(s: string, max = 40): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '')
}

// Một giá trị trong tập cho phép; sai thì báo model sửa
function oneOf<T extends string>(v: unknown, allowed: readonly T[], field: string, fallback?: T): T {
  if (allowed.includes(v as T)) return v as T
  if (fallback !== undefined) return fallback
  throw new InvalidOutput(`Field "${field}" must be one of ${allowed.map((a) => `"${a}"`).join(', ')}.`)
}

// ——— Câu hỏi trắc nghiệm (QuestionSchema) ———
export interface Question {
  id: string
  type: 'mcq' | 'true-false-ng'
  prompt: string
  options: string[]
  answerIndex: number
  explanation: string
}

function question(raw: Record<string, unknown>, where: string): Question {
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((o) => (typeof o === 'string' || typeof o === 'number' ? String(o).trim().slice(0, 300) : ''))
    .filter(Boolean)
  if (options.length < 2 || options.length > 5) throw new InvalidOutput(`${where}: give 2–5 non-empty options.`)
  const answerIndex = Number(raw.answerIndex)
  if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length)
    throw new InvalidOutput(`${where}: answerIndex is out of range.`)
  return {
    id: str(raw.id, 80, { required: `${where}.id` }),
    type: oneOf(raw.type, ['mcq', 'true-false-ng'] as const, `${where}.type`, 'mcq'),
    prompt: str(raw.prompt, 400, { required: `${where}.prompt` }),
    options,
    answerIndex,
    explanation: str(raw.explanation, 600, { required: `${where}.explanation` }),
  }
}

// ——— Truyện tương tác (CinemaStorySchema) ———
export interface StoryInput {
  genre: Genre
  cefr: Cefr
  length: 'short' | 'medium'
  theme: string
}

export const SCENE_RANGE: Record<StoryInput['length'], [number, number]> = { short: [4, 6], medium: [7, 10] }

const GENRE_HINTS: Record<Genre, string> = {
  'new-york-life': 'everyday life of a newcomer in a big American city',
  travel: 'a trip abroad: airports, hotels, getting around, meeting locals',
  detective: 'a light, non-violent mystery to solve by asking good questions',
  'sci-fi': 'a near-future science-fiction adventure (space station, lab, strange signal)',
  'job-interview': 'preparing for and taking a job interview',
  office: 'a modern workplace: meetings, emails, colleagues, deadlines',
  business: 'a business negotiation or start-up pitch',
  social: 'making friends, parties, small talk, polite invitations',
  'real-life': 'a practical real-life situation (doctor, bank, landlord, shopping)',
}

const STORY_SCHEMA_TEXT = `{
  "id": "lowercase-words-with-dashes",
  "title": string,
  "genre": <genre>,
  "cefr": <level>,
  "synopsisEn": string (2 sentences),
  "synopsisVi": string (Vietnamese translation of synopsisEn),
  "setting": string,
  "characters": [{ "id": "short-lowercase-id", "name": string, "role": string, "voiceGender": "female"|"male", "color": "#RRGGBB" }],
  "startSceneId": "s1",
  "scenes": [{
    "id": "s1",
    "title": string,
    "backdrop": one of ${BACKDROPS.map((b) => `"${b}"`).join(', ')},
    "mood": "calm"|"tense"|"warm"|"mysterious"|"upbeat"|"serious",
    "lines": [{ "characterId": "narrator" or a character id, "text": English line, "translationVi": Vietnamese translation,
               "expressions": [{ "phrase": useful phrase from the line, "meaningVi": string, "explanation": short English usage note }] (optional) }],
    "quiz": [{ "id": "s1-q1", "type": "mcq", "prompt": string, "options": [3-4 strings], "answerIndex": number, "explanation": string }] (optional),
    EXACTLY ONE OF:
      "nextSceneId": "s2"
      "choice": { "prompt": string, "options": [{ "text": what the hero says, "nextSceneId": string, "quality": "great"|"ok"|"awkward", "feedbackVi": Vietnamese feedback on how natural/polite the line is }] (2-3 options) }
      "ending": { "type": "good"|"neutral"|"bad", "summaryEn": string, "summaryVi": string }
  }]
}`

export interface StoryScene {
  id: string
  title: string
  backdrop: (typeof BACKDROPS)[number]
  mood: (typeof MOODS)[number]
  lines: {
    characterId: string
    text: string
    translationVi: string
    expressions?: { phrase: string; meaningVi: string; explanation: string }[]
  }[]
  choice?: {
    prompt: string
    options: { text: string; nextSceneId: string; quality: (typeof QUALITIES)[number]; feedbackVi: string }[]
  }
  nextSceneId?: string
  quiz?: Question[]
  ending?: { type: (typeof ENDINGS)[number]; summaryEn: string; summaryVi: string }
}

export interface Story {
  id: string
  title: string
  genre: Genre
  cefr: Cefr
  synopsisEn: string
  synopsisVi: string
  setting: string
  characters: { id: string; name: string; role: string; voiceGender: 'female' | 'male'; color: string }[]
  startSceneId: string
  scenes: StoryScene[]
}

const PALETTE = ['#F4A261', '#8AB4F8', '#7BD389', '#F28FAD', '#C3A6FF', '#FFD166']

function scene(raw: Record<string, unknown>, i: number): StoryScene {
  const id = str(raw.id, 80, { required: `scenes[${i}].id` })
  const lines = objList(raw.lines, 12).map((l, j) => {
    const expressions = objList(l.expressions, 6)
      .map((e) => ({
        phrase: str(e.phrase, 120),
        meaningVi: str(e.meaningVi, 200),
        explanation: str(e.explanation, 300),
      }))
      .filter((e) => e.phrase && e.meaningVi && e.explanation)
    return {
      characterId: str(l.characterId, 40, { required: `scenes[${i}].lines[${j}].characterId` }),
      text: str(l.text, 400, { required: `scenes[${i}].lines[${j}].text` }),
      translationVi: str(l.translationVi, 500, { required: `scenes[${i}].lines[${j}].translationVi` }),
      ...(expressions.length ? { expressions } : {}),
    }
  })
  if (!lines.length) throw new InvalidOutput(`Scene ${id} needs at least one line.`)
  const out: StoryScene = {
    id,
    title: str(raw.title, 120, { required: `scenes[${i}].title` }),
    backdrop: oneOf(raw.backdrop, BACKDROPS, `scenes[${i}].backdrop`, 'city-night'),
    mood: oneOf(raw.mood, MOODS, `scenes[${i}].mood`, 'calm'),
    lines,
  }
  if (isObj(raw.choice)) {
    const options = objList(raw.choice.options, 4).map((o, j) => ({
      text: str(o.text, 300, { required: `scenes[${i}].choice.options[${j}].text` }),
      nextSceneId: str(o.nextSceneId, 80, { required: `scenes[${i}].choice.options[${j}].nextSceneId` }),
      quality: oneOf(o.quality, QUALITIES, `scenes[${i}].choice.options[${j}].quality`, 'ok'),
      feedbackVi: str(o.feedbackVi, 400, { required: `scenes[${i}].choice.options[${j}].feedbackVi` }),
    }))
    if (options.length < 2) throw new InvalidOutput(`Scene ${id}: a choice needs 2–4 options.`)
    out.choice = { prompt: str(raw.choice.prompt, 300, { required: `scenes[${i}].choice.prompt` }), options }
  }
  const next = str(raw.nextSceneId, 80)
  if (next) out.nextSceneId = next
  const quiz = objList(raw.quiz, 3).map((q, j) => question(q, `scenes[${i}].quiz[${j}]`))
  if (quiz.length) out.quiz = quiz
  if (isObj(raw.ending))
    out.ending = {
      type: oneOf(raw.ending.type, ENDINGS, `scenes[${i}].ending.type`),
      summaryEn: str(raw.ending.summaryEn, 500, { required: `scenes[${i}].ending.summaryEn` }),
      summaryVi: str(raw.ending.summaryVi, 600, { required: `scenes[${i}].ending.summaryVi` }),
    }
  return out
}

// Phân tích đồ thị truyện như desktop (analyzeStory): tới được, vòng lặp, ngõ cụt
export function storyProblems(story: Pick<Story, 'scenes' | 'startSceneId'>): string[] {
  const byId = new Map(story.scenes.map((s) => [s.id, s]))
  const successors = (s: StoryScene): string[] =>
    s.choice ? s.choice.options.map((o) => o.nextSceneId) : s.nextSceneId ? [s.nextSceneId] : []
  const reachable = new Set<string>()
  const deadEnds: string[] = []
  let cyclic = false
  const state = new Map<string, 'visiting' | 'done'>()
  const pathsFrom = new Map<string, number>()
  const visit = (id: string): number => {
    const s = byId.get(id)
    if (!s) return 0
    reachable.add(id)
    const st = state.get(id)
    if (st === 'visiting') {
      cyclic = true
      return 0
    }
    if (st === 'done') return pathsFrom.get(id) ?? 0
    state.set(id, 'visiting')
    let count = 0
    if (s.ending) count = 1
    else {
      const next = successors(s).filter((n) => byId.has(n))
      if (!next.length) deadEnds.push(id)
      for (const n of next) count = Math.min(10_000, count + visit(n))
      if (next.length && count === 0 && !cyclic) deadEnds.push(id)
    }
    state.set(id, 'done')
    pathsFrom.set(id, count)
    return count
  }
  visit(story.startSceneId)
  const out: string[] = []
  const unreachable = story.scenes.filter((s) => !reachable.has(s.id)).map((s) => s.id)
  if (unreachable.length) out.push(`scenes not reachable from the start scene: ${unreachable.join(', ')}`)
  if (cyclic) out.push('the scene graph has a loop – every path must move forward to an ending')
  if (deadEnds.length) out.push(`scenes that never reach an ending: ${[...new Set(deadEnds)].join(', ')}`)
  if (!story.scenes.some((s) => s.ending)) out.push('the story has no ending scene')
  return out
}

// Kiểm tra và chuẩn hoá truyện model viết (schema + check của desktop)
export function validateStory(raw: unknown, input: StoryInput, id: string): Story {
  if (!isObj(raw)) throw new InvalidOutput('Expected one JSON object for the story.')
  const characters = objList(raw.characters, 6).map((c, i) => ({
    id: str(c.id, 40, { required: `characters[${i}].id` }),
    name: str(c.name, 60, { required: `characters[${i}].name` }),
    role: str(c.role, 160, { fallback: 'A character' }),
    voiceGender: oneOf(c.voiceGender, ['female', 'male'] as const, `characters[${i}].voiceGender`, 'female'),
    color: /^#[0-9a-fA-F]{6}$/.test(String(c.color ?? '')) ? String(c.color) : PALETTE[i % PALETTE.length]!,
  }))
  if (!characters.length) throw new InvalidOutput('Add 2–4 characters.')
  const scenes = objList(raw.scenes, 14).map(scene)
  const story: Story = {
    id,
    title: str(raw.title, 200, { required: 'title' }),
    genre: input.genre,
    cefr: input.cefr,
    synopsisEn: str(raw.synopsisEn, 600, { required: 'synopsisEn' }),
    synopsisVi: str(raw.synopsisVi, 800, { required: 'synopsisVi' }),
    setting: str(raw.setting, 400, { required: 'setting' }),
    characters,
    startSceneId: str(raw.startSceneId, 80, { fallback: scenes[0]?.id ?? 's1' }),
    scenes,
  }
  const [min, max] = SCENE_RANGE[input.length]
  if (scenes.length < Math.max(2, min) || scenes.length > max + 2)
    throw new InvalidOutput(`Write between ${min} and ${max} scenes (you wrote ${scenes.length}).`)
  const ids = new Set(scenes.map((s) => s.id))
  if (ids.size !== scenes.length) throw new InvalidOutput('Scene ids must be unique.')
  if (!ids.has(story.startSceneId)) throw new InvalidOutput(`startSceneId "${story.startSceneId}" is not a scene id.`)
  const chars = new Set(characters.map((c) => c.id))
  for (const s of scenes) {
    const exits = (s.choice ? 1 : 0) + (s.nextSceneId ? 1 : 0) + (s.ending ? 1 : 0)
    if (exits !== 1) throw new InvalidOutput(`Scene ${s.id} must have exactly one of choice/nextSceneId/ending.`)
    if (s.nextSceneId && !ids.has(s.nextSceneId))
      throw new InvalidOutput(`Scene ${s.id} -> unknown scene ${s.nextSceneId}.`)
    for (const o of s.choice?.options ?? [])
      if (!ids.has(o.nextSceneId)) throw new InvalidOutput(`Scene ${s.id} option -> unknown scene ${o.nextSceneId}.`)
    for (const l of s.lines)
      if (l.characterId !== 'narrator' && !chars.has(l.characterId))
        throw new InvalidOutput(`Scene ${s.id} uses unknown characterId "${l.characterId}".`)
  }
  const problems = storyProblems(story)
  if (problems.length) throw new InvalidOutput(`The scene graph is broken: ${problems.join('; ')}.`)
  if (!scenes.some((s) => s.choice)) throw new InvalidOutput('Include at least one choice scene.')
  for (const s of scenes)
    for (const q of s.quiz ?? []) {
      const answer = q.options[q.answerIndex] ?? ''
      if (leaksAnswer(q.prompt, answer))
        throw new InvalidOutput(`Quiz ${q.id}: the question already contains the answer "${answer}".`)
    }
  return story
}

export function parseStoryInput(raw: unknown): StoryInput {
  const b = inObj(raw)
  if (!STORY_GENRES.includes(b.genre as Genre)) throw new BadInput('Thể loại truyện không hợp lệ.')
  if (!CEFR.includes(b.cefr as Cefr)) throw new BadInput('Trình độ không hợp lệ.')
  return {
    genre: b.genre as Genre,
    cefr: b.cefr as Cefr,
    length: inEnum(b.length, ['short', 'medium'] as const, 'short'),
    theme: inStr(b.theme, 'ý tưởng truyện', 160, true),
  }
}

// Prompt viết truyện, chép từ desktop (cinema.story v1)
export function storySystem(input: StoryInput): string {
  const [min, max] = SCENE_RANGE[input.length]
  return [
    'You are a screenwriter creating ORIGINAL interactive mini-films for Vietnamese learners of English.',
    'Never copy or imitate real films, TV series, books, scripts or characters; invent everything. No real celebrities or brands. Keep it friendly and safe (no violence, romance kept light).',
    LEARNER_LINE,
    constraints(input.cefr),
    `Genre: ${input.genre} – ${GENRE_HINTS[input.genre]}. Target level: ${input.cefr}.`,
    input.theme ? `Story idea from the learner: ${input.theme}` : '',
    `Write ${min}–${max} scenes. Each scene has 3–7 short dialogue lines; narrator lines describe the action in present tense.`,
    'Structure rules (very important):',
    '- Every scene has EXACTLY ONE of "nextSceneId", "choice" or "ending" – never two, never none.',
    '- Every nextSceneId must be the id of a scene in the story; startSceneId must exist; no loops (always move forward).',
    '- Every scene must be reachable from the start scene and every path must reach an ending.',
    '- Include 1–2 choice scenes (2–3 options each, qualities great/ok/awkward judged on politeness and naturalness) and 2–3 endings of different types.',
    '- Put a quiz (1–2 comprehension questions) in at least two scenes; the question must not contain its answer.',
    '- Every "characterId" must be "narrator" or the id of a character; 2–4 characters, each with a distinct colour.',
    '- Every line and summary has an accurate, natural Vietnamese translation (with diacritics).',
    '- Add "expressions" to the most useful lines (natural phrases a learner should save).',
    'JSON schema:',
    STORY_SCHEMA_TEXT.replace('<genre>', `"${input.genre}"`).replace('<level>', `"${input.cefr}"`),
    JSON_ONLY,
  ]
    .filter(Boolean)
    .join('\n')
}

const storiesGenerate = task<StoryInput, { story: Story }>({
  parse: parseStoryInput,
  run: async ({ ai, now }, input) => {
    const stamp = now.getTime().toString(36)
    const story = await generateJson(
      ai,
      {
        system: storySystem(input),
        messages: [
          { role: 'user', content: `Write a new ${input.length} ${input.genre} story at ${input.cefr} level.` },
        ],
        temperature: 0.9,
        maxOutputTokens: 12000,
      },
      (raw) => {
        const title = isObj(raw) ? str(raw.title, 200) : ''
        return validateStory(raw, input, `ai-${slugify(title) || 'story'}-${stamp}`)
      },
    )
    return { story }
  },
})

// ——— Bài nghe (ListeningTrackSchema) ———
export interface TrackInput {
  cefr: Cefr
  topic: string
  accent: Accent
  kind: Kind
}

export interface Track {
  id: string
  title: string
  cefr: Cefr
  topic: string
  accent: Accent
  kind: Kind
  speakers: { id: string; name: string; gender: 'female' | 'male' }[]
  lines: { speaker: string; text: string; translationVi: string }[]
  questions: Question[]
  keyVocabulary: {
    word: string
    ipa: string
    pos: string
    meaningVi: string
    meaningEn: string
    example: string
    cefr?: Cefr
  }[]
}

const LENGTH_BY_LEVEL: Record<Cefr, string> = {
  A1: '8–10 short lines (5–9 words each)',
  A2: '8–12 lines (6–12 words each)',
  B1: '10–12 lines (8–16 words each)',
  B2: '10–14 lines (10–20 words each)',
  C1: '10–14 lines (12–24 words each)',
  C2: '10–14 lines (12–26 words each)',
}

const ACCENT_NOTE: Record<Accent, string> = {
  'en-US': 'American English (US spelling, US vocabulary such as "apartment", "check")',
  'en-GB': 'British English (UK spelling, UK vocabulary such as "flat", "bill")',
  'en-AU': 'Australian English (UK spelling, light Australian vocabulary such as "arvo" only if explained by context)',
}

// Kiểm tra chất lượng như desktop (checkGeneratedTrack); trả mô tả lỗi đầu tiên hoặc null
export function checkGeneratedTrack(track: Track): string | null {
  const speakerIds = new Set(track.speakers.map((s) => s.id))
  const unknown = track.lines.find((l) => !speakerIds.has(l.speaker))
  if (unknown) return `Line speaker "${unknown.speaker}" is not listed in speakers.`
  if (track.lines.length < 6) return 'Write at least 6 lines.'
  if (track.kind === 'dialogue' && speakerIds.size < 2) return 'A dialogue needs at least two speakers.'
  const transcript = track.lines.map((l) => l.text).join(' ')
  for (const q of track.questions) {
    const answer = q.options[q.answerIndex] ?? ''
    if (new Set(q.options.map((o) => o.trim().toLowerCase())).size !== q.options.length)
      return `Question "${q.id}" has duplicate options.`
    if (q.type === 'mcq' && answer.trim().length >= 3 && leaksAnswer(q.prompt, answer))
      return `Question "${q.id}" reveals its answer ("${answer}") in the question text.`
    if (
      q.type === 'mcq' &&
      q.prompt.length > 30 &&
      transcript.toLowerCase().includes(q.prompt.toLowerCase().replace(/\?$/, ''))
    )
      return `Question "${q.id}" copies a full line of the transcript; paraphrase it.`
  }
  const idx = track.questions.map((q) => q.answerIndex)
  if (idx.length >= 4 && idx.every((v) => v === idx[0]))
    return 'All correct answers use the same option position; vary them.'
  return null
}

// Kiểm tra và chuẩn hoá bài nghe model viết; lựa chọn của người học không bị ghi đè
export function validateTrack(raw: unknown, input: TrackInput, id: string): Track {
  if (!isObj(raw)) throw new InvalidOutput('Expected one JSON object for the track.')
  const speakers = objList(raw.speakers, 4).map((s, i) => ({
    id: str(s.id, 40, { required: `speakers[${i}].id` }),
    name: str(s.name, 60, { required: `speakers[${i}].name` }),
    gender: oneOf(s.gender, ['female', 'male'] as const, `speakers[${i}].gender`, 'female'),
  }))
  if (!speakers.length) throw new InvalidOutput('Add at least one speaker.')
  const lines = objList(raw.lines, 20).map((l, i) => ({
    speaker: str(l.speaker, 40, { required: `lines[${i}].speaker` }),
    text: str(l.text, 400, { required: `lines[${i}].text` }),
    translationVi: str(l.translationVi, 500, { required: `lines[${i}].translationVi` }),
  }))
  const questions = objList(raw.questions, 6).map((q, i) => question(q, `questions[${i}]`))
  if (questions.length < 3) throw new InvalidOutput('Write 4 comprehension questions.')
  const keyVocabulary = objList(raw.keyVocabulary, 8)
    .map((v) => {
      const cefr = CEFR.includes(v.cefr as Cefr) ? (v.cefr as Cefr) : undefined
      return {
        word: str(v.word, 80),
        ipa: str(v.ipa, 80),
        pos: str(v.pos, 40),
        meaningVi: str(v.meaningVi, 200),
        meaningEn: str(v.meaningEn, 300),
        example: str(v.example, 300),
        ...(cefr ? { cefr } : {}),
      }
    })
    .filter((v) => v.word && v.ipa && v.pos && v.meaningVi && v.meaningEn && v.example)
  if (keyVocabulary.length < 3)
    throw new InvalidOutput('keyVocabulary needs 4–6 complete entries (word, ipa, pos, meaningVi, meaningEn, example).')
  const track: Track = {
    id,
    title: str(raw.title, 200, { required: 'title' }),
    cefr: input.cefr,
    topic: str(raw.topic, 60, { fallback: input.topic }),
    accent: input.accent,
    kind: input.kind,
    speakers,
    lines,
    questions,
    keyVocabulary,
  }
  if (lines.length < 4) throw new InvalidOutput('Write at least 6 lines.')
  const problem = checkGeneratedTrack(track)
  if (problem) throw new InvalidOutput(problem)
  return track
}

export function parseTrackInput(raw: unknown): TrackInput {
  const b = inObj(raw)
  if (!CEFR.includes(b.cefr as Cefr)) throw new BadInput('Trình độ không hợp lệ.')
  const topic = inStr(b.topic, 'chủ đề', 60)
  if (topic.length < 2) throw new BadInput('Chủ đề quá ngắn.')
  return {
    cefr: b.cefr as Cefr,
    topic,
    accent: inEnum(b.accent, ACCENTS, 'en-US'),
    kind: inEnum(b.kind, KINDS, 'dialogue'),
  }
}

// Prompt tạo bài nghe, chép từ desktop (listening.generateTrack v1)
export function trackSystem(input: TrackInput, id: string): string {
  return [
    'You write ORIGINAL listening practice scripts for Vietnamese learners of English (goal: IELTS 6.5 / CEFR B2).',
    LEARNER_LINE,
    constraints(input.cefr),
    'Never copy or imitate copyrighted films, songs, books, podcasts or textbook recordings. Invent names, places and details.',
    `Write a ${input.kind} at CEFR ${input.cefr} about "${input.topic}" in ${ACCENT_NOTE[input.accent]}.`,
    `Length: ${LENGTH_BY_LEVEL[input.cefr]}. Natural spoken English with contractions, fillers only where natural.`,
    'Every line has: speaker (an id from speakers), text (English), translationVi (natural Vietnamese with full diacritics).',
    'speakers: [{id (lowercase slug), name, gender ("female"|"male")}] – a monologue or announcement has one speaker.',
    'questions: 4 comprehension questions answerable ONLY by listening (not from general knowledge).',
    'Use type "mcq" with 3–4 options (or "true-false-ng" with options ["True","False","Not given"]).',
    'Paraphrase in questions: never repeat the exact wording of the answer; vary answerIndex; explanation quotes the key line briefly.',
    'keyVocabulary: 4–6 useful words or phrases from the script: {word, ipa (between slashes), pos, meaningVi, meaningEn, example, cefr}.',
    `Output fields: id ("${id}"), title (short English title), cefr ("${input.cefr}"), topic, accent ("${input.accent}"), kind ("${input.kind}"), speakers, lines, questions (ids "${id}-q1"…), keyVocabulary.`,
    JSON_ONLY,
  ].join('\n')
}

const listeningGenerate = task<TrackInput, { track: Track }>({
  parse: parseTrackInput,
  run: async ({ ai, now }, input) => {
    const id = `ai-${slugify(input.topic) || 'track'}-${now.getTime().toString(36)}`
    const track = await generateJson(
      ai,
      {
        system: trackSystem(input, id),
        messages: [
          { role: 'user', content: `Create the ${input.kind} now. Topic: ${input.topic}. Level: ${input.cefr}.` },
        ],
        temperature: 0.8,
        maxOutputTokens: 6000,
      },
      (raw) => validateTrack(raw, input, id),
    )
    return { track }
  },
})

export const TASKS: Record<string, AiTask> = {
  'stories.generate': storiesGenerate,
  'listening.generate': listeningGenerate,
}
