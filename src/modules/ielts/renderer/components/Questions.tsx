// Nhóm câu hỏi Listening/Reading dựng như đề giấy, không biết đáp án (nằm ở main)
import { Fragment, type ReactNode } from 'react'
import { Badge, Input, Select, cx } from '@/components/ui'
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

// Hướng dẫn giới hạn từ không lặp (PLAN 5.6, p-en-b-10): lời đề đã nói giới hạn thì chỉ thêm chip ngắn tiếng Việt;
// đề chưa nói thì in câu tiếng Anh một lần kèm chip
export function limitHint(
  limit: IeltsGroup['wordLimit'],
  instructions: string | null | undefined,
  vi: boolean,
): { sentence: string | null; chip: string | null } {
  if (!limit) return { sentence: null, chip: null }
  const said = /\b(?:ONE|TWO|THREE|FOUR|\d)\s+WORDS?\b|NO MORE THAN/i.test(instructions ?? '')
  const chip = vi
    ? `Tối đa ${limit.words} từ${limit.numbers ? ' + số' : ''}`
    : `Max ${limit.words} word${limit.words > 1 ? 's' : ''}${limit.numbers ? ' + number' : ''}`
  return { sentence: said ? null : limitText(limit, false), chip }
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
      <Select
        inline
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(n, e.target.value)}
        data-testid={`ielts-answer-${n}`}
        aria-label={`Câu ${n}`}
        className="mx-1"
      >
        <option value="">{n} …</option>
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.key}
          </option>
        ))}
      </Select>
    )
  // Số câu và ô đi liền nhau, không rớt dòng giữa hai thứ
  return (
    <span className="mx-1 inline-flex items-center gap-1 whitespace-nowrap align-baseline">
      <span className="rounded-control bg-accent/15 px-1.5 text-caption font-semibold text-accent tabular-nums">
        {n}
      </span>
      <Input
        inline
        value={value}
        disabled={disabled}
        maxLength={80}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(n, e.target.value)}
        data-testid={`ielts-answer-${n}`}
        aria-label={`Câu ${n}`}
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
      <table className="w-full border-collapse text-body-read">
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
    <div className="rounded-control border border-line bg-surface-2 p-3 text-body-read">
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
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Câu ${q.n}`}>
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
            'rounded-control border px-2.5 py-1 text-left text-body-read transition',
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
  const limit = limitHint(group.wordLimit, group.instructions, vi)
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
      <div className="space-y-2 rounded-control border border-line p-3 text-body-read">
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
            <div key={q.n} className="text-body-read" data-testid={`ielts-q-${q.n}`}>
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
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">
            {L('Questions', 'Câu')} {range}
          </span>
          {limit.chip && (
            <Badge tone="warning" data-testid="ielts-limit">
              {limit.chip}
            </Badge>
          )}
        </div>
        {group.instructions && <p className="text-muted">{group.instructions}</p>}
        {limit.sentence && <p className="text-muted">{limit.sentence}</p>}
      </div>
      {body}
    </section>
  )
}

// Dải số câu của Part/bài đọc đang mở (thay hai hàng 40 ô ở đầu trang, d-en-productive-02): ô đã trả lời tô màu
// nhấn, câu đang làm có viền nhấn; bấm để tới câu
export function AnswerGrid({
  numbers,
  answers,
  current,
  onJump,
}: {
  numbers: number[]
  answers: Answers
  current?: number | null
  onJump?: (n: number) => void
}) {
  return (
    <div
      className="flex flex-wrap gap-1"
      role="group"
      aria-label="Các câu của phần này"
      data-testid="ielts-answer-grid"
    >
      {numbers.map((n) => {
        const done = !!answers[String(n)]?.trim()
        return (
          <button
            key={n}
            type="button"
            onClick={() => onJump?.(n)}
            aria-label={`Câu ${n}${done ? ', đã trả lời' : ', chưa trả lời'}`}
            aria-current={n === current ? 'step' : undefined}
            className={cx(
              'size-8 rounded-control border text-caption font-semibold tabular-nums transition-colors',
              n === current ? 'border-accent ring-2 ring-accent/40' : 'border-line hover:border-line-strong',
              done ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
            )}
          >
            {n}
          </button>
        )
      })}
    </div>
  )
}
