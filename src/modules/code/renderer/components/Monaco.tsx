// Monaco (trình soạn của VS Code, MIT) cho file bài tập: mỗi file một model, nhiều tab, theme theo app
import 'monaco-editor/languages/definitions/java/register'
import * as monaco from 'monaco-editor/editor'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import { FileCode2, Lock } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { TrackFile } from '../../shared/track'
import { editorEcho, type EditorEcho } from '../lib/editorEcho'

;(globalThis as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
}

const fileName = (p: string) => p.split('/').pop() ?? p

// Theme Monaco theo giao diện sáng/tối của app
function theme(): string {
  return document.documentElement.dataset.theme === 'dark' ? 'vs-dark' : 'vs'
}

export interface EditorMark {
  file: string
  line: number | null
  message: string
}

// Trình soạn Monaco nhiều file
export default function MonacoEditor({
  files,
  readonly,
  onChange,
  onRun,
  marks = [],
  height = 420,
  toolbar,
}: {
  files: TrackFile[]
  readonly: TrackFile[]
  onChange: (files: TrackFile[]) => void
  onRun?: () => void
  marks?: EditorMark[]
  /** Chiều cao cố định (px), hoặc 'fill': cao theo khung cha (khung cha là flex cột có chiều cao) */
  height?: number | 'fill'
  /** Nút phụ ở cuối thanh tab file (vd "Làm lại từ đầu", đặt xa nút chạy) */
  toolbar?: ReactNode
}) {
  const L = useL()
  const host = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const models = useRef(new Map<string, monaco.editor.ITextModel>())
  const echoes = useRef(new Map<string, EditorEcho>())
  const latest = useRef({ files, onChange, onRun })
  latest.current = { files, onChange, onRun }
  const all = [...files.map((f) => ({ ...f, ro: false })), ...readonly.map((f) => ({ ...f, ro: true }))]
  const [active, setActive] = useState(files[0]?.path ?? '')

  // Tạo trình soạn một lần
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
      // Dòng dài xuống dòng thay vì bị cắt ở cột hẹp (d-code-02)
      wordWrap: 'on',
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

  // Giữ mỗi file một model; chỉ ghi nội dung từ ngoài (vd sau khi "reset"), không ghi bản cũ hơn chữ vừa gõ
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
            echoes.current.get(path)?.typed(value)
            emit(cur.map((x) => (x.path === path ? { ...x, content: value } : x)))
          })
        models.current.set(f.path, m)
        echoes.current.set(f.path, editorEcho(f.content))
      } else if (echoes.current.get(f.path)?.shouldApply(f.content, m.getValue())) {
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

  // Lỗi biên dịch hiện thành gạch lượn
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
    <div
      className={cx(
        'overflow-hidden rounded-card border border-line',
        height === 'fill' && 'flex min-h-0 flex-1 flex-col',
      )}
      data-testid="code-editor"
    >
      <div className="flex shrink-0 items-end gap-1 border-b border-line bg-surface-2 px-2 pt-1.5">
        <div className="flex min-w-0 flex-1 flex-wrap gap-1" role="tablist">
          {all.map((f) => (
            <button
              key={f.path}
              type="button"
              role="tab"
              aria-selected={active === f.path}
              onClick={() => setActive(f.path)}
              title={f.ro ? L('Comes with the exercise (read-only)', 'Đi kèm bài (chỉ đọc)') : f.path}
              className={cx(
                'flex items-center gap-1.5 rounded-t-control px-3 py-1.5 font-code text-caption',
                active === f.path ? 'bg-surface text-text' : 'text-muted hover:text-text',
              )}
            >
              {f.ro ? <Lock className="size-3" /> : <FileCode2 className="size-3.5" />}
              {fileName(f.path)}
              {marks.some((m) => m.file === f.path) && <span className="size-1.5 rounded-full bg-danger" />}
            </button>
          ))}
        </div>
        {toolbar && <div className="flex shrink-0 items-center gap-1 pb-1">{toolbar}</div>}
      </div>
      <div
        ref={host}
        className={height === 'fill' ? 'min-h-0 flex-1' : undefined}
        style={height === 'fill' ? undefined : { height }}
      />
    </div>
  )
}
