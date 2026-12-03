// Nhập một lần cấu hình bot Python cũ rồi xoá file chứa bí mật
import fs from 'node:fs'
import path from 'node:path'
import type { Kernel } from '..'

// Các cờ settings dùng chung cho service, module coach và bộ nhập này
export const TELEGRAM_FLAGS = {
  chatId: 'telegram.chatId',
  imageProvider: 'telegram.imageProvider',
  imageModel: 'telegram.imageModel',
  offset: 'telegram.offset',
  // @username của bot (không bí mật), làm mới bằng getMe
  botUsername: 'telegram.botUsername',
  // 'local' (app tự polling bot của người học) hoặc 'server' (bot trung tâm Supabase)
  mode: 'telegram.mode',
  // @username bot server, hiện trong hướng dẫn chế độ server
  serverBot: 'telegram.serverBot',
  // JSON {hash, userId, at} của lần đẩy lịch coach gần nhất lên notification_schedules
  schedulesPushed: 'telegram.schedulesPushed',
} as const

interface LegacyConfig {
  bot_token?: string
  chat_id?: string | number
  gemini_api_key?: string
  gemini_model?: string
  gemini_image_model?: string
  image_provider?: string
}

export function legacyConfigPath(userData: string): string {
  return path.join(userData, 'legacy', 'telegram-config.json')
}

// Ghi đè file bằng số 0 rồi xoá để token không còn trên đĩa dạng rõ
function shred(file: string) {
  try {
    const size = fs.statSync(file).size
    fs.writeFileSync(file, Buffer.alloc(size, 0))
  } catch {
    // Bỏ qua lỗi
  }
  fs.rmSync(file, { force: true })
}

// Nhập config bot Python cũ; chỉ trả tên mục đã nhập, không bao giờ trả giá trị bí mật
export function importLegacyTelegramConfig(k: Kernel): string[] {
  const file = legacyConfigPath(k.paths.userData)
  if (!fs.existsSync(file)) return []
  const imported: string[] = []
  try {
    const cfg = JSON.parse(fs.readFileSync(file, 'utf8')) as LegacyConfig
    if (cfg.bot_token && /^\d+:[\w-]{20,}$/.test(cfg.bot_token.trim())) {
      k.keys.set('telegram', cfg.bot_token.trim())
      imported.push('bot token')
    }
    const chatId = String(cfg.chat_id ?? '').trim()
    if (/^-?\d+$/.test(chatId)) {
      k.settings.setFlag(TELEGRAM_FLAGS.chatId, chatId)
      imported.push('chat id')
    }
    if (cfg.gemini_api_key && !k.keys.has('gemini')) {
      k.ai.setKey('gemini', cfg.gemini_api_key.trim())
      imported.push('Gemini key')
    }
    if (cfg.gemini_model) k.ai.updateConfig({ geminiModel: cfg.gemini_model })
    if (cfg.image_provider && ['pollinations', 'gemini', 'off'].includes(cfg.image_provider))
      k.settings.setFlag(TELEGRAM_FLAGS.imageProvider, cfg.image_provider)
    if (cfg.gemini_image_model) k.settings.setFlag(TELEGRAM_FLAGS.imageModel, cfg.gemini_image_model)
    k.log.info(`legacy Telegram config imported: ${imported.join(', ') || 'nothing usable'}`)
  } catch (err) {
    k.log.warn(`legacy Telegram config could not be imported: ${err instanceof Error ? err.message : String(err)}`)
    return imported
  }
  shred(file)
  try {
    fs.rmdirSync(path.dirname(file))
  } catch {
    // Bỏ qua lỗi
  }
  return imported
}
