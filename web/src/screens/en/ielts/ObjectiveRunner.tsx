// Phần Listening/Reading ở chế độ tập trung (PLAN UX 5.6): header thu gọn có đồng hồ, một vùng cuộn, thanh công cụ
// dính (Part, hoặc Bài đọc | Câu hỏi và chọn bài), thanh dưới có lưới câu và Nộp bài. Đáp án giữ trên máy đến khi nộp
// (có nháp), hết giờ tự nộp. Listening: trình phát nằm ở thanh dưới, luôn thấy; cờ "đã nghe" của từng Part nằm trong
// trạng thái bài làm (và nháp) nên đổi Part hay mở lại bài vẫn giữ luật "chỉ nghe một lần" của đề thi thử.
import { CheckCircle2, Grid3x3, ListChecks, Play, Square } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { limitChip, playerAction, playerConfirm, playerStatus, type PartPlayState } from '@shared/ieltsExam'
import { ExamHeader, QuestionNavigator, SubmitSheet } from '../../../components/ExamKit'
import { canGoBack, ExitDialog } from '../../../components/Focus'
import { ActionBar, Button, Card, ConfirmDialog, Notice, Segmented, Sheet } from '../../../components/ui'
import { canSpeak, stopSpeaking } from '../../../lib/media'
import type { ListeningPartView, ReadingPassageView, SectionView } from '../../../lib/en-produce/ielts'
import { clearDraft, heardParts, loadDraft, saveDraft } from '../../../lib/en-produce/ielts-local'
import { speakSequence } from '../../../lib/en-produce/ielts-speech'
import { QuestionGroupView, type Answers } from './Questions'
import { useExamTimer } from './shared'

type Objective = Extract<SectionView, { skill: 'listening' | 'reading' }>
type Page = ListeningPartView | ReadingPassageView
type Tab = 'text' | 'questions'

const mainEl = () => document.querySelector('main')

