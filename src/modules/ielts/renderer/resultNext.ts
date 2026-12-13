// "Việc tiếp theo" của trang kết quả IELTS (PLAN 5.6, mẫu màn kết quả 4.6): một việc, một nút chính. Không phụ thuộc
// React để test bằng Node. Thứ tự: phần kế tiếp của đề thi thử đang làm → band tổng khi đủ bốn phần → một bài luyện
// cùng kỹ năng chưa làm → một đề thi thử chưa làm → về trang IELTS.
import type { IeltsOverview, IeltsSkill, SectionResult } from '../contract'
import { mockSectionPath, parseRunId, SKILL_META, SKILLS } from './lib'

export interface IeltsNext {
  kind: 'resume' | 'plan'
  /** Một câu: việc gì */
  title: { en: string; vi: string }
  /** Vì sao */
  why: { en: string; vi: string }
  /** Mất bao lâu (phút), nếu biết */
  minutes?: number
  action: { en: string; vi: string }
  to: string
  /** Lý do nút bị khóa (cần khóa AI để chấm) */
  blocked?: { en: string; vi: string }
}

const needsAi = (s: IeltsSkill) => s === 'writing' || s === 'speaking'

export function ieltsNextStep(r: SectionResult, o: IeltsOverview): IeltsNext {
  const run = parseRunId(r.mockId)
  const mock = run ? o.mocks.find((m) => m.n === run.n && m.format === run.format) : undefined
  if (run && mock && r.mockId) {
    const done = new Set(o.attempts.filter((a) => a.mockId === r.mockId).map((a) => a.skill))
    done.add(r.skill)
    const next = SKILLS.find((s) => !done.has(s))
    if (next) {
      const M = SKILL_META[next]
      return {
        kind: 'resume',
        title: { en: `Mock test ${run.n}: ${M.en}`, vi: `Đề thi thử ${run.n}: phần ${M.vi}` },
        why: {
          en: `${done.size}/4 sections done – take the rest in order for a realistic overall band`,
          vi: `Đã xong ${done.size}/4 phần – làm tiếp theo thứ tự để có band tổng sát thực tế`,
        },
        minutes: M.minutes,
        action: { en: `Start ${M.en}`, vi: `Làm phần ${M.vi}` },
        to: mockSectionPath(mock, next, r.mockId, o.practice),
        blocked:
          needsAi(next) && !o.aiAvailable
            ? { en: 'Banding this part needs an AI key.', vi: 'Phần này cần khóa AI để chấm band.' }
            : undefined,
      }
    }
    return {
      kind: 'plan',
      title: { en: `Mock test ${run.n} is complete`, vi: `Đã xong đủ 4 phần của đề thi thử ${run.n}` },
      why: { en: 'See the overall band and each section', vi: 'Xem band tổng và band từng phần' },
      action: { en: 'See the overall band', vi: 'Xem band tổng' },
      to: `/ielts/mock/${run.n}`,
    }
  }

  // Bài luyện lẻ: một bài cùng kỹ năng chưa làm
  const tried = new Set(o.attempts.map((a) => `${a.skill}:${a.testId}`))
  tried.add(`${r.skill}:${r.testId}`)
  const M = SKILL_META[r.skill]
  const wrong = r.review.filter((x) => !x.correct).length
  const pool: { id: string; title: string }[] =
    r.skill === 'reading'
      ? o.practice.reading.filter((p) => p.format === o.format)
      : r.skill === 'listening'
        ? o.practice.listening
        : r.skill === 'speaking'
          ? o.practice.speaking
          : []
  const fresh = pool.find((p) => !tried.has(`${r.skill}:${p.id}`))
  const why =
    r.raw !== null && r.outOf
      ? {
          en: `${wrong} wrong this time – one more test of the same kind builds the habit`,
          vi: `Lần này sai ${wrong} câu – làm thêm một bài cùng dạng cho quen tay`,
        }
      : {
          en: 'Practise again with a new prompt, using the feedback above',
          vi: 'Luyện tiếp với đề mới, áp dụng nhận xét ở trên',
        }
  if (fresh)
    return {
      kind: 'plan',
      title: { en: `${M.en}: ${fresh.title}`, vi: `${M.vi}: ${fresh.title}` },
      why,
      minutes: M.minutes,
      action: { en: `Start ${M.en}`, vi: `Làm bài ${M.vi}` },
      to: `/ielts/test/${r.skill}/${fresh.id}`,
      blocked:
        needsAi(r.skill) && !o.aiAvailable
          ? { en: 'Banding this part needs an AI key.', vi: 'Phần này cần khóa AI để chấm band.' }
          : undefined,
    }
  const mockToDo = o.mocks.find((m) => m.lastOverall === null)
  if (mockToDo)
    return {
      kind: 'plan',
      title: { en: `Mock test ${mockToDo.n} – all four sections`, vi: `Đề thi thử ${mockToDo.n} – đủ bốn phần` },
      why: {
        en: 'A full mock gives an overall band close to the real test',
        vi: 'Một đề đủ bốn phần cho band tổng sát với thi thật',
      },
      action: { en: 'Open the mock test', vi: 'Mở đề thi thử' },
      to: `/ielts/mock/${mockToDo.n}`,
    }
  return {
    kind: 'plan',
    title: { en: 'Choose your next IELTS practice', vi: 'Chọn bài luyện IELTS tiếp theo' },
    why,
    action: { en: 'Open IELTS', vi: 'Mở trang IELTS' },
    to: '/ielts',
  }
}
