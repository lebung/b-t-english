// Luật chọn tranh cảnh cho thẻ sân khấu (màn Hôm nay): hàm thuần, cùng đầu vào luôn cho cùng một cảnh.
// Mỗi mảng việc ánh xạ sang 2–3 cảnh hợp nghĩa, khớp kiểu Scene['backdrop'].
import type { Scene } from './content'

export type StageBackdrop = Scene['backdrop']

/** Bảng cảnh theo mảng học (mỗi mảng 2–3 cảnh hợp nghĩa). */
export const STAGE_SCENES: Readonly<Record<string, readonly StageBackdrop[]>> = {
  speaking: ['cafe', 'interview-room', 'hotel-lobby'],
  listening: ['train', 'airport', 'market'],
  writing: ['office', 'apartment'],
  reading: ['park', 'museum', 'apartment'],
  book: ['apartment', 'park', 'museum'],
  vocabulary: ['market', 'cafe', 'park'],
  review: ['market', 'cafe', 'park'],
  grammar: ['office', 'museum'],
  journey: ['office', 'park', 'city-night'],
  course: ['office', 'park', 'city-night'],
  lesson: ['office', 'park', 'city-night'],
  cinema: ['city-night', 'street-rain', 'spaceship'],
  story: ['city-night', 'street-rain', 'spaceship'],
  voa: ['street-rain', 'city-night', 'cafe'],
  tutor: ['cafe', 'interview-room', 'hotel-lobby'],
  assessment: ['lab', 'interview-room'],
  'resume-assessment': ['lab', 'interview-room'],
  roadmap: ['airport', 'train'],
  'create-plan': ['airport', 'train'],
  onboarding: ['city-night', 'park'],
  'plan-done': ['park', 'museum'],
}

/** Cảnh dự phòng khi mảng chưa có trong bảng. */
export const DEFAULT_STAGE_SCENES: readonly StageBackdrop[] = ['office', 'park', 'city-night']

// Băm FNV-1a 32-bit để chọn chỉ số ổn định theo khóa
function hashKey(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Chọn một cảnh SVG ổn định theo mảng việc và khóa (tiêu đề hoặc mã bài). */
export function pickStageScene(area: string | null | undefined, seed?: string | null): StageBackdrop {
  const key = (area ?? '').trim().toLowerCase()
  const list = STAGE_SCENES[key] ?? DEFAULT_STAGE_SCENES
  const salt = (seed ?? '').trim().toLowerCase()
  const idx = hashKey(`${key}:${salt}`) % list.length
  return list[idx] ?? 'office'
}
