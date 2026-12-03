// Edge Function scheduler: pg_cron gọi mỗi 5 phút kèm header x-scheduler-secret, gửi nhắc/báo cáo qua Telegram
// Deploy với --no-verify-jwt; logic nằm ở _shared
import { handleScheduler, readEnv } from '../_shared/handlers.ts'

const env = readEnv((key) => Deno.env.get(key))

Deno.serve((req) => handleScheduler(req, env, { log: (msg) => console.log(`[scheduler] ${msg}`) }))
