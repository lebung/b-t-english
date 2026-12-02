// Finds or installs the Java runtime the Code module runs programs with.
//
// 1. A JDK the app downloaded earlier (userData/runtimes/java.json points at it).
// 2. A JDK already on this PC (JAVA_HOME, then `java` on PATH), version 17 or newer, that can run a source file.
// 3. Otherwise the learner can install Eclipse Temurin (OpenJDK) 21 from Adoptium: the metadata API gives the
//    zip link, size and SHA-256; the zip is downloaded, verified, extracted with Windows' tar.exe and tested.
import { execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { JavaRuntimeStatus } from '../shared/types'
import { runJava } from './runner'

export const MIN_JAVA = 17
export const ADOPTIUM_META =
  'https://api.adoptium.net/v3/assets/latest/21/hotspot?architecture=x64&image_type=jdk&os=windows&vendor=eclipse'
/** Shown before the first install; refreshed from the metadata when installing. */
export const APPROX_DOWNLOAD_BYTES = 205 * 1024 * 1024

const HELLO = 'public class Main { public static void main(String[] a) { System.out.println("ok"); } }'

export interface JavaRuntimeDeps {
  /** userData/runtimes */
  dir: string
  fetchImpl?: typeof fetch
  log: { info(m: string): void; warn(m: string): void }
  env?: NodeJS.ProcessEnv
  /** Tests: skip looking for a system JDK. */
  ignoreSystem?: boolean
}

interface Marker {
  home: string
  version: string
}

const javaExe = (home: string) => path.join(home, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')

function execText(file: string, args: string[], timeout = 15_000): Promise<string> {
  return new Promise((resolve) => {
    execFile(file, args, { timeout, windowsHide: true }, (err, stdout, stderr) =>
      resolve(err && !stdout && !stderr ? '' : `${stdout}\n${stderr}`),
    )
  })
}

/** "21.0.1" from `java -version` output ('java version "21.0.1"' / 'openjdk version "17.0.9"'). */
export function parseJavaVersion(text: string): string | null {
  return /version "([\d._+-]+)"/.exec(text)?.[1] ?? /^(?:openjdk|java) (\d[\d.]*)/m.exec(text)?.[1] ?? null
}

export const majorOf = (v: string | null): number => {
  const parts = (v ?? '').split('.')
  const major = Number(parts[0] === '1' ? parts[1] : parts[0])
  return Number.isFinite(major) ? major : 0
}

export class JavaRuntime {
  private st: JavaRuntimeStatus = {
    state: 'checking',
    source: null,
    version: null,
    percent: null,
    phase: null,
    downloadBytes: APPROX_DOWNLOAD_BYTES,
    error: null,
  }
  private java: string | null = null
  private detecting: Promise<JavaRuntimeStatus> | null = null
  private installing: Promise<JavaRuntimeStatus> | null = null

  constructor(private readonly deps: JavaRuntimeDeps) {}

  status(): JavaRuntimeStatus {
    return { ...this.st }
  }

  /** The `java` executable once the runtime is ready. */
  javaPath(): string | null {
    return this.st.state === 'ready' ? this.java : null
  }

  private get markerFile() {
    return path.join(this.deps.dir, 'java.json')
  }

  /** Looks for a usable JDK (cached after the first call; `force` looks again). */
  detect(force = false): Promise<JavaRuntimeStatus> {
    if (this.installing) return this.installing
    if (this.detecting) return this.detecting
    if (!force && this.st.state !== 'checking') return Promise.resolve(this.status())
    this.detecting = this.findRuntime().finally(() => {
      this.detecting = null
    })
    return this.detecting
  }

  /**
   * The JDK's own java executable and its version, or null when it is older than 17 or has no compiler. Oracle's
   * javapath launcher (C:\Program Files\Common Files\Oracle\Java\javapath) is resolved to the real JDK via
   * java.home, so a time limit can stop the program itself.
   */
  private async usable(java: string): Promise<{ java: string; version: string } | null> {
    if (!fs.existsSync(java) && path.isAbsolute(java)) return null
    const info = await execText(java, ['-XshowSettings:properties', '-version'])
    const version = parseJavaVersion(info)
    if (majorOf(version) < MIN_JAVA || !version) return null
    const home = /^\s*java\.home = (.+)$/m.exec(info)?.[1]?.trim()
    const real = home && fs.existsSync(javaExe(home)) ? javaExe(home) : java
    // A JRE has no compiler: the source launcher needs one.
    const res = await runJava(real, HELLO, { timeoutMs: 30_000, workRoot: path.join(this.deps.dir, 'tmp') })
    return res.ok && res.stdout.trim() === 'ok' ? { java: real, version } : null
  }

  private async findRuntime(): Promise<JavaRuntimeStatus> {
    try {
      const marker = this.readMarker()
      if (marker && fs.existsSync(javaExe(marker.home))) {
        this.java = javaExe(marker.home)
        return this.set({ state: 'ready', source: 'bundled', version: marker.version, error: null })
      }
      if (!this.deps.ignoreSystem) {
        const env = this.deps.env ?? process.env
        const candidates: string[] = []
        if (env.JAVA_HOME) candidates.push(javaExe(env.JAVA_HOME))
        candidates.push(...(await this.onPath()))
        for (const c of [...new Set(candidates)]) {
          const found = await this.usable(c)
          if (found) {
            this.java = found.java
            this.deps.log.info(`code: using the JDK on this PC (${found.version})`)
            return this.set({ state: 'ready', source: 'system', version: found.version, error: null })
          }
        }
      }
    } catch (err) {
      this.deps.log.warn(`code: Java detection failed: ${err instanceof Error ? err.message : String(err)}`)
    }
    this.java = null
    return this.set({ state: 'missing', source: null, version: null })
  }

  private async onPath(): Promise<string[]> {
    if (process.platform !== 'win32') return ['java']
    const out = await execText(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'where.exe'), ['java'])
    return out
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /java\.exe$/i.test(l))
  }

  private readMarker(): Marker | null {
    try {
      const m = JSON.parse(fs.readFileSync(this.markerFile, 'utf8')) as Partial<Marker>
      return typeof m.home === 'string' && typeof m.version === 'string' ? { home: m.home, version: m.version } : null
    } catch {
      return null
    }
  }

  private set(patch: Partial<JavaRuntimeStatus>): JavaRuntimeStatus {
    this.st = { ...this.st, ...patch }
    if (patch.state && patch.state !== 'installing') this.st = { ...this.st, percent: null, phase: null }
    return this.status()
  }

  /** Downloads and installs Temurin 21. Concurrent calls share one install. */
  install(): Promise<JavaRuntimeStatus> {
    if (this.installing) return this.installing
    if (this.st.state === 'ready') return Promise.resolve(this.status())
    this.installing = this.doInstall().finally(() => {
      this.installing = null
    })
    return this.installing
  }

  private async doInstall(): Promise<JavaRuntimeStatus> {
    const f = this.deps.fetchImpl ?? fetch
    const tmp = path.join(this.deps.dir, 'tmp')
    const zip = path.join(tmp, 'temurin-jdk.zip')
    const staging = path.join(tmp, 'extract')
    try {
      this.set({ state: 'installing', phase: 'download', percent: 0, error: null })
      fs.mkdirSync(tmp, { recursive: true })
      const metaRes = await f(ADOPTIUM_META, { headers: { accept: 'application/json' } })
      if (!metaRes.ok) throw new Error(`Adoptium ${metaRes.status}`)
      const meta = (await metaRes.json()) as {
        binary?: { package?: { link?: string; checksum?: string; size?: number } }
        version?: { semver?: string; openjdk_version?: string }
      }[]
      const pkg = meta[0]?.binary?.package
      const version = meta[0]?.version?.openjdk_version ?? meta[0]?.version?.semver ?? '21'
      if (!pkg?.link || !pkg.checksum || !/^https:\/\//.test(pkg.link))
        throw new Error('thiếu link tải hoặc mã kiểm tra')
      const total = Number(pkg.size) || APPROX_DOWNLOAD_BYTES
      this.set({ downloadBytes: total })

      const res = await f(pkg.link)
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
        this.set({ percent: Math.min(99, Math.floor((got / total) * 100)) })
      }
      await new Promise<void>((resolve, reject) => out.end((err?: Error | null) => (err ? reject(err) : resolve())))

      this.set({ phase: 'verify', percent: 100 })
      if (hash.digest('hex').toLowerCase() !== pkg.checksum.toLowerCase())
        throw new Error('mã kiểm tra SHA-256 không khớp – file tải về bị hỏng, hãy thử lại')

      this.set({ phase: 'extract', percent: null })
      fs.rmSync(staging, { recursive: true, force: true })
      fs.mkdirSync(staging, { recursive: true })
      await this.extract(zip, staging)
      const top = fs.readdirSync(staging).find((d) => fs.existsSync(javaExe(path.join(staging, d))))
      if (!top) throw new Error('không thấy java.exe trong gói tải về')
      const home = path.join(this.deps.dir, top)
      fs.rmSync(home, { recursive: true, force: true })
      fs.renameSync(path.join(staging, top), home)

      const tested = await this.usable(javaExe(home))
      if (!tested) throw new Error('Java vừa cài không chạy được chương trình thử')
      fs.writeFileSync(this.markerFile, JSON.stringify({ home, version: tested.version } satisfies Marker), 'utf8')
      this.java = javaExe(home)
      this.deps.log.info(`code: installed Temurin ${version}`)
      return this.set({ state: 'ready', source: 'bundled', version: tested.version, error: null })
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      this.deps.log.warn(`code: Java install failed: ${msg}`)
      const network = /fetch failed|ENOTFOUND|ECONN|ETIMEDOUT|network/i.test(msg)
      return this.set({
        state: 'error',
        error: network ? 'Không có kết nối Internet – kiểm tra mạng rồi thử lại.' : `Cài Java lỗi: ${msg}`,
      })
    } finally {
      fs.rmSync(zip, { force: true })
      fs.rmSync(staging, { recursive: true, force: true })
    }
  }

  /** Windows 10+ ships bsdtar, which extracts zip files; PowerShell is the fallback. */
  private extract(zip: string, dest: string): Promise<void> {
    const sys = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32')
    const run = (file: string, args: string[]) =>
      new Promise<void>((resolve, reject) =>
        execFile(file, args, { timeout: 10 * 60_000, windowsHide: true }, (err) => (err ? reject(err) : resolve())),
      )
    const tar = process.platform === 'win32' ? path.join(sys, 'tar.exe') : 'tar'
    return run(tar, ['-xf', zip, '-C', dest]).catch(() =>
      run(path.join(sys, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`,
      ]),
    )
  }
}
