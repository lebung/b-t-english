// Hạn mức AI theo ngày cho mỗi người trên khoá Gemini của server (bảng ai_usage, một dòng/người/ngày)
// Ngày tính theo lịch của người học; mặc định 100 lượt, secret AI_DAILY_LIMIT ghi đè
import type { AiModel, GenerateInput } from './gemini.ts'
import { eq, type SupabaseRest } from './rest.ts'

export const DEFAULT_AI_DAILY_LIMIT = 100

// Đọc hạn mức từ secret, sai thì dùng mặc định
export function parseLimit(raw: string | undefined | null): number {
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : DEFAULT_AI_DAILY_LIMIT
}

// Lỗi hết hạn mức ngày, kèm lời nhắn tiếng Việt
export class DailyLimitError extends Error {
  constructor(readonly limit: number) {
    super(`daily AI limit of ${limit} reached`)
    this.name = 'DailyLimitError'
  }
  get userMessage(): string {
    return `⏳ Hôm nay bạn đã dùng hết ${this.limit} lượt AI miễn phí. Hạn mức sẽ được làm mới lúc 0:00. Trong lúc chờ, bạn vẫn dùng được /today, /review, /habits.`
  }
}

// Đếm lượt AI mỗi ngày của người dùng
export class AiQuota {
  constructor(
    private readonly rest: SupabaseRest,
    readonly limit: number = DEFAULT_AI_DAILY_LIMIT,
  ) {}

  // Số lượt đã dùng trong ngày
  async used(userId: string, day: string): Promise<number> {
    const rows = await this.rest
      .forUser(userId)
      .select<{ requests: number }>('ai_usage', [['day', eq(day)]], { select: 'requests' })
    return Number(rows[0]?.requests ?? 0)
  }

  // Tính một lượt; đã chạm hạn mức thì ném DailyLimitError
  async consume(userId: string, day: string): Promise<number> {
    const used = await this.used(userId, day)
    if (used >= this.limit) throw new DailyLimitError(this.limit)
    await this.rest
      .forUser(userId)
      .insert('ai_usage', [{ day, requests: used + 1 }], { onConflict: 'user_id,day', resolution: 'merge' })
    return used + 1
  }

  // Bọc model để mỗi lần gọi đều trừ hạn mức trước
  metered(ai: AiModel, userId: string, day: string): AiModel {
    return {
      generate: async (input: GenerateInput) => {
        await this.consume(userId, day)
        return ai.generate(input)
      },
    }
  }
}
