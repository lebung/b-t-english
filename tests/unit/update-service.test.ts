import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UpdateStatus } from '../../src/shared/types'
import { describeUpdateError, plainNotes, UpdateService, type UpdaterLike } from '../../src/main/update/updateService'

/** Stand-in for electron-updater's autoUpdater: tests drive its events by hand. */
class FakeUpdater extends EventEmitter implements UpdaterLike {
  autoDownload = true
  autoInstallOnAppQuit = false
  checks = 0
  downloads = 0
  installs: [boolean | undefined, boolean | undefined][] = []
  checkResult: () => Promise<unknown> = async () => null
  downloadResult: () => Promise<unknown> = async () => []
  override on(event: string, listener: (...args: never[]) => void): this {
    return super.on(event, listener as (...args: unknown[]) => void)
  }
  checkForUpdates() {
    this.checks++
    return this.checkResult()
  }
  downloadUpdate() {
    this.downloads++
    return this.downloadResult()
  }
  quitAndInstall(isSilent?: boolean, isForceRunAfter?: boolean) {
    this.installs.push([isSilent, isForceRunAfter])
  }
}

function setup(opts: { auto?: boolean; updater?: FakeUpdater | null; reason?: 'dev' | 'portable' } = {}) {
  const updater = opts.updater === undefined ? new FakeUpdater() : opts.updater
  const published: UpdateStatus[] = []
  const ready: string[] = []
  const saved: string[] = []
  let auto = opts.auto ?? true
  const svc = new UpdateService({
    currentVersion: '1.6.0',
    updater,
    unsupportedReason: opts.reason,
    autoUpdate: () => auto,
    publish: (s) => published.push(s),
    beforeInstall: async () => {
      saved.push('flushed')
    },
    notifyReady: (v) => ready.push(v),
    now: () => new Date('2026-12-01T08:00:00Z'),
  })
  return { svc, updater: updater as FakeUpdater, published, ready, saved, setAuto: (v: boolean) => (auto = v) }
}

const flush = () => new Promise((r) => setTimeout(r, 0))

afterEach(() => vi.useRealTimers())

