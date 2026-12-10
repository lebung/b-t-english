// Phần ghi âm và nghe dùng chung (PLAN UX 4.8): nút "Nghe bản ghi" thay thanh <audio controls> mặc định của trình
// duyệt, và chip từ có biểu tượng loa (bấm để nghe phát âm). Cùng một kiểu ở Phòng nói, bài giáo trình và IELTS Nói;
// nút ghi âm là RecordButton, câu báo lỗi micro lấy từ một nguồn trong lib/audio (MIC_TEXT).
import { Pause, Play, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useL } from '../../i18n'
import { speak, stopSpeaking } from '../../lib/audio'
import { Button, cx } from '../ui'

/** Nút phát/dừng bản ghi của người học (một nút kiểu app, không phải thanh phát của trình duyệt). */
export function PlayRecordingButton({
  url,
  label,
  size = 'md',
  testId = 'play-recording',
}: {
  url: string
  label?: string
  size?: 'sm' | 'md'
  testId?: string
}) {
  const L = useL()
  const ref = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  // Đổi bản ghi hoặc rời màn: dừng bản đang phát
  useEffect(() => {
    setFailed(false)
    return () => {
      ref.current?.pause()
      ref.current = null
      setPlaying(false)
    }
  }, [url])

  // Bấm để phát từ đầu hoặc dừng
  const toggle = async () => {
    if (playing && ref.current) {
      ref.current.pause()
      ref.current.currentTime = 0
      setPlaying(false)
      return
    }
    stopSpeaking()
    const a = ref.current ?? new Audio(url)
    ref.current = a
    a.onended = () => setPlaying(false)
    a.onerror = () => (setPlaying(false), setFailed(true))
    try {
      a.currentTime = 0
      setPlaying(true)
      await a.play()
    } catch {
      setPlaying(false)
      setFailed(true)
    }
  }

  return (
    <Button
      size={size}
      variant="secondary"
      icon={playing ? <Pause className="size-4" /> : <Play className="size-4" />}
      onClick={() => void toggle()}
      title={failed ? L('Could not play the recording', 'Không phát được bản ghi') : undefined}
      aria-pressed={playing}
      data-testid={testId}
    >
      {label ?? L('Play my recording', 'Nghe bản ghi')}
    </Button>
  )
}

/** Chip từ ví dụ: chữ 14px, cao 32px, biểu tượng loa; bấm để nghe, đang phát thì viền nhấn và bấm lại để dừng. */
export function SpeakChip({ text, className }: { text: string; className?: string }) {
  const L = useL()
  const [playing, setPlaying] = useState(false)
  // Bấm để đọc hoặc dừng
  const onClick = async () => {
    if (playing) {
      stopSpeaking()
      setPlaying(false)
      return
    }
    setPlaying(true)
    await speak(text)
    setPlaying(false)
  }
  return (
    <button
      type="button"
      onClick={() => void onClick()}
      aria-label={L(`Listen: ${text}`, `Nghe: ${text}`)}
      aria-pressed={playing}
      className={cx(
        'inline-flex h-8 items-center gap-1.5 rounded-control border px-2.5 text-body transition-colors hover:border-accent',
        playing ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface',
        className,
      )}
      data-testid="speak-chip"
    >
      {playing ? <Square className="size-3.5 text-accent" /> : <Volume2 className="size-4 text-muted" />}
      {text}
    </button>
  )
}
