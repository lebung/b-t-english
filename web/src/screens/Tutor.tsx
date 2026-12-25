import { MIC_TEXT } from '@shared/speakingRoom'
import { TUTOR_STYLE_ICON, TUTOR_TEXT, type TutorIconName } from '@shared/tutorRoom'
import {
  ArrowRight,
  BookmarkCheck,
  BookmarkPlus,
  Briefcase,
  ChevronDown,
  ClipboardCheck,
  Coffee,
  Gavel,
  ListChecks,
  MessageSquarePlus,
  Mic,
  Pencil,
  RotateCcw,
  Search,
  Send,
  Smile,
  Speech,
  SpellCheck,
  Square,
  Trash2,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Markdown } from '../components/Markdown'
import { ActionBar, Button, Chip, Input, Notice, Sheet, Spinner, cx } from '../components/ui'
import { useT, type MsgKey } from '../i18n'
import { aiErrorText, transcribe } from '../lib/ai'
import {
  conversations,
  deleteConversationRows,
  deleteMistakeRows,
  hasWord,
  importLocalChat,
  messagesByConversation,
  mistakes as mistakesOf,
  newConversationRows,
  saveWordRows,
  sendRows,
  updateConversationRow,
  type TutorConv,
  type TutorMsg,
} from '../lib/en-path/tutor'
import { CATEGORY_LABEL, DEFAULT_MODE, MODES, TUTOR_STYLES, type TutorStyle } from '../lib/en-path/tutorModes'
import { canSpeak, speak, stopSpeaking, useRecorder, useStopSpeechOnLeave } from '../lib/media'
import { askTutor, chatKey, loadChat, tutorErrorKind, type NewWord, type TutorErrorKind } from '../lib/tutor'
import { client, kv, useApp } from '../store'

const ERROR_KEY: Record<TutorErrorKind, MsgKey> = {
  not_deployed: 'tutor.notDeployed',
  no_ai: 'tutor.noAi',
  quota: 'tutor.quota',
  offline: 'tutor.offline',
  signed_out: 'err.not_signed_in',
  other: 'tutor.failed',
}

// Biểu tượng kiểu gia sư theo bảng chung "một biểu tượng – một nghĩa" (src/shared/tutorRoom.ts)
const ICONS: Record<TutorIconName, LucideIcon> = {
  Smile,
  Gavel,
  SpellCheck,
  Speech,
  Briefcase,
  ClipboardCheck,
  Coffee,
}
const styleIcon = (m: TutorStyle): LucideIcon => ICONS[TUTOR_STYLE_ICON[m]]

// Lỗi có thể gửi lại ngay (tin nhắn vẫn còn trong ô soạn); hết lượt và chưa đăng nhập thì không
const RETRY = new Set<TutorErrorKind>(['not_deployed', 'no_ai', 'offline', 'other'])

const activeKey = (userId: string) => `lq.tutor.active.${userId}`

