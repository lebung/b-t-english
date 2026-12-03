// Hàm thuần cho bot: escape HTML, tách tin nhắn, phân tích lệnh

// Telegram từ chối tin dài hơn 4096 ký tự; chừa biên an toàn
export const TELEGRAM_CHUNK = 4000
// Chú thích ảnh/audio tối đa 1024 ký tự
export const CAPTION_LIMIT = 1000

// Escape ký tự đặc biệt để chèn chữ người dùng vào HTML của Telegram
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// Bỏ thẻ và giải mã vài entity Telegram dùng (cho bản văn bản thuần và log)
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
}

// Cắt chuỗi tới max ký tự, thêm dấu … nếu bị cắt
export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

// Khớp thẻ mở/đóng HTML để tách token
const TAG_RE = /<\/?([a-zA-Z-]+)(?:\s[^<>]*)?>/g

interface Token {
  text: string
  tag?: { name: string; closing: boolean }
}

// Tách HTML thành thẻ và đoạn chữ; chữ cắt ở xuống dòng, dòng dài cắt ở khoảng trắng
function tokenize(html: string, limit: number): Token[] {
  const tokens: Token[] = []
  const pushText = (text: string) => {
    for (const line of text.split(/(?<=\n)/)) {
      if (line.length <= limit / 2) {
        if (line) tokens.push({ text: line })
        continue
      }
      for (const word of line.split(/(?<=\s)/)) {
        if (word.length <= limit / 2) {
          if (word) tokens.push({ text: word })
          continue
        }
        // Một "từ" quá dài: cắt cứng nhưng không bao giờ cắt giữa entity HTML
        let rest = word
        while (rest.length > limit / 2) {
          let cut = Math.max(1, Math.floor(limit / 2))
          const amp = rest.lastIndexOf('&', cut - 1)
          if (amp > 0 && amp > cut - 10 && rest.indexOf(';', amp) >= cut) cut = amp
          tokens.push({ text: rest.slice(0, cut) })
          rest = rest.slice(cut)
        }
        if (rest) tokens.push({ text: rest })
      }
    }
  }
  let last = 0
  for (const m of html.matchAll(TAG_RE)) {
    if (m.index > last) pushText(html.slice(last, m.index))
    tokens.push({ text: m[0], tag: { name: (m[1] ?? '').toLowerCase(), closing: m[0].startsWith('</') } })
    last = m.index + m[0].length
  }
  if (last < html.length) pushText(html.slice(last))
  return tokens
}

// Chia HTML thành các đoạn <= limit; thẻ đang mở được đóng cuối đoạn và mở lại ở đoạn sau
export function splitHtml(html: string, limit = TELEGRAM_CHUNK): string[] {
  const text = html.trim()
  if (!text) return []
  if (text.length <= limit) return [text]
  const chunks: string[] = []
  const open: { name: string; raw: string }[] = []
  // Chuỗi thẻ đóng cho các thẻ còn mở (theo thứ tự ngược)
  const closing = () =>
    open
      .slice()
      .reverse()
      .map((t) => `</${t.name}>`)
      .join('')
  let current = ''
  // Chốt đoạn hiện tại; đoạn chỉ có thẻ mở lại không có nội dung thì bỏ
  const flush = () => {
    const body = current.trim()
    if (body && stripHtml(body).trim()) chunks.push(`${body}${closing()}`)
    current = open.map((t) => t.raw).join('')
  }
  // Đoạn chữ nhỏ hơn limit để chừa chỗ mở lại thẻ; không bao giờ là 0 kẻo cắt vô hạn
  for (const tok of tokenize(text, Math.max(40, limit - 200))) {
    if (current.length + tok.text.length + closing().length > limit) flush()
    current += tok.text
    if (tok.tag) {
      if (tok.tag.closing) {
        const idx = open.map((t) => t.name).lastIndexOf(tok.tag.name)
        if (idx >= 0) open.splice(idx, 1)
      } else {
        open.push({ name: tok.tag.name, raw: tok.text })
      }
    }
  }
  const body = current.trim()
  if (body && stripHtml(body).trim()) chunks.push(`${body}${closing()}`)
  return chunks
}

export interface ParsedCommand {
  name: string
  args: string
}

// Phân tích "/cmd", "/cmd args", "/cmd@Bot args"; null nếu là chữ thường hoặc lệnh gửi cho bot khác
export function parseCommand(text: string, botUsername?: string | null): ParsedCommand | null {
  const m = /^\/([A-Za-z0-9_]{1,32})(?:@([A-Za-z0-9_]{3,64}))?(?:\s+([\s\S]*))?$/.exec(text.trim())
  if (!m) return null
  if (m[2] && botUsername && m[2].toLowerCase() !== botUsername.toLowerCase()) return null
  return { name: (m[1] ?? '').toLowerCase(), args: (m[3] ?? '').trim() }
}

// Nhận ra yêu cầu vẽ ảnh bằng ngôn ngữ tự nhiên (vẽ, tạo ảnh, draw...), chuyển từ bot cũ
const IMAGE_INTENT = new RegExp(
  '(^|\\s)(' +
    'vẽ|tạo\\s+(1\\s+|một\\s+)?(cái\\s+)?(ảnh(?!\\s+hưởng)|hình(?!\\s+(thức|thành|như))|tranh)|' +
    '(ảnh|hình)\\s+minh\\s+họa|minh\\s+họa\\s+bằng\\s+(ảnh|hình)|' +
    '(gửi|cho)\\s+(mình|tôi|em|tớ)\\s+(xem\\s+)?(1\\s+|một\\s+)?(cái\\s+)?(ảnh(?!\\s+hưởng)|hình(?!\\s+(thức|thành|như))|tranh)|' +
    '(sửa|chỉnh)\\s+(lại\\s+)?(ảnh|hình)|' +
    'draw\\b|generate\\s+an?\\s+(image|picture)|make\\s+an?\\s+(image|picture)' +
    ')',
  'iu',
)

// Chuẩn hoá NFC trước khi so khớp để dấu tiếng Việt dựng sẵn khớp regex
export function isImageRequest(text: string): boolean {
  return IMAGE_INTENT.test(text.normalize('NFC'))
}

// Telegram giới hạn callback data 64 byte
export function callbackDataOk(data: string): boolean {
  return new TextEncoder().encode(data).byteLength <= 64
}

// Token bot dạng "123456789:AA..." (số, dấu hai chấm, 30+ ký tự url-safe)
export const BOT_TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,64}$/

// Che token bot trong mọi chuỗi (URL chứa "/bot<token>/")
export function redactToken(text: string): string {
  return text
    .replace(/bot\d{5,15}:[A-Za-z0-9_-]{20,}/g, 'bot<redacted>')
    .replace(/\d{5,15}:[A-Za-z0-9_-]{30,}/g, '<redacted>')
}
