// Việc AI cho điện thoại – nhóm en-path (lộ trình, coach). Prompt chép từ desktop, giữ nguyên dạng JSON trả về
import { validateAdvice as coachValidateAdvice, type CoachAdvice as CoachAdviceOut } from '../coach.ts'
import * as coachGemini from '../gemini.ts'
import { generateJson, InvalidOutput, isObj, str } from '../gemini.ts'
import * as coachTypes from './types.ts'
import { BadInput, inEnum, inNum, inObj, inStr, inStrList, task, type AiTask } from './types.ts'

// ===== journey =====
// Lộ trình 12 tuần và ước lượng viết/nói của bài xếp lớp (port journey/main/prompts.ts)
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
type Cefr = (typeof CEFR)[number]
const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking'] as const
type Skill = (typeof SKILLS)[number]
const ROUTINE_SKILLS = [...SKILLS, 'cinema', 'review'] as const
const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'

// Chỉ dẫn ngôn ngữ giải thích mặc định của desktop ('mixed') theo trình độ
function languageInstruction(level: Cefr): string {
  return level === 'A1' || level === 'A2'
    ? 'Write explanations mainly in Vietnamese (tiếng Việt có dấu) with key English phrases; keep English examples in English.'
    : 'Write explanations in English, adding a short Vietnamese gloss (tiếng Việt có dấu) for difficult points.'
}

interface Learner {
  overallCefr: Cefr
  targetCefr: Cefr
  interests: string[]
  purposes: string[]
}

// Dòng hồ sơ người học như gateway desktop
function learnerLine(l: Learner): string {
  const interests = l.interests.length ? ` Interests: ${l.interests.slice(0, 6).join(', ')}.` : ''
  const purposes = l.purposes.length ? ` Goals: ${l.purposes.slice(0, 4).join(', ')}.` : ''
  return `The learner is Vietnamese, overall CEFR ${l.overallCefr}, aiming for ${l.targetCefr} (≈ IELTS 6.5).${interests}${purposes}`
}

const inCefr = (v: unknown, fallback: Cefr = 'A1') => inEnum(v, CEFR, fallback)

// Hồ sơ người học gửi kèm (chỉ các trường có cấu trúc)
function parseLearner(o: Record<string, unknown>): Learner {
  return {
    overallCefr: inCefr(o.overallCefr, 'A2'),
    targetCefr: inCefr(o.targetCefr, 'B2'),
    interests: inStrList(o.interests, 20, 40),
    purposes: inStrList(o.purposes, 12, 40),
  }
}

// Số hữu hạn trong khoảng, sai thì InvalidOutput
function outNum(v: unknown, name: string, min: number, max: number, int = false): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n)))
    throw new InvalidOutput(`Field "${name}" must be a number between ${min} and ${max}.`)
  return n
}

// Danh sách chuỗi có số phần tử min..max
function outList(v: unknown, name: string, min: number, max: number, maxLen: number): string[] {
  const xs = (Array.isArray(v) ? v : []).map((x) => str(x, maxLen)).filter(Boolean)
  if (xs.length < min) throw new InvalidOutput(`Field "${name}" needs at least ${min} item(s).`)
  return xs.slice(0, max)
}

const outCefr = (v: unknown, name: string): Cefr => {
  const s = typeof v === 'string' ? v.trim().toUpperCase() : ''
  if (!(CEFR as readonly string[]).includes(s))
    throw new InvalidOutput(`Field "${name}" must be one of ${CEFR.join(', ')}.`)
  return s as Cefr
}

const outSkills = (v: unknown, name: string, max: number): Skill[] => {
  const xs = [
    ...new Set((Array.isArray(v) ? v : []).filter((x): x is Skill => (SKILLS as readonly unknown[]).includes(x))),
  ]
  if (!xs.length) throw new InvalidOutput(`Field "${name}" needs 1–${max} of ${SKILLS.join(', ')}.`)
  return xs.slice(0, max)
}

