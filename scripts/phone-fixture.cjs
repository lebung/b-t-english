// Dữ liệu mẫu cho bản điện thoại (PLAN UX 0.9): dựng các dòng đồng bộ bằng chính logic của web/src/lib
// (đóng gói bằng esbuild, chạy trong Node), nên định dạng y như PWA và máy tính tự ghi.
// Bộ "đang ôn" ISTQB giống bên máy tính: 4 đề chuẩn đã nộp, 3 phiên luyện, câu đánh dấu, 1 bài dở, ngày thi sau 30 ngày.
// Dùng: const fx = await buildFixture({ now }); fx.datasets.main → mảng dòng cho phone-fake-cloud.cjs
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const BUNDLE = path.join(ROOT, 'test-results', 'ui-shots', '.phone-fixture.cjs')
const ALIAS = {
  '@core': 'src/core',
  '@shared': 'src/shared',
  '@modules': 'src/modules',
  '@content': 'src/content',
  '@web': 'web/src',
}

// Mã chạy trong Node sau khi đóng gói: chỉ gọi hàm thuần của PWA
const ENTRY = `
import { seeded } from '@modules/istqb/shared/analysis'
import { questionsFromCache, startAttempt, answerItem, submitAttempt } from './web/src/lib/istqb'
import { applyRows, emptyCache } from './web/src/lib/sync'
import { prefsRows, DEFAULT_PREFS } from './web/src/lib/prefs'
import { skipPlacementRows } from './web/src/lib/en-path/journeyCore'
import { roadmapInput, buildRoadmap, roadmapRows } from './web/src/lib/en-path/journeyCore'
import { loadLibrary, loadSyllabus } from './web/src/lib/en-path/journeyContent'
import { createPlanRows } from './web/src/lib/en-path/journeyCore'
import { buildDeck, countDue } from './web/src/lib/review'
import { loadCefrPack } from './web/src/lib/en-core/cefr'
import { importManyRows, levelPackInputs, savedKeys } from './web/src/lib/en-core/vocab'
import { loadPack, gradeObjective, saveRows } from './web/src/lib/en-produce/ielts'
import { pickMock, submitMockRows } from './web/src/lib/cert'
import { newSubmissionRow, feedbackRows, submissions, FeedbackOutputSchema } from './web/src/lib/en-produce/writing'
import { coachSignals, habitStats, adviceContext, offlineAdvice, reportRow as coachReportRow, reportKey as coachReportKey } from './web/src/lib/en-path/coach'
import { generateReport } from './web/src/lib/istqb-analysis/reports'
import { termStats, terminologyAccuracy } from './web/src/lib/glossary'
import { localDateKey } from '@core/dates'
export {
  seeded, questionsFromCache, startAttempt, answerItem, submitAttempt, applyRows, emptyCache, prefsRows, DEFAULT_PREFS,
  skipPlacementRows, roadmapInput, buildRoadmap, roadmapRows, loadLibrary, loadCefrPack, importManyRows,
  loadSyllabus, createPlanRows, buildDeck, countDue,
  levelPackInputs, savedKeys, loadPack, gradeObjective, saveRows, pickMock, submitMockRows, newSubmissionRow,
  feedbackRows, submissions, FeedbackOutputSchema, coachSignals, habitStats, adviceContext, offlineAdvice,
  coachReportRow, coachReportKey, generateReport, termStats, terminologyAccuracy, localDateKey,
}
`

// Đóng gói ENTRY thành một file CommonJS (dựng lại khi web/src mới hơn bản đã đóng gói)
async function bundle() {
  const esbuild = require(require.resolve('esbuild', { paths: [ROOT] }))
  fs.mkdirSync(path.dirname(BUNDLE), { recursive: true })
  const alias = {
    name: 'lq-alias',
    setup(b) {
      b.onResolve({ filter: /^@(core|shared|modules|content|web)\// }, async (args) => {
        const [head, ...rest] = args.path.split('/')
        const res = await b.resolve(`./${path.posix.join(ALIAS[head], ...rest)}`, {
          resolveDir: ROOT,
          kind: args.kind,
        })
        return res.errors.length ? { errors: res.errors } : { path: res.path }
      })
    },
  }
  await esbuild.build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts', sourcefile: 'phone-fixture-entry.ts' },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    outfile: BUNDLE,
    logLevel: 'error',
    plugins: [alias],
    define: { 'import.meta.env': '{}' },
  })
  return BUNDLE
}

