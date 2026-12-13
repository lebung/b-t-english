// Phần Listening/Reading ở chế độ tập trung (PLAN 5.6, d-en-productive-02/16/19): thanh trên mảnh có đồng hồ và
// "N/40 đã trả lời", hàng đáy đổi Part/bài đọc. Reading: bài đọc | câu hỏi cạnh nhau, vạch chia kéo được, mỗi cột tự
// cuộn, trang không cuộn. Listening: một vùng cuộn câu hỏi, lưới câu bên phải, trình phát luôn thấy ở hàng đáy.
// Đáp án, Part đang mở, cờ "đã nghe" từng Part và đồng hồ lưu trên máy (ielts.run.…) nên "Lưu và thoát" làm tiếp được;
// trong đề thi thử mỗi Part chỉ phát một lần, kể cả khi đổi Part hay thoát ra rồi vào lại.
import { ArrowRight, CheckCircle2, Pause, Play, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import {
  ExamHeader,
  ExamSubmitSummary,
  FocusLayout,
  QuestionNavigator,
  ReadSizePicker,
  SplitPane,
  fmtClock,
} from '@/components/learning'
import { Button, Card, ConfirmDialog, SegmentedControl, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { onSpeakingChange, speakSequence, stopSpeaking } from '@/lib/audio'
import type { ListeningPartView, ReadingPassageView, SectionView } from '../../contract'
import { loadSectionRun, saveSectionRun, useExamClock } from '../lib'
import { AnswerGrid, QuestionGroupView, type Answers } from './Questions'
import { scrollBehavior } from '@/lib/motion'

type Objective = Extract<SectionView, { skill: 'listening' | 'reading' }>
type Page = ListeningPartView | ReadingPassageView

/** Khóa tỉ lệ cột bài đọc của Reading (chỉ trên máy) */
export const READING_SPLIT_KEY = 'lq.ielts.readingSplit.v1'

/** Đồng hồ vàng khi còn dưới 10 phút, đỏ khi còn dưới 5 phút (d-en-productive-16) */
export const timerTone = (left: number) => ({ warn: left < 600, low: left < 300 })

/** Phần chung của các màn làm bài IELTS */
export interface RunnerFrame {
  /** Trang về khi thoát (đề thi thử hoặc trang IELTS) */
  exitTo: string
  /** Khóa bài đang làm trên máy (ielts.run.…) */
  runKey: string
  /** Hủy bài này: xóa bài đã lưu rồi về exitTo */
  onDiscard: () => void
  /** Thông báo trên đầu vùng làm bài (lỗi nộp bài, ngoại tuyến) */
  notice?: ReactNode
}

const countOf = (p: Page) => p.groups.reduce((m, g) => m + g.questions.length, 0)
const numbersOf = (p: Page) => p.groups.flatMap((g) => g.questions.map((q) => q.n))

// Làm bài Listening/Reading
export function ObjectiveRunner({
  view,
  mockId,
  submitting,
  onSubmit,
  frame,
}: {
  view: Objective
  mockId: string | null
  submitting: boolean
  onSubmit: (answers: Answers, seconds: number) => void
  frame: RunnerFrame
}) {
  const L = useL()
  const listening = view.skill === 'listening'
  const pages: Page[] = listening ? view.parts : view.passages
  const [saved] = useState(() => loadSectionRun(frame.runKey, mockId))
  const [answers, setAnswers] = useState<Answers>(() => saved?.answers ?? {})
  const [page, setPage] = useState(() => Math.min(saved?.page ?? 0, pages.length - 1))
  const [heard, setHeard] = useState<number[]>(() => saved?.heard ?? [])
  const [playing, setPlaying] = useState<number | null>(null)
  const [line, setLine] = useState(-1)
  const [confirm, setConfirm] = useState(false)
  const [stopAsk, setStopAsk] = useState(false)
  const [switchTo, setSwitchTo] = useState<{ page: number; n?: number } | null>(null)
  const [focusN, setFocusN] = useState<number | null>(null)
  const [pane, setPane] = useState<'passage' | 'questions'>('passage')
  const once = mockId !== null
  const { elapsed, left } = useExamClock(view.minutes, () => finish(), saved?.elapsed ?? 0)

  const total = pages.reduce((n, p) => n + countOf(p), 0)
  const answered = Object.values(answers).filter((v) => v.trim()).length
  const current = pages[page]!
  const onChange = (n: number, v: string) => setAnswers((a) => ({ ...a, [String(n)]: v }))
  const pageOf = useMemo(() => {
    const m = new Map<number, number>()
    pages.forEach((p, i) => p.groups.forEach((g) => g.questions.forEach((q) => m.set(q.n, i))))
    return m
  }, [pages])
  const doneIn = (p: Page) => numbersOf(p).filter((n) => answers[String(n)]?.trim()).length
  const pageLabel = (i: number) => (listening ? `Part ${i + 1}` : L(`Passage ${i + 1}`, `Bài đọc ${i + 1}`))

  // Lưu bài đang làm: ngay sau mỗi thay đổi, mỗi 30 giây (đồng hồ) và khi rời màn. Chưa làm gì thì không tạo bài lưu.
  const snap = useRef(() => ({ mockId, elapsed, answers, heard, page }))
  snap.current = () => ({ mockId, elapsed, answers, heard, page })
  const worth = () => {
    const s = snap.current()
    return Object.values(s.answers).some((v) => v.trim()) || s.heard.length > 0 || s.elapsed >= 60
  }
  const tick = Math.floor(elapsed / 30)
  useEffect(() => {
    const t = window.setTimeout(() => worth() && saveSectionRun(frame.runKey, snap.current()), 400)
    return () => window.clearTimeout(t)
  }, [answers, heard, page, tick, frame.runKey])
  useEffect(
    () => () => {
      if (worth()) saveSectionRun(frame.runKey, snap.current())
    },
    [frame.runKey],
  )

  // Rời màn thì dừng tiếng; tiếng tự hết (hoặc bị dừng ở nơi khác) thì trình phát về trạng thái nghỉ
  useEffect(() => () => stopSpeaking(), [])
  useEffect(
    () =>
      onSpeakingChange((on) => {
        if (!on) setPlaying(null)
      }),
    [],
  )

  const finish = () => {
    stopSpeaking()
    onSubmit(answers, elapsed)
  }

  const play = (part: ListeningPartView) => {
    if (once && heard.includes(part.part)) return
    const voice = new Map(part.speakers.map((s) => [s.id, s]))
    speakSequence(
      [
        { text: `Part ${part.part}.`, accent: 'en-GB', pauseAfterMs: 1200 },
        ...part.lines.map((l) => ({
          text: l.text,
          gender: voice.get(l.speaker)?.gender,
          accent: voice.get(l.speaker)?.accent,
          pauseAfterMs: l.pauseMs,
        })),
      ],
      { onLine: (i) => setLine(i - 1), onEnd: () => setPlaying((p) => (p === part.part ? null : p)) },
    )
    // Sau speakSequence: lệnh dừng bên trong nó báo "hết tiếng" trước, trạng thái phát phải thắng
    setLine(-1)
    setPlaying(part.part)
    // Cờ "đã nghe" ghi ngay khi bắt đầu phát: trong đề thi thử, đã phát là không phát lại (kể cả dừng giữa chừng)
    setHeard((h) => (h.includes(part.part) ? h : [...h, part.part]))
  }
  const stop = () => {
    stopSpeaking()
    setPlaying(null)
  }

  // Cuộn tới câu n (sau khi Part/bài đọc mới đã dựng)
  const scrollTo = (n: number) =>
    window.setTimeout(
      () =>
        document
          .querySelector(
            `[data-testid="ielts-answer-${n}"], [data-testid^="ielts-answer-${n}-"], [data-testid="ielts-q-${n}"]`,
          )
          ?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' }),
      60,
    )
  // Đổi Part/bài đọc; đang phát tiếng thì hỏi lại trước
  const go = (i: number, n?: number) => {
    if (i === page) {
      if (n !== undefined) scrollTo(n)
      return
    }
    if (playing !== null) {
      setSwitchTo({ page: i, n })
      return
    }
    setPage(i)
    setPane(n !== undefined ? 'questions' : pane)
    if (n !== undefined) scrollTo(n)
  }
  const jump = (n: number) => go(pageOf.get(n) ?? 0, n)

  // Câu đang làm: ô vừa nhận focus
  const onFocusCapture = (e: FocusEvent<HTMLElement>) => {
    const el = (e.target as HTMLElement).closest('[data-testid^="ielts-answer-"], [data-testid^="ielts-q-"]')
    const n = el ? Number(/^ielts-(?:answer|q)-(\d+)/.exec(el.getAttribute('data-testid') ?? '')?.[1]) : NaN
    if (Number.isFinite(n)) setFocusN(n)
  }

  const unanswered = Array.from({ length: total }, (_, j) => j + 1).filter((n) => !answers[String(n)]?.trim())
  const last = page >= pages.length - 1
  const part = listening ? (current as ListeningPartView) : null
  const isPlaying = part !== null && playing === part.part
  const isHeard = part !== null && heard.includes(part.part)
  // Một nút chính ở hàng đáy: Part chưa nghe thì là nút Phát, còn lại là Part tiếp / Nộp bài
  const playIsPrimary = part !== null && !isPlaying && !isHeard

  const groups = (
    <div className="space-y-8" onFocusCapture={onFocusCapture}>
      {current.groups.map((g) => (
        <QuestionGroupView key={g.id} group={g} answers={answers} onChange={onChange} />
      ))}
    </div>
  )

  const nextButton = last ? (
    <Button
      variant={playIsPrimary ? 'secondary' : 'primary'}
      icon={<Send className="size-4" />}
      loading={submitting}
      onClick={() => setConfirm(true)}
      data-testid="ielts-submit-last"
    >
      {L('Submit', 'Nộp bài')}
    </Button>
  ) : (
    <Button
      variant={playIsPrimary ? 'secondary' : 'primary'}
      onClick={() => go(page + 1)}
      data-testid="ielts-next-page"
    >
      {listening ? `Part ${page + 2}` : L('Next passage', 'Bài đọc tiếp')} <ArrowRight className="size-4" />
    </Button>
  )

  const pagePicker = (
    <SegmentedControl
      label={listening ? 'Part' : L('Passage', 'Bài đọc')}
      value={String(page)}
      onChange={(v) => go(Number(v))}
      items={pages.map((p, i) => ({
        value: String(i),
        label: (
          <span className="tabular-nums">
            {pageLabel(i)}
            <span className="ml-1.5 font-normal text-muted max-[1100px]:hidden">
              {doneIn(p)}/{countOf(p)}
            </span>
          </span>
        ),
        testId: `ielts-page-${i + 1}`,
      }))}
    />
  )

  const player = part && (
    <div
      className="flex min-w-0 flex-1 items-center gap-3"
      data-testid="ielts-player"
      data-state={isPlaying ? 'playing' : isHeard ? 'done' : 'idle'}
    >
      {isPlaying ? (
        <Button
          icon={<Pause className="size-4" />}
          onClick={() => (once ? setStopAsk(true) : stop())}
          data-testid="ielts-stop"
        >
          {once ? L('Stop for good', 'Dừng hẳn') : L('Stop', 'Dừng')}
        </Button>
      ) : (
        <Button
          variant={playIsPrimary ? 'primary' : 'secondary'}
          icon={isHeard && once ? <CheckCircle2 className="size-4" /> : <Play className="size-4" />}
          disabled={once && isHeard}
          onClick={() => play(part)}
          data-testid="ielts-play"
        >
          {once && isHeard
            ? L('Played', 'Đã nghe')
            : isHeard
              ? L('Play again', 'Phát lại')
              : L(`Play Part ${part.part}`, `Phát Part ${part.part}`)}
        </Button>
      )}
      <p className="min-w-0 flex-1 text-caption text-muted" aria-live="polite" data-testid="ielts-player-status">
        {isPlaying
          ? L(
              `Playing Part ${part.part} · line ${Math.max(1, line + 1)}/${part.lines.length}`,
              `Đang phát Part ${part.part} · câu ${Math.max(1, line + 1)}/${part.lines.length}`,
            )
          : isHeard
            ? once
              ? L('Played once – as in the real test.', 'Đã nghe – như thi thật, mỗi Part chỉ nghe một lần.')
              : L('Recording finished.', 'Đã phát xong.')
            : once
              ? L('Read the questions first – it plays once.', 'Đọc trước câu hỏi – chỉ được nghe một lần.')
              : L('Read the questions first, then play.', 'Đọc trước câu hỏi rồi bấm phát.')}
      </p>
    </div>
  )

  const footer = listening ? (
    <>
      {player}
      {pagePicker}
      {nextButton}
    </>
  ) : (
    <>
      {pagePicker}
      <span className="flex-1" />
      {nextButton}
    </>
  )

  const passage = current as ReadingPassageView
  const body = listening ? (
    <div className="space-y-6">
      {frame.notice}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-subtitle font-semibold">
          Part {page + 1}
          <span className="ml-2 font-normal text-muted">{(current as ListeningPartView).title}</span>
        </h2>
        <div className="flex items-center gap-3">
          <span className="text-caption text-muted tabular-nums">
            {doneIn(current)}/{countOf(current)} {L('answered', 'đã trả lời')}
          </span>
          {/* Cỡ chữ đề ở đầu Part như bài đọc Reading: lưới câu bên phải vừa cửa sổ 1024×680, không tự cuộn (cổng GĐ5) */}
          <ReadSizePicker className="shrink-0" />
        </div>
      </div>
      {groups}
      {!last && (
        <div className="border-t border-line pt-4">
          <Button onClick={() => go(page + 1)} data-testid="ielts-next-part-inline">
            {L(`Go to Part ${page + 2}`, `Sang Part ${page + 2}`)} <ArrowRight className="size-4" />
          </Button>
        </div>
      )}
    </div>
  ) : (
    <>
      {frame.notice && <div className="mb-3 shrink-0">{frame.notice}</div>}
      <SplitPane<'passage' | 'questions'>
        storageKey={READING_SPLIT_KEY}
        defaultRatio={0.5}
        min={0.3}
        max={0.7}
        testId="ielts-split"
        label={L('Resize the passage and the questions', 'Đổi bề rộng bài đọc và câu hỏi')}
        active={pane}
        onActive={setPane}
        tabs={[
          { value: 'passage', label: L('Passage', 'Bài đọc') },
          { value: 'questions', label: `${L('Questions', 'Câu hỏi')} (${doneIn(current)}/${countOf(current)})` },
        ]}
        left={<Passage key={passage.id} passage={passage} />}
        right={
          <Card padding="none" className="flex min-h-0 flex-1 flex-col" data-testid="ielts-questions-col">
            <div className="shrink-0 space-y-2 border-b border-line px-5 py-3">
              <div className="flex items-baseline justify-between gap-2 text-body">
                <span className="font-semibold">
                  {L('Questions', 'Câu hỏi')} {numbersOf(current)[0]}–{numbersOf(current).at(-1)}
                </span>
                <span className="text-caption text-muted tabular-nums">
                  {doneIn(current)}/{countOf(current)} {L('answered', 'đã trả lời')}
                </span>
              </div>
              <AnswerGrid numbers={numbersOf(current)} answers={answers} current={focusN} onJump={jump} />
            </div>
            <div key={passage.id} className="min-h-0 flex-1 overflow-y-auto px-5 py-4" data-testid="ielts-questions">
              {groups}
              {!last && (
                <div className="mt-8 border-t border-line pt-4">
                  <Button onClick={() => go(page + 1)}>
                    {L('Next passage', 'Bài đọc tiếp')} <ArrowRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          </Card>
        }
      />
    </>
  )

  return (
    <FocusLayout
      testId="ielts-runner"
      title={view.title}
      fill={!listening}
      scrollKey={listening ? page : undefined}
      progress={{ value: answered / Math.max(1, total), label: 'Số câu đã trả lời', now: answered, max: total }}
      status={
        <ExamHeader
          seconds={Math.max(0, left)}
          {...timerTone(left)}
          label={`Còn ${fmtClock(Math.max(0, left))}`}
          answered={answered}
          total={total}
          testIdPrefix="ielts"
        />
      }
      action={
        <Button
          icon={<Send className="size-4" />}
          loading={submitting}
          data-testid="ielts-submit"
          onClick={() => setConfirm(true)}
        >
          {L('Submit', 'Nộp bài')}
        </Button>
      }
      exit={{
        to: frame.exitTo,
        onSave: () => {
          stopSpeaking()
          saveSectionRun(frame.runKey, snap.current())
        },
        onDiscard: () => {
          stopSpeaking()
          frame.onDiscard()
        },
      }}
      footer={footer}
      aside={
        listening ? (
          <QuestionNavigator
            items={Array.from({ length: total }, (_, j) => ({ done: !!answers[String(j + 1)]?.trim(), marked: false }))}
            current={focusN !== null ? focusN - 1 : -1}
            onGo={(j) => jump(j + 1)}
            meta={pageLabel(page)}
            marks={false}
            testIdPrefix="ielts"
          />
        ) : undefined
      }
    >
      <div data-skill={view.skill} className={cx(!listening && 'flex min-h-0 flex-1 flex-col')}>
        {body}
      </div>
      <ConfirmDialog
        open={confirm}
        title={L('Submit this section?', 'Nộp phần thi này?')}
        body={
          <ExamSubmitSummary
            answered={answered}
            unanswered={unanswered}
            note={`Câu bỏ trống được 0 điểm. Sau khi nộp, bài được chấm ngay. Còn ${fmtClock(Math.max(0, left))}.`}
          />
        }
        confirmLabel={L('Submit', 'Nộp bài')}
        cancelLabel={L('Keep working', 'Tiếp tục làm bài')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          finish()
        }}
      />
      <ConfirmDialog
        open={switchTo !== null}
        title={L(
          `Go to ${switchTo ? pageLabel(switchTo.page) : ''}?`,
          `Sang ${switchTo ? pageLabel(switchTo.page) : ''}?`,
        )}
        body={
          once
            ? L(
                `The Part ${playing ?? ''} recording will stop. In a mock test each Part plays once, so it cannot be played again.`,
                `Bản ghi Part ${playing ?? ''} đang phát sẽ dừng. Trong đề thi thử mỗi Part chỉ nghe một lần nên không phát lại được.`,
              )
            : L(
                `The Part ${playing ?? ''} recording will stop. You can play it again later.`,
                `Bản ghi Part ${playing ?? ''} đang phát sẽ dừng. Bạn có thể phát lại sau.`,
              )
        }
        cancelLabel={L('Keep listening', 'Nghe tiếp')}
        confirmLabel={L(
          `Go to ${switchTo ? pageLabel(switchTo.page) : ''}`,
          `Sang ${switchTo ? pageLabel(switchTo.page) : ''}`,
        )}
        confirmTestId="ielts-switch-confirm"
        onCancel={() => setSwitchTo(null)}
        onConfirm={() => {
          const to = switchTo
          setSwitchTo(null)
          stop()
          if (!to) return
          setPage(to.page)
          if (to.n !== undefined) scrollTo(to.n)
        }}
      />
      <ConfirmDialog
        open={stopAsk}
        title={L(`Stop Part ${playing ?? ''} for good?`, `Dừng hẳn Part ${playing ?? ''}?`)}
        body={L(
          'In a mock test each Part plays once. Once stopped, this recording cannot be played again.',
          'Trong đề thi thử mỗi Part chỉ nghe một lần. Dừng rồi thì không phát lại được bản ghi này.',
        )}
        cancelLabel={L('Keep listening', 'Nghe tiếp')}
        confirmLabel={L('Stop for good', 'Dừng hẳn')}
        danger
        confirmTestId="ielts-stop-confirm"
        onCancel={() => setStopAsk(false)}
        onConfirm={() => {
          setStopAsk(false)
          stop()
        }}
      />
    </FocusLayout>
  )
}

// Bài đọc: cột trái tự cuộn, chữ cỡ đọc (đổi được bằng Cỡ chữ đề)
function Passage({ passage }: { passage: ReadingPassageView }) {
  const L = useL()
  return (
    <Card padding="lg" className="min-h-0 flex-1 overflow-y-auto" data-testid="ielts-passage">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-subtitle font-semibold">{passage.title}</h2>
          <p className="text-caption text-muted">
            {passage.words} {L('words', 'từ')}
          </p>
        </div>
        <ReadSizePicker className="shrink-0" />
      </div>
      <div className="max-w-reading space-y-4 text-body-read">
        {passage.texts.map((t) => (
          <div key={t.id} className="space-y-3">
            {t.heading && <h3 className="font-semibold">{t.heading}</h3>}
            {t.paragraphs.map((p) => (
              <p key={p.id}>
                {/^[A-Z]$/.test(p.id) && <span className="mr-2 font-semibold text-accent">{p.id}</span>}
                {p.text}
              </p>
            ))}
          </div>
        ))}
      </div>
    </Card>
  )
}
