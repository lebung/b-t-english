// Một bài VOA trên điện thoại: video phát ngay trong trang (playsInline), âm thanh dự phòng, lời thoại,
// từ mới lưu vào kho, nút hoàn thành ở thanh dưới
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Headphones,
  RotateCcw,
  WifiOff,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Notice, Segmented, Toggle } from '../../../components/ui'
import { hasWord } from '../../../lib/en-media/common'
import { SpeakButton } from '../../../lib/en-media/parts'
import {
  voaCompleteRows,
  voaDone,
  voaLesson,
  voaNeighbours,
  voaSaveWordsRows,
  voaSavedCount,
  type VoaLesson,
} from '../../../lib/en-media/voa'
import { useStopSpeechOnLeave } from '../../../lib/media'
import { useApp } from '../../../store'

export default function VoaLessonPage() {
  const { id = '' } = useParams()
  const lesson = voaLesson(id)
  usePageTitle(lesson ? `Bài ${lesson.n} · ${lesson.title}` : 'VOA', { back: '/voa' })
  if (!lesson) return <Empty>Không tìm thấy bài học VOA này. Quay lại danh sách để chọn bài khác.</Empty>
  return <LessonView key={lesson.id} lesson={lesson} />
}

type Tab = 'script' | 'words' | 'more'