describe('UpdateService', () => {
  it('reports unsupported copies (development / portable) and never calls an updater', async () => {
    const { svc } = setup({ updater: null, reason: 'portable' })
    expect(svc.status()).toMatchObject({ state: 'unsupported', reason: 'portable', currentVersion: '1.6.0' })
    expect((await svc.check()).state).toBe('unsupported')
    expect((await svc.install()).state).toBe('unsupported')
    const stop = svc.start()
    stop()
  })

  it('takes over downloading: autoDownload off, install on quit on', () => {
    const { updater } = setup()
    expect(updater.autoDownload).toBe(false)
    expect(updater.autoInstallOnAppQuit).toBe(true)
  })

  it('downloads a found version in the background when "update automatically" is on', async () => {
    const { svc, updater, published, ready } = setup({ auto: true })
    updater.checkResult = async () => {
      updater.emit('checking-for-update')
      updater.emit('update-available', {
        version: '1.6.1',
        releaseNotes: '<p>Sửa lỗi <b>Telegram</b></p><ul><li>Nhanh hơn</li></ul>',
        releaseDate: '2026-12-01',
      })
    }
    await svc.check()
    expect(updater.downloads).toBe(1)
    expect(svc.status()).toMatchObject({
      state: 'downloading',
      version: '1.6.1',
      notes: 'Sửa lỗi Telegram\n• Nhanh hơn',
    })
    updater.emit('download-progress', { percent: 42.6 })
    expect(svc.status().percent).toBe(43)
    updater.emit('update-downloaded', { version: '1.6.1' })
    expect(svc.status()).toMatchObject({ state: 'ready', percent: 100 })
    expect(ready).toEqual(['1.6.1'])
    expect(updater.installs).toEqual([]) // waits for the learner's click
    expect(published.map((s) => s.state)).toContain('available')
  })

  it('only announces a version when automatic updates are off; the button downloads then restarts', async () => {
    const { svc, updater, saved, ready } = setup({ auto: false })
    updater.checkResult = async () => {
      updater.emit('update-available', { version: '1.7.0' })
    }
    await svc.check()
    expect(svc.status().state).toBe('available')
    expect(updater.downloads).toBe(0)

    const afterClick = await svc.install()
    expect(afterClick).toMatchObject({ state: 'downloading', installWhenReady: true })
    expect(updater.downloads).toBe(1)
    updater.emit('update-downloaded', { version: '1.7.0' })
    await flush()
    expect(saved).toEqual(['flushed'])
    expect(updater.installs).toEqual([[true, true]]) // silent install, start the new version afterwards
    expect(ready).toEqual([]) // installing right away, no "ready" notification
  })

  it('installs a ready download immediately, once, after saving data', async () => {
    const { svc, updater, saved } = setup()
    updater.emit('update-available', { version: '1.6.1' })
    updater.emit('update-downloaded', { version: '1.6.1' })
    await svc.install()
    await svc.install()
    expect(saved).toEqual(['flushed'])
    expect(updater.installs).toHaveLength(1)
  })

  it('the button checks first when nothing was found yet', async () => {
    const { svc, updater } = setup({ auto: false })
    updater.checkResult = async () => {
      updater.emit('update-available', { version: '1.6.2' })
    }
    await svc.install()
    expect(updater.checks).toBe(1)
    expect(updater.downloads).toBe(1)
    expect(svc.status().installWhenReady).toBe(true)
  })

  it('says so when already up to date and does not re-check while downloading', async () => {
    const { svc, updater } = setup()
    updater.checkResult = async () => {
      updater.emit('update-not-available', { version: '1.6.0' })
    }
    expect((await svc.check()).state).toBe('none')
    expect(svc.status().lastCheckedAt).toBe('2026-12-01T08:00:00.000Z')
    updater.emit('download-progress', { percent: 5 })
    await svc.check()
    expect(updater.checks).toBe(1)
  })

  it('turns failures into a readable error and allows a retry', async () => {
    const { svc, updater } = setup()
    updater.checkResult = async () => {
      throw new Error('net::ERR_INTERNET_DISCONNECTED')
    }
    const s = await svc.check()
    expect(s.state).toBe('error')
    expect(s.error).toMatch(/Internet/)
    updater.checkResult = async () => {
      updater.emit('update-not-available', {})
    }
    expect((await svc.check()).state).toBe('none')
  })

  it('a failed download clears the pending restart', async () => {
    const { svc, updater } = setup({ auto: false })
    updater.emit('update-available', { version: '1.6.1' })
    updater.downloadResult = async () => {
      throw new Error('sha512 checksum mismatch')
    }
    await svc.install()
    await flush()
    expect(svc.status()).toMatchObject({ state: 'error', installWhenReady: false })
    expect(svc.status().error).toMatch(/mã kiểm tra/)
    expect(updater.installs).toEqual([])
  })

  it('checks after start-up and on the interval only while automatic updates are on', async () => {
    vi.useFakeTimers()
    const { svc, updater, setAuto } = setup()
    const s2 = new UpdateService({
      currentVersion: '1.6.0',
      updater,
      autoUpdate: () => true,
      publish: () => undefined,
      beforeInstall: async () => undefined,
      firstCheckDelayMs: 1000,
      intervalMs: 10_000,
    })
    void svc
    updater.checkResult = async () => {
      updater.emit('update-not-available', {})
    }
    const stop = s2.start()
    await vi.advanceTimersByTimeAsync(1000)
    expect(updater.checks).toBe(1)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(updater.checks).toBe(2)
    stop()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(updater.checks).toBe(2)

    setAuto(false)
    const stop2 = svc.start()
    await vi.advanceTimersByTimeAsync(6 * 60 * 60 * 1000 + 20_000)
    expect(updater.checks).toBe(2)
    stop2()
  })
})

describe('update helpers', () => {
  it('turns release notes into short plain text', () => {
    expect(plainNotes(null)).toBeNull()
    expect(plainNotes('<h2>1.6.1</h2><p>A &amp; B<br>C &lt;3</p>')).toBe('1.6.1\nA & B\nC <3')
    expect(
      plainNotes([
        { version: '1.6.1', note: 'Fix' },
        { version: '1.6.0', note: null },
      ]),
    ).toBe('1.6.1\nFix\n\n1.6.0')
    expect(plainNotes('<p> </p>')).toBeNull()
    expect(plainNotes('x'.repeat(5000))?.length).toBe(4000)
  })

  it('explains common failures in Vietnamese', () => {
    expect(describeUpdateError(new Error('getaddrinfo ENOTFOUND github.com'))).toMatch(/Internet/)
    expect(describeUpdateError(new Error('HttpError: 404 Not Found'))).toMatch(/Chưa tìm thấy bản phát hành/)
    expect(describeUpdateError(new Error('ENOSPC: no space left'))).toMatch(/đầy/)
    expect(describeUpdateError('weird\nstack')).toBe('Cập nhật lỗi: weird')
  })
})
