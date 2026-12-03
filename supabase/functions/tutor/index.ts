// Edge Function tutor: gia sư AI cho PWA, xác thực JWT qua /auth/v1/user, dùng khoá Gemini và hạn mức của server
// Logic nằm ở _shared
import { handleTutor, readEnv } from '../_shared/handlers.ts'

const env = readEnv((key) => Deno.env.get(key))

Deno.serve((req) => handleTutor(req, env, { log: (msg) => console.log(`[tutor] ${msg}`) }))
