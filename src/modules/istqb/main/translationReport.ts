// Báo bản dịch chưa ổn (PLAN 2.6, cùng dòng đồng bộ với app điện thoại `translationReportRow`): một dòng
// tbl = 'istqb_translation_reports' vào hàng đợi đồng bộ để người duyệt nội dung xem lại. Máy tính không lưu
// bảng cục bộ, không kéo về; chỉ gửi mã câu, mã băm câu gốc, loại lỗi và ghi chú, không kèm đáp án đã chọn.
import type { SyncRowOut } from '../../../main/kernel/cloud/sync'

export const TRANSLATION_REPORTS = 'istqb_translation_reports'
export const TRANSLATION_ISSUE_VALUES = ['meaning', 'hint', 'unclear', 'term'] as const
export type TranslationIssue = (typeof TRANSLATION_ISSUE_VALUES)[number]

export function translationReportRow(
  input: { qid: string; hash: string; issue: TranslationIssue; note: string },
  now: Date,
  uuid: () => string,
): SyncRowOut {
  const at = now.toISOString()
  return {
    tbl: TRANSLATION_REPORTS,
    // Điện thoại ghi 'web:<uuid>'; máy tính 'desktop:<uuid>' để biết báo từ đâu, không trùng khóa
    row_key: `desktop:${uuid()}`,
    data: {
      qid: input.qid,
      hash: input.hash,
      issue: input.issue,
      note: input.note.trim().slice(0, 500),
      created_at: at,
    },
    deleted: false,
    client_updated_at: at,
  }
}
