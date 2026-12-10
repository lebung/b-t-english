// Bộ chọn "Ngôn ngữ đề thi" duy nhất của ISTQB trên máy tính (PLAN 2.4): Tiếng Việt / Tiếng Anh.
// Đặt trong khối Luyện tập ở trang chủ. Công tắc "Thêm 25% thời gian" chỉ hiện khi chọn Tiếng Anh.
import { SegmentedControl, Toggle } from '@/components/ui'
import { EXAM_LANG_LABEL, EXAM_LANGS, type ExamLang } from '../lang'

export function ExamLangPicker({
  value,
  onChange,
  nonNative,
  onNonNative,
  minutes,
  minutesNonNative,
}: {
  value: ExamLang
  onChange: (v: ExamLang) => void
  nonNative: boolean
  onNonNative: (on: boolean) => void
  minutes: number
  minutesNonNative: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" data-testid="istqb-exam-lang">
      <span className="text-caption font-semibold text-muted">{EXAM_LANG_LABEL}</span>
      <SegmentedControl
        label={EXAM_LANG_LABEL}
        value={value}
        onChange={onChange}
        items={EXAM_LANGS.map((l) => ({ value: l.value, label: l.label, testId: `istqb-exam-lang-${l.value}` }))}
      />
      {value === 'en' && (
        <label
          className="flex items-center gap-2 whitespace-nowrap text-body text-muted"
          title={`Thi bằng tiếng Anh khi không phải tiếng mẹ đẻ: ${minutesNonNative} phút thay vì ${minutes}.`}
        >
          <Toggle checked={nonNative} onChange={onNonNative} label="Thêm 25% thời gian" />
          Thêm 25% thời gian
        </label>
      )}
    </div>
  )
}
