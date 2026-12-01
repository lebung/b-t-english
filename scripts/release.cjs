// Builds the Windows installers and publishes them as a GitHub release that installed copies update from.
//
//   npm run release
//
// Needs a GitHub token with write access to the releases repo in the GH_TOKEN environment variable (see
// docs/RELEASING.md). The token is only read from the environment and never printed.
// The release notes shown in the app come from this version's section of CHANGELOG.md.
'use strict'
const { spawnSync } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
const fail = (msg) => {
  console.error(`\n✗ ${msg}\n`)
  process.exit(1)
}

if (!process.env.GH_TOKEN) {
  fail(
    'Chưa có biến môi trường GH_TOKEN (token GitHub để đẩy bản phát hành).\n' +
      '  Làm theo docs/RELEASING.md mục "Một lần duy nhất", rồi mở cửa sổ terminal mới và chạy lại.',
  )
}

const { version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))

// Release notes = the "## [version]" section of CHANGELOG.md, without the checksum table.
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
const start = changelog.indexOf(`## [${version}]`)
if (start < 0) fail(`CHANGELOG.md chưa có mục "## [${version}]". Viết ghi chú cho bản này trước khi phát hành.`)
const next = changelog.indexOf('\n## [', start + 1)
const notes = changelog
  .slice(changelog.indexOf('\n', start) + 1, next < 0 ? undefined : next)
  .split('\n')
  .filter((l) => !/^\s*\|/.test(l))
  .join('\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim()
fs.writeFileSync(path.join(root, 'build', 'release-notes.md'), `${notes}\n`)

const dirty = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout.trim()
if (dirty) console.warn('! Có thay đổi chưa commit – bản phát hành sẽ gồm cả các thay đổi này.\n')

const run = (args) => {
  console.log(`\n> npx ${args.join(' ')}`)
  const res = spawnSync('npx', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
  if (res.status !== 0) fail(`Lệnh "npx ${args.join(' ')}" lỗi (mã ${res.status}).`)
}
run(['electron-vite', 'build'])
run(['electron-builder', '--win', '--x64', '--publish', 'always'])

console.log(
  `\n✓ Đã phát hành B&T English ${version}. Các bản đã cài sẽ tự thấy bản mới trong vài giờ (hoặc bấm "Kiểm tra cập nhật").`,
)
for (const name of [`BT-English-Setup-${version}.exe`, `BT-English-Portable-${version}.exe`]) {
  const file = path.join(root, 'release', name)
  if (!fs.existsSync(file)) continue
  const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  console.log(`  ${name}  ${fs.statSync(file).size} byte  sha256 ${sha}`)
}
