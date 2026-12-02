// Downloads the official ISTQB CTFL v4.0 documents into docs/istqb/official/ (kept on this PC only: they are
// copyrighted by ISTQB, so the PDFs are gitignored) and checks each file against the SHA-256 recorded in
// docs/istqb/README.md. A changed hash means ISTQB published a new version: review it, then update the README and
// rerun scripts/istqb/build-syllabus.cjs.
//
//   node scripts/istqb/fetch-docs.cjs
'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')

const dir = path.join(__dirname, '..', '..', 'docs', 'istqb', 'official')
const BASE = 'https://istqb.org/?sdm_process_download=1&download_id='

/** download id on istqb.org → file name and expected SHA-256 (as downloaded on 2026-12-02). */
const DOCS = [
  [3345, 'ISTQB_CTFL_Syllabus_v4.0.1.pdf', '3b072f81db5c7671aadacc42553e726faa93913a969cc7a89e9dc28c2318d1f1'],
  [
    3829,
    'ISTQB_Exam-Structures-and-Rules_v1.2.pdf',
    'caca1b3aa513e93637f20145fabfc18cc666880c522239dbcc5b3a0d0a5f80fa',
  ],
  [
    3832,
    'ISTQB_Exam-Structures-and-Rules-Tables_v1.21.pdf',
    'be64bc55e7f98757fcdc3201d9403cb15776b1b518d2af2f3d9a290f17f7257a',
  ],
  [
    3352,
    'ISTQB_CTFL_v4.0_Sample-Exam-A-Questions_v1.7.pdf',
    'f2996eec47914c04ea5b94422a5d98018ef3b04e44d27900b76a68050a64efb3',
  ],
  [
    3357,
    'ISTQB_CTFL_v4.0_Sample-Exam-A-Answers_v1.7.pdf',
    'cd7724806a645a128be41b426782570998fa1694ef5eff4a3239756cc2b579da',
  ],
  [
    3359,
    'ISTQB_CTFL_v4.0_Sample-Exam-B-Questions_v1.7.pdf',
    '861ae3a9658aca04b61b841bf9f53d68dc9b5e0c780aa6fb68c2fb2760f3982d',
  ],
  [
    3365,
    'ISTQB_CTFL_v4.0_Sample-Exam-B-Answers_v1.7.pdf',
    'd4b616a7927216767e1aae3f1240a7fa8e124c0a423f58ad218228e32814b335',
  ],
  [
    3369,
    'ISTQB_CTFL_v4.0_Sample-Exam-C-Questions_v1.6.pdf',
    '0ae653c7704674267674ed6cfd2f84b3b7a89b7e8017563b8c8aaa0e132c3141',
  ],
  [
    3372,
    'ISTQB_CTFL_v4.0_Sample-Exam-C-Answers_v1.6.pdf',
    'dd85bff947aadb22b724ecb1a1104a9ee1d9e059e14390c2ee92c91d8fd65683',
  ],
  [
    3376,
    'ISTQB_CTFL_v4.0_Sample-Exam-D-Questions_v1.5.pdf',
    'fe11bffb1c823a4addb57bfedd9a88f56e8abf8f87d6716976ab53d5b14dc720',
  ],
  [
    3380,
    'ISTQB_CTFL_v4.0_Sample-Exam-D-Answers_v1.5.pdf',
    'aa55a690e819755f42cde11b2340b823353a3bbcec48bbcab5c7b42744f4144e',
  ],
  [3336, 'ISTQB_CTFL_v4.0_Release-Notes.pdf', '1d106d8d56302872c2b56e61d278f57b77ee60259cf7bb7f7c509adc15b14474'],
  [
    3340,
    'ISTQB_CTFL_v4.0_Accreditation-Guidelines_v0.3.pdf',
    'af7eda71b029e446319c7b32329ab41f2b759f128fd2947971411b69c41f4694',
  ],
]

;(async () => {
  fs.mkdirSync(dir, { recursive: true })
  let changed = 0
  for (const [id, name, sha] of DOCS) {
    const res = await fetch(BASE + id, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) {
      console.error(`✗ ${name}: HTTP ${res.status}`)
      changed++
      continue
    }
    const buf = Buffer.from(await res.arrayBuffer())
    const got = crypto.createHash('sha256').update(buf).digest('hex')
    if (buf.subarray(0, 4).toString() !== '%PDF') {
      console.error(`✗ ${name}: not a PDF`)
      changed++
      continue
    }
    fs.writeFileSync(path.join(dir, name), buf)
    if (got === sha) console.log(`✓ ${name}`)
    else {
      changed++
      console.warn(`! ${name}: SHA-256 differs (new version?) ${got}`)
    }
  }
  process.exit(changed ? 2 : 0)
})()
