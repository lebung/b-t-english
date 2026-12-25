// Lộ trình ngoại tuyến theo luật, dự báo tiến độ và kế hoạch hằng ngày
import type { Cefr } from '@shared/content'
import type { ModuleId, PlanLesson, RoadmapSummary, RoadmapWeek, Skill } from '@shared/types'
import { SKILLS } from '@shared/types'
import { CUMULATIVE_HOURS, averageCefr, cefrAt, cefrIndex } from './cefr'
import { hashString, seededRandom } from './dates'

export interface SkillSnapshot {
  skill: Skill
  cefr: Cefr
  score: number
}

export interface RoadmapInput {
  displayName: string
  dailyMinutes: number
  targetCefr: Cefr
  interests: string[]
  purposes: string[]
  skills: SkillSnapshot[]
  grammarTopics: { id: string; title: string; cefr: Cefr }[]
  studyDaysPerWeek?: number
}

// Các kỹ năng yếu nhất (theo bậc rồi điểm), dùng chọn kỹ năng ưu tiên
export function weakestSkills(skills: SkillSnapshot[], n = 2): Skill[] {
  return [...skills]
    .sort((a, b) => cefrIndex(a.cefr) * 100 + a.score - (cefrIndex(b.cefr) * 100 + b.score))
    .slice(0, n)
    .map((s) => s.skill)
}

// Dự báo tiến độ: số giờ cần, số tuần và mốc tuần cho từng bậc tới mục tiêu
export function projectProgress(input: {
  current: Cefr
  currentScore: number
  target: Cefr
  dailyMinutes: number
  studyDaysPerWeek?: number
}): { hoursNeeded: number; estimatedWeeks: number; milestones: { cefr: Cefr; week: number }[] } {
  const days = input.studyDaysPerWeek ?? 6
  const hoursPerWeek = Math.max(0.5, (input.dailyMinutes * days) / 60)
  const ci = cefrIndex(input.current)
  const ti = cefrIndex(input.target)
  const levelStart = ci === 0 ? 0 : CUMULATIVE_HOURS[cefrAt(ci - 1)]
  // Số giờ đã "tích lũy" trong bậc hiện tại
  const levelSpan = CUMULATIVE_HOURS[input.current] - levelStart
  const done = levelStart + (levelSpan * Math.min(100, Math.max(0, input.currentScore))) / 100
  if (ti <= ci) return { hoursNeeded: 0, estimatedWeeks: 0, milestones: [] }
  const milestones: { cefr: Cefr; week: number }[] = []
  for (let i = ci + 1; i <= ti; i++) {
    const lvl = cefrAt(i)
    // Đạt bậc i nghĩa là hoàn thành số giờ của bậc i-1 -> i
    const hours = CUMULATIVE_HOURS[cefrAt(i - 1)] - done
    milestones.push({ cefr: lvl, week: Math.max(1, Math.ceil(Math.max(0, hours) / hoursPerWeek)) })
  }
  const hoursNeeded = Math.max(0, Math.round(CUMULATIVE_HOURS[cefrAt(ti - 1)] - done))
  return { hoursNeeded, estimatedWeeks: Math.max(1, Math.ceil(hoursNeeded / hoursPerWeek)), milestones }
}

// Nhãn hiển thị cho các chủ đề sở thích
const THEME_LABELS: Record<string, string> = {
  travel: 'Travel & adventure',
  technology: 'Technology & gadgets',
  business: 'Work & business',
  movies: 'Movies & stories',
  music: 'Music & culture',
  food: 'Food & cooking',
  science: 'Science & nature',
  sports: 'Sports & health',
  psychology: 'Mind & psychology',
  culture: 'Culture & society',
  ielts: 'IELTS topics',
  daily: 'Everyday life',
}

