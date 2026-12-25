import { comprehension } from '@shared/evidence'
import { evidenceRows } from '../evidence'
// Truyện tương tác (module cinema của desktop) trên điện thoại: trình phát theo cảnh, tiến độ story_progress,
// thưởng cảnh và kết thúc như CinemaService, truyện AI lưu trong bảng stories.
// Logic trình phát chép từ src/modules/cinema/contract.ts (file đó không nằm trong project web).
// File nội dung ~215 KB: chỉ các màn truyện (tải lười) import file này
import cinemaJson from '@content/cinema.json'
import { CinemaStorySchema, type CinemaStory, type Scene } from '@shared/content'
import { newKey, jsonCol } from '../progress'
import { rawRow, type PushRow, type SyncCache } from '../sync'
import { favoriteKey, recordRows, skillProgressRows, upsertRow } from './common'

export type EndingType = 'good' | 'neutral' | 'bad'
export type StorySource = 'builtin' | 'ai'

export interface StoryProgress {
  storyId: string
  currentSceneId: string
  path: string[]
  choices: { sceneId: string; optionIndex: number; quality: 'great' | 'ok' | 'awkward' }[]
  quizCorrect: number
  quizTotal: number
  completedAt: string | null
  endingType: EndingType | null
  startedAt: string
}

export const ENDING_SCORE: Record<EndingType, number> = { good: 1, neutral: 0.6, bad: 0.3 }
const ENDING_SKILL: Record<EndingType, number> = { good: 2, neutral: 1.5, bad: 1 }

// Truyện có sẵn (đã kiểm tra schema, truyện hỏng bị bỏ như content registry)
let builtinCache: CinemaStory[] | null = null
export function builtinStories(): CinemaStory[] {
  if (!builtinCache)
    builtinCache = (cinemaJson as unknown[]).flatMap((s) => {
      const p = CinemaStorySchema.safeParse(s)
      return p.success ? [p.data] : []
    })
  return builtinCache
}

