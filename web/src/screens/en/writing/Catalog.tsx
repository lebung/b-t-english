// Xưởng viết: gợi ý đề theo trình độ viết, lọc theo dạng bài/cấp, tìm kiếm; mở trình soạn hoặc viết tự do
import { History, PenLine, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { aboveLevel, continueLabel } from '@shared/library'
import { ContinueCard, LibraryHeader, LibraryRow } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { FilterChips } from '../../../components/panels'
import { Button, Empty, ListCard } from '../../../components/ui'
import { CEFR_LEVELS, skillLevel, type Cefr } from '../../../lib/en-produce/learner'
import {
  catalog,
  draftKey,
  filterPrompts,
  recommend,
  submissions,
  type TaskType,
  type WritingPromptInfo,
} from '../../../lib/en-produce/writing'
import { useApp } from '../../../store'
import { PROMPTS } from './data'
import { OfflineCheckHelp, TASK_META, TASK_TYPES } from './shared'

export default function Catalog() {
  usePageTitle('Xưởng viết')
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const userId = useApp((s) => s.userId)
  const [type, setType] = useState<TaskType | 'all'>('all')
  const [level, setLevel] = useState<Cefr | 'all'>('all')
  const [query, setQuery] = useState('')
  const subs = useMemo(() => submissions(cache), [cache])
  const prompts = useMemo(() => catalog(PROMPTS, subs), [subs])
  const writingLevel = skillLevel(cache, 'writing').cefr
  const recommended = useMemo(
    () =>
      recommend(prompts, writingLevel)
        .map((id) => prompts.find((p) => p.id === id))
        .filter((p): p is WritingPromptInfo => !!p),
    [prompts, writingLevel],
  )
  const filtered = useMemo(() => filterPrompts(prompts, { type, level, query }), [prompts, type, level, query])
  // Thẻ đầu (PLAN UX 4.5): đề đang viết dở (nháp trên máy) trước, không có thì đề gợi ý theo trình độ viết
  const drafts = useMemo(
    () =>
      prompts
        .map((p) => ({ p, at: draftSavedAt(draftKey(userId, p.id)) }))
        .filter((x): x is { p: WritingPromptInfo; at: string } => x.at !== null)
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((x) => x.p),
    [prompts, userId],
  )
  const resuming = drafts.length > 0
  const picked = (resuming ? drafts : recommended).slice(0, 3)
  const [first, ...rest] = picked
  const open = (p: WritingPromptInfo) => navigate(`/writing/write?prompt=${encodeURIComponent(p.id)}`)

  return (
    <div className="space-y-3 pb-6">
      <LibraryHeader
        continueCard={
          first && (
            <ContinueCard
              label={resuming ? 'Viết tiếp' : continueLabel('suggest', writingLevel)}
              title={first.title}
              meta={promptMeta(first)}
              action={resuming ? 'Viết tiếp bài nháp' : 'Viết bài này'}
              icon={<PenLine className="size-5" />}
              onAction={() => open(first)}
              more={rest.map((p) => ({ key: p.id, title: p.title, meta: promptMeta(p), onOpen: () => open(p) }))}
              testId="writing-next"
            />
          )
        }
        entries={
          <div className="grid grid-cols-2 gap-2">
            <Button
              className="w-full"
              icon={<PenLine className="size-4" />}
              onClick={() => navigate('/writing/write?free=1')}
            >
              Viết tự do
            </Button>
            <Button
              className="w-full"
              icon={<History className="size-4" />}
              onClick={() => navigate('/writing/history')}
            >
              Lịch sử{subs.length ? ` (${subs.length})` : ''}
            </Button>
          </div>
        }
        search={{ value: query, onChange: setQuery, placeholder: 'Tìm đề bài…', label: 'Tìm đề bài viết' }}
        filter={{
          title: 'Lọc đề bài',
          active: level !== 'all',
          count: level !== 'all' ? 1 : 0,
          onClear: () => setLevel('all'),
          resultText: `Xem ${filtered.length} đề`,
          testId: 'writing-filter',
          children: (
            <FilterChips
              label="Trình độ"
              value={level}
              onChange={setLevel}
              options={[
                { value: 'all' as Cefr | 'all', label: 'Mọi cấp' },
                ...CEFR_LEVELS.map((c) => ({ value: c, label: c === writingLevel ? `${c} · của bạn` : c })),
              ]}
            />
          ),
        }}
        chips={{
          value: type,
          options: [
            { value: 'all' as TaskType | 'all', label: 'Mọi dạng' },
            ...TASK_TYPES.map((t) => ({ value: t, label: TASK_META[t].vi })),
          ],
          onChange: setType,
          label: 'Dạng bài',
        }}
        listTitle={`Tất cả đề bài (${filtered.length})`}
        listAction={<OfflineCheckHelp />}
      />

      {filtered.length === 0 ? (
        <Empty
          icon={<PenLine className="size-8" />}
          action={
            <Button
              onClick={() => {
                setType('all')
                setLevel('all')
                setQuery('')
              }}
            >
              Bỏ lọc
            </Button>
          }
        >
          Không có đề phù hợp. Thử bộ lọc khác hoặc viết tự do.
        </Empty>
      ) : (
        <ListCard>
          {filtered.map((p) => (
            <LibraryRow
              key={p.id}
              title={p.title}
              cefr={p.cefr}
              above={aboveLevel(p.cefr, writingLevel)}
              meta={promptMeta(p)}
              status={
                p.attempts > 0
                  ? {
                      label: p.bestScore !== null ? `Tốt nhất ${p.bestScore}/10` : `${p.attempts} lần`,
                      tone: 'success',
                    }
                  : null
              }
              to={`/writing/write?prompt=${encodeURIComponent(p.id)}`}
            />
          ))}
        </ListCard>
      )}
      <p className="flex items-start gap-2 px-1 text-caption text-muted">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />
        AI nhận xét cần mạng và dùng một lượt AI mỗi bài. Không có mạng bạn vẫn lưu bài và nhận danh sách tự kiểm tra
        ngay trong máy.
      </p>
    </div>
  )
}

// Nháp của một đề trên máy này (khóa lq.writing.draft.*, chỉ đọc): có chữ thì trả thời điểm lưu
function draftSavedAt(key: string): string | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? 'null') as { text?: unknown; savedAt?: unknown } | null
    if (!d || typeof d.text !== 'string' || !d.text.trim()) return null
    return typeof d.savedAt === 'string' ? d.savedAt : ''
  } catch {
    return null
  }
}

// Dòng phụ của một đề: dạng bài · số từ · bấm giờ
const promptMeta = (p: WritingPromptInfo) => {
  const meta = TASK_META[p.taskType]
  return [meta.vi, `${p.minWords}–${p.maxWords} từ`, meta.timerMinutes ? `bấm giờ ${meta.timerMinutes} phút` : '']
    .filter(Boolean)
    .join(' · ')
}
