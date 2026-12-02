// Builds src/modules/istqb/content/ctfl-syllabus.json from the official ISTQB CTFL documents kept on this PC in
// docs/istqb/official/ (not in git, see docs/istqb/README.md). Needs `pdftotext` (xpdf or poppler) on PATH.
//
//   node scripts/istqb/build-syllabus.cjs
//
// What it extracts (short extracts, source acknowledged, as the ISTQB copyright notice allows):
//   - chapters (title, study minutes, keywords), sections and every Learning Objective with its K-level
//   - the exam configuration from Exam Structures & Rules v1.2 and the Tables v1.21
//   - the exam blueprint (questions per LO group), validated against the chapter / K-level totals in the tables
//     AND against the Learning Objectives of the 40 questions in each official Sample Exam A–D.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const root = path.join(__dirname, '..', '..')
const docs = path.join(root, 'docs', 'istqb', 'official')
const out = path.join(root, 'src', 'modules', 'istqb', 'content', 'ctfl-syllabus.json')

const FILES = {
  syllabus: 'ISTQB_CTFL_Syllabus_v4.0.1.pdf',
  rules: 'ISTQB_Exam-Structures-and-Rules_v1.2.pdf',
  tables: 'ISTQB_Exam-Structures-and-Rules-Tables_v1.21.pdf',
  samples: {
    A: 'ISTQB_CTFL_v4.0_Sample-Exam-A-Answers_v1.7.pdf',
    B: 'ISTQB_CTFL_v4.0_Sample-Exam-B-Answers_v1.7.pdf',
    C: 'ISTQB_CTFL_v4.0_Sample-Exam-C-Answers_v1.6.pdf',
    D: 'ISTQB_CTFL_v4.0_Sample-Exam-D-Answers_v1.5.pdf',
  },
}

const text = (file, layout = true) => {
  const p = path.join(docs, file)
  if (!fs.existsSync(p)) {
    console.error(`Missing ${p}. Download the official documents first (docs/istqb/README.md).`)
    process.exit(1)
  }
  return execFileSync('pdftotext', [...(layout ? ['-layout'] : []), p, '-'], { encoding: 'latin1', maxBuffer: 64e6 })
    .replace(/\r\n/g, '\n')
    .replace(/\u0096|\u0097/g, '–')
}
const fail = (msg) => {
  console.error(`✗ ${msg}`)
  process.exit(1)
}

// ---------- syllabus ----------
const syl = text(FILES.syllabus)
const body = syl.slice(syl.search(/^\s*1\. Fundamentals of Testing \S 180 minutes\s*$/m))
if (body.length === syl.length) fail('chapter 1 heading not found')

const chapters = []
for (const m of body.matchAll(/^\s{0,4}([1-6])\. ([A-Z][^\n]*?)(?:\s*\n\s*)?\S (\d+) minutes\s*$/gm)) {
  const n = Number(m[1])
  if (chapters.some((c) => c.n === n)) continue
  chapters.push({ n, title: m[2].replace(/\s+/g, ' ').trim(), minutes: Number(m[3]), at: m.index })
}
if (chapters.length !== 6) fail(`expected 6 chapters, found ${chapters.length}`)

