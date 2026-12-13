// Trang Hôm nay của chế độ Lập trình (PLAN UX 5.1): một "Việc tiếp theo" chọn từ cả Khóa Java và Luyện thi OCP
// (bài OCP đang dở trước, rồi lộ trình vừa làm gần nhất), hàng trạng thái như ISTQB, hai dòng tiến độ,
// thi thử gần nhất; thông tin kỳ thi rút thành một dòng ở cuối trang. Luật chọn việc và lời ở src/shared/codeHome.ts.
import { Award, BookOpen, ExternalLink, Map as MapIcon, PlayCircle, Target, Timer } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CERT_EXAM, certNextStep } from '@modules/code/shared/cert'
import {
  CERT_SOURCE_VI,
  certProgressText,
  codeNextStep,
  courseProgressText,
  examLine,
  type CodeNextKind,
} from '@shared/codeHome'
import { paceHint } from '@shared/nextStep'
import { GoalStatusRow } from '../../components/Goal'
import { NextStepCard } from '../../components/NextStep'
import { Card, Chip, ListCard, ProgressBar, RowLink } from '../../components/ui'
import { BANK } from '../../lib/cert'
import { lastCodeTrack } from '../../lib/codeTrack'
import { certAnsweredByDay } from '../../lib/daily'
import { daysUntil } from '../../lib/prefs'
import { usePrefs } from '../../usePrefs'
import { kv, useApp } from '../../store'
import { useCourse } from './course/parts'
import { areaTitle, loadMock, loadPractice, useCert } from './parts'

/** Số câu một lượt luyện mặc định (như trang Luyện tập). */
const PRACTICE_SIZE = 10

const NEXT_ICON: Record<CodeNextKind, ReactNode> = {
  'resume-mock': <PlayCircle className="size-5" />,
  'resume-practice': <PlayCircle className="size-5" />,
  placement: <Target className="size-5" />,
  course: <MapIcon className="size-5" />,
  'cert-lesson': <BookOpen className="size-5" />,
  'cert-practice': <Target className="size-5" />,
  'cert-mock': <Timer className="size-5" />,
}

// Một dòng tiến độ của một lộ trình: tên, câu ngắn, thanh tiến độ
function TrackRow({
  to,
  icon,
  title,
  text,
  value,
  testId,
}: {
  to: string
  icon: ReactNode
  title: string
  text: string
  value: number
  testId: string
}) {
  return (
    <RowLink to={to}>
      <span className="flex items-center gap-3" data-testid={testId}>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold">{title}</span>
          <span className="block text-caption text-muted">{text}</span>
          <ProgressBar value={value} className="mt-1.5" />
        </span>
      </span>
    </RowLink>
  )
}

export default function CodeHome() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const cache = useApp((s) => s.cache)
  const [prefs] = usePrefs()
  const { areas, mocks } = useCert()
  const course = useCourse()
  const byDay = useMemo(() => certAnsweredByDay(cache), [cache])
  const last = useMemo(() => lastCodeTrack(cache, kv), [cache])

  const mock = loadMock(userId)
  const practice = loadPractice(userId)
  const openPractice = practice && !practice.finishedAt ? practice : null
  const cp = course.overview.progress
  const read = areas.filter((a) => a.lessonRead).length
  const answered = areas.reduce((s, a) => s + a.answered, 0)
  const cert = certNextStep({ areas, exam: CERT_EXAM, mocks })
  const courseNext = course.overview.next

  const plan = codeNextStep({
    mock: mock
      ? {
          answered: mock.ids.filter((id) => (mock.answers[id] ?? []).length > 0).length,
          total: mock.ids.length,
          minutesLeft: Math.max(0, Math.ceil((CERT_EXAM.minutes * 60 - mock.durationSec) / 60)),
        }
      : null,
    practice: openPractice
      ? {
          area: areaTitle(openPractice.area),
          checked: openPractice.ids.filter((id) => id in openPractice.results).length,
          total: openPractice.ids.length,
        }
      : null,
    placementDone: course.overview.placementDone,
    course: courseNext ? { name: courseNext.name } : null,
    courseStarted: cp.done + cp.known > 0,
    cert,
    last,
    exam: CERT_EXAM,
    practiceSize: PRACTICE_SIZE,
  })

  // Ánh xạ việc sang đường dẫn ở tầng giao diện
  const goNext = (kind: CodeNextKind) => {
    if (kind === 'resume-mock') navigate('/code/mock/run')
    else if (kind === 'resume-practice') navigate('/code/practice/run')
    else if (kind === 'placement') navigate('/code/course/placement')
    else if (kind === 'course') navigate(courseNext ? `/code/course/ex/${courseNext.slug}` : '/code/course')
    else if (kind === 'cert-lesson' && cert.kind === 'lesson') navigate(`/code/learn/${cert.area}`)
    else if (kind === 'cert-practice' && cert.kind === 'practice') navigate(`/code/practice?area=${cert.area}`)
    else if (kind === 'cert-mock') navigate('/code/mock')
    else navigate('/code/learn')
  }
  const pace = paceHint(daysUntil(prefs.certExamDate, new Date()), 'code')
  const lastMock = mocks[0]

  return (
    <div className="space-y-3">
      {/* Màn đầu: 1 Việc tiếp theo (một nút chính) · 2 hàng trạng thái · 3 hai dòng tiến độ */}
      <NextStepCard plan={plan} onAction={goNext} icon={NEXT_ICON[plan.kind]} note={pace} testId="code-next" />

      <GoalStatusRow mode="code" answeredByDay={byDay} />

      <ListCard data-testid="code-tracks">
        <TrackRow
          to="/code/course"
          icon={<MapIcon className="size-4" />}
          title="Khóa Java"
          text={courseProgressText(cp)}
          value={(cp.done + cp.known) / Math.max(1, cp.total)}
          testId="code-track-course"
        />
        <TrackRow
          to="/code/learn"
          icon={<Award className="size-4" />}
          title="Luyện thi OCP"
          text={certProgressText({
            read,
            lessons: areas.length,
            answered,
            questions: BANK.questions.length,
          })}
          value={answered / Math.max(1, BANK.questions.length)}
          testId="code-track-cert"
        />
        {lastMock && (
          <RowLink
            to={`/code/result/${encodeURIComponent(lastMock.key)}`}
            right={<Chip tone={lastMock.passed ? 'success' : 'danger'}>{lastMock.percent}%</Chip>}
          >
            <span className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-surface-2 text-muted">
                <Timer className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold">Thi thử gần nhất</span>
                <span className="block text-caption text-muted">
                  {lastMock.correct}/{lastMock.total} câu · {new Date(lastMock.createdAt).toLocaleDateString('vi-VN')}
                </span>
              </span>
            </span>
          </RowLink>
        )}
      </ListCard>

      {/* Cuối trang: thông tin kỳ thi một dòng, ghi chú máy tính và nguồn câu hỏi */}
      <Card tone="subtle" padding="sm" data-testid="code-exam-line">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="text-body font-medium">{examLine(CERT_EXAM)}</span>
          <a
            href={CERT_EXAM.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-body text-accent"
          >
            Trang kỳ thi <ExternalLink className="size-4" />
          </a>
        </div>
        <p className="text-caption text-muted">
          Chạy Java và chấm bài bằng JUnit chỉ có trên ứng dụng máy tính; trên điện thoại bạn đọc khóa Java, luyện xếp
          dòng, tìm lỗi và hỏi gia sư AI. Tiến độ đồng bộ hai chiều với máy tính. {CERT_SOURCE_VI}
        </p>
      </Card>
    </div>
  )
}
