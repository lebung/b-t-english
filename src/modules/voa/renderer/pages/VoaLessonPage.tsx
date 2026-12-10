// Một bài VOA: video, âm thanh hội thoại, transcript, từ khóa, hoàn thành
import { ArrowLeft, ArrowRight, BookmarkPlus, CheckCircle2, ExternalLink, Headphones, WifiOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { InteractiveText, SpeakButton } from '@/components/learning'
import { Badge, Button, Card, CefrBadge, ErrorState, LoadingBlock, Toggle, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'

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
  const started = useRef(Date.now())

  useEffect(() => {
    started.current = Date.now()
    setMediaError(false)
  }, [id])

  if (error) return <ErrorState error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={6} />
  const video = hq && data.videoHq ? data.videoHq : data.video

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
    <div className="mx-auto max-w-6xl space-y-4" data-testid="page-voa">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/voa')}>
          {L('All lessons', 'Tất cả bài')}
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-caption text-muted">
            <CefrBadge level={data.cefr} /> Level {data.level} · {L('Lesson', 'Bài')} {data.n}
          </div>
          <h1 className="truncate font-display text-2xl font-semibold">{data.title}</h1>
        </div>
        {data.done ? (
          <Badge tone="success">
            <CheckCircle2 className="size-3.5" /> {L('Done', 'Đã học')}
          </Badge>
        ) : (
          <Button variant="primary" loading={busy} onClick={() => void complete()} data-testid="voa-complete">
            {L('Mark as learned', 'Hoàn thành bài')}
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          <Card className="overflow-hidden p-0">
            {video && !mediaError ? (
              <video
                key={video.url}
                src={video.url}
                controls
                preload="metadata"
                className="aspect-video w-full bg-black"
                onError={() => setMediaError(true)}
                data-testid="voa-video"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-2 bg-surface-2 p-6 text-center text-body text-muted">
                <WifiOff className="size-8" />
                {L(
                  'The video streams from VOA and needs an Internet connection. The conversation below works offline.',
                  'Video phát trực tiếp từ VOA nên cần kết nối Internet. Lời thoại bên dưới vẫn đọc được khi không có mạng.',
                )}
                <Button size="sm" onClick={() => setMediaError(false)}>
                  {L('Try again', 'Thử lại')}
                </Button>
              </div>
            )}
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
          {data.audio && (
            <Card className="flex items-center gap-3 p-3">
              <Headphones className="size-5 shrink-0 text-accent" />
              <span className="text-body font-medium">{L('Conversation audio', 'Nghe đoạn hội thoại')}</span>
              <audio src={data.audio.url} controls preload="none" className="h-8 min-w-0 flex-1" />
            </Card>
          )}
          {data.extra.length > 0 && (
            <details className="rounded-card border border-line p-3 text-body">
              <summary className="cursor-pointer font-medium">
                {L('More videos: speaking & pronunciation practice', 'Video thêm: luyện nói & phát âm')}
              </summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            </details>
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
                  <span className="font-semibold">{w.word}</span>
                  <span className="min-w-0 truncate text-muted">{w.vi}</span>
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

      <div className="flex justify-between gap-3">
        {data.prev ? (
          <Button
            variant="ghost"
            icon={<ArrowLeft className="size-4" />}
            onClick={() => navigate(`/voa/${data.prev?.id}`)}
          >
            {data.prev.title}
          </Button>
        ) : (
          <span />
        )}
        {data.next && (
          <Button onClick={() => navigate(`/voa/${data.next?.id}`)} data-testid="voa-next">
            {data.next.title} <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
      <p className="text-caption text-faint">{data.credit}</p>
    </div>
  )
}
