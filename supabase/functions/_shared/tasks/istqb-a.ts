// Việc AI cho điện thoại – nhóm istqb-a (phân tích ISTQB). Tên việc có tiền tố mảng.
// istqb.assess: viết lời báo cáo đánh giá nghiêm từ bằng chứng điện thoại đã tính (port prompt desktop istqb.assess v2).
// AI chỉ diễn giải: mọi số liệu, nhãn, xu hướng lấy nguyên từ bằng chứng; kết quả được kiểm tra như desktop checkAssessment.
import { generateJson, InvalidOutput, isObj, objList, str, strList } from '../gemini.ts'
import { BadInput, inObj, task, type AiTask } from './types.ts'

const KINDS = ['attempt', 'comparison', 'gaps', 'readiness'] as const
type Kind = (typeof KINDS)[number]
const CONFIDENCES = ['insufficient', 'low', 'moderate', 'high'] as const
type Confidence = (typeof CONFIDENCES)[number]
const READINESS = ['not_ready', 'borderline', 'approaching', 'likely_ready'] as const
const SCORE_TRENDS = ['improving', 'flat', 'declining', 'insufficient'] as const
const VERDICTS = ['improved', 'improved_unverified', 'unchanged', 'regressed'] as const
const STRENGTHS = ['confirmed', 'probable', 'hypothesis'] as const
const SEVERITIES = ['critical', 'high', 'medium'] as const
const CHANGE_TRENDS = ['improved', 'unchanged', 'regressed'] as const
const MISCONCEPTIONS = [
  'definition_confusion',
  'concept_confusion',
  'wording_misread',
  'negative_keyword_missed',
  'scenario_misread',
  'technique_misapplied',
  'calculation_error',
  'logic_error',
] as const

const JSON_ONLY =
  'Respond with a single valid JSON object only – no markdown fences, no commentary. Use exactly the fields described.'

// Từ khen ngợi hoặc hứa kết quả; báo cáo chứa chúng bị loại (như desktop)
export const FLATTERY =
  /(tuyệt vời|xuất sắc|hoàn hảo|rất giỏi|giỏi lắm|làm tốt lắm|(?<!không )chắc chắn (sẽ )?(đỗ|đậu|đạt)|(?<!không )đảm bảo (đỗ|đậu|đạt)|không thể trượt|guarantee|you will pass|excellent|amazing|perfect)/i

// --- Đầu vào: bằng chứng có cấu trúc (không có prompt thô) ---

interface Tally {
  answered: number
  correct: number
}
interface WeakLo {
  lo: string
  chapter: number
  section: string
  mistakes: number
  misconception: string | null
  recurring: boolean
  [k: string]: unknown
}
interface LoChangeEv {
  lo: string
  trend: (typeof CHANGE_TRENDS)[number]
  validated: boolean
  before: Tally
  after: Tally
  [k: string]: unknown
}
export interface AssessEvidenceIn {
  confidence: Confidence
  validatedLos: string[]
  weakLos: WeakLo[]
  patterns: { kind: string; strength: string; [k: string]: unknown }[]
  limitations: string[]
  readiness: { level: (typeof READINESS)[number]; [k: string]: unknown } | null
  trend: { direction: (typeof SCORE_TRENDS)[number]; [k: string]: unknown }
  loChanges: LoChangeEv[]
  comparison: {
    verdict: (typeof VERDICTS)[number]
    repeated: { lo: string }[]
    newlyCorrect: { lo: string; validated: boolean }[]
    unresolved: string[]
    [k: string]: unknown
  } | null
  [k: string]: unknown
}
export interface AssessIn {
  kind: Kind
  evidence: AssessEvidenceIn
  los: Record<string, string>
  loSections: Record<string, string>
}

const LO_ID = /^FL-\d\.\d(\.\d)?$/
const KEY = /^[A-Za-z0-9_.-]{1,40}$/
const MAX_INPUT_CHARS = 60_000

// Sao chép sạch dữ liệu bằng chứng: chỉ JSON thường, khoá ngắn, chuỗi/mảng có giới hạn
function clean(v: unknown, depth = 0): unknown {
  if (v === null || typeof v === 'boolean') return v
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') return v.slice(0, 600)
  if (depth > 6) return null
  if (Array.isArray(v)) return v.slice(0, 40).map((x) => clean(x, depth + 1))
  if (isObj(v)) {
    const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v).slice(0, 40)) if (KEY.test(k)) out[k] = clean(x, depth + 1)
    return out
  }
  return null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const tally = (v: unknown): Tally =>
  isObj(v) ? { answered: num(v.answered), correct: num(v.correct) } : { answered: 0, correct: 0 }

