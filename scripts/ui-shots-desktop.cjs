// npm run ui:shots: build app (bỏ qua bằng --no-build), chụp màn hình bản máy tính, rồi chạy ui_sheet.py nếu có.
// Biến: UI_SHOTS_OUT, UI_SHOTS_ONLY, SIZES, THEMES, LANG, UI_SHOTS_FULL (xem PLAN UX 0.1).
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const args = process.argv.slice(2)
const started = Date.now()
const out = path.resolve(ROOT, process.env.UI_SHOTS_OUT || 'test-results/ui-shots/current/desktop')

// Chạy lệnh trong gốc repo, dừng nếu lỗi
function run(cmd, cmdArgs, env) {
  const r = spawnSync(cmd, cmdArgs, { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32', env })
  return r.status ?? 1
}
const secs = (ms) => `${Math.round(ms / 1000)} s`

let code = 0
if (!args.includes('--no-build')) {
  const t = Date.now()
  code = run('npx', ['electron-vite', 'build'], process.env)
  console.warn(`[ui:shots] build: ${secs(Date.now() - t)}`)
  if (code) process.exit(code)
}

const t = Date.now()
code = run('npx', ['playwright', 'test', '-c', 'playwright.visual.config.ts'], { ...process.env, UI_SHOTS_OUT: out })
console.warn(`[ui:shots] chụp: ${secs(Date.now() - t)} → ${out}`)

const sheet = path.join(ROOT, 'scripts', 'ui_sheet.py')
if (fs.existsSync(sheet) && fs.existsSync(path.join(out, 'manifest.json'))) {
  const s = Date.now()
  const c = run('python', ['-I', '-X', 'utf8', sheet, out], process.env)
  console.warn(`[ui:shots] ui_sheet.py: ${secs(Date.now() - s)}${c ? ` (lỗi ${c})` : ''}`)
  code ||= c
}
console.warn(`[ui:shots] tổng thời gian: ${secs(Date.now() - started)}`)
process.exit(code)