const los = []
for (const [i, c] of chapters.entries()) {
  const part = body.slice(c.at, i + 1 < chapters.length ? chapters[i + 1].at : undefined)
  const kw = /^Keywords\s*\n([\s\S]*?)\n\s*\n/m.exec(part)
  c.keywords = kw
    ? kw[1]
        .replace(/\s*\n\s*/g, ' ')
        .split(/,\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
    : []
  const head = part.slice(part.indexOf(`Learning Objectives for Chapter ${c.n}:`))
  const block = head.slice(0, head.search(new RegExp(`^\\s+${c.n}\\.1\\. `, 'm')))
  c.sections = []
  let section = null
  for (const raw of block.split('\n')) {
    const line = raw.replace(/\s+$/, '')
    const sec = new RegExp(`^${c.n}\\.(\\d)\\.? (.+)$`).exec(line.trim())
    const lo = /^(FL-(\d)\.(\d)\.(\d+))\s+\(K([1-4])\)\s+(.+)$/.exec(line.trim())
    if (lo) {
      los.push({ id: lo[1], chapter: c.n, section: `${lo[2]}.${lo[3]}`, k: Number(lo[5]), text: lo[6].trim() })
    } else if (sec && !line.startsWith('FL-')) {
      section = { id: `${c.n}.${sec[1]}`, title: sec[2].replace(/\s*\(SDLC\)$/, '').trim() }
      c.sections.push(section)
    } else if (
      line.trim() &&
      los.length &&
      !/^(v4\.0\.1|Page|Certified|Foundation|\S International)/.test(line.trim()) &&
      !/^Learning Objectives/.test(line.trim()) &&
      /^\s{6,}\S/.test(raw)
    ) {
      // wrapped LO statement
      los[los.length - 1].text += ` ${line.trim()}`
    }
  }
  delete c.at
}
for (const c of chapters) c.sections = c.sections.filter((s, i, a) => a.findIndex((x) => x.id === s.id) === i)
if (los.length !== 64) fail(`expected 64 Learning Objectives, found ${los.length}`)

// ---------- exam configuration ----------
const rules = text(FILES.rules)
const tables = text(FILES.tables)
const ctflRow = /Foundation CTFL\s+(\d+)\s+(\d+)\s+([\d,]+)\s+(\d+)/.exec(tables)
if (!ctflRow) fail('CTFL row not found in the tables')
const minutes = /Certified Tester Foundation Level v4\.0\s+\d+\s+(?:\d+\s+)?\d+\s+(\d{2})\s+(\d{2,3})\b/.exec(tables)
const exam = {
  questions: Number(ctflRow[1]),
  points: Number(ctflRow[2]),
  passScore: Number(ctflRow[4]),
  passPercent: 65,
  minutes: minutes ? Number(minutes[1]) : NaN,
  minutesNonNative: minutes ? Number(minutes[2]) : NaN,
  rulesVersion: (/Version\s+(1\.\d+)/.exec(rules) ?? [])[1] ?? '1.2',
  tablesVersion: (/Version\s+(1\.\d+)/.exec(tables) ?? [])[1] ?? '1.21',
  minutesPerK: { K1: 1, K2: 1, K3: 3 },
}
if (!/additional 25% time/.test(rules.replace(/\s+/g, ' '))) fail('25% extra-time rule not found')
if (exam.questions !== 40 || exam.passScore !== 26 || exam.minutes !== 60 || exam.minutesNonNative !== 75)
  fail(`unexpected exam row ${JSON.stringify(exam)}`)

// Chapter and K-level totals stated in the tables ("There is a total of N questions required for Chapter X. K1 = a …").
// Only the CTFL v4.0 page: the tables document also covers the other certifications.
const ctflStart = tables.search(/CTFL - Certified Tester Foundation Level v4\.0/)
const ctflEnd = tables.search(/CTFL-AT - Certified Tester Foundation Level Agile Tester/)
if (ctflStart < 0 || ctflEnd < ctflStart) fail('CTFL v4.0 page not found in the tables')
const ctflTables = tables.slice(ctflStart, ctflEnd)
const flat = ctflTables.replace(/\s+/g, ' ')
const totals = {}
for (const m of flat.matchAll(/There is a total of (\d+) questions required for Chapter (\d)\./g))
  totals[m[2]] = { total: Number(m[1]) }
// K counts follow each statement in the right-hand column; read them in order.
const kSeq = [...ctflTables.matchAll(/K([123]) = (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])])
for (let ch = 1; ch <= 6; ch++) {
  const three = kSeq.slice((ch - 1) * 3, ch * 3)
  if (three.length !== 3 || !totals[ch]) fail(`chapter ${ch} totals not found`)
  totals[ch].k = Object.fromEntries(three.map(([k, n]) => [`K${k}`, n]))
}

// LO groups of the CTFL v4.0 blueprint (Tables v1.21, "Question Distribution"). The table layout does not survive
// text extraction reliably, so the groups are written here and checked below against the stated totals and the
// four official sample exams.
const G = (chapter, k, ids, questions) => ({ chapter, k, los: ids.map((x) => `FL-${x}`), questions })
const blueprint = [
  G(1, 1, ['1.1.1', '1.2.2'], 1),
  G(1, 1, ['1.5.2'], 1),
  G(1, 2, ['1.1.2', '1.2.1', '1.2.3'], 1),
  G(1, 2, ['1.3.1'], 1),
  G(1, 2, ['1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5'], 3),
  G(1, 2, ['1.5.1', '1.5.3'], 1),
  G(2, 1, ['2.1.2'], 1),
  G(2, 1, ['2.1.3'], 1),
  G(2, 2, ['2.2.1', '2.2.2'], 1),
  G(2, 2, ['2.2.3', '2.3.1'], 1),
  G(2, 2, ['2.1.1', '2.1.6'], 1),
  G(2, 2, ['2.1.4', '2.1.5'], 1),
  G(3, 1, ['3.1.1', '3.2.1', '3.2.3', '3.2.5'], 2),
  G(3, 2, ['3.1.2', '3.1.3'], 1),
  G(3, 2, ['3.2.2', '3.2.4'], 1),
  G(4, 2, ['4.1.1'], 1),
  G(4, 2, ['4.3.1', '4.3.2', '4.3.3'], 2),
  G(4, 2, ['4.4.1', '4.4.2', '4.4.3'], 2),
  G(4, 2, ['4.5.1', '4.5.2'], 1),
  G(4, 3, ['4.2.1', '4.2.2', '4.2.3', '4.2.4', '4.5.3'], 5),
  G(5, 1, ['5.1.2', '5.1.6', '5.2.1', '5.3.1'], 1),
  G(5, 2, ['5.1.1', '5.1.3'], 1),
  G(5, 2, ['5.1.7', '5.2.2', '5.2.3', '5.2.4'], 2),
  G(5, 2, ['5.3.2', '5.3.3'], 1),
  G(5, 2, ['5.4.1'], 1),
  G(5, 3, ['5.1.4', '5.1.5', '5.5.1'], 3),
  G(6, 2, ['6.1.1'], 1),
  G(6, 1, ['6.2.1'], 1),
]
const loK = new Map(los.map((l) => [l.id, l.k]))
const inGroups = blueprint.flatMap((g) => g.los)
for (const l of los) if (!inGroups.includes(l.id)) fail(`${l.id} is in no blueprint group`)
if (new Set(inGroups).size !== inGroups.length) fail('an LO is in two groups')
for (const g of blueprint)
  for (const id of g.los) if (loK.get(id) !== g.k) fail(`${id} is K${loK.get(id)}, group says K${g.k}`)