export interface RoadmapTaskInput extends Learner {
  displayName: string
  dailyMinutes: number
  learningStyle: string
  targetIelts: number | null
  skills: { skill: Skill; cefr: Cefr; score: number }[]
  grammarTopics: string[]
  projection: {
    currentCefr: Cefr
    hoursNeeded: number
    estimatedWeeks: number
    milestones: { cefr: Cefr; week: number }[]
  }
}

export interface RoadmapTaskOutput {
  summary: {
    headline: string
    shortTermGoals: string[]
    longTermGoals: string[]
    prioritySkills: Skill[]
    milestones: { title: string; week: number; cefr?: Cefr }[]
    projection: { currentCefr: Cefr; targetCefr: Cefr; hoursNeeded: number; estimatedWeeks: number; note: string }
    dailyRoutine: { skill: (typeof ROUTINE_SKILLS)[number]; minutes: number; activity: string }[]
    interestThemes: string[]
  }
  weeks: { weekIndex: number; theme: string; focusSkills: Skill[]; objectives: string[] }[]
}

// Kiểm tra lộ trình như RoadmapAiSchema của desktop
export function validateRoadmap(raw: unknown): RoadmapTaskOutput {
  if (!isObj(raw) || !isObj(raw.summary)) throw new InvalidOutput('Expected { summary, weeks }.')
  const s = raw.summary
  const p = isObj(s.projection) ? s.projection : {}
  const routine = (Array.isArray(s.dailyRoutine) ? s.dailyRoutine : []).filter(isObj).map((r, i) => {
    const skill = typeof r.skill === 'string' ? r.skill.trim() : ''
    if (!(ROUTINE_SKILLS as readonly string[]).includes(skill))
      throw new InvalidOutput(`dailyRoutine[${i}].skill must be one of ${ROUTINE_SKILLS.join(', ')}.`)
    return {
      skill: skill as (typeof ROUTINE_SKILLS)[number],
      minutes: Math.round(outNum(r.minutes, `dailyRoutine[${i}].minutes`, 1, 120)),
      activity: str(r.activity, 160, { required: `dailyRoutine[${i}].activity` }),
    }
  })
  if (routine.length < 2) throw new InvalidOutput('dailyRoutine needs 2–6 items.')
  const weeks = (Array.isArray(raw.weeks) ? raw.weeks : []).filter(isObj).map((w, i) => ({
    weekIndex: Math.round(outNum(w.weekIndex, `weeks[${i}].weekIndex`, 1, 12)),
    theme: str(w.theme, 120, { required: `weeks[${i}].theme` }),
    focusSkills: outSkills(w.focusSkills, `weeks[${i}].focusSkills`, 3),
    objectives: outList(w.objectives, `weeks[${i}].objectives`, 3, 7, 200),
  }))
  if (weeks.length !== 12) throw new InvalidOutput('weeks must have exactly 12 items.')
  return {
    summary: {
      headline: str(s.headline, 200, { required: 'summary.headline' }),
      shortTermGoals: outList(s.shortTermGoals, 'summary.shortTermGoals', 1, 5, 300),
      longTermGoals: outList(s.longTermGoals, 'summary.longTermGoals', 1, 5, 300),
      prioritySkills: outSkills(s.prioritySkills, 'summary.prioritySkills', 3),
      milestones: (Array.isArray(s.milestones) ? s.milestones : [])
        .filter(isObj)
        .slice(0, 8)
        .map((m, i) => {
          const cefr =
            typeof m.cefr === 'string' && (CEFR as readonly string[]).includes(m.cefr) ? (m.cefr as Cefr) : null
          return {
            title: str(m.title, 160, { required: `milestones[${i}].title` }),
            week: Math.round(outNum(m.week, `milestones[${i}].week`, 1, 520)),
            ...(cefr ? { cefr } : {}),
          }
        }),
      projection: {
        currentCefr: outCefr(p.currentCefr, 'projection.currentCefr'),
        targetCefr: outCefr(p.targetCefr, 'projection.targetCefr'),
        hoursNeeded: outNum(p.hoursNeeded, 'projection.hoursNeeded', 0, 5000),
        estimatedWeeks: outNum(p.estimatedWeeks, 'projection.estimatedWeeks', 0, 1000),
        note: str(p.note, 400),
      },
      dailyRoutine: routine.slice(0, 6),
      interestThemes: outList(s.interestThemes, 'summary.interestThemes', 1, 8, 60),
    },
    weeks,
  }
}

