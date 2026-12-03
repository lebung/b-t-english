// Phía main của module writing: đăng ký IPC handler
import path from 'node:path'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import { javaRuntimeFor } from '../../code/main'
import type { ModuleMain } from '../../types.main'
import type { GrammarCheckResult } from '../contract'
import { LanguageTool } from './languagetool'
import { WritingService } from './service'

const tools = new WeakMap<Kernel, LanguageTool>()

// Một LanguageTool cho mỗi kernel (tiến trình server dùng chung, dừng khi thoát)
export function languageToolFor(kernel: Kernel): LanguageTool {
  let lt = tools.get(kernel)
  if (!lt) {
    const java = javaRuntimeFor(kernel)
    lt = new LanguageTool({
      dir: path.join(kernel.paths.userData, 'runtimes'),
      java: async () => {
        await java.detect()
        return java.javaPath()
      },
      fetchImpl: kernel.fetch,
      log: kernel.log,
    })
    tools.set(kernel, lt)
  }
  return lt
}

// Kết quả kiểm tra ngữ pháp gồm trạng thái, Java và các lỗi tìm được
async function grammarResult(kernel: Kernel, text?: string): Promise<GrammarCheckResult> {
  const lt = languageToolFor(kernel)
  const java = javaRuntimeFor(kernel)
  await java.detect()
  const javaReady = java.javaPath() !== null
  if (text === undefined || lt.status().state !== 'ready' || !javaReady)
    return { status: lt.status(), javaReady, matches: null }
  try {
    return { status: lt.status(), javaReady, matches: await lt.check(text) }
  } catch (err) {
    kernel.log.warn(`writing: grammar check failed: ${err instanceof Error ? err.message : String(err)}`)
    throw new UserError('grammar_unavailable', 'Bộ chấm ngữ pháp chưa chạy được. Hãy thử lại sau ít giây.')
  }
}

export const writingMain: ModuleMain = {
  id: 'writing',
  register(router, kernel) {
    const service = new WritingService(kernel)
    router.handle('writing:catalog', () => service.catalog())
    router.handle('writing:submit', (input) => service.submit(input))
    router.handle('writing:analyze', (input) => service.analyze(input.id))
    router.handle('writing:selfCorrect', (input) => service.selfCorrect(input))
    router.handle('writing:get', (input) => service.view(input.id))
    router.handle('writing:history', (input) => service.history(input ?? {}))
    router.handle('writing:delete', (input) => service.delete(input.id))
    router.handle('writing:grammarStatus', () => grammarResult(kernel))
    router.handle('writing:grammarInstall', async () => {
      void languageToolFor(kernel).install()
      return grammarResult(kernel)
    })
    router.handle('writing:grammarCheck', ({ text }) => grammarResult(kernel, text))
  },
  start(kernel) {
    return () => languageToolFor(kernel).stop()
  },
}
