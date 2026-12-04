// Edge Function ai: các việc AI của bản điện thoại (chấm bài viết, nói, giải thích, chuyển giọng nói…)
// Xác thực JWT, hạn mức chung với gia sư; logic ở _shared/ai.ts và _shared/tasks
import { handleAi } from '../_shared/ai.ts'
import { readEnv } from '../_shared/handlers.ts'

const env = readEnv((key) => Deno.env.get(key))

Deno.serve((req) => handleAi(req, env, { log: (msg) => console.log(`[ai] ${msg}`) }))
