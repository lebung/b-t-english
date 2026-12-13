// Một hội thoại tutor: bong bóng tin, sửa lỗi nội dòng, từ mới, TTS, nhập giọng nói
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, BookmarkPlus, Lightbulb, ListChecks, Mic, PanelLeftOpen, Send, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { TutorStyle } from '@shared/types'
import { AiBadge, RecordButton, SaveWordButton, SpeakButton } from '@/components/learning'
import {
  Badge,
  Button,
  CharCount,
  cx,
  ErrorState,
  IconButton,
  LoadingBlock,
  Modal,
  NetLabel,
  OfflineNote,
  Select,
  Spinner,
  Textarea,
  useNet,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, ApiError, toApiError, useApi } from '@/lib/api'
import { transcribe, type Recording } from '@/lib/audio'
import { useApp } from '@/lib/store'
import type { TutorChatMessage, TutorCorrection, TutorNewWord } from '../../contract'
import { parseMarkdownLite, plainText } from '../lib/markdownLite'
import { CATEGORY_LABEL, MODE_LIST, MODES } from '../lib/modes'
import { MistakesPanel } from './MistakesPanel'
import { MODE_ICONS } from './modeIcons'
import { RichText } from './RichText'
import { scrollBehavior } from '@/lib/motion'

// Khung chat của một hội thoại
export function ChatView({
  id,
  noKey,
  onChanged,
  onOpenList,
}: {
  id: number
  noKey: boolean
  onChanged: () => void
  /** Mở ngăn kéo danh sách hội thoại (cửa sổ hẹp, khi cột danh sách bị ẩn) */
  onOpenList: () => void
}) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const location = useLocation()
  const net = useNet()
  const thread = useApi('tutor:get', { id }, [id])
  const [text, setText] = useState(() => (location.state as { draft?: string } | null)?.draft ?? '')
  const [viaVoice, setViaVoice] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [sendError, setSendError] = useState<ApiError | null>(null)
  const [showMic, setShowMic] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [mistakesOpen, setMistakesOpen] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const autoSent = useRef(false)

  const conv = thread.data?.conversation
  const messages = useMemo(() => thread.data?.messages ?? [], [thread.data])

  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: scrollBehavior() })
  }, [messages.length, pending])

  useEffect(() => {
    inputRef.current?.focus()
  }, [id])

  // Gửi tin của học viên
  const send = async (raw?: string) => {
    const message = (raw ?? text).trim()
    if (!message || pending || net.disabled) return
    setPending(message)
    setSendError(null)
    setText('')
    const voice = viaVoice
    setViaVoice(false)
    try {
      const res = await api('tutor:send', { conversationId: id, text: message, viaVoice: voice })
      thread.setData((prev) => ({
        conversation: res.conversation,
        messages: [...(prev?.messages ?? []), res.userMessage, res.assistantMessage],
      }))
      onChanged()
      void useApp.getState().refreshGame()
    } catch (err) {
      setSendError(toApiError(err))
      setText(message)
      setViaVoice(voice)
    } finally {
      setPending(null)
    }
  }

  // Câu đầu tiên gõ ở màn bắt đầu: gửi luôn một lần khi hội thoại đã tải xong, rồi xóa trạng thái điều hướng
  // để tải lại trang không gửi lặp
  useEffect(() => {
    const st = location.state as { draft?: string; autoSend?: boolean } | null
    if (autoSent.current || !st?.autoSend || !st.draft || !thread.data || noKey || net.disabled) return
    autoSent.current = true
    navigate(location.pathname, { replace: true, state: null })
    void send(st.draft)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.data, noKey, net.disabled])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  // Nhận bản ghi, phiên âm rồi gửi
  const onRecorded = async (rec: Recording) => {
    setTranscribing(true)
    try {
      const res = await transcribe(rec)
      const t = res.text.trim()
      if (t) {
        setText((prev) => (prev ? `${prev} ${t}` : t))
        setViaVoice(true)
        setShowMic(false)
      }
    } catch (err) {
      setSendError(toApiError(err))
    } finally {
      setTranscribing(false)
    }
  }

  // Đổi chế độ tutor của hội thoại
  const changeMode = async (mode: TutorStyle) => {
    try {
      const c = await api('tutor:setMode', { id, mode })
      thread.setData((prev) => (prev ? { ...prev, conversation: c } : (prev ?? null)))
      onChanged()
    } catch (err) {
      useApp.getState().toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  if (thread.loading && !thread.data)
    return (
      <div className="p-6">
        <LoadingBlock rows={4} />
      </div>
    )
  if (thread.error) return <ErrorState error={thread.error} onRetry={thread.reload} />
  if (!conv)
    return (
      <ErrorState
        error={L('This conversation no longer exists.', 'Cuộc hội thoại này không còn tồn tại.')}
        onRetry={() => navigate('/tutor')}
      />
    )

  const ModeIcon = MODE_ICONS[conv.mode]
  const mode = MODES[conv.mode]

  return (
    <div className="flex h-full min-h-0 flex-col rounded-card border border-line bg-surface" data-testid="tutor-chat">
      {/* Đầu khung chat giữ một dòng: tiêu đề co giãn, bộ chọn phong cách và "Lỗi của tôi" không xuống dòng */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-3" data-testid="tutor-chat-header">
        <IconButton
          label={L('Conversations', 'Danh sách hội thoại')}
          className="size-10 shrink-0 xl:hidden"
          onClick={onOpenList}
          data-testid="tutor-open-list"
        >
          <PanelLeftOpen className="size-5" />
        </IconButton>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-surface-3 text-muted">
          <ModeIcon className="size-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate font-display text-body-lg font-semibold" title={conv.title}>
            {conv.title}
          </div>
          <div className="truncate text-caption text-muted">{tx({ en: mode.en, vi: mode.vi })}</div>
        </div>
        <Select
          aria-label={L('Tutor mode', 'Chế độ gia sư')}
          value={conv.mode}
          onChange={(e) => void changeMode(e.target.value as TutorStyle)}
          className="h-9 w-44 shrink-0"
          data-testid="tutor-mode-select"
        >
          {MODE_LIST.map((m) => (
            <option key={m} value={m}>
              {tx({ en: MODES[m].en, vi: MODES[m].vi })}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          variant="ghost"
          className="shrink-0 whitespace-nowrap"
          icon={<ListChecks className="size-4" />}
          onClick={() => setMistakesOpen(true)}
          data-testid="tutor-mistakes"
        >
          {L('My mistakes', 'Lỗi của tôi')}
        </Button>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-5" aria-live="polite">
        {!messages.length && !pending && (
          <div className="mx-auto max-w-xl py-8 text-center">
            <Sparkles className="mx-auto mb-3 size-8 text-accent" />
            <div className="font-display text-body-lg font-semibold">
              {L('Say hello to your tutor', 'Chào gia sư của bạn')}
            </div>
            <p className="mt-1 text-body text-muted">{tx({ en: mode.descEn, vi: mode.descVi })}</p>
            <div className="mt-5 grid gap-2">
              {mode.starters.map((s) => (
                <button
                  key={s.text}
                  onClick={() => (noKey || net.disabled ? setText(s.text) : void send(s.text))}
                  className="rounded-card border border-line bg-surface-2 px-4 py-2.5 text-left text-body transition hover:border-accent"
                  data-testid="tutor-starter"
                >
                  <div className="font-medium">{s.text}</div>
                  <div className="text-caption text-faint">{s.vi}</div>
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <UserBubble key={m.id} m={m} />
          ) : (
            <TutorBubble key={m.id} m={m} conversationId={id} onAnswer={() => inputRef.current?.focus()} />
          ),
        )}
        {pending && (
          <>
            <UserBubble
              m={{
                id: -1,
                conversationId: id,
                role: 'user',
                content: pending,
                createdAt: new Date().toISOString(),
                corrections: [],
                newWords: [],
                followUpQuestion: '',
              }}
              pending
            />
            <TypingIndicator />
          </>
        )}
      </div>

      <div className="border-t border-line p-4">
        {!noKey && (
          <OfflineNote className="mb-3">
            {L(
              'The tutor needs the internet to answer. Your draft stays here and past conversations stay readable.',
              'Gia sư cần mạng để trả lời. Câu bạn đang viết vẫn giữ ở đây, các cuộc hội thoại cũ vẫn xem được.',
            )}
          </OfflineNote>
        )}
        {noKey && (
          <div className="mb-3">
            <ErrorState
              compact
              error={
                new ApiError({
                  code: 'ai_no_key',
                  hint: 'ai-settings',
                  message: L(
                    'The AI tutor needs an API key (Gemini or OpenAI). Your past conversations stay readable.',
                    'Gia sư AI cần API key (Gemini hoặc OpenAI). Bạn vẫn xem lại được các cuộc hội thoại cũ.',
                  ),
                })
              }
            />
          </div>
        )}
        {sendError && !noKey && (
          <div className="mb-3">
            <ErrorState compact error={sendError} onRetry={sendError.needsAiSettings ? undefined : () => void send()} />
          </div>
        )}
        <AnimatePresence>
          {showMic && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mb-3 overflow-hidden"
            >
              <div className="relative flex items-center justify-center rounded-card border border-line bg-surface-2 py-4">
                {transcribing ? (
                  <div className="flex items-center gap-2 text-body text-muted">
                    <Spinner /> {L('Transcribing…', 'Đang chuyển giọng nói thành chữ…')}
                  </div>
                ) : (
                  <RecordButton
                    onRecorded={(r) => void onRecorded(r)}
                    maxSeconds={60}
                    label={L('Speak your message', 'Nói tin nhắn của bạn')}
                  />
                )}
                <IconButton
                  label={L('Close', 'Đóng')}
                  className="absolute top-2 right-2"
                  onClick={() => setShowMic(false)}
                >
                  <X className="size-4" />
                </IconButton>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="flex items-end gap-2">
          <IconButton
            label={L('Voice input', 'Nhập bằng giọng nói')}
            onClick={() => setShowMic((v) => !v)}
            disabled={noKey || net.disabled}
            className={cx('size-10', showMic && 'bg-surface-2 text-accent')}
          >
            <Mic className="size-5" />
          </IconButton>
          <Textarea
            ref={inputRef}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (!e.target.value) setViaVoice(false)
            }}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={2000}
            placeholder={L(
              'Write in English… (Enter to send, Shift+Enter for a new line)',
              'Viết bằng tiếng Anh… (Enter để gửi, Shift+Enter xuống dòng)',
            )}
            className="max-h-40 min-h-10! flex-1 resize-none field-sizing-content"
            data-testid="tutor-input"
          />
          <Button
            variant="primary"
            onClick={() => void send()}
            disabled={!text.trim() || noKey || net.disabled}
            title={net.title}
            loading={!!pending}
            icon={<Send className="size-4" />}
            data-testid="tutor-send"
          >
            <NetLabel online={net.online}>{L('Send', 'Gửi')}</NetLabel>
          </Button>
        </div>
        <CharCount value={text} max={2000} className="mt-1" data-testid="tutor-char-count" />
        {viaVoice && (
          <div className="mt-1.5 text-caption text-faint">
            {L('From voice input – check it before sending.', 'Từ giọng nói – kiểm tra trước khi gửi.')}
          </div>
        )}
      </div>

      <Modal
        open={mistakesOpen}
        onClose={() => setMistakesOpen(false)}
        title={L('My recurring mistakes', 'Lỗi hay lặp lại của tôi')}
        wide
      >
        <MistakesPanel />
      </Modal>
    </div>
  )
}

// Bong bóng tin của học viên
function UserBubble({ m, pending }: { m: TutorChatMessage; pending?: boolean }) {
  const fmt = useFormat()
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-end"
      data-testid="tutor-msg-user"
    >
      <div
        className={cx(
          'max-w-[78%] rounded-card rounded-br-control bg-accent/15 px-4 py-2.5 text-body-lg leading-relaxed whitespace-pre-wrap',
          pending && 'opacity-60',
        )}
      >
        {m.content}
      </div>
      {m.corrections.length > 0 && <Corrections items={m.corrections} />}
      {!pending && <div className="mt-1 text-caption text-muted">{fmt.time(m.createdAt)}</div>}
    </motion.div>
  )
}

// Danh sách sửa lỗi gắn với tin
function Corrections({ items }: { items: TutorCorrection[] }) {
  const L = useL()
  const tx = useTx()
  return (
    <div
      className="mt-1.5 w-full max-w-[78%] space-y-1.5 rounded-card border border-warning/25 bg-warning/5 p-3 text-body"
      data-testid="tutor-corrections"
    >
      <div className="flex items-center gap-1.5 text-caption font-semibold text-warning">
        <Lightbulb className="size-3.5" />
        {L(`${items.length} correction${items.length > 1 ? 's' : ''}`, `${items.length} chỗ cần sửa`)}
      </div>
      {items.map((c, i) => (
        <div key={i}>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-danger line-through decoration-danger/60">{c.original}</span>
            <ArrowRight className="size-3.5 text-faint" />
            <span className="font-medium text-success">{c.correction}</span>
            <Badge tone="neutral" className="ml-1">
              {CATEGORY_LABEL[c.category] ? tx(CATEGORY_LABEL[c.category]!) : c.category}
            </Badge>
          </div>
          {c.explanationVi && <p className="mt-0.5 text-caption text-muted">{c.explanationVi}</p>}
        </div>
      ))}
    </div>
  )
}

// Bong bóng tin của tutor
function TutorBubble({
  m,
  conversationId,
  onAnswer,
}: {
  m: TutorChatMessage
  conversationId: number
  onAnswer: () => void
}) {
  const L = useL()
  const fmt = useFormat()
  const speakText = useMemo(() => plainText(parseMarkdownLite(m.content)), [m.content])
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-start"
      data-testid="tutor-msg-assistant"
    >
      <div className="max-w-[85%] rounded-card rounded-bl-control border border-line bg-surface-2 px-4 py-3 text-body-lg leading-relaxed">
        <RichText text={m.content} interactive sourceRef={`tutor:${conversationId}`} />
        {m.followUpQuestion && (
          <button
            onClick={onAnswer}
            className="mt-3 block w-full rounded-control bg-accent/10 px-3 py-2 text-left text-body text-accent transition hover:bg-accent/15"
          >
            {m.followUpQuestion}
          </button>
        )}
        {m.newWords.length > 0 && <NewWords words={m.newWords} conversationId={conversationId} />}
      </div>
      <div className="mt-1 flex items-center gap-1 text-caption text-muted">
        <SpeakButton text={speakText} label={L('Read aloud', 'Đọc to')} />
        <AiBadge estimated={false} />
        <span>{fmt.time(m.createdAt)}</span>
      </div>
    </motion.div>
  )
}

// Danh sách từ mới tutor gợi ý
function NewWords({ words, conversationId }: { words: TutorNewWord[]; conversationId: number }) {
  const L = useL()
  const [savingAll, setSavingAll] = useState(false)
  const [savedAll, setSavedAll] = useState(false)
  // Lưu tất cả từ mới vào sổ từ
  const saveAll = async () => {
    setSavingAll(true)
    try {
      for (const w of words)
        await api('vocab:save', {
          word: w.word,
          meaningVi: w.meaningVi,
          examples: w.example ? [w.example] : [],
          sourceModule: 'tutor',
          sourceRef: `tutor:${conversationId}`,
        })
      setSavedAll(true)
      useApp.getState().toast({ kind: 'success', title: L(`Saved ${words.length} words`, `Đã lưu ${words.length} từ`) })
      void useApp.getState().refreshGame()
    } catch (err) {
      useApp.getState().toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setSavingAll(false)
    }
  }
  return (
    <div className="mt-3 border-t border-line pt-3" data-testid="tutor-new-words">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-caption font-semibold text-muted">{L('New words', 'Từ mới')}</span>
        {words.length > 1 && (
          <Button
            size="sm"
            variant="ghost"
            loading={savingAll}
            disabled={savedAll}
            icon={<BookmarkPlus className="size-4" />}
            onClick={() => void saveAll()}
          >
            {savedAll ? L('All saved', 'Đã lưu hết') : L('Save all', 'Lưu tất cả')}
          </Button>
        )}
      </div>
      <ul className="space-y-1.5">
        {words.map((w) => (
          <li key={w.word} className="flex items-start gap-2">
            <SaveWordButton
              compact
              seed={{ word: w.word, meaningVi: w.meaningVi, example: w.example }}
              sourceModule="tutor"
              sourceRef={`tutor:${conversationId}`}
            />
            <div className="min-w-0 pt-1.5">
              <span className="font-semibold">{w.word}</span> <span className="text-muted">– {w.meaningVi}</span>
              {w.example && <div className="text-caption text-faint italic">{w.example}</div>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

// Hiệu ứng đang gõ
function TypingIndicator() {
  const L = useL()
  return (
    <div
      className="flex items-center gap-2"
      aria-label={L('Tutor is typing', 'Gia sư đang trả lời')}
      data-testid="tutor-typing"
    >
      <div className="flex gap-1 rounded-card rounded-bl-control border border-line bg-surface-2 px-4 py-3">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-2 rounded-full bg-muted"
            animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
            transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
          />
        ))}
      </div>
      <span className="text-caption text-faint">{L('Tutor is typing…', 'Gia sư đang trả lời…')}</span>
    </div>
  )
}