// Ngày giờ ngắn kiểu Việt Nam
function when(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const now = new Date()
  return d.toDateString() === now.toDateString()
    ? d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

// Tin của người học, kèm các lỗi gia sư đã sửa
function UserBubble({ m, pending }: { m: Pick<TutorMsg, 'content' | 'corrections'>; pending?: boolean }) {
  const t = useT()
  return (
    <div className="flex flex-col items-end">
      <div
        className={cx(
          'max-w-[85%] whitespace-pre-wrap rounded-card bg-accent px-3.5 py-2.5 text-body text-accent-ink',
          pending && 'opacity-70',
        )}
      >
        {m.content}
      </div>
      {m.corrections.length > 0 && (
        <div className="mt-1.5 w-[85%] rounded-card border border-warning/40 bg-warning/10 px-3 py-2">
          <div className="mb-1 text-caption font-semibold text-muted">{t('tutor.corrections')}</div>
          <ul className="space-y-1.5 text-body">
            {m.corrections.map((c, i) => (
              <li key={i}>
                {c.original && <span className="text-danger line-through">{c.original}</span>}
                {c.original && ' → '}
                <span className="text-success">{c.corrected}</span>
                {c.category && (
                  <Chip className="ml-1.5 align-middle">{CATEGORY_LABEL[c.category]?.vi ?? c.category}</Chip>
                )}
                {c.explanation && <div className="text-caption text-faint">{c.explanation}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

// Từ mới gia sư gợi ý, lưu được vào sổ từ (có lịch ôn)
function NewWords({ words, sourceRef }: { words: NewWord[]; sourceRef: string }) {
  const t = useT()
  const cache = useApp((s) => s.cache)
  const save = (list: NewWord[]) => {
    const now = new Date()
    const rows = list.flatMap((w) => saveWordRows(useApp.getState().cache, w, sourceRef, now))
    useApp.getState().commit(rows)
  }
  const unsaved = words.filter((w) => !hasWord(cache, w.word))
  return (
    <div className="mt-2 border-t border-line pt-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-caption font-semibold text-muted">{t('tutor.newWords')}</span>
        {unsaved.length > 1 && (
          <button
            type="button"
            onClick={() => save(unsaved)}
            className="min-h-11 px-1 text-caption font-semibold text-accent"
          >
            Lưu tất cả
          </button>
        )}
      </div>
      <ul className="space-y-1">
        {words.map((w) => {
          const saved = hasWord(cache, w.word)
          return (
            <li key={w.word} className="flex items-start gap-1">
              <button
                type="button"
                disabled={saved}
                onClick={() => save([w])}
                aria-label={saved ? 'Đã lưu vào sổ từ' : `Lưu "${w.word}" vào sổ từ`}
                className={cx(
                  'inline-flex size-9 shrink-0 items-center justify-center rounded-control active:bg-surface-2',
                  saved ? 'text-success' : 'text-accent',
                )}
              >
                {saved ? <BookmarkCheck className="size-4" /> : <BookmarkPlus className="size-4" />}
              </button>
              <div className="min-w-0 pt-1.5 text-body">
                <b>{w.word}</b>
                {w.ipa && <span className="font-mono text-faint"> /{w.ipa.replace(/^\/|\/$/g, '')}/</span>}
                {w.meaning && <span className="text-muted"> – {w.meaning}</span>}
                {w.example && <div className="text-caption italic text-faint">{w.example}</div>}
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// Tin của gia sư: nội dung, mẹo phát âm, từ mới, nút đọc to
function TutorBubble({ m, sourceRef }: { m: TutorMsg; sourceRef: string }) {
  const [speaking, setSpeaking] = useState(false)
  return (
    <div className="flex justify-start">
      <div className="max-w-[90%] rounded-card border border-line bg-surface px-3.5 py-2.5 text-body">
        <Markdown text={m.content} />
        {m.tips.length > 0 && (
          <div className="mt-2 border-t border-line pt-2">
            <div className="mb-1 text-caption font-semibold text-muted">Mẹo phát âm</div>
            <ul className="list-disc space-y-0.5 pl-5 text-body">
              {m.tips.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        {m.newWords.length > 0 && <NewWords words={m.newWords} sourceRef={sourceRef} />}
        {canSpeak() && (
          <div className="-mb-1 mt-1 flex justify-end">
            <button
              type="button"
              aria-label={speaking ? 'Dừng đọc' : 'Đọc to'}
              onClick={() => {
                if (speaking) {
                  stopSpeaking()
                  setSpeaking(false)
                  return
                }
                setSpeaking(true)
                speak(m.content.replace(/[*_`#>]/g, ''), { onEnd: () => setSpeaking(false) })
              }}
              className={cx(
                'inline-flex size-11 items-center justify-center rounded-control active:bg-surface-2',
                speaking ? 'text-accent' : 'text-faint',
              )}
            >
              {speaking ? <Square className="size-4" /> : <Volume2 className="size-4" />}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// Chọn phong cách gia sư: danh sách gọn, mỗi kiểu một dòng (biểu tượng, tên, hợp với ai), kiểu đang dùng có dấu chọn
function ModeList({ value, onPick }: { value: TutorStyle; onPick: (m: TutorStyle) => void }) {
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-surface" role="radiogroup">
      {TUTOR_STYLES.map((m) => {
        const Icon = styleIcon(m)
        const on = m === value
        return (
          <li key={m}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(m)}
              data-testid={`tutor-style-${m}`}
              className={cx(
                'flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left active:bg-surface-2',
                on && 'bg-accent/10',
              )}
            >
              <Icon className={cx('size-5 shrink-0', on ? 'text-accent' : 'text-muted')} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{MODES[m].vi}</span>
                <span className="block text-caption text-muted">
                  {TUTOR_TEXT.vi.bestFor}: {MODES[m].bestFor.vi}
                </span>
              </span>
              {on && <span className="shrink-0 text-caption font-semibold text-accent">Đang dùng</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// Danh sách hội thoại: tìm, mở, đổi tên, xóa
function ConversationSheet({
  open,
  onClose,
  activeKey: current,
  onOpen,
  onNew,
}: {
  open: boolean
  onClose: () => void
  activeKey: string | null
  onOpen: (key: string) => void
  onNew: () => void
}) {
  const cache = useApp((s) => s.cache)
  const [query, setQuery] = useState('')
  const [renaming, setRenaming] = useState<TutorConv | null>(null)
  const [title, setTitle] = useState('')
  const [deleting, setDeleting] = useState<TutorConv | null>(null)
  const list = useMemo(() => conversations(cache, query), [cache, query])

  if (renaming)
    return (
      <Sheet open={open} onClose={() => setRenaming(null)} title="Đổi tên cuộc trò chuyện">
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            useApp.getState().commit(updateConversationRow(cache, renaming.key, { title }, new Date()))
            setRenaming(null)
          }}
        >
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} autoFocus />
          <div className="flex gap-2">
            <Button type="button" className="flex-1" onClick={() => setRenaming(null)}>
              Huỷ
            </Button>
            <Button type="submit" variant="primary" className="flex-1" disabled={!title.trim()}>
              Lưu
            </Button>
          </div>
        </form>
      </Sheet>
    )

  if (deleting)
    return (
      <Sheet open={open} onClose={() => setDeleting(null)} title="Xóa cuộc trò chuyện?">
        <p className="text-body text-muted">
          Xóa “{deleting.title}” cùng {deleting.messageCount} tin nhắn trên mọi thiết bị (cả máy tính). Không hoàn tác
          được.
        </p>
        <div className="mt-4 flex gap-2">
          <Button className="flex-1" onClick={() => setDeleting(null)}>
            Huỷ
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            onClick={() => {
              useApp.getState().commit(deleteConversationRows(cache, deleting.key, new Date()))
              setDeleting(null)
            }}
          >
            Xóa
          </Button>
        </div>
      </Sheet>
    )

  return (
    <Sheet open={open} onClose={onClose} title="Các cuộc trò chuyện">
      <Button
        variant="primary"
        className="mb-3 w-full"
        icon={<MessageSquarePlus className="size-4" />}
        onClick={() => {
          onNew()
          onClose()
        }}
      >
        Cuộc trò chuyện mới
      </Button>
      <label className="relative mb-3 block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo tên hoặc nội dung"
          className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-body-lg outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
        />
      </label>
      {list.length === 0 ? (
        <p className="py-6 text-center text-body text-muted">
          {query ? 'Không có cuộc trò chuyện nào khớp.' : 'Chưa có cuộc trò chuyện nào. Bắt đầu một cuộc mới nhé!'}
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {list.map((c) => (
            <li key={c.key} className={cx('flex items-center', c.key === current && 'bg-accent/10')}>
              <button
                type="button"
                onClick={() => {
                  onOpen(c.key)
                  onClose()
                }}
                className="min-h-14 min-w-0 flex-1 px-3 py-2 text-left active:bg-surface-2"
              >
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-semibold">{c.title}</span>
                  <span className="shrink-0 font-mono text-caption text-faint">{when(c.updatedAt)}</span>
                </div>
                <div className="truncate text-caption text-muted">
                  {MODES[c.mode].vi} · {c.messageCount} tin{c.lastMessage ? ` · ${c.lastMessage}` : ''}
                </div>
              </button>
              <button
                type="button"
                aria-label={`Đổi tên ${c.title}`}
                onClick={() => {
                  setTitle(c.title)
                  setRenaming(c)
                }}
                className="inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-2"
              >
                <Pencil className="size-4" />
              </button>
              <button
                type="button"
                aria-label={`Xóa ${c.title}`}
                onClick={() => setDeleting(c)}
                className="inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-2"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

// Bộ nhớ lỗi hay gặp (dùng chung với máy tính), có xóa
function MistakesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cache = useApp((s) => s.cache)
  const items = useMemo(() => mistakesOf(cache).slice(0, 50), [cache])
  return (
    <Sheet open={open} onClose={onClose} title={TUTOR_TEXT.vi.mistakesTitle}>
      {items.length === 0 ? (
        <p className="py-6 text-center text-body text-muted">
          Chưa có lỗi lặp lại. Khi gia sư sửa lỗi, lỗi sẽ được ghi nhớ ở đây để mọi bài học AI giúp bạn khắc phục.
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((m) => (
            <li key={m.key} className="flex items-start gap-3 rounded-card border border-line bg-surface-2 p-3">
              <div
                className="flex size-8 shrink-0 items-center justify-center rounded-control bg-warning/15 text-body font-bold text-warning"
                aria-label={`Gặp ${m.count} lần`}
              >
                ×{m.count}
              </div>
              <div className="min-w-0 flex-1 text-body">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip>{CATEGORY_LABEL[m.category]?.vi ?? m.category}</Chip>
                  <span className="font-medium">{m.pattern}</span>
                </div>
                {(m.example || m.correction) && (
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-muted">
                    {m.example && <span className="text-danger line-through">{m.example}</span>}
                    {m.example && m.correction && <ArrowRight className="size-3.5" />}
                    {m.correction && <span className="text-success">{m.correction}</span>}
                  </div>
                )}
                {m.lastSeenAt && <div className="mt-1 text-caption text-faint">Gặp lần cuối {when(m.lastSeenAt)}</div>}
              </div>
              <button
                type="button"
                aria-label="Xóa lỗi này"
                onClick={() => useApp.getState().commit(deleteMistakeRows(cache, m.key, new Date()))}
                className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-3"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}

// Màn chat với gia sư AI: nhiều cuộc trò chuyện đồng bộ với máy tính
export function Tutor() {
  const t = useT()
  const userId = useApp((s) => s.userId) ?? ''
  const online = useApp((s) => s.online)
  const cache = useApp((s) => s.cache)
  const [active, setActiveState] = useState<string | null>(() => kv.get(activeKey(userId)))
  const [draftMode, setDraftMode] = useState<TutorStyle>(DEFAULT_MODE)
  const [text, setText] = useState('')
  const [viaVoice, setViaVoice] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<TutorErrorKind | null>(null)
  const [voiceError, setVoiceError] = useState('')
  const [transcribing, setTranscribing] = useState(false)
  const [sheet, setSheet] = useState<'list' | 'mode' | 'mistakes' | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const recorder = useRecorder(60_000)
  useStopSpeechOnLeave()

  const setActive = (key: string | null) => {
    setActiveState(key)
    if (key) kv.set(activeKey(userId), key)
    else kv.remove(activeKey(userId))
  }

  // Chat cũ chỉ lưu trên máy: chuyển một lần thành cuộc trò chuyện đồng bộ
  useEffect(() => {
    if (!cache || !userId) return
    const old = loadChat(kv, userId)
    if (!old.length) return
    const res = importLocalChat(old, new Date())
    kv.remove(chatKey(userId))
    if (!res) return
    useApp.getState().commit(res.rows)
    setActive(res.key)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!cache, userId])

  const convs = useMemo(() => conversations(cache), [cache])
  const conv = convs.find((c) => c.key === active) ?? null
  const messages = useMemo(() => (conv ? (messagesByConversation(cache).get(conv.key) ?? []) : []), [cache, conv])
  const mode = conv?.mode ?? draftMode

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, pending, conv?.key])

  // Gửi tin: gọi gia sư trước, xong mới ghi cả lượt (lỗi không để lại lượt dở)
  const send = async (raw?: string) => {
    const message = (raw ?? text).trim()
    if (!message || pending) return
    const voice = viaVoice
    setPending(message)
    setText('')
    setViaVoice(false)
    setError(null)
    try {
      const reply = await askTutor(client, message, messages, { style: mode })
      const now = new Date()
      let key = conv?.key ?? null
      if (!key) {
        const created = newConversationRows(mode, now)
        key = created.key
        useApp.getState().commit(created.rows)
      }
      useApp
        .getState()
        .commit(sendRows(useApp.getState().cache, { conversationKey: key, message, reply, viaVoice: voice }, now))
      setActive(key)
    } catch (e) {
      setError(tutorErrorKind(e))
      // Chi tiết kỹ thuật chỉ ghi vào console, người học đọc câu thường (p-shell-core-18)
      console.warn('[tutor]', e instanceof Error ? e.message : e)
      setText(message)
      setViaVoice(voice)
    } finally {
      setPending(null)
    }
  }

  // Bấm mic: bắt đầu ghi; bấm lần nữa: dừng, chuyển thành chữ và thêm vào ô nhập
  const toggleMic = async () => {
    setVoiceError('')
    if (!recorder.recording) {
      const ok = await recorder.start()
      if (!ok) setVoiceError(MIC_TEXT.vi.denied)
      return
    }
    const rec = await recorder.stop()
    if (!rec) return
    setTranscribing(true)
    try {
      const said = await transcribe(client, rec.blob)
      if (said) {
        setText((prev) => (prev ? `${prev} ${said}` : said))
        setViaVoice(true)
      } else setVoiceError('Không nghe rõ, bạn thử nói lại nhé.')
    } catch (e) {
      setVoiceError(aiErrorText(e))
    } finally {
      setTranscribing(false)
    }
  }

  const changeMode = (m: TutorStyle) => {
    if (conv) useApp.getState().commit(updateConversationRow(cache, conv.key, { mode: m }, new Date()))
    else setDraftMode(m)
    setSheet(null)
  }

  const startNew = () => {
    setActive(null)
    setText('')
    setError(null)
  }

  const info = MODES[mode]
  const ModeIcon = styleIcon(mode)
  const mistakeCount = useMemo(() => mistakesOf(cache).length, [cache])
  const sourceRef = conv ? `tutor:${conv.key}` : 'tutor'

  return (
    <div className="flex min-h-full flex-col">
      <div className="-mx-4 -mt-3 mb-3 flex items-center gap-1 border-b border-line bg-bg px-2 py-1">
        <button
          type="button"
          onClick={() => setSheet('list')}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1 rounded-control px-2 text-left active:bg-surface-2"
          aria-label="Các cuộc trò chuyện"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-semibold">{conv ? conv.title : 'Cuộc trò chuyện mới'}</span>
            <span className="block truncate text-caption text-muted">
              {convs.length} cuộc trò chuyện · đồng bộ với máy tính
            </span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-faint" />
        </button>
        <button
          type="button"
          onClick={startNew}
          aria-label="Cuộc trò chuyện mới"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
        >
          <MessageSquarePlus className="size-5" />
        </button>
      </div>

      {/* Hàng chọn gọn: phong cách gia sư (mở danh sách) và "Lỗi của tôi (n)" có nhãn chữ (p-shell-core-18) */}
      <div className="mb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSheet('mode')}
          data-testid="tutor-style"
          aria-label={`${TUTOR_TEXT.vi.styleTitle}: ${info.vi}`}
          className="flex min-h-11 min-w-0 items-center gap-2 rounded-full border border-line bg-surface px-3 text-body active:bg-surface-2"
        >
          <ModeIcon className="size-4 shrink-0 text-accent" aria-hidden />
          <span className="truncate">{info.vi}</span>
          <ChevronDown className="size-4 shrink-0 text-faint" />
        </button>
        <button
          type="button"
          onClick={() => setSheet('mistakes')}
          data-testid="tutor-mistakes"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 text-body active:bg-surface-2"
        >
          <ListChecks className="size-4 shrink-0 text-muted" aria-hidden />
          {/* Dưới 360px chỉ còn biểu tượng và số (nhãn cho trình đọc màn hình) để chip gia sư đủ tên */}
          <span className="max-[359px]:sr-only">{TUTOR_TEXT.vi.mistakes}</span>
          {mistakeCount > 0 && <span className="tabular-nums"> ({mistakeCount})</span>}
        </button>
      </div>

      <div className="flex-1 space-y-3" aria-live="polite">
        {!messages.length && !pending && (
          <div className="py-2 text-center">
            <p className="text-body text-muted">{info.descVi}</p>
            <p className="mt-1 text-caption text-faint">Bấm một câu để bắt đầu, hoặc tự viết bên dưới.</p>
            <div className="mt-3 grid gap-2">
              {info.starters.map((s) => (
                <button
                  key={s.text}
                  type="button"
                  disabled={!online}
                  onClick={() => void send(s.text)}
                  className="rounded-card border border-line bg-surface px-3 py-2.5 text-left text-body active:bg-surface-2 disabled:opacity-60"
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
            <UserBubble key={m.key} m={m} />
          ) : (
            <TutorBubble key={m.key} m={m} sourceRef={sourceRef} />
          ),
        )}
        {pending && (
          <>
            <UserBubble m={{ content: pending, corrections: [] }} pending />
            <div className="flex gap-1 px-2 py-1" aria-label="Gia sư đang trả lời">
              <span className="size-2 animate-bounce rounded-full bg-faint" />
              <span className="size-2 animate-bounce rounded-full bg-faint [animation-delay:120ms]" />
              <span className="size-2 animate-bounce rounded-full bg-faint [animation-delay:240ms]" />
            </div>
          </>
        )}
        {error && (
          <div data-testid="tutor-error">
            <Notice tone={error === 'not_deployed' || error === 'no_ai' ? 'info' : 'warning'}>
              <p>{t(ERROR_KEY[error])}</p>
              {RETRY.has(error) && (
                <Button
                  className="mt-2"
                  icon={<RotateCcw className="size-4" />}
                  disabled={!online || !text.trim() || !!pending}
                  onClick={() => void send()}
                >
                  {TUTOR_TEXT.vi.retry}
                </Button>
              )}
            </Notice>
          </div>
        )}
        {!online && !error && <Notice tone="warning">{t('tutor.offline')}</Notice>}
        <div ref={endRef} />
      </div>

      <ActionBar className="block">
        {(recorder.recording || transcribing || voiceError) && (
          <div className="mb-2 flex items-center gap-2 rounded-card border border-line bg-surface-2 px-3 py-2 text-body">
            {transcribing ? (
              <>
                <Spinner /> Đang chuyển giọng nói thành chữ…
              </>
            ) : recorder.recording ? (
              <>
                <span className="size-2.5 animate-pulse rounded-full bg-danger" />
                Đang ghi âm {Math.floor(recorder.elapsed / 1000)}s · bấm ô vuông để dừng
              </>
            ) : (
              <span className="text-warning">{voiceError}</span>
            )}
          </div>
        )}
        {viaVoice && !recorder.recording && (
          <div className="mb-1 px-1 text-caption text-faint">Từ giọng nói – kiểm tra trước khi gửi.</div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <button
            type="button"
            onClick={() => void toggleMic()}
            disabled={transcribing || !!pending || recorder.state === 'unsupported'}
            aria-label={recorder.recording ? 'Dừng ghi âm' : 'Nói tin nhắn'}
            className={cx(
              'inline-flex size-11 shrink-0 items-center justify-center rounded-control border border-line active:bg-surface-2 disabled:opacity-50',
              recorder.recording ? 'bg-danger/15 text-danger' : 'bg-surface-2 text-muted',
            )}
          >
            {recorder.recording ? <Square className="size-4" /> : <Mic className="size-5" />}
          </button>
          <textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (!e.target.value) setViaVoice(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={t('tutor.placeholder')}
            aria-label={t('tutor.inputLabel')}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-control border border-line border-b-line-control bg-surface-2 px-3 py-2.5 text-body-lg outline-none placeholder:text-body placeholder:text-faint focus:border-b-2 focus:border-b-accent"
          />
          <Button
            type="submit"
            variant="primary"
            className="w-11 shrink-0 px-0"
            loading={!!pending}
            disabled={!text.trim() || !online}
            aria-label={t('tutor.send')}
          >
            {!pending && <Send className="size-4" />}
          </Button>
        </form>
        {text.length > 1500 && (
          <div className="mt-1 px-1 text-right font-mono text-caption text-faint">{text.length}/2000</div>
        )}
      </ActionBar>

      <ConversationSheet
        open={sheet === 'list'}
        onClose={() => setSheet(null)}
        activeKey={conv?.key ?? null}
        onOpen={(k) => {
          setActive(k)
          setError(null)
        }}
        onNew={startNew}
      />
      <Sheet open={sheet === 'mode'} onClose={() => setSheet(null)} title={TUTOR_TEXT.vi.styleTitle}>
        <ModeList value={mode} onPick={changeMode} />
        <p className="mt-3 px-1 text-caption text-faint">
          Phong cách được lưu cùng cuộc trò chuyện và đồng bộ với máy tính. Gia sư trên điện thoại hiện trả lời theo
          phong cách chung; phong cách có hiệu lực đầy đủ khi chat trên máy tính.
        </p>
      </Sheet>
      <MistakesSheet open={sheet === 'mistakes'} onClose={() => setSheet(null)} />
    </div>
  )
}
