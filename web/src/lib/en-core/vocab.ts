// Kho từ trên điện thoại, cùng quy tắc VocabHub của desktop: khoá word_key, lưu trùng thì gộp, lịch FSRS đi kèm
// Dòng ghi ra khớp cột SQLite của vocabulary và review_schedules (natural key = word_key)
import { addDays, localDateKey } from '@core/dates'
import { FsrsScheduler, newCard, type CardMemory, type CardState } from '@core/srs'
import type { Cefr, DictionaryEntry, GlossaryEntry, ListeningTrack, ReadingPassage } from '@shared/content'
import dictionaryJson from '@content/dictionary.json'
import listeningJson from '@content/listening.json'
import readingJson from '@content/reading.json'
import type { PushRow, SyncCache } from '../sync'
import type { CefrPack, CefrWord } from './cefr'
import { activity, isCefr, n, newKey, norm, rowAt, rowsOf, s, strList, updateRow } from './common'

export const wordKey = (w: string) => w.trim().toLowerCase().replace(/\s+/g, ' ')

export type SourceModule = string

export interface ReviewInfo {
  state: CardState
  dueAt: string
  stability: number
  difficulty: number
  reps: number
  lapses: number
  lastReviewAt: string | null
  retrievability: number
  scheduledDays: number
}

export interface VocabItem {
  key: string
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  examples: string[]
  context: string
  sourceModule: SourceModule
  sourceRef: string
  collocations: string[]
  idioms: string[]
  phrasalVerbs: string[]
  cefr: Cefr | null
  topic: string
  notes: string
  isFavorite: boolean
  createdAt: string
  review: ReviewInfo
}

const scheduler = new FsrsScheduler()
const STATES: CardState[] = ['new', 'learning', 'review', 'relearning']

// Thẻ FSRS từ dòng review_schedules (thiếu thì là thẻ mới đến hạn ngay)
export function memoryOf(d: Record<string, unknown> | null, now: Date): CardMemory {
  if (!d || !s(d.due_at)) return newCard(now)
  return {
    state: STATES.includes(d.state as CardState) ? (d.state as CardState) : 'new',
    stability: n(d.stability),
    difficulty: n(d.difficulty),
    reps: n(d.reps),
    lapses: n(d.lapses),
    lastReviewAt: s(d.last_review_at) || null,
    dueAt: s(d.due_at),
    scheduledDays: n(d.scheduled_days),
    learningSteps: n(d.learning_steps),
  }
}

// Dòng vocabulary (+ lịch) thành VocabItem như VocabHub.toItem
export function toItem(
  key: string,
  d: Record<string, unknown>,
  sched: Record<string, unknown> | null,
  now: Date,
): VocabItem {
  const m = memoryOf(sched, now)
  return {
    key,
    word: s(d.word, key),
    ipa: s(d.ipa),
    pos: s(d.pos),
    meaningVi: s(d.meaning_vi),
    meaningEn: s(d.meaning_en),
    examples: strList(d.examples),
    context: s(d.context),
    sourceModule: s(d.source_module, 'manual'),
    sourceRef: s(d.source_ref),
    collocations: strList(d.collocations),
    idioms: strList(d.idioms),
    phrasalVerbs: strList(d.phrasal_verbs),
    cefr: isCefr(d.cefr) ? d.cefr : null,
    topic: s(d.topic),
    notes: s(d.notes),
    isFavorite: n(d.is_favorite) === 1 || d.is_favorite === true,
    createdAt: s(d.created_at),
    review: {
      state: m.state,
      dueAt: m.dueAt,
      stability: m.stability,
      difficulty: m.difficulty,
      reps: m.reps,
      lapses: m.lapses,
      lastReviewAt: m.lastReviewAt,
      retrievability: Math.round(scheduler.currentRetrievability(m, now) * 1000) / 1000,
      scheduledDays: m.scheduledDays,
    },
  }
}

