// Deterministic assessment engine of the ISTQB module. Everything the AI reports say is computed here first, from
// stored attempts only; the AI may explain these numbers but never change them. Pure functions (no DB, no AI), so
// they run in main, in the renderer and in tests.
import type { AttemptItem, AttemptRecord, BlueprintGroup, KLevel, Misconception, Question, SyllabusLo } from './types'

/** Version of the scoring and assessment rules; stored with every attempt and report. */
export const SCORING_VERSION = 'ctfl-4.0.1/scoring-1'
export const CRITERIA_VERSION = 'assessment-criteria-1'

// ---------- mastery bands (internal learning indicators, NOT official ISTQB grades) ----------
export type MasteryBand = 'critical' | 'weak' | 'basic' | 'good' | 'strong' | 'potential'
export const MASTERY_BANDS: { band: MasteryBand; min: number; vi: string; en: string }[] = [
  {
    band: 'potential',
    min: 95,
    vi: 'Có thể đã thành thạo – cần kiểm chứng lặp lại',
    en: 'Potential mastery, requires repeated validation',
  },
  { band: 'strong', min: 85, vi: 'Hiểu vững', en: 'Strong understanding' },
  { band: 'good', min: 75, vi: 'Hiểu khá – cần kiểm chứng', en: 'Good understanding, needs validation' },
  { band: 'basic', min: 65, vi: 'Hiểu cơ bản, chưa ổn định', en: 'Basic understanding, inconsistent' },
  { band: 'weak', min: 50, vi: 'Hiểu yếu', en: 'Weak understanding' },
  { band: 'critical', min: 0, vi: 'Lỗ hổng kiến thức nghiêm trọng', en: 'Critical knowledge gap' },
]
/** Evidence required before a "strong"/"potential" band is shown as such (otherwise it is capped at "good"). */
export const MASTERY_GATES = { minSessions: 3, minUnseenAnswered: 4, minAnswered: 6 }

export const bandOf = (pct: number): MasteryBand => (MASTERY_BANDS.find((b) => pct >= b.min) ?? MASTERY_BANDS[5]!).band

export type Confidence = 'insufficient' | 'low' | 'moderate' | 'high'
export const CONFIDENCE_VI: Record<Confidence, string> = {
  insufficient: 'Chưa đủ dữ liệu',
  low: 'Độ tin cậy thấp',
  moderate: 'Độ tin cậy trung bình',
  high: 'Độ tin cậy cao',
}
export const confidenceOf = (answered: number, sessions: number): Confidence =>
  answered < 3
    ? 'insufficient'
    : answered < 6 || sessions < 2
      ? 'low'
      : answered < 12 || sessions < 3
        ? 'moderate'
        : 'high'

// ---------- scoring ----------
export const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))
export const isCorrect = (it: Pick<AttemptItem, 'given' | 'correct'>) =>
  it.given.length > 0 && sameSet(it.given, it.correct)
export const isSkipped = (it: Pick<AttemptItem, 'given'>) => it.given.length === 0

export function scoreItems(items: AttemptItem[]) {
  const score = items.filter(isCorrect).length
  return { score, max: items.length }
}

// ---------- per-LO mastery ----------
export interface LoMastery {
  lo: string
  chapter: number
  k: KLevel
  answered: number
  correct: number
  pct: number
  sessions: number
  distinctQuestions: number
  /** Answers to questions the learner had never seen before (the honest measure of understanding). */
  unseenAnswered: number
  unseenCorrect: number
  /** Correct answers on questions seen before (could be memory). */
  repeatAnswered: number
  repeatCorrect: number
  /** Wrong in two or more different sessions. */
  recurringError: boolean
  misconceptions: Partial<Record<Misconception, number>>
  band: MasteryBand
  /** Band after the evidence gates (a high score with little evidence is capped at "good"). */
  shownBand: MasteryBand
  gated: boolean
  confidence: Confidence
  lastAt: string | null
}

const submitted = (a: AttemptRecord[]) =>
  a.filter((x) => x.status === 'submitted').sort((x, y) => (x.submittedAt ?? '').localeCompare(y.submittedAt ?? ''))

