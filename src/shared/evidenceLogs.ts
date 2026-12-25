import { answer, type Evidence, type Draft } from './evidence'

type Data = Record<string, unknown>
function object(v: unknown): Data {
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return {}
    }
  }
  return typeof v === 'object' && v && !Array.isArray(v) ? (v as Data) : {}
}
const items = (v: unknown) => (Array.isArray(v) ? v.map(object) : [])
const ok = (v: unknown) => Number(v === 1 || v === true)
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export const logTables = [
  'review_logs',
  'istqb_attempts',
  'istqb_term_answers',
  'istqb_check_answers',
  'assessment_answers',
  'lesson_attempts',
  'listening_history',
] as const
export type LogTable = (typeof logTables)[number]

// Chỉ lấy mã, điểm và kết quả. Không trải nguyên dòng hay chi tiết bài thi.
function attempts(d: Data, x: Data): Draft[] {
  const ref = str(d.content_ref)
  switch (d.module) {
    case 'code-cert': {
      if (ref.startsWith('lesson:'))
        return [answer('ocp-lesson', 'ocp', 'read', ref, 'ocp:' + ref.slice(7), null, 'self', 'code')]
      const results = ref.startsWith('q:') ? { [ref.slice(2)]: x.correct } : object(x.results)
      return Object.entries(results).map(([qid, correct]) =>
        answer(
          'ocp',
          'ocp',
          'choose',
          qid,
          'ocp:' + (str(x.area) || qid.replace(/-\d+$/, '')),
          ok(correct),
          'answer',
          'code',
        ),
      )
    }
    case 'code-placement':
      // known có cả kiến thức suy ra từ đồ thị, chỉ lấy câu đã hỏi.
      return Object.entries(object(x.answers)).map(([concept, correct]) =>
        answer('java-placement', 'java', 'choose', concept, 'java:' + concept, ok(correct), 'answer', 'code'),
      )
    case 'ielts': {
      const r = object(x.result),
        skill = str(r.skill)
      if (skill === 'writing' || skill === 'speaking') {
        const tasks = skill === 'writing' ? items(r.writing) : [r]
        return tasks.map((t) => ({
          ...answer(
            'ielts',
            skill,
            skill === 'writing' ? 'write' : 'speak',
            ref + ':' + str(t.task),
            'ielts:' + skill + ':' + str(t.task),
            null,
            'ai',
          ),
          score: Number(t.band),
        }))
      }
      return items(r.review).map((q) =>
        answer(
          'ielts',
          skill,
          skill === 'listening' ? 'listen' : 'read',
          ref + ':' + Number(q.n),
          'ielts:' + skill,
          ok(q.correct),
        ),
      )
    }
    case 'speaking': {
      if (x.kind !== 'pronunciation') return []
      const words = items(x.words)
      if (!words.length)
        return [
          answer(
            'pronunciation',
            'speaking',
            x.type === 'theory' ? 'read' : 'speak',
            ref,
            'pronunciation:' + ref,
            null,
            'self',
          ),
        ]
      return words.map((w, i) =>
        answer(
          'pronunciation',
          'speaking',
          'speak',
          ref + ':' + i,
          'pronunciation:' + ref,
          Number(w.score),
          w.method === 'ai' ? 'ai' : 'self',
        ),
      )
    }
    case 'voa':
      return [answer('voa', 'listening', 'listen', ref, 'voa:' + ref, null, 'self')]
    default:
      return []
  }
}

function listening(d: Data, x: Data): Draft[] {
  const mode = str(d.mode),
    shadow = mode === 'shadow'
  const ref = str(d.track_id) + ':' + mode
  const lines = items(x.lines)
  const answered = lines.filter((l) => l.attempts !== 0 || l.revealed === true)
  const draft = (score: number, i: number, revealed = false, measured = false) =>
    answer(
      'listening',
      shadow ? 'speaking' : 'listening',
      shadow ? 'speak' : 'listen',
      ref + ':' + i,
      'listening:' + mode,
      score,
      shadow
        ? measured
          ? 'measurement'
          : 'self'
        : revealed
          ? 'self'
          : mode === 'gist' && ref.startsWith('ai-')
            ? 'ai'
            : 'answer',
    )
  return lines.length
    ? answered.map((l) => draft(Number(l.accuracy), Number(l.line), l.revealed === true, l.measured === true))
    : [draft(Number(d.accuracy), -1)]
}

