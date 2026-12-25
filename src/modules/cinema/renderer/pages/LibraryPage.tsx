// Thư viện truyện tương tác (PLAN UX 4.5): Xem tiếp / Gợi ý theo trình độ → bộ lọc → truyện dạng hàng gọn
import { Film, Play, Trash2, WandSparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSafeNavigate } from '@/lib/navigation'
import { CEFR_LEVELS, STORY_GENRES, type Cefr } from '@shared/content'
import {
  AiBadge,
  ContinueCard,
  FavoriteButton,
  LibraryHeader,
  aboveLevel,
  continueLabel,
  pickLibraryItems,
} from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  FilterChips,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  NetLabel,
  OfflineNote,
  SegmentedControl,
  Select,
  StretchedButton,
  useNet,
} from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { api, toApiError, useApi, type ApiError } from '@/lib/api'
import { useApp, useLang } from '@/lib/store'
import type { CinemaLibrary } from '../../contract'
import { genreMeta, GENRES, Poster, type Genre } from '../components/genre'

type Filter = 'all' | 'progress' | 'completed' | 'favorites' | 'ai'
type Item = CinemaLibrary['stories'][number]

const ENDING_TONE = { good: 'success', neutral: 'warning', bad: 'danger' } as const

// Thư viện truyện: lọc, yêu thích, tạo truyện
export default function LibraryPage() {
  const L = useL()
  const net = useNet()
  const navigate = useSafeNavigate()
  const tx = useTx()
  const lang = useLang()
  const { data, error, loading, reload } = useApi('cinema:list', undefined, [])
  const skills = useApi('learner:skills', undefined, [])
  const myLevel: Cefr = skills.data?.find((s) => s.skill === 'listening')?.cefr ?? 'A1'
  const [filter, setFilter] = useState<Filter>('all')
  const [genre, setGenre] = useState<Genre | ''>('')
  const [level, setLevel] = useState<Cefr | ''>('')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<Item | null>(null)
  const toast = useApp((s) => s.toast)

  const stories = useMemo(() => {
    const all = data?.stories ?? []
    return all.filter((s) => {
      if (genre && s.genre !== genre) return false
      if (level && s.cefr !== level) return false
      if (filter === 'progress') return !!s.progress && !s.progress.completedAt
      if (filter === 'completed') return !!s.progress?.completedAt
      if (filter === 'favorites') return s.favorite
      if (filter === 'ai') return s.source === 'ai'
      return true
    })
  }, [data, filter, genre, level])
  // Thẻ đầu: truyện đang xem dở trước, không có thì truyện chưa xem hợp trình độ nghe
  const pick = useMemo(
    () =>
      pickLibraryItems(data?.stories ?? [], myLevel, (s) => ({
        cefr: s.cefr,
        inProgress: !!s.progress && !s.progress.completedAt && s.progress.path.length > 1,
        done: !!s.progress,
      })),
    [data, myLevel],
  )
  const [first, ...rest] = pick.items
  const storyMeta = (s: Item) =>
    pick.mode === 'continue'
      ? `${s.cefr} · ${L(`scene ${s.progress?.path.length ?? 1} of ${s.sceneCount}`, `cảnh ${s.progress?.path.length ?? 1}/${s.sceneCount}`)}`
      : `${s.cefr} · ${tx(genreMeta(s.genre))} · ${L(`${s.sceneCount} scenes`, `${s.sceneCount} cảnh`)}`

  const remove = async () => {
    if (!deleting) return
    try {
      await api('cinema:deleteStory', { id: deleting.id })
      toast({ kind: 'success', title: L('Story deleted', 'Đã xóa truyện') })
      void reload()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setDeleting(null)
    }
  }

  return (
    <div data-testid="page-cinema">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <Film />,
          title: L('Interactive stories', 'Truyện tương tác'),
          subtitle: L(
            'Illustrated, voiced stories: listen, choose what to say, and change the ending.',
            'Truyện có hình và tiếng: nghe, chọn câu nói và thay đổi cái kết.',
          ),
          actions: (
            <Button
              icon={<WandSparkles className="size-4" />}
              onClick={() => setCreating(true)}
              disabled={net.disabled}
              title={net.title}
              data-testid="cinema-create"
            >
              <NetLabel online={net.online}>{L('Create a story with AI', 'Tạo truyện bằng AI')}</NetLabel>
            </Button>
          ),
        }}
        continueCard={
          first && (
            <ContinueCard
              label={
                pick.mode === 'continue' ? L('Continue watching', 'Xem tiếp') : continueLabel(pick.mode, myLevel, lang)
              }
              title={first.title}
              meta={storyMeta(first)}
              action={
                pick.mode === 'continue'
                  ? L(
                      `Continue · scene ${first.progress?.path.length ?? 1}`,
                      `Xem tiếp · cảnh ${first.progress?.path.length ?? 1}`,
                    )
                  : L('Watch this story', 'Xem truyện này')
              }
              icon={<Play className="size-4" />}
              onAction={() => navigate(`/cinema/${first.id}`)}
              more={rest.map((s) => ({
                key: s.id,
                title: s.title,
                meta: storyMeta(s),
                onOpen: () => navigate(`/cinema/${s.id}`),
              }))}
              testId="cinema-continue"
            />
          )
        }
        listTitle={data && !error ? L('All stories', 'Tất cả truyện') : undefined}
        filter={
          data && !error
            ? {
                chips: (
                  <FilterChips<Filter>
                    value={filter}
                    onChange={(f) => {
                      setFilter(f)
                      if (f === 'favorites') void reload()
                    }}
                    items={[
                      { value: 'all', label: L('All', 'Tất cả'), count: data.stories.length },
                      { value: 'progress', label: L('In progress', 'Đang xem') },
                      { value: 'completed', label: L('Finished', 'Đã xem hết') },
                      { value: 'favorites', label: L('Favourites', 'Yêu thích') },
                      { value: 'ai', label: 'AI' },
                    ]}
                  />
                ),
                selects: [
                  <Select
                    key="s0"
                    value={genre}
                    onChange={(e) => setGenre(e.target.value as Genre | '')}
                    className="w-auto min-w-44"
                    aria-label={L('Genre', 'Thể loại')}
                  >
                    <option value="">{L('All genres', 'Mọi thể loại')}</option>
                    {STORY_GENRES.map((g) => (
                      <option key={g} value={g}>
                        {L(GENRES[g].en, GENRES[g].vi)}
                      </option>
                    ))}
                  </Select>,
                  <Select
                    key="s1"
                    value={level}
                    onChange={(e) => setLevel(e.target.value as Cefr | '')}
                    className="w-auto min-w-28"
                    aria-label={L('Level', 'Trình độ')}
                  >
                    <option value="">{L('All levels', 'Mọi trình độ')}</option>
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

      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          {stories.length === 0 ? (
            <EmptyState
              icon={<Film />}
              title={L('No stories here yet', 'Chưa có truyện nào ở đây')}
              body={
                filter === 'ai'
                  ? L('Create your own original story with AI.', 'Hãy tạo một truyện của riêng bạn bằng AI.')
                  : L('Try another filter.', 'Thử bộ lọc khác.')
              }
              action={
                filter === 'ai' ? (
                  <Button onClick={() => setCreating(true)} disabled={net.disabled} title={net.title}>
                    <NetLabel online={net.online}>{L('Create a story', 'Tạo truyện')}</NetLabel>
                  </Button>
                ) : (
                  <Button onClick={() => setFilter('all')}>{L('Show all stories', 'Xem mọi truyện')}</Button>
                )
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {stories.map((s) => (
                <StoryCard
                  key={s.id}
                  story={s}
                  above={aboveLevel(s.cefr, myLevel)}
                  onOpen={() => navigate(`/cinema/${s.id}`)}
                  onDelete={() => setDeleting(s)}
                />
              ))}
            </div>
          )}
        </>
      )}

      <CreateStoryModal
        open={creating}
        onClose={() => setCreating(false)}
        aiAvailable={data?.aiAvailable ?? false}
        onCreated={(id) => navigate(`/cinema/${id}`)}
      />
      <ConfirmDialog
        open={!!deleting}
        title={L('Delete this AI story?', 'Xóa truyện AI này?')}
        body={L(
          `“${deleting?.title ?? ''}” and its progress will be removed.`,
          `“${deleting?.title ?? ''}” và tiến độ xem sẽ bị xóa.`,
        )}
        confirmLabel={L('Delete', 'Xóa')}
        danger
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

// Thẻ truyện với bìa tranh 16:9 ở đầu (cắt theo góc thẻ), thể loại chỉ còn chữ
function StoryCard({
  story,
  above,
  onOpen,
  onDelete,
}: {
  story: Item
  above: boolean
  onOpen: () => void
  onDelete: () => void
}) {
  const L = useL()
  const tx = useTx()
  const g = genreMeta(story.genre)
  const p = story.progress
  const done = !!p?.completedAt
  const status =
    done && p?.endingType
      ? {
          tone: ENDING_TONE[p.endingType],
          label:
            p.endingType === 'good'
              ? L('Good ending', 'Kết có hậu')
              : p.endingType === 'neutral'
                ? L('Neutral ending', 'Kết bình thường')
                : L('Bad ending', 'Kết chưa vui'),
        }
      : p
        ? { tone: 'accent' as const, label: L(`Scene ${p.path.length}`, `Đang xem · cảnh ${p.path.length}`) }
        : null
  return (
    <Card
      interactive
      padding="none"
      className="relative flex h-full flex-col overflow-hidden"
      data-ui="library-card"
      data-testid={`cinema-story-${story.id}`}
    >
      <Poster
        title=""
        genre={story.genre}
        backdrop={story.startBackdrop}
        mood={story.startMood}
        className="aspect-video w-full shrink-0"
      />
      <div className="flex flex-1 flex-col p-4">
        <div className="flex min-h-7 items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-caption text-muted">
            <CefrBadge level={story.cefr} className="shrink-0" />
            {above && <span className="shrink-0 font-medium text-warning">{L('Above level', 'Trên trình độ')}</span>}
            <span className="min-w-0 truncate">{tx(g)}</span>
            {story.source === 'ai' && <AiBadge estimated={false} />}
          </div>
          <div className="relative z-10 -my-1 -mr-1 flex shrink-0 items-center">
            <FavoriteButton kind="story" refId={story.id} title={story.title} />
            {story.source === 'ai' && (
              <IconButton label={L('Delete', 'Xóa')} onClick={onDelete}>
                <Trash2 className="size-4" />
              </IconButton>
            )}
          </div>
        </div>
        <h3 className="mt-1 text-body-lg leading-snug font-semibold">
          <StretchedButton onClick={onOpen} className="block w-full">
            <span className="line-clamp-2">{story.title}</span>
          </StretchedButton>
        </h3>
        <p className="mt-1 line-clamp-2 text-body text-muted">{L(story.synopsisEn, story.synopsisVi)}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="min-w-0 truncate text-caption text-muted">
            {L(`${story.sceneCount} scenes`, `${story.sceneCount} cảnh`)}
          </span>
          {status && (
            <Badge tone={status.tone} className="shrink-0">
              {status.label}
            </Badge>
          )}
        </div>
      </div>
    </Card>
  )
}

// Hộp thoại tạo truyện bằng AI
function CreateStoryModal({
  open,
  onClose,
  aiAvailable,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  aiAvailable: boolean
  onCreated: (id: string) => void
}) {
  const L = useL()
  const net = useNet()
  const overall = useApp((s) => s.profile?.overallCefr) ?? 'A2'
  const [genre, setGenre] = useState<Genre>('social')
  const [cefr, setCefr] = useState<Cefr>(overall)
  const [length, setLength] = useState<'short' | 'medium'>('short')
  const [theme, setTheme] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const create = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await api('cinema:generate', { genre, cefr, length, theme: theme.trim() || undefined })
      onClose()
      onCreated(res.summary.id)
    } catch (err) {
      setError(toApiError(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !pending && onClose()}
      title={L('Create an original story', 'Tạo một truyện mới')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {L('Cancel', 'Hủy')}
          </Button>
          <Button
            variant="primary"
            loading={pending}
            onClick={create}
            disabled={net.disabled}
            title={net.title}
            icon={<WandSparkles className="size-4" />}
            data-testid="cinema-generate"
          >
            {pending ? L('Writing your story…', 'Đang viết kịch bản…') : L('Create', 'Tạo truyện')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <OfflineNote>
          {L(
            'Writing a new story needs the internet. The 7 bundled stories still work offline.',
            'Tạo truyện mới cần mạng. 7 truyện có sẵn vẫn xem được khi ngoại tuyến.',
          )}
        </OfflineNote>
        {!aiAvailable && (
          <p className="rounded-card border border-warning/30 bg-warning/10 p-3 text-body">
            {L(
              'This feature needs an AI key (Gemini or OpenAI). The 7 bundled films work offline.',
              'Tính năng này cần API key (Gemini hoặc OpenAI). 7 truyện có sẵn vẫn xem được, không cần mạng.',
            )}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={L('Genre', 'Thể loại')}>
            <Select value={genre} onChange={(e) => setGenre(e.target.value as Genre)}>
              {STORY_GENRES.map((g) => (
                <option key={g} value={g}>
                  {L(GENRES[g].en, GENRES[g].vi)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={L('Level', 'Trình độ')}>
            <Select value={cefr} onChange={(e) => setCefr(e.target.value as Cefr)}>
              {CEFR_LEVELS.slice(0, 5).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={L('Length', 'Độ dài')}>
          <SegmentedControl<'short' | 'medium'>
            value={length}
            onChange={setLength}
            items={[
              { value: 'short', label: L('Short · 4–6 scenes', 'Ngắn · 4–6 cảnh') },
              { value: 'medium', label: L('Medium · 7–10 scenes', 'Vừa · 7–10 cảnh') },
            ]}
          />
        </Field>
        <Field
          label={L('Story idea (optional)', 'Ý tưởng (không bắt buộc)')}
          hint={L('e.g. “a lost dog at the airport”', 'ví dụ: “một chú chó lạc ở sân bay”')}
        >
          <Input value={theme} maxLength={160} onChange={(e) => setTheme(e.target.value)} />
        </Field>
        <p className="text-caption text-faint">
          {L(
            'Stories are original and checked automatically: every path must reach an ending.',
            'Truyện do AI viết mới hoàn toàn và được kiểm tra tự động: mọi nhánh đều phải dẫn tới một cái kết.',
          )}
        </p>
        {error && <ErrorState error={error} />}
      </div>
    </Modal>
  )
}
