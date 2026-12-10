// Phía main của mode ISTQB: đăng ký các IPC handler
import type { ModuleMain } from '../../types.main'
import { GlossaryService } from './glossary'
import { ISTQB_MIGRATIONS } from './migrations'
import { istqbSearchSources } from './search'
import { IstqbService } from './service'
import { translationReportRow } from './translationReport'
import { TutorService } from './tutor'

// Module main của mode ISTQB
export const istqbMain: ModuleMain = {
  id: 'istqb',
  migrations: ISTQB_MIGRATIONS,
  // Đăng ký IPC handler của mode ISTQB lên router
  register(router, kernel) {
    const svc = new IstqbService(kernel, kernel.rng)
    // Gói đề mẫu người học đặt vào thư mục dữ liệu
    try {
      svc.importPacks()
    } catch (e) {
      kernel.log.warn(`istqb: import packs failed: ${String(e)}`)
    }
    const gloss = new GlossaryService(kernel, kernel.rng)
    // Ctrl+K: bài học LO, thuật ngữ, câu hỏi (PLAN 3.3)
    for (const source of istqbSearchSources(svc)) kernel.search.addSource(source)
    const tutor = new TutorService(
      kernel,
      (attemptId, index) => svc.reviewedQuestion(attemptId, index),
      (id, version) => svc.bankQuestion(id, version),
    )
    router.handle('istqb:overview', () => svc.overview())
    router.handle('istqb:start', (input) => svc.start(input))
    router.handle('istqb:exam', ({ attemptId }) => svc.exam(attemptId))
    router.handle('istqb:answer', (input) => svc.answer(input))
    router.handle('istqb:discard', ({ attemptId }) => svc.discard(attemptId))
    router.handle('istqb:submit', (input) => svc.submit(input))
    router.handle('istqb:result', ({ attemptId }) => svc.result(attemptId))
    router.handle('istqb:history', (filter) => svc.history(filter))
    router.handle('istqb:compare', ({ attemptIds }) => svc.compare(attemptIds))
    router.handle('istqb:dashboard', (filter) => svc.dashboard(filter))
    router.handle('istqb:report', (input) => svc.report(input))
    router.handle('istqb:explain', (input) => svc.explain(input))
    router.handle('istqb:reports', (filter) => svc.reports(filter))
    router.handle('istqb:reportGet', ({ id }) => svc.reportGet(id))
    router.handle('istqb:bank', (filter) => svc.bank(filter))
    router.handle('istqb:setStatus', (input) => svc.setStatus(input))
    router.handle('istqb:reviewQuestion', (input) => svc.reviewQuestion(input))
    router.handle('istqb:import', (input) => svc.importQuestions(input))
    router.handle('istqb:generate', (input) => svc.generate(input))
    router.handle('istqb:prepareDiagnostic', (input) => svc.prepareDiagnostic(input))
    router.handle('istqb:glossary', () => gloss.glossary())
    router.handle('istqb:termQuiz', (input) => gloss.quiz(input))
    router.handle('istqb:termAnswer', (input) => gloss.answer(input))
    router.handle('istqb:lessons', () => svc.lessons())
    router.handle('istqb:lesson', ({ lo }) => svc.lesson(lo))
    router.handle('istqb:tutorAsk', (input) => tutor.ask(input))
    router.handle('istqb:tutorThread', ({ thread }) => tutor.thread(thread))
    router.handle('istqb:tutorThreads', () => tutor.threads())
    router.handle('istqb:reportTranslation', (input) => {
      kernel.sync.enqueuePushOnly(translationReportRow(input, kernel.now(), () => crypto.randomUUID()))
      return { queued: true as const }
    })
    router.handle('istqb:checkAnswer', (input) => svc.checkAnswer(input))
    // Phản biện đáp án, ghi vào hội thoại của câu để hỏi tiếp
    router.handle('istqb:dispute', async (input) => {
      const { reply, provider, model, ...result } = await svc.dispute(input)
      const discussion = tutor.logDispute({
        questionId: input.id,
        version: input.version,
        lo: result.question.lo,
        text: `Phản biện: đáp án đúng là ${[...input.answer].sort().join(', ')}. ${input.reason.trim()}`,
        reply,
        provider,
        model,
      })
      return { ...result, discussion }
    })
  },
}
