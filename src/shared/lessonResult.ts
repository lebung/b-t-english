// Chỉ tính câu có chấm, không làm tròn tỉ lệ trước khi so.
export const LESSON_PASS_PERCENT = 60
export interface LessonScore {
  correct: number
  total: number
}

export function lessonResult(score: LessonScore, allStepsDone: boolean, alreadyCompleted: boolean) {
  // Bài đã xong từ trước thì làm lại điểm thấp vẫn là đã xong, không báo "cần từ 60%"
  const passed =
    allStepsDone && (alreadyCompleted || score.total === 0 || score.correct * 100 >= score.total * LESSON_PASS_PERCENT)
  return { passed, shouldComplete: passed && !alreadyCompleted }
}

export function lessonRetryText({ correct, total }: LessonScore) {
  return {
    vi: `Đúng ${correct}/${total} câu – cần từ ${LESSON_PASS_PERCENT}% để tính là đã học xong`,
    en: `${correct}/${total} correct – you need at least ${LESSON_PASS_PERCENT}% to complete this lesson`,
  }
}

export function firstUnfinishedStep<K extends string>(steps: readonly { kind: K }[], done: readonly K[]) {
  return steps.findIndex((step) => !done.includes(step.kind))
}
