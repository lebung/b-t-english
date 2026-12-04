// Bằng chứng cho báo cáo đánh giá: mọi điều báo cáo được phép nói, tính ở đây (port desktop IstqbService.evidenceFor)
// Thuần: chỉ dựa trên shared/analysis, shared/report và độ chính xác thuật ngữ tính sẵn
import { LO_BY_ID, SYLLABUS } from '@modules/istqb/main/content'
import {
  bandOf,
  behaviourOf,
  comparability,
  confidenceOf,
  errorPatterns,
  historyStats,
  isCorrect,
  isSkipped,
  loChanges,
  masteryByLo,
  memorySignal,
  readinessOf,
  READINESS_VI,
  summarize,
  type Confidence,
} from '@modules/istqb/shared/analysis'
import {
  comparisonVerdict,
  loShifts,
  scoreTrendOf,
  type AssessEvidence,
  type ComparisonEvidence,
  type LoChangeEvidence,
  type WeakLoEvidence,
} from '@modules/istqb/shared/report'
import type { AttemptRecord, Misconception } from '@modules/istqb/shared/types'
import type { TerminologyAccuracy } from '@modules/istqb/shared/views'
import { compareAttempts, loText, sectionTitle } from './views'

export type AssessKind = 'attempt' | 'comparison' | 'gaps' | 'readiness'

// Đầu vào của người viết báo cáo (AI hoặc luật), giống desktop AssessInput
export interface AssessInput {
  kind: AssessKind
  evidence: AssessEvidence
  los: Record<string, string>
  loSections: Record<string, string>
}

