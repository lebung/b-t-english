import { courseAnswer } from '@shared/evidence'
import { recordEvidence } from '../../../main/kernel/learner/evidence'
// Phía main của module journey: đăng ký handler IPC
import type { Kernel } from '../../../main/kernel'
import type { IpcRouter } from '../../../main/ipc/router'
import type { ModuleMain } from '../../types.main'
import { MasteryService } from './mastery'
import { AssessmentService } from './assessment'
import { CourseService } from './course'
import { PlanService } from './plan'
import { RoadmapService } from './roadmap'
import { VoaService } from '../../voa/main'

// Tạo các dịch vụ của module
export function createJourneyServices(kernel: Kernel) {
  const assessment = new AssessmentService(kernel)
  const roadmap = new RoadmapService(kernel)
  const course = new CourseService(kernel)
  const plan = new PlanService(kernel, roadmap, course, new VoaService(kernel))
  return { assessment, roadmap, plan, course, mastery: new MasteryService(kernel) }
}

// Module main của journey
export const journeyMain: ModuleMain = {
  id: 'journey',
  // Đăng ký các kênh IPC
  register(router: IpcRouter, kernel: Kernel) {
    const { assessment, roadmap, plan, course, mastery } = createJourneyServices(kernel)
    const changed = (what: string) => kernel.push('data-changed', { module: 'journey', what })

    router.handle('journey:dashboard', () => {
      const last = assessment.latest()
      return plan.dashboard(last ? { id: last.id, completedAt: last.completedAt, overall: last.overall } : null)
    })
    router.handle('journey:today', () => plan.todayPlan())
    router.handle('journey:mastery', () => mastery.view().overview())
    router.handle('journey:masteryTopic', ({ id }) => mastery.view().detail(id))
    router.handle('journey:retry', ({ id }) => mastery.view().retry(id))
    router.handle('journey:retryAnswer', ({ id, run, item, choice }) => mastery.retryAnswer(id, run, item, choice))
    router.handle('journey:mistakeDismiss', ({ id }) => mastery.dismiss(id))
    router.handle('journey:session', () => plan.session())
    router.handle('journey:sessionMinutes', ({ minutes }) => plan.sessionMinutes(minutes))
    router.handle('journey:sessionSkip', ({ key, undo }) => plan.sessionSkip(key, undo))
    router.handle('journey:sessionCheck', () => plan.sessionCheck())
    router.handle('journey:sessionCheckAnswer', ({ id, choice }) => plan.sessionCheckAnswer(id, choice))
    router.handle('journey:planStatus', ({ id, status }) => plan.setStatus(id, status))

    router.handle('journey:assessmentStart', (input) => assessment.start(input?.resume ?? true))
    router.handle('journey:assessmentState', ({ id }) => assessment.session(id))
    router.handle('journey:assessmentAnswer', ({ id, itemId, choice }) => assessment.answer(id, itemId, choice))
    router.handle('journey:assessmentWriting', ({ id, text }) => assessment.writing(id, text))
    router.handle('journey:assessmentSpeaking', ({ id, transcript, durationSec }) =>
      assessment.speaking(id, transcript, durationSec),
    )
    router.handle('journey:assessmentFinish', ({ id }) => {
      const res = assessment.finish(id)
      changed('skills')
      return res
    })
    router.handle('journey:assessmentLatest', () => assessment.latest())
    router.handle('journey:assessmentHistory', () => assessment.history())
    router.handle('journey:placementSkip', () => {
      const res = assessment.skip()
      changed('skills')
      return res
    })

    router.handle('journey:roadmap', () => roadmap.get())
    router.handle('journey:roadmapGenerate', (input) => roadmap.generate(input?.useAi ?? true))
    router.handle('journey:roadmapWeek', ({ weekId, status }) => roadmap.setWeekStatus(weekId, status))
    router.handle('journey:roadmapNotes', ({ notes }) => roadmap.setNotes(notes))

    router.handle('journey:course', () => course.overview())
    router.handle('journey:courseLesson', ({ id }) => course.lesson(id))
    router.handle('journey:courseAnswer', ({ id, run, step, item, correct }) => {
      const lesson = course.lesson(id)
      if (
        typeof item === 'string' &&
        (step !== 'quiz' || correct === null || !lesson.checks.some((q) => q.id === item))
      )
        return false
      return recordEvidence(
        kernel.db,
        kernel.now().toISOString(),
        courseAnswer(id, step, item, true, correct),
        run + ':' + step + ':' + item,
      )
    })
    router.handle('journey:courseComplete', ({ id, completed }) => course.complete(id, completed))
    router.handle('journey:courseSaveWords', ({ id }) => course.saveWords(id))
    router.handle('journey:unitTest', ({ unitId }) => course.unitTest(unitId))
    router.handle('journey:levelTest', ({ cefr }) => course.levelTest(cefr))
    router.handle('journey:levelTestSubmit', (input) => course.submitLevelTest(input))
    router.handle('journey:unitTestSubmit', (input) => course.submitUnitTest(input))
  },
}
