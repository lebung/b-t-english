// VOA, truyện tương tác, phòng nghe trên điện thoại: dòng ghi giống desktop, chấm điểm, trình phát
import { describe, expect, it } from 'vitest'
import { XP_RULES } from '@core/game'
import type { CinemaStory } from '@shared/content'
import {
  favoriteRefs,
  hasWord,
  recordRows,
  saveWordsRows,
  skillLevel,
  skillProgressRows,
  toggleFavoriteRows,
} from '../../web/src/lib/en-media/common'
import { buildGaps, checkDictation, checkGap, lineSeed } from '../../web/src/lib/en-media/dictation'
import {
  builtinTracks,
  deleteAiTrack,
  dictationScore,
  findTrack,
  firstStage,
  freshLine,
  listeningHistory,
  loadAiTracks,
  saveAiTrack,
  scoreShadow,
  shadowScoreInput,
  submitRows,
  trackLibrary,
} from '../../web/src/lib/en-media/listening'
import {
  advanceStory,
  builtinStories,
  deleteStoryRows,
  findStory,
  initPlayer,
  playerReducer,
  saveStoryRows,
  sceneById,
  startStory,
  storyLibrary,
  storyProgress,
  StoryError,
  uniqueStoryId,
} from '../../web/src/lib/en-media/stories'
import {
  VOA_LESSONS,
  voaCompleteRows,
  voaDone,
  voaNeighbours,
  voaOverview,
  voaSaveWordsRows,
} from '../../web/src/lib/en-media/voa'
import { memoryKV } from '../../web/src/lib/supabase'
import { applyRows, emptyCache, rawRow, type PushRow, type SyncCache } from '../../web/src/lib/sync'

const NOW = new Date('2026-12-04T09:00:00.000Z')
let n = 0
const uuid = () => `web:test-${++n}`
const apply = (c: SyncCache, rows: PushRow[]) => applyRows(c, rows)
const of = (rows: PushRow[], tbl: string) => rows.filter((r) => r.tbl === tbl)

