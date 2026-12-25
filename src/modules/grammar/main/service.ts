import { grammarAnswer } from '@shared/evidence'
import { recordEvidence } from '../../../main/kernel/learner/evidence'
// Logic Grammar Kingdom: độ thành thạo, gợi ý, chấm drill, bài AI
import type { Cefr, GrammarTopic } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import { cefrIndex } from '@core/cefr'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import {
  checkAnswer,
  fillGap,
  type GeneratedExercises,
  type GrammarAnswerResult,
  type GrammarCastle,
  type GrammarExercise,
  type GrammarOverview,
  type GrammarRecommendation,
  type GrammarSubmitResult,
  type GrammarTopicCard,
  type GrammarTopicView,
  type MistakeExplanation,
  type RecurringGrammarMistake,
  type TopicStatus,
} from '../contract'
import { explainPrompt, exerciseLeak, exercisesPrompt } from './prompts'

export const MASTERY_THRESHOLD = 0.8

const CASTLE_NAMES: Record<Cefr, { en: string; vi: string }> = {
  A1: { en: 'Foundation Keep', vi: 'Thành Nền Móng' },
  A2: { en: 'Timekeeper Tower', vi: 'Tháp Thời Gian' },
  B1: { en: 'Castle of Connections', vi: 'Lâu đài Kết Nối' },
  B2: { en: 'Citadel of Precision', vi: 'Thành trì Chính Xác' },
  C1: { en: 'Summit Palace', vi: 'Cung điện Đỉnh Cao' },
  C2: { en: 'Crown of Mastery', vi: 'Vương miện Bậc Thầy' },
}

// Dòng lần làm bài trong DB
interface AttemptRow {
  content_ref: string
  score: number | null
  details: string | null
  created_at: string
}

// Chi tiết lần làm bài lưu dạng JSON
interface AttemptDetails {
  correct: number
  total: number
}

type SubmitAnswer = { exerciseId: string; given: string; exercise?: GrammarExercise }

// Đọc JSON chi tiết, trả mặc định nếu hỏng
const parseDetails = (s: string | null): AttemptDetails => {
  try {
    const v = JSON.parse(s ?? '{}') as Partial<AttemptDetails>
    return { correct: Number(v.correct ?? 0), total: Number(v.total ?? 0) }
  } catch {
    return { correct: 0, total: 0 }
  }
}

// Trạng thái chủ đề theo độ thành thạo và số lần làm
const statusOf = (mastery: number, attempts: number): TopicStatus =>
  mastery >= MASTERY_THRESHOLD ? 'mastered' : attempts > 0 ? 'learning' : 'new'

// Chữ thường và bỏ dấu để so khớp
const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// Ánh xạ mẫu lỗi đã ghi (tên chủ đề hoặc văn bản tự do) sang chủ đề
export function matchTopic(pattern: string, topics: GrammarTopic[]): GrammarTopic | null {
  const p = norm(pattern)
  if (!p) return null
  const exact = topics.find((t) => norm(t.title) === p)
  if (exact) return exact
  // So khớp từ khoá trên id chủ đề ("gr-past-simple" → "past simple")
  let best: { topic: GrammarTopic; score: number } | null = null
  for (const t of topics) {
    const key = t.id.replace(/^gr-/, '').replace(/-/g, ' ')
    const words = key.split(' ').filter((w) => w.length > 2)
    if (!words.length) continue
    if (p.includes(key)) return t
    const hits = words.filter((w) => p.includes(w)).length
    const score = hits / words.length
    if (score >= 0.99 && (!best || score > best.score)) best = { topic: t, score }
  }
  return best?.topic ?? null
}

// Dịch vụ Grammar Kingdom
export class GrammarService {
  constructor(private readonly kernel: Kernel) {}

  // Mọi chủ đề đóng gói
  private topics(): GrammarTopic[] {
    return this.kernel.content.grammar()
  }

  // Lấy chủ đề theo id, ném lỗi nếu không có
  private topicOrThrow(id: string): GrammarTopic {
    const t = this.topics().find((x) => x.id === id)
    if (!t) throw new UserError('not_found', 'Không tìm thấy chủ điểm ngữ pháp này.')
    return t
  }

