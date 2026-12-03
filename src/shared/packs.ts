// Schema cho gói nội dung bên thứ ba (kèm giấy phép/ghi công)
import { z } from 'zod'
import { CefrSchema } from './content'

// Slug chữ thường, số và gạch nối
const SlugSchema = z.string().regex(/^[a-z0-9][a-z0-9-]*$/)

// pack.json dùng chung cho mọi gói: giấy phép, nguồn, commit, mã băm nội dung
export const PackMetaSchema = z.object({
  id: SlugSchema,
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  license: z.literal('MIT'),
  source: z.url(),
  commit: z.string().regex(/^[0-9a-f]{7,40}$/),
  copyright: z.string().min(1),
  attribution: z.string().min(1),
  files: z.array(z.string().regex(/^[a-z0-9-]+\.json$/)).min(1),
  content_sha256: z.string().regex(/^[0-9a-f]{64}$/),
  converted_at: z.string().min(1),
})
export type PackMeta = z.infer<typeof PackMetaSchema>

// pack.json của gói dữ liệu gộp từ nhiều nguồn mở (giấy phép bất kỳ, không có một commit duy nhất)
export const DataPackMetaSchema = PackMetaSchema.extend({
  license: z.string().min(1),
  commit: z.string().min(1),
})

// cefr-vocab/words.json: một từ gốc kèm bậc CEFR, hạng NGSL, nghĩa tiếng Việt (Wiktionary), ví dụ Tatoeba
export const CefrWordSchema = z.object({
  w: z.string().min(1),
  cefr: CefrSchema,
  pos: z.array(z.string().min(1)).min(1),
  variants: z.array(z.string().min(1)).optional(),
  rank: z.number().int().positive().optional(),
  ipa: z.string().min(1).optional(),
  vi: z.array(z.string().min(1)).max(3),
  ex: z
    .array(z.object({ en: z.string().min(1), vi: z.string().min(1), src: z.string().min(1) }))
    .max(2)
    .optional(),
})
export type CefrWord = z.infer<typeof CefrWordSchema>

// Mã loại hoạt động của Sprigo, giữ dạng chuỗi để loại mới từ upstream không làm hỏng việc nạp
export const SYLLABUS_ACTIVITY_TYPES = [
  'learn',
  'translate',
  'word_select',
  'match',
  'word_bank',
  'fill_blank',
  'multiple_choice',
  'listen_type',
  'listen_select',
  'image_select',
  'sentence_complete',
  'error_correct',
  'dialogue',
  'speak',
  'story',
  'roleplay',
  'video_call',
] as const

// sprigo-en-syllabus/syllabus.json: hoạt động, bài, đơn vị, bậc và mốc kiểm tra
export const SyllabusActivitySchema = z.object({
  type: z.string().min(1),
  count: z.number().int().min(1),
  // Gợi ý tạo hoạt động (vd kịch bản hội thoại, mục tiêu người học)
  scenario: z.string().min(1).optional(),
  goal: z.string().min(1).optional(),
})
export type SyllabusActivity = z.infer<typeof SyllabusActivitySchema>

export const SyllabusLessonSchema = z.object({
  id: SlugSchema,
  sourceId: z.string().min(1),
  unitId: SlugSchema,
  order: z.number().int().min(1),
  cefr: CefrSchema,
  title: z.string().min(1),
  description: z.string().min(1).nullable(),
  grammar: z.array(z.string().min(1)),
  vocabulary: z.array(z.string().min(1)),
  activityTypes: z.array(z.string().min(1)).min(1),
  activities: z.array(SyllabusActivitySchema).min(1),
})
export type SyllabusLesson = z.infer<typeof SyllabusLessonSchema>

// Đơn vị học gồm nhiều bài
export const SyllabusUnitSchema = z.object({
  id: SlugSchema,
  sourceId: z.string().min(1),
  order: z.number().int().min(1),
  cefr: CefrSchema,
  title: z.string().min(1),
  description: z.string().min(1).nullable(),
  icon: z.string().min(1).nullable(),
  lessons: z.array(SyllabusLessonSchema).min(1),
})
export type SyllabusUnit = z.infer<typeof SyllabusUnitSchema>

// Mốc kiểm tra cuối bậc, có điểm đạt
export const SyllabusCheckpointSchema = z.object({
  title: z.string().min(1),
  requiredScore: z.number().min(0).max(100),
  activities: z.array(SyllabusActivitySchema).min(1),
})
export type SyllabusCheckpoint = z.infer<typeof SyllabusCheckpointSchema>

// Bậc CEFR: mô tả năng lực (canDo), các đơn vị và mốc kiểm tra
export const SyllabusLevelSchema = z.object({
  cefr: CefrSchema,
  title: z.string().min(1),
  canDo: z.string().min(1).nullable(),
  units: z.array(SyllabusUnitSchema).min(1),
  checkpoint: SyllabusCheckpointSchema.nullable(),
})
export type SyllabusLevel = z.infer<typeof SyllabusLevelSchema>

// Mã bài phải duy nhất trong toàn bộ giáo trình
export const SyllabusPackSchema = z
  .array(SyllabusLevelSchema)
  .min(1)
  .refine(
    (levels) => {
      const ids = levels.flatMap((l) => l.units.flatMap((u) => u.lessons.map((s) => s.id)))
      return new Set(ids).size === ids.length
    },
    { message: 'lesson ids must be unique across the syllabus' },
  )
export type SyllabusPack = z.infer<typeof SyllabusPackSchema>

