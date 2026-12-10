// Kiểm tra ngữ pháp/chính tả offline (LanguageTool) dưới trình soạn: cài một lần, kiểm, áp gợi ý
import { CheckCircle2, Download, Loader2, SpellCheck2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Badge, Button, ProgressBar, cx, ErrorState } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import type { GrammarCheckResult, GrammarMatch } from '../../contract'

const TONE: Record<string, string> = {
  GRAMMAR: 'border-danger/40 bg-danger/5',
  TYPOS: 'border-warning/50 bg-warning/5',
  PUNCTUATION: 'border-info/40 bg-info/5',
}

// Bảng kiểm tra ngữ pháp dưới trình soạn
export function GrammarPanel({ text, onChange }: { text: string; onChange: (t: string) => void }) {
  const L = useL()
  const [res, setRes] = useState<GrammarCheckResult | null>(null)
  const [matches, setMatches] = useState<GrammarMatch[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [checkedText, setCheckedText] = useState<string | null>(null)

  const load = useCallback(() => {
    api('writing:grammarStatus')
      .then(setRes)
      .catch(() => undefined)
  }, [])
  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    if (res?.status.state !== 'installing') return
    const t = setInterval(load, 1000)
    return () => clearInterval(t)
  }, [res?.status.state, load])

  // Chạy kiểm tra trên văn bản hiện tại
  const check = async () => {
    setChecking(true)
    setError(null)
    try {
      const r = await api('writing:grammarCheck', { text })
      setRes(r)
      setMatches(r.matches)
      setCheckedText(text)
    } catch (e) {
      setError(toApiError(e).message)
    } finally {
      setChecking(false)
    }
  }

  // Áp gợi ý; các lỗi sau vẫn trỏ đúng từ
  const apply = (m: GrammarMatch, value: string) => {
    onChange(text.slice(0, m.offset) + value + text.slice(m.offset + m.length))
    const delta = value.length - m.length
    const next = (matches ?? [])
      .filter((x) => x !== m)
      .map((x) => (x.offset > m.offset ? { ...x, offset: x.offset + delta } : x))
    setMatches(next)
    setCheckedText(text.slice(0, m.offset) + value + text.slice(m.offset + m.length))
  }

  if (!res) return null
  const st = res.status
  const stale = checkedText !== null && checkedText !== text

  return (
    <div className="rounded-card border border-line p-4" data-testid="grammar-panel">
      <div className="flex flex-wrap items-center gap-3">
        <SpellCheck2 className="size-5 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="font-medium">
            {L('Grammar & spelling check (offline)', 'Kiểm tra ngữ pháp và chính tả (trên máy)')}
          </div>
          <div className="text-caption text-muted">
            LanguageTool {st.version} ·{' '}
            {L('runs on this PC, free, no AI key needed', 'chạy ngay trên máy, miễn phí, không cần API key')}
          </div>
        </div>
        {st.state === 'ready' && res.javaReady ? (
          <Button
            size="sm"
            variant="primary"
            loading={checking}
            disabled={!text.trim()}
            onClick={() => void check()}
            data-testid="grammar-check"
          >
            {stale ? L('Check again', 'Kiểm tra lại') : L('Check', 'Kiểm tra')}
          </Button>
        ) : st.state === 'installing' ? (
          <span className="flex items-center gap-2 text-body text-muted">
            <Loader2 className="size-4 animate-spin" /> {st.percent ?? 0}%
          </span>
        ) : !res.javaReady ? (
          <Button
            size="sm"
            icon={<Download className="size-4" />}
            onClick={() => void api('code:installRuntime').then(() => setTimeout(load, 1500))}
            data-testid="grammar-install-java"
          >
            {L('Install Java first', 'Cài Java trước')}
          </Button>
        ) : (
          <Button
            size="sm"
            icon={<Download className="size-4" />}
            onClick={() => void api('writing:grammarInstall').then(setRes)}
            data-testid="grammar-install"
          >
            {L(
              `Install (${Math.round(st.downloadBytes / 1048576)} MB, once)`,
              `Cài đặt (${Math.round(st.downloadBytes / 1048576)} MB, một lần)`,
            )}
          </Button>
        )}
      </div>
      {st.state === 'installing' && <ProgressBar value={st.percent ?? 0} max={100} className="mt-3" />}
      {st.error && (
        <div className="mt-2">
          <ErrorState compact error={st.error} />
        </div>
      )}
      {!res.javaReady && st.state !== 'installing' && (
        <p className="mt-2 text-caption text-muted">
          {L(
            'LanguageTool needs Java (the same runtime as the programming mode).',
            'LanguageTool cần Java (dùng chung với chế độ Lập trình).',
          )}
        </p>
      )}
      {error && (
        <div className="mt-2">
          <ErrorState compact error={error} />
        </div>
      )}
      {matches && (
        <div className="mt-3 space-y-2" data-testid="grammar-results">
          {matches.length === 0 ? (
            <div className="flex items-center gap-2 text-body text-success">
              <CheckCircle2 className="size-4" /> {L('No problems found.', 'Không thấy lỗi nào.')}
            </div>
          ) : (
            <>
              <div className="text-caption text-muted">
                {L(`${matches.length} possible problems`, `${matches.length} chỗ có thể sai`)}
                {stale && L(' (the text changed – check again)', ' (bài đã đổi – hãy kiểm tra lại)')}
              </div>
              {matches.slice(0, 40).map((m, i) => {
                const wrong = text.slice(m.offset, m.offset + m.length)
                const before = text.slice(Math.max(0, m.offset - 30), m.offset)
                const after = text.slice(m.offset + m.length, m.offset + m.length + 30)
                return (
                  <div
                    key={`${m.offset}-${i}`}
                    className={cx('rounded-card border p-3 text-body', TONE[m.category] ?? 'border-line')}
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <Badge tone="neutral">{m.categoryVi}</Badge>
                      <span className="text-caption text-muted">{m.shortMessage || m.ruleId}</span>
                      <button
                        type="button"
                        className="ml-auto text-faint hover:text-text"
                        aria-label={L('Ignore', 'Bỏ qua')}
                        title={L('Ignore', 'Bỏ qua')}
                        onClick={() => setMatches((ms) => (ms ?? []).filter((x) => x !== m))}
                      >
                        <X className="size-4" />
                      </button>
                    </div>
                    <div className="text-muted">
                      …{before}
                      <mark className="rounded-control bg-warning/30 px-0.5 text-text">{wrong || '∅'}</mark>
                      {after}…
                    </div>
                    <div className="mt-1">{m.message}</div>
                    {m.replacements.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {m.replacements.map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => apply(m, r)}
                            className="rounded-full border border-success/50 bg-success/10 px-2.5 py-0.5 text-body hover:bg-success/20"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </>
          )}
        </div>
      )}
    </div>
  )
}