const DAY = 86_400_000
const USER_ID = '00000000-0000-4000-8000-0000000000a1'

// uuid cố định theo bộ đếm (định dạng uuid v4 để mọi nơi nhận)
function uuidMaker(prefix) {
  let n = 0
  return () => `${prefix}-0000-4000-8000-${(++n).toString(16).padStart(12, '0')}`
}

// Dựng mọi bộ dữ liệu; now = giờ giả lập của lượt chụp (epoch ms)
async function buildFixture({ now }) {
  process.env.TZ = 'Asia/Ho_Chi_Minh'
  // Hàm của PWA gọi Math.random / crypto.randomUUID: cố định để hai lần chạy ra cùng dữ liệu
  const realRandom = Math.random
  const realUuid = globalThis.crypto.randomUUID
  const rnd = (() => {
    let s = 20261207
    return () => {
      s ^= s << 13
      s ^= s >>> 17
      s ^= s << 5
      return (s >>> 0) / 4294967296
    }
  })()
  const nodeUuid = uuidMaker('0f1x7e00')
  Math.random = rnd
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: nodeUuid, configurable: true, writable: true })
  try {
    await bundle()
    delete require.cache[BUNDLE]
    const L = require(BUNDLE)
    return await build(L, now)
  } finally {
    Math.random = realRandom
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: realUuid, configurable: true, writable: true })
  }
}