// Lộ trình ngoại tuyến theo luật, cùng dạng đầu ra với lộ trình AI (dự phòng luôn có sẵn)
export function buildOfflineRoadmap(input: RoadmapInput): {
  summary: RoadmapSummary
  weeks: Omit<RoadmapWeek, 'id'>[]
} {
  const levels = input.skills.map((s) => s.cefr)
  const overall = averageCefr(levels.length ? levels : ['A1'])
  const avgScore = input.skills.length ? input.skills.reduce((s, x) => s + x.score, 0) / input.skills.length : 0
  const projection = projectProgress({
    current: overall,
    currentScore: avgScore,
    target: input.targetCefr,
    dailyMinutes: input.dailyMinutes,
    studyDaysPerWeek: input.studyDaysPerWeek,
  })
  // Thiếu kỹ năng nào thì điền theo bậc tổng để luôn có ba ưu tiên xoay vòng
  const known = new Set(input.skills.map((s) => s.skill))
  const allSkills = [
    ...input.skills,
    ...SKILLS.filter((s) => !known.has(s)).map((s) => ({ skill: s, cefr: overall, score: 50 })),
  ]
  const priority = weakestSkills(allSkills, 3)
  const themes = (input.interests.length ? input.interests : ['daily', 'travel', 'movies']).map(
    (i) => THEME_LABELS[i] ?? i,
  )
  // 12 tuần, mỗi tuần xoay chủ đề, kỹ năng trọng tâm và một chủ điểm ngữ pháp
  const weeks: Omit<RoadmapWeek, 'id'>[] = []
  const grammarPool = [...input.grammarTopics].sort((a, b) => cefrIndex(a.cefr) - cefrIndex(b.cefr))
  const startGrammar = Math.max(
    0,
    grammarPool.findIndex((g) => cefrIndex(g.cefr) >= cefrIndex(overall)),
  )
  const wordsPerWeek = Math.round((input.dailyMinutes / 20) * 50)
  for (let w = 0; w < 12; w++) {
    const theme = themes[w % themes.length] as string
    const rotating = SKILLS[(w + 2) % SKILLS.length] as Skill
    const focus = [...new Set([priority[w % 2] as Skill, priority[(w + 1) % 3] as Skill, rotating])].slice(0, 3)
    const grammar = grammarPool[startGrammar + w] ?? grammarPool[grammarPool.length - 1]
    const objectives = [
      `Collect and review ${wordsPerWeek} words around "${theme}"`,
      grammar ? `Grammar Kingdom: ${grammar.title}` : 'Grammar Kingdom: review mistakes from your writing',
      `${focus.includes('listening') ? 3 : 2} Listening Lab sessions with dictation`,
      `Speak for ${Math.max(10, Math.round(input.dailyMinutes * 0.75))} minutes (shadowing + role-play)`,
      `${focus.includes('writing') ? 2 : 1} Writing Workshop task about "${theme}"`,
      w % 2 === 0 ? 'Play one Cinema Mode story to the end' : 'Read 2 stories or articles in Reading Adventure',
    ]
    weeks.push({ weekIndex: w + 1, theme, focusSkills: focus, objectives, status: w === 0 ? 'current' : 'upcoming' })
  }
  // Thói quen mỗi ngày chia theo tỷ lệ phút học
  const minutes = input.dailyMinutes
  const routine: RoadmapSummary['dailyRoutine'] = [
    { skill: 'review', minutes: Math.max(5, Math.round(minutes * 0.2)), activity: 'Flashcard review (FSRS)' },
    { skill: priority[0] as Skill, minutes: Math.round(minutes * 0.35), activity: `Focus on ${priority[0]}` },
    { skill: priority[1] as Skill, minutes: Math.round(minutes * 0.25), activity: `Practice ${priority[1]}` },
    {
      skill: 'cinema',
      minutes: Math.max(5, Math.round(minutes * 0.2)),
      activity: 'Cinema Mode scene or AI tutor chat',
    },
  ]
  // Tóm tắt mục tiêu ngắn/dài hạn, mốc và dự báo
  const target = input.targetCefr
  return {
    summary: {
      headline: `From ${overall} to ${target}: ${projection.estimatedWeeks} weeks at ${minutes} min/day`,
      shortTermGoals: [
        `Build a daily habit of ${minutes} minutes`,
        `Raise ${priority[0]} to the next level`,
        `Save and review ${wordsPerWeek * 4} words this month`,
      ],
      longTermGoals: [
        `Reach ${target} across all six skills`,
        ...(input.purposes.includes('ielts') ? ['Be ready for IELTS Academic/General at your target band'] : []),
        'Hold a 10-minute natural conversation in English',
      ],
      prioritySkills: priority,
      milestones: projection.milestones.map((m) => ({ title: `Reach ${m.cefr}`, week: m.week, cefr: m.cefr })),
      projection: {
        currentCefr: overall,
        targetCefr: target,
        hoursNeeded: projection.hoursNeeded,
        estimatedWeeks: projection.estimatedWeeks,
        note: 'Estimate based on typical guided learning hours per CEFR level; self-study pace varies.',
      },
      dailyRoutine: routine,
      interestThemes: themes,
    },
    weeks,
  }
}

