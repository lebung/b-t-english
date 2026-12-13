// Làm bài ISTQB trên điện thoại: đồng hồ, đánh dấu, lưới câu, vuốt chuyển câu; luyện có thể xem đáp án ngay.
// Chế độ tập trung (PLAN UX 2.1): header thu gọn "lùi · tên bài · đồng hồ", lùi mở hộp thoại Thoát;
// số câu "5/40" chỉ ở thanh đáy, bấm mở lưới câu.
import { CornerDownRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isCorrect } from '@modules/istqb/shared/analysis'
import { readExamLang, type ExamLang } from '@shared/istqbExamLang'
import { ExamBar, ExamHeader, OptionList, QuestionNavigator, SubmitSheet, useExamSwipe } from '../../components/ExamKit'
import { canGoBack, ExitDialog, FocusLayout } from '../../components/Focus'
import { Card, Chip, Empty, cx } from '../../components/ui'
import { answerItem, clock, modeLabel, PRIVATE_SOURCES, submitAttempt, type LocalAttempt } from '../../lib/istqb'
import { scrollMainToTop } from '../../lib/scroll'
import { savePrivateAttempt } from '../../lib/istqb-practice/local'
import { useApp } from '../../store'
import { clearRun, Explanation, ItemMeta, loadRun, LocalizedQuestion, saveRun } from './parts'

type Run = LocalAttempt & { revealed?: number[] }

