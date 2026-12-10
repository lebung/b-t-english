// Thư viện truyện tương tác: xem tiếp, lọc, yêu thích, xóa truyện AI, tạo truyện bằng AI
import { Film, Play, RotateCcw, Trash2, WandSparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { CEFR_LEVELS, CinemaStorySchema, STORY_GENRES, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Input, Notice, ProgressBar, Segmented, Sheet, cx } from '../../../components/ui'
import { aiErrorText, askAi } from '../../../lib/ai'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { skillLevel } from '../../../lib/en-media/common'
import { FavoriteButton, IconBtn } from '../../../lib/en-media/parts'
import {
  deleteStoryRows,
  saveStoryRows,
  sceneById,
  storyLibrary,
  uniqueStoryId,
  type LibraryItem,
} from '../../../lib/en-media/stories'
import { client, useApp } from '../../../store'
import { GENRES, Poster, genreMeta, type Genre } from './genre'

type Filter = 'all' | 'progress' | 'completed' | 'favorites' | 'ai'

const FILTERS: [Filter, string][] = [
  ['all', 'Tất cả'],
  ['progress', 'Đang xem'],
  ['completed', 'Đã xem hết'],
  ['favorites', 'Yêu thích'],
  ['ai', 'Do AI viết'],
]

const ENDING: Record<'good' | 'neutral' | 'bad', { label: string; tone: 'success' | 'warning' | 'danger' }> = {
  good: { label: 'Kết có hậu', tone: 'success' },
  neutral: { label: 'Kết bình thường', tone: 'warning' },
  bad: { label: 'Kết chưa vui', tone: 'danger' },
}

const SELECT =
  'h-11 w-full rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-accent'

export default function StoryLibrary() {
  // Tạo truyện cần AI: ngoại tuyến thì khóa nút và ghi lý do (PLAN 3.7)
  const net = needsNetwork(useOnline())
  usePageTitle('Truyện tương tác', { back: '/learn' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const items = useMemo(() => storyLibrary(cache), [cache])
  const [filter, setFilter] = useState<Filter>('all')
  const [genre, setGenre] = useState<Genre | ''>('')
  const [level, setLevel] = useState<Cefr | ''>('')
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<LibraryItem | null>(null)

  const shown = items.filter(({ story, progress, favorite, source }) => {
    if (genre && story.genre !== genre) return false
    if (level && story.cefr !== level) return false
    if (filter === 'progress') return !!progress && !progress.completedAt
    if (filter === 'completed') return !!progress?.completedAt
    if (filter === 'favorites') return favorite
    if (filter === 'ai') return source === 'ai'
    return true
  })
  const continuing = items.filter((s) => s.progress && !s.progress.completedAt && s.progress.path.length > 1)

  const remove = () => {
    if (!deleting) return
    const st = useApp.getState()
    st.commit(deleteStoryRows(st.cache, deleting.story.id, new Date()))
    setDeleting(null)
  }

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm text-muted">
          Truyện tương tác: nghe lời thoại, trả lời câu hỏi, chọn câu nói của bạn và thay đổi cái kết.
        </p>
        <Button
          className="mt-3 w-full"
          icon={<WandSparkles className="size-4" />}
          onClick={() => setCreating(true)}
          disabled={net.disabled}
          title={net.title}
          data-testid="cinema-create"
        >
          Tạo truyện mới bằng AI
        </Button>
        {net.note && <p className="mt-1 text-center text-caption text-muted">{net.note}</p>}
      </Card>

      {continuing.length > 0 && filter === 'all' && (
        <div className="space-y-2">
          <h2 className="px-1 text-footnote font-semibold text-muted">Xem tiếp</h2>
          {continuing.slice(0, 3).map(({ story, progress }) => {
            const start = sceneById(story, story.startSceneId)
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => navigate(`/stories/${story.id}`)}
                className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-2 text-left active:bg-surface-2"
              >
                <Poster
                  title=""
                  genre={story.genre}
                  backdrop={start?.backdrop ?? 'city-night'}
                  mood={start?.mood}
                  className="h-14 w-24 shrink-0 rounded-card"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{story.title}</span>
                  <span className="text-caption text-muted">Cảnh {progress?.path.length ?? 1}</span>
                </span>
                <Play className="mr-2 size-5 shrink-0 text-accent" />
              </button>
            )
          })}
        </div>
      )}

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setFilter(v)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-sm',
              filter === v ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <select
          value={genre}
          onChange={(e) => setGenre(e.target.value as Genre | '')}
          className={SELECT}
          aria-label="Thể loại"
        >
          <option value="">Mọi thể loại</option>
          {STORY_GENRES.map((g) => (
            <option key={g} value={g}>
              {GENRES[g].vi}
            </option>
          ))}
        </select>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value as Cefr | '')}
          className={cx(SELECT, 'w-28')}
          aria-label="Trình độ"
        >
          <option value="">Mọi bậc</option>
          {CEFR_LEVELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <Empty
          icon={<Film className="size-8" />}
          action={
            filter === 'ai' ? (
              <Button variant="primary" onClick={() => setCreating(true)} disabled={net.disabled} title={net.title}>
                {net.disabled ? net.title : 'Tạo truyện'}
              </Button>
            ) : undefined
          }
        >
          {filter === 'ai'
            ? 'Bạn chưa có truyện nào do AI viết. Hãy tạo một truyện của riêng bạn.'
            : filter === 'favorites'
              ? 'Chưa có truyện yêu thích. Bấm biểu tượng trái tim ở một truyện để lưu lại.'
              : 'Không có truyện nào khớp bộ lọc. Thử bộ lọc khác.'}
        </Empty>
      ) : (
        <div className="space-y-3">
          {shown.map((item) => (
            <StoryCard
              key={item.story.id}
              item={item}
              onOpen={() => navigate(`/stories/${item.story.id}`)}
              onDelete={() => setDeleting(item)}
            />
          ))}
        </div>
      )}

      <CreateStorySheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => navigate(`/stories/${id}`)}
      />
      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="Xóa truyện AI này?">
        <p className="text-sm text-muted">“{deleting?.story.title}” và tiến độ xem sẽ bị xóa trên mọi thiết bị.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setDeleting(null)}>Huỷ</Button>
          <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={remove}>
            Xóa
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