  // Mọi lần làm bài đã lưu
  private attempts(): AttemptRow[] {
    return this.kernel.db.all<AttemptRow>(
      "SELECT content_ref, score, details, created_at FROM lesson_attempts WHERE module = 'grammar' AND content_ref IS NOT NULL ORDER BY created_at ASC, id ASC",
    )
  }

  // Lỗi ngữ pháp lặp lại từ nhật ký lỗi chung
  private grammarMistakes(): RecurringGrammarMistake[] {
    const topics = this.topics()
    return this.kernel.learner
      .mistakes(100)
      .filter((m) => m.category === 'grammar')
      .map((m) => ({
        pattern: m.pattern,
        example: m.example,
        correction: m.correction,
        count: m.count,
        topicId: matchTopic(m.pattern, topics)?.id ?? null,
      }))
  }

  // Trình độ ngữ pháp hiện tại của người học
  private grammarLevel(): { cefr: Cefr; score: number } {
    const s = this.kernel.learner.skillLevels().find((k) => k.skill === 'grammar')
    return { cefr: s?.cefr ?? 'A1', score: s?.score ?? 0 }
  }

  // Thẻ chủ đề kèm độ thành thạo và trạng thái
  private cards(): GrammarTopicCard[] {
    const byTopic = new Map<string, AttemptRow[]>()
    for (const a of this.attempts()) byTopic.set(a.content_ref, [...(byTopic.get(a.content_ref) ?? []), a])
    const mistakeCounts = new Map<string, number>()
    for (const m of this.grammarMistakes())
      if (m.topicId) mistakeCounts.set(m.topicId, (mistakeCounts.get(m.topicId) ?? 0) + m.count)
    return this.topics().map((t) => {
      const rows = byTopic.get(t.id) ?? []
      const mastery = rows.reduce((b, r) => Math.max(b, r.score ?? 0), 0)
      const last = rows[rows.length - 1]
      return {
        id: t.id,
        title: t.title,
        cefr: t.cefr,
        summaryEn: t.summaryEn,
        exerciseCount: t.exercises.length,
        mastery,
        attempts: rows.length,
        lastScore: last?.score ?? null,
        lastAt: last?.created_at ?? null,
        mistakeCount: mistakeCounts.get(t.id) ?? 0,
        status: statusOf(mastery, rows.length),
      }
    })
  }

  // Chọn chủ đề kế: lỗi lặp trước, rồi chủ đề chưa thạo đầu tiên trong trình độ
  recommend(cards: GrammarTopicCard[], level: Cefr): GrammarRecommendation | null {
    const lvl = cefrIndex(level)
    const open = cards.filter((c) => c.status !== 'mastered')
    const make = (c: GrammarTopicCard, reason: GrammarRecommendation['reason']): GrammarRecommendation => {
      const texts: Record<GrammarRecommendation['reason'], [string, string]> = {
        mistakes: [
          `You keep making mistakes with this (${c.mistakeCount}×). Let's fix it for good.`,
          `Bạn hay mắc lỗi ở chủ điểm này (${c.mistakeCount} lần). Cùng sửa dứt điểm nhé.`,
        ],
        level: [
          `Core grammar for your level (${level}) that you have not mastered yet.`,
          `Ngữ pháp cốt lõi ở trình độ của bạn (${level}) mà bạn chưa thành thạo.`,
        ],
        'next-level': [
          `You have conquered your level – time to climb to ${c.cefr}.`,
          `Bạn đã chinh phục trình độ hiện tại – hãy tiến lên ${c.cefr}.`,
        ],
        review: ['Keep this topic fresh with a quick review.', 'Ôn nhanh để giữ kiến thức luôn vững.'],
      }
      const [reasonEn, reasonVi] = texts[reason]
      return { topicId: c.id, title: c.title, cefr: c.cefr, reason, reasonEn, reasonVi }
    }
    const withMistakes = open
      .filter((c) => c.mistakeCount > 0 && cefrIndex(c.cefr) <= lvl + 1)
      .sort((a, b) => b.mistakeCount - a.mistakeCount || cefrIndex(a.cefr) - cefrIndex(b.cefr))
    if (withMistakes[0]) return make(withMistakes[0], 'mistakes')
    const atLevel = open.filter((c) => cefrIndex(c.cefr) <= lvl)
    // Ưu tiên chủ đề đã bắt đầu, rồi theo thứ tự khoá học
    const started = atLevel.find((c) => c.status === 'learning')
    if (started) return make(started, 'level')
    if (atLevel[0]) return make(atLevel[0], 'level')
    const above = open.sort((a, b) => cefrIndex(a.cefr) - cefrIndex(b.cefr))[0]
    if (above) return make(above, 'next-level')
    const stalest = [...cards].sort((a, b) => (a.lastAt ?? '').localeCompare(b.lastAt ?? ''))[0]
    return stalest ? make(stalest, 'review') : null
  }

