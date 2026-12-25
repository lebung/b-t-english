// Chỉ mục tìm kiếm ngoại tuyến trên điện thoại: tải lười nội dung nặng khi mở /search, giữ "Mở gần đây" ở localStorage
import type { SyllabusPack } from '@shared/packs'
import { NAMES } from '@shared/names'
import type { SearchableItem } from '@shared/search'
import type { AppMode } from '@shared/types'
import type { SyncCache } from './sync'

export type PhoneSearchKind =
  | 'page'
  | 'course'
  | 'listening'
  | 'reading'
  | 'story'
  | 'grammar'
  | 'vocab'
  | 'istqb-lo'
  | 'istqb-term'
  | 'code-ex'
  | 'code-ocp'

export interface PhoneSearchItem extends SearchableItem {
  kind: PhoneSearchKind
  /** Nhãn phụ cho tiếng Anh (vd màn app); nội dung học dùng `subtitle` trực tiếp */
  titleEn?: string
}

export const PHONE_SEARCH_RECENT_KEY = 'lq.phone.search.recent'
export const PHONE_SEARCH_RECENT_MAX = 6

const VALID_KINDS = new Set<PhoneSearchKind>([
  'page',
  'course',
  'listening',
  'reading',
  'story',
  'grammar',
  'vocab',
  'istqb-lo',
  'istqb-term',
  'code-ex',
  'code-ocp',
])

const VALID_MODES = new Set<AppMode>(['english', 'istqb', 'code'])

const def = <T>(m: unknown): T => ((m as { default?: unknown }).default ?? m) as T
const asList = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? (v as Record<string, unknown>[]).filter((x) => !!x && typeof x === 'object') : []