export function evidenceFor(
  kind: AssessKind,
  attempts: AttemptRecord[],
  all: AttemptRecord[],
  term: TerminologyAccuracy,
): AssessInput {
  const scope = kind === 'gaps' || kind === 'readiness' ? all : attempts
  const mastery = masteryByLo(scope, SYLLABUS.los)
  const answered = mastery.reduce((s, m) => s + m.answered, 0)
  const correct = mastery.reduce((s, m) => s + m.correct, 0)
  const sessions = new Set(scope.map((a) => a.id)).size
  const limitations: string[] = []
  let readiness: AssessEvidence['readiness'] = null
  let readinessConfidence: Confidence | null = null
  const facts: string[] = []
  for (const a of attempts.length ? attempts : scope.slice(-3)) {
    const s = summarize(a)
    facts.push(
      `${a.config.title}: ${s.score}/${s.max} (${s.pct}%, ngưỡng ${a.config.passScore}), ${s.skipped} câu bỏ trống, ${a.submittedAt?.slice(0, 10)}.`,
    )
  }
  if (kind === 'comparison' && attempts.length >= 2)
    for (const b of attempts.slice(1)) limitations.push(...comparability(attempts[0]!, b).limitations)
  if (kind === 'readiness' || kind === 'gaps') {
    const r = readinessOf(all, SYLLABUS.los, SYLLABUS.exam.passPercent)
    readiness = { level: r.level, levelVi: READINESS_VI[r.level], confidence: r.confidence, risks: r.risks }
    readinessConfidence = r.confidence
    facts.push(...r.evidence)
  }
  if (attempts.some((a) => a.mode !== 'standard'))
    limitations.push(
      'Bài thích ứng/chẩn đoán cố ý tập trung vào điểm yếu – điểm không phản ánh trực tiếp kết quả thi thật.',
    )
  if (attempts.some((a) => memorySignal(a).possibleMemorisation))
    limitations.push('Có dấu hiệu nhớ câu: câu đã gặp đúng nhiều hơn rõ rệt so với câu mới.')
  let confidence = confidenceOf(answered, sessions)
  if (kind === 'readiness' && readinessConfidence) confidence = readinessConfidence
  if (kind === 'attempt' && confidence === 'high') confidence = 'moderate'

  const weakLos: WeakLoEvidence[] = mastery
    .filter(
      (m) => m.answered > 0 && (m.band === 'critical' || m.band === 'weak' || m.band === 'basic' || m.recurringError),
    )
    // Lỗi lặp lại lên trước để giới hạn số lượng không bỏ mất lỗi lặp
    .sort((a, b) => Number(b.recurringError) - Number(a.recurringError) || a.pct - b.pct)
    .slice(0, 12)
    .map((m) => {
      const section = LO_BY_ID.get(m.lo)?.section ?? ''
      const top = (Object.entries(m.misconceptions) as [Misconception, number][]).sort((x, y) => y[1] - x[1])[0]
      return {
        lo: m.lo,
        answered: m.answered,
        correct: m.correct,
        band: m.band,
        recurring: m.recurringError,
        chapter: m.chapter,
        section,
        sectionTitle: sectionTitle(section),
        k: m.k,
        mistakes: m.answered - m.correct,
        misconception: top?.[0] ?? null,
        misconceptionCount: top?.[1] ?? 0,
        unseenAnswered: m.unseenAnswered,
        unseenCorrect: m.unseenCorrect,
      }
    })
  const validatedLos = mastery
    .filter((m) => !m.gated && (m.shownBand === 'strong' || m.shownBand === 'potential'))
    .map((m) => m.lo)
  const patterns = errorPatterns(scope)
    .slice(0, 8)
    .map((p) => ({
      kind: p.kind,
      count: p.count,
      sessions: p.sessions,
      strength: p.strength,
      los: p.los.slice(0, 6),
    }))

  // Xu hướng điểm của các đề thi thử chuẩn (với một bài: tới bài đó)
  const last = attempts[attempts.length - 1]
  const trendScope =
    kind === 'comparison'
      ? attempts
      : kind === 'attempt' && last
        ? all.filter((a) => (a.submittedAt ?? '') <= (last.submittedAt ?? ''))
        : all
  const stats = historyStats(trendScope)
  const trend: AssessEvidence['trend'] = {
    direction: scoreTrendOf(stats),
    standardAttempts: stats.standardAttempts,
    firstPct: stats.firstPct,
    latestPct: stats.latestPct,
    avgPct: stats.avgPct,
    bestPct: stats.bestPct,
    improvementPerExam: stats.improvementPerExam,
    confidence: stats.confidence,
  }

  // Ước lượng nắm vững gộp; tỷ lệ gộp cao bị chặn như các cổng LO
  const pooledPct = answered ? Math.round((correct / answered) * 100) : null
  let band = pooledPct === null ? null : bandOf(pooledPct)
  if ((band === 'strong' || band === 'potential') && (confidence !== 'high' || !validatedLos.length)) band = 'good'

  // Thay đổi LO: giai đoạn đầu so với giai đoạn sau
  let older: AttemptRecord[] = []
  let newer: AttemptRecord[] = []
  let changeBasis: string
  if (kind === 'attempt' && last) {
    older = all.filter((a) => a.id !== last.id && (a.submittedAt ?? '') < (last.submittedAt ?? ''))
    newer = [last]
    changeBasis = older.length ? `bài này với ${older.length} bài trước đó` : 'chưa có bài trước để so sánh'
  } else if (kind === 'comparison') {
    older = attempts.slice(0, 1)
    newer = attempts.slice(-1)
    changeBasis = 'bài đầu với bài cuối được chọn'
  } else {
    // Nửa sau của lịch sử (tối đa 3 bài mới nhất) so với mọi bài trước đó
    const n = Math.min(3, Math.floor(all.length / 2))
    older = n ? all.slice(0, -n) : []
    newer = n ? all.slice(-n) : []
    changeBasis = n
      ? `${n === 1 ? 'bài gần nhất' : `${n} bài gần nhất`} với ${older.length} bài trước đó`
      : 'chưa có bài trước để so sánh'
  }
  const trendOrder = { regressed: 0, improved: 1, unchanged: 2 } as const
  const changes: LoChangeEvidence[] = (older.length && newer.length ? loChanges(older, newer, SYLLABUS.los) : [])
    .flatMap((c) =>
      c.trend === 'improved' || c.trend === 'unchanged' || c.trend === 'regressed'
        ? [
            {
              lo: c.lo,
              before: c.before,
              after: c.after,
              trend: c.trend,
              validated: c.validatedWithNewQuestions,
              wasWeak: c.before.answered > 0 && c.before.correct / c.before.answered < 0.65,
            },
          ]
        : [],
    )
    .sort((a, b) => trendOrder[a.trend] - trendOrder[b.trend])
    .slice(0, 24)

  const terminology: AssessEvidence['terminology'] = term.answered
    ? {
        answered: term.answered,
        correct: term.correct,
        pct: term.pct,
        termsPractised: term.termsPractised,
        confidence: term.confidence,
        weakest: term.weakest.slice(0, 5).map((w) => w.name),
      }
    : null

  let comparison: ComparisonEvidence | null = null
  if (kind === 'comparison' && attempts.length >= 2 && last) {
    const first = attempts[0]!
    const sf = summarize(first)
    const sl = summarize(last)
    const pair = comparability(first, last)
    const shifts = loShifts(first, last)
    const delta = (a: number | null | undefined, b: number | null | undefined) =>
      a === null || a === undefined || b === null || b === undefined ? null : b - a
    const row = (key: string, a: number | null | undefined, b: number | null | undefined) => ({
      key,
      before: a ?? null,
      after: b ?? null,
      delta: delta(a, b),
    })
    comparison = {
      comparable: pair.comparable,
      verdict: comparisonVerdict(sl.pct - sf.pct, pair.comparable, memorySignal(last).possibleMemorisation),
      scoreDeltaPct: sl.pct - sf.pct,
      attempts: attempts.map((a) => {
        const s = summarize(a)
        const b = behaviourOf(a)
        const mem = memorySignal(a)
        return {
          id: a.id,
          mode: a.mode,
          date: a.submittedAt,
          score: s.score,
          max: s.max,
          pct: s.pct,
          durationSec: s.durationSec,
          avgTimeSec: b.avgTimeSec,
          avgTimeCorrectSec: b.avgTimeCorrectSec,
          avgTimeWrongSec: b.avgTimeWrongSec,
          changed: b.changed,
          changedCorrectToWrong: b.changedCorrectToWrong,
          changedWrongToCorrect: b.changedWrongToCorrect,
          skipped: b.skipped,
          lateAnswered: b.pressure.lateAnswered,
          lateCorrectPct: b.pressure.lateCorrectPct,
          earlyCorrectPct: b.pressure.earlyCorrectPct,
          fastWrong: b.fastWrong,
          repeated: mem.repeated,
          repeatPct: mem.repeatPct,
          newPct: mem.newPct,
          possibleMemorisation: mem.possibleMemorisation,
        }
      }),
      chapters: [1, 2, 3, 4, 5, 6].map((c) => row(String(c), sf.chapters[String(c)], sl.chapters[String(c)])),
      kLevels: ['K1', 'K2', 'K3'].map((k) => row(k, sf.kLevels[k], sl.kLevels[k])),
      repeated: shifts.repeated.slice(0, 12),
      newlyCorrect: shifts.newlyCorrect.slice(0, 12),
      newlyWrong: shifts.newlyWrong.slice(0, 12),
      unresolved: weakLos
        .filter((w) => last.items.some((i) => i.lo === w.lo && !isSkipped(i) && !isCorrect(i)))
        .map((w) => w.lo)
        .slice(0, 12),
      patterns: compareAttempts(
        attempts,
        attempts.map((a) => a.id),
      ).patterns,
    }
  }

  const mentioned = new Set([
    ...weakLos.map((w) => w.lo),
    ...validatedLos,
    ...patterns.flatMap((p) => p.los),
    ...changes.map((c) => c.lo),
    ...(comparison
      ? [...comparison.repeated, ...comparison.newlyCorrect, ...comparison.newlyWrong].map((x) => x.lo)
      : []),
  ])
  return {
    kind,
    evidence: {
      confidence,
      validatedLos,
      weakLos,
      patterns,
      limitations: [...new Set(limitations)].slice(0, 8),
      readiness,
      facts,
      trend,
      mastery: {
        answered,
        correct,
        pct: pooledPct,
        band,
        losTested: mastery.filter((m) => m.answered > 0).length,
        losTotal: SYLLABUS.los.length,
      },
      loChanges: changes,
      changeBasis,
      terminology,
      comparison,
    },
    los: Object.fromEntries([...mentioned].map((lo) => [lo, loText(lo)])),
    loSections: Object.fromEntries([...mentioned].map((lo) => [lo, LO_BY_ID.get(lo)?.section ?? ''])),
  }
}
