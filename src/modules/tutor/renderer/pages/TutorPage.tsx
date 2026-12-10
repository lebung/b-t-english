// Trang AI Tutor: danh sách hội thoại (tìm, đổi tên, xóa) và chat, hoặc chọn chế độ
import { ListChecks, MessagesSquare, PanelLeftOpen, Pencil, Plus, Search, Trash } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import type { TutorStyle } from '@shared/types'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  ErrorState,
  Field,
  IconButton,
  Input,
  Modal,
  OfflineNote,
  PageHeader,
  Section,
  Skeleton,
  Textarea,
  cx,
  useNet,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, ApiError, toApiError, useApi, type Query } from '@/lib/api'
import { useSafeNavigate } from '@/lib/navigation'
import { useApp } from '@/lib/store'
import type { TutorConversationView } from '../../contract'
import { ChatView } from '../components/ChatView'
import { MistakesPanel } from '../components/MistakesPanel'
import { MODE_ICONS } from '../components/modeIcons'
import { MODE_LIST, MODES } from '../lib/modes'

// Trang tutor: danh sách hội thoại và khung chat. Cửa sổ dưới 1280 (vùng nội dung dưới khoảng 1000px) thì danh sách
// hội thoại thu vào ngăn kéo mở bằng nút, để khung chat và màn bắt đầu có đủ chỗ (d-en-productive-11)
export default function TutorPage() {
  const L = useL()
  const params = useParams()
  const navigate = useNavigate()
  const id = params.id && /^\d+$/.test(params.id) ? Number(params.id) : null
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250)
    return () => clearTimeout(t)
  }, [query])
  const list = useApi('tutor:list', debounced ? { query: debounced } : undefined, [debounced])
  const config = useApi('ai:config', undefined)
  const noKey = !!config.data && !config.data.activeProvider

  const [renaming, setRenaming] = useState<TutorConversationView | null>(null)
  const [deleting, setDeleting] = useState<TutorConversationView | null>(null)
  const [drawer, setDrawer] = useState(false)

  // Xóa hội thoại sau khi xác nhận
  const doDelete = async () => {
    if (!deleting) return
    const target = deleting
    setDeleting(null)
    try {
      await api('tutor:delete', { id: target.id })
      list.setData((prev) => (prev ?? []).filter((c) => c.id !== target.id))
      if (id === target.id) navigate('/tutor')
    } catch (err) {
      useApp.getState().toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  // "Mới": về màn bắt đầu và đặt con trỏ vào ô câu đầu tiên (kể cả khi đang ở sẵn màn đó)
  const startNew = () => {
    setDrawer(false)
    navigate('/tutor', { state: { fresh: Date.now() } })
  }

  const listProps = {
    list,
    query,
    setQuery,
    debounced,
    activeId: id,
    onNew: startNew,
    onOpen: (c: TutorConversationView) => {
      setDrawer(false)
      navigate(`/tutor/${c.id}`)
    },
    onRename: (c: TutorConversationView) => setRenaming(c),
    onDelete: (c: TutorConversationView) => setDeleting(c),
  }
  const count = list.data?.length ?? 0

  return (
    <div data-testid="page-tutor" className="flex items-start gap-4">
      <aside className="sticky top-0 hidden h-[calc(100vh-8rem)] min-h-[540px] w-72 shrink-0 flex-col rounded-card border border-line bg-surface xl:flex">
        <ConversationList {...listProps} />
      </aside>

      <section className={cx('flex min-w-0 flex-1 flex-col', id !== null && 'h-[calc(100vh-8rem)] min-h-[540px]')}>
        {id ? (
          <ChatView
            key={id}
            id={id}
            noKey={noKey}
            onChanged={() => void list.reload()}
            onOpenList={() => setDrawer(true)}
          />
        ) : (
          <TutorHome
            noKey={noKey}
            defaultMode={config.data?.tutorStyle ?? 'friendly'}
            onCreated={() => void list.reload()}
            conversationCount={count}
            onOpenList={() => setDrawer(true)}
          />
        )}
      </section>

      <Modal open={drawer} onClose={() => setDrawer(false)} title={L('Conversations', 'Cuộc hội thoại')}>
        <div className="-mx-6 -mb-6 flex h-[60vh] flex-col border-t border-line" data-testid="tutor-list-drawer">
          <ConversationList {...listProps} inDrawer />
        </div>
      </Modal>

      <RenameDialog
        conv={renaming}
        onClose={() => setRenaming(null)}
        onSaved={(title) => {
          const target = renaming
          setRenaming(null)
          if (target) list.setData((prev) => (prev ?? []).map((c) => (c.id === target.id ? { ...c, title } : c)))
        }}
      />
      <ConfirmDialog
        open={!!deleting}
        danger
        title={L('Delete conversation?', 'Xóa cuộc hội thoại?')}
        body={L(
          `“${deleting?.title ?? ''}” and all its messages will be deleted. Saved words and your mistake memory are kept.`,
          `“${deleting?.title ?? ''}” và toàn bộ tin nhắn sẽ bị xóa. Từ đã lưu và lỗi đã ghi nhớ vẫn được giữ.`,
        )}
        confirmLabel={L('Delete', 'Xóa')}
        onConfirm={() => void doDelete()}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

// Danh sách hội thoại: nút Mới, ô tìm và các hội thoại (ở cột trái hoặc trong ngăn kéo)
function ConversationList({
  list,
  query,
  setQuery,
  debounced,
  activeId,
  onNew,
  onOpen,
  onRename,
  onDelete,
  inDrawer,
}: {
  list: Query<TutorConversationView[]>
  query: string
  setQuery: (q: string) => void
  debounced: string
  activeId: number | null
  onNew: () => void
  onOpen: (c: TutorConversationView) => void
  onRename: (c: TutorConversationView) => void
  onDelete: (c: TutorConversationView) => void
  inDrawer?: boolean
}) {
  const L = useL()
  return (
    <>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        {inDrawer ? (
          <span className="text-body text-muted">
            {L('Open a conversation or start a new one.', 'Mở lại một cuộc hội thoại hoặc bắt đầu cuộc mới.')}
          </span>
        ) : (
          <div className="flex items-center gap-2 font-display font-semibold">
            <MessagesSquare className="size-5 text-accent" />
            {L('AI Tutor', 'Gia sư AI')}
          </div>
        )}
        <Button
          size="sm"
          variant="secondary"
          icon={<Plus className="size-4" />}
          onClick={onNew}
          data-testid={inDrawer ? 'tutor-new-drawer' : 'tutor-new'}
        >
          {L('New', 'Mới')}
        </Button>
      </div>
      <div className="relative px-3 pt-3">
        <Search className="pointer-events-none absolute top-1/2 left-6 mt-1.5 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={L('Search conversations…', 'Tìm cuộc hội thoại…')}
          className="h-9 pl-9"
          aria-label={L('Search conversations', 'Tìm cuộc hội thoại')}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {list.loading && !list.data ? (
          <div className="space-y-2 p-1">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : list.error ? (
          <ErrorState compact error={list.error} onRetry={list.reload} />
        ) : !list.data?.length ? (
          <p className="px-3 py-6 text-center text-body text-muted">
            {debounced
              ? L('No conversation matches.', 'Không có cuộc hội thoại phù hợp.')
              : L('No conversations yet.', 'Chưa có cuộc hội thoại nào.')}
          </p>
        ) : (
          <ul className="space-y-1">
            {list.data.map((c) => (
              <ConversationItem
                key={c.id}
                c={c}
                active={c.id === activeId}
                onOpen={() => onOpen(c)}
                onRename={() => onRename(c)}
                onDelete={() => onDelete(c)}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

// Một hội thoại trong danh sách bên trái
function ConversationItem({
  c,
  active,
  onOpen,
  onRename,
  onDelete,
}: {
  c: TutorConversationView
  active: boolean
  onOpen: () => void
  onRename: () => void
  onDelete: () => void
}) {
  const L = useL()
  const fmt = useFormat()
  const Icon = MODE_ICONS[c.mode]
  return (
    <li>
      <div
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => e.key === 'Enter' && onOpen()}
        className={cx(
          'group flex cursor-pointer items-start gap-2.5 rounded-card px-2.5 py-2 transition',
          active ? 'bg-surface-3' : 'hover:bg-surface-2',
        )}
        data-testid="tutor-conversation"
      >
        <Icon className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="truncate text-body font-medium">{c.title}</div>
          <div className="truncate text-caption text-faint">
            {c.match || c.lastMessage || L('No messages yet', 'Chưa có tin nhắn')}
          </div>
          <div className="text-caption text-faint">{fmt.relative(c.updatedAt)}</div>
        </div>
        <div className="flex opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          <IconButton
            label={L('Rename', 'Đổi tên')}
            className="size-7"
            onClick={(e) => {
              e.stopPropagation()
              onRename()
            }}
          >
            <Pencil className="size-3.5" />
          </IconButton>
          <IconButton
            label={L('Delete', 'Xóa')}
            className="size-7 hover:text-danger"
            onClick={(e) => {
              e.stopPropagation()
              onDelete()
            }}
          >
            <Trash className="size-3.5" />
          </IconButton>
        </div>
      </div>
    </li>
  )
}

// Hộp thoại đổi tên hội thoại
function RenameDialog({
  conv,
  onClose,
  onSaved,
}: {
  conv: TutorConversationView | null
  onClose: () => void
  onSaved: (title: string) => void
}) {
  const L = useL()
  const [title, setTitle] = useState('')
  const [saving, setSaving] = useState(false)
  useEffect(() => setTitle(conv?.title ?? ''), [conv])
  // Lưu tên mới
  const save = async () => {
    if (!conv || !title.trim() || saving) return
    setSaving(true)
    try {
      const res = await api('tutor:rename', { id: conv.id, title: title.trim() })
      onSaved(res.title)
    } catch (err) {
      useApp.getState().toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal
      open={!!conv}
      onClose={onClose}
      title={L('Rename conversation', 'Đổi tên cuộc hội thoại')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {L('Cancel', 'Hủy')}
          </Button>
          <Button variant="primary" loading={saving} disabled={!title.trim()} onClick={() => void save()}>
            {L('Save', 'Lưu')}
          </Button>
        </>
      }
    >
      <Field label={L('Title', 'Tiêu đề')}>
        <Input
          value={title}
          maxLength={80}
          autoFocus
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void save()}
        />
      </Field>
    </Modal>
  )
}

// Màn bắt đầu khi chưa mở hội thoại (d-en-productive-05): hàng hành động ở đầu (ô câu đầu tiên, nút chính
// "Bắt đầu trò chuyện", câu mở đầu), phong cách gia sư là danh sách gọn mỗi kiểu một dòng, đã chọn sẵn mặc định;
// "Lỗi hay lặp lại của tôi" mở hộp thoại như trong khung chat
function TutorHome({
  noKey,
  defaultMode,
  onCreated,
  conversationCount,
  onOpenList,
}: {
  noKey: boolean
  defaultMode: TutorStyle
  onCreated: () => void
  conversationCount: number
  onOpenList: () => void
}) {
  const L = useL()
  const tx = useTx()
  const net = useNet()
  const location = useLocation()
  const navigate = useSafeNavigate()
  const [mode, setMode] = useState<TutorStyle>(defaultMode)
  const [first, setFirst] = useState('')
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [mistakesOpen, setMistakesOpen] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setMode(defaultMode), [defaultMode])
  // Vào màn (hoặc bấm "Mới" khi đang ở đây) thì con trỏ nằm sẵn ở ô câu đầu tiên
  useEffect(() => {
    inputRef.current?.focus()
  }, [location.key])

  // Tạo hội thoại ở chế độ đã chọn; có câu đầu tiên thì gửi luôn khi gửi được (có key, có mạng),
  // không thì để sẵn câu trong ô soạn tin
  const start = async (draft?: string) => {
    if (creating) return
    const text = draft?.trim() ?? ''
    setCreating(true)
    setError(null)
    try {
      const conv = await api('tutor:create', { mode })
      onCreated()
      navigate(`/tutor/${conv.id}`, {
        state: text ? { draft: text, autoSend: !noKey && !net.disabled } : undefined,
      })
    } catch (err) {
      setError(toApiError(err))
    } finally {
      setCreating(false)
    }
  }

  const info = MODES[mode]
  const InfoIcon = MODE_ICONS[mode]
  return (
    <div data-testid="tutor-home">
      <PageHeader
        title={L('AI tutor', 'Gia sư AI')}
        subtitle={L(
          'Chat in English. Every message gets a natural reply, corrections with Vietnamese explanations and useful new words.',
          'Trò chuyện bằng tiếng Anh. Mỗi tin nhắn đều được trả lời tự nhiên, sửa lỗi kèm giải thích tiếng Việt và gợi ý từ mới.',
        )}
        actions={
          <>
            <Button
              variant="secondary"
              className="xl:hidden"
              icon={<PanelLeftOpen className="size-4" />}
              onClick={onOpenList}
              data-testid="tutor-open-list"
            >
              {L(`Conversations (${conversationCount})`, `Cuộc hội thoại (${conversationCount})`)}
            </Button>
            <Button
              variant="secondary"
              icon={<ListChecks className="size-4" />}
              onClick={() => setMistakesOpen(true)}
              data-testid="tutor-mistakes"
            >
              {L('My mistakes', 'Lỗi của tôi')}
            </Button>
          </>
        }
      />
      {!noKey && (
        <OfflineNote className="mb-4">
          {L(
            'The tutor needs the internet to answer. You can still read past conversations.',
            'Gia sư cần mạng để trả lời. Bạn vẫn xem lại được các cuộc hội thoại cũ.',
          )}
        </OfflineNote>
      )}
      {noKey && (
        <div className="mb-4">
          <ErrorState
            compact
            error={
              new ApiError({
                code: 'ai_no_key',
                hint: 'ai-settings',
                message: L(
                  'The AI tutor needs a Gemini or OpenAI API key. Add one in AI Settings – you can still read your past conversations.',
                  'Gia sư AI cần API key Gemini hoặc OpenAI. Thêm key trong Cài đặt AI – bạn vẫn xem lại được các cuộc hội thoại cũ.',
                ),
              })
            }
          />
        </div>
      )}
      {error && (
        <div className="mb-4">
          <ErrorState error={error} compact onRetry={() => void start(first)} />
        </div>
      )}

      <Card className="mb-8" data-testid="tutor-start-card">
        <div className="mb-2 flex items-center gap-2 text-body text-muted">
          <InfoIcon className="size-4 text-accent" aria-hidden />
          <span>
            {L('Style:', 'Phong cách:')}{' '}
            <span className="font-medium text-text">{tx({ en: info.en, vi: info.vi })}</span>
          </span>
        </div>
        <Textarea
          ref={inputRef}
          value={first}
          onChange={(e) => setFirst(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void start(first)
            }
          }}
          rows={2}
          maxLength={2000}
          placeholder={L(
            'Write your first sentence in English… (optional)',
            'Viết câu đầu tiên bằng tiếng Anh… (có thể để trống)',
          )}
          aria-label={L('First message', 'Câu đầu tiên')}
          className="max-h-40 min-h-20! resize-none text-body-lg field-sizing-content"
          data-testid="tutor-first-message"
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="lg"
            loading={creating}
            icon={<Plus className="size-5" />}
            onClick={() => void start(first)}
            data-testid="tutor-start"
          >
            {L('Start a conversation', 'Bắt đầu trò chuyện')}
          </Button>
          <span className="text-body text-muted">{L('or start with:', 'hoặc mở đầu bằng:')}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {info.starters.map((s) => (
            <button
              key={s.text}
              type="button"
              title={s.vi}
              onClick={() => void start(s.text)}
              disabled={creating}
              className="min-h-8 rounded-full border border-line bg-surface-2 px-3 py-1.5 text-left text-body transition-colors hover:border-accent disabled:opacity-50"
              data-testid="tutor-home-starter"
            >
              {s.text}
            </button>
          ))}
        </div>
      </Card>

      <Section title={L('Tutor style', 'Phong cách gia sư')}>
        <div className="@container">
          <div
            className="grid gap-2 @xl:grid-cols-2"
            role="radiogroup"
            aria-label={L('Tutor style', 'Phong cách gia sư')}
          >
            {MODE_LIST.map((m) => {
              const Icon = MODE_ICONS[m]
              const mi = MODES[m]
              const selected = m === mode
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMode(m)}
                  data-testid={`tutor-mode-${m}`}
                  className={cx(
                    'flex items-center gap-3 rounded-card border px-3 py-2.5 text-left transition-colors',
                    selected
                      ? 'border-accent bg-accent/10 shadow-[0_0_0_1px_var(--accent)]'
                      : 'border-line bg-surface hover:border-line-strong hover:bg-surface-2',
                  )}
                >
                  <span
                    className={cx(
                      'flex size-8 shrink-0 items-center justify-center rounded-control',
                      selected ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{tx({ en: mi.en, vi: mi.vi })}</span>
                    <span className="block text-caption text-muted">
                      {L('Good for: ', 'Phù hợp: ')}
                      {tx(mi.bestFor)}
                    </span>
                  </span>
                  {m === defaultMode && (
                    <Badge tone="neutral" className="shrink-0 whitespace-nowrap">
                      {L('Default', 'Mặc định')}
                    </Badge>
                  )}
                </button>
              )
            })}
          </div>
        </div>
        <p className="mt-3 text-body text-muted" data-testid="tutor-mode-desc">
          {tx({ en: info.descEn, vi: info.descVi })}
        </p>
      </Section>
      <p className="text-caption text-muted">
        {L(
          'Tip: click any word in a tutor reply to look it up and save it to your word bank.',
          'Mẹo: bấm vào bất kỳ từ nào trong câu trả lời của gia sư để tra nghĩa và lưu vào kho từ.',
        )}
      </p>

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
