// Hàng trạng thái của trang chủ ISTQB (PLAN 2.3, khối 2), thay dải "Hôm nay" và thẻ Mức sẵn sàng:
//   "Thi 15/01 · còn 38 ngày · Hôm nay 6/10 câu · Sẵn sàng: Sát ngưỡng [?] · Sửa".
// "Sửa" mở hộp thoại đặt ngày thi (DateInput dd/mm/yyyy) và mục tiêu câu mỗi ngày (Select chung).
// Ngày thi và mục tiêu giữ hai khóa cũ qua plan.ts; số câu hôm nay đếm từ các bài đã nộp hôm nay.
import { CheckCircle2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { StatStrip, type StatStripItem } from '@/components/learning'
import { Button, DateInput, Field, Modal, Select } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { ReadinessResult } from '../../shared/analysis'
import { daysLeft, localDay } from '../../shared/days'
import { answeredToday, daysLeftText, examDateShort } from '../homeStatus'
import { readinessView } from '../labels'
import { DAILY_GOALS, useIstqbPlan } from '../plan'
import { ReadinessHelp } from './ReadinessCard'

export function StatusRow({ r, range }: { r: ReadinessResult; range: string | null }) {
  const [plan] = useIstqbPlan()
  const [editing, setEditing] = useState(false)
  const { data } = useApi('istqb:history', {}, [])
  const now = new Date()
  const done = answeredToday(data ?? [], now)
  const left = daysLeft(plan.examDate || null, now)
  const v = readinessView(r, range)

  const items: StatStripItem[] = [
    {
      label: 'Thi',
      value: plan.examDate ? examDateShort(plan.examDate, left) : 'Chưa đặt ngày',
      sub: daysLeftText(left),
      tone: !plan.examDate ? 'neutral' : left !== null && left >= 0 && left <= 7 ? 'warning' : undefined,
      testId: 'istqb-status-exam',
    },
    {
      label: 'Hôm nay',
      value: `${done}/${plan.dailyGoal} câu`,
      // Đạt mục tiêu: số màu xanh kèm dấu tích (không thêm chữ để hàng không vỡ dòng ở 1024)
      tone: done >= plan.dailyGoal ? 'success' : undefined,
      extra:
        done >= plan.dailyGoal ? (
          <CheckCircle2 className="size-4 text-success" aria-label="Đạt mục tiêu hôm nay" />
        ) : undefined,
      testId: 'istqb-status-today',
    },
    {
      label: 'Sẵn sàng',
      value: v.label,
      tone: v.insufficient ? 'neutral' : v.tone,
      extra: <ReadinessHelp />,
      testId: 'istqb-readiness',
    },
  ]

  return (
    <>
      <StatStrip
        items={items}
        label="Tình trạng ôn thi"
        testId="istqb-today"
        actions={
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} data-testid="istqb-plan-edit">
            Sửa
          </Button>
        }
      />
      <PlanDialog open={editing} onClose={() => setEditing(false)} />
    </>
  )
}

// Hộp thoại đặt ngày thi và mục tiêu câu mỗi ngày; chỉ lưu khi bấm "Lưu"
function PlanDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [plan, setPlan] = useIstqbPlan()
  const [date, setDate] = useState(plan.examDate)
  const [goal, setGoal] = useState(plan.dailyGoal)
  // Mỗi lần mở lấy lại giá trị đang lưu
  useEffect(() => {
    if (open) {
      setDate(plan.examDate)
      setGoal(plan.dailyGoal)
    }
  }, [open, plan.examDate, plan.dailyGoal])
  const save = () => {
    setPlan({ examDate: date, dailyGoal: goal })
    onClose()
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Kế hoạch ôn thi"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" onClick={save} data-testid="istqb-plan-save">
            Lưu
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Ngày thi dự kiến" hint="Dùng để tính số ngày còn lại và nhịp học gợi ý. Để trống nếu chưa đặt.">
          <div className="flex flex-wrap items-center gap-2">
            <DateInput
              value={date}
              onChange={setDate}
              min={localDay(new Date())}
              aria-label="Ngày thi dự kiến"
              className="w-44"
            />
            {date && (
              <Button variant="ghost" size="sm" onClick={() => setDate('')}>
                Xóa ngày
              </Button>
            )}
          </div>
        </Field>
        <Field label="Mục tiêu mỗi ngày">
          <div>
            <Select
              value={goal}
              onChange={(e) => setGoal(Number(e.target.value))}
              aria-label="Mục tiêu câu mỗi ngày"
              className="w-44"
              data-testid="istqb-plan-goal"
            >
              {DAILY_GOALS.map((g) => (
                <option key={g} value={g}>
                  {g} câu/ngày
                </option>
              ))}
            </Select>
          </div>
        </Field>
      </div>
    </Modal>
  )
}
