// Cửa vào Writing Workshop: chọn đề, hoặc trình soạn khi URL có `?prompt=<id>` / `?free=1`.
// Bộ chọn đề theo khuôn thư viện (PLAN UX 4.5): Gợi ý theo trình độ viết → thông báo AI → bộ lọc → thẻ đề
import { History, PenLine, Play, Search, Settings2, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr, type WritingPrompt } from '@shared/content'
import { ContinueCard, LibraryCard, LibraryHeader, aboveLevel, continueLabel } from '@/components/learning'
import { Button, Card, EmptyState, ErrorState, Input, LoadingBlock, NotFoundState, Select } from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi, type Query } from '@/lib/api'
import { useLang } from '@/lib/store'
import type { WritingCatalog, WritingPromptInfo } from '../../contract'
import { Editor } from '../components/Editor'
import { TASK_META, TASK_TYPES } from '../components/shared'

// Chọn hiện trình soạn hay bộ chọn đề
export default function WritingPage() {
  const [params] = useSearchParams()
  const promptId = params.get('prompt')
  const free = params.get('free') === '1'
  const catalog = useApi('writing:catalog', undefined)
  const L = useL()

  if (promptId || free) {
    if (catalog.error)
      return (
        <div data-testid="page-writing">
          <ErrorState error={catalog.error} onRetry={catalog.reload} />
        </div>
      )
    if (!catalog.data)
      return (
        <div data-testid="page-writing">
          <LoadingBlock rows={5} />
        </div>
      )
    const prompt = promptId ? (catalog.data.prompts.find((p) => p.id === promptId) ?? null) : null
    if (promptId && !prompt)
      return (
        <div data-testid="page-writing" className="max-w-page-reading">
          <NotFoundState to="/writing" title={L('Prompt not found', 'Không tìm thấy đề bài')} />
        </div>
      )
    return (
      <div data-testid="page-writing">
        <Editor key={promptId ?? 'free'} prompt={prompt} aiAvailable={catalog.data.aiAvailable} />
      </div>
    )
  }
  return <Picker catalog={catalog} />
}

