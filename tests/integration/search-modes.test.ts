// Ctrl+K tìm theo chế độ (PLAN 3.3): trang của cả ba chế độ, nguồn ISTQB (LO, thuật ngữ, câu hỏi) và Lập trình
// (bài tập, chủ đề OCP); mỗi nguồn có giới hạn để nguồn lớn không đẩy kết quả của chế độ khác ra ngoài
import { describe, expect, it } from 'vitest'
import type { SearchResult } from '../../src/shared/types'
import { PAGES, PER_SOURCE } from '../../src/main/kernel/search/search'
import { GLOSSARY } from '../../src/modules/istqb/main/glossary'
import { BUNDLED, SYLLABUS } from '../../src/modules/istqb/main/content'
import { TRACK } from '../../src/modules/code/main/content'
import { makeApp } from '../helpers/kernel'

const prefix = (r: SearchResult) => (r.kind === 'page' && r.id.includes(':') ? r.id.split(':')[0] : r.kind)

describe('mode-aware global search (PLAN 3.3)', () => {
  it('lists every page once, for all three modes and the settings sub-pages', () => {
    expect(new Set(PAGES.map((p) => p.id)).size).toBe(PAGES.length)
    expect(new Set(PAGES.map((p) => p.route)).size).toBe(PAGES.length)
    const routes = PAGES.map((p) => p.route)
    for (const route of [
      '/istqb',
      '/istqb/learn',
      '/istqb/glossary',
      '/istqb/bank',
      '/istqb/dashboard',
      '/code',
      '/code/cert',
      '/voa',
      '/ielts',
      '/coach',
      '/settings/account',
      '/settings/data',
    ])
      expect(routes).toContain(route)
  })

  it('finds ISTQB pages, lessons by LO, glossary terms and bank questions', async () => {
    const { call } = await makeApp()
    const lo = SYLLABUS.los[0]!
    const byLo = await call<SearchResult[]>('search:query', { q: lo.id.toLowerCase() })
    expect(byLo.find((r) => prefix(r) === 'istqb-lo')).toMatchObject({
      kind: 'page',
      id: `istqb-lo:${lo.id}`,
      route: `/istqb/learn/${lo.id}`,
      subtitle: `${lo.id} · K${lo.k}`,
    })
    const term = GLOSSARY.terms.find((t) => t.name.length > 6)!
    const byTerm = await call<SearchResult[]>('search:query', { q: term.name })
    expect(byTerm.find((r) => r.id === `istqb-term:${term.slug}`)?.route).toBe(
      `/istqb/glossary?term=${encodeURIComponent(term.slug)}`,
    )
    const q = BUNDLED[0]!
    const byQuestion = await call<SearchResult[]>('search:query', { q: q.id })
    const hit = byQuestion.find((r) => r.id === `istqb-q:${q.id}`)
    expect(hit?.route).toBe(`/istqb/bank?status=approved&q=${encodeURIComponent(q.id)}`)
    expect(hit?.subtitle).toBe(`${q.id} · ${q.lo}`)
    const bank = await call<SearchResult[]>('search:query', { q: 'ngan hang' })
    expect(bank.some((r) => r.route === '/istqb/bank')).toBe(true)
  })

  it('does not search question stems for one or two letters', async () => {
    const { call } = await makeApp()
    const res = await call<SearchResult[]>('search:query', { q: 'te' })
    expect(res.some((r) => prefix(r) === 'istqb-q')).toBe(false)
  })

  it('finds Java exercises and OCP topics', async () => {
    const { call } = await makeApp()
    const ex = TRACK.exercises[0]!
    const byEx = await call<SearchResult[]>('search:query', { q: ex.slug })
    expect(byEx.find((r) => r.id === `code-ex:${ex.slug}`)?.route).toBe(`/code/${ex.slug}`)
    const ocp = await call<SearchResult[]>('search:query', { q: 'stream' })
    expect(ocp.find((r) => r.id === 'code-ocp:streams')?.route).toBe('/code/cert/learn/streams')
    const cert = await call<SearchResult[]>('search:query', { q: 'chung chi' })
    expect(cert.some((r) => r.route === '/code/cert')).toBe(true)
  })

  it('caps each source so ISTQB and Coding results are not pushed out by the dictionary', async () => {
    const { call } = await makeApp()
    const res = await call<SearchResult[]>('search:query', { q: 'test' })
    const count = (p: string) => res.filter((r) => prefix(r) === p).length
    for (const p of ['dictionary', 'vocab', 'reading', 'listening', 'istqb-lo', 'istqb-term', 'istqb-q', 'code-ex'])
      expect(count(p), p).toBeLessThanOrEqual(PER_SOURCE)
    expect(count('istqb-term')).toBeGreaterThan(0)
    expect(res.length).toBeLessThanOrEqual(60)
  })

  it('returns the CEFR level as the subtitle of English content (the renderer adds the type label)', async () => {
    const { call } = await makeApp()
    const res = await call<SearchResult[]>('search:query', { q: 'the' })
    const content = res.filter((r) => ['reading', 'listening', 'story', 'grammar'].includes(r.kind))
    expect(content.length).toBeGreaterThan(0)
    for (const r of content) expect(r.subtitle).toMatch(/^(AI · )?(A1|A2|B1|B2|C1|C2)$/)
  })
})
