// So điểm với lần trước, nhắc học, cỡ chữ, báo lỗi dịch, ngày thi trên máy tính
import { describe, expect, it, vi } from 'vitest'
import { compareWithPrevious, previousOf } from '../../src/modules/istqb/shared/compare'
import { daysLeft, localDay as deskDay } from '../../src/modules/istqb/shared/days'
import { TRANSLATION_REPORTS, translationReportRow } from '../../web/src/lib/istqb'
import { DEFAULT_PREFS, FONT_SCALES, parsePrefs } from '../../web/src/lib/prefs'
import { applyReminder, notificationPlugin, parseTime, reminderDue } from '../../web/src/lib/reminder'

const att = (id: string, mode: string, score: number, at: string | null, max = 40) => ({
  id,
  mode,
  score,
  maxScore: max,
  submittedAt: at,
})

describe('compare with the previous attempt of the same kind', () => {
  const done = [
    att('a', 'standard', 24, '2026-12-01T08:00:00Z'),
    att('b', 'adaptive', 9, '2026-12-02T08:00:00Z', 10),
    att('c', 'standard', 28, '2026-12-03T08:00:00Z'),
  ]
  it('finds the latest earlier attempt of the same mode', () => {
    expect(previousOf(done[2]!, done)?.id).toBe('a')
    expect(previousOf(done[0]!, done)).toBeNull()
    expect(previousOf({ ...done[2]!, submittedAt: null }, done)).toBeNull()
  })
  it('reports progress up, down and equal in plain Vietnamese', () => {
    const up = compareWithPrevious(done[2]!, done)!
    expect(up).toMatchObject({ before: 60, now: 70, delta: 10, tone: 'up' })
    expect(up.text).toContain('Tăng 10 điểm %')
    expect(up.text).toContain('đề chuẩn')
    const down = compareWithPrevious(att('d', 'standard', 20, '2026-12-04T08:00:00Z'), done)!
    expect(down).toMatchObject({ delta: -20, tone: 'down' })
    expect(down.text).toContain('Giảm 20')
    const same = compareWithPrevious(att('e', 'adaptive', 9, '2026-12-05T08:00:00Z', 10), done)!
    expect(same).toMatchObject({ delta: 0, tone: 'same' })
    expect(compareWithPrevious(done[1]!, done)).toBeNull()
  })
  it('accepts desktop history summaries that use max instead of maxScore', () => {
    const hist = [{ id: 'x', mode: 'standard', score: 20, max: 40, submittedAt: '2026-12-01T00:00:00Z' }]
    const now = { id: 'y', mode: 'standard', score: 30, max: 40, submittedAt: '2026-12-02T00:00:00Z' }
    expect(compareWithPrevious(now, hist)?.delta).toBe(25)
  })
})

describe('daily reminder', () => {
  it('parses times strictly', () => {
    expect(parseTime('20:05')).toEqual({ hour: 20, minute: 5 })
    expect(parseTime('24:00')).toBeNull()
    expect(parseTime('7:00')).toBeNull()
  })
  it('shows the in-app nudge only after the time and only if not studied today', () => {
    const at = new Date(2026, 11, 4, 20, 30)
    expect(reminderDue('20:00', false, at)).toBe(true)
    expect(reminderDue('21:00', false, at)).toBe(false)
    expect(reminderDue('20:00', true, at)).toBe(false)
    expect(reminderDue(null, false, at)).toBe(false)
  })
  it('schedules one repeating native notification, replacing the old one', async () => {
    const plugin = {
      requestPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
      schedule: vi.fn().mockResolvedValue({}),
      cancel: vi.fn().mockResolvedValue(undefined),
    }
    expect(await applyReminder('19:30', plugin)).toBe('scheduled')
    expect(plugin.cancel).toHaveBeenCalledTimes(1)
    const n = plugin.schedule.mock.calls[0]![0].notifications[0]
    expect(n.schedule.on).toEqual({ hour: 19, minute: 30 })
    expect(await applyReminder(null, plugin)).toBe('cancelled')
    expect(plugin.schedule).toHaveBeenCalledTimes(1)
  })
  it('reports denied permission and unsupported browsers', async () => {
    const denied = {
      requestPermissions: vi.fn().mockResolvedValue({ display: 'denied' }),
      schedule: vi.fn(),
      cancel: vi.fn().mockResolvedValue(undefined),
    }
    expect(await applyReminder('08:00', denied)).toBe('denied')
    expect(denied.schedule).not.toHaveBeenCalled()
    expect(await applyReminder('08:00', null)).toBe('unsupported')
    expect(notificationPlugin({})).toBeNull()
    const p = { requestPermissions: vi.fn(), schedule: vi.fn(), cancel: vi.fn() }
    expect(notificationPlugin({ Capacitor: { Plugins: { LocalNotifications: p } } })).toBe(p)
  })
})

describe('font size and reminder prefs', () => {
  it('accepts only known values', () => {
    expect(DEFAULT_PREFS).toMatchObject({ fontScale: 1, reminderTime: null })
    expect(parsePrefs({ fontScale: 1.15, reminderTime: '21:15' })).toMatchObject({
      fontScale: 1.15,
      reminderTime: '21:15',
    })
    expect(parsePrefs({ fontScale: 3, reminderTime: '9pm' })).toMatchObject({ fontScale: 1, reminderTime: null })
    expect(FONT_SCALES.map((f) => f.value)).toContain(1)
  })
})

describe('translation reports', () => {
  it('records the question and issue without the learner answer', () => {
    const r = translationReportRow(
      { qid: 'bt-1', hash: 'abcd1234', issue: 'hint', note: '  ' + 'x'.repeat(600) },
      new Date('2026-12-04T00:00:00Z'),
      () => 'id1',
    )
    expect(r).toMatchObject({ tbl: TRANSLATION_REPORTS, row_key: 'web:id1', deleted: false })
    expect(r.data).toMatchObject({ qid: 'bt-1', hash: 'abcd1234', issue: 'hint' })
    expect(String(r.data.note)).toHaveLength(500)
    expect(Object.keys(r.data).sort()).toEqual(['created_at', 'hash', 'issue', 'note', 'qid'])
  })
})

describe('desktop exam countdown', () => {
  it('counts calendar days', () => {
    const now = new Date(2026, 11, 4, 23, 0)
    expect(deskDay(now)).toBe('2026-12-04')
    expect(daysLeft('2026-12-10', now)).toBe(6)
    expect(daysLeft('', now)).toBeNull()
    expect(daysLeft('bad', now)).toBeNull()
  })
})

describe('language, theme and mode follow the account', () => {
  it('reads phone prefs and the desktop account config, rejects junk', async () => {
    const { parseUi, parsePrefs, prefsRows, accountPrefs, DEFAULT_PREFS } = await import('../../web/src/lib/prefs')
    const { applyRows, emptyCache } = await import('../../web/src/lib/sync')
    expect(parseUi({ uiLanguage: 'en', theme: 'light', appMode: 'istqb' })).toEqual({
      lang: 'en',
      theme: 'light',
      mode: 'istqb',
    })
    expect(parseUi({ lang: 'fr', theme: 'light', mode: 'english' })).toBeNull()
    expect(parseUi(null)).toBeNull()
    expect(parsePrefs({}).ui).toBeNull()
    const ui = { lang: 'vi', theme: 'system', mode: 'code' } as const
    const cache = applyRows(emptyCache('u'), prefsRows(DEFAULT_PREFS, { ui }, new Date()))
    expect(accountPrefs(cache).ui).toEqual(ui)
  })
})
