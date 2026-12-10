// Thanh trên máy tính coi lỗi mạng của main là ngoại tuyến (PLAN UX 3.4). Renderer nhận lỗi dưới dạng chữ
// (last_error), nên chuỗi NETWORK_ERROR_VI ở renderer phải khớp đúng cloudMessage('network'). Project TypeScript
// của main không nhập được file renderer nên test đọc mã nguồn.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { cloudMessage } from '../../src/main/kernel/cloud/client'

describe('desktop sync status – network error text', () => {
  it('NETWORK_ERROR_VI của renderer khớp cloudMessage("network") của main', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../../src/renderer/src/lib/syncStatus.ts'), 'utf8')
    const m = /export const NETWORK_ERROR_VI = '([^']+)'/.exec(src)
    expect(m?.[1]).toBe(cloudMessage('network'))
  })
})
