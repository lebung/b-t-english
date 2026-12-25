// Phía main của mode Code: đăng ký các IPC handler
import type { Kernel } from '../../../main/kernel'
import type { ModuleMain } from '../../types.main'
import { CertService } from './cert'
import { registerCertTelegram } from './certTelegram'
import { CODE_MIGRATIONS } from './migrations'
import { codeSearchSources } from './search'
import { CodeService } from './service'

const services = new WeakMap<Kernel, CodeService>()

// Mỗi kernel một CodeService để dùng chung trạng thái runtime Java
export function codeServiceFor(kernel: Kernel): CodeService {
  let svc = services.get(kernel)
  if (!svc) {
    // LQ_CODE_JAVA=none: test và E2E không dùng JDK cài trên máy dev
    svc = new CodeService(kernel, { fetchImpl: kernel.fetch, ignoreSystem: process.env.LQ_CODE_JAVA === 'none' })
    services.set(kernel, svc)
  }
  return svc
}

// Runtime Java của mode lập trình, dùng chung với các tính năng cần Java (LanguageTool)
export function javaRuntimeFor(kernel: Kernel) {
  return codeServiceFor(kernel).runtime
}

// Module main của mode Code
export const codeMain: ModuleMain = {
  id: 'code',
  migrations: CODE_MIGRATIONS,
  // Đăng ký IPC handler của mode Code lên router
  register(router, kernel) {
    const svc = codeServiceFor(kernel)
    // Ctrl+K: bài tập Java và chủ đề OCP (PLAN 3.3)
    for (const source of codeSearchSources()) kernel.search.addSource(source)
    router.handle('code:overview', () => svc.overview())
    router.handle('code:progress', () => svc.progress())
    router.handle('code:exercise', ({ slug }) => svc.exercise(slug))
    router.handle('code:saveDraft', ({ slug, files }) => svc.saveDraft(slug, files))
    router.handle('code:resetDraft', ({ slug }) => svc.resetDraft(slug))
    router.handle('code:grade', ({ slug, files, durationSec }) => svc.grade(slug, files, durationSec))
    router.handle('code:runtime', (input) => svc.runtimeStatus(!!input?.refresh))
    router.handle('code:installRuntime', () => svc.installRuntime())
    router.handle('code:run', ({ code, stdin }) => svc.run(code, stdin))
    router.handle('code:placement', () => svc.placement())
    router.handle('code:finishPlacement', ({ known, answers }) => svc.finishPlacement(known, answers))
    router.handle('code:explain', (input) => svc.explain(input))
    const cert = new CertService(kernel, kernel.rng)
    router.handle('code:certOverview', () => cert.overview())
    router.handle('code:certLesson', ({ area }) => cert.lesson(area))
    router.handle('code:certRead', ({ area, seconds }) => cert.markRead(area, seconds))
    router.handle('code:certPractice', ({ area, count }) => cert.practice(area, count))
    router.handle('code:certCheck', ({ id, given }) => cert.check(id, given))
    router.handle('code:certExplain', ({ id, given }) => cert.explain(id, given))
    router.handle('code:certMock', () => cert.startMock())
    router.handle('code:certSubmitMock', ({ mockId, ids, answers, seconds }) =>
      cert.submitMock(mockId, ids, answers, seconds),
    )
    router.handle('code:certMockResult', ({ attemptId }) => cert.mockResult(attemptId))
    registerCertTelegram(kernel, cert)
  },
}