// Bảng LO → chuỗi (nội dung LO hoặc mục syllabus)
function loMap(v: unknown, max: number): Record<string, string> {
  const out: Record<string, string> = {}
  if (!isObj(v)) return out
  for (const [k, x] of Object.entries(v).slice(0, 80))
    if (LO_ID.test(k) && typeof x === 'string') out[k] = x.slice(0, max)
  return out
}

export function parseAssessInput(raw: unknown): AssessIn {
  const o = inObj(raw)
  if (JSON.stringify(o).length > MAX_INPUT_CHARS) throw new BadInput('Bằng chứng gửi lên quá lớn.')
  if (!KINDS.includes(o.kind as Kind)) throw new BadInput('Loại báo cáo không hợp lệ.')
  const kind = o.kind as Kind
  if (!isObj(o.evidence)) throw new BadInput('Thiếu bằng chứng cho báo cáo.')
  const e = clean(o.evidence) as Record<string, unknown>
  if (!CONFIDENCES.includes(e.confidence as Confidence)) throw new BadInput('Độ tin cậy không hợp lệ.')
  const trend = isObj(e.trend) ? e.trend : null
  if (!trend || !SCORE_TRENDS.includes(trend.direction as (typeof SCORE_TRENDS)[number]))
    throw new BadInput('Xu hướng điểm không hợp lệ.')
  const readiness =
    isObj(e.readiness) && READINESS.includes(e.readiness.level as (typeof READINESS)[number])
      ? (e.readiness as AssessEvidenceIn['readiness'])
      : null
  const weakLos: WeakLo[] = objList(e.weakLos, 15)
    .filter((w) => typeof w.lo === 'string')
    .map((w) => ({
      ...w,
      lo: String(w.lo),
      chapter: num(w.chapter),
      section: typeof w.section === 'string' ? w.section : '',
      mistakes: num(w.mistakes),
      misconception: MISCONCEPTIONS.includes(w.misconception as (typeof MISCONCEPTIONS)[number])
        ? String(w.misconception)
        : null,
      recurring: w.recurring === true,
    }))
  const loChanges: LoChangeEv[] = objList(e.loChanges, 30)
    .filter((c) => typeof c.lo === 'string' && CHANGE_TRENDS.includes(c.trend as LoChangeEv['trend']))
    .map((c) => ({
      ...c,
      lo: String(c.lo),
      trend: c.trend as LoChangeEv['trend'],
      validated: c.validated === true,
      before: tally(c.before),
      after: tally(c.after),
    }))
  const ce =
    isObj(e.comparison) && VERDICTS.includes(e.comparison.verdict as (typeof VERDICTS)[number]) ? e.comparison : null
  const comparison: AssessEvidenceIn['comparison'] = ce
    ? {
        ...ce,
        verdict: ce.verdict as (typeof VERDICTS)[number],
        repeated: objList(ce.repeated, 20)
          .filter((x) => typeof x.lo === 'string')
          .map((x) => ({ ...x, lo: String(x.lo) })),
        newlyCorrect: objList(ce.newlyCorrect, 20)
          .filter((x) => typeof x.lo === 'string')
          .map((x) => ({ ...x, lo: String(x.lo), validated: x.validated === true })),
        unresolved: strList(ce.unresolved, 20, 12),
      }
    : null
  return {
    kind,
    evidence: {
      ...e,
      confidence: e.confidence as Confidence,
      validatedLos: strList(e.validatedLos, 80, 12),
      weakLos,
      patterns: objList(e.patterns, 10)
        .filter((p) => typeof p.kind === 'string')
        .map((p) => ({ ...p, kind: String(p.kind), strength: String(p.strength ?? '') })),
      limitations: strList(e.limitations, 8, 400),
      readiness,
      trend: { ...trend, direction: trend.direction as (typeof SCORE_TRENDS)[number] },
      loChanges,
      comparison,
    },
    los: loMap(o.los, 400),
    loSections: loMap(o.loSections, 8),
  }
}

// --- Prompt (nguyên văn desktop istqb.assess v2) ---

