// Dựng bộ cài Windows và đăng thành bản phát hành GitHub (npm run release); cần GH_TOKEN, xem docs/RELEASING.md
'use strict'
const { spawnSync } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const root = path.join(__dirname, '..')
// In lỗi rồi dừng script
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
const tag = `v${version}`

// owner/repo lấy từ khối publish của electron-builder.yml, cùng nơi dựng app-update.yml
const builderYml = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf8')
const owner = /^\s+owner:\s*(\S+)/m.exec(builderYml)?.[1]
const repo = /^\s+repo:\s*(\S+)/m.exec(builderYml)?.[1]
if (!owner || !repo) fail('electron-builder.yml thiếu publish.owner / publish.repo.')

// Ghi chú phát hành = mục "## [version]" của CHANGELOG.md, bỏ bảng checksum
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

// Máy chủ Supabase gắn sẵn: từ LQ_CLOUD_URL/LQ_CLOUD_ANON_KEY hoặc file LQ_CLOUD_CONFIG; người cài chỉ cần đăng nhập
{
  let cloud = null
  if (process.env.LQ_CLOUD_URL && process.env.LQ_CLOUD_ANON_KEY)
    cloud = { url: process.env.LQ_CLOUD_URL, anonKey: process.env.LQ_CLOUD_ANON_KEY }
  else if (process.env.LQ_CLOUD_CONFIG && fs.existsSync(process.env.LQ_CLOUD_CONFIG))
    cloud = JSON.parse(fs.readFileSync(process.env.LQ_CLOUD_CONFIG, 'utf8'))
  const dir = path.join(root, 'build', 'cloud')
  fs.mkdirSync(dir, { recursive: true })
  const file = path.join(dir, 'cloud-config.json')
  if (cloud?.url && cloud?.anonKey) {
    fs.writeFileSync(file, JSON.stringify({ url: cloud.url, anonKey: cloud.anonKey }))
    console.log('> Gắn sẵn máy chủ Supabase vào bản cài')
  } else {
    fs.rmSync(file, { force: true })
    console.warn('! Không có LQ_CLOUD_URL/LQ_CLOUD_ANON_KEY: người dùng sẽ phải tự nhập máy chủ Supabase.\n')
  }
}

const dirty = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout.trim()
if (dirty) console.warn('! Có thay đổi chưa commit – bản phát hành sẽ gồm cả các thay đổi này.\n')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// Gộp thông báo lỗi và mã nguyên nhân thành một chuỗi
const describe = (err) => [err?.message, err?.cause?.code, err?.cause?.message].filter(Boolean).join(' – ')

// fetch có thử lại khi lỗi mạng (không thử lại với lỗi HTTP); `beforeRetry` dọn lần tải dở
async function fetchRetry(url, init, beforeRetry) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, init)
    } catch (err) {
      if (attempt >= 4) throw new Error(`${init.method} ${url.split('?')[0]}: ${describe(err)}`)
      console.warn(`  ! Lỗi mạng (${describe(err)}), thử lại lần ${attempt + 1}…`)
      await sleep(3000 * attempt)
      if (beforeRetry) await beforeRetry()
    }
  }
}

