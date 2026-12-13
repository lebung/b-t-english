// Thư viện truyện tương tác: xem tiếp, lọc, yêu thích, xóa truyện AI, tạo truyện bằng AI
import { Film, Play, Trash2, WandSparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { CEFR_LEVELS, CinemaStorySchema, STORY_GENRES, type Cefr } from '@shared/content'
import { aboveLevel, continueLabel, pickLibraryItems } from '@shared/library'
import { ContinueCard, LibraryHeader, LibraryRow, type RowStatus } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { Button, Empty, Input, ListCard, Notice, Segmented, Sheet } from '../../../components/ui'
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
  'h-11 w-full rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text outline-none focus:border-accent'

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
  const [query, setQuery] = useState('')
  const myLevel = skillLevel(cache, 'listening').cefr
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState<LibraryItem | null>(null)

  const shown = items.filter(({ story, progress, favorite, source }) => {
    if (genre && story.genre !== genre) return false
    if (level && story.cefr !== level) return false
    const q = query.trim().toLowerCase()
    if (q && !`${story.title} ${story.synopsisVi}`.toLowerCase().includes(q)) return false
    if (filter === 'progress') return !!progress && !progress.completedAt
    if (filter === 'completed') return !!progress?.completedAt
    if (filter === 'favorites') return favorite
    if (filter === 'ai') return source === 'ai'
    return true
  })
  // Thẻ đầu thư viện (PLAN UX 4.5): truyện đang xem dở trước, không có thì truyện chưa xem hợp trình độ
  const pick = useMemo(
    () =>
      pickLibraryItems(
        [...items].sort((a, b) => (b.progress?.startedAt ?? '').localeCompare(a.progress?.startedAt ?? '')),
        myLevel,
        ({ story, progress }) => ({
          cefr: story.cefr,
          inProgress: !!progress && !progress.completedAt && progress.path.length > 1,
          done: !!progress,
        }),
      ),
    [items, myLevel],
  )
  const filterCount = [genre, level].filter(Boolean).length

  const remove = () => {
    if (!deleting) return
    const st = useApp.getState()
    st.commit(deleteStoryRows(st.cache, deleting.story.id, new Date()))
    setDeleting(null)
  }
  const [first, ...rest] = pick.items
  const open = (id: string) => navigate(`/stories/${id}`)

  return (
    <div className="space-y-3">
      <LibraryHeader
        continueCard={
          first && (
            <ContinueCard
              label={pick.mode === 'continue' ? 'Xem tiếp' : continueLabel(pick.mode, myLevel)}
              title={first.story.title}
              meta={storyMeta(first)}
              action={
                pick.mode === 'continue' ? `Xem tiếp · cảnh ${first.progress?.path.length ?? 1}` : 'Xem truyện này'
              }
              icon={<Play className="size-5" />}
              onAction={() => open(first.story.id)}
              more={rest.map((it) => ({
                key: it.story.id,
                title: it.story.title,
                meta: storyMeta(it),
                onOpen: () => open(it.story.id),
              }))}
              testId="stories-continue"
            />
          )
        }
        search={{ value: query, onChange: setQuery, placeholder: 'Tìm truyện…', label: 'Tìm truyện' }}
        filter={{
          title: 'Lọc truyện',
          active: filterCount > 0,
          count: filterCount,
          onClear: () => {
            setGenre('')
            setLevel('')
          },
          resultText: `Xem ${shown.length} truyện`,
          testId: 'stories-filter',
          children: (
            <>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Thể loại</span>
                <select value={genre} onChange={(e) => setGenre(e.target.value as Genre | '')} className={SELECT}>
                  <option value="">Mọi thể loại</option>
                  {STORY_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {GENRES[g].vi}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Trình độ</span>
                <select value={level} onChange={(e) => setLevel(e.target.value as Cefr | '')} className={SELECT}>
                  <option value="">Mọi bậc</option>
                  {CEFR_LEVELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ),
        }}
        chips={{
          value: filter,
          options: FILTERS.map(([value, label]) => ({ value, label })),
          onChange: setFilter,
          label: 'Trạng thái',
        }}
        listTitle={`Truyện (${shown.length})`}
        listNote={net.note}
        listAction={
          <Button
            variant="ghost"
            size="sm"
            icon={<WandSparkles className="size-4" />}
            onClick={() => setCreating(true)}
            disabled={net.disabled}
            title={net.title}
            data-testid="cinema-create"
          >
            Tạo bằng AI
          </Button>
        }
      />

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
        <ListCard>
          {shown.map((item) => (
            <StoryRow
              key={item.story.id}
              item={item}
              above={aboveLevel(item.story.cefr, myLevel)}
              onOpen={() => open(item.story.id)}
              onDelete={() => setDeleting(item)}
            />
          ))}
        </ListCard>
      )}
      <p className="px-1 text-caption text-muted">
        Nghe lời thoại, trả lời câu hỏi, chọn câu nói của bạn và thay đổi cái kết.
      </p>

      <CreateStorySheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => navigate(`/stories/${id}`)}
      />
      <Sheet open={!!deleting} onClose={() => setDeleting(null)} title="Xóa truyện AI này?">
        <p className="text-body text-muted">“{deleting?.story.title}” và tiến độ xem sẽ bị xóa trên mọi thiết bị.</p>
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

// Dòng phụ của một truyện: thể loại · số cảnh (· AI)
const storyMeta = ({ story, source }: LibraryItem) =>
  [genreMeta(story.genre).vi, `${story.scenes.length} cảnh`, source === 'ai' ? 'AI' : ''].filter(Boolean).join(' · ')

// Một truyện dạng hàng gọn (p-en-b-16): poster nhỏ 96×56, tên, thể loại, trạng thái chỉ khi đã xem
function StoryRow({
  item,
  above,
  onOpen,
  onDelete,
}: {
  item: LibraryItem
  above: boolean
  onOpen: () => void
  onDelete: () => void
}) {
  const { story, progress: p, source } = item
  const start = sceneById(story, story.startSceneId)
  const status: RowStatus | null =
    p?.completedAt && p.endingType
      ? ENDING[p.endingType]
      : p
        ? { label: p.completedAt ? 'Đã xem hết' : `Cảnh ${p.path.length}`, tone: p.completedAt ? 'success' : 'accent' }
        : null
  return (
    <LibraryRow
      title={story.title}
      cefr={story.cefr}
      above={above}
      meta={storyMeta(item)}
      status={status}
      onOpen={onOpen}
      testId={`cinema-story-${story.id}`}
      leading={
        <Poster
          title=""
          genre={story.genre}
          backdrop={start?.backdrop ?? 'city-night'}
          mood={start?.mood}
          // Ảnh minh họa: cỡ chữ lớn ở màn hẹp thì ẩn để tên truyện còn chỗ (PLAN UX 6.5; 125px ảnh chỉ chừa 32px cho chữ)
          className="h-14 w-24 shrink-0 rounded-control in-data-font-large:max-[359px]:hidden"
        />
      }
      trailing={
        <>
          <FavoriteButton kind="story" refId={story.id} title={story.title} />
          {source === 'ai' && (
            <IconBtn label="Xóa truyện" onClick={onDelete}>
              <Trash2 className="size-5" />
            </IconBtn>
          )}
        </>
      }
    />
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