describe('common rows', () => {
  it('records events like progress.record, keeping fractional minutes', () => {
    const { rows, xp } = recordRows(
      { type: 'listening_done', module: 'voa', skill: 'listening', minutes: 0.3, score: 1, ref: 'r', title: 't' },
      NOW,
      uuid,
    )
    expect(xp).toBe(XP_RULES.listening_done + Math.round(XP_RULES.listening_done * 0.5))
    expect(of(rows, 'activity_log')[0]!.data).toMatchObject({
      action: 'listening_done',
      minutes: 0.3,
      xp,
      module: 'voa',
    })
    expect(of(rows, 'xp_events')[0]!.data).toMatchObject({ amount: xp, source: 'listening_done' })
  })

  it('saves new words with a review card and merges existing ones without XP on import', () => {
    let cache = emptyCache('u')
    const first = saveWordsRows(
      cache,
      [
        {
          word: 'Hello  There',
          meaningVi: 'xin chào',
          examples: ['Hello there!'],
          sourceModule: 'cinema',
          sourceRef: 's',
        },
      ],
      NOW,
      'save',
      uuid,
    )
    expect(first.added).toBe(1)
    expect(first.xp).toBe(XP_RULES.word_saved)
    expect(of(first.rows, 'review_schedules')[0]).toMatchObject({ row_key: 'hello there', data: { state: 'new' } })
    cache = apply(cache, first.rows)
    expect(hasWord(cache, 'hello there')).toBe(true)
    const again = saveWordsRows(
      cache,
      [
        {
          word: 'hello there',
          ipa: '/x/',
          meaningVi: 'khác',
          examples: ['Hi'],
          sourceModule: 'listening',
          sourceRef: 'x',
        },
      ],
      NOW,
      'import',
    )
    expect(again).toMatchObject({ added: 0, merged: 1, xp: 0 })
    const v = again.rows[0]!.data
    expect(v.meaning_vi).toBe('xin chào')
    expect(v.ipa).toBe('/x/')
    expect(JSON.parse(String(v.examples))).toEqual(['Hello there!', 'Hi'])
    expect(Date.parse(again.rows[0]!.client_updated_at)).toBeGreaterThan(Date.parse(first.rows[0]!.client_updated_at))
  })

  it('toggles favourites with the kind:ref key', () => {
    let cache = emptyCache('u')
    const on = toggleFavoriteRows(cache, 'story', 'the-lost-key', 'The Lost Key', NOW)
    expect(on.favorite).toBe(true)
    expect(on.rows[0]).toMatchObject({ tbl: 'favorites', row_key: 'story:the-lost-key', deleted: false })
    cache = apply(cache, on.rows)
    expect(favoriteRefs(cache, 'story').has('the-lost-key')).toBe(true)
    const off = toggleFavoriteRows(cache, 'story', 'the-lost-key', 'The Lost Key', NOW)
    expect(off.favorite).toBe(false)
    cache = apply(cache, off.rows)
    expect(favoriteRefs(cache, 'story').size).toBe(0)
  })

  it('adds skill progress and moves up a CEFR band at 100', () => {
    let cache = emptyCache('u')
    cache = apply(cache, [
      {
        tbl: 'skill_levels',
        row_key: 'listening',
        data: { skill: 'listening', cefr: 'A2', score: 99 },
        deleted: false,
        client_updated_at: '2026-01-01T00:00:00Z',
      },
    ])
    const rows = skillProgressRows(cache, 'listening', 2, NOW)
    expect(rows[0]!.data).toMatchObject({ cefr: 'B1', score: 1, source: 'progress', estimated: 1 })
    // Một nguồn trình độ với Lộ trình (PLAN UX 4.3, p-en-a-13): chưa có dữ liệu thì theo mức tự đánh giá, mặc định A1
    expect(skillLevel(emptyCache('u'), 'listening').cefr).toBe('A1')
  })
})

describe('VOA', () => {
  it('lists 81 lessons by level and completes a lesson once', () => {
    const l = VOA_LESSONS[0]!
    let cache = emptyCache('u')
    const ov = voaOverview(cache)
    expect(ov.total).toBe(VOA_LESSONS.length)
    expect(ov.levels.map((x) => x.cefr)).toEqual(['A1', 'A2'])
    expect(ov.next?.id).toBe(l.id)
    expect(voaNeighbours(l.id).prev).toBeNull()

    const res = voaCompleteRows(cache, l, 0.2, NOW, uuid)!
    expect(of(res.rows, 'lesson_attempts')[0]!.data).toMatchObject({
      module: 'voa',
      content_ref: l.id,
      duration_sec: 600,
      score: null,
    })
    expect(of(res.rows, 'vocabulary')).toHaveLength(l.keyWords.length)
    expect(of(res.rows, 'vocabulary')[0]!.data).toMatchObject({ source_module: 'listening', source_ref: `voa:${l.id}` })
    expect(of(res.rows, 'activity_log')[0]!.data).toMatchObject({
      module: 'voa',
      action: 'listening_done',
      ref: `voa:${l.id}`,
    })
    expect(res.xp).toBe(XP_RULES.listening_done)
    cache = apply(cache, res.rows)
    expect(voaDone(cache).has(l.id)).toBe(true)
    expect(voaOverview(cache).next?.id).toBe(VOA_LESSONS[1]!.id)
    expect(voaCompleteRows(cache, l, 5, NOW)).toBeNull()
    expect(voaSaveWordsRows(cache, l, NOW).added).toBe(0)
  })
})

