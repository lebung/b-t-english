// Thẻ "Việc tiếp theo" của chế độ Lập trình (PLAN 5.1): dùng NextStepCard chung, chữ theo việc do pickCodeStep chọn.
// Trang Hôm nay (/code) chọn từ cả Khóa Java và Luyện thi OCP; trang Chứng chỉ OCP chỉ dùng phần OCP.
import { NAMES } from '@shared/names'
import { useNavigate } from 'react-router-dom'
import { NextStepCard, type NextStepLink } from '@/components/learning'
import { useL } from '@/i18n'
import type { CertAreaCard, CertOverview } from '../../shared/cert'
import type { CodeStep } from '../home'

type CertExam = CertOverview['exam']

interface StepView {
  title: string
  why?: string
  duration?: string
  label: string
  to: string
  testId: string
}

// Chữ và đích của một việc
function useStepView(areas: CertAreaCard[], exam: CertExam | null) {
  const L = useL()
  const areaTitle = (id: string) =>
    id === 'all' ? L('Mixed practice', 'Luyện ngẫu nhiên') : (areas.find((a) => a.id === id)?.title ?? id)
  return (s: CodeStep): StepView => {
    if (s.what === 'mock')
      return {
        title: L(`Continue your OCP mock exam`, `Làm tiếp bài thi thử OCP`),
        why: L(`${s.answered}/${s.total} answered`, `Đã trả lời ${s.answered}/${s.total} câu`),
        duration:
          s.minutesLeft > 0
            ? L(`${s.minutesLeft} min left`, `còn ${s.minutesLeft} phút`)
            : L('time is up, it will be handed in', 'đã hết giờ, bài sẽ được nộp'),
        label: L('Continue', 'Làm tiếp'),
        to: '/code/cert/mock/run',
        testId: 'code-resume',
      }
    if (s.what === 'practice')
      return {
        title: L(`Continue practising "${areaTitle(s.area)}"`, `Làm tiếp lượt luyện "${areaTitle(s.area)}"`),
        why: L(`${s.checked}/${s.total} questions checked`, `Đã kiểm tra ${s.checked}/${s.total} câu`),
        label: L('Continue', 'Làm tiếp'),
        to: `/code/cert/practice/${s.area}`,
        testId: 'code-resume',
      }
    if (s.what === 'placement')
      return {
        title: L('Take the Java placement', 'Làm bài xếp lớp Java'),
        why: L(
          'Marks what you already know, so you never redo it',
          'Đánh dấu phần đã biết để không phải học lại',
        ),
        duration: L('about 5 minutes', 'khoảng 5 phút'),
        label: L('Take the placement', 'Làm bài xếp lớp'),
        to: '/code/placement',
        testId: 'code-start-placement',
      }
    if (s.what === 'course')
      return {
        title: `${L(NAMES.code.course.en, NAMES.code.course.vi)}: ${s.name}`,
        why: L('A short lesson and a real exercise checked by tests', 'Bài ngắn và bài tập thật được chấm bằng test'),
        label: s.started ? L('Continue', 'Học tiếp') : L('Start', 'Bắt đầu'),
        to: `/code/${s.slug}`,
        testId: 'code-continue',
      }
    const st = s.step
    const pass = (exam?.passPercent ?? 68) / 100
    if (st.kind === 'lesson')
      return {
        title: L(`Read the OCP lesson "${st.title}"`, `Học bài OCP "${st.title}"`),
        why: L('Then practise its questions', 'Đọc xong thì luyện câu hỏi của chủ đề này'),
        label: L('Read', 'Học bài'),
        to: `/code/cert/learn/${st.area}`,
        testId: 'cert-next-step-go',
      }
    if (st.kind === 'practice')
      return {
        title: L(`Practise "${st.title}"`, `Luyện "${st.title}"`),
        why:
          st.accuracy !== null && st.accuracy < pass
            ? L(
                `${Math.round(st.accuracy * 100)}% right so far, below the pass mark`,
                `Mới đúng ${Math.round(st.accuracy * 100)}%, dưới mức đạt`,
              )
            : L('Questions you have not tried yet', 'Còn câu chưa làm'),
        duration: L('10 questions', '10 câu'),
        label: L('Practise', 'Luyện'),
        to: `/code/cert/practice/${st.area}`,
        testId: 'cert-next-step-go',
      }
    return {
      title: L('Sit a timed OCP mock exam', 'Thi thử OCP có tính giờ'),
      why: L('Every lesson is read and no area is below the pass mark', 'Đã học hết bài, không mảng nào dưới mức đạt'),
      duration: exam ? L(`${exam.questions} questions · ${exam.minutes} min`, `${exam.questions} câu · ${exam.minutes} phút`) : undefined,
      label: L('Mock exam', 'Thi thử'),
      to: '/code/cert/mock',
      testId: 'cert-next-step-go',
    }
  }
}

// Tên ngắn của lộ trình còn lại, làm gợi ý phụ
function useOtherLabel() {
  const L = useL()
  return (s: CodeStep) =>
    s.what === 'course' ? L(NAMES.code.course.en, NAMES.code.course.vi) : L(NAMES.code.cert.en, NAMES.code.cert.vi)
}

export function CodeNextStep({
  main,
  other,
  areas,
  exam,
  links: extra = [],
  testId = 'code-next-step',
}: {
  main: CodeStep
  /** Lộ trình còn lại: thành gợi ý phụ dạng liên kết */
  other?: CodeStep | null
  areas: CertAreaCard[]
  exam: CertExam | null
  /** Gợi ý phụ thêm (đặt trước gợi ý lộ trình còn lại) */
  links?: NextStepLink[]
  testId?: string
}) {
  const navigate = useNavigate()
  const view = useStepView(areas, exam)
  const otherLabel = useOtherLabel()
  const v = view(main)
  const links = [...extra]
  if (other) {
    // Lối phụ sang OCP mở trang Chứng chỉ OCP (đúng như tên nút); sang Khóa Java mở thẳng bài tiếp theo
    const to = other.what === 'cert' ? '/code/cert' : view(other).to
    links.push({ label: otherLabel(other), onClick: () => navigate(to), testId: `${testId}-other` })
  }
  return (
    <NextStepCard
      kind={main.kind}
      title={v.title}
      why={v.why}
      duration={v.duration}
      testId={testId}
      action={{ label: v.label, onClick: () => navigate(v.to), testId: v.testId }}
      links={links}
    />
  )
}
