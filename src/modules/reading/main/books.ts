// Importing the learner's own books (EPUB 2/3 or plain .txt) as plain text chapters. No Electron imports and no
// dependencies: a small ZIP reader on top of node:zlib, regex-based OPF/XHTML handling. Book HTML is never rendered –
// only its text is kept, so scripts, styles and links inside a book can do nothing.
//
// Hard limits keep a hostile or broken file harmless: file size, number of ZIP entries, inflated size per entry and
// in total (zip bombs), chapters and words per book.
import { inflateRawSync } from 'node:zlib'
import { countWords } from '@core/text'
import { UserError } from '../../../main/kernel/errors'
import { splitParagraphs } from '../contract'

export const BOOK_LIMITS = {
  /** Size of the imported file. */
  fileBytes: 30 * 1024 * 1024,
  zipEntries: 5000,
  /** Inflated size of one ZIP entry. */
  entryBytes: 16 * 1024 * 1024,
  /** Inflated size of everything read from one EPUB. */
  totalBytes: 96 * 1024 * 1024,
  chapters: 500,
  /** Words kept per book; the rest is cut off (the book is marked truncated). */
  words: 600_000,
  /** Longer chapters are split into parts of about `partChars` (characters keep every part a 10–15 minute read). */
  chapterChars: 18_000,
  partChars: 12_000,
  /** Longer paragraphs (or text without any line breaks) are split at sentence ends. */
  paragraphChars: 3_000,
  /** Spine documents with fewer words (cover, blank pages) are skipped. */
  minChapterWords: 12,
} as const

export interface ParsedChapter {
  title: string
  /** Paragraphs separated by a blank line. */
  body: string
  words: number
}

export interface ParsedBook {
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  chapters: ParsedChapter[]
  /** The book was longer than BOOK_LIMITS.words / chapters and was cut off. */
  truncated: boolean
}

const invalid = (msg = 'File sách bị hỏng hoặc không đúng định dạng EPUB.') => new UserError('book_invalid', msg)

// ---------- ZIP ----------

interface ZipEntry {
  name: string
  method: number
  flags: number
  compSize: number
  size: number
  offset: number
}

export class ZipReader {
  private readonly entries = new Map<string, ZipEntry>()
  private inflated = 0

