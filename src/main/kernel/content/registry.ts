// Content registry: bundled original content (and later third-party packs) validated with zod on first
// access. An invalid item is skipped and reported instead of crashing the app.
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

export interface ContentIssue {
  collection: string
  index: number
  message: string
}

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

export interface ContentSources {
  reading: unknown
  listening: unknown
  grammar: unknown
  writing: unknown
  speaking: unknown
  cinema: unknown
  assessment: unknown
  dictionary: unknown
  /** CEFR vocabulary pack words (default: the bundled pack). */
  cefrVocab?: unknown
}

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

export class ContentRegistry {
  readonly issues: ContentIssue[] = []
  private cache = new Map<string, unknown>()

  constructor(private readonly sources: ContentSources = BUNDLED) {}

  private cefrIndex: Map<string, CefrWord> | null = null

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
  /** Placement items: the bundled bank plus vocabulary items generated from the CEFR word lists. */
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

  /** CEFR-levelled words with Vietnamese meanings and examples (cefr-vocab pack), easiest and most frequent first. */
  cefrWords(): CefrWord[] {
    if (!this.cache.has('cefrVocab'))
      this.cache.set(
        'cefrVocab',
        parseList('cefrVocab', this.sources.cefrVocab ?? cefrVocabJson.words, CefrWordSchema, this.issues),
      )
    return this.cache.get('cefrVocab') as CefrWord[]
  }

  /** A word of the CEFR pack by its headword or a spelling variant (case-insensitive). */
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

  /** Looks a word up in the offline dictionary, then in glossaries of bundled content. */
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
    // General word list last: context-specific meanings above are better when a passage defines the word.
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
