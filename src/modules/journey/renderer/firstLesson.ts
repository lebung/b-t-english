// Bài học đầu tiên sau onboarding hoặc bài xếp lớp (PLAN UX 4.4, d-en-home-03).
// Luồng người mới kết thúc trong một bài học, không ở trang kế hoạch 12 tuần.
// Phần chọn bài là hàm thuần (test được bằng Node); phần gọi API ở dưới.
import type { CourseOverview } from '../contract'

/** Bài chưa học đầu tiên ở cấp được gợi ý; cấp đó xong hết thì bài chưa học đầu tiên của cả giáo trình. */
export function pickFirstLesson(course: Pick<CourseOverview, 'recommendedLevel' | 'levels'>): string | null {
  const ordered = [
    ...course.levels.filter((l) => l.cefr === course.recommendedLevel),
    ...course.levels.filter((l) => l.cefr !== course.recommendedLevel),
  ]
  for (const level of ordered)
    for (const unit of level.units) for (const lesson of unit.lessons) if (!lesson.completed) return lesson.id
  return null
}

/** Đường dẫn bài đầu tiên; giáo trình rỗng hoặc lỗi thì về trang Giáo trình. */
export function firstLessonRoute(id: string | null): string {
  return id ? `/journey/course/${id}` : '/journey/course'
}

/** Tải giáo trình rồi trả đường dẫn bài đầu tiên; lỗi tải thì về trang Giáo trình (không chặn người mới). */
export async function resolveFirstLessonRoute(load: () => Promise<CourseOverview>): Promise<string> {
  try {
    return firstLessonRoute(pickFirstLesson(await load()))
  } catch {
    return firstLessonRoute(null)
  }
}

/**
 * Tạo kế hoạch 12 tuần chạy nền nếu chưa có, để Hôm nay có kế hoạch khi người mới học xong bài đầu.
 * Một đường tạo duy nhất: có khóa AI thì AI soạn, không có thì dùng bộ quy tắc (máy chính tự lùi).
 * Đã có kế hoạch (làm lại bài xếp lớp) thì không ghi đè.
 */
export function ensureRoadmapInBackground(
  hasRoadmap: () => Promise<unknown>,
  generate: () => Promise<unknown>,
): Promise<void> {
  return hasRoadmap()
    .then((r) => (r ? undefined : generate()))
    .then(
      () => undefined,
      () => undefined,
    )
}
