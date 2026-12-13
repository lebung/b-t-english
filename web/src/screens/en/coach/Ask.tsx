// Hỏi AI về thói quen học (AskTab của desktop); lưu vào coach_qa, AI lỗi thì trả lời theo quy tắc
import { MessageCircleQuestion, Send } from 'lucide-react'
import { useMemo, useState } from 'react'
import { z } from 'zod'
import { localDateKey } from '@core/dates'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Notice, Segmented } from '../../../components/ui'
import { aiErrorText, askAi } from '../../../lib/ai'
import {
  coachSignals,
  compactStats,
  habitProfile,
  habitStats,
  offlineHabitAnswer,
  qaHistory,
  qaRow,
  type CoachPeriod,
} from '../../../lib/en-path/coach'
import { client, useApp } from '../../../store'
import { CoachTabs, PERIODS, SourceChip } from './parts'

const SUGGESTIONS = [
  'Khi nào là giờ học hiệu quả nhất của tôi?',
  'Tôi đang bỏ bê kỹ năng nào?',
  'Tôi có đang đúng hướng để đạt IELTS 6.5 không?',
  'Làm sao để học đều đặn hơn?',
]

const ago = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('vi-VN', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function Ask() {
  usePageTitle('Hỏi AI về thói quen', { back: '/coach' })
  const cache = useApp((s) => s.cache)
  const online = useApp((s) => s.online)
  const [question, setQuestion] = useState('')
  const [period, setPeriod] = useState<CoachPeriod>('week')
  const [busy, setBusy] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const history = useMemo(() => qaHistory(cache), [cache])

  const submit = async (q: string) => {
    const text = q.trim()
    if (text.length < 2 || busy) return
    setBusy(true)
    setWarning(null)
    const now = new Date()
    const today = localDateKey(now)
    const sig = coachSignals(useApp.getState().cache, now)
    const stats = habitStats(sig, period, 0, today)
    let answer = offlineHabitAnswer(text, stats)
    let source: 'ai' | 'offline' = 'offline'
    try {
      if (!online) throw new Error('offline')
      const res = await askAi(
        client,
        'coach.ask',
        { question: text, stats: compactStats(stats), last28: compactStats(habitProfile(sig, today)) },
        z.object({ answer: z.string().min(1) }),
      )
      answer = res.answer
      source = 'ai'
    } catch (e) {
      setWarning(online ? aiErrorText(e) : 'Không có mạng – trả lời theo quy tắc.')
    }
    useApp
      .getState()
      .commit([qaRow({ question: text, answer, source, provider: source === 'ai' ? 'gemini' : null }, now)])
    setQuestion('')
    setBusy(false)
  }

  return (
    <div>
      <CoachTabs />
      <Card>
        <h2 className="mb-2 flex items-center gap-2 font-semibold">
          <MessageCircleQuestion className="size-4 text-accent" /> Hỏi về thói quen học
        </h2>
        <textarea
          value={question}
          maxLength={500}
          rows={3}
          aria-label="Câu hỏi về thói quen học"
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="VD: Vì sao tuần này tôi học ít hơn?"
          className="w-full resize-none rounded-control border border-line border-b-line-control bg-surface-2 px-3 py-2.5 text-body-lg outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
        />
        <div className="mt-2">
          <div className="mb-1 text-caption text-muted">Dựa trên số liệu của</div>
          <Segmented value={period} options={PERIODS} onChange={setPeriod} />
        </div>
        <Button
          variant="primary"
          className="mt-3 w-full"
          icon={<Send className="size-4" />}
          loading={busy}
          disabled={question.trim().length < 2}
          onClick={() => void submit(question)}
        >
          Hỏi
        </Button>
        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={busy}
              onClick={() => void submit(s)}
              className="min-h-11 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-left text-caption text-muted active:bg-surface-3"
            >
              {s}
            </button>
          ))}
        </div>
        {warning && (
          <div className="mt-3">
            <Notice tone="warning">{warning} Đã trả lời theo quy tắc.</Notice>
          </div>
        )}
      </Card>

      <div className="mt-4 space-y-2">
        {history.length === 0 ? (
          <Empty icon={<MessageCircleQuestion className="size-10" />}>
            Chưa có câu hỏi. AI trả lời dựa trên dữ liệu học thật của bạn mà Huấn luyện AI ghi lại (trên cả máy tính và
            điện thoại).
          </Empty>
        ) : (
          history.map((h) => (
            <Card key={h.key} padding="sm">
              <div className="font-semibold">{h.question}</div>
              <div className="mt-1 flex items-center gap-2 text-caption text-faint">
                <SourceChip source={h.source} />
                {ago(h.createdAt)}
              </div>
              <p className="mt-2 whitespace-pre-line text-body text-muted">{h.answer}</p>
              {h.source === 'offline' && <Chip className="mt-2">Trả lời thô theo quy tắc</Chip>}
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
