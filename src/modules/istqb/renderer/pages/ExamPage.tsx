// Làm bài thi ở chế độ tập trung (PLAN 2.1): đếm ngược, đi lại tự do, đánh dấu xem lại, lưu từng đáp án ngay.
// Không hoạt ảnh để giữ tập trung. Thoát qua hộp thoại (Tiếp tục · Lưu và thoát · Hủy bài này)
import { Flag, Send } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, ConfirmDialog, cx, ErrorState, LoadingBlock } from '@/components/ui'
import {
  ExamHeader,
  ExamNavBar,
  fmtClock as fmt,
  FocusLayout,
  QuestionNavigator,
  ReadSizePicker,
  useExamKeys,
} from '@/components/learning'
import { api, toApiError } from '@/lib/api'
import type { ExamView } from '../../shared/types'
import { QuestionBody } from '../components/common'
import { kLabel } from '../labels'

// Danh sách số câu gọn: "3, 7, 12" hoặc "3, 7, 12 … (+5)"
const nums = (xs: number[], max = 12) =>
  xs.length <= max ? xs.join(', ') : `${xs.slice(0, max).join(', ')} … (+${xs.length - max})`

// Trang làm bài thi
export default function IstqbExamPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [exam, setExam] = useState<ExamView | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [given, setGiven] = useState<string[][]>([])
  const [marked, setMarked] = useState<boolean[]>([])
  const [i, setI] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [confirm, setConfirm] = useState<'submit' | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const base = useRef({ elapsed: 0, at: Date.now() })
  const qTime = useRef<number[]>([])
  const qStart = useRef(Date.now())
  const submitted = useRef(false)

  useEffect(() => {
    api('istqb:exam', { attemptId: id })
      .then((v) => {
        setExam(v)
        setGiven(v.questions.map((q) => q.given))
        setMarked(v.questions.map((q) => q.marked))
        qTime.current = v.questions.map((q) => q.timeSec)
        base.current = { elapsed: v.elapsedSec, at: Date.now() }
        qStart.current = Date.now()
      })
      .catch((e) => {
        const ae = toApiError(e)
        if (ae.code === 'submitted') navigate(`/istqb/result/${id}`, { replace: true })
        else setLoadErr(ae.message)
      })
  }, [id, navigate])

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const elapsed = Math.round(base.current.elapsed + (now - base.current.at) / 1000)
  const left = exam ? Math.max(0, exam.minutes * 60 - elapsed) : 0

  // Cộng thời gian đã dùng cho câu hiện tại
  const flushTime = (index: number) => {
    const spent = (Date.now() - qStart.current) / 1000
    qStart.current = Date.now()
    qTime.current[index] = (qTime.current[index] ?? 0) + spent
    return Math.round(qTime.current[index] ?? 0)
  }

  const save = useCallback(
    async (index: number, nextGiven: string[], nextMarked: boolean) => {
      if (!exam || submitted.current) return
      const timeSec = flushTime(index)
      try {
        await api('istqb:answer', {
          attemptId: exam.attemptId,
          index,
          given: nextGiven,
          marked: nextMarked,
          timeSec,
          elapsedSec: Math.round(base.current.elapsed + (Date.now() - base.current.at) / 1000),
        })
      } catch (e) {
        setErr(toApiError(e).message)
      }
    },
    [exam],
  )

  const submit = useCallback(async () => {
    if (!exam || submitted.current) return
    submitted.current = true
    setBusy(true)
    try {
      await api('istqb:submit', {
        attemptId: exam.attemptId,
        elapsedSec: Math.round(base.current.elapsed + (Date.now() - base.current.at) / 1000),
      })
      navigate(`/istqb/result/${exam.attemptId}`, { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
      setBusy(false)
    }
  }, [exam, navigate])

  // Hủy bài (từ hộp thoại Thoát): xóa lượt chưa nộp rồi về trang chủ ISTQB
  const discard = useCallback(async () => {
    if (!exam) return
    submitted.current = true
    try {
      await api('istqb:discard', { attemptId: exam.attemptId })
      navigate('/istqb', { replace: true })
    } catch (e) {
      submitted.current = false
      setErr(toApiError(e).message)
    }
  }, [exam, navigate])

  useEffect(() => {
    if (exam && left === 0) void submit()
  }, [exam, left, submit])

  const q = exam?.questions[i]
  const sel = given[i] ?? []
  const go = (j: number) => {
    void save(i, sel, marked[i] ?? false)
    setI(j)
  }
  const toggle = (key: string) => {
    if (!q) return
    let next: string[]
    if (q.select === 1) next = sel.includes(key) ? [] : [key]
    else next = sel.includes(key) ? sel.filter((k) => k !== key) : sel.length < q.select ? [...sel, key] : sel
    setGiven((g) => g.map((x, j) => (j === i ? next : x)))
    void save(i, next, marked[i] ?? false)
  }
  const toggleMark = () => {
    const m = !(marked[i] ?? false)
    setMarked((x) => x.map((v, j) => (j === i ? m : v)))
    void save(i, sel, m)
  }

  // Phím tắt: A–D hoặc 1–9 chọn phương án, ←/→ đổi câu, F đánh dấu (ExamKit). Bỏ qua khi đang gõ hoặc có hộp thoại
  useExamKeys({
    options: q?.options.map((o) => o.key) ?? [],
    index: i,
    total: exam?.questions.length ?? 0,
    blocked: !!confirm || busy,
    onOption: toggle,
    onGo: go,
    onMark: toggleMark,
  })

  // Đang tải hoặc lỗi: khung tập trung vẫn có nút Thoát (chưa có gì để lưu nên đi luôn)
  if (loadErr || !exam || !q)
    return (
      <FocusLayout title="Bài thi" exit={{ to: '/istqb', confirm: false }} testId="page-istqb-exam-loading">
        {loadErr ? <ErrorState error={loadErr} /> : <LoadingBlock rows={4} />}
      </FocusLayout>
    )
  const total = exam.questions.length
  const isDone = (j: number) => (given[j]?.length ?? 0) === exam.questions[j]!.select
  const answered = exam.questions.filter((_, j) => isDone(j)).length
  const unanswered = exam.questions.map((_, j) => j).filter((j) => !isDone(j))
  const markedList = marked.map((m, j) => (m ? j : -1)).filter((j) => j >= 0)
  const last = i >= total - 1
  // Đề chuẩn và đề mẫu giống đề thật: không lộ cấp K, LO hay chương trong lúc làm (hiện lại ở trang kết quả)
  const blind = exam.mode === 'standard' || exam.mode === 'sample'

  return (
    <FocusLayout
      testId="page-istqb-exam"
      title={exam.title}
      scrollKey={i}
      progress={{ value: answered / total, label: 'Số câu đã trả lời', now: answered, max: total }}
      status={
        <ExamHeader
          seconds={left}
          low={left < 300}
          label={`Còn ${fmt(left)}`}
          answered={answered}
          total={total}
          testIdPrefix="istqb"
        />
      }
      action={
        <Button
          icon={<Send className="size-4" />}
          loading={busy}
          onClick={() => setConfirm('submit')}
          data-testid="istqb-submit"
        >
          Nộp bài
        </Button>
      }
      exit={{
        to: '/istqb',
        onSave: () => save(i, sel, marked[i] ?? false),
        onDiscard: discard,
      }}
      footer={
        <ExamNavBar
          first={i === 0}
          last={last}
          marked={!!marked[i]}
          lastOptionKey={q.options[q.options.length - 1]?.key ?? 'd'}
          busy={busy}
          onPrev={() => go(i - 1)}
          onNext={() => go(i + 1)}
          onMark={toggleMark}
          onSubmit={() => setConfirm('submit')}
          testIdPrefix="istqb"
        />
      }
      aside={
        <QuestionNavigator
          items={exam.questions.map((_, j) => ({ done: isDone(j), marked: !!marked[j] }))}
          current={i}
          onGo={go}
          meta={`đạt từ ${exam.passScore} câu`}
          testIdPrefix="istqb"
          footer={
            <div className="mt-4 space-y-3 border-t border-line pt-3">
              <ReadSizePicker compact />
              {/* Nguồn câu (miễn trừ, bản quyền) một dòng ở đây thay vì lặp trên đầu từng câu */}
              <p className="text-caption text-muted" data-testid="istqb-exam-origin">
                {q.originLabel}
              </p>
            </div>
          }
        />
      }
    >
      <section
        className="min-w-0 rounded-card border border-line bg-surface p-6 shadow-card"
        aria-label={`Câu ${i + 1}`}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="font-display text-subtitle font-semibold tabular-nums">
            Câu {i + 1}
            <span className="text-body-lg font-normal text-faint">/{total}</span>
          </span>
          {!blind && <Badge tone="info">{kLabel(q.k)}</Badge>}
          {!blind && <Badge>{q.lo}</Badge>}
          {marked[i] && (
            <Badge tone="warning">
              <Flag className="size-3.5" /> Đang đánh dấu
            </Badge>
          )}
        </div>
        <QuestionBody
          translatable
          fixedLang={exam.examLang ?? 'en'}
          stem={q.stem}
          options={q.options}
          select={q.select}
          selected={sel}
          onToggle={toggle}
          size="lg"
        />
      </section>
      {err && (
        <div className="mt-3">
          <ErrorState compact error={err} />
        </div>
      )}

      <ConfirmDialog
        open={confirm === 'submit'}
        title="Nộp bài thi?"
        body={
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-control bg-surface-2 p-2">
                <div className="font-display text-subtitle font-semibold text-text tabular-nums">{answered}</div>
                <div className="text-caption">đã trả lời</div>
              </div>
              <div className={cx('rounded-control p-2', unanswered.length ? 'bg-danger/10' : 'bg-surface-2')}>
                <div
                  className={cx(
                    'font-display text-subtitle font-semibold tabular-nums',
                    unanswered.length ? 'text-danger' : 'text-text',
                  )}
                >
                  {unanswered.length}
                </div>
                <div className="text-caption">chưa trả lời</div>
              </div>
              <div className={cx('rounded-control p-2', markedList.length ? 'bg-warning/10' : 'bg-surface-2')}>
                <div
                  className={cx(
                    'font-display text-subtitle font-semibold tabular-nums',
                    markedList.length ? 'text-warning' : 'text-text',
                  )}
                >
                  {markedList.length}
                </div>
                <div className="text-caption">đánh dấu</div>
              </div>
            </div>
            {unanswered.length > 0 ? (
              <p>
                Câu chưa trả lời ({nums(unanswered.map((j) => j + 1))}) sẽ bị tính là sai.
                {markedList.length > 0 && ` Câu đang đánh dấu: ${nums(markedList.map((j) => j + 1))}.`}
              </p>
            ) : (
              <p>
                Bạn đã trả lời hết các câu.
                {markedList.length > 0 && ` Còn ${markedList.length} câu đang đánh dấu xem lại.`}
              </p>
            )}
            <p>Sau khi nộp, bài làm được lưu vĩnh viễn và không sửa được. Còn {fmt(left)}.</p>
          </div>
        }
        confirmLabel="Nộp bài"
        onConfirm={() => {
          setConfirm(null)
          void save(i, sel, marked[i] ?? false).then(submit)
        }}
        onCancel={() => setConfirm(null)}
      />
    </FocusLayout>
  )
}
