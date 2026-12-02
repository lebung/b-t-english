// "Ask the AI tutor" under a missed certification question: a step-by-step explanation of why the pick was wrong
// and one rule to remember for the exam (the key is already shown, so nothing is given away).
import { Bot } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import type { CodeExplanation } from '../../shared/types'
import { Markdown } from './Markdown'

export function CertAiHelp({ id, given }: { id: string; given: number[] }) {
  const L = useL()
  const [ai, setAi] = useState<CodeExplanation | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)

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
      <div className="space-y-1 rounded-xl border border-accent/30 bg-accent/5 p-3 text-sm" data-testid="cert-ai">
        <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent">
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
      {err && <span className="text-xs text-danger">{err}</span>}
    </div>
  )
}
