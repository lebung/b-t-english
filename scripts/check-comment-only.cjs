// Kiểm tra thay đổi chỉ chạm comment/khoảng trắng: so mã đã bỏ comment giữa HEAD và bản đang sửa.
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const ts = require('typescript')

// File .d.ts không emit được: so chuỗi token đã bỏ trivia
function tokens(src) {
  const sc = ts.createScanner(ts.ScriptTarget.ESNext, true, ts.LanguageVariant.Standard, src)
  const out = []
  while (sc.scan() !== ts.SyntaxKind.EndOfFileToken) out.push(sc.getTokenText())
  return out.join(' ')
}

// Bỏ comment rồi in lại, so từng dòng không rỗng
function strip(src, file) {
  if (file.endsWith('.d.ts')) return tokens(src)
  const out = ts.transpileModule(src, {
    fileName: file,
    compilerOptions: {
      removeComments: true,
      target: ts.ScriptTarget.ESNext,
      jsx: ts.JsxEmit.Preserve,
      module: ts.ModuleKind.ESNext,
    },
    reportDiagnostics: false,
  }).outputText
  return out
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join('\n')
}

const base = process.argv[2] || 'HEAD'
const files = execFileSync('git', ['diff', '--name-only', base, '--', '*.ts', '*.tsx', '*.cjs', '*.mjs', '*.js'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && fs.existsSync(f))
let bad = 0
for (const f of files) {
  const before = execFileSync('git', ['show', `${base}:${f}`], { encoding: 'utf8', maxBuffer: 1 << 26 })
  const after = fs.readFileSync(f, 'utf8')
  if (strip(before, f) !== strip(after, f)) {
    bad++
    console.log('CODE CHANGED:', f)
  }
}
console.log(`${files.length} file đã kiểm, ${bad} file đổi cả code`)
process.exit(bad ? 1 : 0)
