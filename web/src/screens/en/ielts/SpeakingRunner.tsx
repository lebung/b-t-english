// Phần Speaking: giám khảo (giọng máy) hỏi Part 1, thẻ gợi ý Part 2 có 1 phút chuẩn bị, thảo luận Part 3;
// mỗi câu ghi âm → đo quãng nghỉ (Web Audio) + chuyển thành chữ, cuối bài AI chấm band
import { Mic, RotateCcw, Send, SkipForward, Square, Volume2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp, client } from '../../../store'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { Button, Card, Chip, Notice, ProgressBar } from '../../../components/ui'
import { canRecord, speak, stopSpeaking, useRecorder } from '../../../lib/media'
import { formatClock, processRecording } from '../../../lib/en-produce/audio'
import { speakingSteps, type SectionView, type SpokenAnswer } from '../../../lib/en-produce/ielts'
import { loadDraft, saveDraft } from '../../../lib/en-produce/ielts-local'
import { BottomBar, TimeLeft, useExamTimer } from './shared'

type Speaking = Extract<SectionView, { skill: 'speaking' }>

// Làm bài Speaking
export function SpeakingRunner({
  view,
  draftId,
  submitting,
  onSubmit,
}: {
  view: Speaking
  draftId: string
  submitting: boolean
  onSubmit: (answers: SpokenAnswer[], seconds: number) => void
}) {
  const user = useApp((s) => s.userId)
  const steps = useMemo(() => speakingSteps(view.set), [view])
  const initial = useMemo(() => loadDraft(user, draftId), [user, draftId])
  const [i, setI] = useState(Math.min(initial.step ?? 0, steps.length))
  const [answers, setAnswers] = useState<SpokenAnswer[]>(initial.spoken ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [prep, setPrep] = useState<number | null>(null)
  const timer = useExamTimer(view.minutes + 6, initial.elapsed ?? 0)
  const step = steps[i]
  const rec = useRecorder(((step?.maxSeconds ?? 60) + 5) * 1000)
  const finished = i >= steps.length
  // AI chấm cần mạng: ngoại tuyến thì khóa nút chấm và ghi "Cần mạng" (PLAN 3.7); câu trả lời vẫn giữ trên máy
  const net = needsNetwork(useOnline())

  // Lưu nháp để không mất câu đã nói nếu app bị đóng
  const timerRef = useRef(timer)
  timerRef.current = timer
  useEffect(() => {
    saveDraft(user, draftId, { spoken: answers, step: i, elapsed: Math.round(timerRef.current.now()) })
  }, [answers, i, user, draftId])

  // Giám khảo đọc câu hỏi; thẻ Part 2 bắt đầu đếm ngược một phút chuẩn bị
  useEffect(() => {
    if (!step) return
    speak(
      step.bullets
        ? `Now, I'd like you to talk about a topic. ${step.question}. You have one minute to prepare.`
        : step.question,
      { lang: 'en-GB' },
    )
    setPrep(step.bullets ? 60 : null)
    return () => stopSpeaking()
  }, [step])
  useEffect(() => {
    if (prep === null || prep <= 0 || rec.recording) return
    const t = window.setTimeout(() => setPrep((p) => (p === null ? null : p - 1)), 1000)
    return () => window.clearTimeout(t)
  }, [prep, rec.recording])

  const next = () => {
    setError(null)
    setPrep(null)
    setI((n) => n + 1)
  }

  const finish = async () => {
    if (!step) return
    const r = await rec.stop()
    if (!r) return
    setBusy(true)
    setError(null)
    const out = await processRecording(client, r, step.question)
    URL.revokeObjectURL(r.url)
    setBusy(false)
    if (out.error && !out.text) {
      setError(out.error)
      return
    }
    setAnswers((a) => [
      ...a,
      {
        part: step.part,
        question: step.question,
        transcript: out.text ?? '',
        durationSec: out.analysis.durationSec,
        speakingSec: out.analysis.speakingSec,
        pauseCount: out.analysis.pauseCount,
        longestPauseSec: out.analysis.longestPauseSec,
      },
    ])
    next()
  }

  // Tự dừng ở thời gian tối đa của câu
  const finishRef = useRef(finish)
  finishRef.current = finish
  useEffect(() => {
    if (rec.recording && step && rec.elapsed >= step.maxSeconds * 1000) void finishRef.current()
  }, [rec.recording, rec.elapsed, step])

  const begin = async () => {
    stopSpeaking()
    setError(null)
    setPrep(null)
    await rec.start()
  }

  if (!canRecord() || rec.state === 'unsupported')
    return <Notice tone="warning">Máy này không ghi âm được trong ứng dụng nên chưa làm được phần Nói.</Notice>

  return (
    <div className="space-y-3">
      <ProgressBar value={Math.min(i, steps.length) / steps.length} />
      {!finished && step ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <Chip tone="accent">
              Part {step.part} · câu {i + 1}/{steps.length}
            </Chip>
            <Button
              size="sm"
              variant="ghost"
              icon={<Volume2 className="size-4" />}
              disabled={rec.recording}
              onClick={() => speak(step.question, { lang: 'en-GB' })}
            >
              Nghe lại
            </Button>
          </div>
          <p className="font-display text-lg leading-snug">{step.question}</p>
          {step.bullets && (
            <div className="rounded-control border border-line bg-surface-2 p-3 text-sm">
              <div className="mb-1 font-medium">Bạn nên nói về:</div>
              <ul className="list-disc space-y-1 pl-5">
                {step.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
              {prep !== null && prep > 0 && !rec.recording && (
                <p className="mt-2 text-muted">
                  Chuẩn bị: <span className="font-mono">{formatClock(prep)}</span> – ghi chú ý chính ra giấy, rồi nói
                  1–2 phút.
                </p>
              )}
            </div>
          )}
          {rec.state === 'denied' && (
            <Notice tone="danger">
              Ứng dụng chưa được dùng micro. Mở Cài đặt của máy → cho phép micro rồi thử lại.
            </Notice>
          )}
          {error && <Notice tone="danger">{error} Bạn có thể ghi lại câu này hoặc bỏ qua.</Notice>}
          <div className="text-center text-caption text-muted">
            {busy
              ? 'Đang chuyển giọng nói thành chữ…'
              : rec.recording
                ? `Đang ghi ${formatClock(rec.elapsed / 1000)} / ${formatClock(step.maxSeconds)}`
                : `Tối đa ${step.maxSeconds} giây cho câu này.`}
          </div>
        </Card>
      ) : (
        <Card className="space-y-3 text-center">
          <Mic className="mx-auto size-8 text-accent" />
          <p className="text-sm">
            {answers.length
              ? `Kết thúc phần thi Nói. Đã ghi ${answers.length} câu trả lời.`
              : 'Chưa ghi âm câu trả lời nào.'}
          </p>
          <p className="text-caption text-muted">Chấm band dùng 1 lượt AI.</p>
        </Card>
      )}
      {answers.length > 0 && (
        <Card className="space-y-2 text-sm">
          <div className="text-caption font-semibold text-muted">Bạn đã nói (chữ máy nghe được)</div>
          {answers.map((a, k) => (
            <div key={k} className="border-t border-line pt-2 first:border-0 first:pt-0">
              <span className="text-caption text-muted">
                P{a.part} · {a.question}
              </span>
              <p>{a.transcript || <em className="text-faint">(không nhận được chữ)</em>}</p>
            </div>
          ))}
        </Card>
      )}
      <p className="px-1 text-caption text-faint">
        Mỗi câu trả lời dùng 1 lượt AI để chuyển giọng nói thành chữ (cả bài khoảng {steps.length + 1} lượt).
      </p>

      <BottomBar>
        <TimeLeft left={timer.left} />
        {finished ? (
          <Button
            variant="primary"
            className="ml-auto"
            icon={<Send className="size-4" />}
            loading={submitting}
            disabled={!answers.length || net.disabled}
            title={net.title}
            onClick={() => onSubmit(answers, Math.round(timer.now()))}
          >
            {net.disabled ? `Chấm band · ${net.title}` : 'Chấm band'}
          </Button>
        ) : rec.recording ? (
          <Button
            variant="danger"
            className="ml-auto"
            icon={<Square className="size-4" />}
            onClick={() => void finish()}
          >
            Dừng & lưu
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              icon={<SkipForward className="size-4" />}
              disabled={busy}
              onClick={next}
            >
              Bỏ qua
            </Button>
            <Button
              variant="primary"
              icon={error ? <RotateCcw className="size-4" /> : <Mic className="size-4" />}
              loading={busy}
              onClick={() => void begin()}
            >
              {error ? 'Ghi lại' : 'Trả lời'}
            </Button>
          </>
        )}
      </BottomBar>
    </div>
  )
}
