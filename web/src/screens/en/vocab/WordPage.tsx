// Chi tiết một từ (WordDetail của desktop): nghĩa, ví dụ, lịch ôn, yêu thích, sửa, xóa
import { Pencil, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { posLabel, wordTopic } from '@shared/roomText'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, LinkButton, NotFoundState, Notice, Sheet } from '../../../components/ui'
import { deleteWordRows, getItem, SOURCE_LABEL, STATE_LABEL, updateWordRows } from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { dueText, HelpButton, shortDate, SpeakButton } from './parts'

export default function WordPage() {
  const { key = '' } = useParams()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const now = useMemo(() => new Date(), [cache]) // eslint-disable-line react-hooks/exhaustive-deps
  const item = useMemo(() => getItem(cache, key, now), [cache, key, now])
  usePageTitle(item?.word ?? 'Từ vựng', { back: '/vocab' })
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!item)
    return (
      <NotFoundState
        title="Không tìm thấy từ"
        message="Có thể từ đã bị xóa trên máy khác."
        backTo="/vocab"
        backLabel="Về kho từ"
      />
    )

  const toggleFavorite = () => {
    try {
      useApp.getState().commit(updateWordRows(cache, item.key, { isFavorite: !item.isFavorite }, new Date()))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được.')
    }
  }
  const remove = () => {
    useApp.getState().commit(deleteWordRows(cache, item.key, new Date()))
    navigate('/vocab', { replace: true })
  }
  const r = item.review
  const lists: [string, string[]][] = [
    ['Cụm từ hay đi kèm', item.collocations],
    ['Thành ngữ', item.idioms],
    ['Cụm động từ', item.phrasalVerbs],
  ]

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="break-words font-display text-title font-semibold">{item.word}</h1>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-body text-muted">
              {item.ipa && <span className="font-mono">{item.ipa}</span>}
              {posLabel(item.pos) && <span className="italic">{posLabel(item.pos)}</span>}
              {item.cefr && <Chip tone="accent">{item.cefr}</Chip>}
              {item.topic && <Chip>{wordTopic(item.topic)}</Chip>}
            </div>
          </div>
          <SpeakButton text={item.word} />
          <button
            type="button"
            aria-label={item.isFavorite ? 'Bỏ yêu thích' : 'Yêu thích'}
            onClick={toggleFavorite}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-control active:bg-surface-2"
          >
            <Star className={item.isFavorite ? 'size-5 fill-warning text-warning' : 'size-5 text-muted'} />
          </button>
        </div>
        {item.meaningVi && <p className="mt-3 text-body-lg">{item.meaningVi}</p>}
        {item.meaningEn && <p className="mt-1 text-body text-muted">{item.meaningEn}</p>}
      </Card>

      {error && <Notice tone="danger">{error}</Notice>}

      {item.examples.length > 0 && (
        <Card>
          <div className="mb-2 text-body font-semibold">Ví dụ</div>
          <ul className="space-y-2">
            {item.examples.map((ex) => (
              <li key={ex} className="flex items-start gap-1">
                <span className="flex-1 pt-2.5 text-body leading-relaxed">{ex}</span>
                <SpeakButton text={ex.split(' — ')[0] ?? ex} label="Nghe câu ví dụ" />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {item.context && (
        <Card>
          <div className="mb-1 text-body font-semibold">Ngữ cảnh gặp từ</div>
          <p className="text-body italic text-muted">“{item.context}”</p>
        </Card>
      )}

      {lists.some(([, l]) => l.length) && (
        <Card className="space-y-2">
          {lists
            .filter(([, l]) => l.length)
            .map(([label, l]) => (
              <div key={label}>
                <div className="text-caption text-faint">{label}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {l.map((x) => (
                    <Chip key={x}>{x}</Chip>
                  ))}
                </div>
              </div>
            ))}
        </Card>
      )}

      {item.notes && (
        <Card>
          <div className="mb-1 text-body font-semibold">Ghi chú</div>
          <p className="whitespace-pre-wrap text-body">{item.notes}</p>
        </Card>
      )}

      <Card>
        <div className="flex items-center">
          <div className="flex-1 text-body font-semibold">Trí nhớ</div>
          <HelpButton title="Các chỉ số trí nhớ">
            <p>
              <b>Độ bền</b>: số ngày ước tính trước khi khả năng nhớ giảm xuống 90%. <b>Độ khó</b>: 1 (dễ) đến 10 (khó).
            </p>
            <p>
              <b>Khả năng nhớ</b>: xác suất bạn còn nhớ từ này lúc này. <b>Quên</b>: số lần bấm “Quên” khi đã thuộc.
            </p>
          </HelpButton>
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1.5 text-body">
          <Info label="Trạng thái" value={STATE_LABEL[r.state]} />
          <Info label="Lịch ôn" value={dueText(r.dueAt, now)} />
          <Info label="Khả năng nhớ" value={r.reps ? `${Math.round(r.retrievability * 100)}%` : '—'} />
          <Info label="Độ bền" value={r.stability ? `${Math.round(r.stability * 10) / 10} ngày` : '—'} />
          <Info label="Độ khó" value={r.difficulty ? String(Math.round(r.difficulty * 10) / 10) : '—'} />
          <Info label="Số lần ôn / quên" value={`${r.reps} / ${r.lapses}`} />
          <Info label="Lần ôn gần nhất" value={shortDate(r.lastReviewAt)} />
          <Info label="Nguồn" value={SOURCE_LABEL[item.sourceModule] ?? item.sourceModule ?? '—'} />
        </div>
        <div className="mt-1 text-caption text-faint">Thêm ngày {shortDate(item.createdAt)}</div>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <LinkButton
          to={`/vocab/edit/${encodeURIComponent(item.key)}`}
          className="w-full"
          icon={<Pencil className="size-4" />}
        >
          Sửa
        </LinkButton>
        <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirm(true)}>
          Xóa
        </Button>
      </div>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Xóa từ này?">
        <p className="text-body text-muted">
          “{item.word}” và lịch ôn của nó sẽ bị xóa khỏi kho từ trên mọi máy (cả máy tính sau khi đồng bộ).
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Huỷ</Button>
          <Button variant="danger" onClick={remove}>
            Xóa từ
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-caption text-faint">{label}</div>
      <div className="truncate">{value}</div>
    </div>
  )
}
