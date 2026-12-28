// Nhóm en-produce trên điện thoại (Viết, Nói, IELTS): logic thuần, dòng lưu như desktop
import { prepareEvidence } from '../../web/src/lib/evidence'
import { describe, expect, it } from 'vitest'
import { type WritingPrompt } from '../../src/shared/content'
import { applyRows, emptyCache, type SyncCache, type PushRow } from '../../web/src/lib/sync'
import {
  buildView,
  catalog,
  deleteRow,
  draftKey,
  feedbackRows,
  FeedbackOutputSchema,
  filterPrompts,
  historyStats,
  newSubmissionRow,
  parseSubmission,
  progressDelta,
  recommend,
  selfCorrectRows,
  submissions,
  submitProgressRows,
  toWritingFeedback,
  writingMinutes,
  type FeedbackOutput,
} from '../../web/src/lib/en-produce/writing'
import { checkFixes, markErrors, wordDiff } from '../../web/src/lib/en-produce/writing-text'
import { xpForActivity } from '../../src/core/game'
import { analysePauses, sumAnalyses } from '../../web/src/lib/en-produce/audio'
import {
  basePrompts,
  buildPronComplete,
  buildSubmit,
  drillAverage,
  estimateFrom,
  feedbackInput,
  feedbackRows as speakingFeedbackRows,
  historySummary,
  lessonStats,
  orderedLessons,
  prepSeconds,
  promptItems,
  pronLesson,
  pronOverview,
  pronPack,
  sessionsOf,
  toSession,
  type FeedbackOut,
} from '../../web/src/lib/en-produce/speaking'
import { creditedSpeakingSeconds, measureSpeaking, samePhoneme } from '../../web/src/lib/en-produce/speaking-core'
import { theoryHtmlToBlocks } from '../../web/src/lib/en-produce/speaking-theory'
import listeningJson from '../../src/content/packs/ielts-bandready/listening.json'
import readingJson from '../../src/content/packs/ielts-bandready/reading.json'
import speakingJson from '../../src/content/packs/ielts-bandready/speaking.json'
import writingJson from '../../src/content/packs/ielts-bandready/writing.json'
import { writingBand } from '../../src/core/ielts'
import {
  attemptsOf,
  chartToText,
  gradeObjective,
  makeRunId,
  mockCards,
  mocksFor,
  mockSectionPath,
  overviewOf,
  parseRunId,
  resultOf,
  saveRows,
  sectionView,
  speakingDraft,
  speakingSteps,
  writingAiInput,
  writingDraft,
  type AiWritingTask,
  type IeltsPack,
  type ListeningTest,
  type ReadingTest,
  type SpeakingSet,
  type WritingPrompt as IeltsWritingPrompt,
} from '../../web/src/lib/en-produce/ielts'
import { pickVoice } from '../../web/src/lib/en-produce/ielts-speech'

