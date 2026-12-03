// Edge Function telegram-bot: webhook của bot Telegram trung tâm
// Deploy với --no-verify-jwt (Telegram không gửi JWT), xác thực bằng header X-Telegram-Bot-Api-Secret-Token
import { handleTelegramWebhook, readEnv } from '../_shared/handlers.ts'

const env = readEnv((key) => Deno.env.get(key))

Deno.serve((req) => handleTelegramWebhook(req, env, { log: (msg) => console.log(`[telegram-bot] ${msg}`) }))
