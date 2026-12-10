// Ngôn ngữ đề thi ISTQB (PLAN việc 2.4): một khái niệm, hai lựa chọn, dùng chung cho máy tính và điện thoại.
// Khóa lưu giữ nguyên tên và dạng giá trị: `istqb.examLang` (máy tính, 'vi' | 'en') và `acct.istqbLang`
// (điện thoại, hồ sơ tài khoản đồng bộ, có thể còn 'bi' của bản cũ). Lớp đọc ở đây coi 'bi' là 'vi' và
// KHÔNG ghi lại chỗ lưu. Không import shared/lang.ts (kéo theo bản dịch ngân hàng câu, nặng).

/** Ngôn ngữ của một phiên làm bài: trong bài không đổi, không có bản dịch (bản 1.45.3). */
export type ExamLang = 'vi' | 'en'

/** Tên khóa lưu của từng nền tảng (để tra cứu; mỗi nền tảng tự đọc/ghi qua kho của mình). */
export const EXAM_LANG_KEYS = { desktop: 'istqb.examLang', phone: 'acct.istqbLang' } as const

/** Tên hiển thị duy nhất của bộ chọn. */
export const EXAM_LANG_TITLE = 'Ngôn ngữ đề thi'

export const EXAM_LANG_OPTIONS: readonly { value: ExamLang; label: string }[] = [
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'en', label: 'Tiếng Anh' },
]

/**
 * Đọc giá trị đã lưu thành ngôn ngữ đề: 'en' là tiếng Anh; 'vi' và 'bi' (Song ngữ của bản cũ) là tiếng Việt;
 * giá trị lạ hoặc chưa có thì dùng `fallback`. Chỉ đọc, không bao giờ ghi lại chỗ lưu.
 */
export function readExamLang(raw: unknown, fallback: ExamLang = 'vi'): ExamLang {
  if (raw === 'en') return 'en'
  if (raw === 'vi' || raw === 'bi') return 'vi'
  return fallback
}

/** Câu luật của bộ chọn, hiện ngay dưới tên. */
export const EXAM_LANG_RULE = 'Trong bài không đổi ngôn ngữ, không có bản dịch.'

/** Mô tả ngắn của lựa chọn đang chọn (số phút của đề chuẩn theo ngôn ngữ và công tắc +25%). */
export function examLangHint(lang: ExamLang, minutes: number): string {
  return lang === 'vi'
    ? `Đề toàn bộ bằng tiếng Việt như kỳ thi bản tiếng Việt, ${minutes} phút.`
    : `Đề nguyên bản tiếng Anh như kỳ thi bản tiếng Anh, ${minutes} phút.`
}

/** Công tắc +25% thời gian: chỉ hiện khi chọn Tiếng Anh; mặc định giữ như đang có ở từng nền tảng. */
export const EXTRA_TIME_LABEL = 'Thêm 25% thời gian'
export const extraTimeHint = (minutes: number, minutesNonNative: number): string =>
  `Thi bằng tiếng Anh khi không phải tiếng mẹ đẻ: ${minutesNonNative} phút thay vì ${minutes}.`

/** Công tắc +25% chỉ hiện với đề tiếng Anh. */
export const showsExtraTime = (lang: ExamLang): boolean => lang === 'en'

/**
 * Ngôn ngữ đã dùng khi làm một bài (để xem lại đúng ngôn ngữ đó, PLAN 2.6): bài có `config.examLang = 'vi'` là tiếng
 * Việt; bài còn giữ ngôn ngữ phiên (`lang`, bài đang làm trên điện thoại) thì đọc nó; bài cũ không ghi gì thì dùng
 * `fallback` (lựa chọn hiện tại của người học), vì bản trước 2.4 không lưu ngôn ngữ của bài luyện.
 */
export function attemptExamLang(
  a: { config?: { examLang?: string }; lang?: unknown },
  fallback: ExamLang = 'vi',
): ExamLang {
  if (a.config?.examLang === 'vi') return 'vi'
  return readExamLang(a.lang, fallback)
}
