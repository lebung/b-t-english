// Trạng thái lỗi, không tìm thấy và cần mạng của bản máy tính (PLAN UX 3.7, d-en-home-22, p-en-b-15)
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { ErrorState, isNotFound, NetLabel, NotFoundState } from '@/components/ui'
import { ApiError } from '@/lib/api'

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(h(MemoryRouter, null, el))
const notFound = new ApiError({ code: 'not_found', message: 'Không tìm thấy bài học này trong khóa học.' })
const failed = new ApiError({ code: 'internal', message: 'Máy chủ đang lỗi.' })

describe('bài không tồn tại', () => {
  it('isNotFound chỉ nhận mã not_found', () => {
    expect(isNotFound(notFound)).toBe(true)
    expect(isNotFound(failed)).toBe(false)
    expect(isNotFound('Không tìm thấy')).toBe(false)
    expect(isNotFound(null)).toBe(false)
  })

  it('NotFoundState: "Không tìm thấy bài" và nút "Về danh sách", không có "Thử lại"', () => {
    const out = html(h(NotFoundState, { to: '/journey/course' }))
    expect(out).toContain('Không tìm thấy bài')
    expect(out).toContain('Về danh sách')
    expect(out).not.toContain('Thử lại')
  })

  it('ErrorState với lỗi not_found: có backTo thì thành NotFoundState, không thì bỏ nút Thử lại', () => {
    const retry = () => undefined
    const withBack = html(h(ErrorState, { error: notFound, onRetry: retry, backTo: '/reading' }))
    expect(withBack).toContain('not-found-state')
    expect(withBack).toContain('Về danh sách')
    expect(withBack).not.toContain('Thử lại')
    expect(html(h(ErrorState, { error: notFound, onRetry: retry }))).not.toContain('Thử lại')
    // Lỗi khác vẫn có Thử lại
    expect(html(h(ErrorState, { error: failed, onRetry: retry, backTo: '/reading' }))).toContain('Thử lại')
  })

  it('mã trong đường dẫn sai dạng (invalid_input) ở trang chi tiết: thành NotFoundState, không lộ tên khóa', () => {
    const badId = new ApiError({ code: 'invalid_input', message: 'Dữ liệu không hợp lệ (attemptId: Invalid UUID).' })
    const out = html(h(ErrorState, { error: badId, onRetry: () => undefined, backTo: '/istqb/history' }))
    expect(out).toContain('not-found-state')
    expect(out).not.toContain('attemptId')
    expect(out).not.toContain('Thử lại')
    // Không có backTo (form, hộp thoại) thì vẫn là lỗi thường
    expect(html(h(ErrorState, { error: badId }))).toContain('attemptId')
  })
})

describe('nút cần mạng', () => {
  it('NetLabel thêm "· Cần mạng" khi ngoại tuyến, có mạng thì giữ nguyên nhãn', () => {
    expect(html(h(NetLabel, { online: true, children: 'Hỏi' }))).toBe('Hỏi')
    const off = html(h(NetLabel, { online: false, children: 'Hỏi' }))
    expect(off).toContain('Hỏi')
    expect(off).toContain('· Cần mạng')
  })
})
