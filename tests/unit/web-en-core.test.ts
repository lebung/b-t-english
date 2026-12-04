// Từ vựng, ngữ pháp, đọc trên điện thoại: dòng ghi khớp desktop, chấm điểm, nhập sách EPUB/TXT, thống kê sách
import { describe, expect, it } from 'vitest'
import { XP_RULES } from '@core/game'
import type { ReadingPassage } from '@shared/content'
import { applyRows, emptyCache, type PushRow, type SyncCache } from '../../web/src/lib/sync'
import { activity, mistakeRows, skillLevel, skillProgress } from '../../web/src/lib/en-core/common'
import { makePack } from '../../web/src/lib/en-core/cefr'
import {
  deleteWordRows,
  filterVocab,
  importManyRows,
  levelPackInputs,
  levelWords,
  lookupOffline,
  saveWordRows,
  savedKeys,
  searchDictionary,
  updateWordRows,
  vocabItems,
  vocabStats,
  wordKey,
} from '../../web/src/lib/en-core/vocab'
import { aiExercises, matchTopic, overview, submitRows, TOPICS, topicCards } from '../../web/src/lib/en-core/grammar'
import {
  addHighlightRow,
  aiPassage,
  bookmarkRows,
  bookmarks,
  BUILTIN,
  completeRows,
  deleteHighlightRow,
  highlightsOf,
  library,
  progressDelta,
  segmentByHighlights,
  toggleFavoriteRow,
} from '../../web/src/lib/en-core/reading'
import {
  BOOK_LIMITS,
  BookError,
  browserInflate,
  decodeEntities,
  htmlToParagraphs,
  parseBook,
  parseTxt,
  splitLongParagraph,
  type Inflate,
} from '../../web/src/lib/en-core/bookParse'
import {
  bookNotebook,
  bookStats,
  checkChapterQuiz,
  chapterQuestions,
  clampPosition,
  completeChapter,
  hardWordRows,
  MAX_BOOKS,
  newBookRecords,
  searchBook,
  summarizeBook,
  toGoal,
  type BookRecord,
  type ChapterRecord,
} from '../../web/src/lib/en-core/books'

const NOW = new Date('2026-03-10T09:00:00.000Z')
let seq = 0
const uuid = () => `u${++seq}`
const fresh = (): SyncCache => emptyCache('user-1')
const apply = (c: SyncCache, rows: PushRow[]) => applyRows(c, rows)
const of = (rows: PushRow[], tbl: string) => rows.filter((r) => r.tbl === tbl)

describe('en-core common', () => {
  it('ghi activity với phút lẻ và XP theo luật chung', () => {
    const rows = activity(
      { type: 'word_saved', module: 'manual', skill: 'vocabulary', title: 'x', minutes: 0.3 },
      NOW,
      uuid,
    )
    expect(rows[0]?.tbl).toBe('activity_log')
    expect(rows[0]?.data.minutes).toBe(0.3)
    expect(rows[1]?.tbl).toBe('xp_events')
    expect(rows[1]?.data.amount).toBe(XP_RULES.word_saved)
  })

  it('cộng kỹ năng và lên bậc khi đủ 100', () => {
    let c = fresh()
    c = apply(c, [skillProgress(c, 'grammar', 99.5, NOW).row])
    expect(skillLevel(c, 'grammar')).toMatchObject({ cefr: 'A1', score: 99.5 })
    const up = skillProgress(c, 'grammar', 1, NOW)
    expect(up.level).toMatchObject({ cefr: 'A2', score: 0.5 })
    expect(up.row.row_key).toBe('grammar')
  })

  it('gộp lỗi cùng mẫu và đếm thêm', () => {
    let c = fresh()
    const m = { category: 'grammar', pattern: 'Present simple', example: 'a', correction: 'b' }
    const rows = mistakeRows(c, [m, m], NOW)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.data.count).toBe(2)
    c = apply(c, rows)
    expect(mistakeRows(c, [m], NOW)[0]?.data.count).toBe(3)
  })
})