// Xưởng viết trên điện thoại: dòng nộp như desktop, gợi ý đề, tiến độ, phản hồi AI, tự sửa
describe('Viết', () => {
  const NOW = new Date('2026-12-04T03:00:00.000Z')
  const prompt = (id: string, cefr: WritingPrompt['cefr'], taskType: WritingPrompt['taskType'] = 'paragraph') =>
    ({
      id,
      taskType,
      cefr,
      title: `T ${id}`,
      instructions: `Write about ${id}.`,
      instructionsVi: `Viết về ${id}.`,
      minWords: 40,
      maxWords: 120,
      hints: ['Use linking words'],
    }) satisfies WritingPrompt

  const feedback: FeedbackOutput = FeedbackOutputSchema.parse({
    correctedText: 'She goes to school. I like it.',
    overallComment: 'Good.',
    cefrEstimate: 'A2',
    ieltsBandEstimate: 4.5,
    scores: {
      grammar: 6,
      spelling: 7,
      vocabulary: 6,
      sentenceStructure: 6,
      clarity: 8,
      coherence: 7,
      naturalness: 6,
      toneRegister: 7,
    },
    errors: [
      {
        original: 'She go',
        correction: 'She goes',
        category: 'grammar',
        explanationVi: 'Thêm -es.',
        rule: 'third person -s',
      },
      { original: 'i', correction: 'I', category: 'spelling', explanationVi: 'Viết hoa I.' },
    ],
  })

  function withSubmission(text = 'She go to school. i like it.'): { cache: SyncCache; key: string } {
    const { key, row } = newSubmissionRow(
      { prompt: prompt('p1', 'A2'), taskType: 'free', topic: '', text },
      NOW,
      'web:1',
    )
    return { cache: applyRows(emptyCache('u'), [row]), key }
  }

  describe('writing submissions', () => {
    it('builds a row with the desktop columns', () => {
      const { row } = newSubmissionRow(
        { prompt: null, taskType: 'journal', topic: ' My day ', text: 'Hello\r\nworld.' },
        NOW,
        'web:x',
      )
      expect(row.tbl).toBe('writing_submissions')
      expect(Object.keys(row.data).sort()).toEqual(
        [
          'created_at',
          'feedback',
          'metrics',
          'original_text',
          'prompt_id',
          'prompt_text',
          'provider',
          'self_corrected_text',
          'task_type',
        ].sort(),
      )
      expect(row.data).toMatchObject({
        prompt_id: null,
        task_type: 'journal',
        prompt_text: 'My day',
        original_text: 'Hello\nworld.',
      })
      expect(JSON.parse(row.data.metrics as string).words).toBe(2)
    })

    it('reads desktop rows whose JSON columns are strings or objects', () => {
      const a = parseSubmission('dev:1', {
        prompt_id: 'p1',
        task_type: 'email',
        prompt_text: '',
        original_text: 'Hi there.',
        self_corrected_text: null,
        feedback: JSON.stringify(toWritingFeedback(feedback)),
        metrics: {
          words: 2,
          sentences: 1,
          avgSentenceLength: 2,
          lexicalDiversity: 1,
          longWordRatio: 0,
          linkingWords: 0,
          heuristicCefr: 'A1',
        },
        provider: 'openai',
        created_at: '2026-01-01T00:00:00Z',
      })
      expect(a?.feedback?.scores.grammar).toBe(6)
      expect(a?.metrics.words).toBe(2)
      expect(parseSubmission('x', { original_text: '' })).toBeNull()
    })

    it('stores feedback without the internal rule and records mistakes', () => {
      const { cache, key } = withSubmission()
      const s = submissions(cache)[0]!
      const rows = feedbackRows(cache, s, feedback, NOW)
      const stored = JSON.parse(rows[0]!.data.feedback as string)
      expect(stored.errors[0]).not.toHaveProperty('rule')
      expect(rows[0]!.data.provider).toBe('gemini')
      expect(rows[0]!.row_key).toBe(key)
      expect(Date.parse(rows[0]!.client_updated_at)).toBeGreaterThan(NOW.getTime())
      const mistakes = rows.filter((r) => r.tbl === 'learner_mistakes')
      expect(mistakes.map((r) => r.data.pattern)).toEqual(['third person -s', 'i → I'])
      const again = feedbackRows(applyRows(cache, rows), s, feedback, NOW).filter((r) => r.tbl === 'learner_mistakes')
      expect(again[0]!.data.count).toBe(2)
      // Bài đã có nhận xét: nhận xét lại vẫn lưu được, không ghi thêm lỗi
      const done = applyRows(cache, rows)
      const second = prepareEvidence(done, feedbackRows(done, submissions(done)[0]!, feedback, NOW))
      expect(second.map((r) => r.tbl)).toEqual(['writing_submissions'])
    })

    it('records XP, activity and skill progress like progress.record', () => {
      const { cache } = withSubmission()
      const { rows, xp } = submitProgressRows(
        cache,
        { key: 'web:1', prompt: prompt('p1', 'A2'), words: 40, score: 6.6, minutes: 3, level: 'A2' },
        NOW,
      )
      expect(xp).toBe(25 + Math.round(25 * 0.5 * 0.66))
      const act = rows.find((r) => r.tbl === 'activity_log')!
      expect(act.data).toMatchObject({
        module: 'writing',
        action: 'writing_submitted',
        skill: 'writing',
        ref: 'web:1',
        xp,
      })
      expect(rows.find((r) => r.tbl === 'xp_events')!.data.source).toBe('writing_submitted')
      expect(rows.find((r) => r.tbl === 'skill_levels')!.data.skill).toBe('writing')
      expect(
        submitProgressRows(cache, { key: 'k', prompt: null, words: 5, score: null, minutes: 1, level: 'B1' }, NOW).xp,
      ).toBe(25)
    })

    it('computes progress delta and minutes as desktop', () => {
      expect(progressDelta(null, 15, null, 'B1')).toBe(0.8)
      expect(progressDelta(prompt('p', 'B2'), 40, 10, 'B1')).toBe(3)
      expect(progressDelta(prompt('p', 'A1'), 20, 5, 'B1')).toBe(0.5)
      expect(writingMinutes(0, 150)).toBe(10)
      expect(writingMinutes(90, 150)).toBe(1.5)
    })

    it('self-correction: offline fix check, skill bonus only on the first good revision', () => {
      const { cache } = withSubmission()
      const s0 = submissions(cache)[0]!
      const fbCache = applyRows(cache, feedbackRows(cache, s0, feedback, NOW))
      const s = submissions(fbCache)[0]!
      const res = selfCorrectRows(fbCache, s, 'She goes to school. I like it.', NOW)
      expect(res.fixed).toEqual([0, 1])
      expect(res.rows.map((r) => r.tbl)).toEqual(['writing_submissions', 'skill_levels'])
      const after = applyRows(fbCache, res.rows)
      const s2 = submissions(after)[0]!
      expect(s2.selfCorrectedText).toBe('She goes to school. I like it.')
      expect(selfCorrectRows(after, s2, 'She goes to school. I like it!', NOW).rows).toHaveLength(1)
      const view = buildView(s2, prompt('p1', 'A2'))
      expect(view.fixes?.remaining).toEqual([])
      expect(view.revisionDiff?.some((o) => o.type === 'insert')).toBe(true)
      expect(view.score).toBe(6.6)
    })

    it('deletes and summarises history', () => {
      const { cache } = withSubmission()
      const s = submissions(cache)[0]!
      expect(historyStats([s])).toMatchObject({ total: 1, avg: null })
      expect(submissions(applyRows(cache, [deleteRow(cache, s, NOW)]))).toEqual([])
    })
  })

  describe('writing catalog', () => {
    const prompts = [
      prompt('a', 'A2'),
      prompt('b', 'B1'),
      prompt('c', 'B2'),
      prompt('d', 'C2'),
      prompt('f', 'B1', 'free'),
    ]

    it('recommends level, level+1, level-1, done prompts last', () => {
      expect(recommend(catalog(prompts, []), 'B1')).toEqual(['b', 'c', 'a'])
      const { cache } = withSubmission()
      const done = submissions(cache).map((s) => ({ ...s, promptId: 'b' }))
      const info = catalog(prompts, done)
      expect(info.find((p) => p.id === 'b')).toMatchObject({ attempts: 1, bestScore: null })
      expect(recommend(info, 'B1')).toEqual(['c', 'a', 'b'])
    })

    it('filters by type, level and text', () => {
      const info = catalog(prompts, [])
      expect(filterPrompts(info, { type: 'free', level: 'all', query: '' }).map((p) => p.id)).toEqual(['f'])
      expect(filterPrompts(info, { type: 'all', level: 'B2', query: '' }).map((p) => p.id)).toEqual(['c'])
      expect(filterPrompts(info, { type: 'all', level: 'all', query: 'về d' }).map((p) => p.id)).toEqual(['d'])
    })

    it('scopes drafts by account and prompt', () => {
      expect(draftKey('u1', null)).not.toBe(draftKey('u2', null))
      expect(draftKey('u1', 'p')).toBe('lq.writing.draft.u1.p')
    })
  })

  describe('writing text helpers (copied from desktop)', () => {
    it('diffs words and marks errors', () => {
      expect(wordDiff('She go home', 'She goes home')).toEqual([
        { type: 'equal', text: 'She ' },
        { type: 'delete', text: 'go ' },
        { type: 'insert', text: 'goes ' },
        { type: 'equal', text: 'home' },
      ])
      const marked = markErrors('i think i can', [{ original: 'i' }])
      expect(marked[0]).toEqual({ text: 'i', errorIndex: 0 })
      expect(checkFixes([{ original: 'i', correction: 'I' }], 'I think')).toEqual({ fixed: [0], remaining: [] })
    })
  })
})

