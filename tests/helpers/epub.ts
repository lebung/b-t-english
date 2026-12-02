// Builds small ZIP / EPUB files in memory for the book import tests (unit, integration and E2E).
import { deflateRawSync } from 'node:zlib'

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(b: Buffer): number {
  let c = 0xffffffff
  for (const x of b) c = (CRC_TABLE[(c ^ x) & 0xff] as number) ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export interface ZipFile {
  name: string
  data: string | Buffer
  /** Stored (0) or deflated (8, default). */
  method?: 0 | 8
  /** Sets the "encrypted" flag bit (the data stays as is). */
  encrypted?: boolean
  /** Uncompressed size written in the headers (to test lying headers). */
  declaredSize?: number
}

export function makeZip(files: ZipFile[]): Buffer {
  const locals: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const f of files) {
    const raw = typeof f.data === 'string' ? Buffer.from(f.data, 'utf8') : f.data
    const method = f.method ?? 8
    const comp = method === 8 ? deflateRawSync(raw) : raw
    const name = Buffer.from(f.name, 'utf8')
    const flags = (f.encrypted ? 1 : 0) | 0x800
    const size = f.declaredSize ?? raw.length
    const crc = crc32(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(flags, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(comp.length, 18)
    local.writeUInt32LE(size, 22)
    local.writeUInt16LE(name.length, 26)
    locals.push(local, name, comp)
    const cd = Buffer.alloc(46)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(flags, 8)
    cd.writeUInt16LE(method, 10)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(comp.length, 20)
    cd.writeUInt32LE(size, 24)
    cd.writeUInt16LE(name.length, 28)
    cd.writeUInt32LE(offset, 42)
    central.push(cd, name)
    offset += 30 + name.length + comp.length
  }
  const cdBuf = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, cdBuf, eocd])
}

export interface EpubChapter {
  title: string
  paragraphs: string[]
}

export interface EpubOptions {
  title?: string
  author?: string
  version?: 2 | 3
  chapters: EpubChapter[]
  /** Adds a cover page (an image only, no text) before the chapters. */
  cover?: boolean
  /** Extra files, e.g. META-INF/encryption.xml. */
  extra?: ZipFile[]
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function makeEpub(o: EpubOptions): Buffer {
  const version = o.version ?? 3
  const docs = o.chapters.map((c, i) => ({
    id: `ch${i + 1}`,
    href: `text/chapter-${i + 1}.xhtml`,
    html: `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>${esc(c.title)}</title>
<style>p { margin: 0 }</style><script>alert('never runs')</script></head>
<body><section><h1>${esc(c.title)}</h1>
${c.paragraphs.map((p) => `<p>${p}</p>`).join('\n')}
</section></body></html>`,
    title: c.title,
  }))
  const cover = o.cover
    ? [
        {
          id: 'cover',
          href: 'text/cover.xhtml',
          html: '<html><body><div><img src="../images/cover.jpg" alt="Cover"/></div></body></html>',
          title: 'Cover',
        },
      ]
    : []
  const all = [...cover, ...docs]
  const manifest = [
    ...all.map((d) => `<item id="${d.id}" href="${d.href}" media-type="application/xhtml+xml"/>`),
    version === 3
      ? '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
      : '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
  ].join('\n    ')
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="${version}.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:uuid:test</dc:identifier>
    <dc:title>${esc(o.title ?? 'A Test Book')}</dc:title>
    <dc:creator>${esc(o.author ?? 'Test Author')}</dc:creator>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine${version === 2 ? ' toc="ncx"' : ''}>
    ${all.map((d) => `<itemref idref="${d.id}"/>`).join('\n    ')}
  </spine>
</package>`
  // TOC titles differ from the <h1> so tests can tell which one was used
  const nav = `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
<nav epub:type="toc"><ol>${docs.map((d) => `<li><a href="${d.href}">TOC: ${esc(d.title)}</a></li>`).join('')}</ol></nav>
</body></html>`
  const ncx = `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>
${docs.map((d, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>TOC: ${esc(d.title)}</text></navLabel><content src="${d.href}"/></navPoint>`).join('\n')}
</navMap></ncx>`
  return makeZip([
    { name: 'mimetype', data: 'application/epub+zip', method: 0 },
    {
      name: 'META-INF/container.xml',
      data: `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    },
    { name: 'OEBPS/content.opf', data: opf },
    version === 3 ? { name: 'OEBPS/nav.xhtml', data: nav } : { name: 'OEBPS/toc.ncx', data: ncx },
    ...all.map((d) => ({ name: `OEBPS/${d.href}`, data: d.html })),
    ...(o.extra ?? []),
  ])
}

/** n sentences of plain English filler text, varied enough for word counts. */
export function filler(n: number, seed = 0): string {
  const s = [
    'The old lighthouse keeper climbed the stairs every evening before the sun went down.',
    'She wrote a short letter to her brother and left it on the kitchen table.',
    'Nobody in the village knew why the bridge had been closed for so many years.',
    'They walked along the river, talking quietly about the journey ahead.',
    'A cold wind came in from the sea, and the boats rocked against the harbour wall.',
  ]
  return Array.from({ length: n }, (_, i) => s[(i + seed) % s.length]).join(' ')
}