const roadmapTask = task<RoadmapTaskInput, RoadmapTaskOutput>({
  parse(raw) {
    const o = inObj(raw)
    const pr = isObj(o.projection) ? o.projection : {}
    const skills = (Array.isArray(o.skills) ? o.skills : [])
      .filter(isObj)
      .slice(0, 6)
      .map((s) => ({
        skill: inEnum(s.skill, SKILLS, 'vocabulary'),
        cefr: inCefr(s.cefr),
        score: Math.round(inNum(s.score, 0, 100, 0)),
      }))
    if (!skills.length) throw new BadInput('Thiếu trình độ các kỹ năng.')
    return {
      ...parseLearner(o),
      displayName: inStr(o.displayName, 'tên', 60, true),
      dailyMinutes: Math.round(inNum(o.dailyMinutes, 5, 240, 20)),
      learningStyle: inStr(o.learningStyle, 'phong cách học', 30, true) || 'mixed',
      targetIelts: o.targetIelts == null || o.targetIelts === '' ? null : inNum(o.targetIelts, 0, 9, 6.5),
      skills,
      grammarTopics: inStrList(o.grammarTopics, 24, 120),
      projection: {
        currentCefr: inCefr(pr.currentCefr),
        hoursNeeded: Math.round(inNum(pr.hoursNeeded, 0, 5000, 0)),
        estimatedWeeks: Math.round(inNum(pr.estimatedWeeks, 0, 1000, 0)),
        milestones: (Array.isArray(pr.milestones) ? pr.milestones : [])
          .filter(isObj)
          .slice(0, 6)
          .map((m) => ({ cefr: inCefr(m.cefr), week: Math.round(inNum(m.week, 1, 520, 1)) })),
      },
    }
  },
  run: ({ ai }, input) =>
    generateJson(
      ai,
      {
        temperature: 0.5,
        maxOutputTokens: 4000,
        system: [
          'You are an expert English learning coach who designs study plans for Vietnamese adults going from zero English to IELTS 6.5 (CEFR B2).',
          learnerLine(input),
          languageInstruction(input.overallCefr),
          'Design a realistic, motivating 12-week roadmap personalised to the learner profile below.',
          'Rules:',
          '- Keep the projection numbers exactly as given (they come from guided-learning-hour estimates); you may rephrase the note.',
          '- prioritySkills: the 2–3 weakest or most important skills for the learner goals.',
          '- Each week: a theme drawn from the learner interests, 1–3 focusSkills, 4–6 concrete, measurable objectives that use the app features',
          '  (Vocabulary bank & flashcards, Grammar Kingdom, Listening Lab dictation, Speaking shadowing/role-play, Reading Adventure, Writing Workshop, Cinema Mode stories, AI Tutor).',
          '- Progress gradually: weeks 1–4 build habits and foundations, 5–8 widen range, 9–12 consolidate and test (mini mock tasks).',
          '- dailyRoutine minutes must add up to the learner daily minutes.',
          '- Milestones: one per CEFR level step using the given weeks, plus optional habit milestones.',
          'Output fields: { summary: { headline, shortTermGoals[], longTermGoals[], prioritySkills[], milestones[{title, week, cefr?}],',
          '  projection{currentCefr, targetCefr, hoursNeeded, estimatedWeeks, note}, dailyRoutine[{skill (one of vocabulary|grammar|reading|listening|writing|speaking|cinema|review), minutes, activity}], interestThemes[] },',
          '  weeks: [12 × { weekIndex (1..12), theme, focusSkills[], objectives[] }] }',
          JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: JSON.stringify({
              name: input.displayName || 'Learner',
              dailyMinutes: input.dailyMinutes,
              learningStyle: input.learningStyle,
              targetCefr: input.targetCefr,
              targetIelts: input.targetIelts,
              purposes: input.purposes,
              interests: input.interests,
              skills: input.skills,
              projection: input.projection,
              grammarTopicsInOrder: input.grammarTopics,
            }),
          },
        ],
      },
      validateRoadmap,
    ),
})

