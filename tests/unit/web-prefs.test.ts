// Hồ sơ học theo tài khoản và động lực hằng ngày trên bản web/điện thoại
import { describe, expect, it } from 'vitest'
import { paceHint, countdownText } from '../../web/src/components/Goal'
import { certAnsweredByDay, istqbAnsweredByDay, localDay, streakOf, studyDays } from '../../web/src/lib/daily'
import { questionsFromCache, startAttempt, submitAttempt, answerItem } from '../../web/src/lib/istqb'
import {
  accountPrefs,
  daysUntil,
  DEFAULT_PREFS,
  parsePrefs,
  prefsRows,
  PREFS_KEY,
  PREFS_TABLE,
} from '../../web/src/lib/prefs'
import { applyRows, emptyCache, PULL_TABLES, type PushRow } from '../../web/src/lib/sync'

let n = 0
const uuid = () => `u-${++n}`

describe('account prefs (per signed-in account, synced)', () => {
  it('is pulled from the server like the other tables', () => {
    expect(PULL_TABLES).toContain(PREFS_TABLE)
  })

  it('uses safe defaults for a new account or broken data', () => {
    expect(accountPrefs(null)).toEqual(DEFAULT_PREFS)
    expect(accountPrefs(emptyCache('u'))).toEqual(DEFAULT_PREFS)
    expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS)
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS)
    expect(
      parsePrefs({ istqbLang: 'fr', dailyQuestions: -3, istqbExamDate: '12/12/2026', nonNative: 'yes', setup: 1 }),
    ).toEqual(DEFAULT_PREFS)
    // Thay đổi mặc định không được làm hỏng mặc định dùng chung
    const p = accountPrefs(null)
    p.setup.istqb = true
    expect(DEFAULT_PREFS.setup.istqb).toBe(false)
  })

  it('writes one singleton row and reads it back; later changes merge', () => {
    const now = new Date('2026-12-04T10:00:00Z')
    let cache = emptyCache('u')
    const rows = prefsRows(
      accountPrefs(cache),
      { istqbLang: 'en', istqbExamDate: '2027-01-15', setup: { istqb: true, code: false } },
      now,
    )
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ tbl: PREFS_TABLE, row_key: PREFS_KEY, deleted: false })
    cache = applyRows(cache, rows)
    let p = accountPrefs(cache)
    expect(p).toMatchObject({ istqbLang: 'en', istqbExamDate: '2027-01-15', updatedAt: now.toISOString() })
    expect(p.setup).toEqual({ istqb: true, code: false })

    cache = applyRows(cache, prefsRows(p, { setup: { ...p.setup, code: true }, dailyQuestions: 20 }, now))
    p = accountPrefs(cache)
    expect(p).toMatchObject({ istqbLang: 'en', istqbExamDate: '2027-01-15', dailyQuestions: 20 })
    expect(p.setup).toEqual({ istqb: true, code: true })
  })

  it('keeps two accounts apart (each cache is one user)', () => {
    const a = applyRows(emptyCache('a'), prefsRows(DEFAULT_PREFS, { istqbLang: 'en' }, new Date()))
    const b = emptyCache('b')
    expect(accountPrefs(a).istqbLang).toBe('en')
    expect(accountPrefs(b).istqbLang).toBe('vi')
  })

  it('counts days to the exam on the local calendar', () => {
    const now = new Date(2026, 11, 4, 23, 30)
    expect(daysUntil(null, now)).toBeNull()
    expect(daysUntil('2026-12-04', now)).toBe(0)
    expect(daysUntil('2026-12-05', now)).toBe(1)
    expect(daysUntil('2027-01-03', now)).toBe(30)
    expect(daysUntil('2026-12-01', now)).toBe(-3)
    expect(countdownText(null)).toMatch(/Chưa đặt/)
    expect(countdownText(1)).toMatch(/ngày mai/)
    expect(countdownText(-1)).toMatch(/đã qua/)
    expect(paceHint(2, 'istqb')).toMatch(/Sát ngày thi/)
    expect(paceHint(10, 'code')).toMatch(/Hai tuần cuối/)
    expect(paceHint(null, 'istqb')).toBeNull()
  })
})

