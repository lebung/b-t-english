// Từ theo cấp CEFR (LevelsPanel của desktop): duyệt gói từ A1 → C2, thêm 20 từ thông dụng kế tiếp
// Gói từ 1,5 MB chỉ tải khi mở màn này
import { BookmarkPlus, CheckCircle2, Plus, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { posLabel } from '@shared/roomText'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorState,
  Input,
  ListCard,
  Notice,
  ProgressBar,
  Spinner,
  Toggle,
  cx,
} from '../../../components/ui'
import { loadCefrPack, type CefrPack } from '../../../lib/en-core/cefr'
import { skillLevel } from '../../../lib/en-core/common'
import {
  importManyRows,
  levelPackInputs,
  levelWords,
  saveWordRows,
  savedKeys,
  wordKey,
} from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { BottomBar, SpeakButton } from './parts'
import { WordSheet, type WordTarget } from './WordSheet'

const PAGE = 40

export default function VocabLevels() {
  usePageTitle('Từ theo cấp độ', { back: '/vocab' })
  const cache = useApp((s) => s.cache)
  const [pack, setPack] = useState<CefrPack | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [cefr, setCefr] = useState<Cefr>(() => skillLevel(cache, 'vocabulary').cefr)
  const [query, setQuery] = useState('')
  const [unsavedOnly, setUnsavedOnly] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [message, setMessage] = useState<string | null>(null)
  const [target, setTarget] = useState<WordTarget | null>(null)
  const navigate = useNavigate()

  const load = () => {
    setLoadError(false)
    loadCefrPack()
      .then(setPack)
      .catch(() => setLoadError(true))
  }
  useEffect(load, [])

  const saved = useMemo(() => savedKeys(cache), [cache])
  const page = useMemo(
    () => (pack ? levelWords(pack, saved, { cefr, query, unsavedOnly, offset: 0, limit }) : null),
    [pack, saved, cefr, query, unsavedOnly, limit],
  )

  const addNext = () => {
    if (!pack) return
    const inputs = levelPackInputs(pack, saved, cefr, 20)
    if (!inputs.length) return setMessage(`Bạn đã có hết từ của cấp ${cefr}.`)
    const res = importManyRows(cache, inputs, new Date())
    useApp.getState().commit(res.rows)
    setMessage(
      `Đã thêm ${res.added} từ ${cefr}: ${inputs
        .slice(0, 8)
        .map((i) => i.word)
        .join(', ')}${inputs.length > 8 ? '…' : ''}`,
    )
  }

  const addOne = (word: string) => {
    if (!pack) return
    const w = pack.lookup(word)
    if (!w) return
    const res = saveWordRows(
      cache,
      {
        word: w.w,
        ipa: w.ipa,
        pos: w.pos.join(', '),
        meaningVi: w.vi.join('; '),
        examples: (w.ex ?? []).map((e) => `${e.en} — ${e.vi}`),
        cefr: w.cefr,
        topic: `CEFR ${w.cefr}`,
        sourceModule: 'dictionary',
      },
      new Date(),
    )
    useApp.getState().commit(res.rows)
  }

  // Bấm một dòng: từ đã có mở trang từ, từ chưa có mở bảng tra (nghe, xem ví dụ, lưu)
  const openWord = (word: string) => {
    const key = wordKey(word)
    if (saved.has(key)) return navigate(`/vocab/word/${encodeURIComponent(key)}`)
    const w = pack?.lookup(word)
    setTarget({
      word,
      sourceModule: 'dictionary',
      entry: w
        ? {
            word: w.w,
            ipa: w.ipa || '-',
            pos: w.pos.join(', ') || '-',
            meaningVi: w.vi.join('; '),
            meaningEn: '',
            example: (w.ex ?? []).map((e) => `${e.en} — ${e.vi}`)[0] ?? '',
            cefr: w.cefr,
            topic: `CEFR ${w.cefr}`,
          }
        : undefined,
    })
  }

  if (loadError)
    return <ErrorState message="Không tải được gói từ theo cấp độ. Kiểm tra mạng rồi bấm Thử lại." onRetry={load} />
  if (!page)
    return (
      <Card className="flex items-center gap-3">
        <Spinner />
        <span className="text-body text-muted">Đang tải gói từ A1 → C2…</span>
      </Card>
    )

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        {CEFR_LEVELS.map((lv) => {
          const info = page.levels.find((x) => x.cefr === lv)
          return (
            <button
              key={lv}
              type="button"
              aria-pressed={cefr === lv}
              onClick={() => {
                setCefr(lv)
                setLimit(PAGE)
                setMessage(null)
              }}
              className={cx(
                'min-h-16 rounded-card border p-2.5 text-left',
                cefr === lv ? 'border-accent bg-accent/10' : 'border-line bg-surface',
              )}
            >
              <div className="font-semibold">{lv}</div>
              <div className="text-caption text-muted">{info ? `${info.saved}/${info.total}` : '…'}</div>
              {info && <ProgressBar value={info.saved / (info.total || 1)} tone="success" className="mt-1" />}
            </button>
          )
        })}
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 size-5 text-faint" />
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Tìm từ hoặc nghĩa"
          className="pl-10"
          aria-label="Tìm từ hoặc nghĩa"
        />
      </div>
      <Toggle checked={unsavedOnly} onChange={setUnsavedOnly} label="Chỉ hiện từ chưa có trong kho" />
      {message && <Notice tone="info">{message}</Notice>}

      {page.items.length === 0 ? (
        <Empty>Không có từ phù hợp.</Empty>
      ) : (
        <>
          <div className="px-1 text-caption text-faint">{page.total} từ, từ thông dụng nhất đứng trước</div>
          <ListCard>
            {page.items.map((w) => (
              <div key={w.word} className="flex items-start gap-1 py-1 pl-1 pr-2" data-testid="level-word">
                <button
                  type="button"
                  onClick={() => openWord(w.word)}
                  aria-label={`Xem từ ${w.word}`}
                  className="min-w-0 flex-1 rounded-control px-3 py-1.5 text-left active:bg-surface-2"
                >
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-display text-body-lg font-semibold">{w.word}</span>
                    {w.ipa && <span className="font-mono text-body text-muted">{w.ipa}</span>}
                    <span className="text-caption italic text-faint">{posLabel(w.pos)}</span>
                  </span>
                  <span className="block text-body text-muted">{w.meaningsVi.join('; ')}</span>
                  {w.examples[0] && (
                    <span className="mt-1 block text-caption text-faint">
                      <span className="italic">{w.examples[0].en}</span> — {w.examples[0].vi}
                    </span>
                  )}
                </button>
                <SpeakButton text={w.word} />
                {w.saved ? (
                  <Chip tone="success" className="mt-3">
                    <CheckCircle2 className="size-3" /> đã có
                  </Chip>
                ) : (
                  <button
                    type="button"
                    aria-label={`Lưu ${w.word}`}
                    onClick={() => addOne(w.word)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-accent active:bg-surface-2"
                  >
                    <Plus className="size-5" />
                  </button>
                )}
              </div>
            ))}
          </ListCard>
          {page.total > page.items.length && (
            <Button className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Xem thêm
            </Button>
          )}
        </>
      )}
      <p className="px-1 text-caption text-faint">
        Nguồn: CEFR-J Wordlist 1.5 (Tono Lab, TUFS) · Octanove C1/C2 · NGSL 1.2 · Wiktionary tiếng Việt (kaikki.org) ·
        Tatoeba (CC BY 2.0 FR). Giấy phép: CC BY-SA 4.0.
      </p>
      <BottomBar>
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          icon={<BookmarkPlus className="size-5" />}
          onClick={addNext}
        >
          Thêm 20 từ {cefr} tiếp theo
        </Button>
      </BottomBar>
      <WordSheet target={target} level={cefr} onClose={() => setTarget(null)} />
    </div>
  )
}
