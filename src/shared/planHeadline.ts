// Tiêu đề thẻ kế hoạch 12 tuần (duyệt GĐ4, d-en-home-04): câu tóm tắt theo quy tắc
// "From A2 to B2: 143 weeks at 20 min/day" là ước tính CẢ CHẶNG, đứng cạnh "Kế hoạch 12 tuần" / "Tuần 2/12"
// thì người học không biết kế hoạch dài bao lâu. Tách thành tiêu đề "Kế hoạch 12 tuần · A2 → B2" và một dòng phụ
// "Ước tính tới B2: khoảng 143 tuần với 20 phút/ngày". Chỉ đổi lúc hiển thị: chuỗi lưu trong kho giữ nguyên.
// Câu tóm tắt AI soạn (không khớp mẫu) giữ nguyên làm tiêu đề, không có dòng phụ.

const RULE_HEADLINE = /^From (\S+) to (\S+): (\d+) weeks at (\d+) min\/day( \(personalised\))?$/

export interface PlanHeadline {
  /** Tiêu đề thẻ; null khi câu tóm tắt không theo mẫu quy tắc (người gọi dùng câu đã dịch của mình). */
  title: string | null
  /** Dòng phụ ước tính cả chặng, hoặc null. */
  estimate: string | null
}

export function splitPlanHeadline(headline: string, totalWeeks = 12, lang: 'vi' | 'en' = 'vi'): PlanHeadline {
  const m = RULE_HEADLINE.exec(headline.trim())
  if (!m) return { title: null, estimate: null }
  const [, from, to, weeks, minutes, personal] = m
  if (lang === 'en')
    return {
      title: `${totalWeeks}-week plan · ${from} → ${to}`,
      estimate: `Estimate to reach ${to}: about ${weeks} weeks at ${minutes} min/day${personal ? ' (personalised)' : ''}`,
    }
  return {
    title: `Kế hoạch ${totalWeeks} tuần · ${from} → ${to}`,
    estimate: `Ước tính tới ${to}: khoảng ${weeks} tuần với ${minutes} phút/ngày${personal ? ' (cá nhân hóa)' : ''}`,
  }
}
