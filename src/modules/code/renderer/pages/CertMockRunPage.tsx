// Làm bài thi thử 1Z0-830 ở chế độ tập trung (PLAN 5.2), cùng bộ làm bài với màn thi ISTQB (ExamKit): đồng hồ,
// "N/50 đã trả lời", lưới câu có chú thích và "Tới câu chưa trả lời", phím A–E/1–9, ←/→, F, hàng nút dính đáy.
// Bài đang làm lưu ở localStorage (`lq.code.certMock.v1`, giữ dạng giá trị của bản trước) sau mỗi thao tác;
// "Lưu và thoát" dừng đồng hồ. Hết giờ thì tự nộp.
import { Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { noteTrack } from '../home'
import { Navigate, useNavigate } from 'react-router-dom'
import { Button, ConfirmDialog, ErrorState } from '@/components/ui'
import {
  ExamHeader,
  ExamNavBar,
  ExamSubmitSummary,
  fmtClock,
  FocusLayout,
  QuestionNavigator,
  ReadSizePicker,
  useExamKeys,
} from '@/components/learning'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import { useApp } from '@/lib/store'
import { CERT_EXAM } from '../../shared/cert'
import { loadMockRun, resumeMockRun, saveMockRun, type SavedMockRun } from '../certRuns'
import { certOptionIndex, certOptionKey, CertQuestionCard, toggleCertOption } from '../components/CertQuestion'
import { notifyCodeProgress } from '../components/CodeLevel'

// Trang làm bài thi thử
export default function CertMockRunPage() {
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  // Mở lại bài đang dở (kể cả sau khi đã "Lưu và thoát": đồng hồ chạy tiếp từ chỗ dừng)
  const [initial] = useState<SavedMockRun | null>(() => {
    const r = loadMockRun()
    if (!r) return null
    const run = resumeMockRun(r)
    if (run !== r) saveMockRun(run)
    return run
  })
  const mock = initial?.mock ?? null
  const [answers, setAnswers] = useState<Record<string, number[]>>(initial?.answers ?? {})
  const [flags, setFlags] = useState<Set<string>>(() => new Set(initial?.flags ?? []))
  const [i, setI] = useState(initial?.i ?? 0)
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const started = useRef(initial?.started ?? 0)
  const submitted = useRef(false)

  // Lộ trình vừa làm gần nhất: trang Hôm nay ưu tiên lộ trình này (PLAN 5.1)
  useEffect(() => noteTrack('cert'), [])
  const snapshot = useCallback(
    (extra?: Partial<SavedMockRun>): SavedMockRun | null =>
      mock ? { mock, answers, flags: [...flags], i, started: started.current, ...extra } : null,
    [mock, answers, flags, i],
  )

  // Lưu sau mỗi thao tác để không mất khi đóng app
  useEffect(() => {
    if (!submitted.current) saveMockRun(snapshot())
  }, [snapshot])

  const submit = useCallback(async () => {
    if (!mock || submitted.current) return
    submitted.current = true
    setBusy(true)
    try {
      const res = await api('code:certSubmitMock', {
        mockId: mock.mockId,
        ids: mock.questions.map((q) => q.id),
        answers,
        seconds: Math.round((Date.now() - started.current) / 1000),
      })
      saveMockRun(null)
      if (res.xp > 0) {
        pushReward({ xpGained: res.xp, levelUp: null, questsCompleted: [], achievementsUnlocked: [] })
        notifyCodeProgress()
      }
      navigate(`/code/cert/result/${res.attemptId}`, { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
      setBusy(false)
    }
  }, [mock, answers, navigate, pushReward])

  // Đếm ngược; về 0 thì tự nộp bài
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = mock ? Math.max(0, mock.minutes * 60 - Math.floor((now - started.current) / 1000)) : 0
  useEffect(() => {
    if (mock && left === 0) void submit()
  }, [left, mock, submit])

  const q = mock?.questions[i]
  const sel = q ? (answers[q.id] ?? []) : []
  const toggleFlag = () => {
    if (!q) return
    setFlags((f) => {
      const n = new Set(f)
      if (n.has(q.id)) n.delete(q.id)
      else n.add(q.id)
      return n
    })
  }
  const choose = (key: string) => {
    if (!q) return
    setAnswers((a) => ({ ...a, [q.id]: toggleCertOption(q, a[q.id] ?? [], certOptionIndex(key)) }))
  }

  useExamKeys({
    options: q ? q.options.map((_, j) => certOptionKey(j)) : [],
    index: i,
    total: mock?.questions.length ?? 0,
    blocked: confirm || busy,
    onOption: choose,
    onGo: setI,
    onMark: toggleFlag,
  })

  // Không có bài đang dở (đã nộp, đã bỏ): về trang mở đầu
  if (!mock || !q) return <Navigate to="/code/cert/mock" replace />

  const total = mock.questions.length
  const isDone = (j: number) => (answers[mock.questions[j]!.id]?.length ?? 0) === mock.questions[j]!.choose
  const answered = mock.questions.filter((_, j) => isDone(j)).length
  const unanswered = mock.questions.map((_, j) => j).filter((j) => !isDone(j))
  const flagged = mock.questions.map((x, j) => (flags.has(x.id) ? j : -1)).filter((j) => j >= 0)
  const passCount = Math.ceil((total * CERT_EXAM.passPercent) / 100)

  return (
    <FocusLayout
      testId="page-code-cert-mock-run"
      title={`${L('Mock exam', 'Thi thử')} ${CERT_EXAM.code}`}
      scrollKey={i}
      progress={{ value: answered / total, label: 'Số câu đã trả lời', now: answered, max: total }}
      status={
        <ExamHeader
          seconds={left}
          low={left < 600}
          label={`Còn ${fmtClock(left)}`}
          answered={answered}
          total={total}
          testIdPrefix="cert-mock"
        />
      }
      action={
        <Button
          icon={<Send className="size-4" />}
          loading={busy}
          onClick={() => setConfirm(true)}
          data-testid="cert-mock-submit"
        >
          {L('Hand in', 'Nộp bài')}
        </Button>
      }
      exit={{
        to: '/code/cert/mock',
        onSave: () => saveMockRun(snapshot({ pausedAt: Date.now() })),
        onDiscard: () => {
          submitted.current = true
          saveMockRun(null)
          navigate('/code/cert/mock', { replace: true })
        },
      }}
      footer={
        <ExamNavBar
          first={i === 0}
          last={i >= total - 1}
          marked={flags.has(q.id)}
          lastOptionKey={certOptionKey(q.options.length - 1)}
          busy={busy}
          onPrev={() => setI(i - 1)}
          onNext={() => setI(i + 1)}
          onMark={toggleFlag}
          onSubmit={() => setConfirm(true)}
          testIdPrefix="cert-mock"
        />
      }
      aside={
        <QuestionNavigator
          items={mock.questions.map((x, j) => ({ done: isDone(j), marked: flags.has(x.id) }))}
          current={i}
          onGo={setI}
          meta={`đạt từ ${passCount} câu`}
          testIdPrefix="cert-mock"
          footer={
            <div className="mt-4 border-t border-line pt-3">
              <ReadSizePicker compact />
            </div>
          }
        />
      }
    >
      <section
        className="min-w-0 rounded-card border border-line bg-surface p-6 shadow-card"
        aria-label={`Câu ${i + 1}`}
      >
        <CertQuestionCard
          q={q}
          number={i + 1}
          total={total}
          selected={sel}
          onSelect={(next) => setAnswers((a) => ({ ...a, [q.id]: next }))}
          size="lg"
        />
      </section>
      {err && (
        <div className="mt-3">
          <ErrorState compact error={err} />
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={L('Hand in the exam?', 'Nộp bài thi?')}
        body={
          <ExamSubmitSummary
            answered={answered}
            unanswered={unanswered.map((j) => j + 1)}
            marked={flagged.map((j) => j + 1)}
            note={`Sau khi nộp, bài làm được chấm ngay và không sửa được. Còn ${fmtClock(left)}.`}
          />
        }
        confirmLabel={L('Hand in', 'Nộp bài')}
        onConfirm={() => {
          setConfirm(false)
          void submit()
        }}
        onCancel={() => setConfirm(false)}
      />
    </FocusLayout>
  )
}