// Kỹ năng nào dẫn tới module nào
export const SKILL_MODULE: Record<Skill, ModuleId> = {
  vocabulary: 'vocabulary',
  grammar: 'grammar',
  reading: 'reading',
  listening: 'listening',
  writing: 'writing',
  speaking: 'speaking',
}

export interface LibraryItem {
  module: ModuleId
  ref: string
  title: string
  cefr: Cefr
  minutes: number
}

export type PlannedLesson = Pick<PlanLesson, 'module' | 'title' | 'description' | 'contentRef' | 'estimatedMinutes'>

// Đếm lượt ôn trong ngày. Tiêu đề cũ thiếu chỉ tiêu thì vẫn phải ôn hết.
export function reviewGoalMet(title: string, reviewedToday: number, dueCards: number): boolean {
  const target = Number(/^Review (\d+) due words$/.exec(title)?.[1])
  return reviewedToday > 0 && (dueCards === 0 || (target > 0 && reviewedToday >= target))
}

export interface PlanCore {
  course?: { id: string; title: string; minutes: number }
  voa?: { id: string; title: string }
}

// Giữ chỗ cho giáo trình trước, vẫn hiển thị ôn thẻ đầu buổi.
export function buildDailyPlan(
  input: {
    dateKey: string
    dailyMinutes: number
    focusSkills: Skill[]
    levels: Partial<Record<Skill, Cefr>>
    library: LibraryItem[]
    completedRefs: Set<string>
    dueCards: number
  } & PlanCore,
): PlannedLesson[] {
  // Seed theo ngày để kế hoạch ổn định trong ngày
  const rnd = seededRandom(hashString('plan:' + input.dateKey))
  const plan: PlannedLesson[] = []
  let budget = input.dailyMinutes
  if (input.course) {
    const { id, title, minutes } = input.course
    plan.push({
      module: 'journey',
      title,
      description: 'Next lesson of your course path.',
      contentRef: id,
      estimatedMinutes: minutes,
    })
    budget -= minutes
    if (budget <= 0) return plan
  }
  if (input.dueCards > 0 && budget > 0) {
    const minutes = Math.min(budget, 10, Math.ceil(input.dueCards / 3))
    const count = Math.min(input.dueCards, minutes * 3)
    plan.unshift({
      module: 'vocabulary',
      title: `Review ${count} due words`,
      description: 'Spaced repetition keeps words in long-term memory.',
      contentRef: null,
      estimatedMinutes: minutes,
    })
    budget -= minutes
  }
  const voaMinutes = 12
  if (input.voa && budget >= voaMinutes) {
    plan.push({
      module: 'voa',
      title: `VOA: ${input.voa.title}`,
      description: 'Watch the episode, read the conversation, learn the key words.',
      contentRef: input.voa.id,
      estimatedMinutes: voaMinutes,
    })
    budget -= voaMinutes
  }
  // Chọn bài chưa học, đúng bậc, vừa phút còn lại; nới dần: cao hơn 1 bậc. Chỉ khi module hết hẳn bài hợp bậc mới
  // lấy bài bất kỳ: thiếu phút không phải lý do để đưa bài sai bậc hay bài đã học
  const pick = (module: ModuleId, level: Cefr): LibraryItem | null => {
    const all = input.library.filter((it) => it.module === module)
    const short = (list: LibraryItem[]) => list.filter((it) => it.minutes <= budget)
    const fits = (it: LibraryItem, maxUp: number) =>
      !input.completedRefs.has(it.ref) &&
      cefrIndex(it.cefr) <= cefrIndex(level) + maxUp &&
      cefrIndex(it.cefr) >= cefrIndex(level) - 1
    const near = all.filter((it) => fits(it, 1))
    const pool = short(near.filter((it) => fits(it, 0)))
    const any = pool.length ? pool : short(near.length ? near : all)
    if (!any.length) return null
    return any[Math.floor(rnd() * any.length)] as LibraryItem
  }
  const addPractice = (item: LibraryItem) => {
    plan.push({
      module: item.module,
      title: item.title,
      description: describe(item.module),
      contentRef: item.ref,
      estimatedMinutes: item.minutes,
    })
    budget -= item.minutes
  }
  for (const skill of input.focusSkills) {
    if (budget <= 0) break
    const module = SKILL_MODULE[skill]
    if (module === 'vocabulary' && plan.some((p) => p.module === 'vocabulary')) continue
    const item = pick(module, input.levels[skill] ?? 'A1')
    if (item) addPractice(item)
    else if (module === 'vocabulary' && budget >= 10) {
      plan.push({
        module,
        title: 'Collect 10 new words',
        description: describe(module),
        contentRef: null,
        estimatedMinutes: 10,
      })
      budget -= 10
    }
  }
  const story = pick('cinema', input.levels.listening ?? 'A1')
  if (story) addPractice(story)
  // Hết giáo trình: thử kỹ năng khác, rồi buổi hội thoại ngắn nếu không bài nào vừa.
  if (!plan.length && budget > 0) {
    let other: LibraryItem | null = null
    for (const skill of Object.keys(SKILL_MODULE) as Skill[])
      other ??= pick(SKILL_MODULE[skill], input.levels[skill] ?? 'A1')
    if (other) addPractice(other)
    else if (input.library.length || input.voa || input.focusSkills.length)
      plan.push({
        module: 'tutor',
        title: 'Conversation practice with the AI tutor',
        description: '',
        contentRef: null,
        estimatedMinutes: Math.min(5, budget),
      })
  }
  return plan
}

