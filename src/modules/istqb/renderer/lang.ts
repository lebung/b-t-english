// Ngôn ngữ đề ISTQB trên máy tính: nhớ trên máy, mọi màn đang mở cập nhật cùng lúc
import { useEffect, useState } from 'react'
import { isQuestionLang, type QuestionLang } from '../shared/lang'

const KEY = 'lq.istqb.questionLang'
const EVENT = 'lq-istqb-lang'

export function getQuestionLang(): QuestionLang {
  try {
    const v = localStorage.getItem(KEY)
    return isQuestionLang(v) ? v : 'vi'
  } catch {
    return 'vi'
  }
}

export function setQuestionLang(v: QuestionLang) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    // Không lưu được thì chỉ đổi trong phiên này
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: v }))
}

export function useQuestionLang(): [QuestionLang, (v: QuestionLang) => void] {
  const [lang, setLang] = useState(getQuestionLang)
  useEffect(() => {
    const on = (e: Event) => setLang((e as CustomEvent<QuestionLang>).detail)
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return [lang, setQuestionLang]
}
