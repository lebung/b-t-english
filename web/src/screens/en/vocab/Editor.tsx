// Thêm/sửa từ (WordEditor của desktop): tra từ điển trong máy hoặc AI để điền sẵn, rồi tự chỉnh
import { Search, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { splitList } from '@modules/vocabulary/renderer/lib/practice'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Input, NotFoundState, Notice } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { lookupWord } from '../../../lib/en-core/ai'
import { applyRows } from '../../../lib/sync'
import { loadCefrPack } from '../../../lib/en-core/cefr'
import { skillLevel } from '../../../lib/en-core/common'
import {
  aiEntry,
  getItem,
  lookupOffline,
  saveWordRows,
  topicsOf,
  updateWordRows,
  vocabItems,
  wordKey,
  type DictEntry,
} from '../../../lib/en-core/vocab'
import { client, useApp } from '../../../store'
import { BottomBar } from './parts'

interface Draft {
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  examples: string
  context: string
  collocations: string
  idioms: string
  phrasalVerbs: string
  cefr: Cefr | ''
  topic: string
  notes: string
}

const EMPTY: Draft = {
  word: '',
  ipa: '',
  pos: '',
  meaningVi: '',
  meaningEn: '',
  examples: '',
  context: '',
  collocations: '',
  idioms: '',
  phrasalVerbs: '',
  cefr: '',
  topic: '',
  notes: '',
}

const AREA =
  'w-full rounded-control border border-line border-b-line-control bg-surface-2 px-3 py-2 text-base text-text outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent'
const SELECT =
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-accent'