// Mô tả ngắn cho từng module
function describe(module: ModuleId): string {
  switch (module) {
    case 'listening':
      return 'Listen sentence by sentence, then try dictation.'
    case 'reading':
      return 'Read, tap unknown words, answer the questions.'
    case 'writing':
      return 'Write, self-correct, then compare with the AI feedback.'
    case 'speaking':
      return 'Shadow, repeat or role-play out loud.'
    case 'grammar':
      return 'Learn the pattern and clear the drill.'
    case 'cinema':
      return 'Play the next scenes of an interactive story.'
    case 'vocabulary':
      return 'Grow your word collection.'
    default:
      return ''
  }
}

// ===== Dịch lúc hiển thị (PLAN 4.7) =====
// Tiêu đề và mô tả của kế hoạch ngày được lưu, đồng bộ và so bằng regex (/review/i chọn mục ôn thẻ,
// khóa tự nhiên date:module:ref|title), nên nguồn giữ nguyên từng byte; giao diện hai bản gọi hai hàm dưới.

type UiLang = 'vi' | 'en'

const PLAN_TITLE_FIXED: Record<string, { vi: string; en: string }> = {
  'Collect 10 new words': { vi: 'Thu thập 10 từ mới', en: 'Collect 10 new words' },
  'Review due flashcards': { vi: 'Ôn các thẻ cần ôn', en: 'Review the cards due' },
  'Conversation practice with the AI tutor': {
    vi: 'Luyện hội thoại với Gia sư AI',
    en: 'Conversation practice with the AI tutor',
  },
}

const PLAN_MODULE_TITLE: Record<string, { vi: string; en: string }> = {
  vocabulary: { vi: 'Từ vựng', en: 'Vocabulary' },
  listening: { vi: 'Nghe', en: 'Listening' },
  speaking: { vi: 'Nói', en: 'Speaking' },
  reading: { vi: 'Đọc', en: 'Reading' },
  writing: { vi: 'Viết', en: 'Writing' },
  grammar: { vi: 'Ngữ pháp', en: 'Grammar' },
  cinema: { vi: 'Truyện tương tác', en: 'Interactive stories' },
  tutor: { vi: 'Gia sư AI', en: 'AI tutor' },
}