// Bộ chọn đề viết
function Picker({ catalog }: { catalog: Query<WritingCatalog> }) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const [type, setType] = useState<WritingPrompt['taskType'] | 'all'>('all')
  const [level, setLevel] = useState<Cefr | 'all'>('all')
  const [query, setQuery] = useState('')
  const prompts = useMemo(() => catalog.data?.prompts ?? [], [catalog.data])
  // Lọc đề theo từ khóa
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return prompts.filter(
      (p) =>
        (type === 'all' || p.taskType === type) &&
        (level === 'all' || p.cefr === level) &&
        (!q || `${p.title} ${p.instructions} ${p.instructionsVi}`.toLowerCase().includes(q)),
    )
  }, [prompts, type, level, query])
  const open = (p: WritingPromptInfo) => navigate(`/writing?prompt=${encodeURIComponent(p.id)}`)
  const recommended = (catalog.data?.recommended ?? [])
    .map((id) => prompts.find((p) => p.id === id))
    .filter((p): p is WritingPromptInfo => !!p)

  const lang = useLang()
  const myLevel = catalog.data?.writingLevel
  const [first, ...rest] = recommended
  const promptMeta = (p: WritingPromptInfo) =>
    `${p.cefr} · ${tx(TASK_META[p.taskType])} · ${p.minWords}–${p.maxWords} ${L('words', 'từ')}`

  return (
    <div data-testid="page-writing">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <PenLine />,
          title: L('Writing', 'Viết'),
          subtitle: L(
            'Writing Workshop · Write, get detailed feedback, fix your own mistakes and watch your scores grow.',
            'Xưởng viết · Viết bài, được nhận xét chi tiết, tự sửa lỗi và theo dõi điểm số tiến bộ.',
          ),
          actions: (
            <>
              <Button
                icon={<History className="size-4" />}
                onClick={() => navigate('/writing/history')}
                data-testid="writing-history-link"
              >
                {L('History', 'Lịch sử')}
              </Button>
              <Button
                icon={<PenLine className="size-4" />}
                onClick={() => navigate('/writing?free=1')}
                data-testid="writing-free"
              >
                {L('Free writing', 'Viết tự do')}
              </Button>
            </>
          ),
        }}
        continueCard={
          myLevel &&
          first && (
            <ContinueCard
              label={continueLabel('suggest', myLevel, lang)}
              title={first.title}
              meta={promptMeta(first)}
              action={L('Write this', 'Viết bài này')}
              icon={<Play className="size-4" />}
              onAction={() => open(first)}
              more={rest.map((p) => ({ key: p.id, title: p.title, meta: promptMeta(p), onOpen: () => open(p) }))}
              testId="writing-recommended"
            />
          )
        }
        notice={
          catalog.data &&
          !catalog.data.aiAvailable && (
            <Card className="flex flex-wrap items-center justify-between gap-3" padding="sm" tone="info">
              <p className="min-w-64 flex-1 text-body text-muted">
                <Sparkles className="mr-1 inline size-4 text-info" />
                {L(
                  'AI feedback needs a Gemini or OpenAI key. Without it you still get offline metrics, a level estimate (rough) and a checklist.',
                  'Nhận xét bằng AI cần API key Gemini hoặc OpenAI. Không có key, bạn vẫn nhận số liệu tính trên máy, cấp độ ước lượng thô và danh sách tự kiểm tra.',
                )}
              </p>
              <Button
                size="sm"
                variant="secondary"
                icon={<Settings2 className="size-4" />}
                onClick={() => navigate('/settings/ai')}
              >
                {L('Open AI Settings', 'Mở Cài đặt AI')}
              </Button>
            </Card>
          )
        }
        listTitle={catalog.data ? L('All prompts', 'Tất cả đề bài') : undefined}
        filter={
          catalog.data
            ? {
                search: (
                  <div className="relative min-w-48 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
                    <Input
                      className="pl-9"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={L('Search prompts…', 'Tìm đề bài…')}
                      aria-label={L('Search writing prompts', 'Tìm đề bài viết')}
                    />
                  </div>
                ),
                selects: [
                  <Select
                    key="type"
                    value={type}
                    onChange={(e) => setType(e.target.value as WritingPrompt['taskType'] | 'all')}
                    aria-label={L('Task type', 'Dạng bài')}
                  >
                    <option value="all">{L('All task types', 'Mọi dạng bài')}</option>
                    {TASK_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {tx(TASK_META[t])}
                      </option>
                    ))}
                  </Select>,
                  <Select
                    key="level"
                    value={level}
                    onChange={(e) => setLevel(e.target.value as Cefr | 'all')}
                    aria-label={L('Level', 'Trình độ')}
                  >
                    <option value="all">{L('All levels', 'Mọi trình độ')}</option>
                    {CEFR_LEVELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>,
                ],
              }
            : undefined
        }
      />

      {catalog.error ? (
        <ErrorState error={catalog.error} onRetry={catalog.reload} />
      ) : !catalog.data ? (
        <LoadingBlock rows={4} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<PenLine />}
          title={L('No prompts match', 'Không có đề phù hợp')}
          body={L('Try another filter or write freely.', 'Thử bộ lọc khác hoặc viết tự do.')}
          action={
            <Button
              onClick={() => {
                setType('all')
                setLevel('all')
                setQuery('')
              }}
            >
              {L('Clear filters', 'Xóa bộ lọc')}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" data-testid="writing-prompts">
          {filtered.map((p) => (
            <PromptCard key={p.id} p={p} above={!!myLevel && aboveLevel(p.cefr, myLevel)} onOpen={() => open(p)} />
          ))}
        </div>
      )}
    </div>
  )
}

// Thẻ một đề viết (LibraryCard chung): dạng bài ở trên, số từ và bấm giờ ở chân; điểm cao nhất chỉ khi đã viết
function PromptCard({ p, above, onOpen }: { p: WritingPromptInfo; above: boolean; onOpen: () => void }) {
  const L = useL()
  const tx = useTx()
  const meta = TASK_META[p.taskType]
  const Icon = meta.icon
  return (
    <LibraryCard
      testId={`writing-prompt-${p.id}`}
      title={p.title}
      cefr={p.cefr}
      above={above}
      kind={
        <>
          <Icon />
          {tx(meta)}
        </>
      }
      description={p.instructionsVi}
      meta={
        <>
          {p.minWords}–{p.maxWords} {L('words', 'từ')}
          {meta.timerMinutes && ` · ${L(`${meta.timerMinutes} min timer`, `bấm giờ ${meta.timerMinutes} phút`)}`}
        </>
      }
      status={
        p.attempts > 0
          ? {
              label:
                p.bestScore !== null
                  ? L(`Best ${p.bestScore}/10`, `Tốt nhất ${p.bestScore}/10`)
                  : L(`${p.attempts}× written`, `Đã viết ${p.attempts} lần`),
            }
          : null
      }
      onOpen={onOpen}
    />
  )
}