// Gọi REST GitHub: GET 404 trả null, lỗi khác dừng script kèm thông báo dễ đọc
async function gh(method, url, body, headers = {}, beforeRetry) {
  const raw = Buffer.isBuffer(body)
  const full = url.startsWith('https://') ? url : `https://api.github.com${url}`
  const res = await fetchRetry(
    full,
    {
      method,
      headers: {
        authorization: `Bearer ${process.env.GH_TOKEN}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'bt-english-release',
        ...(body !== undefined && !raw ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    },
    beforeRetry,
  )
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { message: text.slice(0, 200) }
  }
  if (res.status === 404 && method === 'GET') return null
  if (!res.ok) {
    const hint =
      res.status === 401 || res.status === 403
        ? `\n  Token cần quyền "Contents: Read and write" trên repo ${owner}/${repo}.`
        : ''
    fail(`GitHub ${method} ${url.split('?')[0]} → ${res.status} ${data?.message ?? ''}${hint}`)
  }
  return data
}

// Kiểm tra token ghi được repo phát hành trước khi mất vài phút dựng
async function preflight() {
  const info = await gh('GET', `/repos/${owner}/${repo}`)
  if (!info) fail(`Không thấy repo ${owner}/${repo} (hoặc token không được cấp quyền vào repo này).`)
  const existing = await gh('GET', `/repos/${owner}/${repo}/releases/tags/${tag}`)
  if (existing && !existing.draft) {
    fail(
      `Bản ${tag} đã được phát hành trên ${owner}/${repo}. Tăng version trong package.json ` +
        '(không phát hành lại cùng một số phiên bản).',
    )
  }
  return info.default_branch || 'main'
}

// Tải mọi file phát hành lên bản nháp
async function upload(branch) {
  const files = [
    `BT-English-Setup-${version}.exe`,
    `BT-English-Setup-${version}.exe.blockmap`,
    'latest.yml',
    `BT-English-Portable-${version}.exe`,
  ].map((name) => path.join(root, 'release', name))
  for (const f of files) if (!fs.existsSync(f)) fail(`Thiếu file ${path.relative(root, f)} sau khi build.`)
  const latest = fs.readFileSync(path.join(root, 'release', 'latest.yml'), 'utf8')
  if (!latest.includes(`version: ${version}`)) fail(`release/latest.yml không phải của bản ${version}.`)

  // Dùng lại bản nháp do lần chạy dở để lại (bản nháp không hiện khi tra theo tag)
  const recent = (await gh('GET', `/repos/${owner}/${repo}/releases?per_page=30`)) ?? []
  let release = recent.find((r) => r.draft && r.tag_name === tag)
  if (!release) {
    release = await gh('POST', `/repos/${owner}/${repo}/releases`, {
      tag_name: tag,
      target_commitish: branch,
      name: version,
      body: notes,
      draft: true,
    })
  }

  const uploadUrl = release.upload_url.replace(/\{.*\}$/, '')
  // Xoá asset trùng tên (do lần trước hoặc lần tải dở) để lần tải lên không xung đột
  const removeAsset = async (name) => {
    const assets = (await gh('GET', `/repos/${owner}/${repo}/releases/${release.id}/assets?per_page=100`)) ?? []
    const old = assets.find((a) => a.name === name)
    if (old) await gh('DELETE', `/repos/${owner}/${repo}/releases/assets/${old.id}`)
  }
  for (const file of files) {
    const name = path.basename(file)
    await removeAsset(name)
    const data = fs.readFileSync(file)
    console.log(`  ↑ ${name} (${(data.length / 1048576).toFixed(1)} MB)`)
    await gh(
      'POST',
      `${uploadUrl}?name=${encodeURIComponent(name)}`,
      data,
      { 'content-type': name.endsWith('.yml') ? 'text/yaml' : 'application/octet-stream' },
      () => removeAsset(name),
    )
  }

  const done = await gh('PATCH', `/repos/${owner}/${repo}/releases/${release.id}`, {
    draft: false,
    name: version,
    body: notes,
    make_latest: 'true',
  })
  return done.html_url
}

// Chạy lệnh npx, lỗi thì dừng script
const run = (args) => {
  console.log(`\n> npx ${args.join(' ')}`)
  const res = spawnSync('npx', args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })
  if (res.status !== 0) fail(`Lệnh "npx ${args.join(' ')}" lỗi (mã ${res.status}).`)
}

// Luồng chính: kiểm tra token, dựng, tải lên, rồi đăng bản nháp
async function main() {
  const branch = await preflight()
  if (process.argv.includes('--skip-build')) {
    console.log('\n> Bỏ qua bước build (--skip-build): tải lên các file đang có trong release/.')
  } else {
    run(['electron-vite', 'build'])
    run(['electron-builder', '--win', '--x64', '--publish', 'never'])
  }
  console.log(`\n> Tải lên GitHub ${owner}/${repo} (${tag})`)
  const url = await upload(branch)

  console.log(
    `\n✓ Đã phát hành B&T English ${version}: ${url}\n` +
      '  Các bản đã cài sẽ tự thấy bản mới trong vài giờ (hoặc bấm "Kiểm tra cập nhật").',
  )
  for (const name of [`BT-English-Setup-${version}.exe`, `BT-English-Portable-${version}.exe`]) {
    const file = path.join(root, 'release', name)
    if (!fs.existsSync(file)) continue
    const sha = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
    console.log(`  ${name}  ${fs.statSync(file).size} byte  sha256 ${sha}`)
  }
}

main().catch((err) => fail(`Phát hành lỗi: ${describe(err) || err}`))
