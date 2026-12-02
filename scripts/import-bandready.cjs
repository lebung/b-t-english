// Imports the BandReady IELTS-format practice bank (CC0-1.0, https://github.com/Luxshan2000/ielts-prep,
// content/core-en) into src/content/packs/ielts-bandready/ for the IELTS mock-test module.
//
//   git clone --depth 1 https://github.com/Luxshan2000/ielts-prep.git <dir>
//   node scripts/import-bandready.cjs <dir>
//
// Keeps what a mock test needs: the 12 reading tests (8 Academic, 4 General Training), the 7 listening tests
// (scripts with speakers, accents and pauses for text-to-speech), the writing prompts (Task 1 charts, letters,
// Task 2) and the linked speaking sets (Part 1, 2, 3). Teaching notes are dropped except each question's
// explanation and evidence. All material is original practice content, not official IELTS material.
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')

const src = process.argv[2]
const core = src && path.join(src, 'content', 'core-en')
if (!core || !fs.existsSync(path.join(core, 'manifest.json'))) {
  console.error('Usage: node scripts/import-bandready.cjs <path to a clone of Luxshan2000/ielts-prep>')
  process.exit(1)
}
const manifest = JSON.parse(fs.readFileSync(path.join(core, 'manifest.json'), 'utf8'))
if (manifest.license !== 'CC0-1.0') throw new Error(`unexpected license ${manifest.license}`)
const rd = (name) =>
  fs
    .readFileSync(path.join(core, 'data', `${name}.jsonl`), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l))