// Danh sách các màn của app (nhẹ, luôn có ngay cả khi gói nội dung đang tải)
export const APP_SCREENS: PhoneSearchItem[] = [
  {
    id: 'en-today',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.today.vi,
    titleEn: NAMES.english.today.en,
    route: '/',
    primary: [NAMES.english.today.vi, NAMES.english.today.en],
    secondary: ['trang chu home dashboard'],
  },
  {
    id: 'en-learn',
    kind: 'page',
    mode: 'english',
    title: 'Học',
    titleEn: 'Learn',
    route: '/learn',
    primary: ['Học', 'Learn'],
    secondary: ['danh muc mang hoc'],
  },
  {
    id: 'en-review',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.review.vi,
    titleEn: NAMES.english.review.en,
    route: '/review',
    primary: [NAMES.english.review.vi, NAMES.english.review.en],
    secondary: ['flashcard srs on tap'],
  },
  {
    id: 'en-tutor',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.tutor.vi,
    titleEn: NAMES.english.tutor.en,
    route: '/tutor',
    primary: [NAMES.english.tutor.vi, NAMES.english.tutor.en],
    secondary: ['chat hoi dap ai'],
  },
  {
    id: 'en-stats',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.progress.vi,
    titleEn: NAMES.english.progress.en,
    route: '/stats',
    primary: [NAMES.english.progress.vi, NAMES.english.progress.en],
    secondary: ['thong ke bieu do stats'],
  },
  {
    id: 'en-journey',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.journey.vi,
    titleEn: NAMES.english.journey.en,
    route: '/journey',
    primary: [NAMES.english.journey.vi, NAMES.english.journey.en],
    secondary: ['lo trinh'],
  },
  {
    id: 'en-course',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.course.vi,
    titleEn: NAMES.english.course.en,
    route: '/journey/course',
    primary: [NAMES.english.course.vi, NAMES.english.course.en],
    secondary: ['syllabus bai hoc a1 c2'],
  },
  {
    id: 'en-roadmap',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.plan12w.vi,
    titleEn: NAMES.english.plan12w.en,
    route: '/journey/roadmap',
    primary: [NAMES.english.plan12w.vi, NAMES.english.plan12w.en],
    secondary: ['ke hoach tuan roadmap'],
  },
  {
    id: 'en-assessment',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.placement.vi,
    titleEn: NAMES.english.placement.en,
    route: '/journey/assessment',
    primary: [NAMES.english.placement.vi, NAMES.english.placement.en],
    secondary: ['kiem tra trinh do placement'],
  },
  {
    id: 'en-vocab',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.vocabulary.vi,
    titleEn: NAMES.english.vocabulary.en,
    route: '/vocab',
    primary: [NAMES.english.vocabulary.vi, NAMES.english.vocabulary.en],
    secondary: ['kho tu word bank'],
  },
  {
    id: 'en-vocab-levels',
    kind: 'page',
    mode: 'english',
    title: 'Từ theo cấp',
    titleEn: 'Words by level',
    route: '/vocab/levels',
    primary: ['Từ theo cấp', 'Words by level'],
    secondary: ['cefr goi tu'],
  },
  {
    id: 'en-vocab-dict',
    kind: 'page',
    mode: 'english',
    title: 'Từ điển',
    titleEn: 'Dictionary',
    route: '/vocab/dictionary',
    primary: ['Từ điển', 'Dictionary'],
    secondary: ['tra tu'],
  },
  {
    id: 'en-grammar',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.grammar.vi,
    titleEn: NAMES.english.grammar.en,
    route: '/grammar',
    primary: [NAMES.english.grammar.vi, NAMES.english.grammar.en],
    secondary: ['vuong quoc ngu phap'],
  },
  {
    id: 'en-reading',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.reading.vi,
    titleEn: NAMES.english.reading.en,
    route: '/reading',
    primary: [NAMES.english.reading.vi, NAMES.english.reading.en],
    secondary: ['phieu luu doc sach epub'],
  },
  {
    id: 'en-listening',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.listening.vi,
    titleEn: NAMES.english.listening.en,
    route: '/listening',
    primary: [NAMES.english.listening.vi, NAMES.english.listening.en],
    secondary: ['phong nghe dictation'],
  },
  {
    id: 'en-voa',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.voa.vi,
    titleEn: NAMES.english.voa.en,
    route: '/voa',
    primary: [NAMES.english.voa.vi, NAMES.english.voa.en],
    secondary: ['video hoi thoai'],
  },
  {
    id: 'en-stories',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.stories.vi,
    titleEn: NAMES.english.stories.en,
    route: '/stories',
    primary: [NAMES.english.stories.vi, NAMES.english.stories.en],
    secondary: ['phim cinema'],
  },
  {
    id: 'en-speaking',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.speaking.vi,
    titleEn: NAMES.english.speaking.en,
    route: '/speaking',
    primary: [NAMES.english.speaking.vi, NAMES.english.speaking.en],
    secondary: ['phong noi phat am shadowing'],
  },
  {
    id: 'en-writing',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.writing.vi,
    titleEn: NAMES.english.writing.en,
    route: '/writing',
    primary: [NAMES.english.writing.vi, NAMES.english.writing.en],
    secondary: ['xuong viet essay'],
  },
  {
    id: 'en-ielts',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.ielts.vi,
    titleEn: NAMES.english.ielts.en,
    route: '/ielts',
    primary: [NAMES.english.ielts.vi, NAMES.english.ielts.en],
    secondary: ['de thi thu band'],
  },
  {
    id: 'en-adventure',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.adventure.vi,
    titleEn: NAMES.english.adventure.en,
    route: '/adventure',
    primary: [NAMES.english.adventure.vi, NAMES.english.adventure.en],
    secondary: ['ban do nhiem vu thanh tich'],
  },
  {
    id: 'en-coach',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.coach.vi,
    titleEn: NAMES.english.coach.en,
    route: '/coach',
    primary: [NAMES.english.coach.vi, NAMES.english.coach.en],
    secondary: ['thoi quen bao cao lich nhac'],
  },
  {
    id: 'en-coach-reports',
    kind: 'page',
    mode: 'english',
    title: NAMES.english.coachReports.vi,
    titleEn: NAMES.english.coachReports.en,
    route: '/coach/reports',
    primary: [NAMES.english.coachReports.vi, NAMES.english.coachReports.en],
    secondary: ['coach report'],
  },
  {
    id: 'is-home',
    kind: 'page',
    mode: 'istqb',
    title: 'ISTQB · Hôm nay',
    titleEn: 'ISTQB · Today',
    route: '/istqb',
    primary: [NAMES.istqb.today.vi, NAMES.istqb.today.en],
    secondary: ['istqb ctfl'],
  },
  {
    id: 'is-practice',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.practice.vi,
    titleEn: NAMES.istqb.practice.en,
    route: '/istqb/practice',
    primary: [NAMES.istqb.practice.vi, NAMES.istqb.practice.en],
    secondary: ['istqb de thi thu'],
  },
  {
    id: 'is-learn',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.lessons.vi,
    titleEn: NAMES.istqb.lessons.en,
    route: '/istqb/learn',
    primary: [NAMES.istqb.lessons.vi, NAMES.istqb.lessons.en],
    secondary: ['istqb syllabus lo'],
  },
  {
    id: 'is-glossary',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.glossary.vi,
    titleEn: NAMES.istqb.glossary.en,
    route: '/istqb/glossary',
    primary: [NAMES.istqb.glossary.vi, NAMES.istqb.glossary.en],
    secondary: ['istqb dinh nghia term'],
  },
  {
    id: 'is-history',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.history.vi,
    titleEn: NAMES.istqb.history.en,
    route: '/istqb/history',
    primary: [NAMES.istqb.history.vi, NAMES.istqb.history.en],
    secondary: ['istqb ket qua'],
  },
  {
    id: 'is-dashboard',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.analytics.vi,
    titleEn: NAMES.istqb.analytics.en,
    route: '/istqb/dashboard',
    primary: [NAMES.istqb.analytics.vi, NAMES.istqb.analytics.en],
    secondary: ['istqb readiness diem yeu'],
  },
  {
    id: 'is-reports',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.reports.vi,
    titleEn: NAMES.istqb.reports.en,
    route: '/istqb/reports',
    primary: [NAMES.istqb.reports.vi, NAMES.istqb.reports.en],
    secondary: ['istqb bao cao danh gia'],
  },
  {
    id: 'is-tutor',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.tutor.vi,
    titleEn: NAMES.istqb.tutor.en,
    route: '/istqb/tutor',
    primary: [NAMES.istqb.tutor.vi, NAMES.istqb.tutor.en],
    secondary: ['istqb gia su'],
  },
  {
    id: 'is-bank',
    kind: 'page',
    mode: 'istqb',
    title: NAMES.istqb.bank.vi,
    titleEn: NAMES.istqb.bank.en,
    route: '/istqb/bank',
    primary: [NAMES.istqb.bank.vi, NAMES.istqb.bank.en],
    secondary: ['istqb question bank'],
  },
  {
    id: 'cd-home',
    kind: 'page',
    mode: 'code',
    title: 'Lập trình · Hôm nay',
    titleEn: 'Coding · Today',
    route: '/code',
    primary: [NAMES.code.today.vi, NAMES.code.today.en],
    secondary: ['java ocp lap trinh'],
  },
  {
    id: 'cd-course',
    kind: 'page',
    mode: 'code',
    title: NAMES.code.course.vi,
    titleEn: NAMES.code.course.en,
    route: '/code/course',
    primary: [NAMES.code.course.vi, NAMES.code.course.en],
    secondary: ['exercism bai tap java'],
  },
  {
    id: 'cd-learn',
    kind: 'page',
    mode: 'code',
    title: NAMES.code.lessons.vi,
    titleEn: NAMES.code.lessons.en,
    route: '/code/learn',
    primary: [NAMES.code.lessons.vi, NAMES.code.lessons.en],
    secondary: ['ocp 1z0-830 ly thuyet'],
  },
  {
    id: 'cd-practice',
    kind: 'page',
    mode: 'code',
    title: NAMES.code.practice.vi,
    titleEn: NAMES.code.practice.en,
    route: '/code/practice',
    primary: [NAMES.code.practice.vi, NAMES.code.practice.en],
    secondary: ['ocp cau hoi luyen'],
  },
  {
    id: 'cd-mock',
    kind: 'page',
    mode: 'code',
    title: NAMES.code.mock.vi,
    titleEn: NAMES.code.mock.en,
    route: '/code/mock',
    primary: [NAMES.code.mock.vi, NAMES.code.mock.en],
    secondary: ['ocp 1z0-830 thi thu'],
  },
  {
    id: 'cd-history',
    kind: 'page',
    mode: 'code',
    title: NAMES.code.history.vi,
    titleEn: NAMES.code.history.en,
    route: '/code/history',
    primary: [NAMES.code.history.vi, NAMES.code.history.en],
    secondary: ['ocp lich su phan tich'],
  },
  {
    id: 'sh-settings',
    kind: 'page',
    mode: null,
    title: NAMES.common.settings.vi,
    titleEn: NAMES.common.settings.en,
    route: '/settings',
    primary: [NAMES.common.settings.vi, NAMES.common.settings.en],
    secondary: ['giao dien ngon ngu tai khoan theme'],
  },
]