// Toàn bộ kho từ ghép lịch ôn
export function vocabItems(cache: SyncCache | null, now: Date): VocabItem[] {
  const schedules = new Map<string, Record<string, unknown>>()
  for (const [key, d] of rowsOf(cache, 'review_schedules')) schedules.set(s(d.word_key) || key, d)
  return rowsOf(cache, 'vocabulary')
    .filter(([, d]) => s(d.word))
    .map(([key, d]) => {
      const k = s(d.word_key) || key
      return toItem(key, d, schedules.get(k) ?? null, now)
    })
}

export function getItem(cache: SyncCache | null, key: string, now: Date): VocabItem | null {
  const v = rowAt(cache, 'vocabulary', key)
  if (!v) return null
  return toItem(key, v.data, rowAt(cache, 'review_schedules', key)?.data ?? null, now)
}

export const savedKeys = (cache: SyncCache | null) => new Set(rowsOf(cache, 'vocabulary').map(([k]) => k))

export type StateFilter = '' | 'new' | 'learning' | 'review' | 'relearning' | 'difficult' | 'due' | 'favorite'
export type Sort = 'recent' | 'alpha' | 'due' | 'difficulty'

export interface VocabFilter {
  query?: string
  topic?: string
  sourceModule?: string
  state?: StateFilter
  cefr?: Cefr | ''
  sort?: Sort
}

// Lọc và sắp như VocabHub.list
export function filterVocab(items: VocabItem[], f: VocabFilter, now: Date): VocabItem[] {
  const q = f.query?.trim().toLowerCase() ?? ''
  const t = now.toISOString()
  const out = items.filter((v) => {
    if (
      q &&
      !(wordKey(v.word).includes(q) || v.meaningVi.toLowerCase().includes(q) || v.meaningEn.toLowerCase().includes(q))
    )
      return false
    if (f.topic && v.topic !== f.topic) return false
    if (f.sourceModule && v.sourceModule !== f.sourceModule) return false
    if (f.cefr && v.cefr !== f.cefr) return false
    switch (f.state) {
      case 'new':
      case 'learning':
      case 'review':
      case 'relearning':
        return v.review.state === f.state
      case 'difficult':
        return v.review.lapses >= 2 || v.review.difficulty >= 7
      case 'due':
        return v.review.dueAt <= t
      case 'favorite':
        return v.isFavorite
      default:
        return true
    }
  })
  const sort = f.sort ?? 'recent'
  return out.sort((a, b) =>
    sort === 'alpha'
      ? wordKey(a.word).localeCompare(wordKey(b.word))
      : sort === 'due'
        ? a.review.dueAt.localeCompare(b.review.dueAt)
        : sort === 'difficulty'
          ? b.review.difficulty - a.review.difficulty
          : b.createdAt.localeCompare(a.createdAt),
  )
}

export const topicsOf = (items: VocabItem[]) => [...new Set(items.map((v) => v.topic).filter(Boolean))].sort()

export interface VocabStats {
  total: number
  dueNow: number
  dueToday: number
  learning: number
  mature: number
  difficult: number
  averageRetention: number
  reviewsToday: number
  forecast: { date: string; count: number }[]
}

// Thống kê kho từ và dự báo 14 ngày (VocabHub.stats)
export function vocabStats(cache: SyncCache | null, items: VocabItem[], now: Date): VocabStats {
  const today = localDateKey(now)
  const endOfToday = new Date(now)
  endOfToday.setHours(23, 59, 59, 999)
  const nowIso = now.toISOString()
  const endIso = endOfToday.toISOString()
  const reviewed = items.filter((v) => v.review.state !== 'new')
  const retention = reviewed.length ? reviewed.reduce((a, v) => a + v.review.retrievability, 0) / reviewed.length : 0
  const last = new Date(`${addDays(today, 13)}T23:59:59.999`).toISOString()
  const buckets = new Map<string, number>()
  for (const v of items) {
    if (v.review.dueAt > last) continue
    const d = new Date(v.review.dueAt)
    const key = Number.isNaN(d.getTime()) || d <= now ? today : localDateKey(d)
    buckets.set(key, (buckets.get(key) ?? 0) + 1)
  }
  const startOfToday = new Date(`${today}T00:00:00`).toISOString()
  return {
    total: items.length,
    dueNow: items.filter((v) => v.review.dueAt <= nowIso).length,
    dueToday: items.filter((v) => v.review.dueAt <= endIso).length,
    learning: items.filter((v) => v.review.state === 'learning' || v.review.state === 'relearning').length,
    mature: items.filter((v) => v.review.stability >= 21).length,
    difficult: items.filter((v) => v.review.lapses >= 2 || v.review.difficulty >= 7).length,
    averageRetention: Math.round(retention * 1000) / 1000,
    reviewsToday: rowsOf(cache, 'review_logs').filter(([, d]) => s(d.reviewed_at) >= startOfToday).length,
    forecast: Array.from({ length: 14 }, (_, i) => {
      const date = addDays(today, i)
      return { date, count: buckets.get(date) ?? 0 }
    }),
  }
}

