// Cỡ chữ đề thi và bài đọc (PLAN 2.5): Vừa / Lớn / Rất lớn, chỉ đổi cỡ `text-body-read` (đề, phương án, bài học),
// không đổi cỡ gốc của html. Lưu ở máy (localStorage, cài đặt giao diện), áp bằng thuộc tính data-read-size trên body;
// styles.css đổi biến --read-size theo thuộc tính này.
import { useEffect, useState } from 'react'

export type ReadSize = 'md' | 'lg' | 'xl'

export const READ_SIZE_KEY = 'lq.readSize'
export const READ_SIZE_LABEL = 'Cỡ chữ đề thi và bài đọc'
export const READ_SIZES: { value: ReadSize; label: string }[] = [
  { value: 'md', label: 'Vừa' },
  { value: 'lg', label: 'Lớn' },
  { value: 'xl', label: 'Rất lớn' },
]

const EVENT = 'lq:read-size'

/** Đọc giá trị đã lưu; thiếu hay lạ thì "Vừa". */
export function readReadSize(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): ReadSize {
  let v: string | null = null
  try {
    v = storage?.getItem(READ_SIZE_KEY) ?? null
  } catch {
    v = null
  }
  return v === 'lg' || v === 'xl' ? v : 'md'
}

/** Áp lên body (md là mặc định nên bỏ thuộc tính). */
export function applyReadSize(size: ReadSize, body: HTMLElement | undefined = globalThis.document?.body) {
  if (!body) return
  if (size === 'md') delete body.dataset.readSize
  else body.dataset.readSize = size
}

/** Lưu, áp và báo cho các bộ chọn khác đang mở. */
export function setReadSize(size: ReadSize) {
  try {
    localStorage.setItem(READ_SIZE_KEY, size)
  } catch {
    // không lưu được thì vẫn áp cho phiên này
  }
  applyReadSize(size)
  window.dispatchEvent(new CustomEvent(EVENT, { detail: size }))
}

/** Cỡ chữ hiện tại và hàm đổi; mọi nơi dùng hook này cùng cập nhật. */
export function useReadSize(): [ReadSize, (s: ReadSize) => void] {
  const [size, setSize] = useState<ReadSize>(readReadSize)
  useEffect(() => {
    const on = (e: Event) => setSize((e as CustomEvent<ReadSize>).detail)
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return [size, setReadSize]
}
