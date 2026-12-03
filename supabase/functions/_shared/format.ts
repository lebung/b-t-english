// Hàm chữ Telegram cho bot server (port từ kernel/telegram/format.ts): escape HTML, tách tin, parse lệnh
// Chỉ dùng JS chuẩn để chạy được cả Deno lẫn Node

// Telegram giới hạn 4096 ký tự, chừa lề an toàn
export const TELEGRAM_CHUNK = 4000

// Escape ký tự đặc biệt của HTML
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

export const esc = escapeHtml

// Bỏ thẻ và giải mã vài entity của Telegram HTML (dùng khi gửi lại dạng thuần chữ)
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
}

// Cắt chữ tới max ký tự, thêm dấu …
export function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

const TAG_RE = /<\/?([a-zA-Z-]+)(?:\s[^<>]*)?>/g

interface Token {
  text: string
  tag?: { name: string; closing: boolean }
}

// Tách HTML thành chữ và thẻ, chữ dài bị chia nhỏ theo limit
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
        let rest = word
        while (rest.length > limit / 2) {
          let cut = Math.floor(limit / 2)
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
    const index = m.index ?? 0
    if (index > last) pushText(html.slice(last, index))
    tokens.push({ text: m[0], tag: { name: (m[1] ?? '').toLowerCase(), closing: m[0].startsWith('</') } })
    last = index + m[0].length
  }
  if (last < html.length) pushText(html.slice(last))
  return tokens
}

// Tách HTML thành các đoạn ≤ limit, đóng rồi mở lại thẻ ở chỗ cắt
export function splitHtml(html: string, limit = TELEGRAM_CHUNK): string[] {
  const text = html.trim()
  if (!text) return []
  if (text.length <= limit) return [text]
  const chunks: string[] = []
  const open: { name: string; raw: string }[] = []
  const closing = () =>
    open
      .slice()
      .reverse()
      .map((t) => `</${t.name}>`)
      .join('')
  let current = ''
  const flush = () => {
    const body = current.trim()
    if (body && stripHtml(body).trim()) chunks.push(`${body}${closing()}`)
    current = open.map((t) => t.raw).join('')
  }
  for (const tok of tokenize(text, limit - 200)) {
    if (current.length + tok.text.length + closing().length > limit) flush()
    current += tok.text
    if (tok.tag) {
      if (tok.tag.closing) {
        const idx = open.map((t) => t.name).lastIndexOf(tok.tag.name)
        if (idx >= 0) open.splice(idx, 1)
      } else open.push({ name: tok.tag.name, raw: tok.text })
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

// Parse /cmd, /cmd args, /cmd@Bot args; chữ thường hoặc lệnh của bot khác thì null
export function parseCommand(text: string, botUsername?: string | null): ParsedCommand | null {
  const m = /^\/([A-Za-z0-9_]{1,32})(?:@([A-Za-z0-9_]{3,64}))?(?:\s+([\s\S]*))?$/.exec(text.trim())
  if (!m) return null
  if (m[2] && botUsername && m[2].toLowerCase() !== botUsername.toLowerCase()) return null
  return { name: (m[1] ?? '').toLowerCase(), args: (m[3] ?? '').trim() }
}

// Callback data tối đa 64 byte
export function callbackDataOk(data: string): boolean {
  return new TextEncoder().encode(data).byteLength <= 64
}

// Xoá token bot khỏi chữ (URL chứa /bot<token>/)
export function redactToken(text: string): string {
  return text
    .replace(/bot\d{5,15}:[A-Za-z0-9_-]{20,}/g, 'bot<redacted>')
    .replace(/\d{5,15}:[A-Za-z0-9_-]{30,}/g, '<redacted>')
}

// Base64 của byte, không cần Buffer của Node
export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step))
  return btoa(binary)
}

// Bỏ dấu tiếng Việt và hạ chữ thường để so khớp đối số
export function foldVi(text: string): string {
  return text.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
}

// So sánh chuỗi gần như thời gian hằng cho bí mật dùng chung
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length || !a) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}
