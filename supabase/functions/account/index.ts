// Edge Function account: người dùng tự xoá tài khoản; logic ở _shared/account.ts
import { handleAccount } from '../_shared/account.ts'
import { readEnv } from '../_shared/handlers.ts'

const env = readEnv((key) => Deno.env.get(key))

Deno.serve((req) => handleAccount(req, env, { log: (msg) => console.log(`[account] ${msg}`) }))
