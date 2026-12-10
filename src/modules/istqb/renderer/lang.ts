// Ngôn ngữ đề thi ISTQB trên máy tính (PLAN 2.4): một khóa duy nhất `istqb.examLang`, nhớ trên máy.
// Là ngôn ngữ của phiên làm bài (chọn trước khi bắt đầu) và cũng là ngôn ngữ hiện câu khi xem lại kết quả.
// Hai giá trị: Tiếng Việt / Tiếng Anh. Giá trị `bi` (Song ngữ) cũ khi đọc coi là tiếng Việt, không ghi lại.
// Mọi màn đang mở cập nhật cùng lúc qua sự kiện cửa sổ.
import { EXAM_LANG_OPTIONS, EXAM_LANG_TITLE, type ExamLang } from '@shared/istqbExamLang'
import { useEffect, useState } from 'react'

// Kiểu, tên bộ chọn và hai lựa chọn dùng chung với điện thoại (src/shared/istqbExamLang.ts)
export type { ExamLang }

export const EXAM_LANG_KEY = 'istqb.examLang'
// Khóa cũ của hàng chọn ngôn ngữ trong thẻ câu ('vi' | 'en' | 'bi'): chỉ đọc khi chưa có khóa mới
export const LEGACY_QUESTION_LANG_KEY = 'lq.istqb.questionLang'
const EVENT = 'lq-istqb-exam-lang'

export const EXAM_LANG_LABEL = EXAM_LANG_TITLE
export const EXAM_LANGS = EXAM_LANG_OPTIONS

// Đọc giá trị đã lưu: chỉ 'en' là tiếng Anh; 'vi', 'bi' và giá trị lạ là tiếng Việt (mặc định).
// Chưa có khóa mới thì theo khóa cũ, cùng quy tắc.
export function readExamLang(stored: string | null, legacy: string | null = null): ExamLang {
  const v = stored ?? legacy
  return v === 'en' ? 'en' : 'vi'
}

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}

export function getExamLang(): ExamLang {
  return readExamLang(read(EXAM_LANG_KEY), read(LEGACY_QUESTION_LANG_KEY))
}

export function setExamLang(v: ExamLang) {
  try {
    localStorage.setItem(EXAM_LANG_KEY, v)
  } catch {
    // Không lưu được thì chỉ đổi trong phiên này
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: v }))
}

export function useExamLang(): [ExamLang, (v: ExamLang) => void] {
  const [lang, setLang] = useState(getExamLang)
  useEffect(() => {
    const on = (e: Event) => setLang((e as CustomEvent<ExamLang>).detail)
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return [lang, setExamLang]
}