// Phòng nói trên điện thoại: phiên nói như desktop, XP/kỹ năng, nhận xét AI, lộ trình phát âm, đo quãng nghỉ
describe('Nói', () => {
  const NOW = new Date('2026-12-04T03:00:00.000Z')
  const analysis = { durationSec: 20, speakingSec: 15, pauseCount: 2, longestPauseSec: 0.8 }
  const withRows = (rows: PushRow[], cache: SyncCache = emptyCache('u')) => applyRows(cache, rows)
  const byTbl = (rows: PushRow[], tbl: string) => rows.filter((r) => r.tbl === tbl)

  describe('speaking content', () => {
    it('merges built-in prompts with Cadence scenarios', () => {
      const all = basePrompts()
      expect(all.some((p) => p.source === 'builtin' && p.kind === 'shadowing')).toBe(true)
      const cadence = all.filter((p) => p.source === 'cadence')
      expect(cadence.length).toBeGreaterThan(0)
      expect(cadence[0]!.id.startsWith('cadence-')).toBe(true)
      expect(cadence[0]!.scenario?.turns.length).toBe(cadence[0]!.sentences.length)
    })

    it('gives IELTS Part 2 one minute to prepare, Part 3 fifteen seconds, others twenty', () => {
      expect(prepSeconds({ kind: 'ielts', title: 'IELTS Part 2: a place' })).toBe(60)
      expect(prepSeconds({ kind: 'ielts', title: 'IELTS Part 3 discussion' })).toBe(15)
      expect(prepSeconds({ kind: 'challenge', title: 'x' })).toBe(20)
    })
  })

  describe('speaking sessions', () => {
    it('saves a session row with the desktop columns, activity, XP and skill progress', () => {
      const res = buildSubmit(
        null,
        {
          mode: 'shadowing',
          promptId: 'sp-shadow-greetings',
          prompt: 'Nice to meet you.',
          target: 'Nice to meet you.',
          transcript: 'nice to meet you',
          analysis,
          title: 'Shadowing: Everyday Greetings',
        },
        NOW,
        'web:s1',
      )
      const [session] = byTbl(res.rows, 'speaking_sessions')
      expect(session!.row_key).toBe('web:s1')
      expect(Object.keys(session!.data).sort()).toEqual(
        ['created_at', 'feedback', 'measured', 'mode', 'prompt', 'prompt_id', 'provider', 'transcript'].sort(),
      )
      expect(typeof session!.data.measured).toBe('string')
      expect(res.score).toBe(1)
      expect(res.session.measured.wordAccuracy).toBe(1)
      const minutes = Math.max(0.2, Math.round((20 / 60) * 10) / 10)
      expect(res.xp).toBe(xpForActivity('speaking_done', { minutes, score: 1 }))
      const [act] = byTbl(res.rows, 'activity_log')
      expect(act!.data).toMatchObject({
        module: 'speaking',
        action: 'speaking_done',
        skill: 'speaking',
        ref: 'sp-shadow-greetings',
        xp: res.xp,
      })
      expect(byTbl(res.rows, 'xp_events')[0]!.data.amount).toBe(res.xp)
      // 15 s có tiếng: 0.5 + (15/45) * (1 + 1 * 1.5) = 1.33 → 1.3
      expect(byTbl(res.rows, 'skill_levels')[0]!.data).toMatchObject({ skill: 'speaking', score: 1.3 })
    })

    it('keeps a session without transcript (AI failed) and uses the mode as ref', () => {
      const res = buildSubmit(
        null,
        { mode: 'challenge', promptId: null, prompt: 'Talk', transcript: null, analysis, title: 'x' },
        NOW,
      )
      expect(res.score).toBeNull()
      expect(res.session.transcript).toBe('')
      expect(byTbl(res.rows, 'activity_log')[0]!.data.ref).toBe('challenge')
    })

    it('reads sessions from the cache whether JSON columns are strings or objects', () => {
      const measured = { durationSec: 10, speakingSec: 8, wordAccuracy: 0.5 }
      const s = toSession('dev:1', { mode: 'repeat', prompt_id: 'p', measured, feedback: null, created_at: 'a' })
      expect(s.measured.wordAccuracy).toBe(0.5)
      expect(s.measured.missingWords).toEqual([])
      const fromString = toSession('dev:2', { mode: 'repeat', measured: JSON.stringify(measured), feedback: 'bad' })
      expect(fromString.measured.speakingSec).toBe(8)
      expect(fromString.feedback).toBeNull()
    })

    it('counts attempts and best score per prompt', () => {
      const a = buildSubmit(
        null,
        {
          mode: 'repeat',
          promptId: 'sp-repeat-numbers-time',
          prompt: 'The train leaves at half past seven.',
          target: 'The train leaves at half past seven.',
          transcript: 'the train leaves at seven',
          analysis,
          title: 't',
        },
        NOW,
      )
      const cache = withRows(a.rows)
      expect(sessionsOf(cache)).toHaveLength(1)
      const item = promptItems(cache).find((p) => p.id === 'sp-repeat-numbers-time')!
      expect(item.attempts).toBe(1)
      expect(item.bestScore).toBeCloseTo(5 / 7, 2)
      expect(historySummary(sessionsOf(cache))).toMatchObject({ count: 1, minutes: 0 })
    })

    it('stores AI feedback without mistakePatterns and records mistakes', () => {
      const a = buildSubmit(
        null,
        { mode: 'ielts', promptId: null, prompt: 'Describe', transcript: 'she go to work', analysis, title: 'x' },
        NOW,
        'web:s2',
      )
      const cache = withRows(a.rows)
      const s = sessionsOf(cache)[0]!
      expect(feedbackInput(cache, s, null)).toMatchObject({ mode: 'ielts', target: null, transcript: 'she go to work' })
      const out: FeedbackOut = {
        pronunciation: { score: 6, notes: [] },
        fluency: { score: 5, notes: [] },
        grammar: { score: 5, corrections: [{ original: 'she go', better: 'she goes', explanationVi: 'ngôi ba' }] },
        vocabulary: { score: 6, suggestions: [] },
        naturalVersion: 'She goes to work.',
        encouragement: 'Tốt lắm',
        cefrEstimate: 'A2',
        mistakePatterns: [
          { category: 'grammar', pattern: 'missing third-person -s', example: 'she go', correction: 'she goes' },
        ],
      }
      const res = speakingFeedbackRows(cache, s, out, NOW)
      const row = byTbl(res.rows, 'speaking_sessions')[0]!
      expect(row.row_key).toBe('web:s2')
      expect(JSON.parse(String(row.data.feedback))).not.toHaveProperty('mistakePatterns')
      expect(row.data.provider).toBe('gemini')
      expect(row.data.transcript).toBe('she go to work')
      expect(byTbl(res.rows, 'learner_mistakes')[0]!.row_key).toBe('grammar:missing third-person -s')
      expect(res.session.feedback?.cefrEstimate).toBe('A2')
    })

    it('credits speaking time from the transcript when voice time is unknown', () => {
      const m = measureSpeaking(
        { durationSec: 30, speakingSec: 0, pauseCount: 0, longestPauseSec: 0 },
        'a b c d e',
        null,
      )
      expect(m.wordsPerMinute).toBeNull()
      expect(creditedSpeakingSeconds(m, 'a b c d e')).toBe(2)
    })
  })

  describe('pronunciation path', () => {
    const pack = pronPack()!

    it('loads the Cadence pack and sanitises theory markup', () => {
      expect(pack).not.toBeNull()
      expect(theoryHtmlToBlocks('<h2>Hi</h2><p>a <script>x</script><strong>b</strong></p>')).toEqual([
        { type: 'heading', runs: [{ text: 'Hi' }] },
        { type: 'paragraph', runs: [{ text: 'a ' }, { text: 'b', strong: true }] },
      ])
    })

    it('completes a practice lesson like desktop and marks exams done only from 70%', () => {
      const lessons = orderedLessons(pack)
      const practice = lessons.find((x) => x.lesson.type === 'practice')!.lesson
      const exam = lessons.find((x) => x.lesson.type === 'exam')!.lesson
      const r = buildPronComplete(
        pack,
        null,
        { lessonId: practice.id, score: 0.456, durationSec: 90, speakingSec: 12, words: [] },
        NOW,
      )!
      expect(r.score).toBe(0.46)
      expect(r.passed).toBe(true)
      const [att] = byTbl(r.rows, 'lesson_attempts')
      expect(att!.data).toMatchObject({ module: 'speaking', content_ref: practice.id, score: 0.46, duration_sec: 90 })
      expect(JSON.parse(String(att!.data.details))).toEqual({
        kind: 'pronunciation',
        type: 'practice',
        words: [],
        speakingSec: 12,
      })
      expect(r.xp).toBe(xpForActivity('speaking_done', { minutes: 1.5, score: 0.46 }))
      expect(byTbl(r.rows, 'activity_log')[0]!.data.title).toBe(`Pronunciation · ${practice.title}`)

      const low = buildPronComplete(
        pack,
        null,
        { lessonId: exam.id, score: 0.6, durationSec: 60, speakingSec: 5 },
        NOW,
      )!
      expect(low.passed).toBe(false)
      let cache = withRows([...r.rows, ...low.rows])
      expect(lessonStats(cache).get(exam.id)).toEqual({ attempts: 1, best: 0.6 })
      const ov = pronOverview(pack, cache)
      const sum = (id: string) => ov.modules.flatMap((m) => m.lessons).find((l) => l.id === id)!
      expect(sum(practice.id).completed).toBe(true)
      expect(sum(exam.id).completed).toBe(false)
      const high = buildPronComplete(
        pack,
        cache,
        { lessonId: exam.id, score: 0.8, durationSec: 60, speakingSec: 5 },
        NOW,
      )!
      cache = withRows(high.rows, cache)
      expect(
        pronOverview(pack, cache)
          .modules.flatMap((m) => m.lessons)
          .find((l) => l.id === exam.id)!.completed,
      ).toBe(true)
      expect(high.bestScore).toBe(0.8)
    })

    it('builds a lesson view with neighbours and theory scoring 1', () => {
      const lessons = orderedLessons(pack)
      const second = pronLesson(pack, null, lessons[1]!.lesson.id)!
      expect(second.prevLessonId).toBe(lessons[0]!.lesson.id)
      expect(second.passScore).toBe(0.7)
      const theory = lessons.find((x) => x.lesson.type === 'theory')!.lesson
      expect(
        buildPronComplete(pack, null, { lessonId: theory.id, score: 0, durationSec: 0, speakingSec: 0 }, NOW)!.score,
      ).toBe(1)
      expect(pronLesson(pack, null, 'nope')).toBeNull()
    })

    it('aligns the AI estimate with accent-tolerant phoneme matching', () => {
      expect(samePhoneme('ɹ', 'r')).toBe(true)
      const est = estimateFrom('think', 'θɪŋk', 'sink', {
        heardIpa: 's ɪ ŋ k',
        confidence: 'medium',
        tipVi: 'Đặt lưỡi giữa răng',
      })
      expect(est.score).toBe(0.75)
      expect(est.alignment.substitutions).toBe(1)
      expect(drillAverage([1, undefined, 0.5, 0.5])).toBe(0.5)
    })
  })

  describe('pause analysis', () => {
    it('measures voiced time and long pauses from samples', () => {
      const rate = 1000
      const tone = (sec: number) => Array.from({ length: sec * rate }, (_, i) => Math.sin(i) * 0.5)
      const silence = (sec: number) => Array.from({ length: sec * rate }, () => 0)
      const samples = Float32Array.from([...silence(0.5), ...tone(1), ...silence(0.6), ...tone(1), ...silence(0.5)])
      const a = analysePauses(samples, rate)
      expect(a.durationSec).toBe(3.6)
      expect(a.pauseCount).toBe(1)
      expect(a.speakingSec).toBeGreaterThan(1.8)
      expect(a.longestPauseSec).toBeGreaterThanOrEqual(0.5)
      expect(sumAnalyses([a, a]).pauseCount).toBe(2)
    })
  })
})