describe('en-core vocabulary', () => {
  it('lưu từ mới: vocabulary + review_schedules theo word_key, XP word_saved', () => {
    const res = saveWordRows(
      fresh(),
      { word: '  Resilient ', meaningVi: 'kiên cường', sourceModule: 'manual' },
      NOW,
      uuid,
    )
    expect(res.created).toBe(true)
    expect(res.key).toBe('resilient')
    expect(of(res.rows, 'vocabulary')[0]).toMatchObject({ row_key: 'resilient', deleted: false })
    expect(of(res.rows, 'vocabulary')[0]?.data).toMatchObject({
      word: 'Resilient',
      word_key: 'resilient',
      meaning_vi: 'kiên cường',
    })
    expect(of(res.rows, 'review_schedules')[0]?.data).toMatchObject({ state: 'new' })
    expect(of(res.rows, 'xp_events')[0]?.data.amount).toBe(XP_RULES.word_saved)
  })

  it('lưu trùng chỉ điền chỗ trống, không thêm XP; sửa và xoá mềm', () => {
    let c = apply(
      fresh(),
      saveWordRows(fresh(), { word: 'cat', meaningVi: 'mèo', sourceModule: 'manual' }, NOW, uuid).rows,
    )
    const again = saveWordRows(
      c,
      { word: 'Cat', meaningVi: 'khác', ipa: '/kæt/', examples: ['A cat.'], sourceModule: 'reading' },
      NOW,
      uuid,
    )
    expect(again.created).toBe(false)
    expect(of(again.rows, 'xp_events')).toHaveLength(0)
    expect(again.rows[0]?.data).toMatchObject({ meaning_vi: 'mèo', ipa: '/kæt/' })
    c = apply(c, again.rows)
    c = apply(c, updateWordRows(c, 'cat', { notes: 'pet', isFavorite: true }, NOW))
    const item = vocabItems(c, NOW)[0]
    expect(item).toMatchObject({ notes: 'pet', isFavorite: true, examples: ['A cat.'] })
    const del = deleteWordRows(c, 'cat', NOW)
    expect(del.map((r) => [r.tbl, r.deleted])).toEqual([
      ['vocabulary', true],
      ['review_schedules', true],
    ])
    expect(vocabItems(apply(c, del), NOW)).toHaveLength(0)
  })

  it('lọc, thống kê và nhập gói từ theo cấp', () => {
    const pack = makePack([
      { w: 'apple', cefr: 'A1', pos: ['noun'], vi: ['quả táo'], ipa: '/ˈæp.əl/' },
      { w: 'abandon', cefr: 'B2', pos: ['verb'], vi: ['bỏ rơi'], variants: ['abandoned'] },
      { w: 'ant', cefr: 'A1', pos: ['noun'], vi: [] },
    ] as never)
    expect(pack.lookup('Abandoned')?.w).toBe('abandon')
    const inputs = levelPackInputs(pack, new Set(), 'A1', 20)
    expect(inputs.map((i) => i.word)).toEqual(['apple'])
    const imp = importManyRows(fresh(), inputs, NOW)
    expect(imp.added).toBe(1)
    expect(of(imp.rows, 'xp_events')).toHaveLength(0)
    const c = apply(fresh(), imp.rows)
    expect(savedKeys(c).has('apple')).toBe(true)
    const page = levelWords(pack, savedKeys(c), { cefr: 'A1', offset: 0, limit: 10 })
    expect(page.items[0]).toMatchObject({ word: 'apple', saved: true })
    expect(page.levels.find((l) => l.cefr === 'A1')).toMatchObject({ total: 1, saved: 1 })
    const items = vocabItems(c, NOW)
    expect(filterVocab(items, { state: 'due' }, NOW)).toHaveLength(1)
    expect(filterVocab(items, { cefr: 'B2' }, NOW)).toHaveLength(0)
    expect(filterVocab(items, { query: 'táo' }, NOW)).toHaveLength(1)
    expect(vocabStats(c, items, NOW)).toMatchObject({ total: 1, dueNow: 1 })
    expect(lookupOffline('abandoned', pack)?.entry.word).toBe('abandon')
  })

  it('tra từ điển offline: từ bắt đầu bằng truy vấn trước', () => {
    const r = searchDictionary('a', 5)
    expect(r.items.length).toBeGreaterThan(0)
    expect(wordKey('  Look   Up ')).toBe('look up')
  })
})