  // Dữ liệu trang tổng quan
  overview(): GrammarOverview {
    const cards = this.cards()
    const level = this.grammarLevel()
    const castles: GrammarCastle[] = CEFR_LEVELS.flatMap((cefr) => {
      const topics = cards.filter((c) => c.cefr === cefr)
      if (!topics.length) return []
      return [
        {
          cefr,
          name: CASTLE_NAMES[cefr],
          topics,
          mastered: topics.filter((t) => t.status === 'mastered').length,
          aboveLevel: cefrIndex(cefr) > cefrIndex(level.cefr),
        },
      ]
    })
    return {
      level: level.cefr,
      levelScore: level.score,
      castles,
      recommended: this.recommend(cards, level.cefr),
      totals: {
        topics: cards.length,
        mastered: cards.filter((c) => c.status === 'mastered').length,
        attempts: cards.reduce((s, c) => s + c.attempts, 0),
        exercises: cards.reduce((s, c) => s + c.exerciseCount, 0),
      },
      recurringMistakes: this.grammarMistakes().slice(0, 6),
      aiAvailable: this.kernel.ai.isAvailable(),
    }
  }

  // Dữ liệu trang một chủ đề
  topic(id: string): GrammarTopicView {
    const topic = this.topicOrThrow(id)
    const cards = this.cards()
    const card = cards.find((c) => c.id === id) as GrammarTopicCard
    const all = this.topics()
    const idx = all.findIndex((t) => t.id === id)
    const next =
      all.slice(idx + 1).find((t) => cards.find((c) => c.id === t.id)?.status !== 'mastered') ?? all[idx + 1] ?? null
    const attempts = this.attempts()
      .filter((a) => a.content_ref === id)
      .slice(-8)
      .reverse()
      .map((a) => ({ score: a.score ?? 0, createdAt: a.created_at, ...parseDetails(a.details) }))
    return {
      topic,
      mastery: card.mastery,
      status: card.status,
      attempts,
      mistakeCount: card.mistakeCount,
      nextTopic: next ? { id: next.id, title: next.title, cefr: next.cefr } : null,
      aiAvailable: this.kernel.ai.isAvailable(),
      learnerLevel: this.grammarLevel().cefr,
    }
  }

