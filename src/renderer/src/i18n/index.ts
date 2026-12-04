// Tiện ích UI song ngữ: chuỗi nằm cạnh component dùng nó, `L('Start', 'Bắt đầu')`
import { useCallback } from 'react'
import { useLang } from '../lib/store'

export type Bilingual = { en: string; vi: string }

// Trả hàm dịch chọn bản Anh hoặc Việt theo ngôn ngữ UI
export function useL() {
  const lang = useLang()
  return useCallback((en: string, vi: string) => (lang === 'vi' ? vi : en), [lang])
}

// Chọn biến thể từ object {en, vi}
export function useTx() {
  const lang = useLang()
  return useCallback((b: Bilingual) => (lang === 'vi' ? b.vi : b.en), [lang])
}

// Định dạng số và ngày theo ngôn ngữ hiện tại
export function useFormat() {
  const lang = useLang()
  const locale = lang === 'vi' ? 'vi-VN' : 'en-GB'
  return {
    number: (n: number, digits = 0) => n.toLocaleString(locale, { maximumFractionDigits: digits }),
    date: (iso: string, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
      new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString(locale, opts),
    time: (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
    dateTime: (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' }),
    relative(iso: string) {
      const diff = (Date.now() - new Date(iso).getTime()) / 1000
      const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
      if (Math.abs(diff) < 60) return rtf.format(-Math.round(diff), 'second')
      if (Math.abs(diff) < 3600) return rtf.format(-Math.round(diff / 60), 'minute')
      if (Math.abs(diff) < 86400) return rtf.format(-Math.round(diff / 3600), 'hour')
      return rtf.format(-Math.round(diff / 86400), 'day')
    },
  }
}
