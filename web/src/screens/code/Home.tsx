// Tổng quan luyện thi Java 1Z0-830: thông tin kỳ thi, bước tiếp theo, tiến độ từng mảng, thi thử gần nhất
import { ArrowRight, Award, BookOpen, ExternalLink, Laptop, Map as MapIcon, Target, Timer } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CERT_EXAM, certNextStep } from '@modules/code/shared/cert'
import { TodayCard } from '../../components/Goal'
import { certAnsweredByDay } from '../../lib/daily'
import { Button, Card, Chip, ProgressBar, SectionTitle, Stat } from '../../components/ui'
import { BANK } from '../../lib/cert'
import { useApp } from '../../store'
import { loadMock, useCert } from './parts'

export default function CodeHome() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const { state, areas, mocks } = useCert()
  const step = certNextStep({ areas, exam: CERT_EXAM, mocks })
  const running = loadMock(userId)
  const read = areas.filter((a) => a.lessonRead).length
  const answered = areas.reduce((s, a) => s + a.answered, 0)
  const last = mocks[0]
  const cache = useApp((s) => s.cache)
  const byDay = useMemo(() => certAnsweredByDay(cache), [cache])

  const stepText =
    step.kind === 'lesson'
      ? `Học bài "${step.title}"`
      : step.kind === 'practice'
        ? step.accuracy !== null
          ? `Luyện thêm "${step.title}" – mới đúng ${Math.round(step.accuracy * 100)}%, dưới mức đạt`
          : `Luyện "${step.title}" – còn câu chưa làm`
        : `Làm một đề thi thử ${CERT_EXAM.questions} câu trong ${CERT_EXAM.minutes} phút`
  const go = () =>
    step.kind === 'lesson'
      ? navigate(`/code/learn/${step.area}`)
      : step.kind === 'practice'
        ? navigate(`/code/practice?area=${step.area}`)
        : navigate('/code/mock')

  return (
    <div className="space-y-3">
      <TodayCard mode="code" answeredByDay={byDay} next={null} />
      <Card>
        <div className="flex items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Award className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold text-accent">Oracle {CERT_EXAM.code}</div>
            <h2 className="font-display text-lg font-semibold leading-tight">{CERT_EXAM.name}</h2>
            <p className="mt-1 text-caption text-muted">
              {CERT_EXAM.questions} câu · {CERT_EXAM.minutes} phút · đạt từ {CERT_EXAM.passPercent}%
            </p>
          </div>
        </div>
        <a
          href={CERT_EXAM.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-caption text-accent"
        >
          Trang kỳ thi trên Oracle MyLearn <ExternalLink className="size-3" />
        </a>
      </Card>

      {running ? (
        <Card className="flex items-center gap-3 border-accent/40 bg-accent/10">
          <Timer className="size-6 shrink-0 text-accent" />
          <div className="min-w-0 flex-1 text-sm font-semibold">Bạn đang làm dở một đề thi thử</div>
          <Button variant="primary" onClick={() => navigate('/code/mock')}>
            Làm tiếp
          </Button>
        </Card>
      ) : (
        <button
          onClick={go}
          className="flex w-full items-center gap-3 rounded-card border border-accent/40 bg-accent/10 p-4 text-left active:bg-accent/15"
        >
          <Target className="size-6 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold text-accent">Nên làm tiếp</div>
            <div className="text-sm font-semibold">{stepText}</div>
          </div>
          <ArrowRight className="size-5 shrink-0 text-accent" />
        </button>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Link
          to="/code/mock"
          className="flex min-h-11 flex-col gap-1 rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
        >
          <Timer className="size-5 text-accent" />
          <span className="text-sm font-semibold">{running ? 'Làm tiếp thi thử' : 'Thi thử'}</span>
          <span className="text-caption text-muted">
            {CERT_EXAM.questions} câu · {CERT_EXAM.minutes} phút
          </span>
        </Link>
        <Link
          to="/code/course"
          className="flex min-h-11 flex-col gap-1 rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
        >
          <MapIcon className="size-5 text-accent" />
          <span className="text-sm font-semibold">Khoá Java</span>
          <span className="text-caption text-muted">Exercism · từ cơ bản</span>
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Bài đã học" value={`${read}/${areas.length}`} />
        <Stat label="Câu từng đúng" value={`${state.everCorrect.size}/${BANK.questions.length}`} />
        <Stat label="XP lập trình" value={state.xp} />
      </div>

      {last && (
        <Link to={`/code/result/${encodeURIComponent(last.key)}`} className="block">
          <Card className="flex items-center gap-3 py-3 active:bg-surface-2">
            <Timer className="size-5 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">Thi thử gần nhất</div>
              <div className="text-caption text-muted">
                {last.correct}/{last.total} câu · {new Date(last.createdAt).toLocaleDateString('vi-VN')}
              </div>
            </div>
            <Chip tone={last.passed ? 'success' : 'danger'}>{last.percent}%</Chip>
          </Card>
        </Link>
      )}

      <SectionTitle
        action={
          <span className="text-caption text-faint">
            {answered}/{BANK.questions.length} câu đã làm
          </span>
        }
      >
        Các mảng kiến thức
      </SectionTitle>
      <Card className="divide-y divide-line p-0">
        {areas.map((a) => (
          <Link key={a.id} to={`/code/learn/${a.id}`} className="block px-4 py-3 active:bg-surface-2">
            <div className="flex items-center gap-2">
              <BookOpen className={a.lessonRead ? 'size-4 shrink-0 text-success' : 'size-4 shrink-0 text-faint'} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{a.title}</span>
              <span className="shrink-0 font-mono text-caption text-muted">
                {a.accuracy === null ? '–' : `${Math.round(a.accuracy * 100)}%`}
              </span>
            </div>
            <ProgressBar
              value={a.answered / Math.max(1, a.questions)}
              tone={a.accuracy === null ? 'accent' : a.accuracy >= CERT_EXAM.passPercent / 100 ? 'success' : 'warning'}
              className="mt-2"
            />
            <div className="mt-1 text-caption text-faint">
              {a.answered}/{a.questions} câu · {a.titleEn}
            </div>
          </Link>
        ))}
      </Card>

      <Card className="flex items-start gap-3 bg-surface-2 shadow-none">
        <Laptop className="mt-0.5 size-5 shrink-0 text-faint" />
        <p className="text-caption text-muted">
          Chạy Java và chấm bài bằng JUnit chỉ có trên ứng dụng máy tính; trên điện thoại bạn đọc khoá Java, luyện xếp
          dòng, tìm lỗi và hỏi gia sư AI. Tiến độ ở đây đồng bộ hai chiều với máy tính. {BANK.source}
        </p>
      </Card>
    </div>
  )
}
