// Chào mừng người mới: 6 bước (PLAN UX 4.4) – Chào mừng → Tên và trình độ → Mục tiêu → Sở thích → Lịch học → Bài xếp lớp.
// Khóa AI không còn là một bước (thêm trong Cài đặt khi cần); luồng kết thúc trong bài học đầu tiên hoặc bài xếp lớp.
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Compass, PlayCircle, Rocket } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import type { LearningStyle, SelfLevel } from '@shared/types'
import { Button, CefrBadge, CharCount, ChoiceCard, ErrorState, Input, Select, cx } from '@/components/ui'
import { useL, useTx } from '@/i18n'
import { api, toApiError, type ApiError } from '@/lib/api'
import { useApp } from '@/lib/store'
import { BrandMark } from '@/components/shell/BrandMark'
import { ensureRoadmapInBackground, resolveFirstLessonRoute } from '../firstLesson'
import { THEMES, session, type Bi } from '../shared'

interface Draft {
  displayName: string
  selfReportedLevel: SelfLevel
  purposes: string[]
  targetCefr: Cefr
  targetIelts: number | null
  interests: string[]
  dailyMinutes: number
  learningStyle: LearningStyle
}

// v2: 6 bước (bản cũ 8 bước lưu chỉ số bước khác nghĩa)
const STORAGE_KEY = 'lq.journey.onboarding.v2'
const ONBOARDING_STEPS = ['welcome', 'profile', 'goals', 'interests', 'schedule', 'placement'] as const
const STEPS = ONBOARDING_STEPS
type Step = (typeof STEPS)[number]

// Các mức trình độ tự khai
const LEVELS: { key: SelfLevel; cefr: Cefr; label: Bi; desc: Bi }[] = [
  {
    key: 'beginner',
    cefr: 'A1',
    label: { en: 'Beginner', vi: 'Mới bắt đầu' },
    desc: { en: 'I know only a few words.', vi: 'Tôi gần như chưa biết gì, chỉ biết vài từ đơn giản.' },
  },
  {
    key: 'elementary',
    cefr: 'A2',
    label: { en: 'Elementary', vi: 'Sơ cấp' },
    desc: {
      en: 'I can introduce myself and handle simple situations.',
      vi: 'Tôi giới thiệu được bản thân và xử lý tình huống đơn giản.',
    },
  },
  {
    key: 'intermediate',
    cefr: 'B1',
    label: { en: 'Intermediate', vi: 'Trung cấp' },
    desc: {
      en: 'I can talk about everyday topics but make mistakes.',
      vi: 'Tôi nói được các chủ đề hằng ngày nhưng còn hay sai.',
    },
  },
  {
    key: 'upper',
    cefr: 'B2',
    label: { en: 'Upper intermediate', vi: 'Trung cao cấp' },
    desc: {
      en: 'I can discuss many topics and understand most films.',
      vi: 'Tôi thảo luận được nhiều chủ đề, xem phim hiểu phần lớn.',
    },
  },
  {
    key: 'advanced',
    cefr: 'C1',
    label: { en: 'Advanced', vi: 'Cao cấp' },
    desc: {
      en: 'I use English fluently at work or university.',
      vi: 'Tôi dùng tiếng Anh trôi chảy trong công việc hoặc học thuật.',
    },
  },
]

// Mục đích học
const PURPOSES: { key: string; label: Bi; emoji: string }[] = [
  { key: 'ielts', label: { en: 'IELTS exam', vi: 'Thi IELTS' }, emoji: '🎯' },
  { key: 'work', label: { en: 'Work & career', vi: 'Công việc' }, emoji: '💼' },
  { key: 'travel', label: { en: 'Travel', vi: 'Du lịch' }, emoji: '✈️' },
  { key: 'study-abroad', label: { en: 'Study abroad', vi: 'Du học' }, emoji: '🎓' },
  { key: 'communication', label: { en: 'Everyday conversation', vi: 'Giao tiếp' }, emoji: '💬' },
  { key: 'entertainment', label: { en: 'Movies, music, games', vi: 'Giải trí' }, emoji: '🎬' },
  { key: 'self-growth', label: { en: 'Personal growth', vi: 'Phát triển bản thân' }, emoji: '🌱' },
  { key: 'kids', label: { en: 'Help my children', vi: 'Dạy con' }, emoji: '👨‍👩‍👧' },
]