const svg = (rel) => fs.readFileSync(path.join(core, rel), 'utf8').replace(/\r\n/g, '\n').trim()
let commit = 'unknown'
try {
  commit = execFileSync('git', ['-C', src, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
} catch {
  /* not a git checkout */
}

const FIXED = {
  true_false_not_given: ['TRUE', 'FALSE', 'NOT GIVEN'],
  yes_no_not_given: ['YES', 'NO', 'NOT GIVEN'],
}
const opts = (o) => (Array.isArray(o) ? o : Object.entries(o).map(([key, text]) => ({ key, text })))

// ---------- reading ----------
const passages = new Map(rd('reading_passages').map((p) => [p.id, p]))
const reading = rd('reading_tests').map((t) => ({
  id: t.id,
  format: t.format === 'academic' ? 'academic' : 'general',
  title: t.title,
  passages: [t.p1_id, t.p2_id, t.p3_id].map((pid) => {
    const p = passages.get(pid)
    if (!p) throw new Error(`missing passage ${pid}`)
    const j = p.passage_json
    return {
      id: p.id,
      title: j.title,
      wordCount: p.word_count,
      texts: j.texts.map((x) => ({
        id: x.id,
        heading: x.heading ?? null,
        paragraphs: x.paragraphs.map((q) => ({ id: q.id, text: q.text })),
      })),
      groups: j.question_groups.map((g, gi) => {
        const layout = g.layout ? { ...g.layout } : null
        if (layout?.kind === 'diagram' && layout.image) {
          layout.svg = svg(layout.image)
          delete layout.image
        }
        return {
          id: `${p.id}-${g.id ?? gi}`,
          type: g.type,
          instructions: g.instructions_extra ?? '',
          wordLimit: g.word_limit ? { words: g.word_limit.max_words, numbers: !!g.word_limit.numbers_allowed } : null,
          allowReuse: !!g.allow_reuse,
          options: FIXED[g.type] ? FIXED[g.type].map((k) => ({ key: k, text: k })) : g.options ? opts(g.options) : null,
          layout,
          questions: g.questions.map((q) => ({
            n: q.number,
            prompt: q.prompt,
            options: q.options ? opts(q.options) : null,
            answers: q.answers.map((a) => String(a.value)),
            explanation: q.explanation ?? '',
            evidence: q.evidence_quote ?? '',
            paragraphs: q.anchor_paragraphs ?? [],
          })),
        }
      }),
    }
  }),
}))

// ---------- listening ----------
const scripts = new Map(rd('listening_scripts').map((s) => [s.id, s]))
const ACCENT = { uk: 'en-GB', us: 'en-US', au: 'en-AU' }
const genderOf = (sp) => (/^.f_/.test(sp.voice) || /female/.test(sp.role) ? 'female' : 'male')
const listening = rd('listening_tests').map((t) => ({
  id: t.id,
  title: t.title,
  parts: [t.p1_id, t.p2_id, t.p3_id, t.p4_id].map((sid) => {
    const s = scripts.get(sid)
    if (!s) throw new Error(`missing script ${sid}`)
    const j = s.script_json
    return {
      id: s.id,
      part: j.part,
      title: j.title,
      scenario: j.scenario ?? '',
      speakers: j.speakers.map((sp) => ({
        id: sp.id,
        name: sp.name,
        gender: genderOf(sp),
        accent: ACCENT[sp.accent] ?? 'en-GB',
      })),
      lines: j.lines.map((l) => ({ speaker: l.speaker, text: l.text, pauseMs: l.pause_after_ms ?? 0 })),
      groups: j.groups.map((g, gi) => {
        const qs = g.questions.map((n) => {
          const q = j.questions.find((x) => x.n === n)
          if (!q) throw new Error(`${s.id}: missing question ${n}`)
          return q
        })
        const first = qs[0]
        const asset = qs.find((q) => q.asset?.src)?.asset
        // matching / multiple choice: the same option box for the group, or per-question options
        const shared = qs.every((q) => q.options && JSON.stringify(q.options) === JSON.stringify(first.options))
        return {
          id: `${s.id}-${g.id ?? gi}`,
          type: g.type ?? first.type,
          instructions: g.instruction ?? first.instruction ?? '',
          wordLimit: first.word_limit
            ? { words: first.word_limit.words, numbers: (first.word_limit.numbers ?? 1) > 0 }
            : null,
          allowReuse: false,
          options: shared && qs.length > 1 ? opts(first.options) : null,
          layout: asset ? { kind: 'diagram', svg: svg(asset.src), alt: asset.alt ?? '' } : null,
          questions: qs.map((q) => ({
            n: q.n,
            prompt: q.prompt,
            options: q.options && !(shared && qs.length > 1) ? opts(q.options) : null,
            answers: q.answers.flat().map(String),
            explanation: q.explanation ?? '',
            evidence: q.teaching?.answer_quote ?? '',
            paragraphs: [],
            cueLine: q.cue_line_index ?? null,
          })),
        }
      }),
    }
  }),
}))

// ---------- writing ----------
const writing = rd('writing_prompts').map((p) => ({
  id: p.id,
  task: p.task_type === 'task2' ? 'task2' : p.task_type === 'ac_task1' ? 'ac1' : 'gt1',
  genre: p.genre ?? null,
  difficulty: p.difficulty ?? 1,
  prompt: p.prompt_text,
  chart: p.chart_spec ?? null,
  bullets: p.letter_bullets ?? null,
  models: (p.teaching_json?.model_answers ?? []).map((m) => ({
    band: m.band_target ?? null,
    label: m.label ?? '',
    words: m.word_count ?? null,
    text: m.text,
  })),
}))

// ---------- speaking ----------
const cards = new Map(rd('speaking_cards').map((c) => [c.id, c.payload_json]))
const speaking = rd('card_sets').map((s) => {
  const pl = s.payload_json
  const p2 = cards.get(pl.part2_card_id)
  const p3 = cards.get(pl.part3_card_id)
  return {
    id: s.id,
    title: s.title,
    part1: pl.part1_card_ids.map((id) => ({ topic: cards.get(id).topic, questions: cards.get(id).questions })),
    part2: { topic: p2.cue_card.topic, bullets: p2.cue_card.bullets, followUp: p2.cue_card.rounding_off ?? [] },
    part3: (p3.part3_themes ?? []).map((th) => ({ title: th.title, questions: th.questions })),
  }
})

// ---------- write ----------
const outDir = path.join(__dirname, '..', 'src', 'content', 'packs', 'ielts-bandready')
fs.mkdirSync(outDir, { recursive: true })
const files = { 'reading.json': { tests: reading }, 'listening.json': { tests: listening }, 'writing.json': { prompts: writing }, 'speaking.json': { sets: speaking } }
const hash = crypto.createHash('sha256')
for (const [name, data] of Object.entries(files)) {
  const text = `${JSON.stringify(data, null, 1)}\n`
  hash.update(text)
  fs.writeFileSync(path.join(outDir, name), text)
}
const pack = {
  id: 'ielts-bandready',
  name: 'BandReady Core (English) – IELTS-format practice bank',
  version: manifest.version,
  license: 'CC0-1.0',
  source: 'https://github.com/Luxshan2000/ielts-prep',
  commit,
  copyright: 'BandReady (Luxshan Thavarasa), dedicated to the public domain (CC0 1.0)',
  attribution:
    'Reading passages, listening scripts, writing prompts and speaking cards: BandReady Core (English), https://github.com/Luxshan2000/ielts-prep, CC0 1.0. Original practice material in the IELTS format; not official IELTS test content. BandReady and B&T English are not affiliated with the IELTS partners.',
  files: Object.keys(files),
  content_sha256: hash.digest('hex'),
  converted_at: new Date().toISOString().slice(0, 10),
}
fs.writeFileSync(path.join(outDir, 'pack.json'), `${JSON.stringify(pack, null, 2)}\n`)
console.log(
  `Imported ${reading.length} reading tests, ${listening.length} listening tests, ${writing.length} writing prompts, ${speaking.length} speaking sets from ${commit.slice(0, 12)}`,
)