export interface PlacementOutput {
  cefr: Cefr
  score: number
  strengths: string[]
  improvements: string[]
  comment: string
}

// Kiểm tra ước lượng viết/nói như PlacementEstimateSchema
export function validatePlacement(raw: unknown): PlacementOutput {
  if (!isObj(raw)) throw new InvalidOutput('Expected a JSON object.')
  return {
    cefr: outCefr(raw.cefr, 'cefr'),
    score: Math.round(outNum(raw.score, 'score', 0, 100)),
    strengths: (Array.isArray(raw.strengths) ? raw.strengths : [])
      .map((x) => str(x, 240))
      .filter(Boolean)
      .slice(0, 4),
    improvements: (Array.isArray(raw.improvements) ? raw.improvements : [])
      .map((x) => str(x, 240))
      .filter(Boolean)
      .slice(0, 4),
    comment: str(raw.comment, 600, { required: 'comment' }),
  }
}

interface WritingPlacementIn extends Learner {
  task: string
  text: string
  level: Cefr
}

const writingPlacement = task<WritingPlacementIn, PlacementOutput>({
  parse(raw) {
    const o = inObj(raw)
    const text = inStr(o.text, 'bài viết', 3000)
    if (text.length < 20) throw new BadInput('Bài viết quá ngắn.')
    return { ...parseLearner(o), task: inStr(o.task, 'đề bài', 400), text, level: inCefr(o.level, 'A2') }
  },
  run: ({ ai }, input) =>
    generateJson(
      ai,
      {
        temperature: 0.2,
        maxOutputTokens: 1200,
        system: [
          'You are a certified CEFR writing examiner. Estimate the CEFR level (A1–C2) of a short placement text written by a Vietnamese learner.',
          'Judge range, accuracy, cohesion and task completion. A short text cannot show C1/C2 unless it is clearly sophisticated and accurate.',
          'score (0–100) = how secure the learner is inside that level.',
          'strengths and improvements: up to 3 short items each. comment: 1–2 encouraging sentences.',
          languageInstruction(input.level),
          'Fields: cefr, score, strengths[], improvements[], comment.',
          JSON_ONLY,
        ].join('\n'),
        messages: [{ role: 'user', content: `Task: ${input.task}\n\nLearner text:\n"""${input.text}"""` }],
      },
      validatePlacement,
    ),
})

interface SpeakingPlacementIn extends Learner {
  task: string
  transcript: string
  durationSec: number
  wordsPerMinute: number | null
  level: Cefr
}

const speakingPlacement = task<SpeakingPlacementIn, PlacementOutput>({
  parse(raw) {
    const o = inObj(raw)
    return {
      ...parseLearner(o),
      task: inStr(o.task, 'đề bài', 400),
      transcript: inStr(o.transcript, 'bản ghi', 3000),
      durationSec: inNum(o.durationSec, 1, 600, 30),
      wordsPerMinute: o.wordsPerMinute == null ? null : Math.round(inNum(o.wordsPerMinute, 0, 400, 0)),
      level: inCefr(o.level, 'A2'),
    }
  },
  run: ({ ai }, input) =>
    generateJson(
      ai,
      {
        temperature: 0.2,
        maxOutputTokens: 1200,
        system: [
          'You are a CEFR speaking examiner. You receive an automatic transcript of a short spoken answer by a Vietnamese learner,',
          'plus its duration and speaking rate. Estimate the CEFR speaking level (A1–C2) from range, accuracy, fluency and coherence.',
          'Transcripts lose pronunciation detail, so be cautious and never go above what the transcript clearly shows.',
          'score (0–100) = security inside the level. strengths/improvements: up to 3 short items. comment: 1–2 encouraging sentences.',
          languageInstruction(input.level),
          'Fields: cefr, score, strengths[], improvements[], comment.',
          JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: `Task: ${input.task}\nDuration: ${Math.round(input.durationSec)} s, rate: ${input.wordsPerMinute ?? 'unknown'} wpm\nTranscript:\n"""${input.transcript}"""`,
          },
        ],
      },
      validatePlacement,
    ),
})

