// Nhập sách EPUB/.txt ngay trên điện thoại (bản trình duyệt của reading/main/books.ts)
// Giải nén ZIP bằng DecompressionStream('deflate-raw'), có giới hạn chống zip bomb như desktop
import { countWords } from '@core/text'
import { splitParagraphs } from '@modules/reading/contract'

export const BOOK_LIMITS = {
  fileBytes: 30 * 1024 * 1024,
  zipEntries: 5000,
  entryBytes: 16 * 1024 * 1024,
  totalBytes: 96 * 1024 * 1024,
  chapters: 500,
  words: 600_000,
  chapterChars: 18_000,
  partChars: 12_000,
  paragraphChars: 3_000,
  minChapterWords: 12,
} as const

/** Lỗi nhập sách, thông điệp tiếng Việt hiện thẳng cho người dùng. */
export class BookError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'BookError'
  }
}

const invalid = (msg = 'File sách bị hỏng hoặc không đúng định dạng EPUB.') => new BookError('book_invalid', msg)

export interface ParsedChapter {
  title: string
  body: string
  words: number
}

export interface ParsedBook {
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  chapters: ParsedChapter[]
  truncated: boolean
}

interface ZipEntry {
  method: number
  flags: number
  compSize: number
  size: number
  offset: number
}

export type Inflate = (data: Uint8Array, maxBytes: number) => Promise<Uint8Array>

// Giải nén deflate thô bằng API trình duyệt; vượt giới hạn thì dừng sớm
export const browserInflate: Inflate = async (data, maxBytes) => {
  if (typeof DecompressionStream === 'undefined')
    throw new BookError(
      'book_unsupported',
      'Trình duyệt này chưa giải nén được EPUB. Hãy cập nhật iOS hoặc dùng file .txt.',
    )
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const reader = stream.getReader()
  const parts: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.length
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined)
      throw new BookError('book_too_large', 'Sách giải nén ra quá lớn.')
    }
    parts.push(value)
  }
  const out = new Uint8Array(total)
  let at = 0
  for (const p of parts) {
    out.set(p, at)
    at += p.length
  }
  return out
}

const utf8 = new TextDecoder('utf-8')

// Đọc ZIP tối giản (thư mục trung tâm), không hỗ trợ ZIP64
export class ZipReader {
  private readonly entries = new Map<string, ZipEntry>()
  private readonly view: DataView
  private inflated = 0

  constructor(
    private readonly buf: Uint8Array,
    private readonly inflate: Inflate = browserInflate,
  ) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
    const v = this.view
    const min = Math.max(0, buf.length - 22 - 0xffff)
    let eocd = -1
    for (let i = buf.length - 22; i >= min; i--) {
      if (v.getUint32(i, true) === 0x06054b50) {
        eocd = i
        break
      }
    }
    if (eocd < 0) throw invalid()
    const count = v.getUint16(eocd + 10, true)
    const cdSize = v.getUint32(eocd + 12, true)
    const cdOffset = v.getUint32(eocd + 16, true)
    if (count === 0xffff || cdOffset === 0xffffffff) throw invalid('File EPUB dạng ZIP64 chưa được hỗ trợ.')
    if (count > BOOK_LIMITS.zipEntries) throw invalid('File có quá nhiều mục bên trong.')
    if (cdOffset + cdSize > buf.length) throw invalid()
    let p = cdOffset
    for (let k = 0; k < count; k++) {
      if (p + 46 > buf.length || v.getUint32(p, true) !== 0x02014b50) throw invalid()
      const nameLen = v.getUint16(p + 28, true)
      const extraLen = v.getUint16(p + 30, true)
      const commentLen = v.getUint16(p + 32, true)
      if (p + 46 + nameLen > buf.length) throw invalid()
      const name = utf8.decode(buf.subarray(p + 46, p + 46 + nameLen))
      this.entries.set(name, {
        flags: v.getUint16(p + 8, true),
        method: v.getUint16(p + 10, true),
        compSize: v.getUint32(p + 20, true),
        size: v.getUint32(p + 24, true),
        offset: v.getUint32(p + 42, true),
      })
      p += 46 + nameLen + extraLen + commentLen
    }
  }

  names(): string[] {
    return [...this.entries.keys()]
  }

  // Byte của mục, null nếu không có
  async read(name: string): Promise<Uint8Array | null> {
    const e = this.entries.get(name)
    if (!e) return null
    if (e.flags & 1) throw new BookError('book_drm', 'Sách này được mã hóa (DRM) nên không thể nhập.')
    if (e.size > BOOK_LIMITS.entryBytes) throw new BookError('book_too_large', 'Một phần của sách quá lớn.')
    const h = e.offset
    if (h + 30 > this.buf.length || this.view.getUint32(h, true) !== 0x04034b50) throw invalid()
    const start = h + 30 + this.view.getUint16(h + 26, true) + this.view.getUint16(h + 28, true)
    const end = start + e.compSize
    if (end > this.buf.length) throw invalid()
    const raw = this.buf.subarray(start, end)
    let out: Uint8Array
    if (e.method === 0) out = raw.slice()
    else if (e.method === 8) {
      const room = Math.min(BOOK_LIMITS.entryBytes, BOOK_LIMITS.totalBytes - this.inflated)
      if (room <= 0) throw new BookError('book_too_large', 'Sách giải nén ra quá lớn.')
      try {
        out = await this.inflate(raw, room)
      } catch (err) {
        if (err instanceof BookError) throw err
        throw invalid()
      }
    } else throw invalid('File EPUB dùng kiểu nén không được hỗ trợ.')
    this.inflated += out.length
    if (this.inflated > BOOK_LIMITS.totalBytes) throw new BookError('book_too_large', 'Sách giải nén ra quá lớn.')
    return out
  }

  async text(name: string): Promise<string | null> {
    const b = await this.read(name)
    return b ? decodeText(b) : null
  }
}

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