export function masteryByLo(attempts: AttemptRecord[], los: SyllabusLo[]): LoMastery[] {
  const done = submitted(attempts)
  return los.map((lo) => {
    let answered = 0
    let correct = 0
    let unseenAnswered = 0
    let unseenCorrect = 0
    let repeatAnswered = 0
    let repeatCorrect = 0
    const sessions = new Set<string>()
    const wrongSessions = new Set<string>()
    const qs = new Set<string>()
    const misconceptions: Partial<Record<Misconception, number>> = {}
    let lastAt: string | null = null
    for (const a of done)
      for (const it of a.items) {
        if (it.lo !== lo.id || isSkipped(it)) continue
        const ok = isCorrect(it)
        answered++
        if (ok) correct++
        sessions.add(a.id)
        qs.add(it.qid)
        lastAt = a.submittedAt
        if (it.seenBefore === 0) {
          unseenAnswered++
          if (ok) unseenCorrect++
        } else {
          repeatAnswered++
          if (ok) repeatCorrect++
        }
        if (!ok) {
          wrongSessions.add(a.id)
          for (const g of it.given) {
            const tag = it.misconceptions[g]
            if (tag) misconceptions[tag] = (misconceptions[tag] ?? 0) + 1
          }
        }
      }
    const pct = answered ? Math.round((correct / answered) * 100) : 0
    const band = bandOf(pct)
    const enough =
      sessions.size >= MASTERY_GATES.minSessions &&
      unseenAnswered >= MASTERY_GATES.minUnseenAnswered &&
      answered >= MASTERY_GATES.minAnswered &&
      wrongSessions.size < 2
    const gated = (band === 'strong' || band === 'potential') && !enough
    return {
      lo: lo.id,
      chapter: lo.chapter,
      k: lo.k,
      answered,
      correct,
      pct,
      sessions: sessions.size,
      distinctQuestions: qs.size,
      unseenAnswered,
      unseenCorrect,
      repeatAnswered,
      repeatCorrect,
      recurringError: wrongSessions.size >= 2,
      misconceptions,
      band,
      shownBand: gated ? 'good' : band,
      gated,
      confidence: confidenceOf(answered, sessions.size),
      lastAt,
    }
  })
}

export interface GroupStat {
  key: string
  answered: number
  correct: number
  pct: number
  band: MasteryBand
  confidence: Confidence
}

const group = (key: string, items: { ok: boolean; session: string }[]): GroupStat => {
  const answered = items.length
  const correct = items.filter((x) => x.ok).length
  const pct = answered ? Math.round((correct / answered) * 100) : 0
  return {
    key,
    answered,
    correct,
    pct,
    band: bandOf(pct),
    confidence: confidenceOf(answered, new Set(items.map((x) => x.session)).size),
  }
}

/** Chapter and K-level results over the given attempts (skipped questions count as wrong, as in the exam). */
export function breakdown(attempts: AttemptRecord[]) {
  const done = submitted(attempts)
  const rows = done.flatMap((a) => a.items.map((it) => ({ it, ok: isCorrect(it), session: a.id })))
  const chapters = [1, 2, 3, 4, 5, 6].map((c) =>
    group(
      `${c}`,
      rows.filter((r) => r.it.chapter === c),
    ),
  )
  const kLevels = ([1, 2, 3] as const).map((k) =>
    group(
      `K${k}`,
      rows.filter((r) => r.it.k === k),
    ),
  )
  return { chapters, kLevels }
}

/**
 * Results per syllabus section ("topic", e.g. 4.2 Black-Box Test Techniques): the level between chapter and LO. Only
 * sections with at least one LO are listed, in syllabus order. A pooled rate never earns "strong" or above on its
 * own: without high-confidence evidence the shown band is capped at "good", like the LO gates.
 */
