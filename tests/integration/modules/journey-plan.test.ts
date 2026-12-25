import { expect, it } from 'vitest'
import type { PlannedLesson } from '@core/roadmap'
import type { TodayPlan } from '@modules/journey/contract'
import { makeApp } from '../../helpers/kernel'
import { applyRows, emptyCache } from '../../../web/src/lib/sync'
import { planItems, profileRow } from '../../../web/src/lib/en-path/journey'
import { loadSyllabus, loadLibrary } from '../../../web/src/lib/en-path/journeyContent'
import { createPlanRows } from '../../../web/src/lib/en-path/journeyCore'

it('máy tính và điện thoại tạo cùng kế hoạch với cùng hồ sơ, ngày và thẻ chờ', async () => {
  const now = new Date(2026, 11, 4, 15)
  const app = await makeApp({ now: () => now })
  const { syllabus } = await loadSyllabus()
  const { items, voa } = await loadLibrary()
  await app.call('vocab:save', { word: 'journey', sourceModule: 'manual', meaningVi: 'hành trình' })
  for (const dailyMinutes of [10, 20, 40]) {
    now.setDate(now.getDate() + 1)
    await app.call('learner:updateProfile', { dailyMinutes })
    const desktop = await app.call<TodayPlan>('journey:today')
    const fresh = emptyCache('user')
    const cache = applyRows(fresh, [profileRow(fresh, { dailyMinutes }, now)])
    const rows = createPlanRows(cache, { library: items, syllabus, voa }, app.kernel.vocab.dueCount(), now)
    const phone = planItems(applyRows(cache, rows), desktop.date)
    const fields = ({
      module,
      title,
      contentRef,
      estimatedMinutes,
      description,
    }: Omit<PlannedLesson, 'module'> & { module: string }) => ({
      module,
      title,
      contentRef,
      estimatedMinutes,
      description,
    })
    expect(phone.map(fields)).toEqual(desktop.lessons.map(fields))
  }
})
