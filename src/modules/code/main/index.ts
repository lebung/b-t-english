// Main-process side of the Code module (learn programming, Java first): registers the IPC handlers.
import type { Kernel } from '../../../main/kernel'
import type { ModuleMain } from '../../types.main'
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

export const codeMain: ModuleMain = {
  id: 'code',
  register(router, kernel) {
    const svc = codeServiceFor(kernel)
    router.handle('code:overview', () => svc.overview())
    router.handle('code:lesson', ({ id }) => svc.lesson(id))
    router.handle('code:runtime', (input) => svc.runtimeStatus(!!input?.refresh))
    router.handle('code:installRuntime', () => svc.installRuntime())
    router.handle('code:run', ({ code, stdin }) => svc.run(code, stdin))
    router.handle('code:check', ({ lessonId, stepId, code }) => svc.check(lessonId, stepId, code))
    router.handle('code:complete', (input) => svc.complete(input))
    router.handle('code:saveTerms', ({ lessonId }) => svc.saveTerms(lessonId))
    router.handle('code:explain', (input) => svc.explain(input))
  },
}
