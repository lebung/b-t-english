// Phòng nghe trên điện thoại: thư viện, lần làm (listening_history), nộp stage như ListeningService của desktop.
// Bài nghe AI: desktop lưu trong generated_content (bảng không đồng bộ) nên điện thoại lưu bài AI ở bộ nhớ máy.
// File nội dung ~80 KB: chỉ các màn nghe (tải lười) import file này
import listeningJson from '@content/listening.json'
import { compareWords, countWords } from '@core/text'
import { CEFR_LEVELS, ListeningTrackSchema, type Cefr, type ListeningTrack } from '@shared/content'
import { jsonCol, newKey } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import type { KV } from '../supabase'
import { favoriteRefs, recordRows, skillLevel, skillProgressRows } from './common'
import { estimateSeconds } from './dictation'

export const LISTENING_MODES = ['gist', 'dictation', 'gap', 'shadow'] as const
export type ListeningMode = (typeof LISTENING_MODES)[number]
export type TrackSource = 'builtin' | 'ai'

export const MODE_LABEL: Record<ListeningMode, string> = {
  gist: 'Ý chính',
  dictation: 'Chép chính tả',
  gap: 'Điền từ',
  shadow: 'Nói đuổi',
}

export const ACCENT_LABEL: Record<ListeningTrack['accent'], { short: string; vi: string }> = {
  'en-US': { short: 'US', vi: 'Giọng Mỹ' },
  'en-GB': { short: 'UK', vi: 'Giọng Anh' },
  'en-AU': { short: 'AU', vi: 'Giọng Úc' },
}

export const KIND_LABEL: Record<ListeningTrack['kind'], string> = {
  dialogue: 'Hội thoại',
  monologue: 'Độc thoại',
  announcement: 'Thông báo',
}

export interface StoredTrack {
  track: ListeningTrack
  source: TrackSource
  createdAt: string | null
}

export interface TrackSummary {
  id: string
  title: string
  cefr: Cefr
  topic: string
  accent: ListeningTrack['accent']
  kind: ListeningTrack['kind']
  lineCount: number
  wordCount: number
  estSeconds: number
  source: TrackSource
  favorite: boolean
  attempts: number
  bestAccuracy: number | null
  modesDone: ListeningMode[]
  lastAt: string | null
}

export interface ListeningAttempt {
  key: string
  trackId: string
  mode: ListeningMode
  correct: number
  total: number
  accuracy: number | null
  speed: number
  createdAt: string
}

// Bài có sẵn (đã kiểm tra schema)
let builtinCache: ListeningTrack[] | null = null
export function builtinTracks(): ListeningTrack[] {
  if (!builtinCache)
    builtinCache = (listeningJson as unknown[]).flatMap((t) => {
      const p = ListeningTrackSchema.safeParse(t)
      return p.success ? [p.data] : []
    })
  return builtinCache
}

// ——— Bài AI lưu trên máy ———
export const aiTracksKey = (userId: string) => `lq.listening.ai.${userId}`

export function loadAiTracks(kv: KV, userId: string): StoredTrack[] {
  const raw = jsonCol<unknown[]>(kv.get(aiTracksKey(userId)), [])
  if (!Array.isArray(raw)) return []
  return raw.flatMap((x) => {
    const o = x as { track?: unknown; createdAt?: unknown }
    const p = ListeningTrackSchema.safeParse(o?.track)
    return p.success
      ? [{ track: p.data, source: 'ai' as const, createdAt: typeof o.createdAt === 'string' ? o.createdAt : null }]
      : []
  })
}

export function saveAiTrack(kv: KV, userId: string, track: ListeningTrack, now: Date): StoredTrack[] {
  const list = loadAiTracks(kv, userId).filter((t) => t.track.id !== track.id)
  const next = [{ track, source: 'ai' as const, createdAt: now.toISOString() }, ...list].slice(0, 50)
  kv.set(aiTracksKey(userId), JSON.stringify(next.map((t) => ({ track: t.track, createdAt: t.createdAt }))))
  return next
}

export function deleteAiTrack(kv: KV, userId: string, id: string): StoredTrack[] {
  const next = loadAiTracks(kv, userId).filter((t) => t.track.id !== id)
  kv.set(aiTracksKey(userId), JSON.stringify(next.map((t) => ({ track: t.track, createdAt: t.createdAt }))))
  return next
}

// ——— Lịch sử ———
const toMode = (m: unknown): ListeningMode =>
  (LISTENING_MODES as readonly unknown[]).includes(m) ? (m as ListeningMode) : 'gist'

