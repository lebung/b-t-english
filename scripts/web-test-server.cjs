// Build bản điện thoại (PWA) vào thư mục riêng và mở vite preview trên cổng trống (PLAN UX 0.2, 0.8).
// Không bao giờ ghi web/dist, không dùng cổng 5180. Dùng chung cho ui-shots-phone.cjs và playwright.phone.config.ts.
// Chạy tay: node scripts/web-test-server.cjs [--no-build]  (mở server tới khi Ctrl+C)
const { spawn, spawnSync, execFileSync } = require('node:child_process')
const fs = require('node:fs')
const http = require('node:http')
const net = require('node:net')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'test-results', 'ui-shots', '.web-dist')
const VITE = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
const CONFIG = path.join(ROOT, 'web', 'vite.config.ts')

// Môi trường cho vite: bỏ VITE_* để bản build không mang máy chủ thật nào
function cleanEnv() {
  const env = { ...process.env }
  for (const k of Object.keys(env)) if (/^VITE_/i.test(k)) delete env[k]
  return env
}

// Build PWA vào outDir (đường dẫn tuyệt đối, vite.config đặt root là web/)
function buildWeb(outDir = OUT_DIR) {
  const abs = path.resolve(outDir)
  if (path.resolve(ROOT, 'web', 'dist') === abs) throw new Error('Không được build vào web/dist')
  const r = spawnSync(
    process.execPath,
    [VITE, 'build', '--config', CONFIG, '--outDir', abs, '--emptyOutDir', '--logLevel', 'warn'],
    { cwd: ROOT, stdio: 'inherit', env: cleanEnv() },
  )
  if (r.status !== 0) throw new Error(`vite build lỗi (mã ${r.status})`)
  // Cấu hình máy chủ đóng gói (nếu public có) không được nằm trong bản thử
  fs.rmSync(path.join(abs, 'cloud-config.json'), { force: true })
  return abs
}

// Cổng trống do hệ điều hành cấp
function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.unref()
    srv.on('error', reject)
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address()
      srv.close(() => resolve(port))
    })
  })
}

// Đợi tới khi URL trả HTTP 200
async function waitOk(url, ms, child) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (child.exitCode !== null) throw new Error(`vite preview đã thoát (mã ${child.exitCode})`)
    const ok = await new Promise((resolve) => {
      const req = http.get(url, (res) => {
        res.resume()
        resolve(res.statusCode === 200)
      })
      req.on('error', () => resolve(false))
      req.setTimeout(2000, () => {
        req.destroy()
        resolve(false)
      })
    })
    if (ok) return
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`vite preview không trả 200 sau ${ms} ms`)
}

// Tắt cả cây tiến trình của đúng pid mình đã mở
function killTree(pid) {
  if (!pid) return
  try {
    if (process.platform === 'win32') execFileSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' })
    else process.kill(-pid, 'SIGKILL')
  } catch {
    // tiến trình đã thoát
  }
}

// Mở vite preview trên outDir đã build; trả { url, port, pid, stop }
async function startPreview(outDir = OUT_DIR, { port: wanted } = {}) {
  const abs = path.resolve(outDir)
  if (!fs.existsSync(path.join(abs, 'index.html'))) throw new Error(`Chưa có bản build ở ${abs} (bỏ --no-build)`)
  const port = wanted || (await freePort())
  if (port === 5180) throw new Error('Không dùng cổng 5180')
  const child = spawn(
    process.execPath,
    [VITE, 'preview', '--config', CONFIG, '--outDir', abs, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: cleanEnv(), detached: process.platform !== 'win32' },
  )
  let log = ''
  child.stdout.on('data', (d) => (log += d))
  child.stderr.on('data', (d) => (log += d))
  const url = `http://127.0.0.1:${port}/`
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    killTree(child.pid)
    process.off('exit', stop)
  }
  // Bị ngắt (Ctrl+C) hay thoát giữa chừng vẫn tắt server
  process.on('exit', stop)
  try {
    await waitOk(url, 30_000, child)
  } catch (e) {
    stop()
    throw new Error(`${e.message}\n${log.slice(-1500)}`)
  }
  return { url, port, pid: child.pid, stop }
}

// Ctrl+C / kill: thoát có mã để handler 'exit' tắt server
let signalsHooked = false
function hookSignals() {
  if (signalsHooked) return
  signalsHooked = true
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(s, () => {
      process.exit(130)
    })
}

module.exports = { OUT_DIR, buildWeb, startPreview, freePort, killTree, hookSignals }

if (require.main === module) {
  ;(async () => {
    hookSignals()
    if (!process.argv.includes('--no-build')) buildWeb()
    const s = await startPreview()
    console.log(`PWA thử: ${s.url} (pid ${s.pid}) – Ctrl+C để tắt`)
  })().catch((e) => {
    console.error(e)
    process.exit(1)
  })
}
