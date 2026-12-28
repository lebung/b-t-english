// Trang chủ từ vựng: sổ từ, các chế độ luyện và từ điển
// Xử lý /vocabulary?word=<id> (mở từ) và ?lookup=<word> (mở từ điển)
// Mọi tab một dải số liệu một dòng; khối số liệu đủ (8 ô + dự báo) ở tab Kho từ gập trong "Số liệu chi tiết",
// mặc định đóng, để từ đầu tiên của kho nằm trong màn đầu 1024×680 (duyệt GĐ4, d-en-receptive-04).
// Đang luyện thì ẩn tiêu đề trang và phần tóm tắt để bài tập lên giữa màn (PLAN 4.7, d-en-receptive-04).
import { BarChart3, BookOpen, ChevronDown, Library, Play, Plus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { VocabItem } from '@shared/types'
import { Button, ErrorState, PageHeader, Skeleton, TabList, cx } from '@/components/ui'
import { StatStrip } from '@/components/learning'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import { DictionaryPanel } from '../components/DictionaryPanel'
import { LevelsPanel } from '../components/LevelsPanel'
import { PracticePanel } from '../components/PracticePanel'
import { StatsHeader } from '../components/StatsHeader'
import { WordBank } from '../components/WordBank'
import { WordDetail } from '../components/WordDetail'
import { WordEditor } from '../components/WordEditor'

type Tab = 'bank' | 'levels' | 'practice' | 'dictionary'

// Lấy tab từ đường dẫn
const tabFromPath = (path: string): Tab =>
  path.startsWith('/vocabulary/levels')
    ? 'levels'
    : path.startsWith('/vocabulary/practice')
      ? 'practice'
      : path.startsWith('/vocabulary/dictionary')
        ? 'dictionary'
        : 'bank'

// Trang từ vựng với các tab sổ từ, luyện, từ điển
export default function VocabularyPage() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const lookup = params.get('lookup')?.trim().slice(0, 80) || ''
  const wordParam = params.get('word')
  const tab: Tab = lookup ? 'dictionary' : tabFromPath(location.pathname)

  const [version, setVersion] = useState(0)
  const stats = useApi('vocab:stats', undefined, [version])
  const [detail, setDetail] = useState<VocabItem | null>(null)
  const [editing, setEditing] = useState<VocabItem | null>(null)
  // ?add=1 (từ màn Ôn thẻ trống) mở sẵn hộp Thêm từ
  const [adding, setAdding] = useState(() => params.get('add') === '1')

  const bump = () => setVersion((v) => v + 1)
  const dropAddParam = () => {
    if (!params.has('add')) return
    const next = new URLSearchParams(params)
    next.delete('add')
    setParams(next, { replace: true })
  }

  // ?word=<id> thì mở chi tiết từ đó
  useEffect(() => {
    if (!wordParam || !/^\d+$/.test(wordParam)) return
    let alive = true
    api('vocab:get', { id: Number(wordParam) })
      .then((item) => {
        if (!alive) return
        if (item) setDetail(item)
        else
          useApp.getState().toast({
            kind: 'info',
            title: L('That word is no longer in your word bank.', 'Từ này không còn trong kho từ.'),
          })
      })
      .catch((err) => alive && useApp.getState().toast({ kind: 'error', title: toApiError(err).message }))
    return () => {
      alive = false
    }
  }, [wordParam, L])

  // Đóng chi tiết từ và bỏ ?word khỏi URL
  const closeDetail = () => {
    setDetail(null)
    if (wordParam) {
      const next = new URLSearchParams(params)
      next.delete('word')
      setParams(next, { replace: true })
    }
  }

  const goTab = (t: Tab) => navigate(t === 'bank' ? '/vocabulary' : `/vocabulary/${t}`)
  const due = stats.data?.dueNow ?? 0
  // Phiên luyện tập đang chạy (PracticePanel báo lên)
  const [practicing, setPracticing] = useState(false)
  const onSessionChange = useCallback((running: boolean) => setPracticing(running), [])
  const focus = tab === 'practice' && practicing
  // Khối thống kê đủ của Kho từ: mặc định đóng
  const [statsOpen, setStatsOpen] = useState(false)

  const summary = stats.error ? (
    <ErrorState compact error={stats.error} onRetry={stats.reload} />
  ) : !stats.data ? (
    <Skeleton className="h-12" />
  ) : (
    <StatStrip
      label={L('Word bank summary', 'Tóm tắt kho từ')}
      testId="vocab-summary"
      items={[
        {
          label: L('Due now', 'Cần ôn'),
          value: fmt.number(stats.data.dueNow),
          tone: stats.data.dueNow ? 'accent' : undefined,
        },
        { label: L('Words', 'Số từ'), value: fmt.number(stats.data.total) },
        {
          label: L('Retention', 'Tỉ lệ nhớ'),
          value: stats.data.total ? `${Math.round(stats.data.averageRetention * 100)}%` : '–',
        },
        {
          label: L('Next 7 days', '7 ngày tới'),
          value: fmt.number(stats.data.forecast.slice(0, 7).reduce((s, f) => s + f.count, 0)),
          sub: L('cards', 'thẻ'),
        },
      ]}
      actions={
        tab === 'bank' ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<BarChart3 className="size-4" />}
            aria-expanded={statsOpen}
            onClick={() => setStatsOpen((v) => !v)}
            data-testid="vocab-stats-toggle"
          >
            {L('Detailed numbers', 'Số liệu chi tiết')}
            <ChevronDown className={cx('size-4 transition-transform', statsOpen && 'rotate-180')} />
          </Button>
        ) : undefined
      }
    />
  )

  return (
    <div data-testid="page-vocabulary">
      {!focus && (
        <>
          <PageHeader
            icon={<Library />}
            title={L('Vocabulary', 'Từ vựng')}
            subtitle={L(
              'Every word you save gets a review date just before you would forget it.',
              'Từ đã lưu sẽ được hẹn ngày ôn đúng lúc bạn sắp quên.',
            )}
            actions={
              <>
                <Button icon={<Plus className="size-4" />} onClick={() => setAdding(true)} data-testid="vocab-add">
                  {L('Add word', 'Thêm từ')}
                </Button>
                <Button
                  variant="primary"
                  icon={<Play className="size-4" />}
                  onClick={() => navigate('/vocabulary/review')}
                  data-testid="vocab-review-start"
                >
                  {due
                    ? L(`Review ${due} ${due === 1 ? 'card' : 'cards'} due`, `Ôn ${due} thẻ cần ôn`)
                    : L('Review', 'Ôn tập')}
                </Button>
              </>
            }
          />

          <div className="mb-5">{summary}</div>
          {tab === 'bank' && statsOpen && stats.data && (
            <div className="mb-6">
              <StatsHeader stats={stats.data} />
            </div>
          )}
        </>
      )}

      <TabList<Tab>
        className="mb-5"
        value={tab}
        onChange={goTab}
        items={[
          { value: 'bank', label: L('Word bank', 'Kho từ'), count: stats.data?.total },
          { value: 'levels', label: L('By level (A1–C2)', 'Theo cấp độ (A1–C2)') },
          { value: 'practice', label: L('Practice', 'Luyện tập') },
          {
            value: 'dictionary',
            label: (
              <span className="flex items-center gap-1.5">
                <BookOpen className="size-4" />
                {L('Dictionary', 'Từ điển')}
              </span>
            ),
          },
        ]}
      />

      {tab === 'bank' && (
        <WordBank version={version} onOpen={setDetail} onAdd={() => setAdding(true)} onChanged={bump} />
      )}
      {tab === 'levels' && <LevelsPanel onAdded={bump} onOpen={setDetail} />}
      {tab === 'practice' && <PracticePanel onGoToBank={() => goTab('bank')} onSessionChange={onSessionChange} />}
      {tab === 'dictionary' && <DictionaryPanel initialWord={lookup || undefined} onSaved={bump} />}

      <WordDetail
        item={editing ? null : detail}
        onClose={closeDetail}
        onEdit={(v) => setEditing(v)}
        onChanged={(v) => {
          setDetail(v)
          bump()
        }}
        onDeleted={() => {
          closeDetail()
          bump()
        }}
      />
      <WordEditor
        open={adding || !!editing}
        item={editing}
        onClose={() => {
          setAdding(false)
          setEditing(null)
          dropAddParam()
        }}
        onSaved={(v) => {
          if (editing) setDetail(v)
          dropAddParam()
          setAdding(false)
          setEditing(null)
          bump()
        }}
      />
    </div>
  )
}
