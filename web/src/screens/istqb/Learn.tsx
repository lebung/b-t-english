// Bài học ISTQB theo chương và Learning Objective, kèm mức nắm vững của từng LO
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Card, Chip, Input, RowLink } from '../../components/ui'
import { BandChip, LESSONS, SYLLABUS, useIstqb } from './parts'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

export default function IstqbLearn() {
  const { mastery } = useIstqb()
  const [q, setQ] = useState('')
  const byLo = useMemo(() => new Map(mastery.map((m) => [m.lo, m])), [mastery])
  const query = norm(q.trim())
  const match = (lo: (typeof SYLLABUS.los)[number]) => {
    if (!query) return true
    const l = LESSONS[lo.id]
    return norm(`${lo.id} ${lo.text} ${l?.titleVi ?? ''} ${l?.summaryVi ?? ''}`).includes(query)
  }
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm LO, chủ đề (vd: boundary, rủi ro)…"
          className="pl-9"
          type="search"
          aria-label="Tìm bài học"
        />
      </div>
      {SYLLABUS.chapters.map((c) => {
        const los = SYLLABUS.los.filter((lo) => lo.chapter === c.n && match(lo))
        if (!los.length) return null
        return (
          <details key={c.n} open={!!query || c.n === 1} className="group">
            <summary className="mb-2 flex cursor-pointer list-none items-center gap-2 px-1 [&::-webkit-details-marker]:hidden">
              <span className="inline-flex size-7 items-center justify-center rounded-md bg-accent/15 text-sm font-semibold text-accent">
                {c.n}
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">{c.title}</span>
              <span className="text-xs text-faint">
                {los.length} LO · {c.minutes} phút
              </span>
            </summary>
            <Card className="mb-3 divide-y divide-line p-0">
              {los.map((lo) => {
                const m = byLo.get(lo.id)
                const lesson = LESSONS[lo.id]
                return (
                  <RowLink key={lo.id} to={`/istqb/learn/${lo.id}`}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold">{lo.id}</span>
                      <Chip>K{lo.k}</Chip>
                      {m && m.answered > 0 && <BandChip band={m.shownBand} />}
                    </div>
                    <div className="mt-0.5 text-sm">{lesson?.titleVi ?? lo.text}</div>
                    {m && m.answered > 0 && (
                      <div className="text-xs text-faint">
                        Đúng {m.correct}/{m.answered} câu
                      </div>
                    )}
                  </RowLink>
                )
              })}
            </Card>
          </details>
        )
      })}
      <p className="px-1 text-[0.6875rem] text-faint">
        Giáo trình: {SYLLABUS.source.name} {SYLLABUS.source.version}. {SYLLABUS.source.copyright}
      </p>
    </div>
  )
}
