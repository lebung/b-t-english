// Lịch sử bài ISTQB đã nộp (mọi máy), lọc theo loại bài
import { ClipboardList } from 'lucide-react'
import { useState } from 'react'
import { summarize } from '@modules/istqb/shared/analysis'
import type { ExamMode } from '@modules/istqb/shared/types'
import { Card, Chip, Empty, RowLink, Segmented } from '../../components/ui'
import { clock, MODE_VI } from '../../lib/istqb'
import { useApp } from '../../store'
import { fmtDate, pctTone, useIstqb } from './parts'

type Filter = 'all' | ExamMode

export default function IstqbHistory() {
  const lang = useApp((s) => s.lang)
  const { done } = useIstqb()
  const [filter, setFilter] = useState<Filter>('all')
  const list = [...done].reverse().filter((a) => filter === 'all' || a.mode === filter)
  return (
    <div className="space-y-3">
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'Tất cả' },
          { value: 'standard', label: 'Đề chuẩn' },
          { value: 'adaptive', label: 'Luyện' },
          { value: 'diagnostic', label: 'Chẩn đoán' },
        ]}
      />
      {list.length === 0 ? (
        <Empty icon={<ClipboardList className="size-8" />}>
          Chưa có bài nào. Bài làm trên máy tính hiện ở đây sau khi đồng bộ.
        </Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {list.map((a) => {
            const s = summarize(a)
            return (
              <RowLink
                key={a.id}
                to={`/istqb/result/${a.id}`}
                right={
                  <span className="text-right">
                    <span className="block font-mono text-base font-semibold">
                      {s.score}/{s.max}
                    </span>
                    <Chip tone={a.mode === 'standard' ? (a.passed ? 'success' : 'danger') : pctTone(s.pct)}>
                      {s.pct}%
                    </Chip>
                  </span>
                }
              >
                <div className="flex items-center gap-1.5">
                  <Chip tone="accent">{MODE_VI[a.mode]}</Chip>
                  {a.mode === 'standard' && (
                    <Chip tone={a.passed ? 'success' : 'danger'}>{a.passed ? 'Đạt' : 'Chưa đạt'}</Chip>
                  )}
                </div>
                <div className="mt-1 truncate text-sm">{a.config.title}</div>
                <div className="text-xs text-faint">
                  {fmtDate(a.submittedAt, lang)} · {clock(a.durationSec)}
                  {s.skipped ? ` · ${s.skipped} câu trống` : ''}
                </div>
              </RowLink>
            )
          })}
        </Card>
      )}
    </div>
  )
}
