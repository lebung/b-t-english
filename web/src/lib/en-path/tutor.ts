import { answer, mistakeReset, patternId, patternKey } from '@shared/evidence'
import { evidenceRows, mistakeCounts, withMistakes } from '../evidence'
// Hội thoại gia sư đồng bộ với desktop: tutor_conversations, tutor_messages (mang conversation_key), learner_mistakes
// Cột theo bảng SQLite của desktop; sửa lỗi/từ mới của tin trên điện thoại đi kèm dòng (desktop bỏ cột lạ)
import { localDateKey } from '@core/dates'
import { XP_RULES } from '@core/game'
import { newCard } from '@core/srs'
import { activityRows, jsonCol, newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import type { ChatMessage, Correction, NewWord, TutorResponse } from '../tutor'
import { DEFAULT_MODE, isMode, type TutorStyle } from './tutorModes'

export const DEFAULT_TITLE = 'New conversation'
/** Trần XP mỗi ngày từ chat gia sư (như desktop). */
export const TUTOR_DAILY_XP_CAP = 20

export interface TutorConv {
  key: string
  mode: TutorStyle
  title: string
  createdAt: string
  updatedAt: string
  messageCount: number
  lastMessage: string
}

export interface TutorMsg {
  key: string
  conversationKey: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  /** Id cục bộ của desktop (để giữ đúng thứ tự khi trùng giờ). */
  localId: number
  corrections: Correction[]
  newWords: NewWord[]
  tips: string[]
}

export interface Mistake {
  key: string
  category: string
  pattern: string
  example: string
  correction: string
  count: number
  lastSeenAt: string
}

const text = (v: unknown, fallback = '') => (v == null ? fallback : String(v))

// Gọn khoảng trắng và cắt chuỗi quá dài kèm dấu …
export function clip(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, Math.max(0, max - 1)).trimEnd()}…`
}

// Các dòng còn sống của một bảng
function live(cache: SyncCache | null, tbl: string): [string, Record<string, unknown>][] {
  return Object.entries(cache?.rows[tbl] ?? {})
    .filter(([, r]) => !r.deleted)
    .map(([k, r]) => [k, r.data])
}

// Tin nhắn trong cache, nhóm theo hội thoại, cũ trước (cùng giờ thì lượt người học trước)
export function messagesByConversation(cache: SyncCache | null): Map<string, TutorMsg[]> {
  const out = new Map<string, TutorMsg[]>()
  for (const [key, d] of live(cache, 'tutor_messages')) {
    const conv = text(d.conversation_key)
    const role = d.role === 'assistant' ? 'assistant' : d.role === 'user' ? 'user' : null
    if (!conv || !role) continue
    const m: TutorMsg = {
      key,
      conversationKey: conv,
      role,
      content: text(d.content),
      createdAt: text(d.created_at),
      localId: Number(d.id) || 0,
      corrections: jsonCol<Correction[]>(d.corrections, []).filter((c) => c && typeof c.corrected === 'string'),
      newWords: jsonCol<NewWord[]>(d.new_words, []).filter((w) => w && typeof w.word === 'string'),
      tips: jsonCol<string[]>(d.tips, []).filter((t) => typeof t === 'string'),
    }
    const list = out.get(conv) ?? []
    list.push(m)
    out.set(conv, list)
  }
  for (const list of out.values()) list.sort(compareMessages)
  return out
}

// Thứ tự tin: thời gian, rồi lượt người học trước lượt gia sư, rồi id cục bộ
export function compareMessages(a: TutorMsg, b: TutorMsg): number {
  return (
    a.createdAt.localeCompare(b.createdAt) ||
    (a.role === b.role ? 0 : a.role === 'user' ? -1 : 1) ||
    a.localId - b.localId ||
    a.key.localeCompare(b.key)
  )
}

// Danh sách hội thoại, mới cập nhật trước; query tìm theo tiêu đề hoặc nội dung tin
export function conversations(cache: SyncCache | null, query = ''): TutorConv[] {
  const msgs = messagesByConversation(cache)
  const q = query.trim().toLowerCase()
  const out: TutorConv[] = []
  for (const [key, d] of live(cache, 'tutor_conversations')) {
    const list = msgs.get(key) ?? []
    const title = text(d.title, DEFAULT_TITLE) || DEFAULT_TITLE
    if (q && !title.toLowerCase().includes(q) && !list.some((m) => m.content.toLowerCase().includes(q))) continue
    out.push({
      key,
      mode: isMode(d.mode) ? d.mode : DEFAULT_MODE,
      title,
      createdAt: text(d.created_at),
      updatedAt: text(d.updated_at) || text(d.created_at),
      messageCount: list.length,
      lastMessage: clip(list.at(-1)?.content ?? '', 120),
    })
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.key.localeCompare(a.key))
}

// Tạo hội thoại mới
export function newConversationRows(
  mode: TutorStyle,
  now: Date,
  title = '',
  key: string = newKey(),
): { key: string; rows: PushRow[] } {
  const at = now.toISOString()
  return {
    key,
    rows: [
      rowOf(
        'tutor_conversations',
        key,
        { mode, title: clip(title, 80) || DEFAULT_TITLE, created_at: at, updated_at: at },
        now,
      ),
    ],
  }
}

// Sửa một hội thoại (đổi tên, đổi chế độ), giữ nguyên cột khác của dòng
export function updateConversationRow(
  cache: SyncCache | null,
  key: string,
  patch: { title?: string; mode?: TutorStyle; updated_at?: string },
  now: Date,
): PushRow[] {
  const cur = cache?.rows.tutor_conversations?.[key]
  if (!cur || cur.deleted) return []
  const data = { ...cur.data }
  if (patch.title !== undefined) data.title = clip(patch.title, 80) || DEFAULT_TITLE
  if (patch.mode) data.mode = patch.mode
  if (patch.updated_at) data.updated_at = patch.updated_at
  return [rowOf('tutor_conversations', key, data, now)]
}

// Xóa hội thoại cùng mọi tin nhắn của nó
export function deleteConversationRows(cache: SyncCache | null, key: string, now: Date): PushRow[] {
  const cur = cache?.rows.tutor_conversations?.[key]
  const rows: PushRow[] = []
  if (cur && !cur.deleted) rows.push(rowOf('tutor_conversations', key, cur.data, now, true))
  for (const m of messagesByConversation(cache).get(key) ?? []) {
    const r = cache?.rows.tutor_messages?.[m.key]
    if (r) rows.push(rowOf('tutor_messages', m.key, r.data, now, true))
  }
  return rows
}

// Khóa lỗi như desktop (learner.recordMistake)
export { patternKey as mistakeKey } from '@shared/evidence'

const CATEGORIES = ['grammar', 'vocabulary', 'spelling', 'word-choice', 'punctuation', 'pronunciation', 'style']
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim()

// Bỏ sửa lỗi rỗng, không đổi hoặc trùng; tối đa 6 (như desktop cleanCorrections)
export function cleanCorrections(raw: Correction[]): (Correction & { category: string; pattern: string })[] {
  const seen = new Set<string>()
  const out: (Correction & { category: string; pattern: string })[] = []
  for (const c of raw) {
    const original = c.original.trim()
    const corrected = c.corrected.trim()
    if (!corrected || original === corrected) continue
    const k = `${norm(original)}→${norm(corrected)}`
    if (seen.has(k)) continue
    seen.add(k)
    const category = CATEGORIES.includes(c.category ?? '') ? (c.category as string) : 'grammar'
    out.push({
      original: original.slice(0, 300),
      corrected: corrected.slice(0, 300),
      explanation: c.explanation.trim().slice(0, 600),
      category,
      pattern: (c.pattern?.trim() || (original ? `${original} → ${corrected}` : corrected)).slice(0, 120),
    })
    if (out.length >= 6) break
  }
  return out
}

export function tutorXpToday(cache: SyncCache | null, now: Date): number {
  const today = localDateKey(now)
  return live(cache, 'xp_events')
    .filter(([, d]) => d.date === today && d.source === 'tutor_message')
    .reduce((s, [, d]) => s + (Number(d.amount) || 0), 0)
}

// Một lượt chat thành các dòng: tin người học, tin gia sư, hội thoại, lỗi hay gặp, XP/hoạt động
export function sendRows(
  cache: SyncCache | null,
  input: { conversationKey: string; message: string; reply: TutorResponse; viaVoice?: boolean },
  now: Date,
  uuid: () => string = newKey,
): PushRow[] {
  const at = now.toISOString()
  const conv = cache?.rows.tutor_conversations?.[input.conversationKey]
  const convData = conv && !conv.deleted ? conv.data : null
  const message = input.message.trim()
  const corrections = cleanCorrections(input.reply.corrections)
  const newWords = input.reply.newWords.slice(0, 4)
  const curTitle = text(convData?.title, DEFAULT_TITLE) || DEFAULT_TITLE
  const title = curTitle === DEFAULT_TITLE ? clip(message, 48) : curTitle
  const rows: PushRow[] = [
    rowOf(
      'tutor_messages',
      uuid(),
      {
        conversation_key: input.conversationKey,
        role: 'user',
        content: message,
        created_at: at,
        corrections: JSON.stringify(corrections),
      },
      now,
    ),
    rowOf(
      'tutor_messages',
      uuid(),
      {
        conversation_key: input.conversationKey,
        role: 'assistant',
        content: input.reply.reply.trim(),
        created_at: at,
        new_words: JSON.stringify(newWords),
        tips: JSON.stringify(input.reply.pronunciationTips ?? []),
      },
      now,
    ),
    rowOf(
      'tutor_conversations',
      input.conversationKey,
      {
        mode: DEFAULT_MODE,
        created_at: at,
        ...(convData ?? {}),
        title,
        updated_at: at,
      },
      now,
    ),
  ]
  if (!corrections.length)
    rows.push(
      ...evidenceRows(
        cache,
        [
          answer(
            'tutor',
            input.viaVoice ? 'speaking' : 'writing',
            input.viaVoice ? 'speak' : 'write',
            rows[0]!.row_key,
            input.viaVoice ? 'tutor:speaking' : 'tutor:writing',
            null,
            'ai',
          ),
        ],
        now,
        rows[0]!.row_key,
      ),
    )
  rows.push(
    ...withMistakes(
      cache,
      corrections.map((c) => ({
        ...c,
        example: c.original,
        correction: c.corrected,
        draft: answer(
          'tutor',
          input.viaVoice ? 'speaking' : 'writing',
          input.viaVoice ? 'speak' : 'write',
          rows[0]!.row_key,
          patternId(patternKey(c.category, c.pattern)),
          0,
          'ai',
        ),
      })),
      now,
      rows[0]!.row_key,
    ),
  )
  const xp = Math.max(0, Math.min(XP_RULES.tutor_message, TUTOR_DAILY_XP_CAP - tutorXpToday(cache, now)))
  rows.push(
    ...activityRows(
      {
        module: 'tutor',
        action: 'tutor_message',
        title,
        ref: `tutor:${input.conversationKey}`,
        skill: input.viaVoice ? 'speaking' : 'writing',
        minutes: 1,
        xp,
      },
      now,
      uuid,
    ),
  )
  return rows
}

// Lỗi hay gặp: nhiều lần nhất trước, cùng số lần thì mới hơn trước
export function mistakes(cache: SyncCache | null): Mistake[] {
  const countOf = mistakeCounts(cache)
  return live(cache, 'learner_mistakes')
    .map(([key, d]): Mistake => ({
      key,
      category: text(d.category, 'grammar'),
      pattern: text(d.pattern),
      example: text(d.example),
      correction: text(d.correction),
      count: countOf(key, Number(d.count) || 1),
      lastSeenAt: text(d.last_seen_at),
    }))
    .filter((m) => m.pattern)
    .sort((a, b) => b.count - a.count || b.lastSeenAt.localeCompare(a.lastSeenAt))
}

// Xóa một lỗi khỏi bộ nhớ lỗi
export function deleteMistakeRows(cache: SyncCache | null, key: string, now: Date): PushRow[] {
  const cur = cache?.rows.learner_mistakes?.[key]
  return cur && !cur.deleted
    ? [rowOf('learner_mistakes', key, cur.data, now, true), ...evidenceRows(cache, [mistakeReset(key)], now)]
    : []
}

// Chuyển chat cũ (chỉ lưu trên máy) thành một hội thoại đồng bộ
export function importLocalChat(
  messages: ChatMessage[],
  now: Date,
  uuid: () => string = newKey,
): { key: string; rows: PushRow[] } | null {
  const valid = messages.filter((m) => m.content.trim())
  if (!valid.length) return null
  const first = valid[0]?.at || now.toISOString()
  const last = valid.at(-1)?.at || now.toISOString()
  const key = uuid()
  const rows: PushRow[] = [
    rowOf(
      'tutor_conversations',
      key,
      { mode: DEFAULT_MODE, title: 'Cuộc trò chuyện cũ trên điện thoại', created_at: first, updated_at: last },
      now,
    ),
  ]
  valid.forEach((m, i) => {
    // Giữ thứ tự khi tin cũ thiếu giờ: cộng thêm i mili giây
    const at = m.at && !Number.isNaN(Date.parse(m.at)) ? m.at : new Date(now.getTime() + i).toISOString()
    rows.push(
      rowOf(
        'tutor_messages',
        uuid(),
        {
          conversation_key: key,
          role: m.role,
          content: m.content.slice(0, 4000),
          created_at: at,
          ...(m.corrections?.length ? { corrections: JSON.stringify(m.corrections) } : {}),
          ...(m.newWords?.length ? { new_words: JSON.stringify(m.newWords) } : {}),
        },
        now,
      ),
    )
  })
  return { key, rows }
}

// Khóa từ vựng như desktop (vocabHub.wordKey)
export const wordKey = (w: string) => w.trim().toLowerCase().replace(/\s+/g, ' ')

// Lưu từ mới vào sổ từ: dòng vocabulary + lịch ôn mới + XP word_saved; từ đã có thì bỏ qua
export function saveWordRows(
  cache: SyncCache | null,
  w: NewWord,
  sourceRef: string,
  now: Date,
  uuid: () => string = newKey,
): PushRow[] {
  const word = w.word.trim().slice(0, 80)
  const key = wordKey(word)
  if (!word) return []
  const existing = cache?.rows.vocabulary?.[key]
  if (existing && !existing.deleted) return []
  const at = now.toISOString()
  const card = newCard(now)
  return [
    rowOf(
      'vocabulary',
      key,
      {
        word,
        word_key: key,
        ipa: w.ipa ?? '',
        pos: '',
        meaning_vi: w.meaning ?? '',
        meaning_en: '',
        examples: JSON.stringify(w.example ? [w.example] : []),
        context: '',
        source_module: 'tutor',
        source_ref: sourceRef,
        collocations: '[]',
        idioms: '[]',
        phrasal_verbs: '[]',
        cefr: null,
        topic: '',
        notes: '',
        is_favorite: 0,
        created_at: at,
        updated_at: at,
      },
      now,
    ),
    rowOf(
      'review_schedules',
      key,
      {
        word_key: key,
        state: card.state,
        due_at: card.dueAt,
        stability: card.stability,
        difficulty: card.difficulty,
        reps: card.reps,
        lapses: card.lapses,
        scheduled_days: card.scheduledDays,
        last_review_at: card.lastReviewAt,
        learning_steps: card.learningSteps ?? 0,
      },
      now,
    ),
    ...activityRows(
      {
        module: 'tutor',
        action: 'word_saved',
        title: word,
        ref: key,
        skill: 'vocabulary',
        minutes: 1,
        xp: XP_RULES.word_saved,
      },
      now,
      uuid,
    ),
  ]
}

// Từ đã có trong sổ từ chưa
export const hasWord = (cache: SyncCache | null, word: string) => {
  const r = cache?.rows.vocabulary?.[wordKey(word)]
  return !!r && !r.deleted
}
