// Bộ phân tích nhập sách: EPUB 3/2, .txt, và mọi đầu vào thù địch (zip bomb, header giả, DRM, rác) kết thúc bằng lỗi người dùng
import { deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { UserError } from '../../src/main/kernel/errors'
import {
  BOOK_LIMITS,
  decodeEntities,
  htmlToParagraphs,
  parseBook,
  parseEpub,
  parseTxt,
  splitLongParagraph,
  ZipReader,
} from '../../src/modules/reading/main/books'
import { filler, makeEpub, makeZip } from '../helpers/epub'

// Chạy hàm và khẳng định nó ném UserError, trả về mã lỗi
const code = (fn: () => unknown) => {
  try {
    fn()
  } catch (err) {
    expect(err).toBeInstanceOf(UserError)
    return (err as UserError).code
  }
  return 'no error'
}

describe('reading – EPUB import', () => {
  it('reads an EPUB 3 book: metadata, chapter titles from the nav, paragraphs as plain text', () => {
    const book = parseEpub(
      makeEpub({
        title: 'The Harbour & the Hill',
        author: 'Mai Tran',
        cover: true,
        chapters: [
          { title: 'Arrival', paragraphs: [filler(3), 'He said &ldquo;hello&rdquo; &amp; waved&#8212;twice.'] },
          { title: 'The Storm', paragraphs: [filler(4, 1), `<em>Rain</em> fell<br/>all night.`] },
        ],
      }),
    )
    expect(book).toMatchObject({ title: 'The Harbour & the Hill', author: 'Mai Tran', language: 'en', format: 'epub' })
    expect(book.chapters.map((c) => c.title)).toEqual(['TOC: Arrival', 'TOC: The Storm'])
    const [first, second] = book.chapters
    expect(first?.body.split('\n\n')).toEqual(['Arrival', filler(3), 'He said “hello” & waved—twice.'])
    expect(second?.body).toContain('Rain fell all night.')
    expect(book.chapters.map((c) => c.body).join(' ')).not.toMatch(/alert|margin/)
    expect(first?.words).toBeGreaterThan(40)
    expect(book.truncated).toBe(false)
  })

  it('reads an EPUB 2 book with an NCX table of contents and stored (uncompressed) entries', () => {
    const buf = makeEpub({ version: 2, chapters: [{ title: 'One', paragraphs: [filler(4)] }] })
    const book = parseEpub(buf)
    expect(book.chapters).toHaveLength(1)
    expect(book.chapters[0]?.title).toBe('TOC: One')
    const zip = new ZipReader(buf)
    expect(zip.text('mimetype')).toBe('application/epub+zip')
  })

  it('splits a very long chapter into parts at paragraph boundaries', () => {
    const paragraphs = Array.from({ length: 60 }, (_, i) => filler(12, i))
    const book = parseEpub(makeEpub({ chapters: [{ title: 'Long', paragraphs }] }))
    expect(book.chapters.length).toBeGreaterThan(1)
    expect(book.chapters[0]?.title).toMatch(/^TOC: Long \(1\/\d+\)$/)
    for (const c of book.chapters) expect(c.body.length).toBeLessThanOrEqual(BOOK_LIMITS.chapterChars)
    const total = book.chapters.reduce((a, c) => a + c.words, 0)
    expect(total).toBeGreaterThan(9000)
  })

  it('refuses DRM-protected books and encrypted entries', () => {
    const drm = makeEpub({
      chapters: [{ title: 'Secret', paragraphs: [filler(4)] }],
      extra: [
        {
          name: 'META-INF/encryption.xml',
          data: '<encryption><EncryptedData><CipherData><CipherReference URI="OEBPS/text/chapter-1.xhtml"/></CipherData></EncryptedData></encryption>',
        },
      ],
    })
    expect(code(() => parseEpub(drm))).toBe('book_drm')
    const flagged = makeZip([{ name: 'a.txt', data: 'x', encrypted: true }])
    expect(code(() => new ZipReader(flagged).read('a.txt'))).toBe('book_drm')
  })

  it('stops zip bombs: an entry inflating past the limit, even when its header lies about the size', () => {
    const zeros = Buffer.alloc(BOOK_LIMITS.entryBytes + 1024)
    expect(deflateRawSync(zeros).length).toBeLessThan(100_000)
    const honest = makeZip([{ name: 'big.xhtml', data: zeros }])
    expect(code(() => new ZipReader(honest).read('big.xhtml'))).toBe('book_too_large')
    const lying = makeZip([{ name: 'big.xhtml', data: zeros, declaredSize: 10 }])
    expect(code(() => new ZipReader(lying).read('big.xhtml'))).toBe('book_too_large')
  })

  it('turns garbage, truncated and mutated files into user errors', () => {
    expect(code(() => parseBook('x.epub', Buffer.from('not a zip at all')))).toBe('book_invalid')
    const good = makeEpub({ chapters: [{ title: 'A', paragraphs: [filler(5)] }] })
    expect(code(() => parseBook('x.epub', good.subarray(0, good.length - 40)))).toBe('book_invalid')
    expect(code(() => parseBook('x.epub', makeZip([{ name: 'readme.txt', data: 'hi' }])))).toBe('book_invalid')
    expect(code(() => parseBook('x.pdf', Buffer.from('%PDF-1.7 ...')))).toBe('book_format')
    expect(code(() => parseBook('x.epub', Buffer.alloc(0)))).toBe('book_empty')
    // Lật byte ngẫu nhiên ở bất kỳ đâu: ra kết quả hoặc UserError, không gì khác
    let seed = 7
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
    for (let n = 0; n < 300; n++) {
      const b = Buffer.from(good)
      for (let k = 0; k < 1 + Math.floor(rnd() * 6); k++) b[Math.floor(rnd() * b.length)] = Math.floor(rnd() * 256)
      try {
        parseBook('mutated.epub', b)
      } catch (err) {
        expect(err).toBeInstanceOf(UserError)
      }
    }
  })

  it('decodes HTML entities and keeps only text from markup', () => {
    expect(decodeEntities('&lt;b&gt; &#x41;&#66; &eacute; &unknown; &#0;')).toBe('<b> AB é &unknown; ')
    expect(
      htmlToParagraphs(
        '<html><head><title>T</title></head><body><p>One <a href="x">link</a></p><!-- c --><div>Two</div></body></html>',
      ),
    ).toEqual(['One link', 'Two'])
  })
})

describe('reading – .txt import', () => {
  const gutenberg = [
    'The Project Gutenberg eBook of A Small Town',
    '',
    'Title: A Small Town',
    '',
    'Author: Jane Doe',
    '',
    'Language: English',
    '',
    '*** START OF THE PROJECT GUTENBERG EBOOK A SMALL TOWN ***',
    '',
    'CHAPTER I',
    '',
    filler(3).replace(/\. /g, '.\n'),
    '',
    filler(3, 2),
    '',
    'CHAPTER II',
    '',
    filler(4, 1),
    '',
    '*** END OF THE PROJECT GUTENBERG EBOOK A SMALL TOWN ***',
    '',
    'Licence text that must not be imported.',
  ].join('\r\n')

  it('reads a Project Gutenberg text: title and author, chapters, licence stripped, hard wraps joined', () => {
    const book = parseTxt(gutenberg, 'pg123.txt')
    expect(book).toMatchObject({ title: 'A Small Town', author: 'Jane Doe', language: 'English', format: 'txt' })
    expect(book.chapters.map((c) => c.title)).toEqual(['CHAPTER I', 'CHAPTER II'])
    expect(book.chapters[0]?.body.split('\n\n')).toEqual([filler(3), filler(3, 2)])
    expect(book.chapters.map((c) => c.body).join(' ')).not.toMatch(/Licence|Gutenberg/)
  })

  it('a hand-made text: the Title/Author header names the book and never becomes an "Opening" chapter', () => {
    const text = [
      'Title: The Extraordinarily Long and Winding Chronicle of the Lighthouse Keeper Who Wrote Letters to the Sea',
      'Author: Nguyễn Thị Minh Anh và Những Người Bạn Đồng Hành',
      '',
      'CHAPTER I',
      '',
      filler(3),
      '',
      'CHAPTER II',
      '',
      filler(3, 1),
    ].join('\n')
    const book = parseTxt(text, 'letters.txt')
    expect(book.title).toMatch(/^The Extraordinarily Long/)
    expect(book.author).toBe('Nguyễn Thị Minh Anh và Những Người Bạn Đồng Hành')
    expect(book.chapters.map((c) => c.title)).toEqual(['CHAPTER I', 'CHAPTER II'])
    expect(book.chapters.map((c) => c.body).join(' ')).not.toMatch(/Title:|Author:/)
    // a real opening paragraph before the first heading is kept
    const withPrologue = parseTxt(
      `Title: X\nAuthor: Y\n\n${filler(3, 4)}\n\n${text.split('\n').slice(3).join('\n')}`,
      'x.txt',
    )
    expect(withPrologue.chapters.map((c) => c.title)).toEqual(['Opening', 'CHAPTER I', 'CHAPTER II'])
    expect(withPrologue.chapters[0]?.body).toBe(filler(3, 4))
  })

  it('splits a text without headings into parts and names it after the file', () => {
    const text = Array.from({ length: 40 }, (_, i) => filler(10, i)).join('\n\n')
    const book = parseTxt(text, 'C:\\books\\my_short_story.txt')
    expect(book.title).toBe('my short story')
    expect(book.chapters.length).toBeGreaterThan(1)
    expect(book.chapters[0]?.title).toBe('Part 1')
  })

  it('splits text without any line breaks (or one huge word) so no chapter grows unbounded', () => {
    const oneLine = Array.from({ length: 700 }, (_, i) => filler(1, i)).join(' ')
    const book = parseTxt(oneLine, 'wall.txt')
    expect(book.chapters.length).toBeGreaterThan(3)
    for (const c of book.chapters) {
      expect(c.body.length).toBeLessThanOrEqual(BOOK_LIMITS.chapterChars)
      for (const p of c.body.split(/\n\n/)) expect(p.length).toBeLessThanOrEqual(BOOK_LIMITS.paragraphChars)
    }
    expect(book.chapters.map((c) => c.body.replace(/\s+/g, ' ')).join(' ')).toBe(oneLine)
    const word = parseTxt(`${filler(3)} ${'x'.repeat(100_000)} ${filler(3, 1)}`, 'w.txt')
    for (const c of word.chapters) expect(c.body.length).toBeLessThanOrEqual(BOOK_LIMITS.chapterChars)
  })

  it('never loops on a tiny or bogus split limit (regression: flatMap passed the index as the limit)', () => {
    const long = filler(80)
    expect(splitLongParagraph(long, 0).join(' ')).toBe(long)
    expect(splitLongParagraph(long, Number.NaN).join(' ')).toBe(long)
    expect(splitLongParagraph('x'.repeat(5000), 1).join('')).toBe('x'.repeat(5000))
  })

  it('handles UTF-16 and latin1 files, and refuses binary files renamed to .txt', () => {
    const text = `Café story\n\n${filler(4)}`
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')])
    expect(parseBook('a.txt', utf16).chapters[0]?.body).toContain('Café story')
    const latin1 = Buffer.from(text, 'latin1')
    expect(parseBook('b.txt', latin1).chapters[0]?.body).toContain('Café story')
    const binary = Buffer.from(Array.from({ length: 4000 }, (_, i) => (i * 7) % 32))
    expect(code(() => parseBook('c.txt', binary))).toBe('book_format')
    expect(code(() => parseBook('d.txt', Buffer.from('too short')))).toBe('book_empty')
  })
})