// cadence-pronunciation/phonemes.json: danh mục âm vị
export const PHONEME_DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const

export const PhonemeEntrySchema = z.object({
  symbol: z.string().min(1),
  ipa: z.string().min(1),
  label: z.string().min(1),
  category: z.string().min(1),
  difficulty: z.enum(PHONEME_DIFFICULTIES).nullable(),
  keywords: z.array(z.string().min(1)),
  exampleWords: z.array(z.string().min(1)).min(1),
  spellingPatterns: z.array(z.string().min(1)),
  articulation: z.string().min(1).nullable(),
  learnerTip: z.string().min(1).nullable(),
  commonErrors: z.array(z.string().min(1)),
  minimalPairs: z.array(z.array(z.string().min(1)).length(2)),
  // Ghi chú gốc của B&T English cho người học Việt (không có ở upstream)
  dialectNote: z.string().min(1).nullable(),
  viNote: z.string().min(1).nullable(),
})
export type PhonemeEntry = z.infer<typeof PhonemeEntrySchema>

export const PhonemeCatalogSchema = z.array(PhonemeEntrySchema).min(1)
export type PhonemeCatalog = z.infer<typeof PhonemeCatalogSchema>

// Từ phát âm mẫu; phonemes là các âm tách sẵn
export const PronunciationWordSchema = z.object({
  word: z.string().min(1),
  ipa: z.string().min(1),
  phonemes: z.array(z.string().min(1)).min(1),
})
export type PronunciationWord = z.infer<typeof PronunciationWordSchema>

export const PronunciationLessonSchema = z.object({
  id: SlugSchema,
  title: z.string().min(1),
  type: z.enum(['theory', 'practice', 'exam']),
  order: z.number().int().min(1),
  theoryHtml: z.string().min(1).nullable(),
  words: z.array(PronunciationWordSchema),
})
// cadence-pronunciation/modules.json: module và bài phát âm
export type PronunciationLesson = z.infer<typeof PronunciationLessonSchema>

export const PronunciationModuleSchema = z.object({
  id: SlugSchema,
  order: z.number().int().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  // Markup lý thuyết từ upstream (h2/p/ul/li/strong/em); phải làm sạch trước khi hiển thị
  phonemeFocus: z.array(z.string().min(1)).min(1),
  focusSymbols: z.array(z.string().min(1)).min(1),
  lessons: z.array(PronunciationLessonSchema).min(1),
})
export type PronunciationModule = z.infer<typeof PronunciationModuleSchema>

export const PronunciationModulesSchema = z.array(PronunciationModuleSchema).min(1)

export const PracticeSegmentSchema = z
  .object({ text: z.string().min(1), start: z.number().int().min(0), end: z.number().int().min(0) })
  .refine((s) => s.end >= s.start, { message: 'segment end before start' })

// cadence-pronunciation/targets.json: từ luyện nói và đoạn chữ tương ứng
export const PracticeTargetSchema = z.object({
  word: z.string().min(1),
  ipa: z.string().min(1),
  phonemes: z.array(z.string().min(1)).min(1),
  category: z.string().min(1),
  focusPhoneme: z.string().min(1),
  cue: z.string().min(1).nullable(),
  // Đoạn chữ ánh xạ sang khoảng chỉ số âm vị [start, end)
  segments: z.array(PracticeSegmentSchema),
})
export type PracticeTarget = z.infer<typeof PracticeTargetSchema>

export const PracticeTargetsSchema = z.object({
  categories: z.record(z.string(), z.string()),
  words: z.array(PracticeTargetSchema).min(1),
})
export type PracticeTargets = z.infer<typeof PracticeTargetsSchema>

// cadence-pronunciation/conversations.json: kịch bản hội thoại
export const ConversationTurnSchema = z.object({
  id: z.string().min(1),
  coachMessage: z.string().min(1),
  userPrompt: z.string().min(1),
  expectedResponse: z.string().min(1),
  coachingCue: z.string().min(1),
})
export type ConversationTurn = z.infer<typeof ConversationTurnSchema>

export const ConversationScenarioSchema = z.object({
  id: SlugSchema,
  order: z.number().int().min(1),
  title: z.string().min(1),
  // Nhãn bậc gốc từ upstream, có thể kèm '+' (vd 'B1+'); cefr là bậc cơ sở
  level: z.string().regex(/^[ABC][12]\+?$/),
  cefr: CefrSchema,
  topic: z.string().min(1),
  summary: z.string().min(1),
  scenario: z.string().min(1),
  focus: z.array(z.string().min(1)),
  estimatedMinutes: z.number().int().min(1),
  passScore: z.number().int().min(0).max(100),
  turns: z.array(ConversationTurnSchema).min(1),
})
export type ConversationScenario = z.infer<typeof ConversationScenarioSchema>

export const ConversationScenariosSchema = z.array(ConversationScenarioSchema).min(1)

// Toàn bộ gói phát âm
export const PronunciationPackSchema = z.object({
  meta: PackMetaSchema,
  phonemes: PhonemeCatalogSchema,
  modules: PronunciationModulesSchema,
  targets: PracticeTargetsSchema,
  conversations: ConversationScenariosSchema,
})
export type PronunciationPack = z.infer<typeof PronunciationPackSchema>

// Mã định danh các gói nội dung
export const PACK_IDS = { sprigoSyllabus: 'sprigo-en-syllabus', cadencePronunciation: 'cadence-pronunciation' } as const