async function build(L, nowMs) {
  const meta = { errors: {} }
  const at = (ms) => new Date(ms)
  const uuid = uuidMaker('5eed0000')
  const rng = L.seeded(20261207)
  const step = async (name, fn) => {
    try {
      return await fn()
    } catch (e) {
      meta.errors[name] = String(e && e.stack ? e.stack : e).slice(0, 400)
      return null
    }
  }

  // ── Hồ sơ Tiếng Anh: đã xong onboarding (bỏ bài xếp lớp), lộ trình offline
  let cache = L.emptyCache(USER_ID)
  const englishRows = []
  const add = (rows) => {
    englishRows.push(...rows)
    cache = L.applyRows(cache, rows)
  }
  const t0 = nowMs - 12 * DAY
  await step('profile', async () =>
    add(
      L.skipPlacementRows(cache, at(t0), {
        displayName: 'Minh',
        selfReportedLevel: 'elementary',
        purposes: ['ielts', 'work'],
        interests: ['travel', 'technology'],
        targetCefr: 'B2',
        targetIelts: 6.5,
        dailyMinutes: 20,
        onboardingCompleted: true,
      }),
    ),
  )
  await step('roadmap', async () => {
    const lib = await L.loadLibrary()
    const built = L.buildRoadmap(L.roadmapInput(cache, lib.grammar), null)
    add(L.roadmapRows(cache, built, at(t0 + 60_000), uuid).rows)
  })
  // Từ vựng: 20 từ A1 thêm 12 ngày trước → thẻ đến hạn hôm nay
  await step('vocab', async () => {
    const pack = await L.loadCefrPack()
    const inputs = L.levelPackInputs(pack, L.savedKeys(cache), 'A1', 20)
    const r = L.importManyRows(cache, inputs, at(t0 + 120_000))
    add(r.rows)
    meta.vocabAdded = r.added
  })
  // Kế hoạch hôm nay (máy tính tạo rồi đồng bộ sang): trang Hôm nay có danh sách bài ngay từ ảnh đầu
  await step('plan', async () => {
    const [lib, course] = await Promise.all([L.loadLibrary(), L.loadSyllabus()])
    const now = at(nowMs - 30 * 60_000)
    const due = L.countDue(L.buildDeck(cache, now), now)
    add(L.createPlanRows(cache, { library: lib.items, syllabus: course.syllabus, voa: lib.voa }, due, now))
  })
  // IELTS Listening đã chấm
  await step('ielts', async () => {
    const pack = await L.loadPack()
    const answers = {}
    for (let i = 1; i <= 40; i++) if (i % 3) answers[String(i)] = i % 2 ? 'A' : 'library'
    const g = L.gradeObjective(pack, { skill: 'listening', id: 'lt_test_1', answers, mockId: null })
    const s = L.saveRows(g.draft, 1680, g.score, at(nowMs - 2 * DAY), uuid)
    add(s.rows)
    meta.ielts = s.key
  })
  // Thi thử OCP (Java) đã nộp
  await step('ocp', async () => {
    const qs = L.pickMock(rng)
    const answers = {}
    qs.forEach((q, i) => {
      if (i % 4 !== 3) answers[q.id] = i % 3 ? q.answers : [(q.answers[0] + 1) % q.options.length]
    })
    const out = L.submitMockRows('mock-fixture-1', qs, answers, 3400, at(nowMs - 3 * DAY), uuid)
    add(out.rows)
    const r = out.rows.find((x) => x.tbl === 'lesson_attempts')
    meta.ocp = r ? r.row_key : null
    meta.ocpPercent = out.percent
  })
  // Bài viết có kết quả (phản hồi giả, không gọi AI)
  await step('writing', async () => {
    const text =
      'My name is Minh. I am live in Da Nang with my family. I like travel and learn English every day. My job is tester in a software company. I want to speaking English good for my work.'
    const t = at(nowMs - DAY)
    const sub = L.newSubmissionRow({ prompt: null, taskType: 'sentence', topic: 'Five Sentences About Me', text }, t, uuid())
    add([sub.row])
    const out = L.FeedbackOutputSchema.parse({
      correctedText:
        'My name is Minh. I live in Da Nang with my family. I like travelling and learning English every day. I work as a tester in a software company. I want to speak English well for my work.',
      overallComment: 'Bài viết rõ ý, câu ngắn gọn. Cần chú ý dạng động từ sau "like" và "want".',
      cefrEstimate: 'A2',
      ieltsBandEstimate: 4.5,
      scores: {
        grammar: 5,
        spelling: 9,
        vocabulary: 6,
        sentenceStructure: 6,
        clarity: 8,
        coherence: 7,
        naturalness: 5,
        toneRegister: 7,
      },
      errors: [
        {
          original: 'I am live',
          correction: 'I live',
          category: 'grammar',
          explanationVi: 'Không dùng "am" trước động từ thường ở thì hiện tại đơn.',
          rule: 'Present simple',
        },
        {
          original: 'want to speaking',
          correction: 'want to speak',
          category: 'grammar',
          explanationVi: 'Sau "want to" dùng động từ nguyên mẫu.',
          rule: 'to + infinitive',
        },
      ],
      naturalAlternatives: [{ original: 'My job is tester', better: 'I work as a tester', why: 'Tự nhiên hơn.' }],
      studyTopics: ['Present simple', 'Gerunds after like'],
      newVocabulary: [{ word: 'tester', meaningVi: 'người kiểm thử', example: 'She is a software tester.' }],
    })
    const s = L.submissions(cache).find((x) => x.key === sub.key)
    if (s) add(L.feedbackRows(cache, s, out, at(t.getTime() + 60_000)))
    meta.writing = sub.key
  })

  // ── ISTQB: bộ "đang ôn"
  const questions = L.questionsFromCache(null)
  const attempts = []
  const istqbRows = []
  // Chương mạnh/yếu để kết quả theo chương không đều (như bên máy tính)
  const RANK = { 1: 0, 2: 1, 5: 2, 6: 3, 4: 4, 3: 5 }
  const take = async (mode, o, startMs) => {
    let a = await L.startAttempt({
      mode,
      nonNative: true,
      size: o.size,
      attempts,
      questions: o.questions ?? questions,
      now: at(startMs),
      uuid,
      rng,
      sampleSet: o.sampleSet,
      instant: false,
    })
    const order = a.items
      .map((it, i) => ({ i, ch: Number(it.chapter) }))
      .sort((x, y) => (RANK[x.ch] ?? 9) - (RANK[y.ch] ?? 9) || x.i - y.i)
    const right = new Set(order.slice(0, o.target).map((x) => x.i))
    const upto = o.answer ?? a.items.length
    let elapsed = 0
    for (let i = 0; i < upto; i++) {
      const it = a.items[i]
      const t = 35 + ((i * 17) % 50)
      elapsed += t
      const wrong = it.options
        .map((x) => x.key)
        .filter((k) => !it.correct.includes(k))
        .slice(0, Math.max(1, it.select))
      a = L.answerItem(a, {
        index: i,
        given: right.has(i) ? it.correct : wrong,
        marked: (o.mark ?? []).includes(i),
        timeSec: t,
        elapsedSec: elapsed,
        now: at(startMs + elapsed * 1000),
      })
    }
    if (o.submit === false) return { run: a, record: null }
    const { record, rows } = L.submitAttempt(a, elapsed, at(startMs + elapsed * 1000), uuid)
    attempts.push(record)
    istqbRows.push(...rows)
    return { run: null, record }
  }
  const pct = (r) => (r ? Math.round((r.score / r.maxScore) * 1000) / 10 : null)
  meta.istqb = { exams: [], practice: [], percents: [] }
  await step('istqb', async () => {
    // 12 ngày trước: đề chuẩn 1 + luyện 10 câu; 5 ngày trước: đề 2–4 + luyện 15 câu; hôm nay: luyện 5 câu
    const plan = [
      ['standard', { target: 22, mark: [3, 17, 29] }, nowMs - 12 * DAY],
      ['adaptive', { size: 10, target: 5, mark: [1] }, nowMs - 12 * DAY + 3_600_000],
      ['standard', { target: 25, mark: [3, 17, 29] }, nowMs - 5 * DAY],
      ['standard', { target: 26, mark: [3, 17, 29] }, nowMs - 5 * DAY + 4_000_000],
      ['standard', { target: 28, mark: [3, 17, 29] }, nowMs - 5 * DAY + 8_000_000],
      ['adaptive', { size: 15, target: 10, mark: [1] }, nowMs - 5 * DAY + 12_000_000],
      ['adaptive', { size: 5, target: 3, mark: [1] }, nowMs - 3_600_000],
    ]
    for (const [mode, o, t] of plan) {
      const { record } = await take(mode, o, t)
      if (mode === 'standard') {
        meta.istqb.exams.push(record.id)
        meta.istqb.percents.push(pct(record))
      } else meta.istqb.practice.push(record.id)
    }
  })
  // Báo cáo ISTQB (lời theo luật, không AI) cho đề cuối
  let istqbReportRows = []
  await step('istqbReport', async () => {
    const c = L.applyRows(cache, istqbRows)
    const r = await L.generateReport({
      client: null,
      kind: 'attempt',
      ids: [meta.istqb.exams.at(-1)],
      attempts,
      cache: c,
      terminology: L.terminologyAccuracy(L.termStats(c)),
      now: at(nowMs - 1_800_000),
      errorText: () => 'Ảnh chụp thử: không gọi AI.',
    })
    istqbReportRows = [r.row]
    meta.istqbReport = r.key
  })
  // Bài làm dở: đề chuẩn, trả lời 12 câu (7 đúng), đánh dấu 2; lưu trong máy (localStorage)
  let running = null
  await step('running', async () => {
    const snapshot = attempts.slice()
    const { run } = await take('standard', { target: 7, mark: [4, 9], submit: false, answer: 12 }, nowMs - 20 * 60_000)
    attempts.splice(0, attempts.length, ...snapshot)
    running = run
  })
  // Lượt luyện 5 câu chưa trả lời câu nào (test điện thoại tự chọn đáp án rồi nộp)
  let practice5 = null
  await step('practice5', async () => {
    const snapshot = attempts.slice()
    const { run } = await take('adaptive', { size: 5, target: 0, answer: 0, submit: false }, nowMs - 60_000)
    attempts.splice(0, attempts.length, ...snapshot)
    practice5 = run
  })

  // Hồ sơ tài khoản: ngày thi sau 30 ngày, mục tiêu 10 câu/ngày (đã làm 5), đã qua bước thiết lập hai chế độ
  const examDate = L.localDateKey(at(nowMs + 30 * DAY))
  const prefs = (extra = {}) =>
    L.prefsRows(
      { ...L.DEFAULT_PREFS, setup: { ...L.DEFAULT_PREFS.setup } },
      {
        istqbExamDate: examDate,
        certExamDate: L.localDateKey(at(nowMs + 45 * DAY)),
        dailyQuestions: 10,
        setup: { istqb: true, code: true },
        ...extra,
      },
      at(nowMs - 13 * DAY),
    )

  // Coach: báo cáo tuần (lời khuyên theo quy tắc)
  let coachRows = []
  await step('coach', async () => {
    const c = L.applyRows(cache, istqbRows)
    const today = L.localDateKey(at(nowMs))
    const sig = L.coachSignals(c, at(nowMs))
    const stats = L.habitStats(sig, 'week', 0, today)
    const advice = L.offlineAdvice(stats, L.adviceContext(sig, 'week', today))
    coachRows = [
      L.coachReportRow(
        stats,
        advice,
        { source: 'offline', provider: null, fallbackReason: 'Ảnh chụp thử: không gọi AI.' },
        at(nowMs - 3_000_000),
      ),
    ]
    meta.coachReport = L.coachReportKey('week', stats.key)
  })

  // Đề mẫu giả (câu bịa, như tests/integration/istqb-vi-exam.test.ts): 2 câu chính thức đồng bộ qua tài khoản
  const base = questions.find((q) => q.status === 'approved' && !q.official && q.select === 1)
  const sampleQ = (number, stem, keys, answer, select) => ({
    ...base,
    id: `sample-A-vi-${number}`,
    version: 1,
    stem,
    options: keys.map((key) => ({ key, text: `Phương án ${key}` })),
    answer,
    select,
    official: true,
    source: 'sample-import',
    status: 'approved',
    originLabel: 'Bộ Đề thi Mẫu A (thử)',
    provenance: { sampleSet: 'A', number, lang: 'vi', title: 'Bộ Đề thi Mẫu A' },
    explanation: null,
  })
  const sampleQs = base
    ? [sampleQ(1, 'Câu một?', ['a', 'b', 'c', 'd'], ['c'], 1), sampleQ(6, 'Câu sáu?', ['a', 'b', 'c', 'd', 'e'], ['a', 'e'], 2)]
    : []
  const sampleRows = sampleQs.map((q) => ({
    tbl: 'istqb_questions',
    row_key: `${q.id}@${q.version}`,
    data: { id: q.id, version: q.version, data: JSON.stringify(q) },
    deleted: false,
    client_updated_at: at(nowMs - 2 * DAY).toISOString(),
  }))
  let sampleRun = null
  let sampleResultRows = []
  await step('sample', async () => {
    if (!sampleQs.length) throw new Error('không có câu gốc để dựng đề mẫu')
    const qs = [...questions, ...sampleQs]
    const snapshot = attempts.slice()
    const r1 = await take('sample', { sampleSet: 'A', questions: qs, target: 1, answer: 1, submit: false }, nowMs - 600_000)
    sampleRun = r1.run
    const before = istqbRows.length
    const r2 = await take('sample', { sampleSet: 'A', questions: qs, target: 1 }, nowMs - 900_000)
    sampleResultRows = istqbRows.splice(before)
    attempts.splice(0, attempts.length, ...snapshot)
    meta.sampleResult = r2.record ? r2.record.id : null
  })

  const profileOnly = [...englishRows.filter((r) => /^(user_profile|skill_levels|learning_goals)$/.test(r.tbl)), ...prefs()]
  return {
    userId: USER_ID,
    meta,
    examDate,
    running,
    practice5,
    sampleRun,
    datasets: {
      // Tài khoản mới tinh: chưa có hồ sơ (onboarding)
      fresh: [],
      // Hồ sơ xong, chưa có gì của ISTQB (istqb__home-empty)
      empty: profileOnly,
      // Bộ đầy đủ "đang ôn"
      main: [...englishRows, ...istqbRows, ...istqbReportRows, ...coachRows, ...prefs()],
      // Thêm đề mẫu giả
      sample: [...englishRows, ...istqbRows, ...istqbReportRows, ...coachRows, ...sampleRows, ...prefs()],
      sampleDone: [
        ...englishRows,
        ...istqbRows,
        ...istqbReportRows,
        ...coachRows,
        ...sampleRows,
        ...sampleResultRows,
        ...prefs(),
      ],
    },
  }
}

module.exports = { buildFixture, USER_ID, BUNDLE }

if (require.main === module) {
  buildFixture({ now: Date.parse('2026-12-07T02:00:00.000Z') })
    .then((fx) => {
      const sizes = Object.fromEntries(Object.entries(fx.datasets).map(([k, v]) => [k, v.length]))
      console.log(JSON.stringify({ meta: fx.meta, sizes, running: !!fx.running, practice5: fx.practice5 && fx.practice5.items.length, sampleRun: !!fx.sampleRun }, null, 1))
    })
    .catch((e) => {
      console.error(e)
      process.exit(1)
    })
}
