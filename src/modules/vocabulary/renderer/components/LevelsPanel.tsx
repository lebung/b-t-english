// Từ vựng theo cấp CEFR (CEFR-J/Octanove, NGSL, nghĩa Wiktionary, ví dụ Tatoeba); thêm từ vào sổ
import { BookmarkPlus, CheckCircle2, Search } from 'lucide-react'
import { useState } from 'react'
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'
import {
  Badge,
  Button,
  CefrBadge,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  ProgressBar,
  Toggle,
  cx,
} from '@/components/ui'
import { SpeakButton } from '@/components/learning'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'

const PAGE = 30

// Duyệt từ theo cấp CEFR và thêm vào sổ
export function LevelsPanel({ onAdded }: { onAdded: () => void }) {
  const L = useL()
  const [cefr, setCefr] = useState<Cefr>('A1')
  const [query, setQuery] = useState('')
  const [unsavedOnly, setUnsavedOnly] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [adding, setAdding] = useState(false)
  // Tải danh sách từ theo cấp độ và từ khóa
  const page = useApi('vocab:levelWords', { cefr, query: query.trim() || undefined, unsavedOnly, offset: 0, limit }, [
    cefr,
    query,
    unsavedOnly,
    limit,
  ])

  // Thêm các từ kế tiếp chưa có vào sổ
  const add = async (count: number) => {
    setAdding(true)
    try {
      const res = await api('vocab:addLevelWords', { cefr, count })
      useApp.getState().toast({
        kind: 'success',
        title: res.added
          ? L(`Added ${res.added} words to your bank`, `Đã thêm ${res.added} từ vào kho`)
          : L('You already have every word of this level', 'Bạn đã có hết từ của cấp này'),
        body: res.words.slice(0, 8).join(', '),
      })
      onAdded()
      await page.reload()
    } catch (e) {
      useApp.getState().toast({ kind: 'error', title: toApiError(e).message })
    } finally {
      setAdding(false)
    }
  }

  const levels = page.data?.levels
  return (
    <div className="space-y-4" data-testid="vocab-levels">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {CEFR_LEVELS.map((lv) => {
          const info = levels?.find((x) => x.cefr === lv)
          return (
            <button
              key={lv}
              type="button"
              onClick={() => {
                setCefr(lv)
                setLimit(PAGE)
              }}
              aria-pressed={cefr === lv}
              data-testid={`vocab-level-${lv}`}
              className={cx(
                'rounded-card border p-3 text-left transition',
                cefr === lv ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong',
              )}
            >
              <CefrBadge level={lv} />
              <div className="mt-1 text-caption text-muted tabular-nums">
                {info ? `${info.saved}/${info.total}` : '…'}
              </div>
              {info && <ProgressBar value={info.saved} max={info.total || 1} className="mt-1 h-1" tone="success" />}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L('Search a word or meaning…', 'Tìm từ hoặc nghĩa…')}
            className="pl-9"
            aria-label={L('Search a word or meaning', 'Tìm từ hoặc nghĩa')}
          />
        </div>
        <label className="flex items-center gap-2 text-body text-muted">
          <Toggle checked={unsavedOnly} onChange={setUnsavedOnly} label={L('Only new words', 'Chỉ từ chưa có')} />
          {L('Only new words', 'Chỉ từ chưa có')}
        </label>
        <Button
          variant="primary"
          icon={<BookmarkPlus className="size-4" />}
          loading={adding}
          onClick={() => void add(20)}
          data-testid="vocab-add-level"
        >
          {L(`Add the next 20 ${cefr} words`, `Thêm 20 từ ${cefr} tiếp theo`)}
        </Button>
      </div>

      {page.error ? (
        <ErrorState error={page.error} onRetry={page.reload} />
      ) : !page.data ? (
        <LoadingBlock rows={5} />
      ) : page.data.items.length === 0 ? (
        <EmptyState
          title={L('No words match', 'Không có từ phù hợp')}
          action={
            <Button
              onClick={() => {
                setQuery('')
                setUnsavedOnly(false)
              }}
            >
              {L('Clear search', 'Xóa tìm kiếm')}
            </Button>
          }
        />
      ) : (
        <>
          <div className="text-caption text-muted">
            {L(`${page.data.total} words, most frequent first`, `${page.data.total} từ, từ thông dụng nhất đứng trước`)}
          </div>
          <ul className="grid gap-2 lg:grid-cols-2">
            {page.data.items.map((w) => (
              <li
                key={w.word}
                className={cx('rounded-card border p-3', w.saved ? 'border-success/30 bg-success/5' : 'border-line')}
                data-testid="vocab-level-word"
              >
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{w.word}</span>
                  {w.ipa && <span className="font-mono text-caption text-muted">{w.ipa}</span>}
                  <SpeakButton text={w.word} />
                  <span className="text-caption text-faint">{w.pos.join(', ')}</span>
                  {w.saved && (
                    <Badge tone="success" className="ml-auto">
                      <CheckCircle2 className="size-3" /> {L('in bank', 'đã có')}
                    </Badge>
                  )}
                </div>
                <div className="mt-1 text-body">{w.meaningsVi.join('; ')}</div>
                {w.examples[0] && (
                  <div className="mt-1.5 text-caption text-muted" title={`Tatoeba ${w.examples[0].source}`}>
                    <span className="italic">{w.examples[0].en}</span> — {w.examples[0].vi}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {page.data.total > page.data.items.length && (
            <div className="text-center">
              <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
                {L('Show more', 'Xem thêm')}
              </Button>
            </div>
          )}
        </>
      )}
      <p className="text-caption text-faint">
        {L('Sources', 'Nguồn')}: CEFR-J Wordlist 1.5 (Tono Lab, TUFS) · Octanove C1/C2 · NGSL 1.2 · Wiktionary tiếng
        Việt (kaikki.org) · Tatoeba (CC BY 2.0 FR). {L('License', 'Giấy phép')}: CC BY-SA 4.0.
      </p>
    </div>
  )
}
