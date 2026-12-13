// Luyện chứng chỉ ở chế độ tập trung (PLAN 5.2): 10 câu của một mảng (hoặc trộn), kiểm tra từng câu và xem giải
// thích ngay. Cùng bộ làm bài với màn thi (ExamKit): ô chữ cái, phím A–E chọn, Enter kiểm tra / câu sau, ←/→ đổi
// câu, lưới câu tô đúng/sai, hàng nút dính đáy. Lượt đang làm lưu trên máy (`lq.code.certPractice.v1`) nên mở lại
// mảng đó là làm tiếp. Hết lượt: điểm và danh sách câu sai kèm giải thích.
import { ArrowRight, BookOpen, CheckCircle2, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { noteTrack } from '../home'
import { useNavigate, useParams } from 'react-router-dom'
import { Button, EmptyState, ErrorState, LoadingBlock, ScoreRing, cx } from '@/components/ui'
import { ExamNavBar, FocusLayout, ReadSizePicker, ReviewNavigator, useExamKeys } from '@/components/learning'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import { useApp } from '@/lib/store'
import { CERT_AREAS, CERT_EXAM, type CertAreaId } from '../../shared/cert'
import { loadPracticeRun, practiceDone, savePracticeRun, type SavedPracticeRun } from '../certRuns'
import { CertAiHelp } from '../components/CertAiHelp'
import { certOptionIndex, certOptionKey, CertQuestionCard, toggleCertOption } from '../components/CertQuestion'
import { notifyCodeProgress } from '../components/CodeLevel'

const COUNT = 10

// Trang luyện từng câu của một mảng
export default function CertPracticePage() {
  const { area = 'all' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const areaKey = area as CertAreaId | 'all'
  const areaId = area === 'all' ? null : (area as CertAreaId)
  const [run, setRun] = useState<SavedPracticeRun | null>(null)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const [busy, setBusy] = useState(false)
  const [checkError, setCheckError] = useState<string | null>(null)

  // Lộ trình vừa làm gần nhất: trang Hôm nay ưu tiên lộ trình này (PLAN 5.1)
  useEffect(() => noteTrack('cert'), [])
  // Mở mảng: làm tiếp lượt đang dở của mảng này, không có thì lấy 10 câu mới
  useEffect(() => {
    let live = true
    setLoadErr(null)
    const saved = round === 0 ? loadPracticeRun(areaKey) : null
    if (saved) {
      setRun(saved)
      return
    }
    setRun(null)
    api('code:certPractice', { area: areaId, count: COUNT })
      .then((qs) => {
        if (!live) return
        const r: SavedPracticeRun = { area: areaKey, questions: qs, given: {}, checked: {}, i: 0 }
        setRun(r)
        savePracticeRun(qs.length ? r : null)
      })
      .catch((e) => live && setLoadErr(toApiError(e).message))
    return () => {
      live = false
    }
  }, [areaKey, areaId, round])

  // Lưu sau mỗi thao tác; lượt đã kiểm tra hết câu thì xóa (kết quả từng câu đã ghi khi kiểm tra)
  useEffect(() => {
    if (run && run.questions.length) savePracticeRun(practiceDone(run) ? null : run)
  }, [run])

  const title = areaId
    ? (CERT_AREAS.find((a) => a.id === areaId)?.title ?? areaId)
    : L('Mixed practice', 'Luyện ngẫu nhiên')
  const back = areaId ? `/code/cert/learn/${areaId}` : '/code/cert'
  const q = run?.questions[run.i]
  const sel = q ? (run?.given[q.id] ?? []) : []
  const checked = q ? run?.checked[q.id] : undefined
  const finished = !!run && run.questions.length > 0 && practiceDone(run)
  const openAfter = (r: SavedPracticeRun, from: number) => {
    const open = r.questions.map((x, j) => (r.checked[x.id] ? -1 : j)).filter((j) => j >= 0)
    return open.find((j) => j > from) ?? open[0]
  }
  const nextOpen = run ? openAfter(run, run.i) : undefined

  const go = (j: number) => setRun((r) => (r ? { ...r, i: Math.max(0, Math.min(r.questions.length - 1, j)) } : r))
  const choose = (next: number[]) =>
    setRun((r) => (r && q && !r.checked[q.id] ? { ...r, given: { ...r.given, [q.id]: next } } : r))

  // Kiểm tra đáp án đã chọn
  const check = async () => {
    if (!run || !q || checked || sel.length !== q.choose || busy) return
    setBusy(true)
    setCheckError(null)
    try {
      const res = await api('code:certCheck', { id: q.id, given: sel })
      setRun((r) => (r ? { ...r, checked: { ...r.checked, [q.id]: res } } : r))
      if (res.xp > 0) {
        pushReward({ xpGained: res.xp, levelUp: null, questsCompleted: [], achievementsUnlocked: [] })
        notifyCodeProgress()
      }
    } catch (e) {
      setCheckError(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  // Sau khi kiểm tra: sang câu chưa làm kế tiếp (hết câu thì màn kết quả tự hiện)
  const advance = () => {
    if (nextOpen !== undefined) go(nextOpen)
  }
  const primaryAction = () => (checked ? advance() : void check())

  useExamKeys({
    options: q && !checked ? q.options.map((_, j) => certOptionKey(j)) : [],
    index: run?.i ?? 0,
    total: run?.questions.length ?? 0,
    blocked: busy || finished,
    onOption: (key) => q && choose(toggleCertOption(q, sel, certOptionIndex(key))),
    onGo: go,
    onEnter: primaryAction,
  })

  const anyChecked = !!run && Object.keys(run.checked).length > 0
  const exit = {
    to: back,
    // Chưa kiểm tra câu nào hoặc đã xong lượt: không có gì để hỏi
    confirm: anyChecked && !finished,
    onDiscard: () => {
      savePracticeRun(null)
      navigate(back, { replace: true })
    },
  }

  if (loadErr || !run)
    return (
      <FocusLayout title={title} exit={{ to: back, confirm: false }} testId="page-code-cert-practice">
        {loadErr ? <ErrorState error={loadErr} onRetry={() => setRound((x) => x + 1)} /> : <LoadingBlock rows={6} />}
      </FocusLayout>
    )
  if (!run.questions.length)
    return (
      <FocusLayout title={title} exit={{ to: back, confirm: false }} testId="page-code-cert-practice">
        <EmptyState
          title={L('No questions yet', 'Chưa có câu hỏi')}
          body={L('This area has no questions yet.', 'Chủ đề này chưa có câu hỏi.')}
          action={
            <Button variant="primary" onClick={() => navigate('/code/cert')}>
              {L('Back to the list', 'Về danh sách')}
            </Button>
          }
        />
      </FocusLayout>
    )

  const total = run.questions.length
  const results = run.questions.map((x) => run.checked[x.id])
  const done = results.filter(Boolean).length
  const score = results.filter((r) => r?.correct).length
  const navItems = results.map((r) => ({ state: r ? (r.correct ? 'correct' : 'wrong') : 'skipped' }) as const)

  if (finished) {
    const pct = Math.round((score / total) * 100)
    const wrong = run.questions.filter((x) => !run.checked[x.id]?.correct)
    return (
      <FocusLayout title={title} exit={{ to: back, confirm: false }} testId="page-code-cert-practice">
        <div className="space-y-4">
          <section
            className="rounded-card border border-line bg-surface p-6 shadow-card"
            data-testid="cert-practice-done"
          >
            <div className="flex flex-wrap items-center gap-6">
              <ScoreRing pct={pct} size={120} threshold={CERT_EXAM.passPercent}>
                <span className="font-display text-subtitle font-semibold tabular-nums">
                  {score}/{total}
                </span>
                <span className="text-caption text-muted tabular-nums">{pct}%</span>
              </ScoreRing>
              <div className="min-w-64 flex-1 space-y-2">
                <h2 className="font-display text-subtitle font-semibold">{L('Round finished', 'Xong lượt luyện')}</h2>
                <p className="text-body">
                  {pct >= CERT_EXAM.passPercent
                    ? L('Above the pass mark – well done.', 'Trên mức đạt của kỳ thi – làm tốt lắm.')
                    : L(
                        `Below the ${CERT_EXAM.passPercent}% pass mark. Read the explanations below, then try another round.`,
                        `Dưới mức đạt ${CERT_EXAM.passPercent}%. Đọc lại giải thích các câu sai bên dưới rồi luyện thêm lượt nữa.`,
                      )}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="primary"
                    icon={<RotateCcw className="size-4" />}
                    onClick={() => setRound((r) => r + 1)}
                    data-testid="cert-practice-again"
                  >
                    {L('Another round', 'Luyện lượt mới')}
                  </Button>
                  {areaId && (
                    <Button
                      icon={<BookOpen className="size-4" />}
                      onClick={() => navigate(`/code/cert/learn/${areaId}`)}
                    >
                      {L('Back to the lesson', 'Xem lại bài học')}
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => navigate('/code/cert')}>
                    {L('All topic areas', 'Các mảng khác')}
                  </Button>
                </div>
              </div>
            </div>
          </section>
          <section aria-labelledby="cert-practice-wrong-title" className="space-y-3" data-testid="cert-practice-wrong">
            <h2 id="cert-practice-wrong-title" className="text-body-lg font-semibold">
              {wrong.length
                ? L(`Missed questions (${wrong.length})`, `Câu sai (${wrong.length})`)
                : L('No missed questions', 'Không sai câu nào')}
            </h2>
            {wrong.length === 0 ? (
              <p className="flex items-center gap-2 rounded-card border border-dashed border-line p-6 text-body text-muted">
                <CheckCircle2 className="size-5 text-success" aria-hidden />
                {L('Every answer was right – excellent!', 'Trả lời đúng cả lượt – xuất sắc!')}
              </p>
            ) : (
              wrong.map((x) => {
                const c = run.checked[x.id]!
                return (
                  <div key={x.id} className="rounded-card border border-line bg-surface p-5 shadow-card">
                    <CertQuestionCard
                      q={x}
                      number={run.questions.indexOf(x) + 1}
                      total={total}
                      selected={c.given}
                      reveal={{ answers: c.answers, explanation: c.explanation, correct: c.correct }}
                    />
                    {c.aiAvailable && (
                      <div className="mt-3">
                        <CertAiHelp id={x.id} given={c.given} />
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </section>
        </div>
      </FocusLayout>
    )
  }

  if (!q) return null
  const i = run.i
  const primary = checked ? (
    <Button
      variant="primary"
      className="ml-auto"
      icon={<ArrowRight className="size-4" />}
      onClick={advance}
      data-testid="cert-next"
    >
      {nextOpen === i + 1 ? L('Next question', 'Câu sau') : L('Next unanswered', 'Tới câu chưa làm')}
    </Button>
  ) : (
    <Button
      variant="primary"
      className="ml-auto"
      loading={busy}
      disabled={sel.length !== q.choose}
      onClick={() => void check()}
      data-testid="cert-check"
    >
      {L('Check', 'Kiểm tra')}
    </Button>
  )

  return (
    <FocusLayout
      testId="page-code-cert-practice"
      title={title}
      scrollKey={i}
      progress={{ value: done / total, label: 'Số câu đã kiểm tra', now: done, max: total }}
      status={
        // "0/0 đúng" không hiện trước câu đầu (d-code-05)
        <span className="text-body text-muted tabular-nums" data-testid="cert-practice-score">
          {done > 0 ? (
            <>
              {L('Correct', 'Đúng')} <b className="text-text">{score}</b>/{done} · {L('checked', 'đã làm')} {done}/
              {total}
            </>
          ) : (
            L(`${total} questions`, `${total} câu`)
          )}
        </span>
      }
      exit={exit}
      footer={
        <ExamNavBar
          first={i === 0}
          last={i >= total - 1}
          lastOptionKey={certOptionKey(q.options.length - 1)}
          onPrev={() => go(i - 1)}
          onNext={() => go(i + 1)}
          onSubmit={advance}
          primary={primary}
          enterHint={checked ? L('next', 'câu sau') : L('check', 'kiểm tra')}
          savedHint={L('Your round is kept on this computer.', 'Lượt luyện được giữ lại trên máy này.')}
          testIdPrefix="cert"
        />
      }
      aside={
        <div className="space-y-3">
          <ReviewNavigator
            items={navItems}
            current={i}
            onGo={go}
            title={L('Questions', 'Danh sách câu')}
            skippedLabel={L('Not done', 'Chưa làm')}
            testIdPrefix="cert-practice"
          />
          <div className="rounded-card border border-line bg-surface p-4 shadow-card">
            <ReadSizePicker compact />
          </div>
        </div>
      }
    >
      <section
        className={cx('min-w-0 rounded-card border border-line bg-surface p-6 shadow-card')}
        aria-label={`Câu ${i + 1}`}
      >
        <CertQuestionCard
          q={q}
          number={i + 1}
          total={total}
          selected={sel}
          onSelect={choose}
          reveal={
            checked ? { answers: checked.answers, explanation: checked.explanation, correct: checked.correct } : null
          }
          size="lg"
        />
        {checked && !checked.correct && checked.aiAvailable && (
          <div className="mt-3">
            <CertAiHelp key={checked.id} id={checked.id} given={checked.given} />
          </div>
        )}
        {checkError && (
          <div className="mt-3">
            <ErrorState compact error={checkError} />
          </div>
        )}
      </section>
    </FocusLayout>
  )
}
