// Bắt đầu chẩn đoán: bảo đảm mỗi LO có câu chưa làm (main sinh thêm nếu hết) rồi mới tạo bài thi
import { api, toApiError } from '@/lib/api'
import { getExamLang, setExamLang } from './lang'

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

// Ngôn ngữ thi chọn trước khi làm bài (mặc định tiếng Việt); trong bài không đổi, không có bản dịch.
// Khóa và cách đọc nằm ở ../lang (PLAN 2.4)
export const examLangPref = getExamLang
export const setExamLangPref = setExamLang

// Chuẩn bị câu chưa làm rồi tạo bài chẩn đoán, trả về id bài. offline: không nhờ AI tạo thêm câu, chỉ dùng câu chưa
// làm sẵn có trong ngân hàng; thiếu câu thì lỗi kèm "Còn N câu mới; cần mạng để tạo thêm." (PLAN 2.6)
export async function startDiagnostic(
  focusLos: string[],
  nonNative: boolean,
  opts: { offline?: boolean } = {},
): Promise<string> {
  const prep = await api('istqb:prepareDiagnostic', { focusLos, ...(opts.offline ? { offline: true } : {}) })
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
    // Đang có bài dở: để nơi gọi hỏi Làm tiếp / Hủy bài cũ (PLAN 2.5)
    if (err.code === 'in_progress') throw e
    throw new Error([err.message, ...prep.notes].join(' '))
  }
}