// Chơi một truyện tới kết, luôn chọn lựa chọn đầu và trả lời đúng quiz
function playThrough(story: CinemaStory) {
  let cache = emptyCache('u')
  const start = startStory(cache, story, NOW)
  cache = apply(cache, start.rows)
  let state = initPlayer(story, start.progress.currentSceneId, start.progress.path)
  let synced = 0
  let xp = 0
  for (let step = 0; step < 300 && state.phase !== 'ending'; step++) {
    if (state.phase === 'quiz') {
      const scene = sceneById(story, state.sceneId)!
      scene.quiz!.forEach(
        (q, i) => (state = playerReducer(story, state, { type: 'answer', index: i, choice: q.answerIndex })),
      )
    }
    state =
      state.phase === 'choice'
        ? playerReducer(story, state, { type: 'choose', optionIndex: 0 })
        : playerReducer(story, state, { type: 'next' })
    const exit = state.lastExit
    if (exit && exit.seq > synced) {
      synced = exit.seq
      const res = advanceStory(cache, story, exit, NOW, uuid)
      cache = apply(cache, res.rows)
      xp += res.xp
    }
  }
  return { cache, state, xp }
}

describe('interactive stories', () => {
  it('loads the bundled stories and plays one to an ending like cinema:advance', () => {
    const stories = builtinStories()
    expect(stories.length).toBeGreaterThanOrEqual(7)
    const story = stories[0]!
    const { cache, state, xp } = playThrough(story)
    expect(state.phase).toBe('ending')
    const p = storyProgress(cache, story.id)!
    expect(p.completedAt).not.toBeNull()
    expect(p.endingType).toBe(sceneById(story, state.sceneId)!.ending!.type)
    expect(p.quizCorrect).toBe(p.quizTotal)
    expect(xp).toBeGreaterThan(XP_RULES.story_completed)
    const actions = Object.values(cache.rows.activity_log ?? {}).map((r) => r.data.action)
    expect(actions).toContain('cinema_scene')
    expect(actions).toContain('story_completed')
    expect(rawRow(cache, 'skill_levels', 'listening')).not.toBeNull()
    // Đã kết thúc: rời cảnh nữa là lỗi; chơi lại thì về cảnh đầu
    expect(() =>
      advanceStory(cache, story, { sceneId: p.currentSceneId, optionIndex: 0, quizAnswers: [] }, NOW),
    ).toThrow(StoryError)
    const again = startStory(cache, story, NOW, true)
    expect(again.progress).toMatchObject({ currentSceneId: story.startSceneId, completedAt: null, quizTotal: 0 })
  })

  it('rejects a scene that is not the saved one', () => {
    const story = builtinStories()[1]!
    const cache = apply(emptyCache('u'), startStory(emptyCache('u'), story, NOW).rows)
    const other = story.scenes.find((s) => s.id !== story.startSceneId)!
    try {
      advanceStory(cache, story, { sceneId: other.id, optionIndex: null, quizAnswers: [] }, NOW)
      throw new Error('should throw')
    } catch (e) {
      expect((e as StoryError).code).toBe('scene_mismatch')
    }
  })

  it('stores AI stories in the stories table and deletes them with progress and favourite', () => {
    const base = builtinStories()[0]!
    let cache = emptyCache('u')
    const id = uniqueStoryId(cache, 'ai-test-story')
    const story = { ...base, id }
    cache = apply(cache, saveStoryRows(cache, story, NOW))
    expect(rawRow(cache, 'stories', id)).toMatchObject({ source: 'ai', genre: base.genre, title: base.title })
    expect(findStory(cache, id)?.source).toBe('ai')
    expect(uniqueStoryId(cache, id)).toBe(`${id}-2`)
    cache = apply(cache, startStory(cache, story, NOW).rows)
    cache = apply(cache, toggleFavoriteRows(cache, 'story', id, story.title, NOW).rows)
    expect(storyLibrary(cache).find((x) => x.story.id === id)).toMatchObject({ source: 'ai', favorite: true })
    const del = deleteStoryRows(cache, id, NOW)
    expect(del.map((r) => [r.tbl, r.deleted])).toEqual([
      ['stories', true],
      ['story_progress', true],
      ['favorites', true],
    ])
    cache = apply(cache, del)
    expect(findStory(cache, id)).toBeNull()
  })
})

