// Gói từ CEFR (1,5 MB): chỉ tải khi cần (thêm từ theo cấp, tra từ ngoài từ điển, từ khó của chương sách)
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import type { CefrWord } from '@shared/packs'

export interface CefrPack {
  /** Từ có nghĩa tiếng Việt, dễ và thường gặp trước (như ContentRegistry.cefrWords). */
  words: CefrWord[]
  /** Tra theo từ gốc hoặc biến thể, chữ thường. */
  lookup(word: string): CefrWord | null
}

// Dựng chỉ mục tra từ (từ gốc trước biến thể)
export function makePack(words: CefrWord[]): CefrPack {
  const index = new Map<string, CefrWord>()
  for (const w of words)
    for (const k of [w.w, ...(w.variants ?? [])]) if (!index.has(k.toLowerCase())) index.set(k.toLowerCase(), w)
  return { words, lookup: (word) => index.get(word.trim().toLowerCase()) ?? null }
}

let loading: Promise<CefrPack> | null = null

// Tải gói một lần cho cả phiên; lỗi mạng thì lần sau thử lại
export function loadCefrPack(): Promise<CefrPack> {
  if (!loading)
    loading = import('@content/packs/cefr-vocab/words.json')
      .then((m) => {
        const raw = (m as unknown as { default?: { words?: unknown } }).default?.words
        const words = (Array.isArray(raw) ? raw : []).filter(
          (w): w is CefrWord =>
            !!w &&
            typeof (w as CefrWord).w === 'string' &&
            CEFR_LEVELS.includes((w as CefrWord).cefr) &&
            Array.isArray((w as CefrWord).vi) &&
            Array.isArray((w as CefrWord).pos),
        )
        return makePack(words)
      })
      .catch((e: unknown) => {
        loading = null
        throw e
      })
  return loading
}

export type { Cefr, CefrWord }
