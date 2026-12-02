// Offline grammar and spelling check with LanguageTool (LGPL-2.1, languagetool.org), run as a local HTTP server.
//
// Installed on request: the official LanguageTool 6.6 zip (the last packaged release) is downloaded, checked against
// a pinned SHA-256 (the project publishes none), extracted with Windows' tar.exe, and started with the Java runtime of
// the programming mode (a JDK on the PC or Temurin). The server listens on 127.0.0.1 only, starts on the first
// check, and stops after 10 idle minutes or when the app quits.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import type { GrammarMatch, GrammarStatus } from '../contract'

export const LT_VERSION = '6.6'
export const LT_URL = 'https://languagetool.org/download/LanguageTool-6.6.zip'
export const LT_SHA256 = '53600506b399bb5ffe1e4c8dec794fd378212f14aaf38ccef9b6f89314d11631'
export const LT_BYTES = 251_998_221
const IDLE_MS = 10 * 60_000

/** Server settings measured to keep the JVM around 300 MB with fast checks after warm-up. */
const LT_CONFIG = [
  'cacheSize=500',
  'cacheTTLSeconds=600',
  'maxTextLength=20000',
  'maxCheckTimeMillis=15000',
  'maxCheckThreads=2',
  'maxWorkQueueSize=20',
  'requestLimit=120',
  'requestLimitPeriodInSeconds=60',
  'maxErrorsPerWordRate=0.6',
  'maxSpellingSuggestions=5',
  'pipelinePrewarming=true',
  'preferredLanguages=en-US,en-GB',
].join('\n')

const CATEGORY_VI: Record<string, string> = {
  GRAMMAR: 'Ngữ pháp',
  TYPOS: 'Chính tả',
  PUNCTUATION: 'Dấu câu',
  CASING: 'Viết hoa',
  STYLE: 'Văn phong',
  CONFUSED_WORDS: 'Từ dễ nhầm',
  REDUNDANCY: 'Thừa từ',
  TYPOGRAPHY: 'Trình bày',
  COLLOCATIONS: 'Kết hợp từ',
  SEMANTICS: 'Ý nghĩa',
  MISC: 'Khác',
}

interface LtResponse {
  matches?: {
    offset: number
    length: number
    message?: string
    shortMessage?: string
    replacements?: { value?: string }[]
    rule?: { id?: string; issueType?: string; category?: { id?: string } }
  }[]
}

/** LanguageTool's /v2/check response → the matches the app shows (at most 5 suggestions each). */
export function toMatches(res: LtResponse): GrammarMatch[] {
  return (res.matches ?? []).map((m) => {
    const category = m.rule?.category?.id ?? 'MISC'
    return {
      offset: m.offset,
      length: m.length,
      message: m.message ?? '',
      shortMessage: m.shortMessage ?? '',
      replacements: (m.replacements ?? [])
        .map((r) => r.value ?? '')
        .filter(Boolean)
        .slice(0, 5),
      ruleId: m.rule?.id ?? '',
      category,
      categoryVi: CATEGORY_VI[category] ?? 'Khác',
      issueType: m.rule?.issueType ?? '',
    }
  })
}

export interface LanguageToolDeps {
  /** userData/runtimes */
  dir: string
  /** Resolves the JDK's java executable (null when Java is not installed). */
  java: () => Promise<string | null>
  fetchImpl: typeof fetch
  log: { info(m: string): void; warn(m: string): void }
  /** An already extracted LanguageTool folder (tests); default: <dir>/LanguageTool-<version>. */
  home?: string
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const s = net.createServer()
    s.once('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as net.AddressInfo).port
      s.close(() => resolve(port))
    })
  })