// Tiêu đề mục kế hoạch để hiển thị: chuỗi do code sinh ra thì dịch, tên bài (nội dung học) giữ nguyên
export function displayPlanTitle(title: string, lang: UiLang = 'vi'): string {
  const review = /^Review (\d+) due words$/.exec(title)
  if (review) return lang === 'vi' ? `Ôn ${review[1]} thẻ cần ôn` : `Review ${review[1]} cards due`
  const fixed = PLAN_TITLE_FIXED[title]
  if (fixed) return fixed[lang]
  // Coach không tìm được bài thì lấy tên module làm tiêu đề
  const mod = PLAN_MODULE_TITLE[title]
  if (mod) return mod[lang]
  return title
}

const PLAN_DESC_VI: Record<string, string> = {
  'Spaced repetition keeps words in long-term memory.': 'Ôn cách quãng giúp nhớ từ lâu dài.',
  'Listen sentence by sentence, then try dictation.': 'Nghe từng câu rồi chép chính tả.',
  'Read, tap unknown words, answer the questions.': 'Đọc, chạm từ chưa biết, trả lời câu hỏi.',
  'Write, self-correct, then compare with the AI feedback.': 'Viết, tự sửa rồi so với nhận xét của AI.',
  'Shadow, repeat or role-play out loud.': 'Nói đuổi, nhắc lại hoặc nhập vai thành tiếng.',
  'Learn the pattern and clear the drill.': 'Học cấu trúc rồi làm hết bài luyện.',
  'Play the next scenes of an interactive story.': 'Chơi tiếp các cảnh của một truyện tương tác.',
  'Grow your word collection.': 'Làm giàu kho từ của bạn.',
  'Next lesson of your course path.': 'Bài tiếp theo trong giáo trình.',
  'Watch the episode, read the conversation, learn the key words.': 'Xem video, đọc hội thoại, học từ khóa.',
}

// Mô tả mục kế hoạch để hiển thị; "AI Coach · <trọng tâm> · …" (coach ghi) đổi tên tính năng theo bảng 4.7
export function displayPlanDescription(description: string, lang: UiLang = 'vi'): string {
  if (description.startsWith('AI Coach · '))
    return `${lang === 'vi' ? 'Huấn luyện AI' : 'AI coach'} · ${description.slice('AI Coach · '.length)}`
  if (lang === 'en') return description
  return PLAN_DESC_VI[description] ?? description
}

// ===== Lộ trình 12 tuần: dịch lúc hiển thị (duyệt GĐ3, PLAN 4.7) =====
// buildOfflineRoadmap sinh chuỗi tiếng Anh cố định; lộ trình đã lưu và đồng bộ giữ nguyên từng byte,
// giao diện tiếng Việt dịch các mẫu do code sinh ra. Chuỗi lạ (AI viết) giữ nguyên.

const THEME_VI: Record<string, string> = {
  'Travel & adventure': 'Du lịch và khám phá',
  'Technology & gadgets': 'Công nghệ và thiết bị',
  'Work & business': 'Công việc và kinh doanh',
  'Movies & stories': 'Phim và truyện',
  'Music & culture': 'Âm nhạc và văn hóa',
  'Food & cooking': 'Ẩm thực và nấu ăn',
  'Science & nature': 'Khoa học và thiên nhiên',
  'Sports & health': 'Thể thao và sức khỏe',
  'Mind & psychology': 'Tâm lý học',
  'Culture & society': 'Văn hóa và xã hội',
  'IELTS topics': 'Chủ đề IELTS',
  'Everyday life': 'Cuộc sống hằng ngày',
}

const SKILL_VI: Record<string, string> = {
  vocabulary: 'từ vựng',
  grammar: 'ngữ pháp',
  reading: 'đọc',
  listening: 'nghe',
  writing: 'viết',
  speaking: 'nói',
}

