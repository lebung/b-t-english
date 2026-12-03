// Phía main của module đọc: đăng ký handler IPC
import type { ModuleMain } from '../../types.main'
import { registerBookTelegram } from './bookTelegram'
import { READING_MIGRATIONS } from './migrations'
import { ReadingService } from './service'

// Module main của đọc
export const readingMain: ModuleMain = {
  id: 'reading',
  migrations: READING_MIGRATIONS,
  // Đăng ký các kênh IPC
  register(router, kernel) {
    const service = new ReadingService(kernel)
    router.handle('reading:library', () => service.library())
    router.handle('reading:get', (input) => service.get(input.id))
    router.handle('reading:complete', (input) => service.complete(input))
    router.handle('reading:history', (input) => service.history(input ?? {}))
    router.handle('reading:savedWords', () => service.savedWords())
    router.handle('reading:highlights', (input) => service.highlights(input.passageId))
    router.handle('reading:addHighlight', (input) => service.addHighlight(input))
    router.handle('reading:updateHighlight', (input) => service.updateHighlight(input))
    router.handle('reading:deleteHighlight', (input) => service.deleteHighlight(input.id))
    router.handle('reading:generate', (input) => service.generate(input))
    router.handle('reading:deleteGenerated', (input) => service.deleteGenerated(input.id))
    router.handle('reading:explainSentence', (input) => service.explainSentence(input))
    router.handle('reading:retell', (input) => service.retell(input))
    const books = service.books
    router.handle('reading:books', () => books.list())
    router.handle('reading:bookStats', () => books.stats())
    router.handle('reading:bookReminder', () => books.reminder())
    router.handle('reading:setBookReminder', ({ enabled, time, weekly }) => books.setReminder(enabled, time, weekly))
    router.handle('reading:setBookGoal', (goal) => books.setGoal(goal))
    router.handle('reading:saveChapterPosition', ({ id, idx, para }) => books.savePosition(id, idx, para))
    router.handle('reading:importBook', ({ name, base64 }) => books.import(name, base64))
    router.handle('reading:book', ({ id }) => books.view(id))
    router.handle('reading:bookNotebook', ({ id }) => books.notebook(id))
    router.handle('reading:searchBook', ({ id, q }) => books.search(id, q))
    router.handle('reading:bookChapter', ({ id, idx }) => books.chapter(id, idx))
    router.handle('reading:completeChapter', ({ id, idx, seconds }) => books.complete(id, idx, seconds))
    router.handle('reading:deleteBook', ({ id }) => books.delete(id))
    router.handle('reading:saveHardWords', ({ id, idx }) => books.saveHardWords(id, idx))
    router.handle('reading:chapterQuiz', ({ id, idx, fresh }) => books.quiz(id, idx, !!fresh))
    router.handle('reading:checkChapterQuiz', ({ id, idx, answers }) => books.checkQuiz(id, idx, answers))
    registerBookTelegram(kernel, books)
  },
  // Khởi động tác vụ nền (nhắc đọc, tổng kết tuần)
  start(kernel) {
    const books = new ReadingService(kernel).books
    const tick = () => {
      books.reminderTick().catch((err: unknown) => kernel.log.error(`reading reminder failed: ${String(err)}`))
      books.weeklyTick().catch((err: unknown) => kernel.log.error(`reading weekly summary failed: ${String(err)}`))
    }
    const first = setTimeout(tick, 30_000)
    const timer = setInterval(tick, 60_000)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
    }
  },
}
