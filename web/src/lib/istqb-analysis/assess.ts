// Lời báo cáo đánh giá theo luật (khi AI lỗi hoặc hết lượt): port nguyên văn desktop mockAssessment (main/prompts.ts)
// để báo cáo tạo trên điện thoại giống hệt báo cáo "theo quy tắc" của máy tính
import { CONFIDENCE_VI, MASTERY_BANDS, type Confidence, type ErrorPattern } from '@modules/istqb/shared/analysis'
import {
  CORRECTION_VI,
  MISCONCEPTION_VI,
  SCORE_TREND_VI,
  VERDICT_VI,
  type ComparisonAttemptEvidence,
  type LoChangeEvidence,
  type WeakLoEvidence,
} from '@modules/istqb/shared/report'
import type { AssessmentReport } from '@modules/istqb/shared/views'
import type { AssessInput } from './evidence'

// Báo cáo đầy đủ (mọi phần đều có, như schema của prompt istqb.assess)
export type AssessmentOutput = AssessmentReport & {
  overall: NonNullable<AssessmentReport['overall']>
  improvement: NonNullable<AssessmentReport['improvement']>
}

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`)
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
const pctOf = (c: number, a: number) => (a ? Math.round((c / a) * 100) : 0)
const tally = (t: { correct: number; answered: number }) => `${t.correct}/${t.answered}`
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
// Thay đổi chương hoặc K-level (điểm phần trăm) được coi là thay đổi rõ trong so sánh
const CLEAR_DELTA = 15

// Mức nghiêm trọng của một điểm yếu
const severityOf = (w: WeakLoEvidence) =>
  w.band === 'critical' || w.recurring
    ? ('critical' as const)
    : w.band === 'weak'
      ? ('high' as const)
      : ('medium' as const)

// Mô tả điểm yếu bằng tiếng Việt từ bằng chứng
function weakEvidenceVi(w: WeakLoEvidence): string {
  const parts = [`Đúng ${tally(w)} câu (${pctOf(w.correct, w.answered)}%), sai ${w.mistakes} câu`]
  if (w.recurring) parts.push('sai lặp lại ở ít nhất 2 phiên')
  if (w.unseenAnswered) parts.push(`câu chưa gặp: đúng ${w.unseenCorrect}/${w.unseenAnswered}`)
  if (w.misconception) parts.push(`lỗi hay gặp: “${MISCONCEPTION_VI[w.misconception]}” (${w.misconceptionCount} lần)`)
  return `${parts.join('; ')}.`
}

// Cách sửa phù hợp với điểm yếu
function correctionFor(w: WeakLoEvidence): string {
  if (w.misconception) return CORRECTION_VI[w.misconception]
  const where = `mục ${w.section}${w.sectionTitle ? ` (${w.sectionTitle})` : ''}`
  if (w.k === 3)
    return `Làm lại từng bước áp dụng theo ví dụ trong ${where}, rồi tự giải câu mới trên giấy trước khi xem đáp án.`
  if (w.k === 1) return `Học lại định nghĩa trong ${where} và đối chiếu ISTQB Glossary cho từng thuật ngữ.`
  return `Đọc lại ${where} và tự giải thích bằng ví dụ của mình vì sao phương án đúng là đúng, vì sao các phương án khác sai.`
}

type Rec = AssessmentOutput['recommendations'][number]

// Mục kế hoạch học cho một điểm yếu
function studyRec(w: WeakLoEvidence): Rec {
  const urgent = w.recurring || w.band === 'critical'
  return {
    actionVi: clip(
      `Ôn ${w.lo} – mục ${w.section} ${w.sectionTitle}${w.misconception ? `, tập trung sửa lỗi “${MISCONCEPTION_VI[w.misconception]}”` : ''}.`,
      400,
    ),
    los: [w.lo],
    whyVi: `Đúng ${tally(w)} câu, sai ${w.mistakes}${w.recurring ? ', lỗi lặp lại qua nhiều phiên' : ''}.`,
    sectionRef: w.section,
    practiceVi:
      w.k === 3
        ? `Làm bài chẩn đoán ${w.lo} với 4–6 câu mới; tự giải từng bước trên giấy trước khi chọn đáp án.`
        : `Làm bài chẩn đoán ${w.lo} với ít nhất 4 câu chưa gặp và đọc giải thích của mọi phương án, kể cả câu làm đúng.`,
    verifyVi: `Đúng ít nhất 3/4 câu mới (75%) ở ${w.lo} và giải thích được vì sao từng phương án sai là sai.`,
    reassessVi: urgent
      ? 'Làm lại bài chẩn đoán sau 1–2 ngày, rồi kiểm tra trong đề chuẩn 40 câu tiếp theo.'
      : 'Kiểm tra lại sau 3–5 ngày bằng câu mới, rồi xác nhận trong đề chuẩn 40 câu tiếp theo.',
  }
}

// Mục thay đổi LO cho phần phân tích tiến bộ
function changeItem(c: LoChangeEvidence) {
  const note =
    c.trend === 'improved'
      ? c.validated
        ? ', đã kiểm chứng bằng câu mới'
        : ', chưa kiểm chứng bằng câu mới – có thể do nhớ câu'
      : ''
  return {
    lo: c.lo,
    validated: c.validated,
    noteVi: `${tally(c.before)} → ${tally(c.after)}${note}${c.wasWeak ? ' (từng là điểm yếu)' : ''}.`,
  }
}

// Phần so sánh các bài trong báo cáo theo luật
function comparisonSection(input: AssessInput): AssessmentOutput['comparison'] {
  const e = input.evidence
  const ce = e.comparison
  if (input.kind !== 'comparison' || !ce || !ce.attempts.length) return null
  const first = ce.attempts[0]!
  const last = ce.attempts[ce.attempts.length - 1]!
  const rows = [
    ...ce.chapters.map((r) => ({ label: `Chương ${r.key}`, r })),
    ...ce.kLevels.map((r) => ({ label: `Câu ${r.key}`, r })),
  ].filter((x) => x.r.delta !== null)
  const rowVi = (x: (typeof rows)[number]) =>
    `${x.label}: ${x.r.before}% → ${x.r.after}% (${signed(x.r.delta!)} điểm %)`
  const regression = rows.filter((x) => x.r.delta! <= -CLEAR_DELTA).map(rowVi)
  if (ce.newlyWrong.length)
    regression.push(
      `Trước làm đúng, nay sai: ${ce.newlyWrong
        .slice(0, 8)
        .map((x) => x.lo)
        .join(', ')}.`,
    )
  const timeVi = (label: string, a: ComparisonAttemptEvidence) =>
    `${label}: ${mmss(a.durationSec)}, trung bình ${a.avgTimeSec}s/câu, đổi đáp án ${a.changed} lần (đúng→sai ${a.changedCorrectToWrong}, sai→đúng ${a.changedWrongToCorrect})` +
    (a.lateAnswered
      ? `; 15% thời gian cuối đúng ${a.lateCorrectPct}% (${a.lateAnswered} câu) so với ${a.earlyCorrectPct ?? '–'}% trước đó.`
      : '; không có câu trả lời trong 15% thời gian cuối.')
  const pressured = ce.attempts.filter(
    (a) => a.lateAnswered >= 3 && (a.lateCorrectPct ?? 100) + CLEAR_DELTA <= (a.earlyCorrectPct ?? 0),
  )
  const validated = ce.newlyCorrect.filter((x) => x.validated).length
  return {
    verdict: ce.verdict,
    summaryVi: clip(
      `${VERDICT_VI[ce.verdict]}: điểm ${first.pct}% → ${last.pct}% (${signed(ce.scoreDeltaPct)} điểm %). ` +
        (ce.comparable
          ? 'Bài đầu và bài cuối so sánh được trực tiếp. '
          : 'Bài đầu và bài cuối không so sánh trực tiếp được (xem giới hạn bên dưới). ') +
        `${ce.repeated.length} LO sai lặp lại, ${ce.newlyCorrect.length} LO trước sai nay đúng (${validated} trên câu mới), ` +
        `${ce.newlyWrong.length} LO trước đúng nay sai.`,
      1000,
    ),
    realImprovementVi: rows
      .filter((x) => x.r.delta! >= CLEAR_DELTA)
      .slice(0, 8)
      .map((x) => `${rowVi(x)}${ce.verdict === 'improved' ? '.' : ' – chưa kiểm chứng được (xem giới hạn so sánh).'}`),
    noImprovementVi: rows
      .filter((x) => Math.abs(x.r.delta!) < CLEAR_DELTA && (x.r.after ?? 0) < 65)
      .slice(0, 8)
      .map((x) => `${rowVi(x)} – vẫn dưới 65%.`),
    regressionVi: regression.slice(0, 8),
    repeatedMistakes: ce.repeated.map((x) => ({
      lo: x.lo,
      evidenceVi: `Sai ở cả hai bài: ${tally(x.before)} → ${tally(x.after)}.`,
    })),
    newKnowledge: ce.newlyCorrect.map((x) => ({
      lo: x.lo,
      validated: x.validated,
      evidenceVi: `${tally(x.before)} → ${tally(x.after)}${x.validated ? ', đúng trên câu mới' : ', đúng trên câu đã gặp – có thể do nhớ đáp án'}.`,
    })),
    unresolved: ce.unresolved.map((lo) => {
      const w = e.weakLos.find((x) => x.lo === lo)
      return {
        lo,
        evidenceVi: w
          ? `Gộp các bài: đúng ${tally(w)} (${pctOf(w.correct, w.answered)}%), bài cuối vẫn sai.`
          : 'Bài cuối vẫn sai.',
      }
    }),
    memorisationVi: last.repeated
      ? `Bài cuối có ${last.repeated} câu đã gặp: đúng ${last.repeatPct}% so với ${last.newPct ?? '–'}% ở câu mới.` +
        (last.possibleMemorisation
          ? ' Chênh lệch lớn – phần điểm tăng có thể do nhớ đáp án.'
          : ' Chưa thấy dấu hiệu nhớ câu rõ rệt.')
      : 'Bài cuối không có câu đã gặp, nên điểm phản ánh câu mới.',
    timePressureVi: clip(
      `${timeVi('Bài đầu', first)} ${timeVi('Bài cuối', last)} ` +
        (pressured.length
          ? 'Áp lực thời gian làm giảm rõ độ chính xác ở cuối bài.'
          : 'Không thấy áp lực thời gian ảnh hưởng rõ đến kết quả.'),
      800,
    ),
  }
}

// Lời báo cáo xác định từ bằng chứng: bản báo cáo thật khi không có khóa AI
export function mockAssessment(input: AssessInput): AssessmentOutput {
  const e = input.evidence
  const weak = [...e.weakLos].sort(
    (a, b) =>
      Number(b.recurring) - Number(a.recurring) ||
      pctOf(a.correct, a.answered) - pctOf(b.correct, b.answered) ||
      b.mistakes - a.mistakes,
  )
  const comparison = comparisonSection(input)

  // Tổng quan
  const t = e.trend
  const scoreTrendVi =
    t.direction === 'insufficient'
      ? `Chưa tính được xu hướng điểm: mới có ${t.standardAttempts} đề chuẩn 40 câu (cần ít nhất 2).`
      : `${t.standardAttempts} đề chuẩn 40 câu: lần đầu ${t.firstPct}%, gần nhất ${t.latestPct}%, trung bình ${t.avgPct}%, ` +
        `cao nhất ${t.bestPct}%. Xu hướng ${lower(SCORE_TREND_VI[t.direction])} (${signed(t.improvementPerExam ?? 0)} điểm %/đề, ` +
        `${lower(CONFIDENCE_VI[t.confidence])}).`
  const m = e.mastery
  const capped = m.band && (m.band === 'strong' || m.band === 'potential') && !e.validatedLos.length ? 'good' : m.band
  const bandVi = MASTERY_BANDS.find((b) => b.band === capped)?.vi ?? ''
  const term = e.terminology
  const masteryVi = [
    m.answered
      ? `Ước lượng hiện tại: đúng ${m.correct}/${m.answered} câu đã trả lời (${m.pct}%), đã kiểm tra ${m.losTested}/${m.losTotal} LO – mức “${bandVi}”.`
      : 'Chưa có câu trả lời nào để ước lượng mức hiểu.',
    e.validatedLos.length
      ? `${e.validatedLos.length} LO đã đủ bằng chứng để coi là điểm mạnh.`
      : 'Chưa LO nào đủ bằng chứng để coi là điểm mạnh (cần ít nhất 3 phiên, 4 câu mới, không sai lặp lại).',
    term
      ? `Thuật ngữ: đúng ${term.correct}/${term.answered} lượt luyện (${term.pct}%, ${term.termsPractised} thuật ngữ, ${lower(CONFIDENCE_VI[term.confidence])})${term.weakest.length ? `; hay sai: ${term.weakest.slice(0, 3).join(', ')}` : ''}.`
      : 'Chưa luyện thuật ngữ nên chưa đo được độ chính xác thuật ngữ.',
  ].join(' ')

  // Phân tích tiến bộ
  const byTrend = (tr: LoChangeEvidence['trend']) => e.loChanges.filter((c) => c.trend === tr).map(changeItem)
  const improved = byTrend('improved')
  const unchanged = byTrend('unchanged')
  const regressed = byTrend('regressed')
  const prev = e.loChanges.filter((c) => c.wasWeak)
  const prevUp = prev.filter((c) => c.trend === 'improved')
  const ce = e.comparison
  const improvementSummary = !e.loChanges.length
    ? ce && input.kind === 'comparison'
      ? `Mỗi LO có quá ít câu ở mỗi bài để kết luận xu hướng theo LO. Ở mức từng câu: ${ce.newlyCorrect.length} LO trước sai nay đúng ` +
        `(${ce.newlyCorrect.filter((x) => x.validated).length} trên câu mới), ${ce.repeated.length} LO sai lặp lại, ` +
        `${ce.newlyWrong.length} LO trước đúng nay sai (xem phần so sánh).`
      : `Chưa đủ dữ liệu để đánh giá tiến bộ theo LO (${e.changeBasis}): cần ít nhất 2 câu trả lời cho cùng một LO ở cả giai đoạn trước và sau.`
    : `So sánh ${e.changeBasis}: ${improved.length} LO tiến bộ (${improved.filter((i) => i.validated).length} đã kiểm chứng bằng câu mới), ` +
      `${unchanged.length} không đổi, ${regressed.length} giảm. ` +
      (prev.length
        ? `Điểm yếu trước đây: ${prevUp.length}/${prev.length} LO đã cải thiện` +
          (prevUp.length ? ` (${prevUp.filter((c) => c.validated).length} được kiểm chứng bằng câu mới)` : '') +
          `, ${prev.length - prevUp.length} LO chưa cải thiện.`
        : 'Không có LO nào dưới 65% ở giai đoạn trước để theo dõi.')

  // Kế hoạch học, nghiêm trọng nhất trước
  const recs: Rec[] = weak.slice(0, 4).map(studyRec)
  for (const c of e.loChanges.filter((x) => x.trend === 'regressed' && !weak.some((w) => w.lo === x.lo)).slice(0, 1))
    recs.push({
      actionVi: `Ôn lại ${c.lo} – mục ${input.loSections[c.lo] ?? ''}: kết quả đang giảm.`,
      los: [c.lo],
      whyVi: `Từ ${tally(c.before)} xuống ${tally(c.after)} câu đúng.`,
      sectionRef: input.loSections[c.lo] ?? '',
      practiceVi: `Làm bài chẩn đoán ${c.lo} với câu chưa gặp.`,
      verifyVi: `Đúng ít nhất 3/4 câu mới ở ${c.lo}.`,
      reassessVi: 'Kiểm tra lại sau 3–5 ngày.',
    })
  if (!term || (term.pct ?? 0) < 65)
    recs.push({
      actionVi: 'Luyện thuật ngữ ISTQB (định nghĩa ↔ thuật ngữ) trong trang Thuật ngữ.',
      los: [],
      whyVi: term
        ? `Độ chính xác thuật ngữ ${term.pct}% (${term.correct}/${term.answered} lượt) – dưới 65%.`
        : 'Chưa có dữ liệu luyện thuật ngữ, trong khi câu K1 dựa trực tiếp vào định nghĩa trong Glossary.',
      sectionRef: '',
      practiceVi: 'Mỗi ngày khoảng 20 lượt luyện thuật ngữ, ưu tiên các thuật ngữ hay sai.',
      verifyVi: 'Đúng ít nhất 80% trong 2 lần luyện liên tiếp.',
      reassessVi: 'Xem lại độ chính xác thuật ngữ sau 1 tuần.',
    })
  const memorised = e.limitations.some((l) => /nhớ câu|nhớ đáp án/.test(l))
  if (t.standardAttempts < 3 || memorised)
    recs.push({
      actionVi: 'Làm một đề chuẩn 40 câu có bấm giờ.',
      los: [],
      whyVi:
        t.standardAttempts < 3
          ? `Mới có ${t.standardAttempts} đề chuẩn – cần ít nhất 3 đề để xu hướng điểm và mức sẵn sàng đáng tin.`
          : 'Có dấu hiệu nhớ câu: cần kiểm chứng kết quả trên câu hỏi mới.',
      sectionRef: '',
      practiceVi: 'Làm trọn 40 câu trong thời gian quy định, không tra cứu.',
      verifyVi: 'Điểm từ 65% trở lên, và riêng các câu chưa gặp cũng từ 65% trở lên.',
      reassessVi: 'Sau khi xong các mục ôn ở trên, hoặc sau 1 tuần.',
    })

  // Tóm tắt
  const confirmed = e.patterns.filter((p) => p.strength === 'confirmed')
  const summary = [
    ...e.facts.slice(0, 3),
    comparison
      ? `Kết luận so sánh: ${lower(VERDICT_VI[comparison.verdict])} (${signed(e.comparison!.scoreDeltaPct)} điểm %).`
      : '',
    weak.length
      ? `Lỗ hổng cần xử lý trước: ${weak
          .slice(0, 3)
          .map((w) => `${w.lo} (${tally(w)})`)
          .join(', ')}.`
      : 'Không có LO nào dưới ngưỡng trong dữ liệu này.',
    confirmed.length
      ? `Lỗi lặp lại đã xác nhận: ${confirmed
          .slice(0, 3)
          .map((p) => MISCONCEPTION_VI[p.kind as ErrorPattern['kind']] ?? p.kind)
          .join(', ')}${confirmed.length > 3 ? ` và ${confirmed.length - 3} kiểu lỗi khác` : ''}.`
      : '',
  ]
    .filter(Boolean)
    .join(' ')

  const r = e.readiness
  return {
    summaryVi: clip(summary || 'Chưa có dữ liệu bài làm.', 1500),
    overall: {
      readiness: r?.level ?? null,
      scoreTrend: t.direction,
      scoreTrendVi: clip(scoreTrendVi, 600),
      masteryVi: clip(masteryVi, 800),
    },
    strengths: e.validatedLos
      .slice(0, 3)
      .map((lo) => ({ lo, evidenceVi: 'Đúng ổn định qua nhiều phiên với câu hỏi mới.' })),
    weaknesses: weak.slice(0, 15).map((w) => ({
      lo: w.lo,
      evidenceVi: clip(weakEvidenceVi(w), 400),
      severity: severityOf(w),
      chapter: w.chapter,
      section: w.section,
      mistakes: w.mistakes,
      misconception: w.misconception,
      correctionVi: clip(correctionFor(w), 400),
    })),
    patterns: e.patterns.slice(0, 5).map((p) => ({
      kind: p.kind,
      evidenceVi: `${p.count} lần trong ${p.sessions} phiên${p.los.length ? `, ở ${p.los.slice(0, 4).join(', ')}` : ''}.`,
      strength: p.strength as 'confirmed' | 'probable' | 'hypothesis',
    })),
    improvement: { summaryVi: clip(improvementSummary, 800), improved, unchanged, regressed },
    comparison,
    recommendations: recs.slice(0, 8),
    readinessVi: clip(
      r
        ? `${r.levelVi} (${lower(CONFIDENCE_VI[r.confidence as Confidence] ?? r.confidence)}).${r.risks.length ? ` Rủi ro chính: ${r.risks.slice(0, 3).join(' ')}` : ''}`
        : 'Loại báo cáo này không đánh giá mức sẵn sàng thi; xem báo cáo “Mức sẵn sàng thi”.',
      600,
    ),
    confidence: e.confidence,
    limitationsVi: e.limitations.length
      ? e.limitations
      : e.confidence === 'insufficient' || e.confidence === 'low'
        ? ['Dữ liệu còn ít.']
        : [],
  }
}