export function bySection(
  attempts: AttemptRecord[],
  los: SyllabusLo[],
): (GroupStat & { los: string[]; shownBand: MasteryBand })[] {
  const done = submitted(attempts)
  const sectionOf = new Map(los.map((l) => [l.id, l.section]))
  const order: string[] = []
  for (const l of los) if (!order.includes(l.section)) order.push(l.section)
  const rows = done.flatMap((a) =>
    a.items.map((it) => ({ section: sectionOf.get(it.lo), ok: isCorrect(it), session: a.id })),
  )
  return order.map((sec) => {
    const g = group(
      sec,
      rows.filter((r) => r.section === sec),
    )
    const high = g.band === 'strong' || g.band === 'potential'
    return {
      ...g,
      shownBand: high && g.confidence !== 'high' ? 'good' : g.band,
      los: los.filter((l) => l.section === sec).map((l) => l.id),
    }
  })
}

// ---------- exam behaviour ----------
export interface Behaviour {
  avgTimeSec: number
  avgTimeCorrectSec: number | null
  avgTimeWrongSec: number | null
  changed: number
  changedCorrectToWrong: number
  changedWrongToCorrect: number
  skipped: number
  marked: number
  /** Accuracy of answers given in the last 15% of the allowed time vs. the rest. */
  pressure: { lateAnswered: number; lateCorrectPct: number | null; earlyCorrectPct: number | null }
  /** Wrong answers given in under 20 s to K2/K3 questions: likely guesses. */
  fastWrong: number
  unanswered: number
}

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : null)

export function behaviourOf(a: AttemptRecord): Behaviour {
  const items = a.items
  const ok = items.filter(isCorrect)
  const wrong = items.filter((it) => !isCorrect(it) && !isSkipped(it))
  const limit = a.config.minutes * 60
  const late = items.filter((it) => it.answeredAtSec !== null && it.answeredAtSec >= limit * 0.85 && !isSkipped(it))
  const early = items.filter((it) => it.answeredAtSec !== null && it.answeredAtSec < limit * 0.85 && !isSkipped(it))
  const pct = (xs: AttemptItem[]) => (xs.length ? Math.round((xs.filter(isCorrect).length / xs.length) * 100) : null)
  const changedItems = items.filter((it) => it.changes > 0 && it.firstGiven)
  return {
    avgTimeSec: avg(items.map((it) => it.timeSec)) ?? 0,
    avgTimeCorrectSec: avg(ok.map((it) => it.timeSec)),
    avgTimeWrongSec: avg(wrong.map((it) => it.timeSec)),
    changed: changedItems.length,
    changedCorrectToWrong: changedItems.filter((it) => sameSet(it.firstGiven!, it.correct) && !isCorrect(it)).length,
    changedWrongToCorrect: changedItems.filter((it) => !sameSet(it.firstGiven!, it.correct) && isCorrect(it)).length,
    skipped: items.filter(isSkipped).length,
    marked: items.filter((it) => it.marked).length,
    pressure: { lateAnswered: late.length, lateCorrectPct: pct(late), earlyCorrectPct: pct(early) },
    fastWrong: wrong.filter((it) => it.k >= 2 && it.timeSec > 0 && it.timeSec < 20).length,
    unanswered: items.filter(isSkipped).length,
  }
}

// ---------- error patterns ----------
export interface ErrorPattern {
  kind: Misconception | 'guessing' | 'time_management'
  count: number
  los: string[]
  sessions: number
  /** 'confirmed' = seen in 2+ sessions with 3+ occurrences; 'probable' = 2+ occurrences; 'hypothesis' = once. */
  strength: 'confirmed' | 'probable' | 'hypothesis'
}

