// Monaco (the editor of VS Code, MIT) for exercise files: one model per file, tabs for several files, read-only
// files that come with the exercise, light/dark theme following the app, Ctrl+Enter to run the tests.
// Loaded lazily (its own chunk) so the rest of the app does not pay for it.
import 'monaco-editor/languages/definitions/java/register'
import * as monaco from 'monaco-editor/editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import { FileCode2, Lock } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { TrackFile } from '../../shared/track'

;(globalThis as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
}

const fileName = (p: string) => p.split('/').pop() ?? p

function theme(): string {
  return document.documentElement.dataset.theme === 'dark' ? 'vs-dark' : 'vs'
}

export interface EditorMark {
  file: string
  line: number | null
  message: string
}

export default function MonacoEditor({
  files,
  readonly,
  onChange,
  onRun,
  marks = [],
  height = 420,
}: {
  files: TrackFile[]
  readonly: TrackFile[]
  onChange: (files: TrackFile[]) => void
  onRun?: () => void
  marks?: EditorMark[]
  height?: number
}) {
  const L = useL()
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const models = useRef(new Map<string, monaco.editor.ITextModel>())
  const latest = useRef({ files, onChange, onRun })
  latest.current = { files, onChange, onRun }
  const all = [...files.map((f) => ({ ...f, ro: false })), ...readonly.map((f) => ({ ...f, ro: true }))]
  const [active, setActive] = useState(files[0]?.path ?? '')

  // Create the editor once.
  useEffect(() => {
    if (!host.current) return
    const ed = monaco.editor.create(host.current, {
      automaticLayout: true,
      fontSize: 14,
      fontFamily: "'Cascadia Code', Consolas, 'Courier New', monospace",
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      tabSize: 4,
      insertSpaces: true,
      theme: theme(),
      renderWhitespace: 'selection',
      fixedOverflowWidgets: true,
      ariaLabel: 'Java editor',
    })
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => latest.current.onRun?.())
    editor.current = ed
    const obs = new MutationObserver(() => monaco.editor.setTheme(theme()))
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    const ms = models.current
    return () => {
      obs.disconnect()
      ed.dispose()
      for (const m of ms.values()) m.dispose()
      ms.clear()
    }
  }, [])

  // Keep one model per file in sync with the props (e.g. after "reset").
  useEffect(() => {
    for (const f of all) {
      let m = models.current.get(f.path)
      if (!m) {
        m = monaco.editor.createModel(f.content, 'java', monaco.Uri.parse(`inmemory://exercise/${f.path}`))
        const path = f.path
        if (!f.ro)
          m.onDidChangeContent(() => {
            const { files: cur, onChange: emit } = latest.current
            const value = models.current.get(path)?.getValue() ?? ''
            emit(cur.map((x) => (x.path === path ? { ...x, content: value } : x)))
          })
        models.current.set(f.path, m)
      } else if (m.getValue() !== f.content) {
        m.setValue(f.content)
      }
    }
  })

  useEffect(() => {
    const ed = editor.current
    const m = models.current.get(active)
    if (!ed || !m) return
    ed.setModel(m)
    ed.updateOptions({ readOnly: readonly.some((f) => f.path === active) })
  }, [active, readonly])

  // Compile errors as squiggles.
  useEffect(() => {
    for (const [path, m] of models.current) {
      monaco.editor.setModelMarkers(
        m,
        'javac',
        marks
          .filter((x) => x.file === path && x.line)
          .map((x) => ({
            severity: monaco.MarkerSeverity.Error,
            message: x.message,
            startLineNumber: x.line as number,
            endLineNumber: x.line as number,
            startColumn: 1,
            endColumn: (m.getLineContent(Math.min(x.line as number, m.getLineCount())) || ' ').length + 1,
          })),
      )
    }
  }, [marks])

  return (
    <div className="overflow-hidden rounded-xl border border-line" data-testid="code-editor">
      <div className="flex flex-wrap gap-1 border-b border-line bg-surface-2 px-2 pt-1.5" role="tablist">
        {all.map((f) => (
          <button
            key={f.path}
            type="button"
            role="tab"
            aria-selected={active === f.path}
            onClick={() => setActive(f.path)}
            title={f.ro ? L('Comes with the exercise (read-only)', 'Đi kèm bài (chỉ đọc)') : f.path}
            className={cx(
              'flex items-center gap-1.5 rounded-t-md px-3 py-1.5 font-code text-xs',
              active === f.path ? 'bg-surface text-text' : 'text-muted hover:text-text',
            )}
          >
            {f.ro ? <Lock className="size-3" /> : <FileCode2 className="size-3.5" />}
            {fileName(f.path)}
            {marks.some((m) => m.file === f.path) && <span className="size-1.5 rounded-full bg-danger" />}
          </button>
        ))}
      </div>
      <div ref={host} style={{ height }} />
    </div>
  )
}
