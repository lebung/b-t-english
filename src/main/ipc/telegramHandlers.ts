// IPC cho bot Telegram; token chỉ nhận vào, không bao giờ trả ra
import type { Kernel } from '../kernel'
import { TelegramService } from '../kernel/telegram/service'
import { UserError, type IpcRouter } from './router'

// Đăng ký các kênh IPC telegram:* (chế độ local và server)
export function registerTelegramHandlers(r: IpcRouter, k: Kernel): void {
  // Lấy TelegramService thật; kernel khác (vd NullTelegram) thì báo lỗi
  const service = (): TelegramService => {
    if (k.telegram instanceof TelegramService) return k.telegram
    throw new UserError('telegram_unavailable', 'Dịch vụ Telegram không khả dụng trong phiên này.')
  }

  r.handle('telegram:status', () => service().status())
  // Lưu token; đổi lỗi API thành UserError mang mã telegram_*
  r.handle('telegram:setToken', async ({ token }) => {
    const s = service()
    try {
      return await s.setToken(token)
    } catch (err) {
      const e = s.errorMessage(err)
      throw new UserError(`telegram_${e.code}`, e.message)
    }
  })
  r.handle('telegram:removeToken', () => service().removeToken())
  r.handle('telegram:unlink', () => service().unlink())
  r.handle('telegram:test', () => service().sendTest())
  r.handle('telegram:updateSettings', (patch) => service().updateSettings(patch))

  // Chế độ server: bot trung tâm trên Supabase
  r.handle('telegram:serverStatus', () => service().server.status())
  r.handle('telegram:setMode', async ({ mode, serverBot }) => {
    const s = service()
    await s.setMode(mode, serverBot)
    return s.server.status()
  })
  r.handle('telegram:createLinkCode', () => service().server.createLinkCode())
  r.handle('telegram:unlinkServer', async () => {
    const s = service()
    await s.server.unlink()
    return s.server.status()
  })
  r.handle('telegram:pushSchedules', () => service().server.pushSchedules(true))
}
