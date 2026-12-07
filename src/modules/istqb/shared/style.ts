// Văn phong đề ISTQB CTFL thật (Exam Structures & Rules v1.2, đề mẫu A–D, đề mẫu tiếng Việt của Brightest)

// Quy tắc viết câu hỏi tiếng Anh như đề thật, dùng trong prompt sinh và duyệt câu
export const EXAM_STYLE_RULES = [
  'Write like the official ISTQB CTFL v4.0 sample exams:',
  '- Stems such as "Which of the following …", "Which statement BEST describes …", "Which of the following is NOT …",',
  '  "… is MOST likely …", "Based ONLY on the …". Qualifiers in capitals (NOT, LEAST, BEST, MOST, MAINLY, ONLY, TWO).',
  '- All options similar in length, grammatical form and specificity. The correct option must NOT stand out as the',
  '  longest, most detailed or most carefully hedged one; make distractors equally specific instead.',
  '- Distractors: a true statement about a different concept, a reversed relationship, the right activity at the wrong',
  '  level or phase, an over-generalisation. Never wrong only because of an absolute word (always/never/only).',
  '- No "all/none of the above", no trick questions, options mostly 4–20 words.',
].join('\n')

// Thuật ngữ tiếng Việt chính thức (đề cương CTFL v4.0.1 tiếng Việt của Brightest): thuật ngữ Việt trước, tiếng Anh trong ngoặc
export const VI_TERMS_RULE = [
  'Vietnamese text uses the official Vietnamese CTFL v4.0.1 terms: the Vietnamese term first, the English term in',
  'parentheses at most on first use – lỗi (defect), sự cố (failure), sai sót (error), gỡ lỗi (debugging), rà soát (review),',
  'kiểm thử tĩnh/động, cơ sở kiểm thử (test basis), khía cạnh kiểm thử (test condition), hạng mục bao phủ (coverage item),',
  'phân vùng tương đương, phân tích giá trị biên, kiểm thử dựa trên bảng quyết định, kiểm thử dựa vào chuyển đổi trạng',
  'thái, bao phủ câu lệnh, độ bao phủ nhánh, kiểm thử xác nhận, kiểm thử hồi quy, tiêu chí bắt đầu/kết thúc, mức rủi ro.',
  'Keep "test case", "tester", "user story", "checklist" in English. Never write "khiếm khuyết" or "thất bại" for',
  'defect/failure.',
].join('\n')

// Đáp án đúng dài hơn hẳn mọi phương án sai: thí sinh đoán được mà không cần hiểu
export const GIVEAWAY_RATIO = 1.3
export function lengthGiveaway(options: { key: string; text: string }[], answer: string[]): boolean {
  if (answer.length !== 1 || options.length < 3) return false
  const key = options.find((o) => o.key === answer[0])
  if (!key) return false
  const others = Math.max(...options.filter((o) => o !== key).map((o) => o.text.trim().length))
  return key.text.trim().length > others * GIVEAWAY_RATIO && key.text.trim().length - others >= 15
}

// Câu hỏi phủ định phải viết hoa NOT/LEAST/EXCEPT như đề thật
export function lowercaseNegative(stem: string): boolean {
  const ask = stem.split(/\n/).find((l) => /\?\s*$/.test(l.trim())) ?? stem
  return /\bwhich\b[^?]*\b(not|least|except)\b[^?]*\?/i.test(ask) && !/\b(NOT|LEAST|EXCEPT)\b/.test(ask)
}

// Dòng hướng dẫn dưới đề như đề thật ("Select ONE option." / "Chọn MỘT đáp án."); bỏ qua nếu đề đã ghi sẵn
const COUNT_EN = ['', 'ONE', 'TWO', 'THREE']
const COUNT_VI = ['', 'MỘT', 'HAI', 'BA']
export function selectInstruction(stem: string, select: number, vietnamese: boolean): string | null {
  if (/select\s+(one|two|three)\s+options?|chọn\s+(một|hai|ba)\s+(đáp án|phương án)/i.test(stem)) return null
  const n = Math.min(Math.max(select, 1), 3)
  return vietnamese ? `Chọn ${COUNT_VI[n]} đáp án.` : `Select ${COUNT_EN[n]} option${n > 1 ? 's' : ''}.`
}