function LessonView({ lesson }: { lesson: VoaLesson }) {
  useStopSpeechOnLeave()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const done = useMemo(() => voaDone(cache).has(lesson.id), [cache, lesson.id])
  const { prev, next } = voaNeighbours(lesson.id)
  const [hq, setHq] = useState(false)
  const [mediaError, setMediaError] = useState(false)
  const [tab, setTab] = useState<Tab>('script')
  const [result, setResult] = useState<{ xp: number; added: number } | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const started = useRef(Date.now())
  const video = hq && lesson.media.videoHq ? lesson.media.videoHq : lesson.media.video
  const savedCount = voaSavedCount(cache, lesson)

  useEffect(() => {
    started.current = Date.now()
  }, [lesson.id])

  const complete = () => {
    const res = voaCompleteRows(useApp.getState().cache, lesson, (Date.now() - started.current) / 60000, new Date())
    if (!res) return
    commit(res.rows)
    setResult({ xp: res.xp, added: res.added })
  }

  const saveWords = () => {
    const res = voaSaveWordsRows(useApp.getState().cache, lesson, new Date())
    if (res.rows.length) commit(res.rows)
    setSavedMsg(res.added ? `Đã lưu ${res.added} từ mới vào kho từ.` : 'Các từ này đã có trong kho từ.')
  }

  return (
    <div className="space-y-3 pb-2">
      <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
        <Chip tone="accent">{lesson.cefr}</Chip>
        <span>
          Level {lesson.level} · Bài {lesson.n}
        </span>
        {done && (
          <Chip tone="success">
            <CheckCircle2 className="size-3" /> Đã học
          </Chip>
        )}
      </div>

      <Card padding="none" className="overflow-hidden">
        {video && !mediaError ? (
          <video
            key={video.url}
            src={video.url}
            controls
            playsInline
            preload="metadata"
            className="aspect-video w-full bg-black"
            onError={() => setMediaError(true)}
            data-testid="voa-video"
          />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-surface-2 p-4 text-center text-sm text-muted">
            <WifiOff className="size-7" />
            Không phát được video (cần mạng). Bạn vẫn nghe được âm thanh và đọc lời thoại bên dưới.
            <Button size="sm" icon={<RotateCcw className="size-4" />} onClick={() => setMediaError(false)}>
              Thử lại
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 border-t border-line px-3 text-caption text-muted">
          {lesson.media.videoHq && (
            <div className="min-w-0 flex-1">
              <Toggle
                checked={hq}
                onChange={setHq}
                label={`Chất lượng cao hơn (${lesson.media.videoHq.quality})`}
                hint={video?.mb ? `${video.mb} MB, tốn dữ liệu di động` : undefined}
              />
            </div>
          )}
          <a
            href={lesson.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1 text-accent"
          >
            Bài gốc trên VOA <ExternalLink className="size-3" />
          </a>
        </div>
      </Card>

      {lesson.media.audio && (
        <Card padding="sm" tone={mediaError ? 'accent' : null} className="space-y-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            <Headphones className="size-4 text-accent" /> Nghe đoạn hội thoại
          </div>
          <audio src={lesson.media.audio.url} controls preload="none" className="w-full" />
        </Card>
      )}

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'script', label: 'Lời thoại' },
          { value: 'words', label: `Từ mới (${lesson.keyWords.length})` },
          ...(lesson.media.extra?.length ? [{ value: 'more' as const, label: 'Video thêm' }] : []),
        ]}
      />

      {tab === 'script' && (
        <Card className="space-y-2.5">
          {lesson.transcript.map((line, i) => (
            <div key={i} className="flex items-start gap-1">
              <p className="min-w-0 flex-1 pt-2.5 leading-relaxed">
                {line.speaker && <span className="mr-1.5 font-semibold text-accent">{line.speaker}:</span>}
                {line.text}
              </p>
              <SpeakButton text={line.text} />
            </div>
          ))}
        </Card>
      )}

      {tab === 'words' && (
        <Card className="space-y-2">
          <Button
            className="w-full"
            icon={<BookmarkPlus className="size-4" />}
            onClick={saveWords}
            data-testid="voa-save-words"
          >
            Lưu tất cả vào kho từ ({savedCount}/{lesson.keyWords.length} đã có)
          </Button>
          {savedMsg && <Notice>{savedMsg}</Notice>}
          <ul className="divide-y divide-line">
            {lesson.keyWords.map((w) => {
              const saved = hasWord(cache, w.word)
              return (
                <li key={w.word} className="flex items-center gap-1 py-1">
                  <SpeakButton text={w.word} />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{w.word}</span>{' '}
                    {w.ipa && <span className="font-mono text-caption text-faint">{w.ipa}</span>}
                    <span className="block text-sm text-muted">{w.vi}</span>
                  </span>
                  <Chip>{w.cefr}</Chip>
                  {saved && <CheckCircle2 className="ml-1 size-4 shrink-0 text-success" aria-label="Đã lưu" />}
                </li>
              )
            })}
          </ul>
          <p className="text-caption text-faint">Nghĩa ở đây là nghĩa thông dụng nhất của từ.</p>
        </Card>
      )}

      {tab === 'more' && (
        <div className="space-y-3">
          {(lesson.media.extra ?? []).map((x) => (
            <Card key={x.url} padding="none" className="overflow-hidden">
              <div className="px-3 py-2 text-sm font-medium">{x.title}</div>
              <video src={x.url} controls playsInline preload="none" className="aspect-video w-full bg-black" />
            </Card>
          ))}
        </div>
      )}

      {result && (
        <Notice>
          Hoàn thành bài! {result.xp > 0 ? `+${result.xp} XP. ` : ''}
          {result.added ? `Đã lưu ${result.added} từ mới vào kho từ.` : ''}
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-2">
        {prev ? (
          <Button
            variant="ghost"
            className="justify-start"
            icon={<ArrowLeft className="size-4 shrink-0" />}
            onClick={() => navigate(`/voa/${prev.id}`, { replace: true })}
          >
            <span className="truncate">Bài {prev.n}</span>
          </Button>
        ) : (
          <span />
        )}
        {next && (
          <Button
            variant="ghost"
            className="justify-end"
            onClick={() => navigate(`/voa/${next.id}`, { replace: true })}
          >
            <span className="truncate">Bài {next.n}</span> <ArrowRight className="size-4 shrink-0" />
          </Button>
        )}
      </div>
      <p className="px-1 text-caption text-faint">
        Video và âm thanh phát trực tiếp từ VOA (public domain), cần kết nối mạng.
      </p>

      <div className="sticky -bottom-8 -mx-4 border-t border-line bg-bg/95 px-4 py-2 backdrop-blur">
        {done ? (
          next ? (
            <Button
              variant="primary"
              className="w-full"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(`/voa/${next.id}`, { replace: true })}
              data-testid="voa-next"
            >
              <span className="truncate">Bài tiếp: {next.title}</span>
            </Button>
          ) : (
            <Button className="w-full" onClick={() => navigate('/voa')}>
              Về danh sách bài
            </Button>
          )
        ) : (
          <Button
            variant="primary"
            className="w-full"
            icon={<CheckCircle2 className="size-4" />}
            onClick={complete}
            data-testid="voa-complete"
          >
            Hoàn thành bài
          </Button>
        )}
      </div>
    </div>
  )
}
