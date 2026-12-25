import { attemptDetails } from '../../../main/kernel/learner/evidence'
// VOA "Let's Learn English" (public domain): bài từ gói voa-lle, hoàn thành lưu trong lesson_attempts
import metaJson from '@content/packs/voa-lle/pack.json'
import lessonsJson from '@content/packs/voa-lle/lessons.json'
import type { Cefr } from '@shared/content'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import type { ModuleMain } from '../../types.main'
import type { VoaLessonCard, VoaLessonView, VoaMedia, VoaOverview } from '../contract'

export const VOA_MODULE = 'voa'
export const VOA_CREDIT =
  "Lessons, video and audio: VOA Learning English – Let's Learn English (learningenglish.voanews.com), public domain."

interface Lesson {
  id: string
  level: 1 | 2
  n: number
  cefr: Cefr
  title: string
  url: string
  transcript: { speaker: string; text: string }[]
  keyWords: { word: string; cefr: Cefr; vi: string; ipa?: string }[]
  media: { video?: VoaMedia; videoHq?: VoaMedia; audio?: VoaMedia; extra?: (VoaMedia & { title: string })[] }
}

const LESSONS = (lessonsJson as { lessons: Lesson[] }).lessons
const SOURCE = (metaJson as { source: string }).source

// Dịch vụ VOA: danh sách bài, hoàn thành, từ khóa
export class VoaService {
  constructor(private readonly k: Kernel) {}

  // Id bài đã hoàn thành
  private done(): Set<string> {
    return new Set(
      this.k.db
        .all<{ content_ref: string }>('SELECT DISTINCT content_ref FROM lesson_attempts WHERE module = ?', [VOA_MODULE])
        .map((r) => r.content_ref),
    )
  }

  private lessonOrThrow(id: string): Lesson {
    const l = LESSONS.find((x) => x.id === id)
    if (!l) throw new UserError('not_found', 'Không tìm thấy bài học VOA này.')
    return l
  }

  // Danh sách bài theo level và bài kế tiếp
  overview(): VoaOverview {
    const done = this.done()
    const card = (l: Lesson): VoaLessonCard => ({
      id: l.id,
      level: l.level,
      n: l.n,
      cefr: l.cefr,
      title: l.title,
      done: done.has(l.id),
      keyWords: l.keyWords.length,
    })
    const levels = ([1, 2] as const).map((level) => {
      const lessons = LESSONS.filter((l) => l.level === level).map(card)
      return { level, cefr: (level === 1 ? 'A1' : 'A2') as Cefr, lessons, done: lessons.filter((l) => l.done).length }
    })
    const next = LESSONS.find((l) => !done.has(l.id))
    return { levels, next: next ? { id: next.id, title: next.title } : null, credit: VOA_CREDIT, source: SOURCE }
  }

  // Chi tiết một bài: transcript, từ khóa, trạng thái
  lesson(id: string): VoaLessonView {
    const l = this.lessonOrThrow(id)
    const i = LESSONS.indexOf(l)
    const neighbour = (x: Lesson | undefined) => (x ? { id: x.id, title: x.title } : null)
    return {
      id: l.id,
      level: l.level,
      n: l.n,
      cefr: l.cefr,
      title: l.title,
      url: l.url,
      transcript: l.transcript,
      keyWords: l.keyWords.map((w) => ({ ...w, saved: this.k.vocab.findByWord(w.word) !== null })),
      video: l.media.video ?? null,
      videoHq: l.media.videoHq ?? null,
      audio: l.media.audio ?? null,
      extra: l.media.extra ?? [],
      done: this.done().has(l.id),
      prev: neighbour(LESSONS[i - 1]),
      next: neighbour(LESSONS[i + 1]),
      credit: VOA_CREDIT,
    }
  }

  // Đánh dấu đã học: XP nghe một lần
  complete(id: string, minutes: number) {
    const l = this.lessonOrThrow(id)
    if (this.done().has(id)) return { lesson: this.lesson(id), reward: null }
    const m = Math.max(3, Math.min(60, Math.round(minutes) || 10))
    this.k.db.run(
      `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?)`,
      [
        VOA_MODULE,
        id,
        l.title,
        m * 60,
        attemptDetails(this.k.db, VOA_MODULE, id, { level: l.level, n: l.n }),
        this.k.now().toISOString(),
      ],
    )
    this.bankWords(l)
    const reward = this.k.progress.record({
      type: 'listening_done',
      module: VOA_MODULE,
      skill: 'listening',
      minutes: m,
      ref: `voa:${id}`,
      title: `VOA: ${l.title}`,
    })
    return { lesson: this.lesson(id), reward }
  }

  saveWords(id: string) {
    const l = this.lessonOrThrow(id)
    return { added: this.bankWords(l), lesson: this.lesson(id) }
  }

  // Từ khóa vào kho từ (không XP) kèm dòng transcript chứa nó
  private bankWords(l: Lesson): number {
    const res = this.k.vocab.importMany(
      l.keyWords.map((w) => {
        const line = l.transcript.find((t) => new RegExp(`\\b${w.word}\\b`, 'i').test(t.text))
        return {
          word: w.word,
          ipa: w.ipa,
          meaningVi: w.vi,
          examples: line ? [line.text] : [],
          context: `VOA Let's Learn English – ${l.title}`,
          cefr: w.cefr,
          topic: `VOA Level ${l.level}`,
          sourceModule: 'listening' as const,
          sourceRef: `voa:${l.id}`,
        }
      }),
    )
    return res.added
  }
}

// Module main của VOA
export const voaMain: ModuleMain = {
  id: 'voa',
  // Đăng ký các kênh IPC
  register(router, kernel) {
    const svc = new VoaService(kernel)
    router.handle('voa:overview', () => svc.overview())
    router.handle('voa:lesson', ({ id }) => svc.lesson(id))
    router.handle('voa:complete', ({ id, minutes }) => svc.complete(id, minutes))
    router.handle('voa:saveWords', ({ id }) => svc.saveWords(id))
  },
}
