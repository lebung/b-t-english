// Thiết lập hồ sơ học (OnboardingPage của desktop): tên, trình độ tự khai, mục đích, sở thích, thời gian, xếp lớp
import { ArrowLeft, ArrowRight, Bot, Compass, SkipForward, Sparkles } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import type { LearningStyle, SelfLevel } from '@shared/types'
import { SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, cx, Input } from '../../../components/ui'
import { profileOf, profileRow, type ProfilePatch } from '../../../lib/en-path/journey'
import { skipPlacementRows } from '../../../lib/en-path/journeyCore'
import { useApp } from '../../../store'
import { ChoiceCard, StickyBar, THEMES } from './parts'
import { scrollMainToTop } from '../../../lib/scroll'

const STEPS = ['welcome', 'name', 'level', 'goals', 'interests', 'schedule', 'ai', 'placement'] as const
type Step = (typeof STEPS)[number]
const STORAGE_KEY = 'lq.journey.onboarding'

const LEVELS: { key: SelfLevel; cefr: Cefr; label: string; desc: string }[] = [
  { key: 'beginner', cefr: 'A1', label: 'Mới bắt đầu', desc: 'Tôi gần như chưa biết gì, chỉ biết vài từ đơn giản.' },
  {
    key: 'elementary',
    cefr: 'A2',
    label: 'Sơ cấp',
    desc: 'Tôi giới thiệu được bản thân và xử lý tình huống đơn giản.',
  },
  { key: 'intermediate', cefr: 'B1', label: 'Trung cấp', desc: 'Tôi nói được các chủ đề hằng ngày nhưng còn hay sai.' },
  {
    key: 'upper',
    cefr: 'B2',
    label: 'Trung cao cấp',
    desc: 'Tôi thảo luận được nhiều chủ đề, xem phim hiểu phần lớn.',
  },
  {
    key: 'advanced',
    cefr: 'C1',
    label: 'Cao cấp',
    desc: 'Tôi dùng tiếng Anh trôi chảy trong công việc hoặc học thuật.',
  },
]

const PURPOSES: { key: string; label: string; emoji: string }[] = [
  { key: 'ielts', label: 'Thi IELTS', emoji: '🎯' },
  { key: 'work', label: 'Công việc', emoji: '💼' },
  { key: 'travel', label: 'Du lịch', emoji: '✈️' },
  { key: 'study-abroad', label: 'Du học', emoji: '🎓' },
  { key: 'communication', label: 'Giao tiếp', emoji: '💬' },
  { key: 'entertainment', label: 'Giải trí', emoji: '🎬' },
  { key: 'self-growth', label: 'Phát triển bản thân', emoji: '🌱' },
  { key: 'kids', label: 'Dạy con', emoji: '👨‍👩‍👧' },
]

const STYLES: { key: LearningStyle; label: string; desc: string }[] = [
  { key: 'mixed', label: 'Kết hợp', desc: 'Mỗi thứ một chút' },
  { key: 'visual', label: 'Hình ảnh', desc: 'Hình, màu sắc, câu chuyện' },
  { key: 'auditory', label: 'Nghe', desc: 'Nghe, hội thoại, nhại giọng' },
  { key: 'reading', label: 'Đọc & viết', desc: 'Văn bản và ghi chép' },
  { key: 'kinesthetic', label: 'Thực hành', desc: 'Trò chơi, nhập vai, làm thật' },
]

const MINUTES = [10, 20, 30, 45, 60]
const IELTS_BANDS = [4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8]
const TARGETS: Cefr[] = ['A2', 'B1', 'B2', 'C1', 'C2']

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

function readSaved(): { step: number; draft: Draft } | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as { step: number; draft: Draft }) : null
  } catch {
    return null
  }
}