  constructor(private readonly buf: Buffer) {
    const min = Math.max(0, buf.length - 22 - 0xffff)
    let eocd = -1
    for (let i = buf.length - 22; i >= min; i--) {
      if (buf.readUInt32LE(i) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) throw invalid()
    const count = buf.readUInt16LE(eocd + 10)
    const cdSize = buf.readUInt32LE(eocd + 12)
    const cdOffset = buf.readUInt32LE(eocd + 16)
    if (count === 0xffff || cdOffset === 0xffffffff) throw invalid('File EPUB dạng ZIP64 chưa được hỗ trợ.')
    if (count > BOOK_LIMITS.zipEntries) throw invalid('File có quá nhiều mục bên trong.')
    if (cdOffset + cdSize > buf.length) throw invalid()
    let p = cdOffset
    for (let n = 0; n < count; n++) {
      if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw invalid()
      const nameLen = buf.readUInt16LE(p + 28)
      const extraLen = buf.readUInt16LE(p + 30)
      const commentLen = buf.readUInt16LE(p + 32)
      if (p + 46 + nameLen > buf.length) throw invalid()
      const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
      this.entries.set(name, {
        name,
        flags: buf.readUInt16LE(p + 8),
        method: buf.readUInt16LE(p + 10),
        compSize: buf.readUInt32LE(p + 20),
        size: buf.readUInt32LE(p + 24),
        offset: buf.readUInt32LE(p + 42),
      })
      p += 46 + nameLen + extraLen + commentLen
    }
  }

  names(): string[] {
    return [...this.entries.keys()]
  }

  has(name: string): boolean {
    return this.entries.has(name)
  }

  /** The entry's bytes, or null when it does not exist. Throws on encrypted, unsupported or oversized entries. */
  read(name: string): Buffer | null {
    const e = this.entries.get(name)
    if (!e) return null
    if (e.flags & 1) throw new UserError('book_drm', 'Sách này được mã hóa (DRM) nên không thể nhập.')
    if (e.size > BOOK_LIMITS.entryBytes) throw new UserError('book_too_large', 'Một phần của sách quá lớn.')
    const h = e.offset
    if (h + 30 > this.buf.length || this.buf.readUInt32LE(h) !== 0x04034b50) throw invalid()
    const start = h + 30 + this.buf.readUInt16LE(h + 26) + this.buf.readUInt16LE(h + 28)
    const end = start + e.compSize
    if (end > this.buf.length) throw invalid()
    const raw = this.buf.subarray(start, end)
    let out: Buffer
    if (e.method === 0) out = Buffer.from(raw)
    else if (e.method === 8) {
      const room = Math.min(BOOK_LIMITS.entryBytes, BOOK_LIMITS.totalBytes - this.inflated)
      if (room <= 0) throw new UserError('book_too_large', 'Sách giải nén ra quá lớn.')
      try {
        out = inflateRawSync(raw, { maxOutputLength: room })
      } catch (err) {
        if ((err as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE')
          throw new UserError('book_too_large', 'Sách giải nén ra quá lớn.')
        throw invalid()
      }
    } else throw invalid('File EPUB dùng kiểu nén không được hỗ trợ.')
    this.inflated += out.length
    if (this.inflated > BOOK_LIMITS.totalBytes) throw new UserError('book_too_large', 'Sách giải nén ra quá lớn.')
    return out
  }

  text(name: string): string | null {
    const b = this.read(name)
    return b ? decodeText(b) : null
  }
}

// ---------- text helpers ----------

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  shy: '',
  zwnj: '',
  zwj: '',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  middot: '·',
  bull: '•',
  dagger: '†',
  Dagger: '‡',
  sect: '§',
  para: '¶',
  pound: '£',
  euro: '€',
  cent: '¢',
  yen: '¥',
  times: '×',
  divide: '÷',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  euml: 'ë',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  auml: 'ä',
  aring: 'å',
  aelig: 'æ',
  ccedil: 'ç',
  iacute: 'í',
  igrave: 'ì',
  icirc: 'î',
  iuml: 'ï',
  ntilde: 'ñ',
  oacute: 'ó',
  ograve: 'ò',
  ocirc: 'ô',
  ouml: 'ö',
  oslash: 'ø',
  oelig: 'œ',
  uacute: 'ú',
  ugrave: 'ù',
  ucirc: 'û',
  uuml: 'ü',
  szlig: 'ß',
  Eacute: 'É',
  Agrave: 'À',
  Ccedil: 'Ç',
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,8});/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
        ? String.fromCodePoint(code)
        : ''
    }
    return NAMED[e] ?? m
  })
}

/** UTF-8 (BOM stripped), UTF-16 with a BOM, or Windows-1252 when the bytes are not valid UTF-8. */
export function decodeText(b: Buffer): string {
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return b.toString('utf16le', 2)
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) {
    const swapped = Buffer.from(b.subarray(2, 2 + ((b.length - 2) & ~1)))
    return swapped.swap16().toString('utf16le')
  }
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    // not valid UTF-8: most older English e-texts are Windows-1252 / ISO-8859-1
    text = new TextDecoder('windows-1252').decode(b)
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

const BLOCK =
  /<\/?(?:p|div|h[1-6]|li|ul|ol|dl|dd|dt|blockquote|tr|table|section|article|header|footer|aside|nav|pre|figure|figcaption|hr|address|center|body)\b[^>]*>/gi

/** Text paragraphs of an (X)HTML document. Tags are dropped; only text survives. */
export function htmlToParagraphs(html: string): string[] {
  const body = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html)?.[1] ?? html
  const s = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ')
    .replace(/<(script|style|svg|math|rt|rp|head|title)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(BLOCK, '\n\n')
    .replace(/<[^>]*>/g, '')
  return decodeEntities(s)
    .split(/\n[ \t\r\u00a0]*\n/)
    .map(cleanParagraph)
    .filter((p) => p.length > 0)
}

