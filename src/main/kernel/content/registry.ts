// Registry nội dung đóng gói, kiểm tra bằng zod; mục lỗi bị bỏ qua và báo lại
import type { z } from 'zod'
import { CefrWordSchema, type CefrWord } from '@shared/packs'
import { vocabularyItems } from '@core/vocabItems'
import {
  AssessmentItemSchema,
  CinemaStorySchema,
  DictionaryEntrySchema,
  GrammarTopicSchema,
  ListeningTrackSchema,
  ReadingPassageSchema,
  SpeakingPromptSchema,
  WritingPromptSchema,
  type AssessmentItem,
  type CinemaStory,
  type DictionaryEntry,
  type GrammarTopic,
  type ListeningTrack,
  type ReadingPassage,
  type SpeakingPrompt,
  type WritingPrompt,
} from '@shared/content'
import assessmentJson from '@content/assessment.json'
import cinemaJson from '@content/cinema.json'
import dictionaryJson from '@content/dictionary.json'
import grammarJson from '@content/grammar.json'
import listeningJson from '@content/listening.json'
import readingJson from '@content/reading.json'
import speakingJson from '@content/speaking-prompts.json'
import writingJson from '@content/writing-prompts.json'
import cefrVocabJson from '@content/packs/cefr-vocab/words.json'

// Lỗi của một phần tử nội dung không qua được schema
export interface ContentIssue {
  collection: string
  index: number
  message: string
}

// Kiểm từng phần tử bằng zod; phần tử sai bị bỏ qua và ghi vào issues
function parseList<T>(collection: string, raw: unknown, schema: z.ZodType<T>, issues: ContentIssue[]): T[] {
  if (!Array.isArray(raw)) {
    issues.push({ collection, index: -1, message: 'not an array' })
    return []
  }
  const out: T[] = []
  raw.forEach((item, index) => {
    const r = schema.safeParse(item)
    if (r.success) out.push(r.data)
    else issues.push({ collection, index, message: r.error.issues[0]?.message ?? 'invalid' })
  })
  return out
}

// Nguồn dữ liệu thô của từng bộ nội dung (test có thể truyền bản giả)
export interface ContentSources {
  reading: unknown
  listening: unknown
  grammar: unknown
  writing: unknown
  speaking: unknown
  cinema: unknown
  assessment: unknown
  dictionary: unknown
  /** Từ của gói từ vựng CEFR (mặc định: gói đi kèm). */
  cefrVocab?: unknown
}

// Nội dung đóng gói sẵn trong app
const BUNDLED: ContentSources = {
  reading: readingJson,
  listening: listeningJson,
  grammar: grammarJson,
  writing: writingJson,
  speaking: speakingJson,
  cinema: cinemaJson,
  assessment: assessmentJson,
  dictionary: dictionaryJson,
}

// Registry nội dung: parse lười lần đầu truy cập, mục lỗi không làm sập app
export class ContentRegistry {
  readonly issues: ContentIssue[] = []
  private cache = new Map<string, unknown>()

  constructor(private readonly sources: ContentSources = BUNDLED) {}

  private cefrIndex: Map<string, CefrWord> | null = null

  // Parse bằng zod lần đầu rồi cache theo khoá
  private load<T>(key: keyof ContentSources, schema: z.ZodType<T>): T[] {
    if (!this.cache.has(key)) this.cache.set(key, parseList(key, this.sources[key], schema, this.issues))
    return this.cache.get(key) as T[]
  }

  reading(): ReadingPassage[] {
    return this.load('reading', ReadingPassageSchema)
  }
  listening(): ListeningTrack[] {
    return this.load('listening', ListeningTrackSchema)
  }
  grammar(): GrammarTopic[] {
    return this.load('grammar', GrammarTopicSchema)
  }
  writingPrompts(): WritingPrompt[] {
    return this.load('writing', WritingPromptSchema)
  }
  speakingPrompts(): SpeakingPrompt[] {
    return this.load('speaking', SpeakingPromptSchema)
  }
  stories(): CinemaStory[] {
    return this.load('cinema', CinemaStorySchema)
  }
  /** Câu hỏi xếp lớp: ngân hàng đi kèm cộng câu từ vựng sinh từ danh sách từ CEFR. */
  assessment(): AssessmentItem[] {
    if (!this.cache.has('assessment+vocab'))
      this.cache.set('assessment+vocab', [
        ...this.load('assessment', AssessmentItemSchema),
        ...vocabularyItems(this.cefrWords()),
      ])
    return this.cache.get('assessment+vocab') as AssessmentItem[]
  }
  dictionary(): DictionaryEntry[] {
    return this.load('dictionary', DictionaryEntrySchema)
  }

  /** Từ có CEFR kèm nghĩa Việt và ví dụ (gói cefr-vocab), dễ và thường gặp trước. */
  cefrWords(): CefrWord[] {
    if (!this.cache.has('cefrVocab'))
      this.cache.set(
        'cefrVocab',
        parseList('cefrVocab', this.sources.cefrVocab ?? cefrVocabJson.words, CefrWordSchema, this.issues),
      )
    return this.cache.get('cefrVocab') as CefrWord[]
  }

  /** Từ của gói CEFR theo từ gốc hoặc biến thể (không phân biệt hoa thường). */
  cefrWord(word: string): CefrWord | null {
    if (!this.cefrIndex) {
      this.cefrIndex = new Map()
      for (const w of this.cefrWords()) {
        for (const k of [w.w, ...(w.variants ?? [])])
          if (!this.cefrIndex.has(k.toLowerCase())) this.cefrIndex.set(k.toLowerCase(), w)
      }
    }
    return this.cefrIndex.get(word.trim().toLowerCase()) ?? null
  }

  /** Tra từ điển offline, sau đó đến glossary của nội dung đi kèm. */
  lookup(word: string): {
    entry: DictionaryEntry | (ReadingPassage['glossary'][number] & { topic?: string })
    source: 'offline' | 'content'
  } | null {
    const key = word.trim().toLowerCase()
    if (!key) return null
    const dict = this.dictionary().find((e) => e.word.toLowerCase() === key)
    if (dict) return { entry: dict, source: 'offline' }
    for (const p of this.reading()) {
      const g = p.glossary.find((e) => e.word.toLowerCase() === key)
      if (g) return { entry: { ...g, topic: p.topicTags[0] }, source: 'content' }
    }
    for (const t of this.listening()) {
      const g = t.keyVocabulary.find((e) => e.word.toLowerCase() === key)
      if (g) return { entry: { ...g, topic: t.topic }, source: 'content' }
    }
    // Danh sách từ chung xếp cuối: nghĩa theo ngữ cảnh ở trên chính xác hơn khi bài định nghĩa từ
    const c = this.cefrWord(key)
    if (c && c.vi.length)
      return {
        entry: {
          word: c.w,
          ipa: c.ipa ?? '',
          pos: c.pos.join(', '),
          meaningVi: c.vi.join('; '),
          meaningEn: '',
          example: c.ex?.[0]?.en ?? '',
          cefr: c.cefr,
          topic: 'general',
          collocations: [],
        },
        source: 'offline',
      }
    return null
  }
}