// IELTS trên điện thoại: dựng đề, chấm Nghe/Đọc, gộp kết quả AI Viết/Nói, dòng lưu và tổng quan như desktop
describe('IELTS', () => {
  const pack: IeltsPack = {
    listening: (listeningJson as unknown as { tests: ListeningTest[] }).tests,
    reading: (readingJson as unknown as { tests: ReadingTest[] }).tests,
    writing: (writingJson as unknown as { prompts: IeltsWritingPrompt[] }).prompts,
    speaking: (speakingJson as unknown as { sets: SpeakingSet[] }).sets,
  }
  const now = new Date('2026-12-04T03:00:00.000Z')
  let seq = 0
  const uuid = () => `web:test-${++seq}`

  describe('IELTS mocks and sections', () => {
    it('builds full mocks like the desktop (Academic n uses listening n and reading n)', () => {
      const ac = mocksFor(pack, 'academic')
      const gt = mocksFor(pack, 'general')
      expect(ac.length).toBe(
        Math.min(pack.listening.length, pack.reading.filter((r) => r.format === 'academic').length),
      )
      expect(gt.length).toBe(Math.min(pack.listening.length, pack.reading.filter((r) => r.format === 'general').length))
      expect(ac[0]!.listening.id).toBe(pack.listening[0]!.id)
      expect(ac[0]!.task1.task).toBe('ac1')
      expect(gt[0]!.task1.task).toBe('gt1')
      expect(ac[0]!.task2.task).toBe('task2')
      const cards = mockCards(pack, 'academic', [])
      expect(cards[0]).toMatchObject({ n: 1, lastOverall: null, listening: ac[0]!.listening.title })
      expect(mockSectionPath(cards[0]!, 'writing', 'ma1-abcdefgh')).toBe(
        `/ielts/test/writing/${cards[0]!.task1}?task2=${cards[0]!.task2}&mock=ma1-abcdefgh`,
      )
    })

    it('hides answers in section views and pairs writing tasks', () => {
      const v = sectionView(pack, { skill: 'listening', id: pack.listening[0]!.id, format: 'academic' })
      expect(v.skill).toBe('listening')
      const q = v.skill === 'listening' ? v.parts[0]!.groups[0]!.questions[0]! : null
      expect(q && 'answers' in q).toBe(false)
      const t1 = pack.writing.find((w) => w.task === 'ac1')!
      const t2 = pack.writing.find((w) => w.task === 'task2')!
      const w = sectionView(pack, { skill: 'writing', id: t1.id, task2: t2.id, format: 'academic' })
      expect(w).toMatchObject({
        skill: 'writing',
        id: `${t1.id}+${t2.id}`,
        minutes: 60,
        title: 'Writing Task 1 + Task 2',
      })
      expect(() => sectionView(pack, { skill: 'writing', id: t2.id, task2: t1.id, format: 'academic' })).toThrow()
      expect(() => sectionView(pack, { skill: 'reading', id: 'nope', format: 'academic' })).toThrow('Không tìm thấy')
    })

    it('grades Listening/Reading with word limits and converts to a band', () => {
      const test = pack.reading[0]!
      const all: Record<string, string> = {}
      for (const p of test.passages)
        for (const g of p.groups) for (const q of g.questions) all[String(q.n)] = q.answers[0]!
      const full = gradeObjective(pack, { skill: 'reading', id: test.id, answers: all, mockId: null })
      expect(full.draft.raw).toBe(full.draft.outOf)
      expect(full.draft.band).toBe(9)
      expect(full.score).toBe(1)
      const empty = gradeObjective(pack, { skill: 'reading', id: test.id, answers: {}, mockId: 'ma1-xxxxxxxx' })
      expect(empty.draft.raw).toBe(0)
      expect(empty.draft.review.every((r) => !r.correct && r.where.startsWith('Passage'))).toBe(true)
      expect(empty.draft.mockId).toBe('ma1-xxxxxxxx')
      const lt = pack.listening[0]!
      const g = lt.parts[0]!.groups.find((x) => x.wordLimit && !x.options)!
      const q = g.questions[0]!
      const over = gradeObjective(pack, {
        skill: 'listening',
        id: lt.id,
        answers: { [q.n]: `${q.answers[0]} and many more extra words here` },
        mockId: null,
      })
      expect(over.draft.review.find((r) => r.n === q.n)!.correct).toBe(false)
    })

    it('describes Task 1 charts in words for the AI examiner', () => {
      const chart = {
        kind: 'bar',
        title: 'Sales',
        unit: '%',
        x_axis: { categories: ['2000', '2010'] },
        series: [{ name: 'A', values: [1, 2] }],
      }
      expect(chartToText(chart)).toBe('bar: Sales (%)\nA: 2000 1; 2010 2')
      const t1 = pack.writing.find((w) => w.task === 'ac1' && w.chart)!
      const v = sectionView(pack, { skill: 'writing', id: t1.id, format: 'academic' })
      const input = writingAiInput(v.skill === 'writing' ? [{ w: v.tasks[0]!, text: 'hello' }] : [])
      expect(input.tasks[0]!.data.length).toBeGreaterThan(10)
      expect(input.tasks[0]!.data.length).toBeLessThanOrEqual(4000)
    })
  })

  const crit = (band: number) => ({ band, commentVi: 'ok' })
  const aiTask = (task: AiWritingTask['task'], band: number): AiWritingTask => ({
    task,
    achievement: crit(band),
    coherence: crit(band),
    lexical: crit(band),
    grammar: crit(band),
    strengthsVi: 's',
    improveVi: 'i',
    upgrades: [],
  })

  describe('IELTS AI results and saved rows', () => {
    const t1 = pack.writing.find((w) => w.task === 'ac1')!
    const t2 = pack.writing.find((w) => w.task === 'task2')!
    const view = sectionView(pack, { skill: 'writing', id: t1.id, task2: t2.id, format: 'academic' })
    const tasks = view.skill === 'writing' ? view.tasks : []

    it('combines Task 1 and Task 2 (Task 2 counts double) and caps near-empty answers', () => {
      const long = 'word '.repeat(260)
      const r = writingDraft(
        [
          { w: tasks[0]!, text: 'too short to count' },
          { w: tasks[1]!, text: long },
        ],
        [aiTask('ac1', 6), aiTask('task2', 7)],
        null,
      )
      expect(r.draft.writing![0]!.band).toBe(1)
      expect(r.draft.writing![1]!.band).toBe(7)
      expect(r.draft.band).toBe(writingBand(1, 7))
      expect(r.draft.writing![0]!.criteria.map((c) => c.key)).toEqual(['TA', 'CC', 'LR', 'GRA'])
      expect(r.draft.testId).toBe(`${t1.id}+${t2.id}`)
    })

    it('gives band 0 for silent speaking and sums voiced seconds', () => {
      const set = pack.speaking[0]!
      expect(speakingSteps(set).filter((s) => s.bullets)).toHaveLength(1)
      const ans = [
        {
          part: 1 as const,
          question: 'q',
          transcript: '',
          durationSec: 5,
          speakingSec: 2,
          pauseCount: 0,
          longestPauseSec: 0,
        },
      ]
      const r = speakingDraft(
        set,
        ans,
        {
          fluency: crit(5),
          lexical: crit(5),
          grammar: crit(5),
          pronunciation: crit(5),
          strengthsVi: 's',
          improveVi: 'i',
        },
        null,
      )
      expect(r.draft.band).toBe(0)
      expect(r.speakingSec).toBe(2)
      expect(r.draft.title).toBe(`Speaking: ${set.title}`)
    })

    it('saves lesson_attempts with the desktop details format plus activity and XP', () => {
      const g = gradeObjective(pack, { skill: 'reading', id: pack.reading[0]!.id, answers: {}, mockId: null })
      const out = saveRows(g.draft, 1800, 0.5, now, uuid)
      const [attempt, activity, xp] = out.rows
      expect(attempt).toMatchObject({ tbl: 'lesson_attempts', row_key: out.key })
      expect(attempt!.data).toMatchObject({
        module: 'ielts',
        content_ref: `reading:${pack.reading[0]!.id}`,
        score: g.draft.band,
        duration_sec: 1800,
      })
      const details = JSON.parse(String(attempt!.data.details)) as { result: { reward: null; attemptId: number } }
      expect(details.result).toMatchObject({ reward: null, attemptId: 0, skill: 'reading' })
      const want = xpForActivity('reading_done', { score: 0.5, minutes: 30 })
      expect(activity!.data).toMatchObject({
        module: 'ielts',
        action: 'reading_done',
        skill: 'reading',
        minutes: 30,
        xp: want,
        ref: `ielts:reading:${pack.reading[0]!.id}`,
        title: `IELTS ${g.draft.title}`,
      })
      expect(xp).toMatchObject({ tbl: 'xp_events', data: { amount: want, source: 'reading_done' } })
    })

    it('builds the overview from cached attempts and finds finished mocks', () => {
      const run = makeRunId('general', 2, () => 0.123456789)
      expect(parseRunId(run)).toEqual({ format: 'general', n: 2 })
      expect(parseRunId('free')).toBeNull()
      const bands = { listening: 6, reading: 6.5, writing: 6, speaking: 7 }
      const rows = (['listening', 'reading', 'writing', 'speaking'] as const).flatMap(
        (skill, i) =>
          saveRows(
            {
              skill,
              testId: `t-${skill}`,
              title: skill,
              band: bands[skill],
              raw: null,
              outOf: null,
              review: [],
              writing: null,
              speaking: null,
              note: '',
              mockId: run,
            },
            600,
            0.7,
            new Date(now.getTime() + i * 1000),
            uuid,
          ).rows,
      )
      // Dòng desktop của mảng khác không được tính
      rows.push({
        tbl: 'lesson_attempts',
        row_key: 'dev:1',
        data: { module: 'speaking', details: '{}', created_at: now.toISOString() },
        deleted: false,
        client_updated_at: now.toISOString(),
      })
      const cache = applyRows(emptyCache('u'), rows)
      const attempts = attemptsOf(cache)
      expect(attempts).toHaveLength(4)
      const o = overviewOf(attempts)
      expect(o.latest).toEqual(bands)
      expect(o.estimate).toBe(6.5)
      expect(o.results).toHaveLength(1)
      expect(o.results[0]).toMatchObject({ mockId: run, n: 2, format: 'general', overall: 6.5 })
      expect(o.attempts[0]!.skill).toBe('speaking')
      expect(resultOf(cache, attempts[0]!.key)?.skill).toBe('listening')
      expect(resultOf(cache, 'dev:1')).toBeNull()
      expect(mockCards(pack, 'general', o.results)[1]!.lastOverall).toBe(6.5)
    })
  })

  describe('IELTS listening voices', () => {
    it('picks a voice by accent and gender', () => {
      const voices = [
        { lang: 'en-US', name: 'Samantha' },
        { lang: 'en-GB', name: 'Kate' },
        { lang: 'en-GB', name: 'Daniel' },
        { lang: 'en-AU', name: 'Karen' },
      ]
      expect(pickVoice(voices, 'en-GB', 'male')).toBe(2)
      expect(pickVoice(voices, 'en-GB', 'female')).toBe(1)
      expect(pickVoice(voices, 'en-AU')).toBe(3)
      expect(pickVoice(voices, 'en-IE', 'female')).toBe(0)
      expect(pickVoice([], 'en-GB')).toBe(-1)
    })
  })
})
