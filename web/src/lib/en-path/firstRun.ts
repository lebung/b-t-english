// Người mới (PLAN UX 4.4): soạn kế hoạch 12 tuần chạy nền và tìm bài học đầu tiên, để onboarding và bài xếp lớp
// kết thúc ở bài học đầu tiên thay vì ở trang kế hoạch. Kế hoạch soạn như nút "Tạo kế hoạch" của trang Kế hoạch
// 12 tuần (có mạng thì AI soạn, lỗi hoặc ngoại tuyến thì dùng bộ quy tắc); trang đó đọc cờ "đang soạn" ở đây
// để không tạo trùng.
import { useSyncExternalStore } from 'react'
import { localDateKey } from '@core/dates'
import { aiErrorText } from '../ai'
import { client, useApp } from '../../store'
import { roadmapBrief } from './journey'
import { aiRoadmap } from './journeyAi'
import { loadLibrary, loadSyllabus } from './journeyContent'
import { buildRoadmap, nextLessons, roadmapInput, roadmapRows, type RoadmapAiOutput } from './journeyCore'

let pending: Promise<string | null> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((fn) => fn())

/** Kế hoạch 12 tuần đang được soạn (kể cả chạy nền sau khi rời trang). */
export const roadmapPending = () => pending !== null

export function useRoadmapPending(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    roadmapPending,
    roadmapPending,
  )
}

/**
 * Soạn và ghi kế hoạch 12 tuần. Trả lời nhắn khi AI lỗi (đã dùng bộ quy tắc), null khi AI soạn được hoặc không dùng AI.
 * Đang soạn dở thì trả lại đúng lần đang chạy, không soạn thêm lần nữa.
 */
export function generateRoadmap(useAi: boolean): Promise<string | null> {
  if (pending) return pending
  const run = (async () => {
    const library = await loadLibrary()
    const input = roadmapInput(useApp.getState().cache, library.grammar)
    let ai: RoadmapAiOutput | null = null
    let notice: string | null = null
    if (useAi && !useApp.getState().online) notice = 'Đang ngoại tuyến nên đã tạo kế hoạch không cần mạng.'
    else if (useAi)
      try {
        ai = await aiRoadmap(client, input)
      } catch (e) {
        notice = `Đã tạo kế hoạch không cần mạng. ${aiErrorText(e)}`
      }
    const built = buildRoadmap(input, ai)
    useApp.getState().commit(roadmapRows(useApp.getState().cache, built, new Date()).rows)
    return notice
  })()
  pending = run.finally(() => {
    pending = null
    emit()
  })
  emit()
  return pending
}

/** Chưa có kế hoạch 12 tuần thì soạn nền (không chờ). Lỗi tải nội dung thì bỏ qua: trang Hành trình vẫn có nút tạo. */
export function ensureRoadmapInBackground(): void {
  if (pending || roadmapBrief(useApp.getState().cache, localDateKey())) return
  generateRoadmap(true).catch((e: unknown) => console.warn('[firstRun] roadmap', e))
}

/** Đường dẫn bài giáo trình kế tiếp ở trình độ của người học; chưa tải được giáo trình thì mở trang Giáo trình. */
export async function firstLessonRoute(): Promise<string> {
  try {
    const { syllabus } = await loadSyllabus()
    const next = nextLessons(useApp.getState().cache, syllabus, 1)[0]
    return next ? `/journey/course/${next.id}` : '/journey/course'
  } catch {
    return '/journey/course'
  }
}