export default function Onboarding() {
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  const cache = useApp((s) => s.cache)
  const [saved] = useState(readSaved)
  const [step, setStep] = useState(saved?.step ?? 0)
  const [draft, setDraft] = useState<Draft>(() => {
    if (saved?.draft) return saved.draft
    const p = profileOf(cache)
    return {
      displayName: p.displayName,
      selfReportedLevel: p.selfReportedLevel,
      purposes: p.purposes.length ? p.purposes : ['ielts'],
      targetCefr: p.targetCefr,
      targetIelts: p.targetIelts ?? 6.5,
      interests: p.interests,
      dailyMinutes: p.dailyMinutes,
      learningStyle: p.learningStyle,
    }
  })
  const current: Step = STEPS[step] ?? 'welcome'
  usePageTitle(`Thiết lập · ${step + 1}/${STEPS.length}`, { focus: true, back: '/journey' })

  useEffect(() => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ step, draft }))
    } catch {
      // bỏ qua: cửa sổ riêng tư
    }
  }, [step, draft])

  const patch = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }))
  const toggle = (key: 'purposes' | 'interests', value: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? d[key].filter((x) => x !== value) : [...d[key], value] }))
  const canNext =
    current === 'name'
      ? draft.displayName.trim().length > 0
      : current === 'goals'
        ? draft.purposes.length > 0
        : current === 'interests'
          ? draft.interests.length > 0
          : true
  const go = (delta: number) => {
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + delta)))
    scrollMainToTop()
  }

  const finish = (takeTest: boolean) => {
    const p: ProfilePatch = {
      displayName: draft.displayName.trim().slice(0, 60),
      selfReportedLevel: draft.selfReportedLevel,
      purposes: draft.purposes,
      targetCefr: draft.targetCefr,
      targetIelts: draft.targetIelts,
      interests: draft.interests,
      dailyMinutes: draft.dailyMinutes,
      learningStyle: draft.learningStyle,
      onboardingCompleted: true,
    }
    const c = useApp.getState().cache
    const now = new Date()
    commit(takeTest ? [profileRow(c, p, now)] : skipPlacementRows(c, now, p))
    try {
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // bỏ qua
    }
    navigate(takeTest ? '/journey/assessment' : '/journey/roadmap?generate=1', { replace: true })
  }

  const selfCefr = SELF_LEVEL_TO_CEFR[draft.selfReportedLevel]

  return (
    <div>
      <div className="mb-4 flex gap-1" aria-label={`Bước ${step + 1}/${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span key={s} className={cx('h-1.5 flex-1 rounded-full', i <= step ? 'bg-accent' : 'bg-surface-3')} />
        ))}
      </div>

      {current === 'welcome' && (
        <div className="py-6 text-center">
          <div className="mx-auto flex size-16 items-center justify-center rounded-card bg-accent text-accent-ink">
            <Sparkles className="size-8" />
          </div>
          <h1 className="mt-5 font-display text-title font-semibold">
            Hành trình tiếng Anh <span className="text-accent">bắt đầu từ đây</span>
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-body text-muted">
            Trả lời vài câu hỏi ngắn (khoảng 2 phút). Ứng dụng sẽ dựng kế hoạch hằng ngày và lộ trình 12 tuần hợp với
            bạn. Hồ sơ được đồng bộ với máy tính.
          </p>
        </div>
      )}

      {current === 'name' && (
        <Frame title="Chúng mình nên gọi bạn là gì?" subtitle="Chỉ hiển thị trong ứng dụng.">
          <Input
            autoFocus
            value={draft.displayName}
            maxLength={60}
            placeholder="Tên hoặc biệt danh của bạn"
            onChange={(e) => patch({ displayName: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && canNext && go(1)}
          />
        </Frame>
      )}

      {current === 'level' && (
        <Frame title="Tiếng Anh của bạn hiện tại thế nào?" subtitle="Bài xếp lớp sau đó sẽ đo chính xác hơn.">
          <div className="space-y-2">
            {LEVELS.map((l) => (
              <ChoiceCard
                key={l.key}
                selected={draft.selfReportedLevel === l.key}
                onClick={() => patch({ selfReportedLevel: l.key })}
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{l.label}</span>
                  <span className="ml-auto font-mono text-caption text-muted">{l.cefr}</span>
                </div>
                <div className="mt-0.5 text-sm text-muted">{l.desc}</div>
              </ChoiceCard>
            ))}
          </div>
        </Frame>
      )}

      {current === 'goals' && (
        <Frame title="Bạn học tiếng Anh để làm gì?" subtitle="Chọn tất cả lựa chọn phù hợp.">
          <div className="grid grid-cols-2 gap-2">
            {PURPOSES.map((p) => (
              <ChoiceCard
                key={p.key}
                selected={draft.purposes.includes(p.key)}
                onClick={() => toggle('purposes', p.key)}
              >
                <span className="mr-1.5">{p.emoji}</span>
                <span className="text-sm font-medium">{p.label}</span>
              </ChoiceCard>
            ))}
          </div>
          <label className="mt-5 block">
            <span className="mb-1.5 block text-footnote text-muted">Trình độ mục tiêu</span>
            <select
              value={draft.targetCefr}
              onChange={(e) => patch({ targetCefr: e.target.value as Cefr })}
              className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text"
            >
              {TARGETS.map((c) => (
                <option key={c} value={c}>
                  {c}
                  {c === 'B2' ? ' – khuyên dùng (≈ IELTS 6.5)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-footnote text-muted">Band IELTS mục tiêu (tùy chọn)</span>
            <select
              value={draft.targetIelts ?? ''}
              onChange={(e) => patch({ targetIelts: e.target.value ? Number(e.target.value) : null })}
              className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text"
            >
              <option value="">Không thi IELTS</option>
              {IELTS_BANDS.map((b) => (
                <option key={b} value={b}>
                  {b.toFixed(1)}
                </option>
              ))}
            </select>
          </label>
        </Frame>
      )}

      {current === 'interests' && (
        <Frame title="Bạn thích chủ đề nào?" subtitle="Bài đọc, câu chuyện và ví dụ sẽ xoay quanh các chủ đề này.">
          <div className="grid grid-cols-2 gap-2">
            {THEMES.map((t) => (
              <ChoiceCard
                key={t.key}
                selected={draft.interests.includes(t.key)}
                onClick={() => toggle('interests', t.key)}
              >
                <span className="mr-1.5">{t.emoji}</span>
                <span className="text-sm font-medium">{t.label}</span>
              </ChoiceCard>
            ))}
          </div>
        </Frame>
      )}

      {current === 'schedule' && (
        <Frame title="Mỗi ngày bạn học bao lâu?" subtitle="Đều đặn quan trọng hơn thời lượng.">
          <div className="grid grid-cols-5 gap-1.5">
            {MINUTES.map((m) => (
              <ChoiceCard
                key={m}
                selected={draft.dailyMinutes === m}
                onClick={() => patch({ dailyMinutes: m })}
                className="px-1 text-center"
              >
                <div className="font-display text-subtitle font-semibold">{m}</div>
                <div className="text-caption text-muted">phút</div>
              </ChoiceCard>
            ))}
          </div>
          <p className="mt-2 text-center text-caption text-faint">
            {draft.dailyMinutes <= 10
              ? 'Nhẹ nhàng: phù hợp ngày bận rộn.'
              : draft.dailyMinutes <= 30
                ? 'Đều đặn: mức lý tưởng cho đa số người học.'
                : 'Tăng tốc: tiến bộ nhanh nhất tới mục tiêu.'}
          </p>
          <div className="mb-2 mt-6 text-sm font-medium">Bạn thích học theo cách nào?</div>
          <div className="grid grid-cols-2 gap-2">
            {STYLES.map((s) => (
              <ChoiceCard
                key={s.key}
                selected={draft.learningStyle === s.key}
                onClick={() => patch({ learningStyle: s.key })}
              >
                <div className="text-sm font-semibold">{s.label}</div>
                <div className="text-caption text-faint">{s.desc}</div>
              </ChoiceCard>
            ))}
          </div>
        </Frame>
      )}

      {current === 'ai' && (
        <Frame title="AI trên điện thoại" subtitle="Không cần tự nhập khóa: máy chủ của bạn đã có sẵn AI.">
          <Card>
            <div className="flex items-center gap-2 font-semibold">
              <Bot className="size-5 text-accent" /> Khi có mạng
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
              <li>Chấm bài viết và bài nói khi xếp lớp</li>
              <li>Lộ trình 12 tuần do AI cá nhân hóa</li>
              <li>Gia sư AI trò chuyện cùng bạn</li>
            </ul>
            <p className="mt-3 text-caption text-faint">
              Mỗi tài khoản có 100 lượt AI mỗi ngày. Mất mạng hoặc hết lượt thì ứng dụng dùng bản offline (ước lượng
              thô, lộ trình theo quy tắc).
            </p>
          </Card>
        </Frame>
      )}

      {current === 'placement' && (
        <Frame
          title="Bước cuối: xác định trình độ"
          subtitle="Bài kiểm tra thích ứng giúp lộ trình chính xác hơn nhiều."
        >
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => finish(true)}
              className="w-full rounded-card border border-accent/40 bg-accent/10 p-4 text-left active:bg-accent/15"
            >
              <Compass className="mb-2 size-7 text-accent" />
              <div className="font-display text-lg font-semibold">Làm bài kiểm tra xếp lớp</div>
              <p className="mt-1 text-sm text-muted">
                Khoảng 15 phút: từ vựng, ngữ pháp, đọc, nghe, cùng phần viết và nói (tùy chọn).
              </p>
              <div className="mt-3 flex items-center gap-1 text-sm font-semibold text-accent">
                Làm ngay <ArrowRight className="size-4" />
              </div>
            </button>
            <button
              type="button"
              onClick={() => finish(false)}
              className="w-full rounded-card border border-line bg-surface p-4 text-left active:bg-surface-2"
            >
              <SkipForward className="mb-2 size-7 text-muted" />
              <div className="font-display text-lg font-semibold">Để sau</div>
              <p className="mt-1 text-sm text-muted">
                Mọi kỹ năng sẽ bắt đầu ở {selfCefr} (theo bạn tự đánh giá). Bạn có thể làm bài kiểm tra bất cứ lúc nào
                trong mục Lộ trình.
              </p>
              <div className="mt-3 flex items-center gap-1 text-sm font-semibold text-muted">
                Đến lộ trình của tôi <ArrowRight className="size-4" />
              </div>
            </button>
          </div>
        </Frame>
      )}

      <StickyBar>
        {current !== 'welcome' && (
          <Button size="lg" variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => go(-1)}>
            Quay lại
          </Button>
        )}
        {current !== 'placement' && (
          <Button size="lg" variant="primary" className="flex-1" disabled={!canNext} onClick={() => go(1)}>
            {current === 'welcome' ? 'Bắt đầu' : 'Tiếp'} <ArrowRight className="size-4" />
          </Button>
        )}
      </StickyBar>
    </div>
  )
}

function Frame({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div>
      <h1 className="font-display text-subtitle font-semibold">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </div>
  )
}