export default function IstqbExam() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const [a, setA] = useState<Run | null>(() => loadRun(userId))
  const [index, setIndex] = useState(() => {
    const r = loadRun(userId)
    const i = r ? r.items.findIndex((it) => !it.given.length) : 0
    return i < 0 ? 0 : i
  })
  const [, setTick] = useState(0)
  const [grid, setGrid] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [exit, setExit] = useState(false)
  // Thời gian đã làm trước phiên này và mốc bắt đầu phiên (dừng khi app chạy nền)
  const base = useRef(a?.durationSec ?? 0)
  const since = useRef(Date.now())
  const qSince = useRef(Date.now())
  const submitting = useRef(false)
  // Bài đã nộp hoặc đã hủy: không ghi lại bản đang làm (lần lưu khi rời trang chạy sau đó)
  const ended = useRef(false)
  const aRef = useRef(a)
  aRef.current = a

  const elapsed = () =>
    base.current + (document.visibilityState === 'visible' ? (Date.now() - since.current) / 1000 : 0)

  const persist = useCallback(
    (next: Run) => {
      if (!userId || ended.current) return
      setA(next)
      saveRun(userId, next)
    },
    [userId],
  )

  // Ghi thời gian của câu đang xem và thời lượng bài
  const flush = useCallback(
    (i = index) => {
      const cur = aRef.current
      if (!cur) return
      const it = cur.items[i]
      if (!it) return
      const spent = it.timeSec + (Date.now() - qSince.current) / 1000
      qSince.current = Date.now()
      const next = answerItem(cur, {
        index: i,
        given: it.given,
        marked: it.marked,
        timeSec: spent,
        elapsedSec: elapsed(),
        now: new Date(),
      }) as Run
      persist({ ...next, revealed: cur.revealed })
    },

    [index, persist],
  )

  const submit = useCallback(() => {
    const cur = aRef.current
    if (!cur || !userId || submitting.current) return
    submitting.current = true
    const { record, rows } = submitAttempt(cur, elapsed(), new Date(), () => crypto.randomUUID())
    // Bài có câu nhập riêng: bản đồng bộ đã che nội dung các câu đó, bản đầy đủ giữ trên máy
    if (record.items.some((it) => it.official || PRIVATE_SOURCES.includes(it.source))) savePrivateAttempt(record)
    commit(rows)
    ended.current = true
    clearRun(userId)
    navigate(`/istqb/result/${record.id}`, { replace: true })
  }, [commit, navigate, userId])

  // Đồng hồ mỗi giây; hết giờ thì nộp (luyện xem đáp án ngay không giới hạn giờ)
  useEffect(() => {
    if (!a) return
    const t = window.setInterval(() => {
      setTick((x) => x + 1)
      const cur = aRef.current
      if (cur && !cur.instant && elapsed() >= cur.config.minutes * 60) submit()
    }, 1000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!a, submit])

  // Chạy nền: lưu và dừng đồng hồ; quay lại thì chạy tiếp
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        base.current += (Date.now() - since.current) / 1000
        flush()
      } else {
        since.current = Date.now()
        qSince.current = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [flush])

  // Rời trang: lưu lại
  useEffect(() => () => flush(), [flush])

  // Sang câu mới thì bắt đầu ở đầu câu (vùng cuộn là <main> của khung app)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else scrollMainToTop()
  }, [index])

  // Luyện xem đáp án ngay: vừa bấm "Kiểm tra" thì cuộn tới thẻ kết quả (PLAN 2.5)
  const resultRef = useRef<HTMLDivElement>(null)
  const toResult = useRef(false)
  useEffect(() => {
    if (!toResult.current || !resultRef.current) return
    toResult.current = false
    resultRef.current.scrollIntoView({ block: 'nearest' })
  })

  // Vuốt ngang để chuyển câu (hook gọi trước lần trả về sớm; go gán sau khi có bài)
  const goRef = useRef<(i: number) => void>(() => undefined)
  const swipe = useExamSwipe((d) => goRef.current(index + d))

  if (!a)
    return (
      <FocusLayout title="Làm bài" back="/istqb/practice">
        <Empty
          action={
            <Link to="/istqb/practice" className="font-semibold text-accent">
              Chọn bài để làm
            </Link>
          }
        >
          Không có bài nào đang làm.
        </Empty>
      </FocusLayout>
    )

  const it = a.items[index]!
  // Ngôn ngữ đã chọn trước khi thi; trong bài không đổi, không có bản dịch
  // Bài cũ không ghi ngôn ngữ là tiếng Anh; 'bi' cũ đọc như 'vi' (PLAN 2.4)
  const examLang: ExamLang = a.config.examLang === 'vi' ? 'vi' : readExamLang(a.lang, 'en')
  const total = a.items.length
  const answered = a.items.filter((x) => x.given.length).length
  // Như desktop: câu chỉ tính đã trả lời khi chọn đủ số phương án
  const unanswered = a.items.map((x, i) => (x.given.length === x.select ? -1 : i)).filter((i) => i >= 0)
  const markedList = a.items.map((x, i) => (x.marked ? i : -1)).filter((i) => i >= 0)
  const nextOpen = unanswered.find((i) => i > index) ?? unanswered[0]
  const revealed = !!a.instant && (a.revealed ?? []).includes(index)
  const sec = elapsed()
  const remaining = a.config.minutes * 60 - sec
  const multi = it.select > 1
  // Đề chuẩn và đề mẫu: làm như thi thật, chấm khi nộp
  const formal = a.mode === 'standard' || a.mode === 'sample'
  // Luyện xem đáp án ngay, câu này chưa kiểm tra
  const checking = !!a.instant && !revealed

  const go = (i: number) => {
    if (i < 0 || i >= total || i === index) return
    flush(index)
    setIndex(i)
    qSince.current = Date.now()
  }
  goRef.current = go

  const choose = (key: string) => {
    if (revealed) return
    let given: string[]
    if (multi) {
      given = it.given.includes(key) ? it.given.filter((g) => g !== key) : [...it.given, key]
      if (given.length > it.select) return
    } else given = it.given[0] === key ? [] : [key]
    const spent = it.timeSec + (Date.now() - qSince.current) / 1000
    qSince.current = Date.now()
    persist({
      ...(answerItem(a, { index, given, marked: it.marked, timeSec: spent, elapsedSec: sec, now: new Date() }) as Run),
      revealed: a.revealed,
    })
  }

  const toggleMark = () =>
    persist({
      ...(answerItem(a, {
        index,
        given: it.given,
        marked: !it.marked,
        timeSec: it.timeSec,
        elapsedSec: sec,
        now: new Date(),
      }) as Run),
      revealed: a.revealed,
    })

  const check = () => {
    flush()
    toResult.current = true
    persist({ ...a, revealed: [...(a.revealed ?? []), index] })
  }

  // Hộp thoại Thoát: lưu rồi rời màn (bài giữ nguyên để làm tiếp), hoặc xóa bài
  const saveAndExit = () => {
    setExit(false)
    flush()
    if (canGoBack()) navigate(-1)
    else navigate('/istqb/practice', { replace: true })
  }
  const discard = () => {
    if (!userId) return
    setExit(false)
    ended.current = true
    clearRun(userId)
    navigate('/istqb/practice', { replace: true })
  }

  return (
    <ExamHeader
      title={modeLabel(a)}
      seconds={a.instant ? sec : remaining}
      countdown={!a.instant}
      clock={clock}
      progress={answered / total}
      onExit={() => {
        flush()
        setExit(true)
      }}
    >
      <div className="flex min-h-full flex-col" {...swipe} data-exam-body>
        <div className="flex-1 space-y-3">
          {/* Đề chuẩn và đề mẫu làm như thi thật: không hiện LO, cấp K, chương (gợi ý đáp án), chỉ "Chọn N" */}
          {formal ? (
            multi && (
              <div className="flex">
                <Chip tone="warning">Chọn {it.select}</Chip>
              </div>
            )
          ) : (
            <ItemMeta
              it={it}
              extra={
                multi ? (
                  <Chip tone="warning">Chọn {it.select}</Chip>
                ) : it.seenBefore > 0 ? (
                  <Chip>Đã gặp {it.seenBefore} lần</Chip>
                ) : null
              }
            />
          )}
          <LocalizedQuestion
            key={`${it.qid}:${examLang}`}
            it={it}
            select={it.select}
            lang={examLang}
            locked
            renderOptions={(options) => (
              <OptionList
                options={options}
                given={it.given}
                correct={it.correct}
                multi={multi}
                revealed={revealed}
                onChoose={choose}
              />
            )}
          />
          {revealed && (
            <div ref={resultRef} className="scroll-mb-4" data-testid="exam-instant-result">
              <Card tone={isCorrect(it) ? 'success' : 'danger'}>
                <p className={cx('mb-2 font-semibold', isCorrect(it) ? 'text-success' : 'text-danger')}>
                  {isCorrect(it) ? 'Chính xác!' : `Chưa đúng – đáp án: ${it.correct.join(', ').toUpperCase()}`}
                </p>
                <Explanation it={it} />
              </Card>
            </div>
          )}
          {it.given.length === it.select && nextOpen !== undefined && nextOpen !== index + 1 && nextOpen !== index && (
            <button
              type="button"
              onClick={() => go(nextOpen)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-body font-semibold text-accent active:bg-surface-2"
            >
              <CornerDownRight className="size-4" /> Tới câu chưa trả lời ({nextOpen + 1})
            </button>
          )}
          {!formal && <p className="text-caption text-muted">{it.originLabel}</p>}
        </div>

        {/* Thanh đáy (PLAN 2.5): Trước · Đánh dấu · "x/y" · nút chính. Luyện xem đáp án ngay: nút chính "Kiểm tra"
            rồi "Câu tiếp", sang câu khi chưa kiểm tra là nút phụ "Bỏ qua". Câu cuối: nút chính là "Nộp bài". */}
        <ExamBar
          index={index}
          total={total}
          marked={it.marked}
          onGo={go}
          onMark={toggleMark}
          onOpenGrid={() => {
            flush()
            setGrid(true)
          }}
          onSubmit={() => {
            flush()
            setConfirm(true)
          }}
          check={a.instant ? { pending: checking, ready: it.given.length === it.select, onCheck: check } : undefined}
        />

        <QuestionNavigator
          open={grid}
          onClose={() => setGrid(false)}
          items={a.items.map((x) => ({ answered: x.given.length > 0, marked: x.marked }))}
          current={index}
          nextOpen={nextOpen}
          onPick={(i) => {
            go(i)
            setGrid(false)
          }}
          onSubmit={() => {
            setGrid(false)
            setConfirm(true)
          }}
        />

        <SubmitSheet
          open={confirm}
          onClose={() => setConfirm(false)}
          total={total}
          unanswered={unanswered}
          marked={markedList}
          onPick={(i) => {
            setConfirm(false)
            go(i)
          }}
          onSubmit={submit}
          note={`Sau khi nộp không sửa được nữa. Kết quả đồng bộ sang máy tính.${a.instant ? '' : ` Còn ${clock(remaining)}.`}`}
          idPrefix="istqb"
        />

        <ExitDialog open={exit} onContinue={() => setExit(false)} onSaveExit={saveAndExit} onDiscard={discard} />
      </div>
    </ExamHeader>
  )
}
