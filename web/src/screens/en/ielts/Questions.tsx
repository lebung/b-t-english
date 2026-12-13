// Nhóm câu hỏi Listening/Reading dựng như đề giấy cho màn hình hẹp (port Questions.tsx của desktop):
// chọn đáp án, nối, điền chỗ trống có giới hạn từ, ghi chú/bảng/sơ đồ quy trình, hình sơ đồ SVG.
// Ô điền theo kiểu ô nhập chung (PLAN UX 5.6): cao 44px, rộng theo chữ đã gõ, dính với số câu và chữ liền trước/sau
// nên không rớt dòng lẻ (p-en-b-10); giới hạn từ là một chip ngắn cạnh câu hướng dẫn gốc, không in lại cả câu.
import { Fragment, type ReactNode } from 'react'
import { Chip, cx } from '../../../components/ui'
import type { IeltsGroup, IeltsOption } from '../../../lib/en-produce/ielts'

// Đáp án theo số câu
export type Answers = Record<string, string>
type OnChange = (n: number, v: string) => void

const FIXED_CHOICE = new Set(['true_false_not_given', 'yes_no_not_given'])
// Kiểu ô nhập chung (Input của thư viện): nền surface-2, viền đáy đậm, gạch chân màu nhấn khi focus; cao 44px, chữ 16px
const FIELD =
  'h-11 rounded-control border border-line border-b-line-control bg-surface-2 text-body-lg text-text outline-none focus:border-b-2 focus:border-b-accent'
const GAP = /(\{\{(?:\d+|gap)\}\}|_{4,})/

// Ô nhập hoặc ô chọn cho một chỗ trống
function GapInput({
  n,
  value,
  onChange,
  options,
}: {
  n: number
  value: string
  onChange: OnChange
  options: IeltsOption[] | null
}) {
  if (options)
    return (
      <select
        value={value}
        onChange={(e) => onChange(n, e.target.value)}
        data-q={n}
        aria-label={`Câu ${n}`}
        className={cx(FIELD, 'mx-1 my-0.5 px-2 align-middle', value && 'border-b-accent')}
      >
        <option value="">{n} …</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.key}
          </option>
        ))}
      </select>
    )
  return (
    <span className="mx-1 my-0.5 inline-flex max-w-full items-center gap-1 align-middle">
      <span className="shrink-0 rounded-control bg-accent/15 px-1 text-caption font-semibold text-accent">{n}</span>
      <input
        value={value}
        maxLength={80}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        enterKeyHint="next"
        onChange={(e) => onChange(n, e.target.value)}
        data-q={n}
        aria-label={`Câu ${n}`}
        // Rộng theo chữ đã gõ: tối thiểu 8 ký tự, tối đa vừa dòng
        style={{ width: `${Math.min(24, Math.max(8, value.length + 2))}ch` }}
        className={cx(FIELD, 'min-w-0 max-w-[min(100%,16rem)] px-2')}
      />
    </span>
  )
}

// Văn bản có chỗ trống ({{12}}, {{gap}}, ______) thành ô trả lời
function Template({
  text,
  numbers,
  answers,
  onChange,
  options,
}: {
  text: string
  numbers: number[]
  answers: Answers
  onChange: OnChange
  options: IeltsOption[] | null
}) {
  const parts = text.split(GAP).map((p) => (GAP.test(p) ? p : p.replace(/\*\*(\d+)\*\*\s*/g, '')))
  // Chữ dính liền trước/sau ô (ví dụ "£", "p.m.)") đi cùng ô, không tách dòng
  const tail = parts.map((p) => (GAP.test(p) ? '' : (/^\S+/.exec(p)?.[0] ?? '')))
  // Đoạn không có khoảng trắng giữa hai ô (ví dụ "-") chỉ đi với ô trước
  const lead = parts.map((p, i) =>
    GAP.test(p) || (i > 0 && GAP.test(parts[i - 1]!) && !/\s/.test(p)) ? '' : (/\S+$/.exec(p)?.[0] ?? ''),
  )
  let k = 0
  return (
    <>
      {parts.map((p, i) => {
        if (!GAP.test(p)) {
          const cutStart = i > 0 && GAP.test(parts[i - 1]!) ? tail[i]!.length : 0
          const cutEnd = i < parts.length - 1 && GAP.test(parts[i + 1]!) ? lead[i]!.length : 0
          const rest = p.slice(cutStart, Math.max(cutStart, p.length - cutEnd))
          return <Fragment key={i}>{rest}</Fragment>
        }
        const explicit = /\{\{(\d+)\}\}/.exec(p)?.[1]
        const n = explicit ? Number(explicit) : numbers[k++]
        if (n === undefined) return <Fragment key={i}>____</Fragment>
        const before = i > 0 ? lead[i - 1]! : ''
        const after = i < parts.length - 1 ? tail[i + 1]! : ''
        return (
          <span key={i} className="whitespace-nowrap">
            {before}
            <GapInput n={n} value={answers[String(n)] ?? ''} onChange={onChange} options={options} />
            {after}
          </span>
        )
      })}
    </>
  )
}