export default function WordEditor() {
  const { key } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const editing = useMemo(() => (key ? getItem(cache, key, new Date()) : null), [cache, key])
  usePageTitle(key ? 'Sửa từ' : 'Thêm từ', {
    back: key ? `/vocab/word/${encodeURIComponent(key)}` : '/vocab',
    focus: true,
  })
  const topics = useMemo(() => topicsOf(vocabItems(cache, new Date())), [cache])
  const [d, setD] = useState<Draft>(() => ({ ...EMPTY, word: params.get('word') ?? '' }))
  const [loaded, setLoaded] = useState(false)
  const [busy, setBusy] = useState<'' | 'offline' | 'ai'>('')
  const [message, setMessage] = useState<{ tone: 'info' | 'warning' | 'danger'; text: string } | null>(null)
  const level = skillLevel(cache, 'vocabulary').cefr

  useEffect(() => {
    if (!editing || loaded) return
    setD({
      word: editing.word,
      ipa: editing.ipa,
      pos: editing.pos,
      meaningVi: editing.meaningVi,
      meaningEn: editing.meaningEn,
      examples: editing.examples.join('\n'),
      context: editing.context,
      collocations: editing.collocations.join('\n'),
      idioms: editing.idioms.join('\n'),
      phrasalVerbs: editing.phrasalVerbs.join('\n'),
      cefr: editing.cefr ?? '',
      topic: editing.topic,
      notes: editing.notes,
    })
    setLoaded(true)
  }, [editing, loaded])

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }))
  const exists = !key && d.word.trim() ? getItem(cache, wordKey(d.word), new Date()) : null

  // Điền chỗ trống từ kết quả tra
  const fill = (e: DictEntry) =>
    setD((x) => ({
      ...x,
      ipa: x.ipa || (e.ipa === '-' ? '' : e.ipa),
      pos: x.pos || (e.pos === '-' ? '' : e.pos),
      meaningVi: x.meaningVi || e.meaningVi,
      meaningEn: x.meaningEn || e.meaningEn,
      examples: x.examples || e.example,
      collocations: x.collocations || (e.collocations ?? []).join('\n'),
      cefr: x.cefr || e.cefr || '',
      topic: x.topic || (e.topic && e.topic !== 'general' ? e.topic : ''),
    }))

  const lookup = async (useAi: boolean) => {
    const word = d.word.trim()
    if (!word) return
    setMessage(null)
    setBusy(useAi ? 'ai' : 'offline')
    try {
      if (!useAi) {
        const pack = await loadCefrPack().catch(() => null)
        const hit = lookupOffline(word, pack)
        if (hit) {
          fill(hit.entry)
          setMessage({ tone: 'info', text: 'Đã điền từ từ điển trong máy. Bạn có thể sửa lại.' })
        } else setMessage({ tone: 'warning', text: 'Từ điển trong máy không có từ này. Thử tra bằng AI.' })
      } else {
        const info = await lookupWord(client, word, level, d.context)
        fill(aiEntry(info))
        if (info.examples.length > 1 && !d.examples)
          setD((x) => ({ ...x, examples: info.examples.slice(0, 4).join('\n') }))
        setMessage({
          tone: 'info',
          text: info.note ? `AI: ${info.note}` : 'Đã điền bằng AI. Kiểm tra lại trước khi lưu.',
        })
      }
    } catch (e) {
      setMessage({ tone: 'danger', text: aiErrorText(e) })
    } finally {
      setBusy('')
    }
  }

  const save = () => {
    const word = d.word.trim()
    if (!word) return setMessage({ tone: 'danger', text: 'Hãy nhập từ.' })
    if (!d.meaningVi.trim() && !d.meaningEn.trim())
      return setMessage({ tone: 'danger', text: 'Hãy nhập nghĩa tiếng Việt hoặc tiếng Anh.' })
    const common = {
      ipa: d.ipa.trim(),
      pos: d.pos.trim(),
      meaningVi: d.meaningVi.trim(),
      meaningEn: d.meaningEn.trim(),
      examples: splitList(d.examples),
      context: d.context.trim().slice(0, 500),
      collocations: splitList(d.collocations, true),
      idioms: splitList(d.idioms),
      phrasalVerbs: splitList(d.phrasalVerbs, true),
      cefr: d.cefr || null,
      topic: d.topic.trim(),
      notes: d.notes.trim(),
    }
    try {
      const now = new Date()
      if (editing) {
        useApp.getState().commit(updateWordRows(cache, editing.key, common, now))
        navigate(`/vocab/word/${encodeURIComponent(editing.key)}`, { replace: true })
      } else {
        const res = saveWordRows(cache, { word, sourceModule: 'manual', ...common }, now)
        // từ đã có: ghi đè các trường người dùng vừa sửa
        const rows =
          res.created || !cache
            ? res.rows
            : [...res.rows, ...updateWordRows(applyRows(cache, res.rows), res.key, common, now)]
        useApp.getState().commit(rows)
        navigate(`/vocab/word/${encodeURIComponent(res.key)}`, { replace: true })
      }
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof Error ? e.message : 'Không lưu được.' })
    }
  }

  if (key && !editing)
    return (
      <NotFoundState
        title="Không tìm thấy từ"
        message="Có thể từ đã bị xóa trên máy khác."
        backTo="/vocab"
        backLabel="Về kho từ"
      />
    )

  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <Input
          label="Từ hoặc cụm từ"
          value={d.word}
          onChange={(e) => set('word', e.target.value)}
          disabled={!!editing}
          autoCapitalize="none"
          autoCorrect="off"
          maxLength={80}
        />
        {exists && (
          <Notice tone="info">Từ này đã có trong kho. Lưu sẽ gộp thông tin mới vào từ cũ, lịch ôn giữ nguyên.</Notice>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            icon={<Search className="size-4" />}
            loading={busy === 'offline'}
            disabled={!d.word.trim() || !!busy}
            onClick={() => void lookup(false)}
          >
            Tra offline
          </Button>
          <Button
            icon={<Sparkles className="size-4" />}
            loading={busy === 'ai'}
            disabled={!d.word.trim() || !!busy}
            onClick={() => void lookup(true)}
          >
            Tra bằng AI
          </Button>
        </div>
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </Card>

      <Card className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <Input label="Phiên âm" value={d.ipa} onChange={(e) => set('ipa', e.target.value)} />
          <Input label="Từ loại" value={d.pos} onChange={(e) => set('pos', e.target.value)} />
        </div>
        <Field label="Nghĩa tiếng Việt">
          <textarea rows={2} className={AREA} value={d.meaningVi} onChange={(e) => set('meaningVi', e.target.value)} />
        </Field>
        <Field label="Nghĩa tiếng Anh">
          <textarea rows={2} className={AREA} value={d.meaningEn} onChange={(e) => set('meaningEn', e.target.value)} />
        </Field>
        <Field label="Câu ví dụ (mỗi dòng một câu)">
          <textarea rows={3} className={AREA} value={d.examples} onChange={(e) => set('examples', e.target.value)} />
        </Field>
        <Field label="Ngữ cảnh gặp từ">
          <textarea rows={2} className={AREA} value={d.context} onChange={(e) => set('context', e.target.value)} />
        </Field>
        <Field label="Ghi chú">
          <textarea rows={3} className={AREA} value={d.notes} onChange={(e) => set('notes', e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Cấp độ">
            <select className={SELECT} value={d.cefr} onChange={(e) => set('cefr', e.target.value as Cefr | '')}>
              <option value="">Chưa rõ</option>
              {CEFR_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Chủ đề">
            <input
              className={`${AREA} h-11`}
              list="vocab-topics"
              value={d.topic}
              onChange={(e) => set('topic', e.target.value)}
            />
            <datalist id="vocab-topics">
              {topics.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
        </div>
        <details className="rounded-control border border-line px-3">
          <summary className="flex min-h-11 items-center text-sm text-muted">Cụm từ, thành ngữ, cụm động từ</summary>
          <div className="space-y-3 pb-3">
            <Field label="Cụm từ hay đi kèm (mỗi dòng hoặc dấu phẩy)">
              <textarea
                rows={2}
                className={AREA}
                value={d.collocations}
                onChange={(e) => set('collocations', e.target.value)}
              />
            </Field>
            <Field label="Thành ngữ (mỗi dòng một câu)">
              <textarea rows={2} className={AREA} value={d.idioms} onChange={(e) => set('idioms', e.target.value)} />
            </Field>
            <Field label="Cụm động từ">
              <textarea
                rows={2}
                className={AREA}
                value={d.phrasalVerbs}
                onChange={(e) => set('phrasalVerbs', e.target.value)}
              />
            </Field>
          </div>
        </details>
      </Card>

      <BottomBar>
        <Button variant="primary" size="lg" className="w-full" onClick={save} disabled={!d.word.trim()}>
          {editing ? 'Lưu thay đổi' : 'Lưu vào kho từ'}
        </Button>
      </BottomBar>
    </div>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-footnote text-muted">{label}</span>
      {children}
    </label>
  )
}
