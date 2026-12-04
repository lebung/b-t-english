// Dữ liệu đọc trên máy (IndexedDB): bài AI, sách, chương, mục tiêu đọc
import { useCallback, useEffect, useState } from 'react'
import type { BookGoal } from '@modules/reading/contract'
import { bookDb, type BookRecord, type ChapterRecord } from '../../../lib/en-core/books'
import type { StoredPassage } from '../../../lib/en-core/reading'

// Đổi khi kho sách thay đổi ở màn khác (nhập/xoá/hoàn thành chương)
let version = 0
const listeners = new Set<() => void>()
export function bumpBooks() {
  version++
  for (const l of listeners) l()
}

function useVersion() {
  const [v, setV] = useState(version)
  useEffect(() => {
    const l = () => setV(version)
    listeners.add(l)
    return () => {
      listeners.delete(l)
    }
  }, [])
  return v
}

export function useAiPassages(): [StoredPassage[] | null, () => void, string | null] {
  const v = useVersion()
  const [list, setList] = useState<StoredPassage[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    bookDb
      .passages()
      .then((l) => alive && setList(l))
      .catch((e: unknown) => {
        if (!alive) return
        setList([])
        setError(e instanceof Error ? e.message : 'Không đọc được bài đã lưu trên máy.')
      })
    return () => {
      alive = false
    }
  }, [v])
  return [list, bumpBooks, error]
}

export interface BookData {
  books: BookRecord[]
  chapters: ChapterRecord[]
  goal: BookGoal
}

export function useBooks(): { data: BookData | null; error: string | null; reload: () => void } {
  const v = useVersion()
  const [data, setData] = useState<BookData | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    Promise.all([bookDb.books(), bookDb.chapters(), bookDb.goal()])
      .then(([books, chapters, goal]) => alive && setData({ books, chapters, goal }))
      .catch((e: unknown) => {
        if (!alive) return
        setError(e instanceof Error ? e.message : 'Không mở được kho sách trên máy.')
        setData({ books: [], chapters: [], goal: { kind: 'minutes', value: 15 } })
      })
    return () => {
      alive = false
    }
  }, [v])
  return { data, error, reload: useCallback(() => bumpBooks(), []) }
}

export interface OneBook {
  book: BookRecord
  chapters: ChapterRecord[]
}

export function useBook(id: string): { data: OneBook | null | undefined; reload: () => void } {
  const v = useVersion()
  const [data, setData] = useState<OneBook | null | undefined>(undefined)
  useEffect(() => {
    let alive = true
    Promise.all([bookDb.book(id), bookDb.chapters(id)])
      .then(([book, chapters]) => {
        if (alive) setData(book ? { book, chapters: chapters.sort((a, b) => a.idx - b.idx) } : null)
      })
      .catch(() => alive && setData(null))
    return () => {
      alive = false
    }
  }, [id, v])
  return { data, reload: bumpBooks }
}