// Chuyển giáo trình Sprigo thành mục tìm kiếm
function courseItems(syllabus: SyllabusPack): PhoneSearchItem[] {
  const out: PhoneSearchItem[] = []
  for (const level of syllabus) {
    for (const unit of level.units) {
      for (const lesson of unit.lessons) {
        out.push({
          id: `course:${lesson.id}`,
          kind: 'course',
          mode: 'english',
          title: lesson.title,
          subtitle: `${level.cefr} · ${unit.title}`,
          route: `/journey/course/${lesson.id}`,
          primary: [lesson.title],
          secondary: [level.cefr, unit.title, lesson.description ?? ''],
        })
      }
    }
  }
  return out
}

// Tải lười toàn bộ nội dung có sẵn trên máy (tách chunk riêng, chỉ nạp khi mở /search)
let catalogPromise: Promise<PhoneSearchItem[]> | null = null

export function loadPhoneSearchCatalog(): Promise<PhoneSearchItem[]> {
  if (catalogPromise) return catalogPromise
  catalogPromise = (async () => {
    const [syllabusMod, listeningMod, readingMod, storiesMod, grammarMod, istqbMod, glossaryMod, codeMod, certMod] =
      await Promise.all([
        import('./en-path/journeyContent').then((m) => m.loadSyllabus()),
        import('@content/listening.json'),
        import('@content/reading.json'),
        import('@content/cinema.json'),
        import('@content/grammar.json'),
        import('@modules/istqb/main/content'),
        import('@modules/istqb/content/glossary.json'),
        import('./course/content'),
        import('@modules/code/shared/cert'),
      ])

    const items: PhoneSearchItem[] = [...courseItems(syllabusMod.syllabus)]

    // Bài nghe
    for (const t of asList(def(listeningMod))) {
      if (typeof t.id !== 'string' || typeof t.title !== 'string') continue
      const cefr = typeof t.cefr === 'string' ? t.cefr : ''
      const topic = typeof t.topic === 'string' ? t.topic : ''
      items.push({
        id: `listening:${t.id}`,
        kind: 'listening',
        mode: 'english',
        title: t.title,
        subtitle: [cefr, topic].filter(Boolean).join(' · '),
        route: `/listening/${t.id}`,
        primary: [t.title],
        secondary: [topic, cefr],
      })
    }

    // Bài đọc
    for (const p of asList(def(readingMod))) {
      if (typeof p.id !== 'string' || typeof p.title !== 'string') continue
      const cefr = typeof p.cefr === 'string' ? p.cefr : ''
      const summary = typeof p.summaryVi === 'string' ? p.summaryVi : ''
      const tags = Array.isArray(p.topicTags) ? p.topicTags.filter((x): x is string => typeof x === 'string') : []
      items.push({
        id: `reading:${p.id}`,
        kind: 'reading',
        mode: 'english',
        title: p.title,
        subtitle: cefr,
        route: `/reading/${p.id}`,
        primary: [p.title],
        secondary: [summary, ...tags, cefr],
      })
    }

    // Truyện tương tác đi kèm
    for (const st of asList(def(storiesMod))) {
      if (typeof st.id !== 'string' || typeof st.title !== 'string') continue
      const cefr = typeof st.cefr === 'string' ? st.cefr : ''
      const synVi = typeof st.synopsisVi === 'string' ? st.synopsisVi : ''
      const synEn = typeof st.synopsisEn === 'string' ? st.synopsisEn : ''
      const genre = typeof st.genre === 'string' ? st.genre : ''
      items.push({
        id: `story:${st.id}`,
        kind: 'story',
        mode: 'english',
        title: st.title,
        subtitle: cefr,
        route: `/stories/${st.id}`,
        primary: [st.title],
        secondary: [synVi, synEn, genre, cefr],
      })
    }

    // Ngữ pháp
    for (const g of asList(def(grammarMod))) {
      if (typeof g.id !== 'string' || typeof g.title !== 'string') continue
      const cefr = typeof g.cefr === 'string' ? g.cefr : ''
      const summary = typeof g.summaryEn === 'string' ? g.summaryEn : ''
      const patterns = Array.isArray(g.patterns) ? g.patterns.filter((x): x is string => typeof x === 'string') : []
      items.push({
        id: `grammar:${g.id}`,
        kind: 'grammar',
        mode: 'english',
        title: g.title,
        subtitle: cefr,
        route: `/grammar/${g.id}`,
        primary: [g.title],
        secondary: [summary, ...patterns, cefr],
      })
    }

    // Bài học ISTQB (LO)
    for (const lo of istqbMod.SYLLABUS.los) {
      const lesson = istqbMod.LESSONS[lo.id]
      const title = lesson?.titleVi ?? lo.text
      items.push({
        id: `istqb-lo:${lo.id}`,
        kind: 'istqb-lo',
        mode: 'istqb',
        title,
        subtitle: `${lo.id} · K${lo.k}`,
        route: `/istqb/learn/${lo.id}`,
        primary: [title, lo.id],
        secondary: [lo.text, lesson?.summaryVi ?? ''],
      })
    }

    // Thuật ngữ ISTQB
    const glossaryRaw = def<{ terms?: unknown }>(glossaryMod)
    for (const t of asList(glossaryRaw.terms)) {
      if (typeof t.slug !== 'string' || typeof t.name !== 'string') continue
      const abbr = typeof t.abbreviation === 'string' ? t.abbreviation : ''
      const termVi = typeof t.termVi === 'string' ? t.termVi : ''
      const synonyms = Array.isArray(t.synonyms) ? t.synonyms.filter((x): x is string => typeof x === 'string') : []
      items.push({
        id: `istqb-term:${t.slug}`,
        kind: 'istqb-term',
        mode: 'istqb',
        title: abbr ? `${t.name} (${abbr})` : t.name,
        subtitle: termVi,
        route: `/istqb/glossary?term=${encodeURIComponent(t.slug)}`,
        primary: [t.name, abbr, termVi].filter(Boolean),
        secondary: synonyms,
      })
    }

    // Bài tập Java (track + practice)
    const seenSlugs = new Set<string>()
    for (const e of [...codeMod.TRACK.exercises, ...codeMod.PRACTICE]) {
      if (seenSlugs.has(e.slug)) continue
      seenSlugs.add(e.slug)
      const viName = codeMod.TRACK_VI.exercises[e.slug]?.name ?? codeMod.PRACTICE_VI.exercises[e.slug]?.name
      const concepts = ('concepts' in e ? e.concepts : e.practices).map((c) => codeMod.TRACK_VI.concepts[c]?.name ?? c)
      const title = viName ?? e.name
      items.push({
        id: `code-ex:${e.slug}`,
        kind: 'code-ex',
        mode: 'code',
        title,
        subtitle: viName && viName !== e.name ? e.name : (concepts[0] ?? ''),
        route: `/code/course/ex/${e.slug}`,
        primary: [title, e.name, e.slug],
        secondary: concepts,
      })
    }

    // Chủ đề OCP 1Z0-830
    for (const a of certMod.CERT_AREAS) {
      items.push({
        id: `code-ocp:${a.id}`,
        kind: 'code-ocp',
        mode: 'code',
        title: a.title,
        subtitle: a.titleEn,
        route: `/code/learn/${a.id}`,
        primary: [a.title, a.titleEn],
        secondary: [a.id],
      })
    }

    return items
  })().catch((err: unknown) => {
    catalogPromise = null
    throw err
  })
  return catalogPromise
}

