import {
  MISTAKE_RESET,
  mistakeDraft,
  mistakeReset,
  patternId,
  patternKey,
  mistakeTotal,
  type Draft,
} from '@shared/evidence'
import { mistakeStats, recordEvidence } from './evidence'
// Mô hình người học: hồ sơ, CEFR từng kỹ năng, mục tiêu, bộ nhớ lỗi lặp lại
import type { Cefr } from '@shared/content'
import type { LearningGoal, Profile, Skill, SkillLevel } from '@shared/types'
import { SKILLS } from '@shared/types'
import { averageCefr, SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { cleanInline } from '@core/text'
import type { AppDatabase } from '../../db/database'
import type { LearnerSummary } from '../ai/prompt'
import { definedOnly } from '../errors'

interface ProfileRow {
  display_name: string
  self_reported_level: Profile['selfReportedLevel']
  overall_cefr: Cefr | null
  target_cefr: Cefr
  target_ielts: number | null
  daily_minutes: number
  purposes: string
  interests: string
  learning_style: Profile['learningStyle']
  onboarding_completed_at: string | null
  created_at: string
}

interface SkillRow {
  skill: Skill
  cefr: Cefr
  score: number
  source: SkillLevel['source']
  estimated: number
  updated_at: string
}

interface GoalRow {
  id: number
  kind: LearningGoal['kind']
  title: string
  metric: LearningGoal['metric']
  target_value: number
  current_value: number
  target_date: string | null
  status: LearningGoal['status']
  created_at: string
}

// Đọc cột JSON dạng danh sách chuỗi; dữ liệu hỏng trả mảng rỗng
const parseList = (s: string): string[] => {
  try {
    const v = JSON.parse(s) as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

// Bản vá hồ sơ; onboardingCompleted đặt hoặc xoá mốc hoàn tất onboarding
export type ProfilePatch = Partial<Omit<Profile, 'createdAt' | 'onboardingCompletedAt'>> & {
  onboardingCompleted?: boolean
}

// Dịch vụ mô hình người học: hồ sơ, trình độ từng kỹ năng, mục tiêu, bộ nhớ lỗi
export class LearnerService {
  constructor(
    private readonly db: AppDatabase,
    private readonly now: () => Date = () => new Date(),
  ) {}

  // Lấy hàng hồ sơ duy nhất (id = 1), chưa có thì tạo
  private ensureProfile(): ProfileRow {
    const row = this.db.get<ProfileRow>('SELECT * FROM user_profile WHERE id = 1')
    if (row) return row
    const ts = this.now().toISOString()
    this.db.run('INSERT INTO user_profile(id, created_at, updated_at) VALUES (1, ?, ?)', [ts, ts])
    return this.db.get<ProfileRow>('SELECT * FROM user_profile WHERE id = 1') as ProfileRow
  }

  // Hồ sơ người học (danh sách lưu dạng JSON trong DB)
  profile(): Profile {
    const r = this.ensureProfile()
    return {
      displayName: r.display_name,
      selfReportedLevel: r.self_reported_level,
      overallCefr: r.overall_cefr,
      targetCefr: r.target_cefr,
      targetIelts: r.target_ielts,
      dailyMinutes: r.daily_minutes,
      purposes: parseList(r.purposes),
      interests: parseList(r.interests),
      learningStyle: r.learning_style,
      onboardingCompletedAt: r.onboarding_completed_at,
      createdAt: r.created_at,
    }
  }

  // Cập nhật hồ sơ và chuẩn hoá giá trị trước khi lưu
  updateProfile(patch: ProfilePatch): Profile {
    const cur = this.profile()
    // `{ displayName: undefined }` nghĩa là giữ nguyên, không bao giờ xoá cột
    const next = { ...cur, ...definedOnly(patch) }
    // Mốc hoàn tất onboarding: đặt lần đầu, xoá khi cờ false, còn lại giữ nguyên
    const completedAt =
      patch.onboardingCompleted === true
        ? (cur.onboardingCompletedAt ?? this.now().toISOString())
        : patch.onboardingCompleted === false
          ? null
          : cur.onboardingCompletedAt
    // Giới hạn dữ liệu: tên 60 ký tự, 5–240 phút/ngày, tối đa 12 mục đích, 20 sở thích
    this.db.run(
      `UPDATE user_profile SET display_name = ?, self_reported_level = ?, overall_cefr = ?, target_cefr = ?, target_ielts = ?,
       daily_minutes = ?, purposes = ?, interests = ?, learning_style = ?, onboarding_completed_at = ?, updated_at = ? WHERE id = 1`,
      [
        cleanInline(next.displayName, 60),
        next.selfReportedLevel,
        next.overallCefr,
        next.targetCefr,
        next.targetIelts,
        Math.round(Math.min(240, Math.max(5, next.dailyMinutes))),
        JSON.stringify(next.purposes.slice(0, 12)),
        JSON.stringify(next.interests.slice(0, 20)),
        next.learningStyle,
        completedAt,
        this.now().toISOString(),
      ],
    )
    return this.profile()
  }

  // Trình độ mọi kỹ năng; kỹ năng chưa có dữ liệu lấy theo mức tự đánh giá
  skillLevels(): SkillLevel[] {
    const rows = this.db.all<SkillRow>('SELECT * FROM skill_levels')
    const byKey = new Map(rows.map((r) => [r.skill, r]))
    const fallback = SELF_LEVEL_TO_CEFR[this.profile().selfReportedLevel]
    return SKILLS.map((skill) => {
      const r = byKey.get(skill)
      return r
        ? {
            skill,
            cefr: r.cefr,
            score: r.score,
            source: r.source,
            estimated: r.estimated === 1,
            updatedAt: r.updated_at,
          }
        : { skill, cefr: fallback, score: 0, source: 'self' as const, estimated: true, updatedAt: '' }
    })
  }

  // Ghi đè trình độ một kỹ năng (điểm kẹp 0–100) rồi tính lại CEFR tổng
  setSkillLevel(level: Omit<SkillLevel, 'updatedAt'>): void {
    this.db.run(
      `INSERT INTO skill_levels(skill, cefr, score, source, estimated, updated_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(skill) DO UPDATE SET cefr = excluded.cefr, score = excluded.score, source = excluded.source,
       estimated = excluded.estimated, updated_at = excluded.updated_at`,
      [
        level.skill,
        level.cefr,
        Math.min(100, Math.max(0, level.score)),
        level.source,
        level.estimated ? 1 : 0,
        this.now().toISOString(),
      ],
    )
    this.refreshOverall()
  }

  // Cộng điểm tiến bộ trong trình độ hiện tại; đủ 100 thì lên bậc CEFR kế tiếp
  addSkillProgress(skill: Skill, delta: number): SkillLevel {
    const cur = this.skillLevels().find((s) => s.skill === skill) as SkillLevel
    let score = cur.score + delta
    let cefr = cur.cefr
    const order = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
    if (score >= 100 && cefr !== 'C2') {
      cefr = order[order.indexOf(cefr) + 1] as Cefr
      score = score - 100
    }
    this.setSkillLevel({ skill, cefr, score: Math.min(100, Math.max(0, score)), source: 'progress', estimated: true })
    return this.skillLevels().find((s) => s.skill === skill) as SkillLevel
  }

  // CEFR tổng là trung bình CEFR của các kỹ năng
  private refreshOverall() {
    const overall = averageCefr(this.skillLevels().map((s) => s.cefr))
    this.db.run('UPDATE user_profile SET overall_cefr = ? WHERE id = 1', [overall])
  }

  // CEFR tổng; chưa tính thì suy từ mức tự đánh giá
  overallCefr(): Cefr {
    const p = this.profile()
    return p.overallCefr ?? SELF_LEVEL_TO_CEFR[p.selfReportedLevel]
  }

  // Mục tiêu chưa lưu trữ, mục đang làm trước
  goals(): LearningGoal[] {
    return this.db
      .all<GoalRow>("SELECT * FROM learning_goals WHERE status != 'archived' ORDER BY status, created_at DESC")
      .map((r) => ({
        id: r.id,
        kind: r.kind,
        title: r.title,
        metric: r.metric,
        targetValue: r.target_value,
        currentValue: r.current_value,
        targetDate: r.target_date,
        status: r.status,
        createdAt: r.created_at,
      }))
  }

  // Tạo mới hoặc sửa mục tiêu (có id là sửa); không đụng giá trị hiện tại
  saveGoal(goal: Omit<LearningGoal, 'id' | 'createdAt' | 'currentValue'> & { id?: number }): LearningGoal[] {
    if (goal.id) {
      this.db.run(
        'UPDATE learning_goals SET kind = ?, title = ?, metric = ?, target_value = ?, target_date = ?, status = ? WHERE id = ?',
        [
          goal.kind,
          cleanInline(goal.title, 200),
          goal.metric,
          goal.targetValue,
          goal.targetDate || null,
          goal.status,
          goal.id,
        ],
      )
    } else {
      this.db.run(
        'INSERT INTO learning_goals(kind, title, metric, target_value, target_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          goal.kind,
          cleanInline(goal.title, 200),
          goal.metric,
          goal.targetValue,
          goal.targetDate || null,
          goal.status,
          this.now().toISOString(),
        ],
      )
    }
    return this.goals()
  }

  // Xoá mục tiêu rồi trả danh sách mới
  deleteGoal(id: number): LearningGoal[] {
    this.db.run('DELETE FROM learning_goals WHERE id = ?', [id])
    return this.goals()
  }

  // Cộng tiến độ cho mục tiêu đang làm theo metric; đạt đích thì chuyển 'done'
  bumpGoals(metric: LearningGoal['metric'], amount: number): void {
    if (amount <= 0 || metric === 'none') return
    this.db.run(
      `UPDATE learning_goals SET current_value = current_value + ?,
       status = CASE WHEN current_value + ? >= target_value AND target_value > 0 THEN 'done' ELSE status END
       WHERE status = 'active' AND metric = ?`,
      [amount, amount, metric],
    )
  }

  // Ghi lỗi lặp lại, gộp theo khoá chuẩn hoá (loại + mẫu); gặp lại thì tăng count
  recordMistake(
    m: { category: string; pattern: string; example?: string; correction?: string },
    draft?: Draft,
    id?: string,
  ): void {
    if (!m.pattern.trim()) return
    const key = patternKey(m.category, m.pattern)
    const at = this.now().toISOString()
    this.db.transaction(() => {
      const stats = mistakeStats(this.db, patternId(key))
      const prev = this.db.get<{ count: number; evidence_count: number | null }>(
        'SELECT count,evidence_count FROM learner_mistakes WHERE pattern_key=?',
        [key],
      )
      const count = mistakeTotal(stats, prev?.count ?? 0)
      const projected = Math.max(stats.total, prev?.evidence_count ?? 0)
      if (!recordEvidence(this.db, at, mistakeDraft(key, stats, count, projected, draft), id)) return
      this.db.run(
        `INSERT INTO learner_mistakes(category,pattern,pattern_key,example,correction,count,last_seen_at,evidence_count)
        VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(pattern_key) DO UPDATE SET count=excluded.count,evidence_count=excluded.evidence_count,example=excluded.example,correction=excluded.correction,last_seen_at=excluded.last_seen_at`,
        [
          m.category.slice(0, 40),
          m.pattern.slice(0, 200),
          key,
          (m.example ?? '').slice(0, 300),
          (m.correction ?? '').slice(0, 300),
          count + 1,
          at,
          projected + 1,
        ],
      )
    })
  }

  // Lỗi hay gặp nhất trước, cùng số lần thì lỗi mới hơn trước
  mistakes(limit = 20) {
    const totals = new Map(
      this.db
        .all<{ mistake: string; total: number; baseline: number }>(
          `WITH reset AS (SELECT mistake AS m, MAX(at) AS t FROM evidence_events
             WHERE mistake IS NOT NULL AND source=? GROUP BY mistake)
           SELECT mistake,COUNT(*) AS total,COALESCE(MAX(baseline),0) AS baseline
           FROM evidence_events LEFT JOIN reset ON reset.m=mistake
           WHERE mistake IS NOT NULL AND source<>? AND at>COALESCE(reset.t,'') GROUP BY mistake`,
          [MISTAKE_RESET, MISTAKE_RESET],
        )
        .map((s) => [s.mistake, s]),
    )
    return this.db
      .all<{
        id: number
        pattern_key: string
        category: string
        pattern: string
        example: string
        correction: string
        count: number
        last_seen_at: string
      }>('SELECT * FROM learner_mistakes ORDER BY last_seen_at DESC')
      .map((r) => ({
        id: r.id,
        category: r.category,
        pattern: r.pattern,
        example: r.example,
        correction: r.correction,
        count: mistakeTotal(totals.get(patternId(r.pattern_key)) ?? { baseline: 0, total: 0 }, r.count),
        lastSeenAt: r.last_seen_at,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
  }

  deleteMistake(id: number): void {
    this.db.transaction(() => {
      const key = this.db.value<string>('SELECT pattern_key FROM learner_mistakes WHERE id = ?', [id])
      if (!key) return
      recordEvidence(this.db, this.now().toISOString(), mistakeReset(key))
      this.db.run('DELETE FROM learner_mistakes WHERE id = ?', [id])
    })
  }

  // Hồ sơ gọn đưa vào mọi prompt AI (chỉ tên hiển thị và sở thích, không dữ liệu cá nhân khác)
  summary(): LearnerSummary {
    const p = this.profile()
    return {
      displayName: p.displayName,
      overallCefr: this.overallCefr(),
      targetCefr: p.targetCefr,
      skills: this.skillLevels().map((s) => ({ skill: s.skill, cefr: s.cefr })),
      interests: p.interests,
      purposes: p.purposes,
      mistakes: this.mistakes(5).map((m) => ({
        category: m.category,
        pattern: m.pattern,
        correction: m.correction,
        count: m.count,
      })),
    }
  }
}
