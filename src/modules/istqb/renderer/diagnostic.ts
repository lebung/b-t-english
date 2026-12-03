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

// Chuẩn bị câu chưa làm rồi tạo bài chẩn đoán, trả về id bài
export async function startDiagnostic(focusLos: string[], nonNative: boolean): Promise<string> {
  const prep = await api('istqb:prepareDiagnostic', { focusLos })
  try {
    const v = await api('istqb:start', { mode: 'diagnostic', nonNative, focusLos: prep.focusLos })
    return v.attemptId
  } catch (e) {
    // Nêu lý do thiếu câu mới (AI không có, câu bị rà soát giữ lại)
    const err = toApiError(e)
    throw new Error([err.message, ...prep.notes].join(' '))
  }
}
