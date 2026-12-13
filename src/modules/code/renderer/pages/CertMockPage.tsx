// Thi thử như 1Z0-830 – trang mở đầu: luật thi, bài đang dở (Làm tiếp / Bỏ bài này), nút bắt đầu.
// Phần làm bài chạy ở chế độ tập trung trong CertMockRunPage (/code/cert/mock/run, PLAN 5.2).
import { History } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, ConfirmDialog, ErrorState, PageHeader } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import { CERT_EXAM } from '../../shared/cert'
import { loadMockRun, mockAnswered, mockSecondsLeft, saveMockRun } from '../certRuns'

// Trang mở đầu thi thử 1Z0-830
export default function CertMockPage() {
  const L = useL()
  const navigate = useNavigate()
  const [saved, setSaved] = useState(() => loadMockRun())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirmNew, setConfirmNew] = useState(false)

  // Bắt đầu bài thi mới: lấy đề, lưu làm bài đang dở rồi vào màn làm bài
  const start = async () => {
    setBusy(true)
    setErr(null)
    try {
      const m = await api('code:certMock')
      saveMockRun({ mock: m, answers: {}, flags: [], i: 0, started: Date.now() })
      navigate('/code/cert/mock/run')
    } catch (e) {
      setErr(toApiError(e).message)
      setBusy(false)
    }
  }

  const rest = saved ? mockSecondsLeft(saved) : 0
  const answered = saved ? mockAnswered(saved) : 0
  const total = saved?.mock.questions.length ?? 0
  const passCount = Math.ceil((CERT_EXAM.questions * CERT_EXAM.passPercent) / 100)

  return (
    <div className="max-w-page-reading space-y-4" data-testid="page-code-cert-mock">
      <PageHeader
        size="detail"
        back={{ to: '/code/cert', label: L('Certification', 'Chứng chỉ') }}
        title={`${L('Mock exam', 'Thi thử')} ${CERT_EXAM.code}`}
      />
      {saved && (
        <Card tone="accent" padding="sm" data-testid="cert-mock-saved">
          <div className="flex flex-wrap items-center gap-3">
            <History className="size-5 shrink-0 text-accent" aria-hidden />
            <div className="min-w-64 flex-1 text-body">
              <div className="font-semibold">{L('An exam in progress', 'Có bài thi đang làm dở')}</div>
              <div className="text-caption text-muted">
                {rest > 0
                  ? L(
                      `${answered}/${total} answered, ${Math.ceil(rest / 60)} minutes left.`,
                      `Đã trả lời ${answered}/${total} câu, còn ${Math.ceil(rest / 60)} phút.`,
                    )
                  : L(
                      `${answered}/${total} answered; the time is up, so it will be handed in.`,
                      `Đã trả lời ${answered}/${total} câu; đã hết giờ nên bài sẽ được nộp.`,
                    )}
              </div>
            </div>
            <Button variant="primary" onClick={() => navigate('/code/cert/mock/run')} data-testid="cert-mock-resume">
              {L('Continue', 'Làm tiếp')}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                saveMockRun(null)
                setSaved(null)
              }}
              data-testid="cert-mock-discard"
            >
              {L('Discard', 'Bỏ bài này')}
            </Button>
          </div>
        </Card>
      )}
      <Card className="space-y-3">
        <ul className="list-disc space-y-1 pl-5 text-body text-muted">
          <li>
            {L(
              `${CERT_EXAM.questions} questions from every topic area, ${CERT_EXAM.minutes} minutes.`,
              `${CERT_EXAM.questions} câu từ mọi chủ đề, làm trong ${CERT_EXAM.minutes} phút.`,
            )}
          </li>
          <li>
            {L(
              `You pass with ${passCount}/${CERT_EXAM.questions} (${CERT_EXAM.passPercent}%) or more, as in the real exam.`,
              `Đạt khi đúng từ ${passCount}/${CERT_EXAM.questions} câu (${CERT_EXAM.passPercent}%), như kỳ thi thật.`,
            )}
          </li>
          <li>
            {L(
              'Move freely between questions and flag the ones to check again. Answers show only after you hand in.',
              'Chuyển qua lại giữa các câu, đánh dấu câu cần xem lại. Đáp án chỉ hiện sau khi nộp bài.',
            )}
          </li>
          <li>
            {L(
              'Keys: A–E choose, ← → change question, F flag. "Save and exit" pauses the clock.',
              'Phím tắt: A–E chọn, ← → đổi câu, F đánh dấu. "Lưu và thoát" dừng đồng hồ.',
            )}
          </li>
          <li>{L('When the time is up, the exam is handed in automatically.', 'Hết giờ, bài tự động được nộp.')}</li>
        </ul>
        {/* Có bài dở thì "Làm tiếp" là nút chính; bắt đầu bài mới hỏi lại vì bài dở sẽ bị bỏ */}
        <Button
          variant={saved ? 'secondary' : 'primary'}
          loading={busy}
          onClick={() => (saved ? setConfirmNew(true) : void start())}
          data-testid="cert-mock-begin"
        >
          {saved ? L('Start a new exam', 'Làm bài mới') : L('Start the exam', 'Bắt đầu làm bài')}
        </Button>
        {err && <ErrorState compact error={err} />}
      </Card>
      <ConfirmDialog
        open={confirmNew}
        title={L('Start a new exam?', 'Làm bài thi mới?')}
        body={L(
          'The exam in progress will be discarded.',
          'Bài thi đang làm dở sẽ bị bỏ, các đáp án đã chọn không được lưu.',
        )}
        confirmLabel={L('Start a new exam', 'Làm bài mới')}
        danger
        onConfirm={() => {
          setConfirmNew(false)
          void start()
        }}
        onCancel={() => setConfirmNew(false)}
      />
    </div>
  )
}