// Truyện AI đã lưu (bảng stories, source = 'ai'), mới nhất trước
export function aiStories(cache: SyncCache | null): { story: CinemaStory; createdAt: string }[] {
  const out: { story: CinemaStory; createdAt: string }[] = []
  for (const [key, r] of Object.entries(cache?.rows.stories ?? {})) {
    if (r.deleted || r.data.source !== 'ai') continue
    const p = CinemaStorySchema.safeParse(jsonCol<unknown>(r.data.data, null))
    if (p.success && p.data.id === key) out.push({ story: p.data, createdAt: String(r.data.created_at ?? '') })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Tìm truyện theo id
export function findStory(cache: SyncCache | null, id: string): { story: CinemaStory; source: StorySource } | null {
  const b = builtinStories().find((s) => s.id === id)
  if (b) return { story: b, source: 'builtin' }
  const a = aiStories(cache).find((s) => s.story.id === id)
  return a ? { story: a.story, source: 'ai' } : null
}

// Dòng story_progress → tiến độ
export function toProgress(data: Record<string, unknown>): StoryProgress {
  const ending = data.ending_type
  return {
    storyId: String(data.story_id ?? ''),
    currentSceneId: String(data.current_scene_id ?? ''),
    path: jsonCol<string[]>(data.path, []).filter((x) => typeof x === 'string'),
    choices: jsonCol<StoryProgress['choices']>(data.choices, []),
    quizCorrect: Number(data.quiz_correct) || 0,
    quizTotal: Number(data.quiz_total) || 0,
    completedAt: typeof data.completed_at === 'string' && data.completed_at ? data.completed_at : null,
    endingType: ending === 'good' || ending === 'neutral' || ending === 'bad' ? ending : null,
    startedAt: String(data.started_at ?? ''),
  }
}

export function storyProgress(cache: SyncCache | null, id: string): StoryProgress | null {
  const row = cache ? rawRow(cache, 'story_progress', id) : null
  return row ? toProgress({ story_id: id, ...row }) : null
}

export interface LibraryItem {
  story: CinemaStory
  source: StorySource
  progress: StoryProgress | null
  favorite: boolean
  createdAt: string | null
}

// Thư viện: truyện có sẵn rồi truyện AI, kèm tiến độ và yêu thích
export function storyLibrary(cache: SyncCache | null): LibraryItem[] {
  const fav = (id: string) => !!cache && !!rawRow(cache, 'favorites', favoriteKey('story', id))
  return [
    ...builtinStories().map((story) => ({ story, source: 'builtin' as const, createdAt: null })),
    ...aiStories(cache).map((s) => ({ story: s.story, source: 'ai' as const, createdAt: s.createdAt })),
  ].map((x) => ({ ...x, progress: storyProgress(cache, x.story.id), favorite: fav(x.story.id) }))
}

// Dữ liệu dòng story_progress từ tiến độ
function progressData(p: StoryProgress, updatedAt: string): Record<string, unknown> {
  return {
    story_id: p.storyId,
    current_scene_id: p.currentSceneId,
    path: JSON.stringify(p.path),
    choices: JSON.stringify(p.choices),
    quiz_correct: p.quizCorrect,
    quiz_total: p.quizTotal,
    ending_type: p.endingType,
    started_at: p.startedAt,
    updated_at: updatedAt,
    completed_at: p.completedAt,
  }
}

// Như CinemaService.start: tiếp tục tiến độ, hoặc (chơi lại / chưa có / cảnh đã mất) bắt đầu từ cảnh đầu
export function startStory(
  cache: SyncCache | null,
  story: CinemaStory,
  now: Date,
  restart = false,
): { progress: StoryProgress; rows: PushRow[] } {
  const existing = storyProgress(cache, story.id)
  if (existing && !restart && sceneById(story, existing.currentSceneId)) return { progress: existing, rows: [] }
  const ts = now.toISOString()
  const progress: StoryProgress = {
    storyId: story.id,
    currentSceneId: story.startSceneId,
    path: [story.startSceneId],
    choices: [],
    quizCorrect: 0,
    quizTotal: 0,
    completedAt: null,
    endingType: null,
    startedAt: ts,
  }
  return { progress, rows: [upsertRow(cache, 'story_progress', story.id, progressData(progress, ts), now)] }
}

export interface AdvanceInput {
  sceneId: string
  optionIndex: number | null
  quizAnswers: number[]
}

export interface AdvanceResult {
  progress: StoryProgress
  rows: PushRow[]
  xp: number
  quiz: { correct: number; total: number }
  choice: { quality: 'great' | 'ok' | 'awkward'; feedbackVi: string } | null
  ending: NonNullable<Scene['ending']> | null
}

/** Lỗi rời cảnh, kèm mã như desktop. */
export class StoryError extends Error {
  constructor(
    readonly code: 'story_completed' | 'scene_mismatch' | 'invalid_input' | 'broken_story',
    message: string,
  ) {
    super(message)
    this.name = 'StoryError'
  }
}

// Như CinemaService.advance: chấm quiz, áp lựa chọn, thưởng cảnh (và kết thúc), chuyển cảnh
export function advanceStory(
  cache: SyncCache | null,
  story: CinemaStory,
  input: AdvanceInput,
  now: Date,
  uuid: () => string = newKey,
): AdvanceResult {
  const started = storyProgress(cache, story.id) ? null : startStory(cache, story, now)
  const progress = started?.progress ?? (storyProgress(cache, story.id) as StoryProgress)
  if (progress.completedAt)
    throw new StoryError('story_completed', 'Truyện đã kết thúc. Hãy xem lại từ đầu để chọn hướng khác.')
  if (progress.currentSceneId !== input.sceneId)
    throw new StoryError('scene_mismatch', 'Tiến độ truyện đã thay đổi (có thể từ máy khác). Hãy tải lại tiến độ.')
  const scene = sceneById(story, input.sceneId)
  if (!scene) throw new StoryError('broken_story', 'Không tìm thấy cảnh này.')

  const questions = scene.quiz ?? []
  const correct = questions.filter((q, i) => input.quizAnswers[i] === q.answerIndex).length
  const total = questions.length

  let next: string | null = null
  let choice: AdvanceResult['choice'] = null
  const choices = [...progress.choices]
  if (scene.choice) {
    const opt = input.optionIndex != null ? scene.choice.options[input.optionIndex] : undefined
    if (!opt) throw new StoryError('invalid_input', 'Hãy chọn một lựa chọn để tiếp tục.')
    next = opt.nextSceneId
    choice = { quality: opt.quality, feedbackVi: opt.feedbackVi }
    choices.push({ sceneId: scene.id, optionIndex: input.optionIndex as number, quality: opt.quality })
  } else if (scene.nextSceneId) next = scene.nextSceneId
  const ending = !next && scene.ending ? scene.ending : null
  if (!next && !ending) throw new StoryError('broken_story', 'Cảnh này không có lối đi tiếp.')

  const nowIso = now.toISOString()
  const updated: StoryProgress = {
    ...progress,
    currentSceneId: next ?? scene.id,
    path: next ? [...progress.path, next] : progress.path,
    choices,
    quizCorrect: progress.quizCorrect + correct,
    quizTotal: progress.quizTotal + total,
    endingType: ending?.type ?? null,
    completedAt: ending ? nowIso : null,
  }
  const rows: PushRow[] = [upsertRow(cache, 'story_progress', story.id, progressData(updated, nowIso), now)]

  const minutes = Math.max(1, Math.min(2, Math.round(scene.lines.length * 0.25 * 10) / 10))
  const sceneRec = recordRows(
    {
      type: 'cinema_scene',
      module: 'cinema',
      skill: 'listening',
      minutes,
      score: total
        ? correct / total
        : choice
          ? choice.quality === 'great'
            ? 1
            : choice.quality === 'ok'
              ? 0.6
              : 0.2
          : undefined,
      ref: `${story.id}#${scene.id}`,
      title: `${story.title} · ${scene.title}`,
    },
    now,
    uuid,
  )
  rows.push(
    ...sceneRec.rows,
    ...evidenceRows(
      cache,
      comprehension(
        'cinema',
        story.id + '#' + scene.id,
        questions.map((q, i) => input.quizAnswers[i] === q.answerIndex),
        choice,
      ),
      now,
      sceneRec.rows[0]!.row_key,
    ),
  )
  let xp = sceneRec.xp
  if (ending) {
    const storyRec = recordRows(
      {
        type: 'story_completed',
        module: 'cinema',
        skill: 'listening',
        minutes: 0,
        score: ENDING_SCORE[ending.type],
        ref: story.id,
        title: story.title,
      },
      now,
      uuid,
    )
    rows.push(...storyRec.rows, ...skillProgressRows(cache, 'listening', ENDING_SKILL[ending.type], now))
    xp += storyRec.xp
  }
  return { progress: updated, rows, xp, quiz: { correct, total }, choice, ending }
}

// Id truyện AI không trùng truyện đã có
export function uniqueStoryId(cache: SyncCache | null, id: string): string {
  const taken = (x: string) => !!findStory(cache, x)
  if (!taken(id)) return id
  for (let i = 2; ; i++) if (!taken(`${id}-${i}`)) return `${id}-${i}`
}

// Dòng bảng stories cho truyện AI vừa tạo
export function saveStoryRows(cache: SyncCache | null, story: CinemaStory, now: Date): PushRow[] {
  return [
    upsertRow(
      cache,
      'stories',
      story.id,
      {
        id: story.id,
        source: 'ai',
        genre: story.genre,
        title: story.title.slice(0, 200),
        cefr: story.cefr,
        data: JSON.stringify(story),
        created_at: now.toISOString(),
      },
      now,
    ),
  ]
}

// Xóa truyện AI cùng tiến độ và yêu thích (như deleteStory)
export function deleteStoryRows(cache: SyncCache | null, id: string, now: Date): PushRow[] {
  const rows: PushRow[] = []
  for (const [tbl, key] of [
    ['stories', id],
    ['story_progress', id],
    ['favorites', favoriteKey('story', id)],
  ] as const) {
    const data = cache ? rawRow(cache, tbl, key) : null
    if (data) rows.push(upsertRow(cache, tbl, key, data, now, true))
  }
  return rows
}

// ——— Trình phát (chép từ contract.ts của desktop) ———
export type PlayerPhase = 'lines' | 'quiz' | 'choice' | 'feedback' | 'ending'

export interface SceneExit {
  seq: number
  sceneId: string
  optionIndex: number | null
  quizAnswers: number[]
  ending: boolean
}

export interface PlayerState {
  sceneId: string
  lineIndex: number
  phase: PlayerPhase
  path: string[]
  quizAnswers: (number | null)[]
  choiceIndex: number | null
  lastExit: SceneExit | null
}

export type PlayerAction =
  | { type: 'next' }
  | { type: 'revealAll' }
  | { type: 'answer'; index: number; choice: number }
  | { type: 'choose'; optionIndex: number }
  | { type: 'reset'; sceneId: string; path?: string[]; completed?: boolean }

export function sceneById(story: CinemaStory, id: string): Scene | undefined {
  return story.scenes.find((s) => s.id === id)
}

const emptyAnswers = (scene: Scene | undefined): (number | null)[] =>
  Array.from({ length: scene?.quiz?.length ?? 0 }, () => null)

// Trạng thái ban đầu của trình phát tại một cảnh
export function initPlayer(story: CinemaStory, sceneId?: string, path?: string[], completed = false): PlayerState {
  const id = sceneId && sceneById(story, sceneId) ? sceneId : story.startSceneId
  const scene = sceneById(story, id)
  const p = path?.length ? path : [id]
  const done = completed && !!scene?.ending
  return {
    sceneId: id,
    lineIndex: done ? Math.max(0, (scene?.lines.length ?? 1) - 1) : 0,
    phase: done ? 'ending' : 'lines',
    path: p[p.length - 1] === id ? p : [...p, id],
    quizAnswers: emptyAnswers(scene),
    choiceIndex: null,
    lastExit: null,
  }
}

function exitOf(state: PlayerState, ending: boolean, optionIndex: number | null): SceneExit {
  return {
    seq: (state.lastExit?.seq ?? 0) + 1,
    sceneId: state.sceneId,
    optionIndex,
    quizAnswers: state.quizAnswers.map((a) => (a === null ? -1 : a)),
    ending,
  }
}

function enter(story: CinemaStory, state: PlayerState, nextId: string, exit: SceneExit): PlayerState {
  const next = sceneById(story, nextId)
  if (!next) return state
  return {
    sceneId: nextId,
    lineIndex: 0,
    phase: 'lines',
    path: [...state.path, nextId],
    quizAnswers: emptyAnswers(next),
    choiceIndex: null,
    lastExit: exit,
  }
}

function decide(story: CinemaStory, state: PlayerState, scene: Scene): PlayerState {
  if (scene.choice) return { ...state, phase: 'choice' }
  if (scene.ending) return { ...state, phase: 'ending', lastExit: exitOf(state, true, null) }
  if (scene.nextSceneId) return enter(story, state, scene.nextSceneId, exitOf(state, false, null))
  return state
}

// Reducer của trình phát: dòng → quiz → lựa chọn → cảnh kế → kết thúc
export function playerReducer(story: CinemaStory, state: PlayerState, action: PlayerAction): PlayerState {
  const scene = sceneById(story, state.sceneId)
  if (action.type === 'reset') return initPlayer(story, action.sceneId, action.path, action.completed)
  if (!scene) return state
  switch (action.type) {
    case 'revealAll':
      return state.phase === 'lines' ? { ...state, lineIndex: scene.lines.length - 1 } : state
    case 'next': {
      if (state.phase === 'lines') {
        if (state.lineIndex < scene.lines.length - 1) return { ...state, lineIndex: state.lineIndex + 1 }
        if (scene.quiz?.length) return { ...state, phase: 'quiz' }
        return decide(story, state, scene)
      }
      if (state.phase === 'quiz') {
        if (state.quizAnswers.some((a) => a === null)) return state
        return decide(story, state, scene)
      }
      if (state.phase === 'feedback' && state.choiceIndex !== null) {
        const opt = scene.choice?.options[state.choiceIndex]
        return opt ? enter(story, state, opt.nextSceneId, exitOf(state, false, state.choiceIndex)) : state
      }
      return state
    }
    case 'answer': {
      if (state.phase !== 'quiz') return state
      if (action.index < 0 || action.index >= state.quizAnswers.length || state.quizAnswers[action.index] !== null)
        return state
      const quizAnswers = [...state.quizAnswers]
      quizAnswers[action.index] = action.choice
      return { ...state, quizAnswers }
    }
    case 'choose': {
      if (state.phase !== 'choice' || !scene.choice?.options[action.optionIndex]) return state
      return { ...state, phase: 'feedback', choiceIndex: action.optionIndex }
    }
  }
}

// Cụm từ thu thập dọc đường đi tới giờ, mới nhất trước
export function collectedExpressions(story: CinemaStory, path: string[], lineIndex: number) {
  const seen = new Set<string>()
  const out: { phrase: string; meaningVi: string; explanation: string; line: string }[] = []
  path.forEach((sid, i) => {
    const s = sceneById(story, sid)
    if (!s) return
    const lines = i === path.length - 1 ? s.lines.slice(0, lineIndex + 1) : s.lines
    for (const l of lines)
      for (const e of l.expressions ?? [])
        if (!seen.has(e.phrase.toLowerCase())) {
          seen.add(e.phrase.toLowerCase())
          out.push({ ...e, line: l.text })
        }
  })
  return out.reverse()
}
