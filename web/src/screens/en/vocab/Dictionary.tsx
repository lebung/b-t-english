// Từ điển (DictionaryPanel của desktop): duyệt từ điển offline, tra từ bất kỳ (offline → gói CEFR → AI), lưu
import { BookA, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Input } from '../../../components/ui'
import { skillLevel } from '../../../lib/en-core/common'
import { savedKeys, searchDictionary, wordKey } from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { ChipRow, FilterChip } from './parts'
import { WordSheet, type WordTarget } from './WordSheet'

const PAGE = 60

export default function VocabDictionary() {
  usePageTitle('Từ điển', { back: '/vocab' })
  const cache = useApp((s) => s.cache)
  const [params] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const [limit, setLimit] = useState(PAGE)
  const [target, setTarget] = useState<WordTarget | null>(() => {
    const w = params.get('word')
    return w ? { word: w, sourceModule: 'dictionary' } : null
  })
  const level = skillLevel(cache, 'vocabulary').cefr
  const saved = useMemo(() => savedKeys(cache), [cache])
  const result = useMemo(() => searchDictionary(query, limit, cefr || undefined), [query, limit, cefr])
  const term = query.trim()
  const exact = result.items.some((e) => wordKey(e.word) === wordKey(term))

  return (
    <div className="space-y-3">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault()
          if (term) setTarget({ word: term, sourceModule: 'dictionary' })
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-3 size-5 text-faint" />
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Nhập từ tiếng Anh hoặc nghĩa tiếng Việt"
          className="pl-10"
          aria-label="Tra từ"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
        />
      </form>
      <ChipRow>
        <FilterChip active={!cefr} onClick={() => setCefr('')}>
          Mọi cấp
        </FilterChip>
        {CEFR_LEVELS.map((c) => (
          <FilterChip key={c} active={cefr === c} onClick={() => setCefr(c)}>
            {c}
          </FilterChip>
        ))}
      </ChipRow>

      {term && !exact && (
        <Button
          variant="primary"
          className="w-full"
          onClick={() => setTarget({ word: term, sourceModule: 'dictionary' })}
        >
          Tra “{term.slice(0, 40)}”
        </Button>
      )}

      {result.items.length === 0 ? (
        <Empty icon={<BookA className="size-8" />}>
          {term
            ? 'Từ điển offline không có từ khớp. Bấm “Tra” để tìm trong gói từ CEFR hoặc hỏi AI.'
            : 'Từ điển offline trống.'}
        </Empty>
      ) : (
        <>
          <div className="px-1 text-caption text-faint">{result.total} mục trong từ điển offline</div>
          <Card className="divide-y divide-line p-0">
            {result.items.map((e) => (
              <button
                key={e.word}
                type="button"
                onClick={() => setTarget({ word: e.word, entry: e, sourceModule: 'dictionary' })}
                className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-semibold">{e.word}</span>
                    {e.ipa && <span className="truncate text-caption text-faint">{e.ipa}</span>}
                  </span>
                  <span className="block truncate text-sm text-muted">{e.meaningVi}</span>
                </span>
                {e.cefr && <Chip>{e.cefr}</Chip>}
                {saved.has(wordKey(e.word)) && <Chip tone="success">đã có</Chip>}
              </button>
            ))}
          </Card>
          {result.total > result.items.length && (
            <Button className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Xem thêm
            </Button>
          )}
        </>
      )}
      <WordSheet target={target} level={level} onClose={() => setTarget(null)} />
    </div>
  )
}