  // Chấm một lượt drill, lưu kết quả và ghi tiến độ
  submit(input: {
    runId?: string
    topicId: string
    durationSec: number
    answers: SubmitAnswer[]
  }): GrammarSubmitResult {
    const topic = this.topicOrThrow(input.topicId)
    const results: GrammarAnswerResult[] = []
    const wrong: { ex: GrammarExercise; given: string }[] = []
    const drafts: ReturnType<typeof grammarAnswer>[] = []
    for (const a of input.answers) {
      const ex = topic.exercises.find((e) => e.id === a.exerciseId) ?? a.exercise
      if (!ex) throw new UserError('invalid_input', `Bài tập ${a.exerciseId} không thuộc chủ điểm này.`)
      const correct = checkAnswer(ex, a.given)
      drafts.push(grammarAnswer(topic.id, ex, correct))
      results.push({ exerciseId: a.exerciseId, given: a.given, correct, expected: ex.answer })
      if (!correct) wrong.push({ ex, given: a.given })
    }
    const correct = results.filter((r) => r.correct).length
    const total = results.length
    const score = total ? correct / total : 0
    const previousMastery = this.cards().find((c) => c.id === topic.id)?.mastery ?? 0
    const nowIso = this.kernel.now().toISOString()
    const durationSec = Math.round(input.durationSec)

    this.kernel.db.transaction(() => {
      if (input.runId && this.kernel.db.value('SELECT 1 FROM evidence_events WHERE id=?', [input.runId + ':0']))
        throw new UserError('submitted', 'Đã nộp lượt này.')
      this.kernel.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES ('grammar', ?, ?, ?, ?, ?, ?)`,
        [
          topic.id,
          topic.title,
          score,
          durationSec,
          JSON.stringify({ correct, total, wrong: wrong.map((w) => w.ex.id) }),
          nowIso,
        ],
      )
      let missed = 0
      for (const [index, draft] of drafts.entries()) {
        const id = input.runId ? input.runId + ':' + index : undefined
        const w = draft.outcome === 'wrong' ? wrong[missed++] : null
        if (!w || missed > 10) {
          recordEvidence(this.kernel.db, nowIso, draft, id)
          continue
        }
        this.kernel.learner.recordMistake(
          {
            category: 'grammar',
            pattern: topic.title,
            example: `${w.ex.prompt} → ${w.given || '(blank)'}`,
            correction: w.ex.type === 'gap' ? fillGap(w.ex.prompt, w.ex.answer) : w.ex.answer,
          },
          draft,
          id,
        )
      }
    })
    const minutes = Math.max(1, Math.min(30, durationSec ? durationSec / 60 : total * 0.4))
    const reward = this.kernel.progress.record({
      type: 'grammar_done',
      module: 'grammar',
      skill: 'grammar',
      minutes,
      score,
      ref: topic.id,
      title: topic.title,
    })
    // Tiến độ kỹ năng theo chất lượng và độ dài drill (0.5..3)
    const delta = total < 3 ? 0.5 : Math.min(3, Math.max(0.5, 0.5 + 2.5 * score * Math.min(1, total / 6)))
    const skill = this.kernel.learner.addSkillProgress('grammar', Math.round(delta * 10) / 10)
    const mastery = Math.max(previousMastery, score)
    return {
      topicId: topic.id,
      score,
      correct,
      total,
      previousMastery,
      mastery,
      masteredNow: previousMastery < MASTERY_THRESHOLD && mastery >= MASTERY_THRESHOLD,
      results,
      mistakesRecorded: Math.min(10, wrong.length),
      reward,
      skill,
    }
  }

  // Tạo thêm bài tập cho chủ đề bằng AI
  async generate(topicId: string): Promise<GeneratedExercises> {
    const topic = this.topicOrThrow(topicId)
    const level = this.grammarLevel().cefr
    const res = await this.kernel.ai.run(exercisesPrompt, { topic }, { level })
    const stamp = this.kernel.now().getTime().toString(36)
    const exercises: GrammarExercise[] = res.data.exercises
      .filter((e) => !exerciseLeak(e))
      .map((e, i) => ({
        id: `ai-${topic.id}-${stamp}-${i + 1}`,
        type: e.type,
        prompt: e.prompt,
        options: e.type === 'mcq' ? e.options : [],
        answer: e.answer,
        explanation: e.explanation,
      }))
    return { topicId: topic.id, level, exercises, provider: res.provider }
  }

  // Nhờ AI giải thích vì sao đáp án sai
  async explain(input: { topicId: string; exercise: GrammarExercise; given: string }): Promise<MistakeExplanation> {
    const topic = this.topicOrThrow(input.topicId)
    const res = await this.kernel.ai.run(explainPrompt, { topic, exercise: input.exercise, given: input.given })
    return { ...res.data, provider: res.provider }
  }
}