// Bảng Markdown (listening) có chỗ trống; cuộn ngang trên màn hình hẹp
function PipeTable({ text, answers, onChange }: { text: string; answers: Answers; onChange: OnChange }) {
  const rows = text
    .split('\n')
    .filter((l) => l.trim().startsWith('|') && !/^\|\s*-/.test(l.trim()))
    .map((l) =>
      l
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim()),
    )
  const [head, ...body] = rows
  const cell = (c: string) => {
    const n = /\*\*(\d+)\*\*/.exec(c)?.[1]
    return <Template text={c} numbers={n ? [Number(n)] : []} answers={answers} onChange={onChange} options={null} />
  }
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="min-w-max border-collapse text-body">
        <thead>
          <tr>
            {head?.map((h, i) => (
              <th key={i} className="border border-line bg-surface-2 px-2 py-1 text-left font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className="border border-line px-2 py-1">
                  {cell(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Khung lựa chọn chung của nhóm
function OptionBox({ options }: { options: IeltsOption[] }) {
  return (
    <ul className="space-y-1 rounded-control border border-line bg-surface-2 p-3 text-body">
      {options.map((o) => (
        <li key={o.key} className="flex gap-1.5">
          <span className="shrink-0 font-semibold">{o.key}</span>
          {o.key !== o.text && <span>{o.text}</span>}
        </li>
      ))}
    </ul>
  )
}

// Câu chọn đáp án: nút cao 44px, bấm lại để bỏ chọn
function Choice({
  n,
  options,
  value,
  onChange,
}: {
  n: number
  options: IeltsOption[]
  value: string
  onChange: OnChange
}) {
  const short = options.every((o) => o.key === o.text || o.text.length < 4)
  return (
    <div className={cx(short ? 'flex flex-wrap gap-1.5' : 'grid gap-1.5')} role="radiogroup" aria-label={`Câu ${n}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          data-q={n}
          onClick={() => onChange(n, value === o.key ? '' : o.key)}
          className={cx(
            'min-h-11 rounded-control border px-3 py-2 text-left text-body transition-colors',
            value === o.key ? 'border-accent bg-accent/15 font-medium' : 'border-line active:bg-surface-2',
          )}
        >
          {o.key === o.text ? (
            o.key
          ) : (
            <>
              <span className="mr-1.5 font-semibold">{o.key}</span>
              {o.text}
            </>
          )}
        </button>
      ))}
    </div>
  )
}

// Một nhóm câu hỏi
export function QuestionGroupView({
  group,
  answers,
  onChange,
  limit,
}: {
  group: IeltsGroup
  answers: Answers
  onChange: OnChange
  /** Nhãn ngắn của giới hạn từ (limitChip trong src/shared/ieltsExam.ts). */
  limit?: string | null
}) {
  const nums = group.questions.map((q) => q.n)
  const range = nums.length > 1 ? `${nums[0]}–${nums[nums.length - 1]}` : String(nums[0])
  const L0 = group.layout
  const choiceOpts = group.options
  const fixed = FIXED_CHOICE.has(group.type)
  const first = group.questions[0]
  const samePrompt = group.questions.length > 1 && group.questions.every((q) => q.prompt === first?.prompt)
  // Chỗ trống nằm trong bố cục (ghi chú, bảng, sơ đồ) được trả lời tại đó
  const layoutHasGaps = !!L0 && JSON.stringify(L0).includes('{{')
  let body: ReactNode

  if (L0 && L0.kind !== 'diagram' && layoutHasGaps) {
    const optsForGaps = choiceOpts && !fixed ? choiceOpts : null
    const tmpl = (t: string) => (
      <Template text={t} numbers={[]} answers={answers} onChange={onChange} options={optsForGaps} />
    )
    body = (
      <div className="space-y-2 rounded-control border border-line p-3 text-body leading-loose">
        {L0.title && <div className="font-semibold">{L0.title}</div>}
        {L0.lines?.map((l, i) => (
          <p key={i}>{tmpl(l)}</p>
        ))}
        {L0.rows && (
          <div className="-mx-1 overflow-x-auto px-1">
            <table className="min-w-max border-collapse">
              {L0.columns && (
                <thead>
                  <tr>
                    {L0.columns.map((c, i) => (
                      <th key={i} className="border border-line bg-surface-2 px-2 py-1 text-left">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {L0.rows.map((r, i) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="border border-line px-2 py-1">
                        {tmpl(String(c))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {L0.steps && (
          <ol className="space-y-1.5">
            {L0.steps.map((s, i) => (
              <li key={i}>
                <div className="rounded-control border border-line px-2 py-1">{tmpl(s)}</div>
                {i < (L0.steps?.length ?? 0) - 1 && <div className="text-center text-faint">↓</div>}
              </li>
            ))}
          </ol>
        )}
        {optsForGaps && <OptionBox options={optsForGaps} />}
      </div>
    )
  } else if (samePrompt && first && /\|/.test(first.prompt)) {
    body = <PipeTable text={first.prompt} answers={answers} onChange={onChange} />
  } else {
    body = (
      <div className="space-y-4">
        {L0?.kind === 'diagram' && L0.svg && (
          <figure>
            {/* Sơ đồ in trên nền sáng như đề giấy; SVG lấy từ bộ đề CC0 đóng gói, không phải dữ liệu người dùng */}
            <div
              className="rounded-control border border-line bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
              role="img"
              aria-label={L0.alt ?? L0.title ?? 'sơ đồ'}
              dangerouslySetInnerHTML={{ __html: L0.svg }}
            />
            {L0.title && <figcaption className="mt-1 text-center text-caption text-muted">{L0.title}</figcaption>}
          </figure>
        )}
        {choiceOpts && !fixed && <OptionBox options={choiceOpts} />}
        {group.questions.map((q) => {
          const own = q.options
          const value = answers[String(q.n)] ?? ''
          const hasGap = GAP.test(q.prompt)
          return (
            <div key={q.n} className="text-body leading-loose" data-qwrap={q.n}>
              {own || fixed ? (
                <>
                  <p className="mb-1.5 leading-relaxed">
                    <span className="mr-1.5 font-semibold">{q.n}</span>
                    {q.prompt}
                  </p>
                  <Choice
                    n={q.n}
                    options={(own ?? choiceOpts ?? []) as IeltsOption[]}
                    value={value}
                    onChange={onChange}
                  />
                </>
              ) : (
                <p className="whitespace-pre-line">
                  {!hasGap && <span className="mr-1.5 font-semibold">{q.n}</span>}
                  {hasGap ? (
                    <Template
                      text={q.prompt}
                      numbers={[q.n]}
                      answers={answers}
                      onChange={onChange}
                      options={choiceOpts}
                    />
                  ) : (
                    <>
                      {q.prompt}
                      <GapInput n={q.n} value={value} onChange={onChange} options={choiceOpts} />
                    </>
                  )}
                </p>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <section className="space-y-2">
      <div className="text-body">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold">Câu {range}</span>
          {limit && <Chip tone="warning">{limit}</Chip>}
        </div>
        {group.instructions && <p className="mt-1 text-muted">{group.instructions}</p>}
      </div>
      {body}
    </section>
  )
}
