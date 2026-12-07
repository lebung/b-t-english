// Báo bản iOS mới: so phiên bản và đọc tên release
import { describe, expect, it } from 'vitest'
import {
  ADD_SOURCE_URL,
  ALTSTORE_SOURCE_URL,
  latestIosVersion,
  newerThan,
  versionOfRelease,
} from '../../web/src/lib/update'

describe('iOS update check', () => {
  it('compares versions numerically', () => {
    expect(newerThan('1.4.1', '1.4.0')).toBe(true)
    expect(newerThan('1.10.0', '1.9.9')).toBe(true)
    expect(newerThan('1.4.0', '1.4.0')).toBe(false)
    expect(newerThan('1.3.9', '1.4')).toBe(false)
  })

  it('reads the version from the release name and survives failures', async () => {
    expect(versionOfRelease({ name: 'iOS 1.4.0' })).toBe('1.4.0')
    expect(versionOfRelease({ name: 'ios' })).toBeNull()
    expect(versionOfRelease(null)).toBeNull()
    const ok = (async () => new Response(JSON.stringify({ name: 'iOS 2.0.1' }))) as unknown as typeof fetch
    expect(await latestIosVersion(ok)).toBe('2.0.1')
    const down = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await latestIosVersion(down)).toBeNull()
    expect(ADD_SOURCE_URL).toMatch(/^sidestore:\/\/source\?url=https%3A/)
    expect(ALTSTORE_SOURCE_URL).toMatch(/^altstore:\/\/source\?url=https%3A/)
  })
})
