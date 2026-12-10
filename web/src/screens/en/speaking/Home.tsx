// Trang chủ Phòng nói: gợi ý theo trình độ, lộ trình phát âm, thư viện đề lọc theo dạng và cấp, tìm kiếm, lịch sử
import { AudioLines, History, Mic } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { aboveLevel, continueLabel, pickLibraryItems } from '@shared/library'
import { ContinueCard, LibraryHeader, LibraryRow } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { FilterChips } from '../../../components/panels'
import { Empty, ListCard, RowLink } from '../../../components/ui'
import { formatClock } from '../../../lib/en-produce/audio'
import { skillLevel } from '../../../lib/en-produce/learner'
import {
  KIND_LABEL,
  kindOf,
  pronOverview,
  pronPack,
  type PromptItem,
  type PromptKind,
} from '../../../lib/en-produce/speaking'
import { useApp } from '../../../store'
import { usePrompts } from './actions'
import { AiNote } from './parts'

type Filter = 'all' | PromptKind
const FILTERS: Filter[] = ['all', 'shadowing', 'repeat', 'roleplay', 'real-world', 'challenge', 'ielts', 'scenario']

// Có ?prompt=<id> (link từ trang khác) thì mở thẳng đề đó, không thì trang chủ
export default function HomeRoute() {
  const [params] = useSearchParams()
  const id = params.get('prompt')
  if (id && /^[a-z0-9][a-z0-9-]*$/.test(id)) return <Navigate to={`/speaking/practice/${id}`} replace />
  return <Home />
}

function Home() {
  usePageTitle('Phòng nói')
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const prompts = usePrompts()
  const level = skillLevel(cache, 'speaking').cefr
  const [filter, setFilter] = useState<Filter>('all')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const [q, setQ] = useState('')
  const pron = useMemo(() => {
    const pack = pronPack()
    return pack ? pronOverview(pack, cache) : null
  }, [cache])
  const lessons = pron?.modules.flatMap((m) => m.lessons) ?? []
  const done = lessons.filter((l) => l.completed).length

  const count = (f: Filter) => (f === 'all' ? prompts.length : prompts.filter((p) => kindOf(p) === f).length)
  const needle = q.trim().toLowerCase()
  const shown = prompts.filter(
    (p) =>
      (filter === 'all' || kindOf(p) === filter) &&
      (!cefr || p.cefr === cefr) &&
      (!needle || p.title.toLowerCase().includes(needle) || p.instructionsVi.toLowerCase().includes(needle)),
  )
  // Gợi ý theo trình độ nói (d-en-productive-08, p-en-b-05): bài chưa luyện đúng cấp, rồi cao hơn một bậc;
  // bỏ qua bài cần AI để gợi ý luôn làm được khi ngoại tuyến
  const pick = useMemo(
    () =>
      pickLibraryItems(
        prompts.filter((p) => !needsAi(p)),
        level,
        (p) => ({ cefr: p.cefr, inProgress: false, done: p.attempts > 0 }),
      ),
    [prompts, level],
  )
  const [first, ...rest] = pick.items
  const open = (id: string) => navigate(`/speaking/practice/${id}`)

  return (
    <div className="space-y-3 pb-6">
      <LibraryHeader
        continueCard={
          first && (
            <ContinueCard
              label={continueLabel(pick.mode, level)}
              title={first.title}
              meta={promptMeta(first)}
              action="Bắt đầu luyện nói"
              icon={<Mic className="size-5" />}
              onAction={() => open(first.id)}
              more={rest.map((p) => ({ key: p.id, title: p.title, meta: promptMeta(p), onOpen: () => open(p.id) }))}
              testId="speaking-next"
            />
          )
        }
        entries={
          <ListCard>
            <RowLink
              to="/speaking/pronunciation"
              right={
                <span className="text-footnote text-muted">
                  {done}/{lessons.length || '–'} bài
                </span>
              }
            >
              <span className="flex items-center gap-3">
                <AudioLines className="size-5 shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block font-medium">Lộ trình phát âm</span>
                  <span className="block truncate text-caption text-muted">
                    10 chặng · mọi âm tiếng Anh, mẹo cho người Việt
                  </span>
                </span>
              </span>
            </RowLink>
            <RowLink to="/speaking/history">
              <span className="flex items-center gap-3">
                <History className="size-5 shrink-0 text-muted" />
                <span className="font-medium">Lịch sử luyện nói</span>
              </span>
            </RowLink>
          </ListCard>
        }
        search={{ value: q, onChange: setQ, placeholder: 'Tìm bài luyện…', label: 'Tìm bài luyện' }}
        filter={{
          title: 'Lọc bài luyện nói',
          active: !!cefr,
          count: cefr ? 1 : 0,
          onClear: () => setCefr(''),
          resultText: `Xem ${shown.length} bài`,
          testId: 'speaking-filter',
          children: (
            <FilterChips
              label="Trình độ"
              value={cefr}
              onChange={setCefr}
              options={[
                { value: '' as Cefr | '', label: 'Mọi cấp' },
                ...CEFR_LEVELS.map((c) => ({ value: c, label: c === level ? `${c} · của bạn` : c })),
              ]}
            />
          ),
        }}
        chips={{
          value: filter,
          options: FILTERS.map((f) => ({ value: f, label: `${f === 'all' ? 'Tất cả' : KIND_LABEL[f]} · ${count(f)}` })),
          onChange: setFilter,
          label: 'Dạng bài',
        }}
        listTitle={`Bài luyện (${shown.length})`}
      />

      {shown.length === 0 ? (
        <Empty icon={<Mic className="size-8" />}>
          Không có bài nào khớp. Thử bỏ bớt từ tìm kiếm hoặc chọn “Tất cả”.
        </Empty>
      ) : (
        <ListCard>
          {shown.map((p) => (
            <LibraryRow
              key={p.id}
              title={p.title}
              cefr={p.cefr}
              above={aboveLevel(p.cefr, level)}
              meta={promptMeta(p)}
              status={
                p.attempts
                  ? {
                      label: p.bestScore !== null ? `Tốt nhất ${Math.round(p.bestScore * 100)}%` : `${p.attempts} lần`,
                      tone: 'success',
                    }
                  : null
              }
              to={`/speaking/practice/${p.id}`}
            />
          ))}
        </ListCard>
      )}
      {filter === 'scenario' && (
        <p className="px-1 text-caption text-muted">Kịch bản hội thoại chuyển thể từ Cadence (MIT).</p>
      )}
      <AiNote />
    </div>
  )
}

// Đề nhập vai và tình huống thực tế có sẵn cần AI trả lời
const needsAi = (p: PromptItem) => p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world')

// Dòng phụ của một đề: dạng bài · thời lượng · số câu/lượt (· cần mạng)
const promptMeta = (p: PromptItem) =>
  [
    KIND_LABEL[kindOf(p)],
    formatClock(p.durationSec),
    p.source === 'builtin' && p.sentences.length > 0 ? `${p.sentences.length} câu` : '',
    p.scenario ? `${p.scenario.turns.length} lượt` : '',
    needsAi(p) ? 'cần mạng' : '',
  ]
    .filter(Boolean)
    .join(' · ')
