// Bảng tra một từ (dùng ở từ điển và khi chạm từ trong bài đọc): offline → gói CEFR → AI, nghe, lưu vào kho
import { BookmarkPlus, CheckCircle2, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { posLabel } from '@shared/roomText'
import { Link } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { Button, Chip, Notice, Sheet, Spinner } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { lookupWord } from '../../../lib/en-core/ai'
import { loadCefrPack } from '../../../lib/en-core/cefr'
import {
  aiEntry,
  entryToSave,
  getItem,
  lookupOffline,
  saveWordRows,
  wordKey,
  type DictEntry,
} from '../../../lib/en-core/vocab'
import { client, useApp } from '../../../store'
import { SpeakButton } from './parts'

export interface WordTarget {
  word: string
  /** Câu chứa từ (lưu làm ngữ cảnh và gửi cho AI). */
  context?: string
  /** Mục có sẵn (glossary bài đọc) thì hiện ngay. */
  entry?: DictEntry
  sourceModule: string
  sourceRef?: string
}

export function WordSheet({ target, level, onClose }: { target: WordTarget | null; level: Cefr; onClose: () => void }) {
  const cache = useApp((s) => s.cache)
  const [entry, setEntry] = useState<DictEntry | null>(null)
  const [state, setState] = useState<'idle' | 'loading' | 'missing' | 'ai'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [savedNow, setSavedNow] = useState<string | null>(null)
  const word = target?.word.trim() ?? ''

  useEffect(() => {
    setEntry(null)
    setError(null)
    setSavedNow(null)
    if (!target || !word) return
    if (target.entry) {
      setEntry(target.entry)
      setState('idle')
      return
    }
    let alive = true
    const quick = lookupOffline(word)
    if (quick) {
      setEntry(quick.entry)
      setState('idle')
      return
    }
    setState('loading')
    loadCefrPack()
      .catch(() => null)
      .then((pack) => {
        if (!alive) return
        const hit = lookupOffline(word, pack)
        if (hit) {
          setEntry(hit.entry)
          setState('idle')
        } else setState('missing')
      })
    return () => {
      alive = false
    }
  }, [target, word])

  const askAi = async () => {
    setState('ai')
    setError(null)
    try {
      setEntry(aiEntry(await lookupWord(client, word, level, target?.context ?? '')))
      setState('idle')
    } catch (e) {
      setError(aiErrorText(e))
      setState('missing')
    }
  }

  const existing = entry ? getItem(cache, wordKey(entry.word), new Date()) : null
  const save = () => {
    if (!entry || !target) return
    const input = entryToSave(entry, target.sourceModule, {
      ...(target.sourceRef ? { sourceRef: target.sourceRef } : {}),
      ...(target.context ? { context: target.context.slice(0, 500) } : {}),
      ...(target.context && !entry.example ? { examples: [target.context.slice(0, 300)] } : {}),
    })
    const res = saveWordRows(cache, input, new Date())
    useApp.getState().commit(res.rows)
    setSavedNow(
      res.created ? 'Đã lưu vào kho từ. Từ sẽ xuất hiện khi ôn thẻ.' : 'Từ đã có trong kho, đã bổ sung thông tin mới.',
    )
  }

  return (
    <Sheet open={!!target} onClose={onClose} title={entry?.word ?? word}>
      {state === 'loading' && (
        <div className="flex items-center gap-2 py-4 text-body text-muted">
          <Spinner /> Đang tra từ…
        </div>
      )}
      {entry && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 text-body text-muted">
              {entry.ipa && entry.ipa !== '-' && <span className="mr-2 font-mono">{entry.ipa}</span>}
              {posLabel(entry.pos) && <span className="mr-2 italic">{posLabel(entry.pos)}</span>}
              {entry.cefr && <Chip tone="accent">{entry.cefr}</Chip>}
            </div>
            <SpeakButton text={entry.word} />
          </div>
          {entry.meaningVi && <p className="text-body-lg">{entry.meaningVi}</p>}
          {entry.meaningEn && <p className="text-body text-muted">{entry.meaningEn}</p>}
          {entry.example && <p className="text-body italic text-muted">“{entry.example}”</p>}
          {(entry.collocations ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(entry.collocations ?? []).map((c) => (
                <Chip key={c}>{c}</Chip>
              ))}
            </div>
          )}
        </div>
      )}
      {(state === 'missing' || state === 'ai') && !entry && (
        <div className="space-y-3">
          <p className="text-body text-muted">Từ điển trong máy chưa có “{word}”. Hỏi AI để tra nghĩa theo ngữ cảnh.</p>
          <Button
            variant="primary"
            className="w-full"
            icon={<Sparkles className="size-4" />}
            loading={state === 'ai'}
            onClick={() => void askAi()}
          >
            Tra bằng AI
          </Button>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {target?.context && entry && (
        <p className="mt-3 border-l-2 border-line pl-3 text-caption text-faint">{target.context}</p>
      )}
      {entry && (
        <div className="mt-4 space-y-2">
          {savedNow ? (
            <Notice tone="info">{savedNow}</Notice>
          ) : existing ? (
            <Link
              to={`/vocab/word/${encodeURIComponent(existing.key)}`}
              className="flex min-h-11 items-center gap-2 text-body text-success"
            >
              <CheckCircle2 className="size-4" /> Đã có trong kho từ – xem chi tiết
            </Link>
          ) : null}
          {!savedNow && (
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              icon={<BookmarkPlus className="size-5" />}
              onClick={save}
            >
              {existing ? 'Lưu thêm ngữ cảnh' : 'Lưu vào kho từ'}
            </Button>
          )}
          {state !== 'ai' && !target?.entry && (
            <Button
              variant="ghost"
              className="w-full"
              icon={<Sparkles className="size-4" />}
              onClick={() => void askAi()}
            >
              Hỏi AI nghĩa theo ngữ cảnh
            </Button>
          )}
        </div>
      )}
    </Sheet>
  )
}