export function errorPatterns(attempts: AttemptRecord[]): ErrorPattern[] {
  const done = submitted(attempts)
  const map = new Map<string, { count: number; los: Set<string>; sessions: Set<string> }>()
  const add = (kind: string, lo: string, session: string) => {
    const e = map.get(kind) ?? { count: 0, los: new Set(), sessions: new Set() }
    e.count++
    e.los.add(lo)
    e.sessions.add(session)
    map.set(kind, e)
  }
  for (const a of done) {
    const b = behaviourOf(a)
    for (const it of a.items) {
      if (isCorrect(it) || isSkipped(it)) continue
      const tags = new Set(it.given.map((g) => it.misconceptions[g]).filter(Boolean) as Misconception[])
      if (/\bNOT\b/.test(it.stem)) tags.add('negative_keyword_missed')
      for (const t of tags) add(t, it.lo, a.id)
      if (it.k >= 2 && it.timeSec > 0 && it.timeSec < 20) add('guessing', it.lo, a.id)
    }
    if (
      b.unanswered >= 3 ||
      (b.pressure.lateAnswered >= 5 && (b.pressure.lateCorrectPct ?? 100) + 15 < (b.pressure.earlyCorrectPct ?? 0))
    )
      add('time_management', '-', a.id)
  }
  return [...map.entries()]
    .map(([kind, e]) => ({
      kind: kind as ErrorPattern['kind'],
      count: e.count,
      los: [...e.los].filter((x) => x !== '-').sort(),
      sessions: e.sessions.size,
      strength: (e.sessions.size >= 2 && e.count >= 3
        ? 'confirmed'
        : e.count >= 2
          ? 'probable'
          : 'hypothesis') as ErrorPattern['strength'],
    }))
    .sort((a, b) => b.count - a.count)
}

// ---------- comparison ----------
export interface AttemptSummary {
  id: string
  mode: string
  submittedAt: string | null
  score: number
  max: number
  pct: number
  passed: boolean
  correct: number
  wrong: number
  skipped: number
  durationSec: number
  avgTimeSec: number
  chapters: Record<string, number | null>
  kLevels: Record<string, number | null>
}

export function summarize(a: AttemptRecord): AttemptSummary {
  const { chapters, kLevels } = breakdown([a])
  const b = behaviourOf(a)
  return {
    id: a.id,
    mode: a.mode,
    submittedAt: a.submittedAt,
    score: a.score,
    max: a.maxScore,
    pct: a.maxScore ? Math.round((a.score / a.maxScore) * 100) : 0,
    passed: a.passed,
    correct: a.score,
    wrong: a.items.filter((it) => !isCorrect(it) && !isSkipped(it)).length,
    skipped: b.skipped,
    durationSec: a.durationSec,
    avgTimeSec: b.avgTimeSec,
    chapters: Object.fromEntries(chapters.map((c) => [c.key, c.answered ? c.pct : null])),
    kLevels: Object.fromEntries(kLevels.map((k) => [k.key, k.answered ? k.pct : null])),
  }
}

/** Headline numbers for the dashboard. Score figures use standard 40-question mock exams only: adaptive, diagnostic and
 * sample sets have different question mixes, so averaging them in would make the numbers meaningless. */
export interface HistoryStats {
  attempts: number
  standardAttempts: number
  avgPct: number | null
  bestPct: number | null
  firstPct: number | null
  latestPct: number | null
  /** Share of standard mock exams passed (65%). */
  passRate: number | null
  avgDurationSec: number | null
  /** Least-squares slope of the standard exam scores, in percentage points per exam (needs 2+ exams). */
  improvementPerExam: number | null
  confidence: Confidence
}

export function historyStats(attempts: AttemptRecord[]): HistoryStats {
  const std = attempts
    .filter((a) => a.mode === 'standard' && a.status === 'submitted')
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
  const pcts = std.map((a) => (a.maxScore ? (a.score / a.maxScore) * 100 : 0))
  const n = pcts.length
  let slope: number | null = null
  if (n >= 2) {
    const mx = (n - 1) / 2
    const my = pcts.reduce((s, y) => s + y, 0) / n
    let num = 0
    let den = 0
    pcts.forEach((y, x) => {
      num += (x - mx) * (y - my)
      den += (x - mx) ** 2
    })
    slope = Math.round((num / den) * 10) / 10
  }
  const round = (x: number) => Math.round(x)
  return {
    attempts: attempts.length,
    standardAttempts: n,
    avgPct: n ? round(pcts.reduce((s, y) => s + y, 0) / n) : null,
    bestPct: n ? round(Math.max(...pcts)) : null,
    firstPct: n ? round(pcts[0]!) : null,
    latestPct: n ? round(pcts[n - 1]!) : null,
    passRate: n ? round((std.filter((a) => a.passed).length / n) * 100) : null,
    avgDurationSec: n ? round(std.reduce((s, a) => s + a.durationSec, 0) / n) : null,
    improvementPerExam: slope,
    // A trend from 2 exams is anecdotal; it takes several before the slope means anything.
    confidence: n < 2 ? 'insufficient' : n < 3 ? 'low' : n < 5 ? 'moderate' : 'high',
  }
}