const ROADMAP_FIXED_VI: Record<string, string> = {
  'Grammar Kingdom: review mistakes from your writing': 'Ngữ pháp: ôn lại lỗi trong bài viết của bạn',
  'Play one Cinema Mode story to the end': 'Chơi hết một truyện tương tác',
  'Read 2 stories or articles in Reading Adventure': 'Đọc 2 truyện hoặc bài báo ở mục Đọc',
  'Be ready for IELTS Academic/General at your target band': 'Sẵn sàng thi IELTS Academic/General ở band mục tiêu',
  'Hold a 10-minute natural conversation in English': 'Trò chuyện tự nhiên 10 phút bằng tiếng Anh',
  'Estimate based on typical guided learning hours per CEFR level; self-study pace varies.':
    'Ước tính theo số giờ học có hướng dẫn thường cần cho mỗi cấp CEFR; tốc độ tự học mỗi người một khác.',
  'Flashcard review (FSRS)': 'Ôn thẻ',
  'Cinema Mode scene or AI tutor chat': 'Một cảnh truyện tương tác hoặc trò chuyện với Gia sư AI',
}

const themeVi = (t: string): string => THEME_VI[t] ?? t
const skillVi = (s: string): string => SKILL_VI[s] ?? s

const ROADMAP_PATTERNS_VI: [RegExp, (m: RegExpExecArray) => string][] = [
  [
    /^From (\S+) to (\S+): (\d+) weeks at (\d+) min\/day( \(personalised\))?$/,
    (m) => `Từ ${m[1]} lên ${m[2]}: ${m[3]} tuần, ${m[4]} phút mỗi ngày${m[5] ? ' (cá nhân hóa)' : ''}`,
  ],
  [/^Reach (\S+) across all six skills$/, (m) => `Đạt ${m[1]} ở cả sáu kỹ năng`],
  [/^Reach (\S+)$/, (m) => `Đạt ${m[1]}`],
  [/^Build a daily habit of (\d+) minutes$/, (m) => `Tạo thói quen học ${m[1]} phút mỗi ngày`],
  [/^Raise (\w+) to the next level$/, (m) => `Nâng kỹ năng ${skillVi(m[1] as string)} lên cấp tiếp theo`],
  [/^Save and review (\d+) words this month$/, (m) => `Lưu và ôn ${m[1]} từ trong tháng này`],
  [
    /^Collect and review (\d+) words around "(.*)"$/,
    (m) => `Thu thập và ôn ${m[1]} từ về chủ đề "${themeVi(m[2] as string)}"`,
  ],
  [/^Grammar Kingdom: (.+)$/, (m) => `Ngữ pháp: ${m[1]}`],
  [/^(\d+) Listening Lab sessions with dictation$/, (m) => `${m[1]} buổi Nghe có chép chính tả`],
  [/^Speak for (\d+) minutes \(shadowing \+ role-play\)$/, (m) => `Nói ${m[1]} phút (nói đuổi và nhập vai)`],
  [/^(\d+) Writing Workshop task about "(.*)"$/, (m) => `${m[1]} bài Viết về "${themeVi(m[2] as string)}"`],
  [/^Focus on (\w+)$/, (m) => `Tập trung vào ${skillVi(m[1] as string)}`],
  [/^Practice (\w+)$/, (m) => `Luyện ${skillVi(m[1] as string)}`],
]

/** Chuỗi của lộ trình 12 tuần (tiêu đề, mục tiêu, mốc, ghi chú, chủ đề tuần, việc tuần, thói quen) để hiển thị. */
export function displayRoadmapText(text: string, lang: UiLang = 'vi'): string {
  if (!text) return text
  // Ghi chú song ngữ "English … / Tiếng Việt …" (main/roadmap.ts, journeyCore.ts): chỉ hiện phần đúng ngôn ngữ
  const bi = / \/ (?=.*[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũỳýỵỷỹ])/i.exec(text)
  if (bi) return lang === 'vi' ? text.slice(bi.index + 3) : text.slice(0, bi.index)
  if (lang === 'en') return text
  const fixed = ROADMAP_FIXED_VI[text] ?? THEME_VI[text]
  if (fixed) return fixed
  for (const [re, fn] of ROADMAP_PATTERNS_VI) {
    const m = re.exec(text)
    if (m) return fn(m)
  }
  return text
}
