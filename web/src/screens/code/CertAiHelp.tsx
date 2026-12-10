// Nút "Hỏi gia sư AI vì sao sai" dưới câu chứng chỉ làm sai (như desktop CertAiHelp, việc 'code.certExplain')
import { Bot } from 'lucide-react'
import { useState } from 'react'
import type { CertQuestion } from '@modules/code/shared/cert'
import { Markdown } from '../../components/Markdown'
import { Button } from '../../components/ui'
import { aiErrorText } from '../../lib/ai'
import { askCertTutor, type CertExplanation } from '../../lib/cert'
import { client } from '../../store'
import { needsNetwork, useOnline } from '@shared/useOnline'

export function CertAiHelp({ q, given }: { q: CertQuestion; given: number[] }) {
  const [ai, setAi] = useState<CertExplanation | null>(null)
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const net = needsNetwork(useOnline())

  const ask = async () => {
    setLoading(true)
    setErr(null)
    try {
      setAi(await askCertTutor(client, q, given))
    } catch (e) {
      setErr(aiErrorText(e))
    } finally {
      setLoading(false)
    }
  }

  if (ai)
    return (
      <div className="space-y-1.5 rounded-card border border-accent/30 bg-accent/5 p-3.5 text-sm">
        <div className="flex items-center gap-1.5 text-caption font-semibold text-accent">
          <Bot className="size-4" /> Gia sư AI
        </div>
        <Markdown text={ai.explanationVi} className="space-y-2" />
        <div className="font-medium text-accent">👉 {ai.hint}</div>
      </div>
    )
  return (
    <div className="space-y-1.5">
      <Button
        variant="secondary"
        className="w-full"
        icon={<Bot className="size-4" />}
        loading={loading}
        disabled={net.disabled}
        title={net.title}
        onClick={() => void ask()}
      >
        Hỏi gia sư AI vì sao sai
      </Button>
      {net.note && <p className="px-1 text-center text-caption text-muted">{net.note}</p>}
      {err && <p className="px-1 text-caption text-danger">{err}</p>}
    </div>
  )
}