// Thẻ truyện: poster, thể loại, tiến độ, yêu thích, xóa (truyện AI)
function StoryCard({ item, onOpen, onDelete }: { item: LibraryItem; onOpen: () => void; onDelete: () => void }) {
  const { story, progress: p, source } = item
  const g = genreMeta(story.genre)
  const start = sceneById(story, story.startSceneId)
  const done = !!p?.completedAt
  return (
    <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
      <button
        type="button"
        onClick={onOpen}
        className="block w-full text-left"
        data-testid={`cinema-story-${story.id}`}
      >
        <Poster
          title={story.title}
          genre={story.genre}
          backdrop={start?.backdrop ?? 'city-night'}
          mood={start?.mood}
          className="aspect-[16/9]"
        >
          <div className="absolute right-2 top-2 flex items-center gap-1.5">
            {source === 'ai' && <span className="on-media rounded-control px-1.5 py-0.5 text-caption">AI</span>}
            <span className="on-media rounded-control px-1.5 py-0.5 text-caption font-semibold">{story.cefr}</span>
          </div>
          <span className="absolute bottom-12 right-3 flex size-11 items-center justify-center rounded-full bg-white/90 text-black shadow-xl">
            {done ? <RotateCcw className="size-5" /> : <Play className="ml-0.5 size-5" />}
          </span>
        </Poster>
      </button>
      <div className="px-3 pb-3 pt-1">
        <div className="flex items-center gap-1 text-caption text-muted">
          <span className="min-w-0 truncate font-semibold">{g.vi}</span>
          <span>·</span>
          <span className="shrink-0">{story.scenes.length} cảnh</span>
          <span className="ml-auto flex">
            <FavoriteButton kind="story" refId={story.id} title={story.title} />
            {source === 'ai' && (
              <IconBtn label="Xóa truyện" onClick={onDelete}>
                <Trash2 className="size-5" />
              </IconBtn>
            )}
          </span>
        </div>
        <p className="line-clamp-3 text-sm text-muted">{story.synopsisVi}</p>
        <div className="mt-2">
          {done && p?.endingType ? (
            <Chip tone={ENDING[p.endingType].tone}>{ENDING[p.endingType].label}</Chip>
          ) : p ? (
            <div className="flex items-center gap-2 text-caption text-muted">
              <ProgressBar
                value={
                  Math.min(p.path.length, story.scenes.length) / Math.max(4, Math.round(story.scenes.length * 0.6))
                }
                className="flex-1"
              />
              Cảnh {p.path.length}
            </div>
          ) : (
            <span className="text-caption text-faint">Chưa xem</span>
          )}
        </div>
      </div>
    </div>
  )
}

