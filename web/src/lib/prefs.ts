// Hồ sơ học riêng của từng tài khoản (ngôn ngữ đề ISTQB, ngày thi, mục tiêu mỗi ngày),
// lưu thành một dòng đồng bộ nên mọi điện thoại đăng nhập cùng tài khoản thấy như nhau.
// Bản máy tính bỏ qua bảng này (không có trong danh sách bảng đồng bộ của desktop).
// Chỉ import kiểu: shared/lang kéo theo bản dịch ngân hàng câu ISTQB (nặng) vào gói khởi động
import type { QuestionLang } from '@modules/istqb/shared/lang'
import type { PushRow, SyncCache } from './sync'

const isQuestionLang = (v: unknown): v is QuestionLang => v === 'vi' || v === 'en' || v === 'bi'

export const PREFS_TABLE = 'account_prefs'
export const PREFS_KEY = 'singleton'
export const DAILY_CHOICES = [5, 10, 20, 40] as const
export const FONT_SCALES = [
  { value: 0.9, label: 'Nhỏ' },
  { value: 1, label: 'Vừa' },
  { value: 1.15, label: 'Lớn' },
  { value: 1.3, label: 'Rất lớn' },
] as const

/** Ngôn ngữ, giao diện, chế độ học: đi theo tài khoản như máy tính */
export interface UiPrefs {
  lang: 'vi' | 'en'
  theme: 'dark' | 'light' | 'system'
  mode: 'english' | 'istqb' | 'code'
}

// Đọc ui hợp lệ (từ account_prefs hoặc cấu hình máy tính), sai thì null
export function parseUi(raw: unknown): UiPrefs | null {
  if (!raw || typeof raw !== 'object') return null
  const u = raw as Record<string, unknown>
  const lang = u.lang ?? u.uiLanguage
  const mode = u.mode ?? u.appMode
  if (lang !== 'vi' && lang !== 'en') return null
  if (u.theme !== 'dark' && u.theme !== 'light' && u.theme !== 'system') return null
  if (mode !== 'english' && mode !== 'istqb' && mode !== 'code') return null
  return { lang, theme: u.theme, mode }
}

export interface AccountPrefs {
  istqbLang: QuestionLang
  nonNative: boolean
  istqbExamDate: string | null
  certExamDate: string | null
  /** Số câu luyện mỗi ngày (ISTQB + Java) */
  dailyQuestions: number
  /** Đã qua bước thiết lập ban đầu của từng chế độ */
  setup: { istqb: boolean; code: boolean }
  /** Giờ nhắc học mỗi ngày (HH:MM), null = tắt */
  reminderTime: string | null
  /** Cỡ chữ toàn app */
  fontScale: number
  /** null = tài khoản chưa lưu, dùng cài đặt trên máy */
  ui: UiPrefs | null
  updatedAt: string | null
}

export const DEFAULT_PREFS: AccountPrefs = {
  istqbLang: 'vi',
  nonNative: true,
  istqbExamDate: null,
  certExamDate: null,
  dailyQuestions: 10,
  setup: { istqb: false, code: false },
  reminderTime: null,
  fontScale: 1,
  ui: null,
  updatedAt: null,
}

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

// Đọc hồ sơ từ cache; dữ liệu hỏng hoặc thiếu thì dùng mặc định từng trường
export function parsePrefs(raw: unknown): AccountPrefs {
  let p: Record<string, unknown> = {}
  try {
    p = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Record<string, unknown>
  } catch {
    p = {}
  }
  if (!p || typeof p !== 'object') p = {}
  const setup = (p.setup ?? {}) as Record<string, unknown>
  const daily = Number(p.dailyQuestions)
  return {
    istqbLang: isQuestionLang(p.istqbLang) ? p.istqbLang : DEFAULT_PREFS.istqbLang,
    nonNative: typeof p.nonNative === 'boolean' ? p.nonNative : DEFAULT_PREFS.nonNative,
    istqbExamDate: isDate(p.istqbExamDate) ? p.istqbExamDate : null,
    certExamDate: isDate(p.certExamDate) ? p.certExamDate : null,
    dailyQuestions: Number.isInteger(daily) && daily >= 1 && daily <= 200 ? daily : DEFAULT_PREFS.dailyQuestions,
    setup: { istqb: setup.istqb === true, code: setup.code === true },
    reminderTime:
      typeof p.reminderTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.reminderTime) ? p.reminderTime : null,
    fontScale: FONT_SCALES.some((f) => f.value === p.fontScale) ? Number(p.fontScale) : 1,
    ui: parseUi(p.ui),
    updatedAt: typeof p.updatedAt === 'string' ? p.updatedAt : null,
  }
}

export function accountPrefs(cache: SyncCache | null): AccountPrefs {
  const r = cache?.rows[PREFS_TABLE]?.[PREFS_KEY]
  if (!r || r.deleted) return { ...DEFAULT_PREFS, setup: { ...DEFAULT_PREFS.setup } }
  return parsePrefs(r.data.json)
}

export function prefsRows(cur: AccountPrefs, patch: Partial<AccountPrefs>, now: Date): PushRow[] {
  const next: AccountPrefs = {
    ...cur,
    ...patch,
    setup: { ...cur.setup, ...(patch.setup ?? {}) },
    updatedAt: now.toISOString(),
  }
  return [
    {
      tbl: PREFS_TABLE,
      row_key: PREFS_KEY,
      data: { json: JSON.stringify(next), updated_at: next.updatedAt },
      deleted: false,
      client_updated_at: next.updatedAt!,
    },
  ]
}

// Số ngày tới ngày thi (theo lịch máy), âm nếu đã qua
export function daysUntil(date: string | null, now: Date): number | null {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  const target = Date.UTC(y!, m! - 1, d!)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target - today) / 86_400_000)
}