export interface Comparability {
  comparable: boolean
  limitations: string[]
  /** Share of Learning Objectives tested in both (Jaccard). */
  loOverlap: number
  /** Questions that appear in both attempts. */
  sharedQuestions: number
}

export function comparability(a: AttemptRecord, b: AttemptRecord): Comparability {
  const limitations: string[] = []
  if (a.syllabusVersion !== b.syllabusVersion) limitations.push('Khác phiên bản syllabus.')
  if (a.templateVersion !== b.templateVersion) limitations.push('Khác phiên bản cấu trúc đề (blueprint).')
  if (a.mode !== b.mode)
    limitations.push(
      `Khác loại bài: ${a.mode} và ${b.mode} – bài chẩn đoán/thích ứng cố ý tập trung vào điểm yếu nên điểm không so trực tiếp với đề chuẩn.`,
    )
  if (a.items.length !== b.items.length) limitations.push(`Số câu khác nhau (${a.items.length} và ${b.items.length}).`)
  const la = new Set(a.items.map((i) => i.lo))
  const lb = new Set(b.items.map((i) => i.lo))
  const inter = [...la].filter((x) => lb.has(x)).length
  const loOverlap = la.size + lb.size - inter ? inter / (la.size + lb.size - inter) : 1
  // Two standard exams follow the same blueprint (same questions per LO group, chapter and K-level), so differing
  // LOs inside a group are expected; for any other pair a low overlap means different content was tested.
  const sameBlueprint = a.mode === 'standard' && b.mode === 'standard' && a.templateVersion === b.templateVersion
  if (!sameBlueprint && loOverlap < 0.6)
    limitations.push(`Hai bài chỉ chung ${Math.round(loOverlap * 100)}% Learning Objective.`)
  const ka = [1, 2, 3].map((k) => a.items.filter((i) => i.k === k).length)
  const kb = [1, 2, 3].map((k) => b.items.filter((i) => i.k === k).length)
  if (ka.some((n, i) => Math.abs(n - kb[i]!) > Math.max(2, a.items.length * 0.1)))
    limitations.push(`Phân bổ cấp K khác nhau (K1/K2/K3: ${ka.join('/')} và ${kb.join('/')}).`)
  const qa = new Set(a.items.map((i) => i.qid))
  const sharedQuestions = b.items.filter((i) => qa.has(i.qid)).length
  if (sharedQuestions > b.items.length * 0.3)
    limitations.push(`${sharedQuestions} câu lặp lại giữa hai bài – điểm tăng có thể do nhớ câu, không chắc do hiểu.`)
  return {
    comparable: limitations.length === 0,
    limitations,
    loOverlap: Math.round(loOverlap * 100) / 100,
    sharedQuestions,
  }
}

export type Trend = 'improved' | 'unchanged' | 'regressed' | 'new' | 'insufficient'

export interface LoChange {
  lo: string
  before: { answered: number; correct: number }
  after: { answered: number; correct: number }
  trend: Trend
  /** The later result came from questions not seen before (validated), or only from repeats. */
  validatedWithNewQuestions: boolean
}

/** LO-level change from `older` attempts to `newer` attempts. Needs 2+ answers on both sides to call a trend. */
export function loChanges(older: AttemptRecord[], newer: AttemptRecord[], los: SyllabusLo[]): LoChange[] {
  const tally = (as: AttemptRecord[], lo: string) => {
    const its = as.flatMap((a) => a.items).filter((i) => i.lo === lo && !isSkipped(i))
    return {
      answered: its.length,
      correct: its.filter(isCorrect).length,
      unseen: its.filter((i) => i.seenBefore === 0),
    }
  }
  return los
    .map((lo) => {
      const b = tally(older, lo.id)
      const a = tally(newer, lo.id)
      let trend: Trend
      if (!a.answered) trend = 'insufficient'
      else if (!b.answered) trend = 'new'
      else if (a.answered < 2 || b.answered < 2) trend = 'insufficient'
      else {
        const d = a.correct / a.answered - b.correct / b.answered
        trend = d >= 0.2 ? 'improved' : d <= -0.2 ? 'regressed' : 'unchanged'
      }
      return {
        lo: lo.id,
        before: { answered: b.answered, correct: b.correct },
        after: { answered: a.answered, correct: a.correct },
        trend,
        validatedWithNewQuestions: a.unseen.length > 0 && a.unseen.filter(isCorrect).length / a.unseen.length >= 0.75,
      }
    })
    .filter((c) => c.before.answered || c.after.answered)
}