describe('en-core grammar', () => {
  const topic = TOPICS[0]!
  it('chấm drill: lesson_attempts, learner_mistakes, XP, kỹ năng', () => {
    const answers = topic.exercises.slice(0, 6).map((e, i) => ({ exercise: e, given: i < 4 ? e.answer : 'zzz' }))
    const res = submitRows(fresh(), topic, answers, 120, NOW, uuid)
    expect(res).toMatchObject({ correct: 4, total: 6 })
    const att = of(res.rows, 'lesson_attempts')[0]
    expect(att?.data).toMatchObject({ module: 'grammar', content_ref: topic.id })
    expect(of(res.rows, 'learner_mistakes')[0]?.data).toMatchObject({ pattern: topic.title, count: 2 })
    expect(of(res.rows, 'activity_log')[0]?.data).toMatchObject({ action: 'grammar_done', minutes: 2 })
    // 0.5 + 2.5 * 4/6 = 2.17 → 2.2
    expect(res.skill.score).toBe(2.2)
    const c = apply(fresh(), res.rows)
    const card = topicCards(c).find((t) => t.id === topic.id)
    expect(card).toMatchObject({ attempts: 1, status: 'learning' })
    expect(overview(c).totals.attempts).toBe(1)
  })

  it('bài AI có id riêng, ánh xạ lỗi về chủ điểm', () => {
    const ex = aiExercises(
      'gr-x',
      [{ type: 'gap', prompt: 'I ___ here.', options: ['a'], answer: 'am', explanation: 'e' }],
      NOW,
    )
    expect(ex[0]).toMatchObject({ options: [] })
    expect(ex[0]?.id.startsWith('ai-gr-x-')).toBe(true)
    expect(matchTopic(topic.title)?.id).toBe(topic.id)
  })
})

describe('en-core reading', () => {
  const p = BUILTIN[0] as ReadingPassage
  it('nộp bài: reading_history, reading_done, kỹ năng theo độ khó', () => {
    const answers = p.questions.map((q) => q.answerIndex)
    const res = completeRows(fresh(), p, 180, answers, NOW, uuid)
    expect(res.accuracy).toBe(1)
    expect(of(res.rows, 'reading_history')[0]?.data).toMatchObject({
      passage_id: p.id,
      quiz_correct: p.questions.length,
    })
    expect(of(res.rows, 'activity_log')[0]?.data).toMatchObject({ action: 'reading_done', minutes: 3 })
    expect(res.xp).toBe(XP_RULES.reading_done + Math.round(XP_RULES.reading_done * 0.5))
    const c = apply(fresh(), res.rows)
    expect(library(c, []).stats.completed).toBe(1)
    expect(progressDelta('B2', 1, 'A1')).toBe(3)
    expect(progressDelta('A1', 0, 'C1')).toBe(0.5)
  })

  it('highlight, dấu trang, yêu thích', () => {
    let c = apply(fresh(), [addHighlightRow({ passageId: p.id, text: 'hello world', color: 'green' }, NOW, uuid)])
    const h = highlightsOf(c, p.id)
    expect(h).toHaveLength(1)
    const segs = segmentByHighlights('Say Hello World now', h)
    expect(segs.map((s) => s.text)).toEqual(['Say ', 'Hello World', ' now'])
    c = apply(c, [deleteHighlightRow(c, h[0]!.key, NOW)])
    expect(highlightsOf(c, p.id)).toHaveLength(0)
    c = apply(c, bookmarkRows(c, p, 2, NOW, uuid))
    c = apply(c, bookmarkRows(c, p, 4, NOW, uuid))
    expect(bookmarks(c, p.id).map((b) => b.position)).toEqual(['p4'])
    const fav = toggleFavoriteRow(c, p.id, p.title, NOW)
    expect(fav.row_key).toBe(`reading:${p.id}`)
    expect(toggleFavoriteRow(apply(c, [fav]), p.id, p.title, NOW).deleted).toBe(true)
  })

  it('bài AI có id không trùng', () => {
    const data = { ...p, title: 'My Story' } as Omit<ReadingPassage, 'id'>
    const a = aiPassage(data, NOW, new Set())
    const b = aiPassage(data, NOW, new Set([a.id]))
    expect(a.id).not.toBe(b.id)
    expect(a.questions[0]?.id).toBe(`${a.id}-q1`)
  })
})

// ---------- nhập sách ----------

