// Nhóm câu hỏi Listening/Reading dựng như đề giấy, không biết đáp án (nằm ở main)
import { Fragment, type ReactNode } from 'react'
import { cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { IeltsGroup, IeltsOption, IeltsQuestion } from '../../contract'

// Đáp án theo số câu
export type Answers = Record<string, string>

const FIXED_CHOICE = new Set(['true_false_not_given', 'yes_no_not_given'])
const GAP = /(\{\{(?:\d+|gap)\}\}|_{4,})/

// Gợi ý dạng "ONE WORD AND/OR A NUMBER" từ giới hạn từ
export function limitText(limit: IeltsGroup['wordLimit'], vi: boolean): string | null {
  if (!limit) return null
  const n = ['', 'ONE', 'TWO', 'THREE', 'FOUR'][limit.words] ?? String(limit.words)
  const en = `Write NO MORE THAN ${n} WORD${limit.words > 1 ? 'S' : ''}${limit.numbers ? ' AND/OR A NUMBER' : ''} for each answer.`
  return vi ? `${en} (Tối đa ${limit.words} từ${limit.numbers ? ', có thể thêm một số' : ''} – quá số từ là sai.)` : en
}

// Ô nhập cho một chỗ trống
function GapInput({
  n,
  value,
  onChange,
  options,
  disabled,
}: {
  n: number
  value: string
  onChange: (n: number, v: string) => void
  options: IeltsOption[] | null
  disabled?: boolean
}) {
  if (options)
    return (
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(n, e.target.value)}
        data-testid={`ielts-answer-${n}`}
        aria-label={`Question ${n}`}
        className="mx-1 rounded-control border border-line bg-surface px-1.5 py-0.5 text-body"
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
    <span className="mx-1 inline-flex items-center gap-1 align-baseline">
      <span className="rounded-control bg-accent/15 px-1 text-caption font-semibold text-accent">{n}</span>
      <input
        value={value}
        disabled={disabled}
        maxLength={80}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(n, e.target.value)}
        data-testid={`ielts-answer-${n}`}
        aria-label={`Question ${n}`}
        className="w-36 rounded-control border border-line bg-surface px-2 py-0.5 text-body focus:border-accent focus:outline-none"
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
  disabled,
}: {
  text: string
  numbers: number[]
  answers: Answers
  onChange: (n: number, v: string) => void
  options: IeltsOption[] | null
  disabled?: boolean
}) {
  const parts = text.split(GAP)
  let k = 0
  return (
    <>
      {parts.map((p, i) => {
        if (!GAP.test(p)) return <Fragment key={i}>{p.replace(/\*\*(\d+)\*\*\s*/g, '')}</Fragment>
        const explicit = /\{\{(\d+)\}\}/.exec(p)?.[1]
        const n = explicit ? Number(explicit) : numbers[k++]
        if (n === undefined) return <Fragment key={i}>____</Fragment>
        return (
          <GapInput
            key={i}
            n={n}
            value={answers[String(n)] ?? ''}
            onChange={onChange}
            options={options}
            disabled={disabled}
          />
        )
      })}
    </>
  )
}