export function assessPrompt(input: AssessIn) {
  return {
    system: [
      'You are a strict, evidence-based ISTQB CTFL assessor writing for a Vietnamese learner (Vietnamese text, English',
      'ISTQB terms kept). Your job is to tell the truth about readiness, not to motivate.',
      'Rules:',
      '- Use ONLY the evidence given. Every claim cites the numbers behind it (e.g. "2/6 câu đúng ở FL-4.2.1").',
      '- No praise words, no encouragement filler, no promises of passing. A pass is never guaranteed.',
      '- Never change a computed number, label or trend; copy them exactly where a field asks for them.',
      '- overall: readiness = evidence.readiness.level (null when evidence.readiness is null); scoreTrend =',
      '  evidence.trend.direction; scoreTrendVi cites the trend numbers; masteryVi states evidence.mastery and',
      '  evidence.terminology (or that terminology was not measured) with their limits.',
      '- strengths: ONLY Learning Objectives listed in validatedLos. If that list is empty, strengths is empty.',
      '- weaknesses: ONLY LOs from weakLos, and every LO with recurring=true must be listed. Copy chapter, section,',
      '  mistakes and misconception exactly. severity critical when band is critical or the error recurs.',
      '  correctionVi: a concrete correction of that misconception (what to re-read, how to think differently).',
      '- patterns: keep the given strength label; a one-off error is a hypothesis, never a confirmed weakness.',
      '- improvement: put each LO of evidence.loChanges in the list named by its trend, copying validated; list every',
      '  regressed LO. summaryVi says whether previous weaknesses (wasWeak) improved and whether the improvement was',
      '  validated with new questions. Empty lists when loChanges is empty.',
      '- comparison: ONLY for report type "comparison", otherwise null. verdict = evidence.comparison.verdict. From',
      '  chapters, kLevels and attempts (time, changed answers, late-time accuracy, repeated vs new accuracy) state real',
      '  improvement, no improvement and regression; repeatedMistakes = ALL of evidence.comparison.repeated;',
      '  newKnowledge only from newlyCorrect (copy validated); unresolved only from evidence.comparison.unresolved;',
      '  memorisationVi and timePressureVi from the numbers. If comparable is false, say the scores do not compare',
      '  directly.',
      '- recommendations: a prioritised study plan, most serious gap first. Each: actionVi (what to study), whyVi',
      '  (evidence), sectionRef (the syllabus section of one of its LOs, e.g. "4.2"; "" when it names no LO),',
      '  practiceVi (practice to complete), verifyVi (how to verify understanding, e.g. 3/4 new questions correct),',
      '  reassessVi (when to reassess).',
      '- confidence: exactly the given confidence. Repeat every given limitation in limitationsVi, and add one when',
      '  the evidence is thin.',
      '- Never mention a Learning Objective that is not in the evidence.',
      'JSON shape: {"summaryVi","overall":{"readiness","scoreTrend","scoreTrendVi","masteryVi"},',
      '"strengths":[{"lo","evidenceVi"}],"weaknesses":[{"lo","evidenceVi","severity","chapter","section","mistakes",',
      '"misconception","correctionVi"}],"patterns":[{"kind","evidenceVi","strength"}],"improvement":{"summaryVi",',
      '"improved":[{"lo","validated","noteVi"}],"unchanged":[…],"regressed":[…]},"comparison":null or {"verdict",',
      '"summaryVi","realImprovementVi":[],"noImprovementVi":[],"regressionVi":[],"repeatedMistakes":[{"lo","evidenceVi"}],',
      '"newKnowledge":[{"lo","evidenceVi","validated"}],"unresolved":[{"lo","evidenceVi"}],"memorisationVi",',
      '"timePressureVi"},"recommendations":[{"actionVi","los":[],"whyVi","sectionRef","practiceVi","verifyVi",',
      '"reassessVi"}],"readinessVi","confidence","limitationsVi":[]}',
      JSON_ONLY,
    ].join('\n'),
    messages: [
      {
        role: 'user' as const,
        content: `Report type: ${input.kind}\nEvidence:\n${JSON.stringify(input.evidence, null, 1)}\nLO texts:\n${JSON.stringify(input.los)}`,
      },
    ],
  }
}

// --- Kiểm tra kết quả (thay zod: dựng lại đúng hình, sai thì InvalidOutput để model sửa) ---