// Mục động từ dữ liệu đã đồng bộ trên máy: từ vựng của người học và truyện AI
export function buildLiveSearchItems(cache: SyncCache | null): PhoneSearchItem[] {
  const out: PhoneSearchItem[] = []
  if (!cache) return out
  for (const [key, r] of Object.entries(cache.rows.vocabulary ?? {})) {
    if (r.deleted) continue
    const word = typeof r.data.word === 'string' ? r.data.word : ''
    if (!word) continue
    const meaningVi = typeof r.data.meaning_vi === 'string' ? r.data.meaning_vi : ''
    const meaningEn = typeof r.data.meaning_en === 'string' ? r.data.meaning_en : ''
    out.push({
      id: `vocab:${key}`,
      kind: 'vocab',
      mode: 'english',
      title: word,
      subtitle: meaningVi,
      route: `/vocab/word/${encodeURIComponent(key)}`,
      primary: [word],
      secondary: [meaningVi, meaningEn],
    })
  }
  for (const [key, r] of Object.entries(cache.rows.stories ?? {})) {
    if (r.deleted || r.data.source !== 'ai') continue
    const title = typeof r.data.title === 'string' ? r.data.title : ''
    if (!title) continue
    const cefr = typeof r.data.cefr === 'string' ? r.data.cefr : ''
    const genre = typeof r.data.genre === 'string' ? r.data.genre : ''
    out.push({
      id: `story-ai:${key}`,
      kind: 'story',
      mode: 'english',
      title,
      subtitle: cefr ? `AI · ${cefr}` : 'AI',
      route: `/stories/${key}`,
      primary: [title],
      secondary: [genre, cefr],
    })
  }
  return out
}

