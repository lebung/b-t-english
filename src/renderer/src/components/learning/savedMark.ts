// Gạch chấm dưới từ đã lưu trong trình đọc (PLAN UX 4.6, d-en-receptive-11): bỏ nhóm hư từ rất phổ biến
// (the, a, of, and…) để bài đọc không lốm đốm khi kho từ có các từ tần suất cao. Thuần, không React.

/** Hư từ và đại từ rất phổ biến: có trong kho cũng không gạch chân. */
export const FUNCTION_WORDS: ReadonlySet<string> = new Set(
  (
    'a an the and or but nor so yet if as at by for from in into of off on onto out over to up with ' +
    'about after before than then that this these those there here ' +
    'i me my mine you your yours he him his she her hers it its we us our ours they them their theirs ' +
    'am is are was were be been being do does did done have has had having ' +
    'will would can could shall should may might must not no yes ' +
    'what who whom whose which when where why how all any some each both very too just also'
  ).split(' '),
)

/** Có gạch chấm dưới từ này không: đang bật, từ có trong kho và không phải hư từ phổ biến. */
export function markSaved(lower: string, savedWords: ReadonlySet<string> | undefined, enabled = true): boolean {
  if (!enabled || !savedWords) return false
  return savedWords.has(lower) && !FUNCTION_WORDS.has(lower)
}

/** Văn bản có ít nhất một từ sẽ bị gạch chấm không (để chỉ hiện chú thích khi cần). */
export function hasMarkedWord(text: string, savedWords: ReadonlySet<string> | undefined): boolean {
  if (!savedWords?.size) return false
  for (const m of text.matchAll(/[A-Za-z][A-Za-z'’-]*/g)) {
    if (markSaved(m[0].toLowerCase().replace(/[’']s$/, ''), savedWords)) return true
  }
  return false
}
