// Trạng thái rỗng của bản máy tính (PLAN UX 3.7, d-cross-16): mọi <EmptyState> có một bước tiếp theo (prop `action`)
// ngay trong hộp. Ngoại lệ phải có lý do ở bảng ALLOW (hành động nằm ngay cạnh hộp, hoặc là ô chờ chọn trong
// một trang đang làm việc). Bài không tồn tại dùng NotFoundState ("Về danh sách"), không có nút "Thử lại".
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '../..')

/** file (tính từ src/) → các đoạn tiêu đề được phép không có action, kèm lý do. */
const ALLOW: Record<string, Record<string, string>> = {
  'renderer/src/pages/settings/AccountSettings.tsx': {
    'No cloud backups yet': 'nút "Sao lưu lên cloud" nằm ở đầu cùng thẻ, câu giải thích chỉ tới nó',
  },
  'renderer/src/pages/settings/DataSettings.tsx': {
    'No backups yet': 'nút "Sao lưu ngay" nằm ngay trên danh sách, câu giải thích chỉ tới nó',
  },
  'modules/vocabulary/renderer/components/DictionaryPanel.tsx': {
    'Pick a word': 'ô chờ chọn: danh sách từ ở cột bên cạnh',
    'is not in the offline dictionary': 'nút "Giải thích bằng AI" nằm ngay dưới hộp',
  },
  'modules/tutor/renderer/components/MistakesPanel.tsx': {
    'No recurring mistakes yet': 'khung phụ của trang Gia sư, ô chat là hành động',
  },
  'modules/reading/renderer/components/BookNotebook.tsx': {
    'Nothing kept from this book yet': 'khung phụ của trình đọc sách, thao tác bôi đen nằm trong trang đang đọc',
  },
  'modules/reading/renderer/components/ChapterExtras.tsx': {
    'No hard words': 'tin tốt, không có việc phải làm',
  },
  'modules/reading/renderer/components/Panels.tsx': {
    'No highlights yet': 'khung phụ của trình đọc, thao tác bôi đen nằm trong bài đang đọc',
  },
  'modules/reading/renderer/pages/LibraryPage.tsx': {
    'Nothing read yet': 'danh sách bài đọc nằm ngay trên mục Lịch sử đọc',
  },
  'modules/istqb/renderer/pages/TutorPage.tsx': {
    'Chưa có': 'cột phụ cạnh ô hỏi gia sư',
  },
  'modules/coach/renderer/components/AskTab.tsx': {
    'No questions yet': 'ô hỏi nằm ngay trên danh sách câu trả lời',
  },
  'modules/coach/renderer/components/ReportsTab.tsx': {
    'No reports yet': 'ba nút tạo báo cáo nằm ngay trên hộp, câu giải thích chỉ tới nút',
  },
}

function* tsxFiles(dir: string): Generator<string> {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) yield* tsxFiles(p)
    else if (e.name.endsWith('.tsx')) yield p
  }
}

/** Các thẻ <EmptyState …/> (đọc tới hết thẻ, tính cả ngoặc nhọn lồng nhau). */
function emptyStateTags(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/<EmptyState\b/g)) {
    let i = m.index! + m[0].length
    let depth = 0
    for (; i < src.length; i++) {
      const c = src[i]
      if (c === '{') depth++
      else if (c === '}') depth--
      else if (depth === 0 && (src.startsWith('/>', i) || c === '>')) break
    }
    out.push(src.slice(m.index!, i + 2))
  }
  return out
}

/** Trang của bản máy tính (renderer chung và renderer của module). */
const desktopFiles = (): string[] =>
  [...tsxFiles(path.join(ROOT, 'src'))].filter((f) => {
    const rel = path.relative(path.join(ROOT, 'src'), f).replace(/\\/g, '/')
    return rel.startsWith('renderer/') || /^modules\/[^/]+\/renderer\//.test(rel)
  })

describe('trạng thái rỗng máy tính (PLAN 3.7)', () => {
  it('mọi EmptyState có hành động, trừ ngoại lệ có lý do', () => {
    const missing: string[] = []
    const usedAllow = new Set<string>()
    let total = 0
    for (const file of desktopFiles()) {
      const rel = path.relative(path.join(ROOT, 'src'), file).replace(/\\/g, '/')
      if (rel === 'renderer/src/components/ui/index.tsx') continue // định nghĩa và NotFoundState
      for (const tag of emptyStateTags(fs.readFileSync(file, 'utf8'))) {
        total++
        if (/\baction=/.test(tag)) continue
        const allowed = Object.keys(ALLOW[rel] ?? {}).find((k) => tag.includes(k))
        if (allowed) usedAllow.add(`${rel}|${allowed}`)
        else missing.push(`${rel}: ${tag.slice(0, 120).replace(/\s+/g, ' ')}`)
      }
    }
    expect(total).toBeGreaterThan(40)
    expect(missing).toEqual([])
    // Ngoại lệ không còn dùng thì xóa khỏi bảng
    const stale = Object.entries(ALLOW).flatMap(([f, t]) => Object.keys(t).map((k) => `${f}|${k}`))
    expect(stale.filter((k) => !usedAllow.has(k))).toEqual([])
  })

  it('bài không tồn tại không dùng EmptyState tự viết "không tìm thấy" (dùng NotFoundState)', () => {
    const bad: string[] = []
    for (const file of desktopFiles()) {
      const rel = path.relative(path.join(ROOT, 'src'), file).replace(/\\/g, '/')
      if (rel === 'renderer/src/components/ui/index.tsx') continue
      for (const tag of emptyStateTags(fs.readFileSync(file, 'utf8'))) if (/not found'/i.test(tag)) bad.push(rel)
    }
    expect(bad).toEqual([])
  })
})