// Nén deflate thô bằng API web (Node 20 có sẵn), để thử cả bộ giải nén trình duyệt
async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0))
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

async function zip(entries: { name: string; text: string; deflate?: boolean }[]): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const locals: Uint8Array[] = []
  const central: Uint8Array[] = []
  let offset = 0
  for (const e of entries) {
    const raw = enc.encode(e.text)
    const data = e.deflate ? await deflateRaw(raw) : raw
    const name = enc.encode(e.name)
    const lh = new Uint8Array(30)
    const l = new DataView(lh.buffer)
    l.setUint32(0, 0x04034b50, true)
    l.setUint16(8, e.deflate ? 8 : 0, true)
    l.setUint32(18, data.length, true)
    l.setUint32(22, raw.length, true)
    l.setUint16(26, name.length, true)
    locals.push(lh, name, data)
    const ch = new Uint8Array(46)
    const c = new DataView(ch.buffer)
    c.setUint32(0, 0x02014b50, true)
    c.setUint16(10, e.deflate ? 8 : 0, true)
    c.setUint32(20, data.length, true)
    c.setUint32(24, raw.length, true)
    c.setUint16(28, name.length, true)
    c.setUint32(42, offset, true)
    central.push(ch, name)
    offset += 30 + name.length + data.length
  }
  const cd = concat(central)
  const end = new Uint8Array(22)
  const d = new DataView(end.buffer)
  d.setUint32(0, 0x06054b50, true)
  d.setUint16(8, entries.length, true)
  d.setUint16(10, entries.length, true)
  d.setUint32(12, cd.length, true)
  d.setUint32(16, offset, true)
  return concat([...locals, cd, end])
}

// Bộ giải nén có giới hạn rất nhỏ, để thử chặn zip bomb
const tinyInflate: Inflate = async (data, max) => browserInflate(data, Math.min(max, 10))

const para = (n: number, word = 'reading') => Array.from({ length: n }, (_, i) => `${word} ${i}`).join(' ') + '.'

function epub(encrypted = false) {
  return zip([
    { name: 'mimetype', text: 'application/epub+zip' },
    {
      name: 'META-INF/container.xml',
      text: '<container><rootfiles><rootfile full-path="OEBPS/content.opf"/></rootfiles></container>',
    },
    ...(encrypted
      ? [{ name: 'META-INF/encryption.xml', text: '<encryption><CipherReference URI="OEBPS/ch1.xhtml"/></encryption>' }]
      : []),
    {
      name: 'OEBPS/content.opf',
      text: `<package><metadata><dc:title>The Test &amp; Book</dc:title><dc:creator>Ann Author</dc:creator><dc:language>en</dc:language></metadata>
        <manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
        <item id="c1" href="ch1.xhtml" media-type="application/xhtml+xml"/><item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/></manifest>
        <spine><itemref idref="c1"/><itemref idref="c2"/></spine></package>`,
      deflate: true,
    },
    {
      name: 'OEBPS/nav.xhtml',
      text: '<nav epub:type="toc"><ol><li><a href="ch1.xhtml">One</a></li><li><a href="text/ch2.xhtml#x">Two</a></li></ol></nav>',
    },
    {
      name: 'OEBPS/ch1.xhtml',
      text: `<html><body><h1>Ignored</h1><p>${para(30)}</p><p>Second&nbsp;para here.</p></body></html>`,
      deflate: true,
    },
    { name: 'OEBPS/text/ch2.xhtml', text: `<html><body><p>${para(40, 'story')}</p></body></html>` },
  ])
}