export function listeningHistory(cache: SyncCache | null, trackId?: string): ListeningAttempt[] {
  const out: ListeningAttempt[] = []
  for (const [key, r] of Object.entries(cache?.rows.listening_history ?? {})) {
    if (r.deleted) continue
    const d = r.data
    if (trackId && d.track_id !== trackId) continue
    const acc = d.accuracy == null || d.accuracy === '' ? null : Number(d.accuracy)
    out.push({
      key,
      trackId: String(d.track_id ?? ''),
      mode: toMode(d.mode),
      correct: Number(d.correct) || 0,
      total: Number(d.total) || 0,
      accuracy: acc !== null && Number.isFinite(acc) ? acc : null,
      speed: Number(d.speed) || 1,
      createdAt: String(d.created_at ?? ''),
    })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

const CEFR_ORDER: readonly Cefr[] = CEFR_LEVELS

// Tóm tắt một bài kèm thống kê làm bài
export function summarize(t: StoredTrack, history: ListeningAttempt[], favorites: Set<string>): TrackSummary {
  const mine = history.filter((h) => h.trackId === t.track.id)
  const words = t.track.lines.reduce((n, l) => n + countWords(l.text), 0)
  const best = mine.reduce<number | null>(
    (m, h) => (h.accuracy === null ? m : m === null ? h.accuracy : Math.max(m, h.accuracy)),
    null,
  )
  return {
    id: t.track.id,
    title: t.track.title,
    cefr: t.track.cefr,
    topic: t.track.topic,
    accent: t.track.accent,
    kind: t.track.kind,
    lineCount: t.track.lines.length,
    wordCount: words,
    estSeconds: estimateSeconds(words, t.track.lines.length),
    source: t.source,
    favorite: favorites.has(t.track.id),
    attempts: mine.length,
    bestAccuracy: best,
    modesDone: [...new Set(mine.map((h) => h.mode))],
    lastAt: mine[0]?.createdAt ?? null,
  }
}

// Thư viện: bài có sẵn trước (theo CEFR rồi tên), bài AI sau
export function trackLibrary(cache: SyncCache | null, ai: StoredTrack[]): TrackSummary[] {
  const history = listeningHistory(cache)
  const favs = favoriteRefs(cache, 'listening')
  const all: StoredTrack[] = [
    ...builtinTracks().map((track) => ({ track, source: 'builtin' as const, createdAt: null })),
    ...ai,
  ]
  return all
    .map((t) => summarize(t, history, favs))
    .sort((a, b) =>
      a.source !== b.source
        ? a.source === 'builtin'
          ? -1
          : 1
        : CEFR_ORDER.indexOf(a.cefr) - CEFR_ORDER.indexOf(b.cefr) || a.title.localeCompare(b.title),
    )
}

export function findTrack(id: string, ai: StoredTrack[]): StoredTrack | null {
  const b = builtinTracks().find((t) => t.id === id)
  if (b) return { track: b, source: 'builtin', createdAt: null }
  return ai.find((t) => t.track.id === id) ?? null
}

// Chặng nên làm tiếp theo những gì đã làm
export function firstStage(modesDone: ListeningMode[]): 'gist' | 'dictation' | 'shadow' {
  if (!modesDone.includes('gist')) return 'gist'
  return modesDone.some((m) => m === 'dictation' || m === 'gap') ? 'shadow' : 'dictation'
}

// ——— Nộp một stage ———
const MODE_FACTOR: Record<ListeningMode, number> = { gist: 2, dictation: 4, gap: 2.5, shadow: 3 }

export interface SubmitInput {
  runId?: string
  mode: ListeningMode
  correct: number
  total: number
  speed: number
  durationSec?: number
  lines?: { line: number; accuracy: number; attempts: number; revealed?: boolean }[]
}

export interface SubmitResult {
  rows: PushRow[]
  attempt: ListeningAttempt
  xp: number
  minutes: number
  skill: { cefr: Cefr; score: number }
}

// Như ListeningService.submit: listening_history, listening_done (XP theo độ chính xác), tiến độ kỹ năng nghe
export function submitRows(
  cache: SyncCache | null,
  track: ListeningTrack,
  input: SubmitInput,
  now: Date,
  uuid: () => string = newKey,
): SubmitResult {
  const total = Math.max(1, Math.round(input.total))
  const correct = Math.max(0, Math.min(total, Math.round(input.correct)))
  const speed = Math.min(1.5, Math.max(0.5, input.speed || 1))
  const accuracy = Math.round((correct / total) * 1000) / 1000
  const words = track.lines.reduce((n, l) => n + countWords(l.text), 0)
  const audioSec = estimateSeconds(words, track.lines.length, speed)
  const expectedSec = audioSec * MODE_FACTOR[input.mode]
  const dur = input.durationSec !== undefined ? Math.min(7200, Math.max(0, input.durationSec)) : undefined
  const measured = dur && dur > 5 ? dur : expectedSec
  const seconds = Math.min(Math.max(measured, audioSec * 0.8), expectedSec * 3, 45 * 60)
  const minutes = Math.max(0.5, Math.round((seconds / 60) * 10) / 10)
  const nowIso = now.toISOString()
  const key = input.runId ? 'web:' + input.runId : uuid()
  const history: PushRow = {
    tbl: 'listening_history',
    row_key: key,
    data: {
      track_id: track.id,
      mode: input.mode,
      correct,
      total,
      accuracy,
      speed,
      details: JSON.stringify({ durationSec: dur ?? null, lines: input.lines ?? [] }),
      created_at: nowIso,
    },
    deleted: false,
    client_updated_at: nowIso,
  }
  const rec = recordRows(
    {
      type: 'listening_done',
      module: 'listening',
      skill: 'listening',
      minutes,
      score: accuracy,
      ref: track.id,
      title: `${track.title} · ${input.mode}`,
    },
    now,
    uuid,
  )
  // Tiến độ kỹ năng: chặng và bài khó hơn trình độ người học tính nhiều hơn
  const learner = skillLevel(cache, 'listening').cefr
  const stretch = CEFR_ORDER.indexOf(track.cefr) - CEFR_ORDER.indexOf(learner)
  const modeWeight = input.mode === 'dictation' ? 1.2 : input.mode === 'gist' ? 1 : 0.8
  const delta = Math.min(
    3,
    Math.max(0.5, (0.5 + accuracy * 2) * modeWeight * (stretch < 0 ? 0.6 : stretch > 0 ? 1.2 : 1)),
  )
  const skillRows = skillProgressRows(cache, 'listening', Math.round(delta * 10) / 10, now)
  const sk = skillRows[0]?.data
  return {
    rows: [history, ...rec.rows, ...skillRows],
    attempt: { key, trackId: track.id, mode: input.mode, correct, total, accuracy, speed, createdAt: nowIso },
    xp: rec.xp,
    minutes,
    skill: { cefr: (sk?.cefr as Cefr) ?? learner, score: Number(sk?.score) || 0 },
  }
}

// Ý tưởng chủ đề khi tạo bài bằng AI
export const TOPIC_IDEAS = [
  'daily routine',
  'shopping',
  'travel plans',
  'job interview',
  'technology',
  'environment',
  'health',
  'university life',
  'food & cooking',
  'city life',
]

// ——— Chấm theo chặng (như các stage của desktop) ———

// Trạng thái một dòng ở chặng chép chính tả / điền từ
export interface LineState {
  attempts: number
  done: boolean
  revealed: boolean
  accepted: boolean
  accuracy: number
  /** Điền từ: số ô đúng và tổng số ô của dòng. */
  correct: number
  total: number
}

export const freshLine = (): LineState => ({
  attempts: 0,
  done: false,
  revealed: false,
  accepted: false,
  accuracy: 0,
  correct: 0,
  total: 0,
})

// Điểm nộp của chặng chép: chép cả câu tính số câu đúng không xem đáp án; điền từ tính số ô đúng
export function dictationScore(variant: 'dictation' | 'gap', lines: LineState[]) {
  const correct =
    variant === 'gap' ? lines.reduce((s, l) => s + l.correct, 0) : lines.filter((l) => l.accepted && !l.revealed).length
  const total = variant === 'gap' ? lines.reduce((s, l) => s + l.total, 0) : lines.length
  return {
    correct,
    total: Math.max(1, total),
    lines: lines.map((l, i) => ({ line: i, accuracy: l.accuracy, attempts: l.attempts, revealed: l.revealed })),
  }
}

export const SHADOW_PASS = 0.7

export interface ShadowScore {
  score: number | null
  transcript: string | null
  missing: string[]
  /** Người học tự đánh giá “giống câu mẫu” khi không chấm tự động được. */
  self: boolean
  url: string
}

// Chấm một lần nói đuổi: tỉ lệ từ khớp giữa câu mẫu và lời nhận dạng
export function scoreShadow(target: string, transcript: string): { score: number; missing: string[] } {
  const c = compareWords(target, transcript)
  return { score: c.accuracy, missing: c.missing }
}

export const shadowPassed = (s: ShadowScore | undefined) => !!s && (s.self || (s.score ?? 0) >= SHADOW_PASS)

// Điểm nộp của chặng nói đuổi
export function shadowScoreInput(scores: Record<number, ShadowScore>, lineCount: number) {
  const idx = Array.from({ length: lineCount }, (_, i) => i)
  return {
    correct: idx.filter((i) => shadowPassed(scores[i])).length,
    total: Math.max(1, lineCount),
    lines: idx.map((i) => ({
      line: i,
      accuracy: scores[i]?.self ? 1 : (scores[i]?.score ?? 0),
      attempts: scores[i] ? 1 : 0,
      measured: !scores[i]?.self && scores[i]?.score != null,
    })),
  }
}
