// Phase 3 (English): the VOA "Let's Learn English" video course and the offline grammar check (LanguageTool).
// The real LanguageTool test runs only when LQ_TEST_LT_HOME points at an extracted LanguageTool folder and a JDK is
// installed (it starts the local server once).
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Kernel } from '../../src/main/kernel'
import type { VoaLessonView, VoaOverview } from '../../src/modules/voa/contract'
import type { GrammarCheckResult } from '../../src/modules/writing/contract'
import { LanguageTool, LT_SHA256, toMatches } from '../../src/modules/writing/main/languagetool'
import { majorOf, parseJavaVersion } from '../../src/modules/code/main/runtime'
import { makeApp, makeKernel } from '../helpers/kernel'

const VOA = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../../src/content/packs/voa-lle/lessons.json'), 'utf8'),
) as { lessons: { id: string; transcript: unknown[]; media: Record<string, { url: string } | unknown> }[] }

describe('VOA video course pack', () => {
  it('has Level 1 and 2 lessons with transcripts and media from the hosts the CSP allows', () => {
    expect(VOA.lessons.length).toBe(81)
    const csp = fs.readFileSync(path.join(__dirname, '../../src/main/index.ts'), 'utf8')
    for (const l of VOA.lessons) {
      expect(l.transcript.length, l.id).toBeGreaterThanOrEqual(5)
      for (const key of ['video', 'videoHq', 'audio'] as const) {
        const m = l.media[key] as { url: string } | undefined
        if (!m) continue
        const host = new URL(m.url).origin
        expect(m.url, l.id).toMatch(/^https:\/\//)
        expect(csp, `${l.id} ${host}`).toContain(host)
      }
    }
    // the lesson that quotes copyrighted song lyrics is left out
    expect(VOA.lessons.some((l) => l.id === 'voa-l2-23')).toBe(false)
    const meta = JSON.parse(fs.readFileSync(path.join(__dirname, '../../src/content/packs/voa-lle/pack.json'), 'utf8'))
    expect(meta.license).toBe('Public-Domain')
    expect(meta.attribution).toMatch(/VOA Learning English/)
  })
})

describe('VOA module', () => {
  it('lists lessons, completes one once with listening XP and saves its key words without XP', async () => {
    const { call, kernel } = await makeApp()
    const o = await call<VoaOverview>('voa:overview')
    expect(o.levels.map((l) => l.lessons.length)).toEqual([52, 29])
    expect(o.next?.id).toBe('voa-l1-01')
    const lesson = await call<VoaLessonView>('voa:lesson', { id: 'voa-l1-06' })
    expect(lesson.transcript[0]?.speaker).toBe('Anna')
    expect(lesson.keyWords.length).toBeGreaterThan(3)
    expect(lesson.video?.url).toMatch(/\.mp4$/)
    expect(lesson.credit).toMatch(/public domain/)

    const first = await call<{ reward: { xpGained: number } | null; lesson: VoaLessonView }>('voa:complete', {
      id: 'voa-l1-06',
      minutes: 12,
    })
    expect(first.reward?.xpGained).toBeGreaterThan(0)
    expect(first.lesson.done).toBe(true)
    const again = await call<{ reward: unknown }>('voa:complete', { id: 'voa-l1-06' })
    expect(again.reward).toBeNull()
    expect(kernel.db.value("SELECT COUNT(*) FROM lesson_attempts WHERE module = 'voa'")).toBe(1)

    const xp = Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))
    // completing the lesson already banked its key words (no XP); saving again adds nothing
    expect(first.lesson.keyWords.every((w) => w.saved)).toBe(true)
    const saved = await call<{ added: number; lesson: VoaLessonView }>('voa:saveWords', { id: 'voa-l1-06' })
    expect(saved.added).toBe(0)
    const fresh = await call<{ added: number }>('voa:saveWords', { id: 'voa-l1-07' })
    expect(fresh.added).toBeGreaterThan(0)
    expect(saved.lesson.keyWords.every((w) => w.saved)).toBe(true)
    expect(Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))).toBe(xp)
    expect((await call<VoaOverview>('voa:overview')).levels[0]?.done).toBe(1)
  })
})

describe('offline grammar check (LanguageTool)', () => {
  it('maps LanguageTool matches with Vietnamese category labels', () => {
    const m = toMatches({
      matches: [
        {
          offset: 2,
          length: 3,
          message: 'Use "have".',
          replacements: [{ value: 'have' }, { value: 'had' }],
          rule: { id: 'BASE_FORM', issueType: 'grammar', category: { id: 'GRAMMAR' } },
        },
        { offset: 10, length: 5, rule: { id: 'X', category: { id: 'SOMETHING_NEW' } } },
      ],
    })
    expect(m[0]).toMatchObject({ categoryVi: 'Ngữ pháp', replacements: ['have', 'had'], ruleId: 'BASE_FORM' })
    expect(m[1]).toMatchObject({ categoryVi: 'Khác', replacements: [] })
  })

  it('reports Java and LanguageTool as missing in a fresh install, and refuses a corrupt download', async () => {
    const { call } = await makeApp()
    const st = await call<GrammarCheckResult>('writing:grammarStatus')
    expect(st).toMatchObject({ javaReady: false, matches: null, status: { state: 'missing' } })
    const check = await call<GrammarCheckResult>('writing:grammarCheck', { text: 'I has a cat.' })
    expect(check.matches).toBeNull()

    const { kernel } = await makeKernel()
    const lt = new LanguageTool({
      dir: path.join((kernel as Kernel).paths.userData, 'runtimes'),
      java: async () => null,
      fetchImpl: (async () => new Response('not a zip')) as unknown as typeof fetch,
      log: { info: () => undefined, warn: () => undefined },
    })
    const res = await lt.install()
    expect(res.state).toBe('error')
    expect(res.error).toMatch(/SHA-256/)
    expect(LT_SHA256).toMatch(/^[0-9a-f]{64}$/)
  })

  const home = process.env.LQ_TEST_LT_HOME
  const java = (() => {
    const r = spawnSync('java', ['-XshowSettings:properties', '-version'], { encoding: 'utf8' })
    const out = `${r.stdout ?? ''}${r.stderr ?? ''}`
    const h = /^\s*java\.home = (.+)$/m.exec(out)?.[1]?.trim()
    return majorOf(parseJavaVersion(out)) >= 17 && h ? path.join(h, 'bin', 'java.exe') : null
  })()
  it.skipIf(!home || !java || !fs.existsSync(path.join(home ?? '', 'languagetool-server.jar')))(
    'finds typical learner errors with a real LanguageTool server',
    async () => {
      const { kernel } = await makeKernel()
      const lt = new LanguageTool({
        dir: path.join((kernel as Kernel).paths.userData, 'runtimes'),
        home,
        java: async () => java,
        fetchImpl: fetch,
        log: { info: () => undefined, warn: () => undefined },
      })
      try {
        const m = await lt.check('I has went to school yesterday and buyed many book.')
        const fixes = m.flatMap((x) => x.replacements)
        expect(fixes).toContain('bought')
        expect(m.some((x) => x.category === 'GRAMMAR')).toBe(true)
      } finally {
        lt.stop()
      }
    },
    120_000,
  )
})