describe('en-core book parser', () => {
  it('đọc EPUB (stored + deflate), tiêu đề từ mục lục nav', async () => {
    const b = await parseBook('book.epub', await epub())
    expect(b).toMatchObject({ title: 'The Test & Book', author: 'Ann Author', language: 'en', format: 'epub' })
    expect(b.chapters.map((c) => c.title)).toEqual(['One', 'Two'])
    // tiêu đề h1 cũng là một đoạn, như desktop
    expect(b.chapters[0]?.body.split(/\n\n/)).toHaveLength(3)
    expect(b.chapters[0]?.words).toBeGreaterThan(30)
  })

  it('chặn EPUB có DRM và file không phải sách', async () => {
    await expect(parseBook('book.epub', await epub(true))).rejects.toMatchObject({ code: 'book_drm' })
    await expect(parseBook('book.epub', await epub(), tinyInflate)).rejects.toMatchObject({ code: 'book_too_large' })
    await expect(parseBook('x.epub', new Uint8Array([1, 2, 3, 4, 5]))).rejects.toBeInstanceOf(BookError)
    await expect(parseBook('x.pdf', new Uint8Array([37, 80, 68, 70]))).rejects.toMatchObject({
      code: 'book_format',
    })
    await expect(parseBook('x.txt', new Uint8Array(0))).rejects.toMatchObject({ code: 'book_empty' })
  })

  it('đọc TXT kiểu Gutenberg, tách chương theo tiêu đề', () => {
    const text = [
      'Title: Little Tale',
      'Author: Bo',
      '*** START OF THE PROJECT GUTENBERG EBOOK LITTLE TALE ***',
      'CHAPTER I',
      '',
      para(20),
      '',
      'CHAPTER II',
      '',
      para(25),
      '*** END OF THE PROJECT GUTENBERG EBOOK ***',
      'license text',
    ].join('\n')
    const b = parseTxt(text, 'little_tale.txt')
    expect(b).toMatchObject({ title: 'Little Tale', author: 'Bo', format: 'txt' })
    expect(b.chapters.map((c) => c.title)).toEqual(['CHAPTER I', 'CHAPTER II'])
    expect(b.chapters.some((c) => c.body.includes('license'))).toBe(false)
  })

  it('HTML thành đoạn, giải mã thực thể, cắt đoạn dài', () => {
    expect(htmlToParagraphs('<body><p>A&#39;s <b>bold</b></p><script>x</script><p>B &mdash; c</p></body>')).toEqual([
      "A's bold",
      'B — c',
    ])
    expect(decodeEntities('&amp;&lt;&#x41;&unknown;')).toBe('&<A&unknown;')
    const long = Array.from({ length: 400 }, () => 'This is a sentence.').join(' ')
    const parts = splitLongParagraph(long, 1000)
    expect(parts.every((p) => p.length <= 1000)).toBe(true)
    expect(parts.join(' ')).toBe(long)
    expect(BOOK_LIMITS.chapters).toBe(500)
  })
})

