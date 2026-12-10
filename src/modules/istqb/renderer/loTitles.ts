// Tên tiếng Việt của các LO (từ bài học), tải một lần cho cả phiên để mọi màn gọi LO cùng một tên
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'

type Titles = ReadonlyMap<string, string>

let cache: Titles | null = null
let pending: Promise<Titles> | null = null

function load(): Promise<Titles> {
  pending ??= api('istqb:lessons')
    .then((ls) => {
      cache = new Map(ls.map((l) => [l.lo, l.titleVi]))
      return cache
    })
    .catch(() => {
      // Lần sau thử lại; trong lúc chờ các màn hiện mã LO
      pending = null
      return new Map<string, string>()
    })
  return pending
}

// Bản đồ mã LO → tên tiếng Việt; rỗng trong lúc tải
export function useLoTitles(): Titles {
  const [titles, setTitles] = useState<Titles>(() => cache ?? new Map())
  useEffect(() => {
    if (cache) return
    let live = true
    void load().then((t) => live && setTitles(t))
    return () => {
      live = false
    }
  }, [])
  return titles
}