/** Accuracy on repeated vs. new questions in an attempt: a large gap suggests memorisation. */
export function memorySignal(a: AttemptRecord) {
  const rep = a.items.filter((i) => i.seenBefore > 0 && !isSkipped(i))
  const fresh = a.items.filter((i) => i.seenBefore === 0 && !isSkipped(i))
  const pct = (xs: AttemptItem[]) => (xs.length ? Math.round((xs.filter(isCorrect).length / xs.length) * 100) : null)
  const repeatPct = pct(rep)
  const newPct = pct(fresh)
  return {
    repeated: rep.length,
    repeatPct,
    newPct,
    possibleMemorisation: rep.length >= 4 && repeatPct !== null && newPct !== null && repeatPct - newPct >= 20,
  }
}

// ---------- readiness ----------
export type Readiness = 'not_ready' | 'borderline' | 'approaching' | 'likely_ready'
export const READINESS_VI: Record<Readiness, string> = {
  not_ready: 'Chưa sẵn sàng',
  borderline: 'Sát ngưỡng đạt – rủi ro cao',
  approaching: 'Đang tiến gần – còn rủi ro',
  likely_ready: 'Có khả năng sẵn sàng (không đảm bảo đỗ)',
}

export interface ReadinessResult {
  level: Readiness
  confidence: Confidence
  evidence: string[]
  risks: string[]
  criticalLos: string[]
  standardAttempts: number
}

/** Readiness from the latest standard mock exams. Never promises a pass. */
export function readinessOf(attempts: AttemptRecord[], los: SyllabusLo[], passPct = 65): ReadinessResult {
  const std = submitted(attempts).filter((a) => a.mode === 'standard' && a.items.length >= 40)
  const recent = std.slice(-3)
  const evidence: string[] = []
  const risks: string[] = []
  const mastery = masteryByLo(attempts, los)
  const criticalLos = mastery
    .filter((m) => m.answered >= 2 && (m.band === 'critical' || m.recurringError))
    .map((m) => m.lo)
  if (!recent.length)
    return {
      level: 'not_ready',
      confidence: 'insufficient',
      evidence: ['Chưa có bài thi thử chuẩn 40 câu nào.'],
      risks: ['Không thể đánh giá mức sẵn sàng khi chưa làm đề chuẩn.'],
      criticalLos,
      standardAttempts: 0,
    }
  const pcts = recent.map((a) => Math.round((a.score / a.maxScore) * 100))
  const mean = pcts.reduce((s, x) => s + x, 0) / pcts.length
  const min = Math.min(...pcts)
  const sd = Math.sqrt(pcts.reduce((s, x) => s + (x - mean) ** 2, 0) / pcts.length)
  evidence.push(`${recent.length} đề chuẩn gần nhất: ${pcts.map((p) => `${p}%`).join(', ')} (ngưỡng đạt ${passPct}%).`)
  const { chapters, kLevels } = breakdown(recent)
  for (const c of chapters)
    if (c.answered >= 4 && c.pct < passPct)
      risks.push(`Chương ${c.key}: ${c.pct}% (${c.correct}/${c.answered}) – dưới ngưỡng.`)
  const k3 = kLevels.find((k) => k.key === 'K3')
  if (k3 && k3.answered >= 5 && k3.pct < passPct)
    risks.push(`Câu K3 (áp dụng kỹ thuật): ${k3.pct}% – điểm yếu ở phần chiếm nhiều thời gian nhất.`)
  if (sd >= 8) risks.push(`Điểm dao động mạnh (độ lệch ${Math.round(sd)} điểm %) – kết quả chưa ổn định.`)
  const mem = recent.map(memorySignal)
  const freshPct = recent.flatMap((a) => a.items.filter((i) => i.seenBefore === 0 && !isSkipped(i)))
  const freshScore = freshPct.length ? Math.round((freshPct.filter(isCorrect).length / freshPct.length) * 100) : null
  if (freshScore !== null) evidence.push(`Câu chưa từng gặp: đúng ${freshScore}% (${freshPct.length} câu).`)
  if (mem.some((m) => m.possibleMemorisation))
    risks.push('Điểm trên câu đã gặp cao hơn rõ rệt so với câu mới – có dấu hiệu nhớ đáp án.')
  const answeredAll = recent.flatMap((a) => a.items.filter((i) => !isSkipped(i))).length
  const mostlyRepeats = freshPct.length < answeredAll / 2
  if (mostlyRepeats)
    risks.push('Hơn một nửa số câu là câu đã gặp trước đó – kết quả chưa chứng minh được khả năng làm câu mới.')
  const timeouts = recent.map(behaviourOf).filter((b) => b.unanswered >= 2).length
  if (timeouts) risks.push(`${timeouts} bài bỏ trống từ 2 câu trở lên – cần luyện phân bổ thời gian.`)
  if (criticalLos.length)
    risks.push(`${criticalLos.length} Learning Objective có lỗ hổng nghiêm trọng hoặc sai lặp lại.`)

  let level: Readiness
  const freshOk = freshScore === null || freshScore >= passPct
  if (mean < passPct - 5 || min < passPct - 15) level = 'not_ready'
  else if (mean < passPct + 5 || min < passPct) level = 'borderline'
  else if (mean < passPct + 15 || !freshOk || mostlyRepeats || risks.length >= 2) level = 'approaching'
  else level = 'likely_ready'
  const confidence: Confidence = recent.length < 2 ? 'low' : recent.length < 3 || sd >= 8 ? 'moderate' : 'high'
  return { level, confidence, evidence, risks, criticalLos, standardAttempts: std.length }
}