for (let ch = 1; ch <= 6; ch++) {
  const gs = blueprint.filter((g) => g.chapter === ch)
  const sum = gs.reduce((s, g) => s + g.questions, 0)
  if (sum !== totals[ch].total) fail(`chapter ${ch}: blueprint ${sum} ≠ tables ${totals[ch].total}`)
  for (const k of [1, 2, 3]) {
    const n = gs.filter((g) => g.k === k).reduce((s, g) => s + g.questions, 0)
    if (n !== totals[ch].k[`K${k}`]) fail(`chapter ${ch} K${k}: blueprint ${n} ≠ tables ${totals[ch].k[`K${k}`]}`)
  }
}
if (blueprint.reduce((s, g) => s + g.questions, 0) !== exam.questions) fail('blueprint does not add up to 40')

// ---------- sample exams: the LO of each of the 40 questions ----------
function answerKey(t) {
  const s = t.search(/^\s*Answer Key\s*$/m)
  const rest = t.slice(s)
  const lines = rest.slice(0, rest.search(/^Version \d/m)).split('\n')
  const hdr = lines.find((l) => /Question\s+Correct Answer/.test(l))
  const cols = [...hdr.matchAll(/Correct Answer/g)].map((m) => m.index)
  const loCols = [...hdr.matchAll(/\bLO\b/g)].map((m) => m.index)
  const rows = []
  for (let c = 0; c < cols.length; c++) {
    const keys = []
    const ids = []
    for (const line of lines) {
      for (const m of line.slice(cols[c] - 2, loCols[c] - 8).matchAll(/\b([a-e](?:\s*,\s*[a-e])*)\b/g))
        keys.push(m[1].replace(/\s/g, ''))
      for (const m of line.slice(loCols[c] - 8, loCols[c] + 6).matchAll(/FL-\d\.\d\.\d/g)) ids.push(m[0])
    }
    ids.forEach((lo, i) => rows.push({ lo, key: keys[i] ?? null }))
  }
  return rows
}
const samples = {}
for (const [x, file] of Object.entries(FILES.samples)) {
  const rows = answerKey(text(file))
  if (rows.length !== 40) fail(`sample exam ${x}: ${rows.length} questions in the answer key`)
  for (const g of blueprint) {
    const n = rows.filter((r) => g.los.includes(r.lo)).length
    if (n !== g.questions)
      fail(`sample exam ${x}: group ${g.los.join(',')} has ${n} questions, blueprint ${g.questions}`)
  }
  samples[x] = rows.map((r, i) => ({ number: i + 1, lo: r.lo }))
}

const result = {
  source: {
    name: 'ISTQB® Certified Tester Foundation Level (CTFL) Syllabus',
    version: '4.0.1',
    date: '2024-09-15',
    url: 'https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/',
    copyright:
      'Extracts from the CTFL v4.0.1 syllabus and the ISTQB Exam Structures & Rules, © International Software Testing Qualifications Board (ISTQB®), used for non-commercial purposes with the source acknowledged. ISTQB® is a registered trademark of the International Software Testing Qualifications Board.',
  },
  exam: { ...exam, structureSource: `Exam Structures & Rules v${exam.rulesVersion}, Tables v${exam.tablesVersion}` },
  chapters,
  los,
  blueprint,
  sampleExamLos: samples,
}
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`)
console.log(
  `✓ ${chapters.length} chapters, ${los.length} LOs, ${blueprint.length} blueprint groups; blueprint matches the tables and sample exams ${Object.keys(samples).join(', ')} → ${path.relative(root, out)}`,
)
