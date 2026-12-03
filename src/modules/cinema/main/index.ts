// Phía main của cinema: đăng ký handler IPC
import type { ModuleMain } from '../../types.main'
import { CinemaService } from './service'

// Module main của cinema
export const cinemaMain: ModuleMain = {
  id: 'cinema',
  // Đăng ký các kênh IPC
  register(router, kernel) {
    const service = new CinemaService(kernel)
    router.handle('cinema:list', () => service.list())
    router.handle('cinema:story', (input) => service.story(input.id))
    router.handle('cinema:start', (input) => service.start(input.id, input.restart))
    router.handle('cinema:advance', (input) => service.advance(input))
    router.handle('cinema:generate', (input) => service.generate(input))
    router.handle('cinema:deleteStory', (input) => service.deleteStory(input.id))
  },
}