export interface AssessmentOut {
  summaryVi: string
  overall: { readiness: string | null; scoreTrend: string; scoreTrendVi: string; masteryVi: string }
  strengths: { lo: string; evidenceVi: string }[]
  weaknesses: {
    lo: string
    evidenceVi: string
    severity: string
    chapter: number
    section: string
    mistakes: number
    misconception: string | null
    correctionVi: string
  }[]
  patterns: { kind: string; evidenceVi: string; strength: string }[]
  improvement: {
    summaryVi: string
    improved: { lo: string; validated: boolean; noteVi: string }[]
    unchanged: { lo: string; validated: boolean; noteVi: string }[]
    regressed: { lo: string; validated: boolean; noteVi: string }[]
  }
  comparison: {
    verdict: string
    summaryVi: string
    realImprovementVi: string[]
    noImprovementVi: string[]
    regressionVi: string[]
    repeatedMistakes: { lo: string; evidenceVi: string }[]
    newKnowledge: { lo: string; evidenceVi: string; validated: boolean }[]
    unresolved: { lo: string; evidenceVi: string }[]
    memorisationVi: string
    timePressureVi: string
  } | null
  recommendations: {
    actionVi: string
    los: string[]
    whyVi: string
    sectionRef: string
    practiceVi: string
    verifyVi: string
    reassessVi: string
  }[]
  readinessVi: string
  confidence: string
  limitationsVi: string[]
}

const need = (v: unknown, name: string, max: number) => str(v, max, { required: name })
function oneOf<T extends string>(v: unknown, allowed: readonly T[], name: string): T {
  if (!allowed.includes(v as T)) throw new InvalidOutput(`Field "${name}" must be one of ${allowed.join(', ')}.`)
  return v as T
}
const int = (v: unknown, name: string) => {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isInteger(n)) throw new InvalidOutput(`Field "${name}" must be an integer.`)
  return n
}
const loOf = (v: unknown, name: string) => need(v, name, 12)
const change = (x: Record<string, unknown>) => ({
  lo: loOf(x.lo, 'improvement.lo'),
  validated: x.validated === true,
  noteVi: need(x.noteVi, 'improvement.noteVi', 400),
})
const loEv = (x: Record<string, unknown>, name: string) => ({
  lo: loOf(x.lo, `${name}.lo`),
  evidenceVi: need(x.evidenceVi, `${name}.evidenceVi`, 400),
})

export function readAssessment(raw: unknown): AssessmentOut {
  if (!isObj(raw)) throw new InvalidOutput('The answer must be one JSON object.')
  const o = isObj(raw.overall) ? raw.overall : null
  if (!o) throw new InvalidOutput('Field "overall" is missing.')
  const imp = isObj(raw.improvement) ? raw.improvement : null
  if (!imp) throw new InvalidOutput('Field "improvement" is missing.')
  const c = isObj(raw.comparison) ? raw.comparison : null
  const recs = objList(raw.recommendations, 8)
  if (!recs.length) throw new InvalidOutput('Field "recommendations" needs at least one item.')
  return {
    summaryVi: need(raw.summaryVi, 'summaryVi', 1500),
    overall: {
      readiness:
        o.readiness === null || o.readiness === undefined ? null : oneOf(o.readiness, READINESS, 'overall.readiness'),
      scoreTrend: oneOf(o.scoreTrend, SCORE_TRENDS, 'overall.scoreTrend'),
      scoreTrendVi: need(o.scoreTrendVi, 'overall.scoreTrendVi', 600),
      masteryVi: need(o.masteryVi, 'overall.masteryVi', 800),
    },
    strengths: objList(raw.strengths, 10).map((x) => loEv(x, 'strengths')),
    weaknesses: objList(raw.weaknesses, 15).map((w) => ({
      ...loEv(w, 'weaknesses'),
      severity: oneOf(w.severity, SEVERITIES, 'weaknesses.severity'),
      chapter: int(w.chapter, 'weaknesses.chapter'),
      section: str(w.section, 8),
      mistakes: int(w.mistakes, 'weaknesses.mistakes'),
      misconception:
        w.misconception === null || w.misconception === undefined
          ? null
          : oneOf(w.misconception, MISCONCEPTIONS, 'weaknesses.misconception'),
      correctionVi: need(w.correctionVi, 'weaknesses.correctionVi', 400),
    })),
    patterns: objList(raw.patterns, 10).map((p) => ({
      kind: need(p.kind, 'patterns.kind', 40),
      evidenceVi: need(p.evidenceVi, 'patterns.evidenceVi', 400),
      strength: oneOf(p.strength, STRENGTHS, 'patterns.strength'),
    })),
    improvement: {
      summaryVi: need(imp.summaryVi, 'improvement.summaryVi', 800),
      improved: objList(imp.improved, 24).map(change),
      unchanged: objList(imp.unchanged, 24).map(change),
      regressed: objList(imp.regressed, 24).map(change),
    },
    comparison: c
      ? {
          verdict: oneOf(c.verdict, VERDICTS, 'comparison.verdict'),
          summaryVi: need(c.summaryVi, 'comparison.summaryVi', 1000),
          realImprovementVi: strList(c.realImprovementVi, 8, 400),
          noImprovementVi: strList(c.noImprovementVi, 8, 400),
          regressionVi: strList(c.regressionVi, 8, 400),
          repeatedMistakes: objList(c.repeatedMistakes, 12).map((x) => loEv(x, 'repeatedMistakes')),
          newKnowledge: objList(c.newKnowledge, 12).map((x) => ({
            ...loEv(x, 'newKnowledge'),
            validated: x.validated === true,
          })),
          unresolved: objList(c.unresolved, 12).map((x) => loEv(x, 'unresolved')),
          memorisationVi: need(c.memorisationVi, 'comparison.memorisationVi', 600),
          timePressureVi: need(c.timePressureVi, 'comparison.timePressureVi', 800),
        }
      : null,
    recommendations: recs.map((r) => ({
      actionVi: need(r.actionVi, 'recommendations.actionVi', 400),
      los: strList(r.los, 8, 12),
      whyVi: need(r.whyVi, 'recommendations.whyVi', 400),
      sectionRef: str(r.sectionRef, 8),
      practiceVi: need(r.practiceVi, 'recommendations.practiceVi', 400),
      verifyVi: need(r.verifyVi, 'recommendations.verifyVi', 400),
      reassessVi: need(r.reassessVi, 'recommendations.reassessVi', 300),
    })),
    readinessVi: need(raw.readinessVi, 'readinessVi', 600),
    confidence: oneOf(raw.confidence, CONFIDENCES, 'confidence'),
    limitationsVi: strList(raw.limitationsVi, 8, 400),
  }
}

