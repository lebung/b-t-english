// Bộ chọn "Ngôn ngữ đề thi" duy nhất của điện thoại (PLAN việc 2.4), cùng tên và cùng lời với bản máy tính
// (src/shared/istqbExamLang.ts). Đặt trong một Card padding="rows" ở trang Luyện thi; công tắc +25% thời gian
// chỉ hiện khi chọn Tiếng Anh. Lưu vào acct.istqbLang do nơi gọi làm; 'bi' cũ đọc như 'vi' bằng readExamLang.
import {
  EXAM_LANG_OPTIONS,
  EXAM_LANG_RULE,
  EXAM_LANG_TITLE,
  EXTRA_TIME_LABEL,
  examLangHint,
  extraTimeHint,
  showsExtraTime,
  type ExamLang,
} from '@shared/istqbExamLang'
import { Segmented, Toggle } from './ui'

export function ExamLangPicker({
  value,
  onChange,
  extraTime,
  onExtraTime,
  minutes,
  minutesNonNative,
}: {
  value: ExamLang
  onChange: (lang: ExamLang) => void
  /** Công tắc +25% thời gian (thi tiếng Anh khi không phải tiếng mẹ đẻ) */
  extraTime: boolean
  onExtraTime: (on: boolean) => void
  /** Số phút đề chuẩn thường và khi cộng 25% */
  minutes: number
  minutesNonNative: number
}) {
  const shown = value === 'en' && extraTime ? minutesNonNative : minutes
  return (
    <>
      <div className="py-3" data-testid="istqb-exam-lang">
        <div className="text-body font-medium">{EXAM_LANG_TITLE}</div>
        <p className="mb-2 text-caption text-muted">
          {examLangHint(value, shown)} {EXAM_LANG_RULE}
        </p>
        <Segmented label={EXAM_LANG_TITLE} value={value} options={EXAM_LANG_OPTIONS} onChange={onChange} />
      </div>
      {showsExtraTime(value) && (
        <>
          <div className="border-t border-line" />
          <Toggle
            checked={extraTime}
            onChange={onExtraTime}
            label={EXTRA_TIME_LABEL}
            hint={extraTimeHint(minutes, minutesNonNative)}
          />
        </>
      )}
    </>
  )
}