// Kiểm tra một mục "Mở gần đây" đọc từ bộ nhớ máy có hợp lệ và an toàn không
function isValidRecent(x: unknown): x is PhoneSearchItem {
  if (!x || typeof x !== 'object') return false
  const r = x as Record<string, unknown>
  return (
    VALID_KINDS.has(r.kind as PhoneSearchKind) &&
    (r.mode === null || VALID_MODES.has(r.mode as AppMode)) &&
    typeof r.id === 'string' &&
    typeof r.title === 'string' &&
    typeof r.route === 'string' &&
    r.route.startsWith('/') &&
    !r.route.startsWith('//')
  )
}

export function readPhoneRecent(
  store: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null,
): PhoneSearchItem[] {
  try {
    const raw = store?.getItem(PHONE_SEARCH_RECENT_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(isValidRecent)
      .map(({ id, kind, mode, title, titleEn, subtitle, route }) => ({
        id,
        kind,
        mode,
        title,
        ...(typeof titleEn === 'string' ? { titleEn } : {}),
        ...(typeof subtitle === 'string' ? { subtitle } : {}),
        route,
      }))
      .slice(0, PHONE_SEARCH_RECENT_MAX)
  } catch {
    return []
  }
}

export function pushPhoneRecent(
  item: PhoneSearchItem,
  store: Pick<Storage, 'getItem' | 'setItem'> | null = globalThis.localStorage ?? null,
): PhoneSearchItem[] {
  const saved: PhoneSearchItem = {
    id: item.id,
    kind: item.kind,
    mode: item.mode,
    title: item.title,
    ...(item.titleEn ? { titleEn: item.titleEn } : {}),
    ...(item.subtitle ? { subtitle: item.subtitle } : {}),
    route: item.route,
  }
  const next = [saved, ...readPhoneRecent(store).filter((x) => x.route !== saved.route)].slice(
    0,
    PHONE_SEARCH_RECENT_MAX,
  )
  try {
    store?.setItem(PHONE_SEARCH_RECENT_KEY, JSON.stringify(next))
  } catch {
    // Bộ nhớ đầy hoặc bị chặn: bỏ qua
  }
  return next
}

export function clearPhoneRecent(store: Pick<Storage, 'removeItem'> | null = globalThis.localStorage ?? null): void {
  try {
    store?.removeItem(PHONE_SEARCH_RECENT_KEY)
  } catch {
    // Bỏ qua nếu không xóa được
  }
}
