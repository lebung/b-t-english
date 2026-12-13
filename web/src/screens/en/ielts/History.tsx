// Toàn bộ lịch sử IELTS: lọc theo kỹ năng, các lượt thi thử đủ 4 phần và từng lần làm
import { GraduationCap } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { buttonClass, Card, Chip, Empty, SectionTitle, Segmented } from '../../../components/ui'
import { attemptsOf, bandTone, fmtBand, overviewOf, SKILLS, type IeltsSkill } from '../../../lib/en-produce/ielts'
import { targetIelts } from '../../../lib/en-produce/learner'
import { useApp } from '../../../store'
import { AttemptList } from './Home'
import { SKILL_META } from './shared'

export default function IeltsHistory() {
  usePageTitle('Lịch sử IELTS', { back: '/ielts' })
  const cache = useApp((s) => s.cache)
  const o = useMemo(() => overviewOf(attemptsOf(cache)), [cache])
  const target = targetIelts(cache)
  const [skill, setSkill] = useState<IeltsSkill | 'all'>('all')
  const list = skill === 'all' ? o.attempts : o.attempts.filter((a) => a.skill === skill)
  if (!o.attempts.length)
    return (
      <Empty
        icon={<GraduationCap className="size-8" />}
        primary={
          <Link to="/ielts" className={buttonClass('primary')}>
            Làm bài IELTS đầu tiên
          </Link>
        }
      >
        Chưa có bài IELTS nào. Làm một phần hoặc một đề thi thử để xem lịch sử.
      </Empty>
    )
  return (
    <div className="space-y-3">
      {o.results.length > 0 && (
        <div>
          <SectionTitle>Đề thi thử đã hoàn thành</SectionTitle>
          <div className="space-y-2">
            {o.results.map((r) => (
              <Card key={r.mockId} className="space-y-2 text-body">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    Đề {r.n ?? '?'} ({r.format === 'general' ? 'Tổng quát' : 'Học thuật'}) ·{' '}
                    {new Date(r.finishedAt).toLocaleDateString('vi-VN')}
                  </span>
                  <Chip tone={bandTone(r.overall, target)}>Tổng {fmtBand(r.overall)}</Chip>
                </div>
                <div className="flex flex-wrap gap-1">
                  {SKILLS.map((s) => (
                    <Chip key={s}>
                      {SKILL_META[s].vi} {fmtBand(r.bands[s])}
                    </Chip>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
      <SectionTitle>Từng lần làm</SectionTitle>
      <Segmented
        value={skill}
        onChange={setSkill}
        options={[{ value: 'all', label: 'Tất cả' }, ...SKILLS.map((s) => ({ value: s, label: SKILL_META[s].vi }))]}
      />
      {list.length ? (
        <AttemptList attempts={list} target={target} />
      ) : (
        <p className="px-1 text-body text-muted">Chưa làm phần {skill !== 'all' && SKILL_META[skill].vi} nào.</p>
      )}
    </div>
  )
}
