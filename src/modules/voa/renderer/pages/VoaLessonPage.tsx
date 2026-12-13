// Một bài VOA: video, âm thanh hội thoại, transcript, từ khóa. Trình phát (PLAN UX 4.6, d-en-receptive-14): video và nút
// 'Chỉ nghe âm thanh' chung một khung; mất mạng thì một câu báo thay cả hai; video thêm là khối gập có chevron. Cuối bài (PLAN UX 4.5, d-en-receptive-13): chưa học thì
// "Hoàn thành bài" là nút chính ở cuối trang (không ở đầu trang); học xong thì "Bước tiếp theo" sang bài sau
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Headphones,
  Pause,
  RotateCcw,
  WifiOff,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { InteractiveText, NextStepCard, SpeakButton, type NextStepLink } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  Toggle,
  cx,
} from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { voaCreditText } from '../lib/credit'
import { useApp } from '@/lib/store'
import { useOnline } from '@shared/useOnline'

// Video, âm thanh, transcript, từ khóa và nút hoàn thành
export default function VoaLessonPage() {
  const { id = '' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const { data, error, loading, reload, setData } = useApi('voa:lesson', { id }, [id])
  const [hq, setHq] = useState(false)
  const [mediaError, setMediaError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [extraOpen, setExtraOpen] = useState(false)
  const online = useOnline()
  const started = useRef(Date.now())

  useEffect(() => {
    started.current = Date.now()
    setMediaError(false)
  }, [id])

  if (error) return <ErrorState backTo="/voa" error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />
  const video = hq && data.videoHq ? data.videoHq : data.video
  const mediaUnavailable = !online || mediaError || (!video && !data.audio)

  const complete = async () => {
    setBusy(true)
    try {
      const res = await api('voa:complete', { id, minutes: Math.round((Date.now() - started.current) / 60000) })
      setData(res.lesson)
      if (res.reward && res.reward.xpGained > 0) pushReward(res.reward)
      void refreshGame()
    } catch (e) {
      useApp.getState().toast({ kind: 'error', title: toApiError(e).message })
    } finally {
      setBusy(false)
    }
  }
  const saveWords = async () => {
    try {
      const res = await api('voa:saveWords', { id })
      setData(res.lesson)
      useApp.getState().toast({
        kind: 'success',
        title: L(`Saved ${res.added} new words`, `Đã lưu ${res.added} từ mới vào kho`),
      })
    } catch (e) {
      useApp.getState().toast({ kind: 'error', title: toApiError(e).message })
    }
  }

  return (
    <div className="space-y-4" data-testid="page-voa">
      <PageHeader
        size="detail"
        back={{ to: '/voa', label: L('All lessons', 'Tất cả bài') }}
        meta={
          <>
            <CefrBadge level={data.cefr} /> {L('Level', 'Cấp')} {data.level} · {L('Lesson', 'Bài')} {data.n}
          </>
        }
        title={data.title}
        actions={
          data.done && (
            <Badge tone="success">
              <CheckCircle2 className="size-3.5" /> {L('Done', 'Đã học')}
            </Badge>
          )
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {/* Mất mạng hoặc media lỗi: một câu báo duy nhất thay video và âm thanh (PLAN UX 4.6) */}
          {mediaUnavailable ? (
            <Card padding="sm" className="flex items-start gap-3" data-testid="voa-offline">
              <WifiOff className="mt-0.5 size-5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-body">
                  {L(
                    'This lesson needs the Internet to watch and listen. You can still read the conversation and learn the key words below.',
                    'Bài này cần mạng để xem và nghe. Bạn vẫn đọc được lời thoại và học từ mới bên dưới.',
                  )}
                </p>
                {online && (
                  <Button size="sm" icon={<RotateCcw className="size-4" />} onClick={() => setMediaError(false)}>
                    {L('Try again', 'Thử lại')}
                  </Button>
                )}
              </div>
            </Card>
          ) : (
            <Card className="overflow-hidden" padding="none" data-testid="voa-media">
              {video && (
                <video
                  key={video.url}
                  src={video.url}
                  controls
                  preload="metadata"
                  className="aspect-video w-full bg-black"
                  onError={() => setMediaError(true)}
                  data-testid="voa-video"
                />
              )}
              {/* Một trình phát cho hội thoại: âm thanh là nút gọn trong cùng khung, không phải thanh <audio> thứ hai */}
              {data.audio && <AudioOnly url={data.audio.url} />}
              <div className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-2 text-caption text-muted">
                {data.videoHq && (
                  <label className="flex items-center gap-2">
                    <Toggle checked={hq} onChange={setHq} label={L('Higher quality', 'Chất lượng cao hơn')} />
                    {L('Higher quality', 'Chất lượng cao hơn')} ({data.videoHq.quality})
                  </label>
                )}
                {video?.mb && <span>{video.mb} MB</span>}
                <button
                  type="button"
                  className="ml-auto inline-flex items-center gap-1 text-accent hover:underline"
                  onClick={() => void api('app:openExternal', { url: data.url }).catch(() => undefined)}
                >
                  {L('Lesson on VOA', 'Bài gốc trên VOA')} <ExternalLink className="size-3" />
                </button>
              </div>
            </Card>
          )}
          {data.extra.length > 0 && !mediaUnavailable && (
            <Card padding="none" data-testid="voa-extra">
              <button
                type="button"
                aria-expanded={extraOpen}
                onClick={() => setExtraOpen((v) => !v)}
                className="flex w-full items-center gap-2 rounded-card px-4 py-3 text-left text-body font-medium hover:bg-surface-2"
              >
                <ChevronRight
                  className={cx('size-4 shrink-0 text-muted transition-transform', extraOpen && 'rotate-90')}
                />
                {L('More videos: speaking & pronunciation practice', 'Video thêm: luyện nói & phát âm')}
                <span className="ml-auto text-caption font-normal text-muted">{data.extra.length}</span>
              </button>
              {extraOpen && (
                <div className="grid gap-3 border-t border-line p-4 sm:grid-cols-2">
                  {data.extra.map((x) => (
                    <div key={x.url}>
                      <div className="mb-1 text-caption text-muted">{x.title}</div>
                      <video
                        src={x.url}
                        controls
                        preload="none"
                        className="aspect-video w-full rounded-control bg-black"
                      />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold">{L('Key words', 'Từ mới')}</h2>
              <Button
                size="sm"
                icon={<BookmarkPlus className="size-4" />}
                onClick={() => void saveWords()}
                data-testid="voa-save-words"
              >
                {L('Save all to my word bank', 'Lưu tất cả vào kho từ')}
              </Button>
            </div>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {data.keyWords.map((w) => (
                <li
                  key={w.word}
                  className={cx(
                    'flex items-center gap-2 rounded-control px-2 py-1.5 text-body',
                    w.saved && 'bg-success/5',
                  )}
                >
                  <SpeakButton text={w.word} />
                  {/* Từ và nghĩa chung một khối: nghĩa dài xuống dòng dưới cả từ thay vì bị cắt ("Thú vị, dễ …"
                      ở cột hẹp 1024, PLAN UX 6.5) */}
                  <span className="min-w-0">
                    <span className="font-semibold">{w.word}</span> <span className="text-muted">{w.vi}</span>
                  </span>
                  {w.saved && <CheckCircle2 className="ml-auto size-3.5 shrink-0 text-success" />}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-caption text-faint">
              {L(
                'Meanings are the most common sense; click a word in the conversation for its meaning in context.',
                'Nghĩa ở đây là nghĩa thông dụng; bấm vào từ trong lời thoại để xem nghĩa theo ngữ cảnh.',
              )}
            </p>
          </Card>
        </div>

        <Card className="max-h-[78vh] overflow-y-auto">
          <h2 className="mb-3 font-semibold">{L('Conversation', 'Lời thoại')}</h2>
          <div className="space-y-2.5" data-testid="voa-transcript">
            {data.transcript.map((line, i) => (
              <p key={i} className="leading-relaxed">
                {line.speaker && <span className="mr-1.5 font-semibold text-accent">{line.speaker}:</span>}
                <InteractiveText text={line.text} sourceModule="listening" sourceRef={`voa:${data.id}`} />
              </p>
            ))}
          </div>
        </Card>
      </div>

      {/* Cuối bài: một nút chính – chưa học thì Hoàn thành bài, học xong thì sang bài sau */}
      {data.done ? (
        <NextStepCard
          kind="plan"
          eyebrow={L('Next step', 'Bước tiếp theo')}
          title={
            data.next
              ? L(`Next lesson: ${data.next.title}`, `Bài tiếp theo: ${data.next.title}`)
              : L('You have finished the last lesson of this level', 'Bạn đã học xong bài cuối của cấp này')
          }
          why={L('This lesson is done.', 'Bạn đã học xong bài này.')}
          action={
            data.next
              ? {
                  label: L('Go to the next lesson', 'Sang bài tiếp'),
                  onClick: () => navigate(`/voa/${data.next?.id}`),
                  testId: 'voa-next',
                }
              : { label: L('All lessons', 'Tất cả bài'), onClick: () => navigate('/voa') }
          }
          links={
            [
              ...(data.next ? [{ label: L('All lessons', 'Tất cả bài'), onClick: () => navigate('/voa') }] : []),
              ...(data.prev
                ? [{ label: L('Previous lesson', 'Bài trước'), onClick: () => navigate(`/voa/${data.prev?.id}`) }]
                : []),
            ] satisfies NextStepLink[]
          }
          testId="voa-next-step"
        />
      ) : (
        <NextStepCard
          kind="plan"
          eyebrow={L('End of lesson', 'Cuối bài')}
          title={L('Watched the video and read the conversation?', 'Đã xem video và đọc lời thoại?')}
          why={L('Mark the lesson as learned to keep your progress.', 'Đánh dấu bài đã học để giữ tiến độ khóa video.')}
          action={{
            label: L('Mark as learned', 'Hoàn thành bài'),
            onClick: () => void complete(),
            loading: busy,
            testId: 'voa-complete',
          }}
          links={
            data.next
              ? [
                  {
                    label: L(`Skip to: ${data.next.title}`, `Bài sau: ${data.next.title}`),
                    onClick: () => navigate(`/voa/${data.next?.id}`),
                    testId: 'voa-next',
                  },
                ]
              : []
          }
          testId="voa-next-step"
        />
      )}
      <p className="text-caption text-faint">{voaCreditText(data.credit, L)}</p>
    </div>
  )
}

// Giờ phát dạng m:ss
function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Chỉ nghe âm thanh: nút phát/dừng kiểu app thay thanh <audio> mặc định (cùng dáng với bản điện thoại)
function AudioOnly({ url }: { url: string }) {
  const L = useL()
  const ref = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  const [time, setTime] = useState({ at: 0, total: 0 })
  const onError = () => {
    setPlaying(false)
    setFailed(true)
  }
  const toggle = () => {
    const el = ref.current
    if (!el) return
    if (el.paused) void el.play().catch(onError)
    else el.pause()
  }
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-2" data-testid="voa-audio">
      {failed ? (
        <div className="flex-1">
          <ErrorState
            compact
            error={L('The audio cannot be played right now.', 'Không phát được âm thanh lúc này.')}
            onRetry={() => setFailed(false)}
          />
        </div>
      ) : (
        <Button
          size="sm"
          icon={playing ? <Pause className="size-4" /> : <Headphones className="size-4" />}
          onClick={toggle}
          aria-pressed={playing}
        >
          {playing ? L('Pause', 'Tạm dừng') : L('Audio only', 'Chỉ nghe âm thanh')}
        </Button>
      )}
      {time.total > 0 && (
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <ProgressBar value={time.at / time.total} className="flex-1" />
          <span className="font-mono text-caption tabular-nums text-muted">
            {clock(time.at)} / {clock(time.total)}
          </span>
        </div>
      )}
      <audio
        ref={ref}
        src={url}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onError={onError}
        onLoadedMetadata={(e) => setTime({ at: 0, total: e.currentTarget.duration || 0 })}
        onTimeUpdate={(e) => setTime({ at: e.currentTarget.currentTime, total: e.currentTarget.duration || 0 })}
      />
    </div>
  )
}
