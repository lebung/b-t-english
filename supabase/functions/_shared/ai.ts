// Function "ai" cho điện thoại: POST {kind, input} kèm JWT; server dựng prompt theo loại việc, trừ hạn mức ngày
import { dateKeyIn } from './dates.ts'
import { AiError } from './gemini.ts'
import { CORS_HEADERS, makeServices, type HandlerOptions, type ServerEnv } from './handlers.ts'
import { DailyLimitError } from './quota.ts'
import { AI_TASKS } from './tasks/index.ts'
import { BadInput, type AiTask } from './tasks/types.ts'

/** Thân yêu cầu tối đa (âm thanh base64 ~8 MB). */
const MAX_BODY = 9 * 1024 * 1024

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  })

// Múi giờ người học (bảng profiles), lỗi thì dùng giờ Việt Nam
async function timezoneOf(rest: ReturnType<typeof makeServices>['rest'], userId: string): Promise<string> {
  try {
    const rows = await rest.forUser(userId).select<{ timezone: string | null }>('profiles', [], { select: 'timezone' })
    return rows[0]?.timezone || 'Asia/Ho_Chi_Minh'
  } catch {
    return 'Asia/Ho_Chi_Minh'
  }
}

// Xử lý một yêu cầu; tasks tiêm được để test
export async function handleAi(
  req: Request,
  env: ServerEnv,
  opts: HandlerOptions & { tasks?: Record<string, AiTask> } = {},
): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!env.supabaseUrl || !env.serviceRoleKey) return json({ error: 'not_configured' }, 500)
  const s = makeServices(env, opts.fetchImpl, opts.services)
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const user = await s.rest.authUser(jwt, env.anonKey)
  if (!user) return json({ error: 'unauthorized', message: 'Bạn cần đăng nhập lại.' }, 401)
  const text = await req.text().catch(() => '')
  if (text.length > MAX_BODY) return json({ error: 'bad_request', message: 'Dữ liệu gửi lên quá lớn.' }, 413)
  let body: { kind?: unknown; input?: unknown }
  try {
    body = JSON.parse(text) as typeof body
  } catch {
    return json({ error: 'bad_request', message: 'Dữ liệu gửi lên không hợp lệ.' }, 400)
  }
  const tasks = opts.tasks ?? AI_TASKS
  const kind = typeof body?.kind === 'string' ? body.kind : ''
  const t = Object.prototype.hasOwnProperty.call(tasks, kind) ? tasks[kind] : undefined
  if (!t) return json({ error: 'unknown_kind', message: 'Máy chủ chưa hỗ trợ việc này, hãy cập nhật máy chủ.' }, 404)
  let input: unknown
  try {
    input = t.parse(body.input)
  } catch (err) {
    if (err instanceof BadInput) return json({ error: 'bad_request', message: err.message }, 400)
    throw err
  }
  if (!s.ai) return json({ error: 'no_ai', message: 'Máy chủ chưa bật AI (thiếu GEMINI_API_KEY).' }, 503)
  const now = (opts.now ?? (() => new Date()))()
  let used: number
  try {
    used = await s.quota.consume(user.id, dateKeyIn(now, await timezoneOf(s.rest, user.id)))
  } catch (err) {
    if (err instanceof DailyLimitError) return json({ error: 'daily_limit', message: err.userMessage }, 429)
    throw err
  }
  try {
    const result = await t.run({ ai: s.ai, now }, input)
    return json({ result, usage: { used, limit: s.quota.limit } })
  } catch (err) {
    if (err instanceof AiError) {
      opts.log?.(`${kind} ${err.message}`.slice(0, 400))
      return json({ error: `ai_${err.code}`, message: err.userMessage }, 502)
    }
    if (err instanceof BadInput) return json({ error: 'bad_request', message: err.message }, 400)
    opts.log?.(`${kind} failed: ${err instanceof Error ? err.message : String(err)}`.slice(0, 400))
    return json({ error: 'internal', message: 'Lỗi máy chủ, bạn thử lại sau nhé.' }, 500)
  }
}