describe('listening', () => {
  it('grades dictation leniently and gap fills like the desktop', () => {
    expect(checkDictation("I can't come at 5.", 'i can not come at five').perfect).toBe(true)
    const c = checkDictation('I really like chocolate.', 'i realy like chocolate')
    expect(c.accepted).toBe(true)
    expect(c.perfect).toBe(false)
    expect(checkDictation('Hello there', 'hello').accepted).toBe(false)
    const gap = buildGaps('Can I have a coffee, please?', lineSeed('t', 0))
    expect(gap.blanks.length).toBeGreaterThan(0)
    expect(checkGap('coffee', 'cofee')).toBe('typo')
    expect(checkGap('coffee', '')).toBe('wrong')
  })

  it('scores dictation, gap and shadow stages', () => {
    const lines = [
      { ...freshLine(), done: true, accepted: true, accuracy: 1, correct: 2, total: 2 },
      { ...freshLine(), done: true, revealed: true, accuracy: 0.5, correct: 1, total: 2 },
    ]
    expect(dictationScore('dictation', lines)).toMatchObject({ correct: 1, total: 2 })
    expect(dictationScore('gap', lines)).toMatchObject({ correct: 3, total: 4 })
    expect(scoreShadow('I like green tea', 'I like tea').score).toBeLessThan(1)
    const s = shadowScoreInput(
      {
        0: { score: 0.9, transcript: 'x', missing: [], self: false, url: '' },
        1: { score: null, transcript: null, missing: [], self: true, url: '' },
        2: { score: 0.4, transcript: 'y', missing: [], self: false, url: '' },
      },
      4,
    )
    expect(s).toMatchObject({ correct: 2, total: 4 })
    expect(s.lines[1]!.accuracy).toBe(1)
  })

  it('submits a stage like listening:submit and summarises the library', () => {
    const track = builtinTracks()[0]!
    let cache = emptyCache('u')
    const res = submitRows(cache, track, { mode: 'gist', correct: 3, total: 4, speed: 1, durationSec: 90 }, NOW, uuid)
    expect(of(res.rows, 'listening_history')[0]!.data).toMatchObject({
      track_id: track.id,
      mode: 'gist',
      correct: 3,
      total: 4,
      accuracy: 0.75,
    })
    expect(res.xp).toBe(XP_RULES.listening_done + Math.round(XP_RULES.listening_done * 0.5 * 0.75))
    expect(of(res.rows, 'activity_log')[0]!.data).toMatchObject({ module: 'listening', ref: track.id })
    expect(of(res.rows, 'skill_levels')).toHaveLength(1)
    cache = apply(cache, res.rows)
    const h = listeningHistory(cache, track.id)
    expect(h).toHaveLength(1)
    const summary = trackLibrary(cache, []).find((t) => t.id === track.id)!
    expect(summary).toMatchObject({ attempts: 1, bestAccuracy: 0.75, modesDone: ['gist'] })
    expect(firstStage(summary.modesDone)).toBe('dictation')
  })

  it('keeps AI tracks on the device per account', () => {
    const kv = memoryKV()
    const track = { ...builtinTracks()[0]!, id: 'ai-test-track' }
    saveAiTrack(kv, 'u1', track, NOW)
    expect(loadAiTracks(kv, 'u2')).toEqual([])
    const list = loadAiTracks(kv, 'u1')
    expect(list).toHaveLength(1)
    expect(findTrack('ai-test-track', list)?.source).toBe('ai')
    expect(trackLibrary(emptyCache('u1'), list).at(-1)?.source).toBe('ai')
    expect(deleteAiTrack(kv, 'u1', 'ai-test-track')).toEqual([])
  })
})
