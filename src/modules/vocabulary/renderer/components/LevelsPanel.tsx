// Từ vựng theo cấp CEFR (CEFR-J/Octanove, NGSL, nghĩa Wiktionary, ví dụ Tatoeba); thêm từ vào sổ
// Mỗi dòng lưu được từng từ và bấm để mở: từ đã có mở chi tiết từ, từ chưa có mở Từ điển (PLAN 4.7)
import { BookmarkPlus, CheckCircle2, Search } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import type { LevelWord, VocabItem } from '@shared/types'
import { CEFR_LEVELS } from '@shared/content'
import {
  Badge,
  Button,
  CefrBadge,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingBlock,
  ProgressBar,
  Toggle,
  cx,
} from '@/components/ui'
import { SpeakButton } from '@/components/learning'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { posLabel } from '@/lib/displayText'
import { useApp, useLang } from '@/lib/store'
import { levelWordToSave, pickLevelExample } from '../lib/levelWords'

const PAGE = 30

// Duyệt từ theo cấp CEFR và thêm vào sổ
export function LevelsPanel({ onAdded, onOpen }: { onAdded: () => void; onOpen: (item: VocabItem) => void }) {
  const L = useL()
  const lang = useLang()
  const navigate = useNavigate()
  // Từ đang lưu lẻ và từ vừa lưu (hiện "đã có" ngay, trước khi danh sách tải lại)
  const [savingWord, setSavingWord] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState<Set<string>>(() => new Set())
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

  // Lưu đúng một từ đang thấy
  const saveOne = async (w: LevelWord) => {
    setSavingWord(w.word)
    try {
      const res = await api('vocab:save', levelWordToSave(w))
      setJustSaved((prev) => new Set(prev).add(w.word))
      useApp.getState().toast({
        kind: 'success',
        title: res.created
          ? L(`Saved “${w.word}”`, `Đã lưu “${w.word}”`)
          : L(`“${w.word}” is already in your word bank`, `“${w.word}” đã có trong kho từ`),
      })
      void useApp.getState().refreshGame()
      onAdded()
      void page.reload()
    } catch (e) {
      useApp.getState().toast({ kind: 'error', title: toApiError(e).message })
    } finally {
      setSavingWord(null)
    }
  }

  // Mở một từ: đã có trong kho thì mở chi tiết từ, chưa có thì tra ở Từ điển
  const openWord = async (w: LevelWord, saved: boolean) => {
    if (saved) {
      try {
        const res = await api('vocab:list', { query: w.word, limit: 500 })
        const item = res.items.find((x) => x.word.trim().toLowerCase() === w.word.trim().toLowerCase())
        if (item) {
          onOpen(item)
          return
        }
      } catch {
        // không đọc được kho thì tra từ điển như từ chưa có
      }
    }
    navigate(`/vocabulary/dictionary?lookup=${encodeURIComponent(w.word)}`)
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
            {page.data.items.map((w) => {
              const saved = w.saved || justSaved.has(w.word)
              const ex = pickLevelExample(w.examples)
              return (
                <li
                  key={w.word}
                  className={cx(
                    'flex items-start gap-1 rounded-card border p-1.5',
                    saved ? 'border-success/30 bg-success/5' : 'border-line',
                  )}
                  data-testid="vocab-level-word"
                >
                  <button
                    type="button"
                    onClick={() => void openWord(w, saved)}
                    className="min-w-0 flex-1 rounded-control p-1.5 text-left transition-colors hover:bg-surface-2"
                    data-testid="vocab-level-open"
                    title={saved ? L('Open word', 'Mở từ') : L('Look up in the dictionary', 'Tra trong Từ điển')}
                  >
                    <span className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-body-lg font-semibold">{w.word}</span>
                      {w.ipa && <span className="font-mono text-caption text-muted">{w.ipa}</span>}
                      <span className="text-caption text-faint">{w.pos.map((p) => posLabel(p, lang)).join(', ')}</span>
                    </span>
                    <span className="mt-0.5 block text-body">{w.meaningsVi.join('; ')}</span>
                    {ex && (
                      <span className="mt-1 block text-caption text-muted" title={`Tatoeba ${ex.source}`}>
                        <span className="italic">{ex.en}</span> — {ex.vi}
                      </span>
                    )}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5 pt-1">
                    <SpeakButton text={w.word} />
                    {saved ? (
                      <Badge tone="success" className="mx-1">
                        <CheckCircle2 className="size-3" /> {L('in bank', 'đã có')}
                      </Badge>
                    ) : (
                      <IconButton
                        label={L(`Save “${w.word}” to word bank`, `Lưu “${w.word}” vào kho từ`)}
                        onClick={() => void saveOne(w)}
                        disabled={savingWord !== null}
                        data-testid="vocab-level-save"
                      >
                        <BookmarkPlus className="size-4" />
                      </IconButton>
                    )}
                  </div>
                </li>
              )
            })}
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