// Bảng Markdown (listening) với chỗ trống là ô nhập
function PipeTable(props: {
  text: string
  answers: Answers
  onChange: (n: number, v: string) => void
  disabled?: boolean
}) {
  const rows = props.text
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
    return (
      <Template
        text={c}
        numbers={n ? [Number(n)] : []}
        answers={props.answers}
        onChange={props.onChange}
        disabled={props.disabled}
        options={null}
      />
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-body">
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
function OptionBox({ options, title }: { options: IeltsOption[]; title?: string }) {
  return (
    <div className="rounded-control border border-line bg-surface-2 p-3 text-body">
      {title && <div className="mb-1 font-semibold">{title}</div>}
      <ul className="grid gap-1 sm:grid-cols-2">
        {options.map((o) => (
          <li key={o.key}>
            <span className="mr-1.5 font-semibold">{o.key}</span>
            {o.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Câu hỏi chọn đáp án
function Choice({
  q,
  options,
  value,
  onChange,
  disabled,
}: {
  q: IeltsQuestion
  options: IeltsOption[]
  value: string
  onChange: (n: number, v: string) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Question ${q.n}`}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          role="radio"
          aria-checked={value === o.key}
          disabled={disabled}
          onClick={() => onChange(q.n, value === o.key ? '' : o.key)}
          data-testid={`ielts-answer-${q.n}-${o.key.replace(/\s+/g, '-')}`}
          className={cx(
            'rounded-control border px-2.5 py-1 text-left text-body transition',
            value === o.key ? 'border-accent bg-accent/15 font-medium' : 'border-line hover:border-accent/60',
          )}
        >
          {o.key === o.text ? (
            o.key
          ) : (
            <>
              <span className="mr-1 font-semibold">{o.key}</span>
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
  disabled,
}: {
  group: IeltsGroup
  answers: Answers
  onChange: (n: number, v: string) => void
  disabled?: boolean
}) {
  const L = useL()
  const vi = L('en', 'vi') === 'vi'
  const nums = group.questions.map((q) => q.n)
  const range = nums.length > 1 ? `${nums[0]}–${nums[nums.length - 1]}` : String(nums[0])
  const L0 = group.layout
  const choiceOpts = group.options
  const fixed = FIXED_CHOICE.has(group.type)
  const samePrompt = group.questions.length > 1 && group.questions.every((q) => q.prompt === group.questions[0]!.prompt)
  // Chỗ trống nằm trong bố cục (ghi chú, bảng, sơ đồ) được trả lời tại đó
  const layoutHasGaps = !!L0 && JSON.stringify(L0).includes('{{')
  let body: ReactNode

  if (L0 && L0.kind !== 'diagram' && layoutHasGaps) {
    const optsForGaps = choiceOpts && !fixed ? choiceOpts : null
    const tmpl = (t: string) => (
      <Template text={t} numbers={[]} answers={answers} onChange={onChange} options={optsForGaps} disabled={disabled} />
    )
    body = (
      <div className="space-y-2 rounded-control border border-line p-3 text-body leading-relaxed">
        {L0.title && <div className="font-semibold">{L0.title}</div>}
        {L0.lines?.map((l, i) => (
          <p key={i}>{tmpl(l)}</p>
        ))}
        {L0.rows && (
          <table className="w-full border-collapse">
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
        )}
        {L0.steps && (
          <ol className="space-y-1.5">
            {L0.steps.map((s, i) => (
              <li key={i} className="rounded-control border border-line px-2 py-1">
                {tmpl(s)}
                {i < (L0.steps?.length ?? 0) - 1 && <div className="text-center text-faint">↓</div>}
              </li>
            ))}
          </ol>
        )}
        {optsForGaps && <OptionBox options={optsForGaps} />}
      </div>
    )
  } else if (samePrompt && /\|/.test(group.questions[0]!.prompt)) {
    body = <PipeTable text={group.questions[0]!.prompt} answers={answers} onChange={onChange} disabled={disabled} />
  } else {
    body = (
      <div className="space-y-3">
        {L0?.kind === 'diagram' && L0.svg && (
          <figure className="mx-auto max-w-lg">
            <div
              className="rounded-control border border-line bg-white p-2 [&_svg]:h-auto [&_svg]:w-full"
              role="img"
              aria-label={L0.alt ?? L0.title ?? 'diagram'}
              // SVG lấy từ bộ CC0 đóng gói, không phải input người dùng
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
            <div key={q.n} className="text-body leading-relaxed" data-testid={`ielts-q-${q.n}`}>
              {own || fixed ? (
                <>
                  <p className="mb-1.5">
                    <span className="mr-1.5 font-semibold">{q.n}</span>
                    {q.prompt}
                  </p>
                  <Choice
                    q={q}
                    options={(own ?? choiceOpts) as IeltsOption[]}
                    value={value}
                    onChange={onChange}
                    disabled={disabled}
                  />
                </>
              ) : choiceOpts ? (
                <p>
                  <span className="mr-1.5 font-semibold">{q.n}</span>
                  {hasGap ? (
                    <Template
                      text={q.prompt}
                      numbers={[q.n]}
                      answers={answers}
                      onChange={onChange}
                      options={choiceOpts}
                      disabled={disabled}
                    />
                  ) : (
                    <>
                      {q.prompt}
                      <GapInput n={q.n} value={value} onChange={onChange} options={choiceOpts} disabled={disabled} />
                    </>
                  )}
                </p>
              ) : (
                <p className="whitespace-pre-line">
                  {!hasGap && <span className="mr-1.5 font-semibold">{q.n}</span>}
                  {hasGap ? (
                    <Template
                      text={q.prompt}
                      numbers={[q.n]}
                      answers={answers}
                      onChange={onChange}
                      options={null}
                      disabled={disabled}
                    />
                  ) : (
                    <>
                      {q.prompt}
                      <GapInput n={q.n} value={value} onChange={onChange} options={null} disabled={disabled} />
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
    <section className="space-y-2" data-testid={`ielts-group-${group.type}`}>
      <div className="text-body">
        <div className="font-semibold">
          {L('Questions', 'Câu')} {range}
        </div>
        {group.instructions && <p className="text-muted">{group.instructions}</p>}
        {limitText(group.wordLimit, vi) && (
          <p className="text-caption font-medium text-warning">{limitText(group.wordLimit, vi)}</p>
        )}
      </div>
      {body}
    </section>
  )
}

// Lưới trạng thái: số câu nào đã có đáp án
export function AnswerGrid({
  total,
  answers,
  onJump,
}: {
  total: number
  answers: Answers
  onJump?: (n: number) => void
}) {
  return (
    <div className="flex flex-wrap gap-1" aria-label="answered questions">
      {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onJump?.(n)}
          className={cx(
            'size-7 rounded-control text-caption font-medium',
            answers[String(n)]?.trim() ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
          )}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
