import { expect, it } from 'vitest'
import type { PlannedLesson } from '@core/roadmap'
import type { TodayPlan } from '@modules/journey/contract'
import { makeApp } from '../../helpers/kernel'
import { applyRows, emptyCache } from '../../../web/src/lib/sync'
import { rowOf } from '../../../web/src/lib/progress'
import { autoCompleteRows, planItems, profileRow } from '../../../web/src/lib/en-path/journey'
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

it('chỉ đếm review_done hôm nay và dừng đúng chỉ tiêu khi vẫn còn thẻ', async () => {
  const now = new Date(2026, 11, 5, 9)
  const app = await makeApp({ now: () => now })
  const { vocab } = app.kernel
  await app.call('learner:updateProfile', { dailyMinutes: 40 })
  for (let i = 0; i < 40; i++) vocab.save({ word: `word ${i}`, sourceModule: 'manual', meaningVi: 'từ' })
  expect(vocab.dueCount()).toBe(40)
  const plan = await app.call<TodayPlan>('journey:today')
  expect(plan.lessons[0]?.title).toBe('Review 30 due words')
  const cards = vocab.due(30)
  for (const card of cards.slice(0, 29)) vocab.review(card.id, 3)
  expect((await app.call<TodayPlan>('journey:today')).lessons[0]?.status).toBe('todo')
  vocab.review(cards[29]!.id, 3)
  expect(vocab.dueCount()).toBe(10)
  expect((await app.call<TodayPlan>('journey:today')).lessons[0]?.status).toBe('done')

  const fresh = emptyCache('user')
  const cache = applyRows(fresh, [profileRow(fresh, { dailyMinutes: 40 }, now)])
  const rows = createPlanRows(cache, { library: [], syllabus: null, voa: [] }, 40, now)
  const review = (i: number, date = plan.date) => rowOf('activity_log', String(i), { date, action: 'review_done' }, now)
  const before = applyRows(cache, [
    ...rows,
    review(0, '2026-12-04'),
    rowOf('activity_log', 'save', { date: plan.date, action: 'word_saved' }, now),
    ...Array.from({ length: 29 }, (_, i) => review(i + 1)),
  ])
  expect(autoCompleteRows(before, now, 11)).toEqual([])
  const after = applyRows(before, [review(30)])
  expect(autoCompleteRows(after, now, 10)).toMatchObject([{ data: { title: 'Review 30 due words', status: 'done' } }])
})
