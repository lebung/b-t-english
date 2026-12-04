// Kết quả một bài ISTQB (làm trên điện thoại hay máy tính): điểm, theo chương/cấp K, xem lại từng câu
import { CheckCircle2, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { behaviourOf, breakdown, isCorrect, isSkipped } from '@modules/istqb/shared/analysis'
import { Button, Card, Chip, Empty, SectionTitle, Segmented, Stat, cx } from '../../components/ui'
import { clock, MODE_VI } from '../../lib/istqb'
import { useApp } from '../../store'
import { compareWithPrevious } from '@modules/istqb/shared/compare'
import { usePrefs } from '../../usePrefs'
import { CHAPTER_TITLE, fmtDate, GroupBar, ReviewCard, useIstqb } from './parts'

type Filter = 'all' | 'wrong' | 'skipped' | 'marked'

export default function IstqbResult() {
  const [acct] = usePrefs()
  const { id } = useParams()
  const lang = useApp((s) => s.lang)
  const { attempts } = useIstqb()
  const a = attempts.find((x) => x.id === id)
  const cmp = a
    ? compareWithPrevious(
        a,
        attempts.filter((x) => x.status === 'submitted'),
      )
    : null
  const [filter, setFilter] = useState<Filter>('all')
  const data = useMemo(() => (a ? { ...breakdown([a]), behaviour: behaviourOf(a) } : null), [a])

  if (!a || !data)
    return (
      <Empty
        action={
          <Link to="/istqb/history" className="font-semibold text-accent">
            Về lịch sử
          </Link>
        }
      >
        Không tìm thấy bài này (có thể chưa đồng bộ xong).
      </Empty>
    )
  if (a.status !== 'submitted') return <Empty>Bài này chưa nộp.</Empty>

  const pct = a.maxScore ? Math.round((a.score / a.maxScore) * 100) : 0
  const wrong = a.items.filter((it) => !isCorrect(it) && !isSkipped(it)).length
  const skipped = a.items.filter(isSkipped).length
  const items = a.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) =>
      filter === 'all'
        ? true
        : filter === 'wrong'
          ? !isCorrect(it) && !isSkipped(it)
          : filter === 'skipped'
            ? isSkipped(it)
            : it.marked,
    )

  return (
    <div className="space-y-3">
      <Card className={a.passed ? 'border-success/40' : 'border-danger/40'}>
        <div className="flex items-center gap-3">
          {a.passed ? (
            <CheckCircle2 className="size-10 shrink-0 text-success" />
          ) : (
            <XCircle className="size-10 shrink-0 text-danger" />
          )}
          <div className="min-w-0 flex-1">
            <div className="font-display text-3xl font-semibold" data-testid="istqb-score">
              {a.score}/{a.maxScore}
              <span className="ml-2 text-lg text-muted">{pct}%</span>
            </div>
            <div className={cx('text-sm font-semibold', a.passed ? 'text-success' : 'text-danger')}>
              {a.passed ? 'Đạt' : 'Chưa đạt'} · cần {a.config.passScore}/{a.maxScore}
            </div>
          </div>
        </div>
        {cmp && (
          <p
            className={cx(
              'mt-2 flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium',
              cmp.tone === 'up'
                ? 'bg-success/10 text-success'
                : cmp.tone === 'down'
                  ? 'bg-warning/10 text-warning'
                  : 'bg-surface-2 text-muted',
            )}
            data-testid="istqb-compare"
          >
            {cmp.text}
          </p>
        )}
        <p className="mt-2 text-sm text-muted">{a.config.title}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          <Chip tone="accent">{MODE_VI[a.mode]}</Chip>
          <Chip>{fmtDate(a.submittedAt, lang)}</Chip>
          {a.config.nonNative && <Chip>+25% thời gian</Chip>}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Sai" value={wrong} />
          <Stat label="Bỏ trống" value={skipped} />
          <Stat label="Thời gian" value={clock(a.durationSec)} hint={`/${a.config.minutes} phút`} />
        </div>
        {(data.behaviour.changedCorrectToWrong > 0 || data.behaviour.fastWrong > 0) && (
          <div className="mt-2 space-y-1 text-xs text-warning">
            {data.behaviour.changedCorrectToWrong > 0 && (
              <p>
                Có {data.behaviour.changedCorrectToWrong} câu bạn đổi từ đúng sang sai – giữ lựa chọn đầu khi chưa có lý
                do rõ.
              </p>
            )}
            {data.behaviour.fastWrong > 0 && (
              <p>{data.behaviour.fastWrong} câu K2/K3 sai trong dưới 20 giây – có thể đã đoán vội.</p>
            )}
          </div>
        )}
      </Card>

      <SectionTitle>Theo chương</SectionTitle>
      <Card className="py-2">
        {data.chapters
          .filter((c) => c.answered > 0)
          .map((c) => (
            <GroupBar
              key={c.key}
              label={`${c.key}. ${CHAPTER_TITLE.get(Number(c.key)) ?? ''}`}
              pct={c.pct}
              answered={c.answered}
              sub={`${c.correct}/${c.answered}`}
            />
          ))}
      </Card>
      <SectionTitle>Theo cấp K</SectionTitle>
      <Card className="py-2">
        {data.kLevels
          .filter((k) => k.answered > 0)
          .map((k) => (
            <GroupBar key={k.key} label={k.key} pct={k.pct} answered={k.answered} sub={`${k.correct}/${k.answered}`} />
          ))}
      </Card>

      <SectionTitle>Xem lại từng câu</SectionTitle>
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: `Tất cả ${a.items.length}` },
          { value: 'wrong', label: `Sai ${wrong}` },
          { value: 'skipped', label: `Trống ${skipped}` },
          { value: 'marked', label: `Cờ ${a.items.filter((x) => x.marked).length}` },
        ]}
      />
      <div className="space-y-2">
        {items.length === 0 ? (
          <Empty>Không có câu nào trong mục này.</Empty>
        ) : (
          items.map(({ it, i }) => <ReviewCard key={i} it={it} index={i} lang={acct.istqbLang} />)
        )}
      </div>
      <Link to="/istqb/practice" className="block">
        <Button variant="primary" className="w-full">
          Làm bài khác
        </Button>
      </Link>
    </div>
  )
}