export function decodeEntities(t: string): string {
  return t.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,8});/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
        ? String.fromCodePoint(code)
        : ''
    }
    return NAMED[e] ?? m
  })
}

// Giải mã UTF-8, UTF-16 (có BOM) hoặc Windows-1252
export function decodeText(b: Uint8Array): string {
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2))
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2))
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    text = new TextDecoder('windows-1252').decode(b)
  }
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

const BLOCK =
  /<\/?(?:p|div|h[1-6]|li|ul|ol|dl|dd|dt|blockquote|tr|table|section|article|header|footer|aside|nav|pre|figure|figcaption|hr|address|center|body)\b[^>]*>/gi

const cleanParagraph = (p: string) =>
  p
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u00ad]/g, '')
    .replace(/[ \t\r\n\f\v\u00a0\u2000-\u200a\u3000]+/g, ' ')
    .trim()

export function htmlToParagraphs(html: string): string[] {
  const body = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html)?.[1] ?? html
  const t = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, ' ')
    .replace(/<(script|style|svg|math|rt|rp|head|title)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\b[^>]*>/gi, '\n')
    .replace(BLOCK, '\n\n')
    .replace(/<[^>]*>/g, '')
  return decodeEntities(t)
    .split(/\n[ \t\r\u00a0]*\n/)
    .map(cleanParagraph)
    .filter((p) => p.length > 0)
}

const inlineText = (html: string) => cleanParagraph(decodeEntities(html.replace(/<[^>]*>/g, ' ')))

function attrs(tag: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g))
    out[(m[1] as string).toLowerCase()] = decodeEntities(m[3] ?? m[4] ?? '')
  return out
}