describe('daily goal and streak', () => {
  const act = (date: string, i: number): PushRow => ({
    tbl: 'activity_log',
    row_key: `web:a${i}`,
    data: { date, module: 'istqb', action: 'x', created_at: `${date}T08:00:00Z` },
    deleted: false,
    client_updated_at: `${date}T08:00:00Z`,
  })

  it('computes the streak up to today, or up to yesterday when today has no study yet', () => {
    const now = new Date(2026, 11, 4, 12)
    const cache = applyRows(emptyCache('u'), ['2026-12-01', '2026-12-02', '2026-12-03'].map(act))
    expect(streakOf(studyDays(cache), now)).toEqual({ days: 3, todayDone: false })
    const withToday = applyRows(cache, [act('2026-12-04', 9)])
    expect(streakOf(studyDays(withToday), now)).toEqual({ days: 4, todayDone: true })
    const gap = applyRows(emptyCache('u'), ['2026-11-30', '2026-12-02'].map(act))
    expect(streakOf(studyDays(gap), now).days).toBe(0)
    expect(streakOf(new Set(), now)).toEqual({ days: 0, todayDone: false })
  })

  it('counts answered ISTQB questions and glossary answers per day', async () => {
    const t0 = new Date()
    let a = await startAttempt({
      mode: 'adaptive',
      nonNative: false,
      size: 5,
      attempts: [],
      questions: questionsFromCache(null),
      now: t0,
      uuid,
      rng: () => 0.3,
    })
    for (const i of [0, 1, 2]) {
      const it = a.items[i]!
      a = answerItem(a, {
        index: i,
        given: it.correct.slice(0, it.select),
        marked: false,
        timeSec: 5,
        elapsedSec: 5 * (i + 1),
        now: t0,
      })
    }
    const { rows } = submitAttempt(a, 20, t0, uuid)
    const term: PushRow = {
      tbl: 'istqb_term_answers',
      row_key: 'web:t1',
      data: { slug: 'coverage', created_at: t0.toISOString(), correct: 1 },
      deleted: false,
      client_updated_at: t0.toISOString(),
    }
    const byDay = istqbAnsweredByDay(applyRows(emptyCache('u'), [...rows, term]))
    expect(byDay.get(localDay(t0))).toBe(4)
  })

  it('counts Java practice answers and mock questions per day', () => {
    const at = '2026-12-04T09:00:00'
    const row = (ref: string, details: object, i: number): PushRow => ({
      tbl: 'lesson_attempts',
      row_key: `web:c${i}`,
      data: { module: 'code-cert', content_ref: ref, details: JSON.stringify(details), created_at: at },
      deleted: false,
      client_updated_at: at,
    })
    const cache = applyRows(emptyCache('u'), [
      row('q:1', { correct: true }, 1),
      row('q:2', { correct: false }, 2),
      row('mock:m1', { total: 50 }, 3),
      row('lesson:values', {}, 4),
    ])
    expect(certAnsweredByDay(cache).get(localDay(new Date(at)))).toBe(52)
  })
})

describe('exam language is local to the run and never synced', () => {
  it('keeps the chosen language on the device but strips it from the submitted record', async () => {
    const a = await startAttempt({
      mode: 'standard',
      nonNative: true,
      attempts: [],
      questions: questionsFromCache(null),
      now: new Date(),
      uuid,
      rng: () => 0.5,
      lang: 'en',
    })
    expect(a.lang).toBe('en')
    const { record, rows } = submitAttempt(a, 60, new Date(), uuid)
    expect(record).not.toHaveProperty('lang')
    expect(String(rows[0]!.data.data)).not.toContain('"lang"')
    const def = await startAttempt({
      mode: 'adaptive',
      nonNative: false,
      size: 10,
      attempts: [],
      questions: questionsFromCache(null),
      now: new Date(),
      uuid,
      rng: () => 0.5,
    })
    expect(def.lang).toBe('vi')
  })
})