// ---------- ghi ----------

export interface SaveWordInput {
  word: string
  ipa?: string
  pos?: string
  meaningVi?: string
  meaningEn?: string
  examples?: string[]
  context?: string
  sourceModule: SourceModule
  sourceRef?: string
  collocations?: string[]
  idioms?: string[]
  phrasalVerbs?: string[]
  cefr?: Cefr | null
  topic?: string
  notes?: string
}

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]
const fill = (cur: unknown, next: string | undefined) => s(cur) || (next ?? '')

// Dòng vocabulary + review_schedules cho một từ mới (như INSERT của VocabHub.save)
function newWordRows(key: string, word: string, input: SaveWordInput, now: Date, scheduleNew = true): PushRow[] {
  const ts = now.toISOString()
  const rows: PushRow[] = [
    {
      tbl: 'vocabulary',
      row_key: key,
      deleted: false,
      client_updated_at: ts,
      data: {
        word,
        word_key: key,
        ipa: input.ipa ?? '',
        pos: input.pos ?? '',
        meaning_vi: input.meaningVi ?? '',
        meaning_en: input.meaningEn ?? '',
        examples: JSON.stringify(uniq(input.examples ?? []).slice(0, 8)),
        context: (input.context ?? '').slice(0, 500),
        source_module: input.sourceModule,
        source_ref: input.sourceRef ?? '',
        collocations: JSON.stringify(uniq(input.collocations ?? []).slice(0, 10)),
        idioms: JSON.stringify(uniq(input.idioms ?? []).slice(0, 10)),
        phrasal_verbs: JSON.stringify(uniq(input.phrasalVerbs ?? []).slice(0, 10)),
        cefr: input.cefr ?? null,
        topic: (input.topic ?? '').slice(0, 60),
        notes: (input.notes ?? '').slice(0, 1000),
        is_favorite: 0,
        created_at: ts,
        updated_at: ts,
      },
    },
  ]
  if (scheduleNew) {
    const card = newCard(now)
    rows.push({
      tbl: 'review_schedules',
      row_key: key,
      deleted: false,
      client_updated_at: ts,
      data: {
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
    })
  }
  return rows
}

export interface SaveResult {
  rows: PushRow[]
  key: string
  word: string
  created: boolean
}

// Lưu hoặc bổ sung một từ (VocabHub.save); từ mới được 2 XP word_saved như desktop
export function saveWordRows(
  cache: SyncCache | null,
  input: SaveWordInput,
  now: Date,
  uuid: () => string = newKey,
): SaveResult {
  const word = input.word.trim().slice(0, 80)
  if (!word) throw new Error('Từ vựng không được để trống.')
  const key = wordKey(word)
  const existing = rowAt(cache, 'vocabulary', key)
  if (existing) {
    const d = existing.data
    const row = updateRow(
      cache,
      'vocabulary',
      key,
      {
        ipa: fill(d.ipa, input.ipa),
        pos: fill(d.pos, input.pos),
        meaning_vi: fill(d.meaning_vi, input.meaningVi),
        meaning_en: fill(d.meaning_en, input.meaningEn),
        examples: JSON.stringify(uniq([...strList(d.examples), ...(input.examples ?? [])]).slice(0, 8)),
        collocations: JSON.stringify(uniq([...strList(d.collocations), ...(input.collocations ?? [])]).slice(0, 10)),
        context: fill(d.context, input.context?.slice(0, 500)),
        updated_at: now.toISOString(),
      },
      now,
    )
    const rows = [row]
    // Dòng từ desktop cũ có thể chưa có lịch: tạo lịch mới để từ vào ôn tập
    if (!rowAt(cache, 'review_schedules', key)) rows.push(...newWordRows(key, word, input, now).slice(1))
    return { rows, key, word: s(d.word, word), created: false }
  }
  const rows = newWordRows(key, word, input, now)
  rows.push(
    ...activity(
      { type: 'word_saved', module: input.sourceModule, skill: 'vocabulary', ref: key, title: word, minutes: 0.3 },
      now,
      uuid,
    ),
  )
  return { rows, key, word, created: true }
}

export interface WordPatch {
  ipa?: string
  pos?: string
  meaningVi?: string
  meaningEn?: string
  examples?: string[]
  context?: string
  collocations?: string[]
  idioms?: string[]
  phrasalVerbs?: string[]
  cefr?: Cefr | null
  topic?: string
  notes?: string
  isFavorite?: boolean
}

// Sửa các trường được gửi, giữ nguyên trường còn lại (VocabHub.update)
export function updateWordRows(cache: SyncCache | null, key: string, patch: WordPatch, now: Date): PushRow[] {
  const cur = rowAt(cache, 'vocabulary', key)
  if (!cur) throw new Error('Không tìm thấy từ này trong kho từ (có thể đã bị xoá).')
  const p: Record<string, unknown> = { updated_at: now.toISOString() }
  if (patch.ipa !== undefined) p.ipa = patch.ipa
  if (patch.pos !== undefined) p.pos = patch.pos
  if (patch.meaningVi !== undefined) p.meaning_vi = patch.meaningVi
  if (patch.meaningEn !== undefined) p.meaning_en = patch.meaningEn
  if (patch.examples !== undefined) p.examples = JSON.stringify(uniq(patch.examples).slice(0, 8))
  if (patch.context !== undefined) p.context = patch.context
  if (patch.collocations !== undefined) p.collocations = JSON.stringify(uniq(patch.collocations).slice(0, 10))
  if (patch.idioms !== undefined) p.idioms = JSON.stringify(uniq(patch.idioms).slice(0, 10))
  if (patch.phrasalVerbs !== undefined) p.phrasal_verbs = JSON.stringify(uniq(patch.phrasalVerbs).slice(0, 10))
  if (patch.cefr !== undefined) p.cefr = patch.cefr
  if (patch.topic !== undefined) p.topic = patch.topic
  if (patch.notes !== undefined) p.notes = patch.notes
  if (patch.isFavorite !== undefined) p.is_favorite = patch.isFavorite ? 1 : 0
  return [updateRow(cache, 'vocabulary', key, p, now)]
}

// Xoá từ: dòng xoá mềm cho vocabulary và lịch ôn (desktop xoá theo khoá)
export function deleteWordRows(cache: SyncCache | null, key: string, now: Date): PushRow[] {
  const rows = [updateRow(cache, 'vocabulary', key, {}, now, true)]
  if (rowAt(cache, 'review_schedules', key)) rows.push(updateRow(cache, 'review_schedules', key, {}, now, true))
  return rows
}

// Nhập hàng loạt không XP (VocabHub.importMany): từ đã có chỉ điền chỗ trống
export function importManyRows(
  cache: SyncCache | null,
  inputs: SaveWordInput[],
  now: Date,
): { rows: PushRow[]; added: number; merged: number } {
  const rows: PushRow[] = []
  const fresh = new Set<string>()
  let merged = 0
  for (const input of inputs) {
    const word = input.word.trim().slice(0, 80)
    if (!word) continue
    const key = wordKey(word)
    const ex = rowAt(cache, 'vocabulary', key)
    if (ex) {
      const d = ex.data
      rows.push(
        updateRow(
          cache,
          'vocabulary',
          key,
          {
            ipa: fill(d.ipa, input.ipa),
            pos: fill(d.pos, input.pos),
            meaning_vi: fill(d.meaning_vi, input.meaningVi),
            meaning_en: fill(d.meaning_en, input.meaningEn),
            examples: JSON.stringify(uniq([...strList(d.examples), ...(input.examples ?? [])]).slice(0, 8)),
            updated_at: now.toISOString(),
          },
          now,
        ),
      )
      merged++
    } else if (fresh.has(key)) merged++
    else {
      fresh.add(key)
      rows.push(
        ...newWordRows(key, word, { ...input, context: '', collocations: [], idioms: [], phrasalVerbs: [] }, now),
      )
    }
  }
  return { rows, added: fresh.size, merged }
}

// ---------- gói CEFR ----------

export interface LevelWord {
  word: string
  cefr: Cefr
  pos: string[]
  ipa: string | null
  meaningsVi: string[]
  examples: { en: string; vi: string; source: string }[]
  rank: number | null
  saved: boolean
}

export interface LevelPage {
  items: LevelWord[]
  total: number
  levels: { cefr: Cefr; total: number; saved: number }[]
}

const LEVELS: Cefr[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']

// Một cấp của danh sách từ (VocabHub.levelWords), từ phổ biến trước, bỏ từ chưa có nghĩa Việt
export function levelWords(
  pack: Pick<CefrPack, 'words'>,
  saved: Set<string>,
  input: { cefr: Cefr; query?: string; unsavedOnly?: boolean; offset: number; limit: number },
): LevelPage {
  const all = pack.words.filter((w) => w.vi.length)
  const q = input.query?.trim().toLowerCase()
  const list = all.filter(
    (w) =>
      w.cefr === input.cefr &&
      (!q || w.w.toLowerCase().includes(q) || w.vi.some((m) => m.toLowerCase().includes(q))) &&
      (!input.unsavedOnly || !saved.has(wordKey(w.w))),
  )
  return {
    items: list.slice(input.offset, input.offset + input.limit).map((w) => ({
      word: w.w,
      cefr: w.cefr,
      pos: w.pos,
      ipa: w.ipa ?? null,
      meaningsVi: w.vi,
      examples: (w.ex ?? []).map((e) => ({ en: e.en, vi: e.vi, source: e.src })),
      rank: w.rank ?? null,
      saved: saved.has(wordKey(w.w)),
    })),
    total: list.length,
    levels: LEVELS.map((cefr) => {
      const at = all.filter((w) => w.cefr === cefr)
      return { cefr, total: at.length, saved: at.filter((w) => saved.has(wordKey(w.w))).length }
    }),
  }
}

// `count` từ phổ biến nhất của cấp chưa có trong kho, dạng đầu vào nhập hàng loạt (addLevelWords)
export function levelPackInputs(
  pack: Pick<CefrPack, 'words'>,
  saved: Set<string>,
  cefr: Cefr,
  count: number,
): SaveWordInput[] {
  return pack.words
    .filter((w) => w.cefr === cefr && w.vi.length && !saved.has(wordKey(w.w)))
    .slice(0, count)
    .map((w) => ({
      word: w.w,
      ipa: w.ipa,
      pos: w.pos.join(', '),
      meaningVi: w.vi.join('; '),
      examples: (w.ex ?? []).map((e) => `${e.en} — ${e.vi}`),
      cefr: w.cefr,
      topic: `CEFR ${w.cefr}`,
      sourceModule: 'dictionary',
    }))
}

// ---------- từ điển ----------

export interface DictEntry {
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  example: string
  cefr?: Cefr
  topic?: string
  collocations?: string[]
}

export type DictSource = 'offline' | 'content' | 'ai'

export const DICTIONARY = (dictionaryJson as unknown as DictionaryEntry[]).filter((e) => e && e.word)
const READING = readingJson as unknown as ReadingPassage[]
const LISTENING = listeningJson as unknown as ListeningTrack[]

// Duyệt/tìm trong từ điển offline: từ bắt đầu bằng truy vấn trước, sau đó theo bảng chữ cái
export function searchDictionary(query: string, limit = 200, cefr?: Cefr): { items: DictEntry[]; total: number } {
  const q = norm(query.trim())
  const all = DICTIONARY.filter(
    (e) => (!cefr || e.cefr === cefr) && (!q || norm(e.word).includes(q) || norm(e.meaningVi).includes(q)),
  ).sort((a, b) => {
    const pa = q && norm(a.word).startsWith(q) ? 0 : 1
    const pb = q && norm(b.word).startsWith(q) ? 0 : 1
    return pa - pb || a.word.localeCompare(b.word)
  })
  return { items: all.slice(0, limit), total: all.length }
}

// Từ của gói CEFR thành mục từ điển
export const cefrEntry = (c: CefrWord): DictEntry => ({
  word: c.w,
  ipa: c.ipa ?? '',
  pos: c.pos.join(', '),
  meaningVi: c.vi.join('; '),
  meaningEn: '',
  example: c.ex?.[0]?.en ?? '',
  cefr: c.cefr,
  topic: 'general',
  collocations: [],
})

// Tra offline như ContentRegistry.lookup: từ điển, glossary bài đọc/nghe, cuối cùng gói CEFR (nếu đã tải)
export function lookupOffline(word: string, pack?: CefrPack | null): { entry: DictEntry; source: DictSource } | null {
  const key = word.trim().toLowerCase()
  if (!key) return null
  const dict = DICTIONARY.find((e) => e.word.toLowerCase() === key)
  if (dict) return { entry: dict, source: 'offline' }
  for (const p of READING) {
    const g = p.glossary.find((e: GlossaryEntry) => e.word.toLowerCase() === key)
    if (g) return { entry: { ...g, topic: p.topicTags[0] }, source: 'content' }
  }
  for (const t of LISTENING) {
    const g = t.keyVocabulary.find((e: GlossaryEntry) => e.word.toLowerCase() === key)
    if (g) return { entry: { ...g, topic: t.topic }, source: 'content' }
  }
  const c = pack?.lookup(key)
  if (c && c.vi.length) return { entry: cefrEntry(c), source: 'offline' }
  return null
}

// Kết quả AI (vocab.lookup) thành mục từ điển (VocabHub.lookup useAi)
export function aiEntry(data: {
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  examples: string[]
  collocations: string[]
  cefr: Cefr | null
  note?: string
}): DictEntry {
  return {
    word: data.word,
    ipa: data.ipa || '-',
    pos: data.pos || '-',
    meaningVi: data.meaningVi,
    meaningEn: data.meaningEn,
    example: data.examples[0] ?? '',
    ...(data.cefr ? { cefr: data.cefr } : {}),
    collocations: data.collocations,
  }
}

// Mục từ điển thành đầu vào lưu từ (DictionaryPanel.save)
export function entryToSave(
  e: DictEntry,
  sourceModule: SourceModule,
  extra: Partial<SaveWordInput> = {},
): SaveWordInput {
  return {
    word: e.word,
    ipa: e.ipa === '-' ? '' : e.ipa,
    pos: e.pos === '-' ? '' : e.pos,
    meaningVi: e.meaningVi,
    meaningEn: e.meaningEn,
    examples: e.example ? [e.example] : [],
    collocations: (e.collocations ?? []).slice(0, 10),
    topic: e.topic,
    cefr: e.cefr ?? null,
    sourceModule,
    ...extra,
  }
}

// Nhãn nguồn từ
export const SOURCE_LABEL: Record<string, string> = {
  listening: 'Nghe',
  speaking: 'Nói',
  reading: 'Đọc',
  writing: 'Viết',
  cinema: 'Rạp phim',
  vocabulary: 'Từ vựng',
  grammar: 'Ngữ pháp',
  tutor: 'Gia sư AI',
  assessment: 'Kiểm tra',
  manual: 'Tự thêm',
  dictionary: 'Từ điển',
}

export const STATE_LABEL: Record<CardState, string> = {
  new: 'Mới',
  learning: 'Đang học',
  review: 'Ôn tập',
  relearning: 'Học lại',
}
