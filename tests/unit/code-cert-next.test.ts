// The "next step" hint on the certification page: unread lessons first, then the weakest area below the pass
// mark, then a first mock exam, then areas with untried questions, then more mock exams.
import { describe, expect, it } from 'vitest'
import {
  CERT_AREAS,
  CERT_EXAM,
  certNextStep,
  type CertAreaCard,
  type CertMockCard,
} from '../../src/modules/code/shared/cert'

const card = (over: Partial<CertAreaCard> = {}, i = 0): CertAreaCard => ({
  id: CERT_AREAS[i]!.id,
  title: CERT_AREAS[i]!.title,
  titleEn: CERT_AREAS[i]!.titleEn,
  questions: 20,
  lessonRead: true,
  answered: 20,
  correct: 18,
  accuracy: 0.9,
  ...over,
})
const areas = (over: Record<number, Partial<CertAreaCard>> = {}) => CERT_AREAS.map((_, i) => card(over[i], i))
const mock: CertMockCard = {
  attemptId: 1,
  percent: 80,
  passed: true,
  correct: 40,
  total: 50,
  seconds: 60,
  createdAt: '',
}

describe('certNextStep', () => {
  it('suggests the first unread lesson in study order', () => {
    const s = certNextStep({
      exam: CERT_EXAM,
      mocks: [],
      areas: areas({ 2: { lessonRead: false }, 5: { lessonRead: false } }),
    })
    expect(s).toMatchObject({ kind: 'lesson', area: CERT_AREAS[2]!.id })
  })

  it('then the weakest area below the pass mark', () => {
    const s = certNextStep({
      exam: CERT_EXAM,
      mocks: [mock],
      areas: areas({ 1: { accuracy: 0.6 }, 4: { accuracy: 0.3 }, 6: { accuracy: 0.67 } }),
    })
    expect(s).toMatchObject({ kind: 'practice', area: CERT_AREAS[4]!.id, accuracy: 0.3 })
  })

  it('then a first mock exam, even with untried questions left', () => {
    const s = certNextStep({ exam: CERT_EXAM, mocks: [], areas: areas({ 3: { answered: 2, accuracy: 1 } }) })
    expect(s).toEqual({ kind: 'mock' })
  })

  it('after a mock: the least-covered area, and a mock again when everything is covered', () => {
    const s = certNextStep({
      exam: CERT_EXAM,
      mocks: [mock],
      areas: areas({ 3: { answered: 10, accuracy: 0.8 }, 7: { answered: 2, accuracy: 1 } }),
    })
    expect(s).toMatchObject({ kind: 'practice', area: CERT_AREAS[7]!.id })
    expect(certNextStep({ exam: CERT_EXAM, mocks: [mock], areas: areas() })).toEqual({ kind: 'mock' })
  })

  it('an area never answered (accuracy null) is not "weak"', () => {
    const s = certNextStep({
      exam: CERT_EXAM,
      mocks: [mock],
      areas: areas({ 0: { answered: 0, correct: 0, accuracy: null } }),
    })
    expect(s).toMatchObject({ kind: 'practice', area: CERT_AREAS[0]!.id, accuracy: null })
  })
})
