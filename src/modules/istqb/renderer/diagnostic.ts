// Bắt đầu chẩn đoán: bảo đảm mỗi LO có câu chưa làm (main sinh thêm nếu hết) rồi mới tạo bài thi
import { api, toApiError } from '@/lib/api'

const NON_NATIVE_KEY = 'istqb.nonNative'
// Lựa chọn "thêm 25% thời gian (không phải người bản ngữ)", nhớ trên máy này (mặc định bật)
export function nonNativePref(): boolean {
  try {
    return localStorage.getItem(NON_NATIVE_KEY) !== '0'
  } catch {
    return true
  }
}
// Lưu lựa chọn thêm thời gian trên máy này
export function setNonNativePref(on: boolean) {
  try {
    localStorage.setItem(NON_NATIVE_KEY, on ? '1' : '0')
  } catch {
    // storage không khả dụng: lựa chọn chỉ áp dụng cho trang này
  }
}

const EXAM_LANG_KEY = 'istqb.examLang'
// Ngôn ngữ thi chọn trước khi làm bài (mặc định tiếng Việt); trong bài không đổi, không có bản dịch
export function examLangPref(): 'vi' | 'en' {
  try {
    return localStorage.getItem(EXAM_LANG_KEY) === 'en' ? 'en' : 'vi'
  } catch {
    return 'vi'
  }
}
export function setExamLangPref(lang: 'vi' | 'en') {
  try {
    localStorage.setItem(EXAM_LANG_KEY, lang)
  } catch {
    // storage không khả dụng: lựa chọn chỉ áp dụng cho trang này
  }
}

// Chuẩn bị câu chưa làm rồi tạo bài chẩn đoán, trả về id bài
export async function startDiagnostic(focusLos: string[], nonNative: boolean): Promise<string> {
  const prep = await api('istqb:prepareDiagnostic', { focusLos })
  try {
    const vi = examLangPref() === 'vi'
    const v = await api('istqb:start', {
      mode: 'diagnostic',
      nonNative: !vi && nonNative,
      focusLos: prep.focusLos,
      ...(vi ? { examLang: 'vi' as const } : {}),
    })
    return v.attemptId
  } catch (e) {
    // Nêu lý do thiếu câu mới (AI không có, câu bị rà soát giữ lại)
    const err = toApiError(e)
    throw new Error([err.message, ...prep.notes].join(' '))
  }
}