const cleanParagraph = (p: string) =>
  p
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u00ad]/g, '')
    .replace(/[ \t\r\n\f\v\u00a0\u2000-\u200a\u3000]+/g, ' ')
    .trim()

const inlineText = (html: string) => cleanParagraph(decodeEntities(html.replace(/<[^>]*>/g, ' ')))

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[(m[1] as string).toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? '')
  }
  return out
}

/** Resolves an href inside the EPUB relative to `base` (the directory of the referring file). */
function resolvePath(base: string, href: string): string {
  let ref = href.split('#')[0] ?? ''
  try {
    ref = decodeURIComponent(ref)
  } catch {
    // keep the raw href
  }
  const parts = (ref.startsWith('/') ? ref.slice(1) : base ? `${base}/${ref}` : ref).split('/')
  const out: string[] = []
  for (const p of parts) {
    if (p === '..') out.pop()
    else if (p && p !== '.') out.push(p)
  }
  return out.join('/')
}

const dirOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')

// ---------- chapters ----------

interface RawChapter {
  title: string
  paragraphs: string[]
}

/** Splits an overlong paragraph at sentence ends (or, without any, at a space) into pieces of ≤ paragraphChars. */
export function splitLongParagraph(p: string, maxChars: number = BOOK_LIMITS.paragraphChars): string[] {
  // never below 200 characters: a tiny or bogus limit (e.g. an array index from flatMap) would loop forever
  const max = Math.max(200, Number.isFinite(maxChars) ? maxChars : BOOK_LIMITS.paragraphChars)
  const out: string[] = []
  let rest = p
  while (rest.length > max) {
    const head = rest.slice(0, max)
    let cut = -1
    for (const m of head.matchAll(/[.!?…]["”’)\]]*\s+/g)) if (m.index >= max / 3) cut = m.index + m[0].length
    if (cut < 0) cut = head.lastIndexOf(' ') > max / 3 ? head.lastIndexOf(' ') + 1 : max
    out.push(rest.slice(0, cut).trim())
    rest = rest.slice(cut)
  }
  if (rest.trim()) out.push(rest.trim())
  return out.filter(Boolean)
}

/** Pages of a chapter for a phone screen (Telegram): paragraphs packed up to `max` characters per page. */
/** Paragraphs exactly as the reader in the app splits a chapter. */
export const readerParagraphs = splitParagraphs

/** Where each piece starts in the text (pieces in order; a piece not found keeps the previous position). */
function startsOf(body: string, pieces: string[]): number[] {
  let at = 0
  return pieces.map((p) => {
    const i = p ? body.indexOf(p, at) : -1
    if (i < 0) return at
    at = i + p.length
    return i
  })
}

/** The reader paragraph a phone page starts with. */
export function paragraphOfPage(body: string, page: number, max = 1400): number {
  const pages = pagesOf(body, max)
  const p = Math.min(Math.max(0, Math.trunc(page) || 0), pages.length - 1)
  const pageStart =
    startsOf(
      body,
      pages.map((x) => x[0] ?? ''),
    )[p] ?? 0
  const paraStarts = startsOf(body, readerParagraphs(body))
  let n = 0
  for (let i = 0; i < paraStarts.length; i++) if ((paraStarts[i] ?? 0) <= pageStart) n = i
  return n
}

/** The phone page that shows a reader paragraph. */
export function pageOfParagraph(body: string, para: number, max = 1400): number {
  const paras = readerParagraphs(body)
  if (!paras.length) return 0
  const p = Math.min(Math.max(0, Math.trunc(para) || 0), paras.length - 1)
  const target = startsOf(body, paras)[p] ?? 0
  const pageStarts = startsOf(
    body,
    pagesOf(body, max).map((x) => x[0] ?? ''),
  )
  let n = 0
  for (let i = 0; i < pageStarts.length; i++) if ((pageStarts[i] ?? 0) <= target) n = i
  return n
}

export function pagesOf(body: string, max = 1400): string[][] {
  const pages: string[][] = []
  let cur: string[] = []
  let n = 0
  for (const p of body.split(/\n\s*\n/).flatMap((x) => splitLongParagraph(x.trim(), max))) {
    if (!p) continue
    if (cur.length && n + p.length + 2 > max) {
      pages.push(cur)
      cur = []
      n = 0
    }
    cur.push(p)
    n += p.length + 2
  }
  if (cur.length) pages.push(cur)
  return pages.length ? pages : [['']]
}

/** Packs paragraphs into parts of about partChars; a short tail joins the previous part when it still fits. */
export function packParagraphs(paragraphs: string[]): string[][] {
  const parts: string[][] = []
  let cur: string[] = []
  let n = 0
  for (const p of paragraphs) {
    cur.push(p)
    n += p.length + 2
    if (n >= BOOK_LIMITS.partChars) {
      parts.push(cur)
      cur = []
      n = 0
    }
  }
  if (cur.length) {
    const last = parts[parts.length - 1]
    const lastChars = last ? last.reduce((a, x) => a + x.length + 2, 0) : 0
    if (last && n < BOOK_LIMITS.partChars / 3 && lastChars + n <= BOOK_LIMITS.chapterChars) last.push(...cur)
    else parts.push(cur)
  }
  return parts
}

/** Drops near-empty chapters, splits overlong ones into parts and applies the per-book limits. */
export function finalizeChapters(raw: RawChapter[]): { chapters: ParsedChapter[]; truncated: boolean } {
  const chapters: ParsedChapter[] = []
  let total = 0
  let truncated = false
  const push = (title: string, paragraphs: string[]) => {
    const body = paragraphs.join('\n\n')
    const words = countWords(body)
    if (chapters.length >= BOOK_LIMITS.chapters || total + words > BOOK_LIMITS.words) {
      truncated = true
      return
    }
    chapters.push({ title: title.slice(0, 200), body, words })
    total += words
  }
  for (const ch of raw) {
    if (truncated) break
    const paragraphs = ch.paragraphs.flatMap((p) => splitLongParagraph(p))
    if (countWords(paragraphs.join(' ')) < BOOK_LIMITS.minChapterWords) continue
    const chars = paragraphs.reduce((a, p) => a + p.length + 2, 0)
    if (chars <= BOOK_LIMITS.chapterChars) {
      push(ch.title, paragraphs)
      continue
    }
    const parts = packParagraphs(paragraphs)
    parts.forEach((p, i) => push(parts.length > 1 ? `${ch.title} (${i + 1}/${parts.length})` : ch.title, p))
  }
  return { chapters, truncated }
}

// ---------- EPUB ----------

function tocTitles(
  zip: ZipReader,
  opfDir: string,
  manifest: Map<string, { href: string; type: string; props: string }>,
  spineToc: string | undefined,
) {
  const titles = new Map<string, string>()
  const add = (path: string, title: string) => {
    const t = cleanParagraph(title)
    if (t && !titles.has(path)) titles.set(path, t)
  }
  // EPUB 3 navigation document
  const nav = [...manifest.values()].find((m) => m.props.split(/\s+/).includes('nav'))
  if (nav) {
    const path = resolvePath(opfDir, nav.href)
    const html = zip.text(path) ?? ''
    const tocNav =
      /<nav\b[^>]*epub:type\s*=\s*["'][^"']*\btoc\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i.exec(html)?.[1] ?? html
    for (const m of tocNav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = attrs(m[1] ?? '').href
      if (href) add(resolvePath(dirOf(path), href), inlineText(m[2] ?? ''))
    }
  }
  // EPUB 2 NCX
  const ncx =
    (spineToc && manifest.get(spineToc)) || [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml')
  if (ncx && titles.size === 0) {
    const path = resolvePath(opfDir, ncx.href)
    const xml = zip.text(path) ?? ''
    for (const m of xml.matchAll(/<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b([^>]*)\/?>/gi)) {
      const src = attrs(m[2] ?? '').src
      if (src) add(resolvePath(dirOf(path), src), inlineText(m[1] ?? ''))
    }
  }
  return titles
}

export function parseEpub(buf: Buffer): ParsedBook {
  const zip = new ZipReader(buf)
  const container = zip.text('META-INF/container.xml')
  if (!container) throw invalid('Không phải file EPUB (thiếu META-INF/container.xml).')
  const opfPath = /<rootfile\b[^>]*\bfull-path\s*=\s*["']([^"']+)["']/i.exec(container)?.[1]
  const opf = opfPath ? zip.text(resolvePath('', opfPath)) : null
  if (!opfPath || !opf) throw invalid()
  const opfDir = dirOf(resolvePath('', opfPath))

  const meta = (tag: string) => {
    const m = new RegExp(`<(?:dc:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:dc:)?${tag}>`, 'i').exec(opf)
    return m ? inlineText(m[1] ?? '') : ''
  }
  const manifest = new Map<string, { href: string; type: string; props: string }>()
  for (const m of opf.matchAll(/<(?:opf:)?item\b([^>]*)\/?>/gi)) {
    const a = attrs(m[1] ?? '')
    if (a.id && a.href)
      manifest.set(a.id, { href: a.href, type: (a['media-type'] ?? '').toLowerCase(), props: a.properties ?? '' })
  }
  const spineTag = /<(?:opf:)?spine\b([^>]*)>/i.exec(opf)
  const spineToc = spineTag ? attrs(spineTag[1] ?? '').toc : undefined
  const spine: string[] = []
  for (const m of opf.matchAll(/<(?:opf:)?itemref\b([^>]*)\/?>/gi)) {
    const a = attrs(m[1] ?? '')
    if (a.idref && a.linear !== 'no') spine.push(a.idref)
  }
  if (spine.length === 0) throw invalid('Sách không có nội dung để đọc.')

  // DRM: content documents listed in encryption.xml (font obfuscation only touches fonts, which we never read)
  const enc = zip.text('META-INF/encryption.xml')
  const encrypted = new Set<string>()
  if (enc)
    for (const m of enc.matchAll(/<(?:\w+:)?CipherReference\b([^>]*)\/?>/gi)) {
      const uri = attrs(m[1] ?? '').uri
      if (uri) encrypted.add(resolvePath('', uri))
    }

  const titles = tocTitles(zip, opfDir, manifest, spineToc)
  const raw: RawChapter[] = []
  for (const id of spine) {
    const item = manifest.get(id)
    if (!item || !/x?html/.test(item.type || 'xhtml')) continue
    const path = resolvePath(opfDir, item.href)
    if (encrypted.has(path)) throw new UserError('book_drm', 'Sách này được mã hóa (DRM) nên không thể nhập.')
    const html = zip.text(path)
    if (!html) continue
    const paragraphs = htmlToParagraphs(html)
    const heading = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]\s*>/i.exec(html)
    const title = titles.get(path) || (heading ? inlineText(heading[1] ?? '') : '') || ''
    raw.push({ title, paragraphs })
  }
  const { chapters, truncated } = finalizeChapters(raw)
  chapters.forEach((c, i) => {
    if (!c.title) c.title = `Chapter ${i + 1}`
  })
  if (chapters.length === 0) throw new UserError('book_empty', 'Không tìm thấy chữ nào để đọc trong sách này.')
  return {
    title: meta('title').slice(0, 200) || 'Untitled book',
    author: meta('creator').slice(0, 200),
    language: meta('language').slice(0, 20),
    format: 'epub',
    chapters,
    truncated,
  }
}

// ---------- plain text ----------

const CHAPTER_LINE =
  /^(?:(?:chapter|part|book|act|letter|stave)\s+(?:[0-9]{1,4}|[ivxlcdm]{1,8}|the\s+\w+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty[\w-]*|thirty[\w-]*|forty[\w-]*|fifty[\w-]*|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\b|prologue\b|epilogue\b|[ivxlc]{1,7}\.?$)/i

export function parseTxt(text: string, fileName: string): ParsedBook {
  let s = text.replace(/\r\n?/g, '\n')
  // Project Gutenberg: title/author from the header, licence text stripped
  const field = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, 'mi').exec(s.slice(0, 6000))?.[1]?.trim() ?? ''
  const pgTitle = field('Title')
  const pgAuthor = field('Author')
  const start = /^\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*$/im.exec(s)
  if (start) s = s.slice(start.index + start[0].length)
  const end = /^\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*$/im.exec(s)
  if (end) s = s.slice(0, end.index)

  const lines = s.split('\n')
  const blocks = s.split(/\n[ \t]*\n/).filter((b) => b.trim())
  // Hard-wrapped text keeps paragraphs apart with blank lines; otherwise every line is a paragraph.
  const lineParagraphs = lines.filter((l) => l.trim()).length > 40 && blocks.length < lines.length / 25
  const paragraphs = (lineParagraphs ? lines : blocks).map(cleanParagraph).filter(Boolean)

  const raw: RawChapter[] = []
  let cur: RawChapter = { title: '', paragraphs: [] }
  let headings = 0
  for (const p of paragraphs) {
    if (p.length <= 90 && CHAPTER_LINE.test(p)) {
      headings++
      if (cur.paragraphs.length || cur.title) raw.push(cur)
      cur = { title: p, paragraphs: [] }
    } else cur.paragraphs.push(p)
  }
  raw.push(cur)
  let chapters: RawChapter[]
  if (headings >= 2) {
    chapters = raw.map((c, i) => ({ ...c, title: c.title || (i === 0 ? 'Opening' : `Section ${i + 1}`) }))
  } else {
    // no chapter headings: parts of about partChars
    chapters = packParagraphs(paragraphs.flatMap((p) => splitLongParagraph(p))).map((part, k) => ({
      title: `Part ${k + 1}`,
      paragraphs: part,
    }))
  }
  const done = finalizeChapters(chapters)
  if (done.chapters.length === 0) throw new UserError('book_empty', 'File không có đủ chữ để đọc.')
  const base = fileName
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_]+/g, ' ')
    .trim()
  return {
    title: (pgTitle || base || 'Untitled text').slice(0, 200),
    author: pgAuthor.slice(0, 200),
    language: /^Language:\s*(.+)$/im.exec(text.slice(0, 6000))?.[1]?.trim().slice(0, 20) ?? '',
    format: 'txt',
    ...done,
  }
}

/** Parses an uploaded book by its file name. Any failure is a UserError (never an internal error). */
export function parseBook(fileName: string, buf: Buffer): ParsedBook {
  if (buf.length === 0) throw new UserError('book_empty', 'File rỗng.')
  if (buf.length > BOOK_LIMITS.fileBytes) throw new UserError('book_too_large', 'File sách lớn hơn 30 MB.')
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase()
  const isZip = buf.length >= 4 && buf.readUInt32LE(0) === 0x04034b50
  try {
    if (ext === 'epub' || (ext !== 'txt' && isZip)) return parseEpub(buf)
    if (ext === 'txt' || ext === 'text' || !ext) {
      const text = decodeText(buf)
      // a binary file renamed to .txt (PDF, Word, image): many control characters
      const sample = text.slice(0, 20_000)
      // eslint-disable-next-line no-control-regex
      if ((sample.match(/[\x00-\x08\x0e-\x1f]/g) ?? []).length > sample.length / 100)
        throw new UserError('book_format', 'File này không phải văn bản thuần (.txt).')
      return parseTxt(text, fileName)
    }
  } catch (err) {
    if (err instanceof UserError) throw err
    throw invalid()
  }
  throw new UserError('book_format', 'Chỉ nhập được sách .epub hoặc .txt.')
}
