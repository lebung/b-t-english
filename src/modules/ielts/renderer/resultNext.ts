// Kết quả IELTS: dùng luật chung, giữ đường dẫn và lời song ngữ của máy tính.
import { chooseIeltsResult, practiceSkill } from '@shared/ieltsExam'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { practicePath } from './homeNext'
import type { IeltsOverview, IeltsSkill, SectionResult } from '../contract'
import { mockSectionPath, parseRunId, SKILL_META } from './lib'

export interface IeltsNext {
  kind: 'resume' | 'plan'
  /** Một câu: việc gì */
  title: { en: string; vi: string }
  /** Vì sao */
  why: { en: string; vi: string }
  /** Mất bao lâu (phút), nếu biết */
  minutes?: number
  action: { en: string; vi: string }
  /** null để cuộn đến câu sai ngay trong trang. */
  to: string | null
  /** Lý do nút bị khóa (cần khóa AI để chấm) */
  blocked?: { en: string; vi: string }
  /** Gợi ý phụ dạng liên kết (vd. "Luyện phần khác" như bản điện thoại). */
  links?: { label: { en: string; vi: string }; to: string; testId?: string }[]
}

const needsAi = (s: IeltsSkill) => s === 'writing' || s === 'speaking'

export function ieltsNextStep(r: SectionResult, o: IeltsOverview): IeltsNext {
  const run = parseRunId(r.mockId)
  const mock = run ? o.mocks.find((m) => m.n === run.n && m.format === run.format) : undefined
  const done = new Set(o.attempts.filter((a) => a.mockId === r.mockId).map((a) => a.skill))
  done.add(r.skill)
  const wrong = r.review.filter((x) => !x.correct).length
  const choice = chooseIeltsResult({
    skill: r.skill,
    mockN: mock?.n ?? null,
    mockDone: [...done],
    wrong,
    latest: o.latest,
    aiAvailable: o.aiAvailable,
  })
  if (choice.kind === 'review') {
    const altSkill = practiceSkill({ skill: r.skill, latest: o.latest, aiAvailable: o.aiAvailable })
    return {
      kind: 'plan',
      title: { en: `Review ${wrong} wrong ${wrong === 1 ? 'answer' : 'answers'}`, vi: `Xem lại ${wrong} câu sai` },
      why: {
        en: 'Check the answers, explanations and evidence',
        vi: 'Đọc đáp án, giải thích và câu trích để biết vì sao sai',
      },
      minutes: 10,
      action: { en: 'Review mistakes', vi: 'Xem lại câu sai' },
      to: null,
      links: [
        {
          label: {
            en: MASTERY_UI_TEXT.en.practiceAnotherIelts,
            vi: MASTERY_UI_TEXT.vi.practiceAnotherIelts,
          },
          to: practicePath(o, altSkill) ?? '/ielts',
          testId: 'ielts-practice-other',
        },
      ],
    }
  }
  if (choice.kind === 'practice') {
    const skill = choice.skill
    const M = SKILL_META[skill]
    const band = o.latest[skill]
    return {
      kind: 'plan',
      title:
        band === null
          ? { en: `Try ${M.en}`, vi: `Làm thử phần ${M.vi}` }
          : { en: `Practise ${M.en} – your lowest skill`, vi: `Luyện ${M.vi} – kỹ năng thấp nhất` },
      why:
        band === null
          ? {
              en: 'Complete all four sections to estimate your overall band',
              vi: 'Đủ 4 kỹ năng mới có band tổng ước tính',
            }
          : { en: `Latest band ${band.toFixed(1)}`, vi: `Band gần nhất ${band.toFixed(1)}` },
      minutes: M.minutes,
      action: { en: `Start ${M.en}`, vi: `Làm bài ${M.vi}` },
      to: practicePath(o, skill) ?? '/ielts',
      blocked:
        needsAi(skill) && !o.aiAvailable
          ? { en: 'Banding this part needs an AI key.', vi: 'Phần này cần khóa AI để chấm band.' }
          : undefined,
    }
  }
  if (run && mock && r.mockId) {
    if (choice.kind === 'mock-next') {
      const next = choice.skill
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

  return {
    kind: 'plan',
    title: { en: 'IELTS', vi: 'IELTS' },
    why: { en: 'Choose your next practice', vi: 'Chọn bài luyện tiếp theo' },
    action: { en: 'Open IELTS', vi: 'Mở trang IELTS' },
    to: '/ielts',
  }
}