// ---------- exam assembly ----------
export interface BankEntry {
  q: Question
  /** Times answered in submitted attempts. */
  exposure: number
}

type Rng = () => number
export const shuffle = <T>(xs: T[], rng: Rng) => {
  const a = xs.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/**
 * A standard mock exam: exactly the official blueprint (questions per LO group), spreading picks over the group's
 * LOs and preferring questions the learner has seen least. Returns null groups it could not fill.
 */
export function assembleStandard(blueprint: BlueprintGroup[], bank: BankEntry[], rng: Rng) {
  const picked: Question[] = []
  const missing: { group: string[]; need: number; have: number }[] = []
  for (const g of blueprint) {
    const pool = shuffle(
      bank.filter((b) => g.los.includes(b.q.lo) && b.q.status === 'approved'),
      rng,
    ).sort((a, b) => a.exposure - b.exposure)
    const chosen: Question[] = []
    // round-robin over LOs so a 3-question group does not take all from one LO
    const byLo = new Map<string, BankEntry[]>()
    for (const b of pool) byLo.set(b.q.lo, [...(byLo.get(b.q.lo) ?? []), b])
    const order = shuffle([...byLo.keys()], rng)
    while (chosen.length < g.questions && [...byLo.values()].some((l) => l.length)) {
      for (const lo of order) {
        const next = byLo.get(lo)?.shift()
        if (next && chosen.length < g.questions) chosen.push(next.q)
      }
    }
    if (chosen.length < g.questions) missing.push({ group: g.los, need: g.questions, have: chosen.length })
    picked.push(...chosen)
  }
  return { questions: picked, missing }
}

export interface AdaptiveOptions {
  /** Clock for "time since last practice" (defaults to now). */
  now?: Date
  /** Share of the standard exam per chapter (blueprint questions / 40): chapters practised well below it get more. */
  chapterShare?: Record<number, number>
}

/** Days without practice after which an LO is due again, and the weight it then gets. */
export const ADAPTIVE_STALE = [
  { days: 14, bonus: 2 },
  { days: 7, bonus: 1 },
] as const

/**
 * An adaptive diagnostic exam: questions weighted towards weak or untested LOs, LOs not practised for a while, chapters
 * practised less than the exam weighs them, unseen questions first, and a difficulty that suits the current level
 * (easier/medium questions for weak LOs, harder ones for LOs that look strong). It is NOT a mock exam and never
 * replaces the standard blueprint.
 */
export function assembleAdaptive(
  mastery: LoMastery[],
  bank: BankEntry[],
  size: number,
  rng: Rng,
  focus: string[] = [],
  opts: AdaptiveOptions = {},
) {
  const now = (opts.now ?? new Date()).getTime()
  const totalAnswered = mastery.reduce((s, m) => s + m.answered, 0)
  const chapterAnswered = new Map<number, number>()
  for (const m of mastery) chapterAnswered.set(m.chapter, (chapterAnswered.get(m.chapter) ?? 0) + m.answered)
  /** A chapter is under-tested once there is some history and its share of answers is under half its exam share. */
  const underTested = (chapter: number) => {
    const share = opts.chapterShare?.[chapter]
    if (!share || totalAnswered < 20) return false
    return (chapterAnswered.get(chapter) ?? 0) / totalAnswered < share / 2
  }
  const weight = (m: LoMastery | undefined, lo: string) => {
    if (focus.length) return focus.includes(lo) ? 10 : 0
    if (!m || m.answered === 0) return 3 + (m && underTested(m.chapter) ? 2 : 0)
    let w = m.band === 'critical' ? 8 : m.band === 'weak' ? 6 : m.band === 'basic' ? 4 : m.band === 'good' ? 2 : 1
    w += (m.recurringError ? 3 : 0) + (m.k === 3 ? 1 : 0)
    if (m.lastAt) {
      const days = (now - new Date(m.lastAt).getTime()) / 86_400_000
      w += ADAPTIVE_STALE.find((s) => days >= s.days)?.bonus ?? 0
    }
    if (underTested(m.chapter)) w += 2
    return w
  }
  const difficultyFit = (m: LoMastery | undefined, d: Question['difficulty']) => {
    if (!m || m.answered === 0) return d === 'hard' ? 0.8 : 1
    if (m.band === 'critical' || m.band === 'weak') return d === 'hard' ? 0.6 : 1.2
    if (m.band === 'basic') return 1
    return d === 'hard' ? 1.5 : d === 'easy' ? 0.6 : 1
  }
  const byLo = new Map(mastery.map((m) => [m.lo, m]))
  const pool = bank
    .filter((b) => b.q.status === 'approved')
    .map((b) => {
      const m = byLo.get(b.q.lo)
      return {
        b,
        w:
          weight(m, b.q.lo) *
          difficultyFit(m, b.q.difficulty) *
          (b.exposure === 0 ? 2 : 1 / (1 + b.exposure)) *
          (0.5 + rng()),
      }
    })
    .filter((x) => x.w > 0)
    .sort((a, b) => b.w - a.w)
  const out: Question[] = []
  const perLo = new Map<string, number>()
  const cap = Math.max(2, Math.ceil(size / 6))
  for (const { b } of pool) {
    if (out.length >= size) break
    const n = perLo.get(b.q.lo) ?? 0
    if (n >= cap) continue
    perLo.set(b.q.lo, n + 1)
    out.push(b.q)
  }
  return shuffle(out, rng)
}

/** Deterministic PRNG for reproducible exams (seeded per attempt). */
export function seeded(seed: number): Rng {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return ((s >>> 0) % 1_000_000) / 1_000_000
  }
}

/** Normalised text for duplicate detection. */
export const normText = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** Word-trigram Jaccard similarity of two question stems+options (duplicate detection). */
export function similarity(a: string, b: string): number {
  const grams = (s: string) => {
    const w = normText(s).split(' ')
    const g = new Set<string>()
    for (let i = 0; i + 2 < w.length; i++) g.add(`${w[i]} ${w[i + 1]} ${w[i + 2]}`)
    return g
  }
  const ga = grams(a)
  const gb = grams(b)
  if (!ga.size || !gb.size) return 0
  let inter = 0
  for (const g of ga) if (gb.has(g)) inter++
  return inter / (ga.size + gb.size - inter)
}