// Làm bài Listening/Reading
export function ObjectiveRunner({
  view,
  title,
  exitTo,
  mockId,
  user,
  draftId,
  submitting,
  onSubmit,
}: {
  view: Objective
  /** Tên ở header tập trung. */
  title: string
  /** Trang quay về khi thoát mà không còn lịch sử. */
  exitTo: string
  mockId: string | null
  user: string | null
  draftId: string
  submitting: boolean
  onSubmit: (answers: Answers, seconds: number) => void
}) {
  const navigate = useNavigate()
  const listening = view.skill === 'listening'
  const once = listening && mockId !== null
  const initial = useMemo(() => loadDraft(user, draftId), [user, draftId])
  const [answers, setAnswers] = useState<Answers>(initial.answers ?? {})
  const [heard, setHeard] = useState<number[]>(() => heardParts(initial))
  const [confirm, setConfirm] = useState(false)
  const [exit, setExit] = useState(false)
  const [grid, setGrid] = useState(false)
  const [qsheet, setQsheet] = useState(false)
  const [page, setPage] = useState(0)
  const [tab, setTab] = useState<Tab>(listening ? 'questions' : 'text')
  const answersRef = useRef(answers)
  answersRef.current = answers
  const heardRef = useRef(heard)
  heardRef.current = heard

  // Trình phát Listening: Part đang phát và câu đang đọc; Part đã dừng/đã phát xong
  const [play, setPlay] = useState<{ part: number; line: number } | null>(null)
  const [ended, setEnded] = useState<Record<number, 'stopped' | 'done'>>({})
  const stopRef = useRef<() => void>(() => undefined)
  // Hỏi lại: dừng hẳn (to undefined) hoặc đổi sang trang `to` (n: câu muốn tới) khi đang phát
  const [ask, setAsk] = useState<{ to?: number; n?: number } | null>(null)

  const finish = () => {
    stopRef.current()
    stopSpeaking()
  }
  // Đã nộp hoặc đã hủy: rời màn không ghi lại nháp
  const done = useRef(false)
  const submit = (secs: number) => {
    finish()
    done.current = true
    onSubmit(answersRef.current, secs)
  }
  const timer = useExamTimer(view.minutes, initial.elapsed ?? 0, () => submit(Math.round(timer.now())))
  const pages: Page[] = listening ? view.parts : view.passages
  const numbers = useMemo(
    () => pages.flatMap((p) => p.groups.flatMap((g) => g.questions.map((q) => q.n))).sort((a, b) => a - b),
    [pages],
  )
  const total = numbers.length
  const first = numbers[0] ?? 1
  const isAnswered = (n: number) => !!answers[String(n)]?.trim()
  const answered = numbers.filter(isAnswered).length
  const onChange = (n: number, v: string) => setAnswers((a) => ({ ...a, [String(n)]: v }))

  // Lưu nháp (đáp án, giờ đã làm, Part đã nghe) khi đổi và khi rời màn hình
  const timerRef = useRef(timer)
  timerRef.current = timer
  const snapshot = () => ({
    answers: answersRef.current,
    elapsed: Math.round(timerRef.current.now()),
    ...(listening ? { heard: heardRef.current } : {}),
  })
  const snapshotRef = useRef(snapshot)
  snapshotRef.current = snapshot
  useEffect(() => {
    const t = window.setTimeout(() => saveDraft(user, draftId, snapshotRef.current()), 400)
    return () => window.clearTimeout(t)
  }, [answers, heard, user, draftId])
  useEffect(() => {
    const save = () => !done.current && saveDraft(user, draftId, snapshotRef.current())
    const onVis = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      save()
      stopRef.current()
      stopSpeaking()
    }
  }, [user, draftId])

  const pageOf = useMemo(() => {
    const m = new Map<number, number>()
    pages.forEach((p, i) => p.groups.forEach((g) => g.questions.forEach((q) => m.set(q.n, i))))
    return m
  }, [pages])

  // Nhớ chỗ cuộn của từng Part / từng tab của mỗi bài đọc (p-en-b-02); nhảy tới câu thì cuộn tới câu đó
  const scrolls = useRef(new Map<string, number>())
  const pendingJump = useRef<number | null>(null)
  const viewKey = `${page}:${tab}`
  const viewKeyRef = useRef(viewKey)
  const show = (nextPage: number, nextTab: Tab, n?: number) => {
    const main = mainEl()
    if (main) scrolls.current.set(viewKeyRef.current, main.scrollTop)
    pendingJump.current = n ?? null
    setPage(nextPage)
    setTab(nextTab)
  }
  useLayoutEffect(() => {
    viewKeyRef.current = viewKey
    const main = mainEl()
    if (!main) return
    const n = pendingJump.current
    pendingJump.current = null
    if (n !== null) {
      const el = document.querySelector(`main [data-qwrap="${n}"], main [data-q="${n}"]`)
      if (el) {
        el.scrollIntoView({ block: 'center' })
        return
      }
    }
    main.scrollTo({ top: scrolls.current.get(viewKey) ?? 0 })
  }, [viewKey])

  // Trình phát: phát một Part, dừng, đổi Part khi đang phát thì hỏi lại
  const startPart = (p: ListeningPartView) => {
    stopRef.current()
    const voice = new Map(p.speakers.map((s) => [s.id, s]))
    setHeard((h) => (h.includes(p.part) ? h : [...h, p.part]))
    setEnded((e) => {
      const next = { ...e }
      delete next[p.part]
      return next
    })
    setPlay({ part: p.part, line: -1 })
    stopRef.current = speakSequence(
      [
        { text: `Part ${p.part}.`, accent: 'en-GB', pauseAfterMs: 1200 },
        ...p.lines.map((l) => ({
          text: l.text,
          gender: voice.get(l.speaker)?.gender,
          accent: voice.get(l.speaker)?.accent,
          pauseAfterMs: l.pauseMs,
        })),
      ],
      {
        onLine: (i) => setPlay((c) => (c && c.part === p.part ? { ...c, line: i - 1 } : c)),
        onEnd: () => {
          stopRef.current = () => undefined
          setPlay((c) => (c && c.part === p.part ? null : c))
          setEnded((e) => ({ ...e, [p.part]: 'done' }))
        },
      },
    )
  }
  const stopPart = () => {
    const part = play?.part
    stopRef.current()
    stopRef.current = () => undefined
    setPlay(null)
    if (part !== undefined) setEnded((e) => ({ ...e, [part]: 'stopped' }))
  }
  const goPage = (to: number, n?: number) => {
    const target = pages[to]
    if (listening && play && target && (target as ListeningPartView).part !== play.part) {
      setAsk({ to, n })
      return
    }
    show(to, listening ? 'questions' : n !== undefined ? 'questions' : 'text', n)
  }
  const jump = (n: number) => {
    setGrid(false)
    const to = pageOf.get(n) ?? 0
    if (listening && play && to !== page) {
      goPage(to, n)
      return
    }
    show(to, 'questions', n)
  }

  const current = pages[page] ?? pages[0]!
  const part = listening ? (current as ListeningPartView) : null
  const pageNums = current.groups.flatMap((g) => g.questions.map((q) => q.n))
  const pageAnswered = pageNums.filter(isAnswered).length
  const unanswered = numbers.map((n, i) => (isAnswered(n) ? -1 : i)).filter((i) => i >= 0)
  const nextOpen = unanswered.find((i) => numbers[i]! > (pageNums[0] ?? 0)) ?? unanswered[0]
  const sections = pages.map((p, i) => {
    const ns = p.groups.flatMap((g) => g.questions.map((q) => q.n))
    return {
      label: listening ? `Part ${i + 1}` : `Bài đọc ${i + 1}`,
      start: numbers.indexOf(Math.min(...ns)),
      end: numbers.indexOf(Math.max(...ns)),
    }
  })

  const groups = (
    <div className="space-y-6">
      {current.groups.map((g) => (
        <QuestionGroupView key={g.id} group={g} answers={answers} onChange={onChange} limit={limitChip(g.wordLimit)} />
      ))}
    </div>
  )

  const saveAndExit = () => {
    setExit(false)
    saveDraft(user, draftId, snapshot())
    finish()
    if (canGoBack()) navigate(-1)
    else navigate(exitTo, { replace: true })
  }
  const discard = () => {
    setExit(false)
    finish()
    done.current = true
    clearDraft(user, draftId)
    navigate(exitTo, { replace: true })
  }

  const askTo = ask?.to !== undefined ? (pages[ask.to] as ListeningPartView | undefined)?.part : undefined
  const askFrom = play?.part ?? part?.part
  const confirmText = ask && askFrom !== undefined ? playerConfirm({ part: askFrom, to: askTo, once }) : null

  return (
    <ExamHeader
      title={title}
      seconds={timer.left}
      countdown
      progress={total ? answered / total : 0}
      onExit={() => {
        saveDraft(user, draftId, snapshot())
        setExit(true)
      }}
    >
      {/* Thanh công cụ dính dưới header: Part 1–4, hoặc Bài đọc | Câu hỏi và chọn bài (p-en-b-02) */}
      <div className="sticky -top-3 z-[5] -mx-4 -mt-3 border-b border-line bg-bg px-4 py-2" data-testid="ielts-toolbar">
        {listening ? (
          pages.length > 1 && (
            <Segmented
              value={String(page)}
              onChange={(v) => goPage(Number(v))}
              options={pages.map((_, i) => ({ value: String(i), label: `Part ${i + 1}` }))}
            />
          )
        ) : (
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <Segmented
                value={tab}
                onChange={(t) => show(page, t)}
                options={[
                  { value: 'text', label: 'Bài đọc' },
                  { value: 'questions', label: 'Câu hỏi' },
                ]}
              />
            </div>
            {pages.length > 1 && (
              <div className="w-[8.25rem] shrink-0">
                <Segmented
                  label="Chọn bài đọc"
                  value={String(page)}
                  onChange={(v) => show(Number(v), tab)}
                  options={pages.map((_, i) => ({ value: String(i), label: String(i + 1) }))}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-3 pt-3" data-testid="ielts-body">
        {part && !canSpeak() && (
          <Notice tone="warning">
            Máy này không có giọng đọc tiếng Anh nên không phát được bài nghe. Bật giọng đọc trong Cài đặt của máy (Trợ
            năng → Nội dung được đọc) rồi mở lại.
          </Notice>
        )}
        {part && <h2 className="text-body-lg font-semibold">{part.title}</h2>}
        {tab === 'text' && !listening ? (
          <Passage passage={current as ReadingPassageView} n={page + 1} />
        ) : (
          <Card>
            {groups}
            {page < pages.length - 1 && (
              <Button className="mt-6 w-full" onClick={() => goPage(page + 1)}>
                {listening ? `Sang Part ${page + 2} →` : `Sang bài đọc ${page + 2} →`}
              </Button>
            )}
          </Card>
        )}
      </div>

      {part && (
        <PlayerDock
          part={part}
          state={play?.part === part.part ? 'playing' : (ended[part.part] ?? 'idle')}
          line={play?.part === part.part ? play.line : -1}
          once={once}
          heard={heard.includes(part.part)}
          onPlay={() => startPart(part)}
          onStop={() => (once ? setAsk({}) : stopPart())}
        />
      )}
      <ActionBar>
        <Button
          icon={<Grid3x3 className="size-4" />}
          className="min-w-0 px-3 tabular-nums"
          onClick={() => setGrid(true)}
          aria-label={`${answered}/${total} câu đã trả lời, mở danh sách câu`}
          data-testid="ielts-grid-open"
        >
          {answered}/{total}
        </Button>
        {!listening && tab === 'text' && (
          <Button
            icon={<ListChecks className="size-4" />}
            className="min-w-0 px-3"
            onClick={() => setQsheet(true)}
            data-testid="ielts-questions-sheet"
          >
            {/* Dưới 360px chỉ còn biểu tượng và số; chữ "Câu hỏi" vẫn đọc được bằng trình đọc màn hình */}
            <span className="whitespace-nowrap tabular-nums">
              <span className="max-[359px]:sr-only">Câu hỏi </span>
              <span className="max-[359px]:hidden">(</span>
              {pageAnswered}/{pageNums.length}
              <span className="max-[359px]:hidden">)</span>
            </span>
          </Button>
        )}
        <Button variant="primary" className="ml-auto" loading={submitting} onClick={() => setConfirm(true)}>
          Nộp bài
        </Button>
      </ActionBar>

      {/* Câu hỏi của bài đang đọc trong Sheet: vừa nhìn đoạn văn vừa trả lời */}
      <Sheet
        open={qsheet}
        onClose={() => setQsheet(false)}
        title={`Câu hỏi bài ${page + 1} · ${pageAnswered}/${pageNums.length}`}
      >
        {groups}
      </Sheet>

      <QuestionNavigator
        open={grid}
        onClose={() => setGrid(false)}
        items={numbers.map((n) => ({ answered: isAnswered(n), marked: false }))}
        current={numbers.indexOf(pageNums[0] ?? first)}
        nextOpen={nextOpen}
        onPick={(i) => jump(numbers[i]!)}
        onSubmit={() => {
          setGrid(false)
          setConfirm(true)
        }}
        markable={false}
        sections={pages.length > 1 ? sections : undefined}
        first={first}
      />
      <SubmitSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        total={total}
        unanswered={unanswered}
        marked={[]}
        markable={false}
        first={first}
        onPick={(i) => {
          setConfirm(false)
          jump(numbers[i]!)
        }}
        onSubmit={() => {
          setConfirm(false)
          submit(Math.round(timer.now()))
        }}
        unansweredLabel="Câu chưa trả lời (được 0 điểm) – chạm để quay lại:"
        note="Sau khi nộp không sửa được nữa; Nghe và Đọc chấm ngay trên máy."
        idPrefix="ielts"
      />
      <ConfirmDialog
        open={!!ask}
        title={confirmText?.title ?? ''}
        body={confirmText?.message}
        cancelLabel={confirmText?.cancel}
        confirmLabel={confirmText?.confirm ?? ''}
        danger={once}
        onCancel={() => setAsk(null)}
        onConfirm={() => {
          const a = ask
          setAsk(null)
          stopPart()
          if (a?.to !== undefined) show(a.to, 'questions', a.n)
        }}
      />
      <ExitDialog open={exit} onContinue={() => setExit(false)} onSaveExit={saveAndExit} onDiscard={discard} />
    </ExamHeader>
  )
}

// Bài đọc: cỡ chữ đọc, đoạn có chữ cái A, B, C… như đề giấy
function Passage({ passage, n }: { passage: ReadingPassageView; n: number }) {
  return (
    <article className="space-y-3" data-testid="ielts-passage">
      <div>
        <h2 className="font-display text-subtitle font-semibold">{passage.title}</h2>
        <p className="text-caption text-muted">
          Bài đọc {n} · {passage.words} từ
        </p>
      </div>
      {passage.texts.map((t) => (
        <div key={t.id} className="space-y-3">
          {t.heading && <h3 className="font-semibold">{t.heading}</h3>}
          {t.paragraphs.map((p) => (
            <p key={p.id} className="text-body-lg leading-relaxed">
              {/^[A-Z]$/.test(p.id) && <span className="mr-2 font-semibold text-accent">{p.id}</span>}
              {p.text}
            </p>
          ))}
        </div>
      ))}
    </article>
  )
}

// Trình phát Listening ở thanh dưới (p-en-b-03): một dòng trạng thái và một nút; luôn thấy khi làm câu hỏi.
// Nút dừng là hình vuông (dừng hẳn, không phải tạm dừng); trong đề thi thử phải xác nhận vì không nghe lại được.
function PlayerDock({
  part,
  state,
  line,
  once,
  heard,
  onPlay,
  onStop,
}: {
  part: ListeningPartView
  state: PartPlayState
  line: number
  once: boolean
  heard: boolean
  onPlay: () => void
  onStop: () => void
}) {
  const locked = once && heard && state !== 'playing'
  const label = playerAction({ part: part.part, state, once, heard })
  return (
    <ActionBar className="order-first py-1.5">
      <div className="flex min-w-0 flex-1 items-center gap-2" data-testid="ielts-player" data-state={state}>
        <p className="min-w-0 flex-1 text-footnote text-muted" aria-live="polite" data-testid="ielts-player-status">
          {playerStatus({ part: part.part, state, line, lines: part.lines.length, once, heard })}
        </p>
        {state === 'playing' ? (
          <Button icon={<Square className="size-4" />} onClick={onStop} data-testid="ielts-player-stop">
            {label}
          </Button>
        ) : (
          <Button
            icon={locked ? <CheckCircle2 className="size-4" /> : <Play className="size-4" />}
            disabled={locked || !canSpeak()}
            onClick={onPlay}
            data-testid="ielts-player-play"
          >
            {label}
          </Button>
        )}
      </div>
    </ActionBar>
  )
}
