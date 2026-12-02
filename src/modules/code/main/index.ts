// Main-process side of the Code module (learn programming, Java first): registers the IPC handlers.
import type { Kernel } from '../../../main/kernel'
import type { ModuleMain } from '../../types.main'
import { CertService } from './cert'
import { registerCertTelegram } from './certTelegram'
import { CODE_MIGRATIONS } from './migrations'
import { CodeService } from './service'

const services = new WeakMap<Kernel, CodeService>()

/** One CodeService per kernel, so the Java runtime status (and a running install) is shared. */
export function codeServiceFor(kernel: Kernel): CodeService {
  let svc = services.get(kernel)
  if (!svc) {
    // LQ_CODE_JAVA=none: tests and E2E never pick up a JDK installed on the developer's PC.
    svc = new CodeService(kernel, { fetchImpl: kernel.fetch, ignoreSystem: process.env.LQ_CODE_JAVA === 'none' })
    services.set(kernel, svc)
  }
  return svc
}

/** The Java runtime of the programming mode, shared with other features that need Java (LanguageTool). */
export function javaRuntimeFor(kernel: Kernel) {
  return codeServiceFor(kernel).runtime
}

export const codeMain: ModuleMain = {
  id: 'code',
  migrations: CODE_MIGRATIONS,
  register(router, kernel) {
    const svc = codeServiceFor(kernel)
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
    router.handle('code:finishPlacement', ({ known }) => svc.finishPlacement(known))
    router.handle('code:explain', (input) => svc.explain(input))
    const cert = new CertService(kernel)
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