export function logEvidence(tbl: LogTable, key: string, d: Data): Evidence[] {
  const at = str(d.created_at ?? d.reviewed_at ?? d.submitted_at)
  if (!Number.isFinite(Date.parse(at))) return []
  const event = (draft: Draft, index = 0, novel = ok(d.novel) === 1): Evidence => ({
    ...draft,
    at,
    id: tbl + ':' + key + ':' + index,
    novel,
  })
  switch (tbl) {
    case 'review_logs': {
      const ref = str(d.word_key)
      return ref
        ? [
            event(
              answer('review', 'vocabulary', 'review', ref, 'word:' + ref, Number(d.rating) === 1 ? 0 : 1, 'self'),
              0,
              d.state_before === 'new',
            ),
          ]
        : []
    }
    case 'istqb_attempts':
      if (d.status !== 'submitted') return []
      return items(object(d.data).items).flatMap((q, i) => {
        const a = q.correct,
          b = q.given
        if (!Array.isArray(a) || !Array.isArray(b) || !str(q.qid)) return []
        const correct = b.length > 0 && a.length === b.length && b.every((s) => a.includes(s))
        return [
          event(
            answer(
              'istqb',
              'istqb',
              'choose',
              str(q.qid),
              'lo:' + str(q.lo),
              Number(correct),
              q.source === 'ai-generated' ? 'ai' : 'answer',
              'istqb',
            ),
            i,
            q.seenBefore === 0,
          ),
        ]
      })
    case 'istqb_term_answers':
      return [
        event(
          answer(
            'term',
            'istqb',
            'choose',
            str(d.slug) + ':' + str(d.direction),
            'term:' + str(d.slug),
            ok(d.correct),
            'answer',
            'istqb',
          ),
        ),
      ]
    case 'istqb_check_answers':
      return [
        event(answer('check', 'istqb', 'choose', str(d.report_key), 'lo:' + str(d.lo), ok(d.correct), 'ai', 'istqb')),
      ]
    case 'assessment_answers': {
      const skill = str(d.skill)
      if (skill === 'writing' || skill === 'speaking') return []
      return [
        event(
          answer(
            'placement',
            skill,
            skill === 'listening' ? 'listen' : skill === 'reading' ? 'read' : 'choose',
            str(d.item_id),
            'placement:' + skill + ':' + str(d.cefr),
            ok(d.correct),
          ),
        ),
      ]
    }
    case 'listening_history':
    case 'lesson_attempts': {
      const x = object(d.details)
      const drafts = tbl === 'listening_history' ? listening(d, x) : attempts(d, x)
      return drafts.map((draft, i) => event(draft, i, Array.isArray(x.novel) && x.novel[i] === true))
    }
  }
}

// Lưu cờ ngay lúc nộp. Nhật ký cũ thiếu cờ không dùng để xác nhận câu mới.
export function markNovel(
  tbl: 'lesson_attempts' | 'listening_history',
  module: string,
  ref: string,
  details: Data,
  seen: Set<string>,
) {
  const drafts =
    tbl === 'listening_history'
      ? listening({ mode: module, track_id: ref }, details)
      : attempts({ module, content_ref: ref }, details)
  if (!drafts.length) return details
  const novel = drafts.map((d) => {
    const key = d.source + ':' + d.ref
    const first = !seen.has(key)
    seen.add(key)
    return first
  })
  return { ...details, novel }
}

export function fromRow(d: Data): Evidence {
  const { id, at, mode, skill, method, source, ref, target, outcome, score, basis, novel, mistake, baseline } = d
  return {
    id,
    at,
    mode,
    skill,
    method,
    source,
    ref,
    target,
    outcome,
    score,
    basis,
    novel: !!ok(novel),
    mistake,
    baseline,
  } as Evidence
}
