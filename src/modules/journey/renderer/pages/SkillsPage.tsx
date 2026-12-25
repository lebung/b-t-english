// Trang tổng quan Kỹ năng (/skills): 7 ô kỹ năng kèm trình độ hiện tại (nếu có) và bài nên học tiếp từ API sẵn có
import { NAMES } from '@shared/names'
import { type Cefr } from '@shared/content'
import {
  ArrowRight,
  BookOpen,
  Clapperboard,
  Headphones,
  LayoutGrid,
  MessagesSquare,
  Mic,
  PenLine,
  Shield,
  type LucideIcon,
} from 'lucide-react'
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { pickLibraryItems } from '@/components/learning'
import { Button, Card, CefrBadge, PageHeader, StretchedButton } from '@/components/ui'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'

interface SkillCardData {
  id: string
  title: { vi: string; en: string }
  icon: LucideIcon
  path: string
  desc: { vi: string; en: string }
  level?: Cefr | null
  next?: { title: string; route: string } | null
}

// Trang tổng quan 7 kỹ năng của chế độ Tiếng Anh
export default function SkillsPage() {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()

  const skills = useApi('learner:skills', undefined, [])
  const listening = useApi('listening:list', undefined, [])
  const speaking = useApi('speaking:prompts', undefined, [])
  const reading = useApi('reading:library', undefined, [])
  const writing = useApi('writing:catalog', undefined, [])
  const grammar = useApi('grammar:overview', undefined, [])
  const cinema = useApi('cinema:list', undefined, [])
  const tutor = useApi('tutor:list', undefined, [])

  const cards = useMemo<SkillCardData[]>(() => {
    const levelOf = (sk: string): Cefr | null => skills.data?.find((s) => s.skill === sk)?.cefr ?? null
    const lvListening = levelOf('listening')
    const lvSpeaking = levelOf('speaking')
    const lvReading = levelOf('reading') ?? reading.data?.readingLevel ?? null
    const lvWriting = levelOf('writing') ?? writing.data?.writingLevel ?? null
    const lvGrammar = levelOf('grammar') ?? grammar.data?.level ?? null

    // Bài nghe nên học tiếp: bài đang làm dở 1–2 chặng trước, rồi bài chưa nghe hợp trình độ
    const listenPick = listening.data?.length
      ? pickLibraryItems(listening.data, lvListening ?? 'A1', (t) => {
          const n =
            (t.modesDone.includes('gist') ? 1 : 0) +
            (t.modesDone.includes('dictation') || t.modesDone.includes('gap') ? 1 : 0) +
            (t.modesDone.includes('shadow') ? 1 : 0)
          return { cefr: t.cefr, inProgress: n > 0 && n < 3, done: t.attempts > 0 }
        }).items[0]
      : undefined

    // Bài nói nên luyện tiếp: bài chưa làm hợp trình độ nói
    const speakPick = speaking.data?.length
      ? pickLibraryItems(speaking.data, lvSpeaking ?? 'A1', (p) => ({
          cefr: p.cefr,
          inProgress: false,
          done: p.attempts > 0,
        })).items[0]
      : undefined

    // Bài đọc gợi ý từ API reading:library
    const readRecId = reading.data?.recommended[0]
    const readPick = readRecId ? reading.data?.passages.find((p) => p.id === readRecId) : undefined

    // Đề viết gợi ý từ API writing:catalog
    const writeRecId = writing.data?.recommended[0]
    const writePick = writeRecId ? writing.data?.prompts.find((p) => p.id === writeRecId) : undefined

    // Chủ điểm ngữ pháp gợi ý từ API grammar:overview
    const gramPick = grammar.data?.recommended ?? null

    // Truyện tương tác đang xem dở hoặc chưa xem hợp trình độ nghe
    const storyPick = cinema.data?.stories.length
      ? pickLibraryItems(cinema.data.stories, lvListening ?? 'A1', (s) => ({
          cefr: s.cefr,
          inProgress: !!s.progress && !s.progress.completedAt && s.progress.path.length > 1,
          done: !!s.progress,
        })).items[0]
      : undefined

    // Cuộc trò chuyện gần nhất với Gia sư AI
    const tutorPick = tutor.data?.[0]

    return [
      {
        id: 'listening',
        title: NAMES.english.listening,
        icon: Headphones,
        path: '/listening',
        desc: {
          vi: 'Nghe ý chính, chép chính tả và nói đuổi theo từng câu.',
          en: 'Listen for the gist, transcribe and shadow every line.',
        },
        level: lvListening,
        next: listenPick ? { title: listenPick.title, route: `/listening/${listenPick.id}` } : null,
      },
      {
        id: 'speaking',
        title: NAMES.english.speaking,
        icon: Mic,
        path: '/speaking',
        desc: {
          vi: 'Nói đuổi, hội thoại tình huống và lộ trình phát âm.',
          en: 'Shadow sentences, practise scenarios and train sounds.',
        },
        level: lvSpeaking,
        next: speakPick ? { title: speakPick.title, route: `/speaking/practice/${speakPick.id}` } : null,
      },
      {
        id: 'reading',
        title: NAMES.english.reading,
        icon: BookOpen,
        path: '/reading',
        desc: {
          vi: 'Đọc truyện và bài viết theo trình độ, tra từ ngay khi đọc.',
          en: 'Read graded stories and articles with instant word lookup.',
        },
        level: lvReading,
        next: readPick ? { title: readPick.title, route: `/reading/${readPick.id}` } : null,
      },
      {
        id: 'writing',
        title: NAMES.english.writing,
        icon: PenLine,
        path: '/writing',
        desc: {
          vi: 'Viết theo đề hoặc tự do, tự kiểm tra và nhận góp ý sửa lỗi.',
          en: 'Write from prompts or freely and review your mistakes.',
        },
        level: lvWriting,
        next: writePick
          ? { title: writePick.title, route: `/writing?prompt=${encodeURIComponent(writePick.id)}` }
          : null,
      },
      {
        id: 'grammar',
        title: NAMES.english.grammar,
        icon: Shield,
        path: '/grammar',
        desc: {
          vi: 'Luyện các chủ điểm ngữ pháp theo từng bậc từ A1 tới C2.',
          en: 'Practise grammar topics step by step from A1 to C2.',
        },
        level: lvGrammar,
        next: gramPick ? { title: gramPick.title, route: `/grammar/${gramPick.topicId}` } : null,
      },
      {
        id: 'cinema',
        title: NAMES.english.stories,
        icon: Clapperboard,
        path: '/cinema',
        desc: {
          vi: 'Nghe hội thoại có hình, chọn hướng đi và thay đổi cái kết.',
          en: 'Illustrated stories where your choices change the ending.',
        },
        next: storyPick ? { title: storyPick.title, route: `/cinema/${storyPick.id}` } : null,
      },
      {
        id: 'tutor',
        title: NAMES.english.tutor,
        icon: MessagesSquare,
        path: '/tutor',
        desc: {
          vi: 'Trò chuyện tiếng Anh, sửa lỗi kèm giải thích tiếng Việt.',
          en: 'Chat in English with corrections explained in Vietnamese.',
        },
        next: tutorPick ? { title: tutorPick.title, route: `/tutor/${tutorPick.id}` } : null,
      },
    ]
  }, [skills.data, listening.data, speaking.data, reading.data, writing.data, grammar.data, cinema.data, tutor.data])

  return (
    <div data-testid="page-skills">
      <PageHeader
        icon={<LayoutGrid />}
        title={tx(NAMES.english.skills)}
        subtitle={L(
          'Pick a skill to practise, or jump straight to the next suggested lesson.',
          'Chọn một kỹ năng để luyện, hoặc mở thẳng bài nên học tiếp.',
        )}
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="skills-grid">
        {cards.map((c) => {
          const Icon = c.icon
          return (
            <Card
              key={c.id}
              interactive
              padding="sm"
              className="relative flex h-full flex-col gap-3"
              data-testid={`skill-card-${c.id}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                  <Icon className="size-5" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-body-lg leading-snug font-semibold">
                      <StretchedButton onClick={() => navigate(c.path)}>{tx(c.title)}</StretchedButton>
                    </h2>
                    {c.level && <CefrBadge level={c.level} className="shrink-0" />}
                  </div>
                  <p className="mt-1 line-clamp-2 text-body text-muted">{tx(c.desc)}</p>
                </div>
              </div>

              {c.next && (
                <div className="relative z-10 mt-auto flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-caption text-faint">
                      {c.id === 'tutor' ? L('Recent chat', 'Cuộc trò chuyện gần nhất') : L('Next up', 'Nên học tiếp')}
                    </div>
                    <div className="truncate text-body font-medium">{c.next.title}</div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<ArrowRight className="size-4" />}
                    onClick={() => navigate(c.next!.route)}
                    aria-label={L(`Open ${c.next.title}`, `Mở ${c.next.title}`)}
                    data-testid={`skill-next-${c.id}`}
                  >
                    {L('Open', 'Mở')}
                  </Button>
                </div>
              )}
            </Card>
          )
        })}
      </div>
    </div>
  )
}
