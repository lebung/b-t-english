// Client PostgREST tối giản cho Edge Function, dùng service role (bỏ qua RLS)
// Truy vấn dữ liệu từng người bắt buộc qua forUser: tự thêm user_id vào bộ lọc và dòng ghi

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

// Lỗi HTTP từ PostgREST
export class RestError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
    readonly path: string,
  ) {
    super(`Supabase REST ${status} on ${path.split('?')[0]}: ${body.slice(0, 200)}`)
    this.name = 'RestError'
  }
}

/** Bộ lọc dạng cặp [cột, "toán tử.giá trị"], ví dụ ['code', 'eq.123456']. */
export type Filters = [string, string][]

export interface QueryOptions {
  select?: string
  order?: string
  limit?: number
  offset?: number
}

export interface InsertOptions {
  /** Các cột xung đột (phân cách bằng dấu phẩy) cho upsert. */
  onConflict?: string
  /** merge cập nhật dòng cũ, ignore giữ nguyên (chỉ chèn khi mới). */
  resolution?: 'merge' | 'ignore'
  /** Trả về các dòng đã ghi (để biết insert ignore-duplicates có ghi gì không). */
  returning?: boolean
}

// Bộ lọc bằng
export const eq = (v: string | number | boolean) => `eq.${String(v)}`
// Bộ lọc nằm trong danh sách
export const inList = (values: string[]) => `in.(${values.map((v) => `"${v.replace(/"/g, '\\"')}"`).join(',')})`

// Dựng query string từ bộ lọc và tuỳ chọn
function buildQuery(filters: Filters, opts: QueryOptions = {}): string {
  const p = new URLSearchParams()
  p.set('select', opts.select ?? '*')
  for (const [k, v] of filters) p.append(k, v)
  if (opts.order) p.set('order', opts.order)
  if (opts.limit !== undefined) p.set('limit', String(opts.limit))
  if (opts.offset !== undefined) p.set('offset', String(opts.offset))
  return p.toString()
}

// Client REST dùng service role
export class SupabaseRest {
  readonly url: string

  constructor(
    url: string,
    private readonly serviceKey: string,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
  ) {
    this.url = url.replace(/\/+$/, '')
  }

  // Gửi request kèm khoá service role; lỗi HTTP ném RestError
  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers)
    headers.set('apikey', this.serviceKey)
    headers.set('authorization', `Bearer ${this.serviceKey}`)
    if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
    const res = await this.fetchImpl(`${this.url}${path}`, { ...init, headers })
    if (!res.ok) throw new RestError(res.status, await res.text().catch(() => ''), path)
    return res
  }

  // Đọc thân phản hồi thành mảng dòng
  private static async rows<T>(res: Response): Promise<T[]> {
    const text = await res.text()
    if (!text) return []
    const data = JSON.parse(text) as unknown
    return (Array.isArray(data) ? data : [data]) as T[]
  }

  // Đọc dòng theo bộ lọc
  async select<T>(table: string, filters: Filters, opts: QueryOptions = {}): Promise<T[]> {
    return SupabaseRest.rows<T>(await this.request(`/rest/v1/${table}?${buildQuery(filters, opts)}`))
  }

  // Chèn hoặc upsert dòng
  async insert<T = Record<string, unknown>>(
    table: string,
    rows: Record<string, unknown>[],
    opts: InsertOptions = {},
  ): Promise<T[]> {
    if (!rows.length) return []
    const prefer: string[] = [opts.returning ? 'return=representation' : 'return=minimal']
    if (opts.resolution) prefer.push(`resolution=${opts.resolution === 'merge' ? 'merge' : 'ignore'}-duplicates`)
    const q = opts.onConflict ? `?on_conflict=${encodeURIComponent(opts.onConflict)}` : ''
    const res = await this.request(`/rest/v1/${table}${q}`, {
      method: 'POST',
      headers: { prefer: prefer.join(',') },
      body: JSON.stringify(rows),
    })
    return opts.returning ? SupabaseRest.rows<T>(res) : []
  }

  // Cập nhật dòng khớp bộ lọc; bắt buộc có bộ lọc
  async update(table: string, filters: Filters, patch: Record<string, unknown>): Promise<void> {
    if (!filters.length) throw new Error('update without filter')
    const p = new URLSearchParams(filters)
    await this.request(`/rest/v1/${table}?${p.toString()}`, {
      method: 'PATCH',
      headers: { prefer: 'return=minimal' },
      body: JSON.stringify(patch),
    })
  }

  // Xoá dòng khớp bộ lọc; bắt buộc có bộ lọc
  async remove(table: string, filters: Filters): Promise<void> {
    if (!filters.length) throw new Error('delete without filter')
    const p = new URLSearchParams(filters)
    await this.request(`/rest/v1/${table}?${p.toString()}`, { method: 'DELETE', headers: { prefer: 'return=minimal' } })
  }

  // Truy cập giới hạn trong dòng của một người dùng; user_id luôn nằm trong bộ lọc/dòng ghi
  forUser(userId: string): UserRest {
    if (!/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('invalid user id')
    return new UserRest(this, userId)
  }

  // Xác minh access token qua GoTrue; không hợp lệ thì null
  async authUser(jwt: string, anonKey: string): Promise<{ id: string; email: string | null } | null> {
    if (!jwt) return null
    let res: Response
    try {
      res = await this.fetchImpl(`${this.url}/auth/v1/user`, {
        headers: { apikey: anonKey || this.serviceKey, authorization: `Bearer ${jwt}` },
      })
    } catch {
      return null
    }
    if (!res.ok) return null
    const u = (await res.json().catch(() => null)) as { id?: string; email?: string } | null
    return u?.id ? { id: u.id, email: u.email ?? null } : null
  }
}

// Truy cập REST đã gắn user_id
export class UserRest {
  constructor(
    private readonly rest: SupabaseRest,
    readonly userId: string,
  ) {}

  // Thêm bộ lọc user_id, bỏ user_id do nơi gọi truyền
  private scope(filters: Filters): Filters {
    return [['user_id', eq(this.userId)], ...filters.filter(([k]) => k !== 'user_id')]
  }

  select<T>(table: string, filters: Filters = [], opts: QueryOptions = {}): Promise<T[]> {
    return this.rest.select<T>(table, this.scope(filters), opts)
  }

  insert<T = Record<string, unknown>>(
    table: string,
    rows: Record<string, unknown>[],
    opts: InsertOptions = {},
  ): Promise<T[]> {
    return this.rest.insert<T>(
      table,
      rows.map((r) => ({ ...r, user_id: this.userId })),
      opts,
    )
  }

  update(table: string, filters: Filters, patch: Record<string, unknown>): Promise<void> {
    const { user_id: _ignored, ...rest } = patch
    return this.rest.update(table, this.scope(filters), rest)
  }

  remove(table: string, filters: Filters = []): Promise<void> {
    return this.rest.remove(table, this.scope(filters))
  }
}