const JOURNEY_TASKS: Record<string, AiTask> = {
  'journey.roadmap': roadmapTask,
  'journey.writingPlacement': writingPlacement,
  'journey.speakingPlacement': speakingPlacement,
}
// ===== end journey =====

// ===== coach =====
// AI Coach (port coach/main/prompts.ts): điện thoại tự tính thống kê thói quen, gửi bản gọn; server dựng prompt
const COACH_ROLE =
  'You are an expert, warm English-learning coach for a Vietnamese adult preparing for IELTS (goal band 6.5). ' +
  'You analyse the learner’s real study-habit data and give concrete, actionable advice. Never invent numbers that are not in the data.'
const COACH_VI_FIRST =
  'Write every text field primarily in Vietnamese (tiếng Việt có dấu), addressing the learner as "bạn"; keep English terms like IELTS Band in English.'
const COACH_JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'
const COACH_SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking'] as const
const COACH_CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
const COACH_DATE = /^\d{4}-\d{2}-\d{2}$/

// Dữ liệu số liệu có cấu trúc (chỉ số, chuỗi ngắn, mảng/đối tượng nhỏ), không nhận văn bản dài làm prompt
export function coachData(v: unknown, depth = 0): unknown {
  if (v === null || typeof v === 'boolean') return v
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null
  if (typeof v === 'string') return v.slice(0, 160)
  if (depth >= 4) return null
  if (Array.isArray(v)) return v.slice(0, 40).map((x) => coachData(x, depth + 1))
  if (typeof v === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 48)) {
      if (/^[A-Za-z][\w-]{0,40}$/.test(k)) out[k] = coachData(x, depth + 1)
    }
    return out
  }
  return null
}

// Thống kê gọn của một kỳ, giới hạn kích thước
function coachStats(v: unknown, name: string): Record<string, unknown> {
  const o = coachData(coachTypes.inObj(v)) as Record<string, unknown>
  if (JSON.stringify(o).length > 12_000) throw new coachTypes.BadInput(`${name} quá lớn.`)
  return o
}

// Dòng mô tả người học dựng từ dữ liệu có cấu trúc
function coachLearnerLine(overall: string, target: number | null, goal: number): string {
  return `Learner: overall CEFR ${overall}, target IELTS ${target ?? 6.5}, daily study goal ${goal} minutes.`
}

interface CoachAdviceIn {
  stats: Record<string, unknown>
  planDates: string[]
  targetIelts: number | null
  dailyGoalMinutes: number
  overallCefr: string
  skills: { skill: string; cefr: string }[]
  draft: { headline: string; concerns: string[] }
}