// Kiểm tra báo cáo theo bằng chứng (nguyên văn desktop checkAssessment); trả về lỗi hoặc null
export function checkAssessment(input: AssessIn, out: AssessmentOut): string | null {
  const e = input.evidence
  const c = out.comparison
  const changeItems = CHANGE_TRENDS.flatMap((t) => out.improvement[t])
  const all = [
    out.summaryVi,
    out.readinessVi,
    out.overall.scoreTrendVi,
    out.overall.masteryVi,
    ...out.strengths.map((s) => s.evidenceVi),
    ...out.weaknesses.flatMap((w) => [w.evidenceVi, w.correctionVi]),
    ...out.patterns.map((p) => p.evidenceVi),
    out.improvement.summaryVi,
    ...changeItems.map((i) => i.noteVi),
    ...(c
      ? [
          c.summaryVi,
          ...c.realImprovementVi,
          ...c.noImprovementVi,
          ...c.regressionVi,
          ...[...c.repeatedMistakes, ...c.newKnowledge, ...c.unresolved].map((x) => x.evidenceVi),
          c.memorisationVi,
          c.timePressureVi,
        ]
      : []),
    ...out.recommendations.flatMap((r) => [r.actionVi, r.whyVi, r.practiceVi, r.verifyVi, r.reassessVi]),
  ].join('\n')
  if (FLATTERY.test(all)) return 'report uses praise or promises a pass'
  if (out.confidence !== e.confidence) return 'confidence must equal the computed confidence'
  for (const s of out.strengths)
    if (!e.validatedLos.includes(s.lo)) return `strength ${s.lo} is not validated by the evidence`
  const known = new Set(Object.keys(input.los))
  const mentioned = all.match(/FL-\d\.\d\.\d/g) ?? []
  for (const lo of [
    ...mentioned,
    ...out.weaknesses.map((w) => w.lo),
    ...out.recommendations.flatMap((r) => r.los),
    ...changeItems.map((i) => i.lo),
    ...(c ? [...c.repeatedMistakes, ...c.newKnowledge, ...c.unresolved].map((x) => x.lo) : []),
  ])
    if (!known.has(lo)) return `report mentions ${lo}, which is not in the evidence`
  if (/thành thạo|mastery|nắm vững hoàn toàn/i.test(all) && !e.validatedLos.length)
    return 'mastery claimed without validated evidence'
  for (const p of out.patterns) {
    const given = e.patterns.find((x) => x.kind === p.kind)
    if (given && given.strength !== p.strength) return `pattern ${p.kind} must keep strength ${given.strength}`
  }
  if ((e.confidence === 'insufficient' || e.confidence === 'low') && !out.limitationsVi.length)
    return 'thin evidence needs stated limitations'
  if (e.limitations.length > out.limitationsVi.length) return 'every computed limitation must be reported'

  if (out.overall.readiness !== (e.readiness?.level ?? null)) return 'readiness must equal the computed readiness level'
  if (out.overall.scoreTrend !== e.trend.direction) return 'score trend must equal the computed trend'
  const weak = new Map(e.weakLos.map((w) => [w.lo, w]))
  for (const w of out.weaknesses) {
    const g = weak.get(w.lo)
    if (!g) return `weakness ${w.lo} is not a weak LO in the evidence`
    if (w.chapter !== g.chapter || w.section !== g.section)
      return `weakness ${w.lo} must keep chapter ${g.chapter} and section ${g.section}`
    if (w.mistakes !== g.mistakes) return `weakness ${w.lo} must keep ${g.mistakes} mistakes`
    if (w.misconception !== g.misconception) return `weakness ${w.lo} must keep misconception ${g.misconception}`
  }
  for (const g of e.weakLos)
    if (g.recurring && !out.weaknesses.some((w) => w.lo === g.lo)) return `recurring weakness ${g.lo} is missing`
  const changes = new Map(e.loChanges.map((x) => [x.lo, x]))
  for (const t of CHANGE_TRENDS)
    for (const i of out.improvement[t]) {
      const g = changes.get(i.lo)
      if (!g || g.trend !== t) return `${i.lo} is not ${t} in the evidence`
      if (i.validated !== g.validated) return `${i.lo} must keep validated=${g.validated}`
    }
  for (const g of e.loChanges)
    if (g.trend === 'regressed' && !out.improvement.regressed.some((i) => i.lo === g.lo))
      return `regressed ${g.lo} is missing`
  const ce = e.comparison
  if (input.kind === 'comparison' && ce) {
    if (!c) return 'comparison section is missing'
    if (c.verdict !== ce.verdict) return 'comparison verdict must equal the computed verdict'
    const repeated = new Set(ce.repeated.map((x) => x.lo))
    for (const x of c.repeatedMistakes)
      if (!repeated.has(x.lo)) return `${x.lo} is not a repeated mistake in the evidence`
    for (const lo of repeated)
      if (!c.repeatedMistakes.some((x) => x.lo === lo)) return `repeated mistake ${lo} is missing`
    const fresh = new Map(ce.newlyCorrect.map((x) => [x.lo, x]))
    for (const x of c.newKnowledge) {
      const g = fresh.get(x.lo)
      if (!g) return `${x.lo} is not newly correct in the evidence`
      if (x.validated !== g.validated) return `${x.lo} must keep validated=${g.validated}`
    }
    for (const x of c.unresolved)
      if (!ce.unresolved.includes(x.lo)) return `${x.lo} is not an unresolved weakness in the evidence`
  } else if (c) return 'only a comparison report has a comparison section'
  const sections = new Set(Object.values(input.loSections))
  for (const r of out.recommendations) {
    const own = r.los.map((lo) => input.loSections[lo]).filter(Boolean)
    const ok = own.length
      ? own.includes(r.sectionRef)
      : r.sectionRef === '' || sections.has(r.sectionRef) || /^[1-6]$/.test(r.sectionRef)
    if (!ok) return `recommendation section "${r.sectionRef}" does not belong to its LOs`
  }
  return null
}

// Tên model đang chạy (Gemini thật có thuộc tính model; bản giả khi test thì không)
const modelName = (ai: unknown) => {
  const m = (ai as { model?: unknown }).model
  return typeof m === 'string' && m ? m.slice(0, 80) : 'gemini'
}

export const assessTask = task<AssessIn, { report: AssessmentOut; provider: string; model: string }>({
  parse: parseAssessInput,
  run: async ({ ai }, input) => {
    const report = await generateJson(
      ai,
      { ...assessPrompt(input), temperature: 0.2, maxOutputTokens: 7000 },
      (raw) => {
        const out = readAssessment(raw)
        const problem = checkAssessment(input, out)
        if (problem) throw new InvalidOutput(`${problem}.`)
        return out
      },
    )
    return { report, provider: 'gemini', model: modelName(ai) }
  },
})

export const TASKS: Record<string, AiTask> = {
  'istqb.assess': assessTask,
}