describe('en-core books', () => {
  const parsed = {
    title: '  My  Book ',
    author: 'Me',
    language: 'en',
    format: 'txt' as const,
    truncated: false,
    chapters: [
      { title: 'Part 1', body: `${para(60)}\n\nThe ubiquitous fox ran quickly.`, words: 66 },
      { title: '', body: para(40), words: 41 },
    ],
  }

  it('bản ghi sách mới: id theo tiêu đề, chống trùng, giới hạn', () => {
    const a = newBookRecords(parsed, [], NOW)
    expect(a.book).toMatchObject({ id: 'bk-my-book', title: 'My Book', chapters: 2, words: 107 })
    expect(a.chapters[1]?.title).toBe('Chapter 2')
    expect(() => newBookRecords(parsed, [a.book], NOW)).toThrow(/đã có/)
    const b = newBookRecords({ ...parsed, title: 'My Book!' }, [a.book], NOW)
    expect(b.book.id).toBe('bk-my-book-2')
    const many = Array.from({ length: MAX_BOOKS }, (_, i) => ({ ...a.book, id: `b${i}`, title: `t${i}` }))
    expect(() => newBookRecords(parsed, many, NOW)).toThrow(/40/)
  })

  it('hoàn thành chương: XP lần đầu, đọc lướt không tính, thống kê và chuỗi', () => {
    const { book, chapters } = newBookRecords(parsed, [], NOW)
    const ch = chapters[0] as ChapterRecord
    const fast = completeChapter(fresh(), book, ch, 1, NOW, uuid)
    expect(fast).toMatchObject({ tooFast: true, xp: 0, rows: [] })
    expect(fast.chapter.completedAt).toBeNull()
    const ok = completeChapter(fresh(), book, { ...ch, position: 3 }, 60, NOW, uuid)
    expect(ok.firstTime).toBe(true)
    expect(ok.chapter).toMatchObject({ completedAt: NOW.toISOString(), seconds: 60, wpm: 66, position: null })
    expect(of(ok.rows, 'activity_log')[0]?.data).toMatchObject({ action: 'reading_done', ref: 'book:bk-my-book:0' })
    expect(of(ok.rows, 'skill_levels')[0]?.data.score).toBe(0.3)
    expect(ok.book.lastChapter).toBe(1)
    const again = completeChapter(fresh(), book, ok.chapter, 30, NOW, uuid)
    expect(again).toMatchObject({ firstTime: false, xp: 0 })
    expect(again.chapter.wpm).toBe(132)

    const yesterday = { ...(chapters[1] as ChapterRecord), completedAt: '2026-03-09T09:00:00.000Z', seconds: 600 }
    const stats = bookStats([book], [ok.chapter, yesterday], { kind: 'minutes', value: 1 }, NOW)
    expect(stats).toMatchObject({
      books: 1,
      booksFinished: 1,
      chaptersRead: 2,
      streak: 2,
      readToday: true,
      goalMet: true,
    })
    expect(stats.days).toHaveLength(14)
    expect(summarizeBook(book, [ok.chapter]).chaptersDone).toBe(1)
  })

  it('quiz chương: chỉ lần đầu cộng kỹ năng', () => {
    const { chapters } = newBookRecords(parsed, [], NOW)
    const qs = chapterQuestions('bk-my-book', 0, [
      { prompt: 'Q?', options: ['a', 'b', 'c', 'd'], answerIndex: 1, explanationVi: 'vì' },
      { prompt: 'Q2?', options: ['a', 'b', 'c', 'd'], answerIndex: 0, explanationVi: 'vì' },
    ])
    expect(qs[0]).toMatchObject({ id: 'book:bk-my-book:0-q1', type: 'mcq', explanation: 'vì' })
    const first = checkChapterQuiz(fresh(), chapters[0]!, qs, [1, 3], NOW)
    expect(first).toMatchObject({ score: 1, total: 2, firstTime: true })
    expect(first.skill?.score).toBe(0.9)
    const second = checkChapterQuiz(fresh(), first.chapter, qs, [1, 0], NOW)
    expect(second).toMatchObject({ score: 2, firstTime: false, skill: null, rows: [] })
  })

  it('từ khó lưu kèm câu; sổ tay, tìm kiếm, vị trí đọc', () => {
    const body = parsed.chapters[0]!.body
    const res = hardWordRows(
      fresh(),
      'bk-my-book',
      0,
      body,
      [{ word: 'ubiquitous', form: 'ubiquitous', cefr: 'C1', ipa: null, pos: 'adj', vi: ['phổ biến'], count: 1 }],
      NOW,
      uuid,
    )
    expect(res).toMatchObject({ saved: 1, total: 1 })
    const voc = of(res.rows, 'vocabulary')[0]
    expect(voc?.data).toMatchObject({ source_module: 'reading', source_ref: 'book:bk-my-book:0' })
    expect(String(voc?.data.examples)).toContain('The ubiquitous fox ran quickly.')

    let c = apply(fresh(), res.rows)
    c = apply(c, [
      addHighlightRow({ passageId: 'book:bk-my-book:0', text: 'The ubiquitous fox', note: 'hay' }, NOW, uuid),
    ])
    const { book, chapters } = newBookRecords(parsed, [], NOW)
    const nb = bookNotebook(c, summarizeBook(book, chapters), [{ idx: 0, title: 'Part 1', body }], NOW)
    expect(nb.notes[0]).toMatchObject({ idx: 0, para: 1, note: 'hay' })
    expect(nb.words[0]).toMatchObject({ word: 'ubiquitous', idx: 0 })
    expect(nb.wordsDue).toBe(1)

    const s = searchBook([{ idx: 0, title: 'Part 1', body }], 'fox')
    expect(s).toMatchObject({ total: 1, chapters: 1 })
    expect(s.hits[0]).toMatchObject({ para: 1, match: 'fox' })
    expect(searchBook([{ idx: 0, title: 'Part 1', body }], 'x').total).toBe(0)

    expect(clampPosition(body, 0)).toBeNull()
    expect(clampPosition(body, 99)).toBe(1)
    expect(toGoal({ kind: 'chapters', value: 3 })).toEqual({ kind: 'chapters', value: 3 })
    expect(toGoal({ kind: 'minutes', value: 999 })).toEqual({ kind: 'minutes', value: 15 })
  })
})

export type { BookRecord }