function resolvePath(base: string, href: string): string {
  let ref = href.split('#')[0] ?? ''
  try {
    ref = decodeURIComponent(ref)
  } catch {
    // bỏ qua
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

interface RawChapter {
  title: string
  paragraphs: string[]
}

// Cắt đoạn quá dài ở cuối câu
export function splitLongParagraph(p: string, maxChars: number = BOOK_LIMITS.paragraphChars): string[] {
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

export function packParagraphs(paragraphs: string[]): string[][] {
  const parts: string[][] = []
  let cur: string[] = []
  let size = 0
  for (const p of paragraphs) {
    cur.push(p)
    size += p.length + 2
    if (size >= BOOK_LIMITS.partChars) {
      parts.push(cur)
      cur = []
      size = 0
    }
  }
  if (cur.length) {
    const last = parts[parts.length - 1]
    const lastChars = last ? last.reduce((a, x) => a + x.length + 2, 0) : 0
    if (last && size < BOOK_LIMITS.partChars / 3 && lastChars + size <= BOOK_LIMITS.chapterChars) last.push(...cur)
    else parts.push(cur)
  }
  return parts
}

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

async function tocTitles(
  zip: ZipReader,
  opfDir: string,
  manifest: Map<string, { href: string; type: string; props: string }>,
  spineToc: string | undefined,
): Promise<Map<string, string>> {
  const titles = new Map<string, string>()
  const add = (path: string, title: string) => {
    const t = cleanParagraph(title)
    if (t && !titles.has(path)) titles.set(path, t)
  }
  const nav = [...manifest.values()].find((m) => m.props.split(/\s+/).includes('nav'))
  if (nav) {
    const path = resolvePath(opfDir, nav.href)
    const html = (await zip.text(path)) ?? ''
    const tocNav =
      /<nav\b[^>]*epub:type\s*=\s*["'][^"']*\btoc\b[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i.exec(html)?.[1] ?? html
    for (const m of tocNav.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = attrs(m[1] ?? '').href
      if (href) add(resolvePath(dirOf(path), href), inlineText(m[2] ?? ''))
    }
  }
  const ncx =
    (spineToc && manifest.get(spineToc)) || [...manifest.values()].find((m) => m.type === 'application/x-dtbncx+xml')
  if (ncx && titles.size === 0) {
    const path = resolvePath(opfDir, ncx.href)
    const xml = (await zip.text(path)) ?? ''
    for (const m of xml.matchAll(/<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b([^>]*)\/?>/gi)) {
      const src = attrs(m[2] ?? '').src
      if (src) add(resolvePath(dirOf(path), src), inlineText(m[1] ?? ''))
    }
  }
  return titles
}

export async function parseEpub(buf: Uint8Array, inflate: Inflate = browserInflate): Promise<ParsedBook> {
  const zip = new ZipReader(buf, inflate)
  const container = await zip.text('META-INF/container.xml')
  if (!container) throw invalid('Không phải file EPUB (thiếu META-INF/container.xml).')
  const opfPath = /<rootfile\b[^>]*\bfull-path\s*=\s*["']([^"']+)["']/i.exec(container)?.[1]
  const opf = opfPath ? await zip.text(resolvePath('', opfPath)) : null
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
  const enc = await zip.text('META-INF/encryption.xml')
  const encrypted = new Set<string>()
  if (enc)
    for (const m of enc.matchAll(/<(?:\w+:)?CipherReference\b([^>]*)\/?>/gi)) {
      const uri = attrs(m[1] ?? '').uri
      if (uri) encrypted.add(resolvePath('', uri))
    }
  const titles = await tocTitles(zip, opfDir, manifest, spineToc)
  const raw: RawChapter[] = []
  for (const id of spine) {
    const item = manifest.get(id)
    if (!item || !/x?html/.test(item.type || 'xhtml')) continue
    const path = resolvePath(opfDir, item.href)
    if (encrypted.has(path)) throw new BookError('book_drm', 'Sách này được mã hóa (DRM) nên không thể nhập.')
    const html = await zip.text(path)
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
  if (chapters.length === 0) throw new BookError('book_empty', 'Không tìm thấy chữ nào để đọc trong sách này.')
  return {
    title: meta('title').slice(0, 200) || 'Untitled book',
    author: meta('creator').slice(0, 200),
    language: meta('language').slice(0, 20),
    format: 'epub',
    chapters,
    truncated,
  }
}

const CHAPTER_LINE =
  /^(?:(?:chapter|part|book|act|letter|stave)\s+(?:[0-9]{1,4}|[ivxlcdm]{1,8}|the\s+\w+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty[\w-]*|thirty[\w-]*|forty[\w-]*|fifty[\w-]*|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last)\b|prologue\b|epilogue\b|[ivxlc]{1,7}\.?$)/i

const META_HEADER =
  /^(?:[ \t]*\n|[ \t]*(?:title|author|translator|editor|illustrator|language|release date|posting date)[ \t]*:[^\n]*(?:\n|$))+/i

export function parseTxt(text: string, fileName: string): ParsedBook {
  let t = text.replace(/\r\n?/g, '\n')
  const field = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, 'mi').exec(t.slice(0, 6000))?.[1]?.trim() ?? ''
  const pgTitle = field('Title')
  const pgAuthor = field('Author')
  const start = /^\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*$/im.exec(t)
  if (start) t = t.slice(start.index + start[0].length)
  else t = t.replace(META_HEADER, '')
  const end = /^\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG[\s\S]*$/im.exec(t)
  if (end) t = t.slice(0, end.index)
  const lines = t.split('\n')
  const blocks = t.split(/\n[ \t]*\n/).filter((b) => b.trim())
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
  const chapters: RawChapter[] =
    headings >= 2
      ? raw.map((c, i) => ({ ...c, title: c.title || (i === 0 ? 'Opening' : `Section ${i + 1}`) }))
      : packParagraphs(paragraphs.flatMap((p) => splitLongParagraph(p))).map((part, k) => ({
          title: `Part ${k + 1}`,
          paragraphs: part,
        }))
  const done = finalizeChapters(chapters)
  if (done.chapters.length === 0) throw new BookError('book_empty', 'File không có đủ chữ để đọc.')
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

// Phân tích sách theo tên file; mọi lỗi đều là BookError
export async function parseBook(
  fileName: string,
  buf: Uint8Array,
  inflate: Inflate = browserInflate,
): Promise<ParsedBook> {
  if (buf.length === 0) throw new BookError('book_empty', 'File rỗng.')
  if (buf.length > BOOK_LIMITS.fileBytes) throw new BookError('book_too_large', 'File sách lớn hơn 30 MB.')
  const ext = /\.([a-z0-9]+)$/i.exec(fileName)?.[1]?.toLowerCase()
  const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04
  try {
    if (ext === 'epub' || (ext !== 'txt' && isZip)) return await parseEpub(buf, inflate)
    if (ext === 'txt' || ext === 'text' || !ext) {
      const text = decodeText(buf)
      const sample = text.slice(0, 20_000)
      // eslint-disable-next-line no-control-regex
      if ((sample.match(/[\x00-\x08\x0e-\x1f]/g) ?? []).length > sample.length / 100)
        throw new BookError('book_format', 'File này không phải văn bản thuần (.txt).')
      return parseTxt(text, fileName)
    }
  } catch (err) {
    if (err instanceof BookError) throw err
    throw invalid()
  }
  throw new BookError('book_format', 'Chỉ nhập được sách .epub hoặc .txt.')
}

export const readerParagraphs = splitParagraphs