// Phong cách học
const STYLES: { key: LearningStyle; label: Bi; desc: Bi }[] = [
  { key: 'mixed', label: { en: 'Mixed', vi: 'Kết hợp' }, desc: { en: 'A bit of everything', vi: 'Mỗi thứ một chút' } },
  {
    key: 'visual',
    label: { en: 'Visual', vi: 'Hình ảnh' },
    desc: { en: 'Charts, colours, stories', vi: 'Hình, màu sắc, câu chuyện' },
  },
  {
    key: 'auditory',
    label: { en: 'Listening', vi: 'Nghe' },
    desc: { en: 'Audio, dialogues, shadowing', vi: 'Nghe, hội thoại, nhại giọng' },
  },
  {
    key: 'reading',
    label: { en: 'Reading & writing', vi: 'Đọc & viết' },
    desc: { en: 'Texts and notes', vi: 'Văn bản và ghi chép' },
  },
  {
    key: 'kinesthetic',
    label: { en: 'Hands-on', vi: 'Thực hành' },
    desc: { en: 'Games, role-play, doing', vi: 'Trò chơi, nhập vai, làm thật' },
  },
]

const MINUTES = [10, 20, 30, 45, 60]
const IELTS_BANDS = [4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]

// Các bước: chào mừng, tên và trình độ, mục tiêu, sở thích, lịch học, bài xếp lớp
export default function OnboardingPage() {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const profile = useApp((s) => s.profile)
  const setProfile = useApp((s) => s.setProfile)
  const saved = session.get<{ step: number; draft: Draft }>(STORAGE_KEY)
  const [step, setStep] = useState(Math.min(Math.max(saved?.step ?? 0, 0), STEPS.length - 1))
  const [dir, setDir] = useState(1)
  const [draft, setDraft] = useState<Draft>(
    saved?.draft ?? {
      displayName: profile?.displayName ?? '',
      selfReportedLevel: profile?.selfReportedLevel ?? 'beginner',
      purposes: profile?.purposes.length ? profile.purposes : ['ielts'],
      targetCefr: profile?.targetCefr ?? 'B2',
      targetIelts: profile?.targetIelts ?? 6.5,
      interests: profile?.interests ?? [],
      dailyMinutes: profile?.dailyMinutes ?? 20,
      learningStyle: profile?.learningStyle ?? 'mixed',
    },
  )
  const [saving, setSaving] = useState<null | 'test' | 'skip'>(null)
  const [error, setError] = useState<ApiError | null>(null)

  useEffect(() => session.set(STORAGE_KEY, { step, draft }), [step, draft])

  const current: Step = STEPS[step] ?? 'welcome'
  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const toggle = (key: 'purposes' | 'interests', value: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? d[key].filter((x) => x !== value) : [...d[key], value] }))

  // Nút "Tiếp" bị khóa luôn kèm lý do (d-en-home-18)
  const blockedReason =
    current === 'profile' && !draft.displayName.trim()
      ? L('Enter your name to continue', 'Nhập tên để tiếp tục')
      : current === 'goals' && draft.purposes.length === 0
        ? L('Choose at least one reason', 'Chọn ít nhất một mục đích')
        : current === 'interests' && draft.interests.length === 0
          ? L('Choose at least one topic', 'Chọn ít nhất một chủ đề')
          : null
  const canNext = blockedReason === null
  const go = (delta: number) => {
    setDir(delta)
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + delta)))
  }

  const profilePatch = () => ({
    displayName: draft.displayName.trim().slice(0, 60),
    selfReportedLevel: draft.selfReportedLevel,
    purposes: draft.purposes,
    targetCefr: draft.targetCefr,
    targetIelts: draft.targetIelts,
    interests: draft.interests,
    dailyMinutes: draft.dailyMinutes,
    learningStyle: draft.learningStyle,
  })

  const finish = async (takeTest: boolean) => {
    setSaving(takeTest ? 'test' : 'skip')
    setError(null)
    try {
      await api('learner:updateProfile', profilePatch())
      if (!takeTest) await api('journey:placementSkip')
      const p = await api('learner:updateProfile', { onboardingCompleted: true })
      session.remove(STORAGE_KEY)
      setProfile(p)
      if (takeTest) {
        navigate('/assessment', { replace: true })
        return
      }
      // Bỏ bài xếp lớp: kế hoạch 12 tuần tạo ở nền, người mới vào thẳng bài học đầu tiên (d-en-home-03)
      void ensureRoadmapInBackground(
        () => api('journey:roadmap', undefined),
        () => api('journey:roadmapGenerate', { useAi: true }),
      )
      navigate(await resolveFirstLessonRoute(() => api('journey:course', undefined)), { replace: true })
    } catch (err) {
      setError(toApiError(err))
    } finally {
      setSaving(null)
    }
  }

  return (
    <div data-testid="page-journey" className="relative flex h-full flex-col overflow-hidden">
      <header className="relative flex items-center justify-between px-8 pt-6">
        <div className="flex items-center gap-2.5">
          {/* Cùng logo và tên như khung app (PLAN 3.1, d-en-home-08) */}
          <BrandMark className="size-9 shrink-0" mode="english" />
          <span className="text-body-lg font-semibold">
            B&amp;T <span className="font-display text-accent">English</span>
          </span>
        </div>
        <div className="flex items-center gap-3" data-testid="onboarding-progress">
          <span className="text-caption text-muted tabular-nums">
            {L(`Step ${step + 1} of ${STEPS.length}`, `Bước ${step + 1}/${STEPS.length}`)}
          </span>
          <div className="flex items-center gap-1.5" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s}
                className={cx(
                  'h-1.5 rounded-full transition-all duration-300',
                  i === step ? 'w-8 bg-accent' : i < step ? 'w-4 bg-accent/60' : 'w-4 bg-surface-3',
                )}
              />
            ))}
          </div>
        </div>
      </header>

      {/* Căn giữa bằng my-auto (không items-center) để bước cao hơn khung vẫn cuộn được tới tiêu đề */}
      <main className="relative flex flex-1 justify-center overflow-y-auto px-6 py-8">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={current}
            custom={dir}
            initial={{ opacity: 0, x: dir * 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -40 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="my-auto w-full max-w-2xl"
          >
            {current === 'welcome' && (
              <div className="text-center">
                <motion.div
                  initial={{ scale: 0.6, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 200, damping: 12 }}
                  className="mx-auto mb-6 flex size-20 items-center justify-center rounded-card bg-accent text-accent-ink"
                >
                  <Rocket className="size-10" />
                </motion.div>
                <h1 className="text-balance font-display text-display font-semibold tracking-tight">
                  {L('Your English adventure', 'Hành trình tiếng Anh')}{' '}
                  <span className="text-accent">{L('starts here', 'bắt đầu từ đây')}</span>
                </h1>
                <p className="mx-auto mt-4 max-w-lg text-muted">
                  {L(
                    'From your very first word to IELTS 6.5 (B2). Answer a few questions and we will build a plan that fits you – it takes about 2 minutes.',
                    'Từ những từ đầu tiên đến IELTS 6.5 (B2). Trả lời vài câu hỏi để chúng mình thiết kế kế hoạch học phù hợp với bạn – chỉ mất khoảng 2 phút.',
                  )}
                </p>
                <Button
                  variant="primary"
                  size="lg"
                  className="mt-8"
                  onClick={() => go(1)}
                  data-testid="onboarding-start"
                  icon={<ArrowRight className="size-5" />}
                >
                  {L("Let's go", 'Bắt đầu nào')}
                </Button>
              </div>
            )}

            {current === 'profile' && (
              <StepFrame
                title={L('About you', 'Giới thiệu về bạn')}
                subtitle={L(
                  'Your name is only shown inside the app. A rough guess of your level is fine – the placement test will fine-tune it.',
                  'Tên chỉ hiển thị trong ứng dụng. Trình độ ước lượng sơ bộ là được – bài kiểm tra sẽ xác định chính xác hơn.',
                )}
              >
                <label className="block space-y-1.5">
                  <span className="text-body font-medium">
                    {L('What should we call you?', 'Chúng mình nên gọi bạn là gì?')}
                  </span>
                  <Input
                    autoFocus
                    value={draft.displayName}
                    maxLength={60}
                    placeholder={L('Your name or nickname', 'Tên hoặc biệt danh của bạn')}
                    onChange={(e) => patch({ displayName: e.target.value })}
                    onKeyDown={(e) => e.key === 'Enter' && canNext && go(1)}
                    data-testid="onboarding-name"
                  />
                </label>
                <CharCount value={draft.displayName} max={60} className="mt-1" data-testid="onboarding-name-count" />
                <div className="mt-4 mb-2 text-body font-medium">
                  {L('How is your English now?', 'Tiếng Anh của bạn hiện tại thế nào?')}
                </div>
                <div className="space-y-2">
                  {LEVELS.map((lv) => (
                    <ChoiceCard
                      key={lv.key}
                      selected={draft.selfReportedLevel === lv.key}
                      onClick={() => patch({ selfReportedLevel: lv.key })}
                      testId={`level-${lv.key}`}
                    >
                      <CefrBadge level={lv.cefr} className="text-body" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{tx(lv.label)}</div>
                        <div className="text-body text-muted">{tx(lv.desc)}</div>
                      </div>
                    </ChoiceCard>
                  ))}
                </div>
              </StepFrame>
            )}

            {current === 'goals' && (
              <StepFrame
                title={L('Why are you learning English?', 'Bạn học tiếng Anh để làm gì?')}
                subtitle={L('Choose all that apply.', 'Chọn tất cả lựa chọn phù hợp.')}
              >
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {PURPOSES.map((p) => (
                    <Chip
                      key={p.key}
                      selected={draft.purposes.includes(p.key)}
                      onClick={() => toggle('purposes', p.key)}
                      testId={`purpose-${p.key}`}
                    >
                      <span className="text-subtitle font-normal">{p.emoji}</span>
                      <span className="text-body font-medium">{tx(p.label)}</span>
                    </Chip>
                  ))}
                </div>
                <div className="mt-6 grid gap-4 rounded-card border border-line bg-surface p-4 md:grid-cols-2">
                  <label className="space-y-1.5">
                    <span className="text-body font-medium">{L('Target level', 'Trình độ mục tiêu')}</span>
                    <Select
                      value={draft.targetCefr}
                      onChange={(e) => patch({ targetCefr: e.target.value as Cefr })}
                      data-testid="onboarding-target"
                    >
                      {(['A2', 'B1', 'B2', 'C1', 'C2'] as const).map((c) => (
                        <option key={c} value={c}>
                          {c}
                          {c === 'B2' ? ` – ${L('recommended (≈ IELTS 6.5)', 'khuyên dùng (≈ IELTS 6.5)')}` : ''}
                        </option>
                      ))}
                    </Select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-body font-medium">
                      {L('Target IELTS band (optional)', 'Band IELTS mục tiêu (tùy chọn)')}
                    </span>
                    <Select
                      value={draft.targetIelts === null ? '' : String(draft.targetIelts)}
                      onChange={(e) => patch({ targetIelts: e.target.value ? Number(e.target.value) : null })}
                    >
                      <option value="">{L('Not taking IELTS', 'Không thi IELTS')}</option>
                      {IELTS_BANDS.map((b) => (
                        <option key={b} value={b}>
                          {b.toFixed(1)}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
              </StepFrame>
            )}

            {current === 'interests' && (
              <StepFrame
                title={L('What do you enjoy?', 'Bạn thích chủ đề nào?')}
                subtitle={L(
                  'Choose at least one. Stories, articles and examples will be about these topics.',
                  'Chọn ít nhất một chủ đề. Bài đọc, câu chuyện và ví dụ sẽ xoay quanh các chủ đề này.',
                )}
              >
                <div className="flex flex-wrap justify-center gap-2">
                  {THEMES.map((t) => (
                    <Chip
                      key={t.key}
                      selected={draft.interests.includes(t.key)}
                      onClick={() => toggle('interests', t.key)}
                      inline
                      testId={`interest-${t.key}`}
                    >
                      <span>{t.emoji}</span>
                      <span className="text-body font-medium">{tx(t.label)}</span>
                    </Chip>
                  ))}
                </div>
              </StepFrame>
            )}

            {current === 'schedule' && (
              <StepFrame
                title={L('How much time per day?', 'Mỗi ngày bạn học bao lâu?')}
                subtitle={L('Consistency matters more than length.', 'Đều đặn quan trọng hơn thời lượng.')}
              >
                <div className="grid grid-cols-5 gap-2">
                  {MINUTES.map((m) => (
                    <button
                      key={m}
                      onClick={() => patch({ dailyMinutes: m })}
                      data-testid={`minutes-${m}`}
                      className={cx(
                        'rounded-card border p-4 text-center transition',
                        draft.dailyMinutes === m
                          ? 'border-accent bg-accent/10 shadow-[0_0_0_1px_var(--accent)]'
                          : 'border-line bg-surface hover:border-line-strong',
                      )}
                    >
                      <div className="font-display text-subtitle font-semibold">{m}</div>
                      <div className="text-caption text-muted">{L('min', 'phút')}</div>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-center text-caption text-faint">
                  {draft.dailyMinutes <= 10
                    ? L('Light: good for busy days.', 'Nhẹ nhàng: phù hợp ngày bận rộn.')
                    : draft.dailyMinutes <= 30
                      ? L('Steady: the sweet spot for most learners.', 'Đều đặn: mức lý tưởng cho đa số người học.')
                      : L(
                          'Intensive: fastest progress towards your goal.',
                          'Tăng tốc: tiến bộ nhanh nhất tới mục tiêu.',
                        )}
                </p>
                <div className="mt-6 mb-2 text-body font-medium">
                  {L('How do you like to learn?', 'Bạn thích học theo cách nào?')}
                </div>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                  {STYLES.map((s) => (
                    <Chip
                      key={s.key}
                      selected={draft.learningStyle === s.key}
                      onClick={() => patch({ learningStyle: s.key })}
                    >
                      <span className="text-body font-semibold">{tx(s.label)}</span>
                      <span className="text-caption text-faint">{tx(s.desc)}</span>
                    </Chip>
                  ))}
                </div>
              </StepFrame>
            )}

            {current === 'placement' && (
              <StepFrame
                title={L('Last step: find your level', 'Bước cuối: xác định trình độ')}
                subtitle={L(
                  'An adaptive test makes your plan much more accurate.',
                  'Bài kiểm tra thích ứng giúp kế hoạch học chính xác hơn nhiều.',
                )}
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <button
                    onClick={() => void finish(true)}
                    disabled={saving !== null}
                    data-testid="onboarding-take-test"
                    className="group flex flex-col rounded-card border border-accent/40 bg-accent/10 p-5 text-left transition hover:bg-accent/15 disabled:opacity-60"
                  >
                    <Compass className="mb-3 size-8 text-accent" />
                    <div className="font-display text-subtitle font-semibold">
                      {L('Take the placement test', 'Làm bài kiểm tra xếp lớp')}
                    </div>
                    <p className="mt-1 text-body text-muted">
                      {L(
                        'About 15 minutes: vocabulary, grammar, reading, listening, plus optional writing and speaking.',
                        'Khoảng 15 phút: từ vựng, ngữ pháp, đọc, nghe, cùng phần viết và nói (tùy chọn).',
                      )}
                    </p>
                    <p className="mt-1 text-body text-muted">
                      {L(
                        'Afterwards you go straight to your first lesson at the right level.',
                        'Làm xong, bạn vào thẳng bài học đầu tiên đúng trình độ.',
                      )}
                    </p>
                    <div className="mt-4 flex items-center gap-1 text-body font-semibold text-accent">
                      {saving === 'test' ? L('Saving…', 'Đang lưu…') : L('Start now', 'Làm ngay')}{' '}
                      <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                    </div>
                  </button>
                  <button
                    onClick={() => void finish(false)}
                    disabled={saving !== null}
                    data-testid="onboarding-skip-test"
                    className="group flex flex-col rounded-card border border-line bg-surface p-5 text-left transition hover:border-line-strong disabled:opacity-60"
                  >
                    <PlayCircle className="mb-3 size-8 text-muted" />
                    <div className="font-display text-subtitle font-semibold">
                      {L('Skip the test, start learning', 'Để sau, vào học ngay')}
                    </div>
                    <p className="mt-1 text-body text-muted">
                      {L(
                        `Your first lesson starts at ${LEVELS.find((l) => l.key === draft.selfReportedLevel)?.cefr ?? 'A1'} (your own estimate). You can take the test anytime from Journey.`,
                        `Bài học đầu tiên bắt đầu ở ${LEVELS.find((l) => l.key === draft.selfReportedLevel)?.cefr ?? 'A1'} (theo bạn tự đánh giá). Bạn có thể làm bài kiểm tra bất cứ lúc nào trong mục Hành trình.`,
                      )}
                    </p>
                    <div className="mt-4 flex items-center gap-1 text-body font-semibold text-muted">
                      {saving === 'skip'
                        ? L('Saving…', 'Đang lưu…')
                        : L('Open my first lesson', 'Vào bài học đầu tiên')}{' '}
                      <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                    </div>
                  </button>
                </div>
                <p className="mt-4 text-center text-caption text-muted" data-testid="onboarding-ai-note">
                  {L(
                    'AI feedback for writing and speaking is optional: add an AI key in Settings whenever you like.',
                    'Chấm bài viết và bài nói bằng AI là tùy chọn: thêm khóa AI trong Cài đặt khi nào bạn muốn.',
                  )}
                </p>
                {error && (
                  <div className="mt-4">
                    <ErrorState error={error} compact />
                  </div>
                )}
              </StepFrame>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      {current !== 'welcome' && (
        <footer className="relative border-t border-line px-6 py-4">
          {/* Quay lại và Tiếp nằm trong cùng cột nội dung (d-en-home-18) */}
          <div className="mx-auto flex w-full max-w-2xl items-center justify-between gap-3">
            <Button
              variant="ghost"
              onClick={() => go(-1)}
              icon={<ArrowLeft className="size-4" />}
              data-testid="onboarding-back"
            >
              {L('Back', 'Quay lại')}
            </Button>
            {current !== 'placement' && (
              <div className="flex items-center gap-3">
                {blockedReason && (
                  <span
                    id="onboarding-next-reason"
                    className="text-caption text-muted"
                    data-testid="onboarding-next-reason"
                  >
                    {blockedReason}
                  </span>
                )}
                <Button
                  variant="primary"
                  onClick={() => go(1)}
                  disabled={!canNext}
                  aria-describedby={blockedReason ? 'onboarding-next-reason' : undefined}
                  icon={<ArrowRight className="size-4" />}
                  data-testid="onboarding-next"
                >
                  {L('Next', 'Tiếp')}
                </Button>
              </div>
            )}
          </div>
        </footer>
      )}
    </div>
  )
}

// Khung chung của một bước
function StepFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div>
      <h2 className="text-center font-display text-title font-semibold tracking-tight">{title}</h2>
      {subtitle && <p className="mt-2 mb-6 text-center text-body text-muted">{subtitle}</p>}
      {!subtitle && <div className="mb-6" />}
      {children}
    </div>
  )
}

// Nhãn chọn nhiều
function Chip({
  selected,
  onClick,
  children,
  inline,
  testId,
}: {
  selected: boolean
  onClick: () => void
  children: ReactNode
  inline?: boolean
  testId?: string
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={cx(
        'flex items-center gap-2 rounded-card border transition',
        inline ? 'px-4 py-2.5' : 'flex-col justify-center p-4 text-center',
        selected
          ? 'border-accent bg-accent/10 text-text shadow-[0_0_0_1px_var(--accent)]'
          : 'border-line bg-surface text-muted hover:border-line-strong hover:text-text',
      )}
    >
      {children}
    </motion.button>
  )
}
