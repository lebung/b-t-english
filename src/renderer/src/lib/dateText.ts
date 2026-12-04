// Chuyển ngày giữa dạng lưu (yyyy-mm-dd) và dạng hiển thị ngày/tháng/năm, không phụ thuộc ngôn ngữ Windows

const pad = (n: number) => String(n).padStart(2, '0')

// '2026-12-04' → '04/12/2026'; chuỗi không hợp lệ → ''
export function isoToDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

// Ngày có thật trên lịch (loại 31/02, 29/02 năm không nhuận)
function real(y: number, mo: number, d: number): boolean {
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return false
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()
}

// '4/12/2026', '04-12-26', '4.12.2026', '04122026' → '2026-12-04'; rỗng → ''; sai → null
export function dmyToIso(text: string): string | null {
  const t = text.trim()
  if (!t) return ''
  let d: number, mo: number, y: number
  const sep = /^(\d{1,2})\s*[/.\-\s]\s*(\d{1,2})\s*[/.\-\s]\s*(\d{2}|\d{4})$/.exec(t)
  const packed = /^(\d{2})(\d{2})(\d{4})$/.exec(t)
  if (sep) [d, mo, y] = [Number(sep[1]), Number(sep[2]), Number(sep[3])]
  else if (packed) [d, mo, y] = [Number(packed[1]), Number(packed[2]), Number(packed[3])]
  else return null
  if (y < 100) y += 2000
  return real(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null
}

// Giờ 24h: '7:30', '0730', '7h30', '7.30', '7' → '07:30' / '07:00'; rỗng hoặc sai → null
export function parseHm(text: string): string | null {
  const t = text.trim().toLowerCase()
  const m = /^(\d{1,2})(?:\s*[:h.\s]\s*(\d{1,2})?)?$/.exec(t) ?? /^(\d{1,2})(\d{2})$/.exec(t)
  if (!m) return null
  const h = Number(m[1])
  const mi = m[2] === undefined ? 0 : Number(m[2])
  if (h > 23 || mi > 59) return null
  return `${pad(h)}:${pad(mi)}`
}