export class LanguageTool {
  private st: GrammarStatus = {
    state: 'missing',
    version: LT_VERSION,
    percent: null,
    downloadBytes: LT_BYTES,
    error: null,
  }
  private installing: Promise<GrammarStatus> | null = null
  private starting: Promise<number> | null = null
  private proc: ChildProcess | null = null
  private port = 0
  private idle: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: LanguageToolDeps) {
    if (this.home()) this.st.state = 'ready'
  }

  /** The extracted LanguageTool folder, when installed. */
  private home(): string | null {
    const h = this.deps.home ?? path.join(this.deps.dir, `LanguageTool-${LT_VERSION}`)
    return fs.existsSync(path.join(h, 'languagetool-server.jar')) ? h : null
  }

  status(): GrammarStatus {
    if (this.st.state === 'missing' && this.home()) this.st = { ...this.st, state: 'ready' }
    return { ...this.st }
  }

  install(): Promise<GrammarStatus> {
    if (this.installing) return this.installing
    if (this.home()) return Promise.resolve(this.status())
    this.installing = this.doInstall().finally(() => {
      this.installing = null
    })
    return this.installing
  }

  private async doInstall(): Promise<GrammarStatus> {
    const tmp = path.join(this.deps.dir, 'tmp')
    const zip = path.join(tmp, `LanguageTool-${LT_VERSION}.zip`)
    const staging = path.join(tmp, 'lt-extract')
    try {
      this.st = { ...this.st, state: 'installing', percent: 0, error: null }
      fs.mkdirSync(tmp, { recursive: true })
      const res = await this.deps.fetchImpl(LT_URL)
      if (!res.ok || !res.body) throw new Error(`tải về lỗi ${res.status}`)
      const hash = crypto.createHash('sha256')
      const out = fs.createWriteStream(zip)
      let got = 0
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        hash.update(value)
        got += value.byteLength
        if (!out.write(value)) await new Promise<void>((r) => out.once('drain', () => r()))
        this.st = { ...this.st, percent: Math.min(99, Math.floor((got / LT_BYTES) * 100)) }
      }
      await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())))
      if (hash.digest('hex') !== LT_SHA256)
        throw new Error('mã kiểm tra SHA-256 không khớp – file tải về bị hỏng, hãy thử lại')
      this.st = { ...this.st, percent: 100 }
      fs.rmSync(staging, { recursive: true, force: true })
      fs.mkdirSync(staging, { recursive: true })
      const sys = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
      await new Promise<void>((resolve, reject) =>
        execFile(
          process.platform === 'win32' ? path.join(sys, 'tar.exe') : 'tar',
          ['-xf', zip, '-C', staging],
          { timeout: 15 * 60_000, windowsHide: true },
          (err) => (err ? reject(err) : resolve()),
        ),
      )
      const top = fs.readdirSync(staging).find((d) => fs.existsSync(path.join(staging, d, 'languagetool-server.jar')))
      if (!top) throw new Error('không thấy languagetool-server.jar trong gói tải về')
      const home = path.join(this.deps.dir, `LanguageTool-${LT_VERSION}`)
      fs.rmSync(home, { recursive: true, force: true })
      fs.renameSync(path.join(staging, top), home)
      this.deps.log.info(`writing: installed LanguageTool ${LT_VERSION}`)
      this.st = { ...this.st, state: 'ready', percent: null, error: null }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.deps.log.warn(`writing: LanguageTool install failed: ${msg}`)
      const network = /fetch failed|ENOTFOUND|ECONN|ETIMEDOUT|network/i.test(msg)
      this.st = {
        ...this.st,
        state: 'error',
        percent: null,
        error: network ? 'Không có kết nối Internet – kiểm tra mạng rồi thử lại.' : `Cài bộ chấm ngữ pháp lỗi: ${msg}`,
      }
    } finally {
      fs.rmSync(zip, { force: true })
      fs.rmSync(staging, { recursive: true, force: true })
    }
    return this.status()
  }

  /** Starts the local server if needed and returns its port. */
  private ensureServer(): Promise<number> {
    if (this.proc && this.port) return Promise.resolve(this.port)
    if (this.starting) return this.starting
    this.starting = this.startServer().finally(() => {
      this.starting = null
    })
    return this.starting
  }

  private async startServer(): Promise<number> {
    const home = this.home()
    if (!home) throw new Error('not installed')
    const java = await this.deps.java()
    if (!java) throw new Error('java')
    fs.writeFileSync(path.join(home, 'bt-lt-server.properties'), LT_CONFIG, 'utf8')
    const port = await freePort()
    this.st = { ...this.st, state: 'starting' }
    const child = spawn(
      java,
      [
        '-Xms32m',
        '-Xmx256m',
        '-XX:+UseSerialGC',
        '-XX:TieredStopAtLevel=1',
        '-Dfile.encoding=UTF-8',
        '-cp',
        'languagetool-server.jar',
        'org.languagetool.server.HTTPServer',
        '--port',
        String(port),
        '--config',
        'bt-lt-server.properties',
      ],
      { cwd: home, windowsHide: true, stdio: 'ignore' },
    )
    this.proc = child
    child.on('exit', () => {
      if (this.proc === child) {
        this.proc = null
        this.port = 0
        if (this.st.state === 'starting' || this.st.state === 'ready') this.st = { ...this.st, state: 'ready' }
      }
    })
    // Wait until the server answers (first start with prewarming takes a few seconds).
    const deadline = Date.now() + 60_000
    for (;;) {
      if (!this.proc) throw new Error('LanguageTool dừng ngay khi khởi động')
      try {
        const r = await this.deps.fetchImpl(`http://127.0.0.1:${port}/v2/languages`)
        if (r.ok) break
      } catch {
        /* not up yet */
      }
      if (Date.now() > deadline) {
        this.stop()
        throw new Error('LanguageTool khởi động quá lâu')
      }
      await new Promise((r) => setTimeout(r, 400))
    }
    this.port = port
    this.st = { ...this.st, state: 'ready' }
    return port
  }

  private touch() {
    if (this.idle) clearTimeout(this.idle)
    this.idle = setTimeout(() => this.stop(), IDLE_MS)
    this.idle.unref?.()
  }

  /** Checks English text (en-US); throws 'not installed' / 'java' when a prerequisite is missing. */
  async check(text: string): Promise<GrammarMatch[]> {
    const port = await this.ensureServer()
    this.touch()
    const body = new URLSearchParams({ language: 'en-US', text })
    const res = await this.deps.fetchImpl(`http://127.0.0.1:${port}/v2/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
      body: body.toString(),
    })
    if (!res.ok) throw new Error(`LanguageTool ${res.status}`)
    return toMatches((await res.json()) as LtResponse)
  }

  /** Stops the server (idle timeout, app quit). */
  stop(): void {
    if (this.idle) clearTimeout(this.idle)
    const p = this.proc
    this.proc = null
    this.port = 0
    if (p?.pid) {
      if (process.platform === 'win32')
        execFile(
          path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe'),
          ['/PID', String(p.pid), '/T', '/F'],
          { windowsHide: true },
          () => undefined,
        )
      p.kill('SIGKILL')
    }
  }
}