const coachAdvice = coachTypes.task<CoachAdviceIn, CoachAdviceOut>({
  parse(raw) {
    const o = coachTypes.inObj(raw)
    const planDates = coachTypes.inStrList(o.planDates, 7, 10).filter((d) => COACH_DATE.test(d))
    if (!planDates.length) throw new coachTypes.BadInput('Thiếu ngày của kế hoạch.')
    const t = o.targetIelts == null || o.targetIelts === '' ? null : coachTypes.inNum(o.targetIelts, 0, 9, 6.5)
    const draft = o.draft && typeof o.draft === 'object' ? (o.draft as Record<string, unknown>) : {}
    return {
      stats: coachStats(o.stats, 'Thống kê'),
      planDates,
      targetIelts: t,
      dailyGoalMinutes: Math.round(coachTypes.inNum(o.dailyGoalMinutes, 5, 240, 20)),
      overallCefr: coachTypes.inEnum(o.overallCefr, COACH_CEFR, 'B1'),
      skills: (Array.isArray(o.skills) ? o.skills : [])
        .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
        .map((x) => ({
          skill: coachTypes.inEnum(x.skill, COACH_SKILLS, 'vocabulary'),
          cefr: coachTypes.inEnum(x.cefr, COACH_CEFR, 'A1'),
        }))
        .slice(0, 6),
      draft: {
        headline: coachTypes.inStr(draft.headline, 'tiêu đề nháp', 200, true),
        concerns: coachTypes.inStrList(draft.concerns, 6, 300),
      },
    }
  },
  async run({ ai }, input) {
    const offline: CoachAdviceOut = {
      headline: input.draft.headline,
      summary: '',
      strengths: [],
      concerns: input.draft.concerns,
      recommendations: [],
      bestStudyTimes: [],
      nextPeriodPlan: [],
      motivation: '',
      ieltsOutlook: '',
    }
    const ctx = {
      planDates: input.planDates,
      overallCefr: input.overallCefr as (typeof COACH_CEFR)[number],
      targetIelts: input.targetIelts,
      dailyGoalMinutes: input.dailyGoalMinutes,
      dueCards: 0,
    }
    return coachGemini.generateJson(
      ai,
      {
        temperature: 0.5,
        maxOutputTokens: 3000,
        system: [
          COACH_ROLE,
          coachLearnerLine(input.overallCefr, input.targetIelts, input.dailyGoalMinutes),
          COACH_VI_FIRST,
          'Output fields: headline (≤ 15 words), summary (3–4 sentences interpreting the numbers and the changes vs the previous period), ' +
            'strengths[] and concerns[] (habit-based, 1–5 items each), recommendations[] (2–5 items: title, why (cite the data), action (specific, doable today), ' +
            'route (one of /listening /speaking /reading /writing /grammar /vocabulary /vocabulary/review /cinema /tutor /journey /coach/schedule), minutes), ' +
            'bestStudyTimes[] (plain strings such as "19:00–21:00 – lý do", based on preferredHours), ' +
            `nextPeriodPlan[] (exactly one entry for each of these dates: ${input.planDates.join(', ')}; ` +
            'fields day, focus, modules (1–3 of listening, speaking, reading, writing, grammar, vocabulary, cinema, tutor; prioritise the weakest skills), ' +
            'activities (1–4 short items), minutes (close to the daily goal)), motivation (1–2 sentences), ieltsOutlook (realistic, 1–3 sentences).',
          COACH_JSON_ONLY,
        ].join('\n'),
        messages: [
          {
            role: 'user',
            content: JSON.stringify({
              habitStats: input.stats,
              skillLevels: input.skills,
              targetIelts: input.targetIelts ?? 6.5,
              ruleBasedDraft: input.draft,
            }),
          },
        ],
      },
      (raw) => coachValidateAdvice(raw, ctx, offline),
    )
  },
})

interface CoachAskIn {
  question: string
  stats: Record<string, unknown>
  last28: Record<string, unknown>
}

const coachAsk = coachTypes.task<CoachAskIn, { answer: string }>({
  parse(raw) {
    const o = coachTypes.inObj(raw)
    const question = coachTypes.inStr(o.question, 'câu hỏi', 500)
    if (question.length < 2) throw new coachTypes.BadInput('Câu hỏi quá ngắn.')
    return { question, stats: coachStats(o.stats, 'Thống kê'), last28: coachStats(o.last28, 'Thống kê 28 ngày') }
  },
  async run({ ai }, input) {
    const text = await ai.generate({
      temperature: 0.5,
      maxOutputTokens: 900,
      system: [
        COACH_ROLE,
        COACH_VI_FIRST,
        'Answer the learner’s question about their study habits using ONLY the data provided (the selected period and the last 28 days). ' +
          'Be specific (cite numbers), then give 1–3 concrete next steps. Plain text, short paragraphs or "- " bullets, ≤ 180 words.',
      ].join('\n'),
      messages: [
        {
          role: 'user',
          content: `Data: ${JSON.stringify({ period: input.stats, last28Days: input.last28 })}\n\nQuestion: ${input.question}`,
        },
      ],
    })
    const answer = text
      .replace(/\*\*|__|^#+\s*/gm, '')
      .trim()
      .slice(0, 4000)
    if (!answer) throw new coachGemini.AiError('bad_response', 'empty answer')
    return { answer }
  },
})

const COACH_TASKS: Record<string, AiTask> = { 'coach.advice': coachAdvice, 'coach.ask': coachAsk }
// ===== end coach =====

export const TASKS: Record<string, AiTask> = { ...JOURNEY_TASKS, ...COACH_TASKS }
