// Nút "Hỏi gia sư AI" dưới câu chứng chỉ làm sai: giải thích vì sao sai và quy tắc cần nhớ
import { Bot } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import type { CodeExplanation } from '../../shared/types'
import { Markdown } from './Markdown'

// Nút hỏi gia sư AI cho một câu đã làm
export function CertAiHelp({ id, given }: { id: string; given: number[] }) {
  const L = useL()
  const [ai, setAi] = useState<CodeExplanation | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Gọi AI giải thích câu đã trả lời
  const ask = async () => {
    setLoading(true)
    setErr(null)
    try {
      setAi(await api('code:certExplain', { id, given }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setLoading(false)
    }
  }

  if (ai)
    return (
      <div className="space-y-1 rounded-card border border-accent/30 bg-accent/5 p-3 text-body" data-testid="cert-ai">
        <div className="mb-1 flex items-center gap-1.5 text-caption font-semibold text-accent">
          <Bot className="size-4" /> {L('AI tutor', 'Gia sư AI')}
        </div>
        <Markdown text={ai.explanationVi} />
        <div className="font-medium text-accent">👉 {ai.hint}</div>
      </div>
    )
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant="ghost"
        icon={<Bot className="size-4" />}
        loading={loading}
        onClick={() => void ask()}
        data-testid="cert-ask-ai"
      >
        {L('Ask the AI tutor why', 'Hỏi gia sư AI vì sao sai')}
      </Button>
      {err && <span className="text-caption text-danger">{err}</span>}
    </div>
  )
}