const StoryResult = z.object({ story: CinemaStorySchema })

// Bảng tạo truyện bằng AI (server task stories.generate)
function CreateStorySheet({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (id: string) => void
}) {
  const cache = useApp((s) => s.cache)
  const [genre, setGenre] = useState<Genre>('social')
  const [cefr, setCefr] = useState<Cefr>(() => {
    const c = skillLevel(cache, 'listening').cefr
    return c === 'C2' ? 'C1' : c
  })
  const [length, setLength] = useState<'short' | 'medium'>('short')
  const [theme, setTheme] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await askAi(
        client,
        'stories.generate',
        { genre, cefr, length, theme: theme.trim() || undefined },
        StoryResult,
      )
      const st = useApp.getState()
      const id = uniqueStoryId(st.cache, res.story.id)
      const story = { ...res.story, id, genre, cefr }
      st.commit(saveStoryRows(st.cache, story, new Date()))
      onClose()
      onCreated(id)
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet open={open} onClose={() => !pending && onClose()} title="Tạo truyện mới">
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-footnote text-muted">Thể loại</span>
          <select value={genre} onChange={(e) => setGenre(e.target.value as Genre)} className={SELECT}>
            {STORY_GENRES.map((g) => (
              <option key={g} value={g}>
                {GENRES[g].vi}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-footnote text-muted">Trình độ</span>
          <select value={cefr} onChange={(e) => setCefr(e.target.value as Cefr)} className={SELECT}>
            {CEFR_LEVELS.slice(0, 5).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <div>
          <span className="mb-1.5 block text-footnote text-muted">Độ dài</span>
          <Segmented
            value={length}
            onChange={setLength}
            options={[
              { value: 'short', label: 'Ngắn · 4–6 cảnh' },
              { value: 'medium', label: 'Vừa · 7–10 cảnh' },
            ]}
          />
        </div>
        <Input
          label="Ý tưởng (không bắt buộc)"
          value={theme}
          maxLength={160}
          onChange={(e) => setTheme(e.target.value)}
          placeholder="ví dụ: một chú chó lạc ở sân bay"
        />
        <p className="text-caption text-faint">
          AI viết truyện mới hoàn toàn và được kiểm tra tự động: mọi nhánh đều phải dẫn tới một cái kết. Tạo truyện dùng
          1 lượt AI trong ngày và mất khoảng nửa phút.
        </p>
        {error && <Notice tone="danger">{error}</Notice>}
        <Button
          variant="primary"
          className="w-full"
          loading={pending}
          icon={<WandSparkles className="size-4" />}
          onClick={() => void create()}
          data-testid="cinema-generate"
        >
          {pending ? 'Đang viết kịch bản…' : 'Tạo truyện'}
        </Button>
      </div>
    </Sheet>
  )
}
