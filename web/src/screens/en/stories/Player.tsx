// Trình phát truyện tương tác trên điện thoại: sân khấu SVG, lời thoại gõ chữ + giọng đọc, phụ đề,
// câu hỏi, lựa chọn, kết thúc; tiến độ lưu vào story_progress sau mỗi cảnh như desktop
import {
  Captions,
  CaptionsOff,
  ChevronRight,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { permutation } from '@core/shuffle'
import type { CinemaStory, Scene } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { ActionBar, Button, Card, Chip, cx, NotFoundState, Notice, Segmented, Sheet } from '../../../components/ui'
import { FavoriteButton, IconBtn, QuizQuestion, SaveWordButton, SpeakButton } from '../../../lib/en-media/parts'
import {
  advanceStory,
  collectedExpressions,
  findStory,
  initPlayer,
  playerReducer,
  sceneById,
  startStory,
  storyProgress,
  type PlayerAction,
  type PlayerState,
  type StoryProgress,
} from '../../../lib/en-media/stories'
import { speak, stopSpeaking, useStopSpeechOnLeave } from '../../../lib/media'
import { kv, useApp } from '../../../store'
import { Backdrop } from './Backdrop'
import { genreMeta } from './genre'
import { prefersReducedMotion, scrollBehavior } from '../../../lib/motion'

type Subs = 'en' | 'both' | 'off'
type Panel = 'script' | 'phrases' | 'path'

const SUBS_LABEL: Record<Subs, string> = { en: 'Tiếng Anh', both: 'Anh + Việt', off: 'Tắt' }

const QUALITY = {
  great: { tone: 'success', label: 'Lựa chọn tuyệt vời!' },
  ok: { tone: 'warning', label: 'Tạm ổn – có thể tốt hơn' },
  awkward: { tone: 'danger', label: 'Chưa khéo' },
} as const

const ENDING = {
  good: { label: 'Kết có hậu', tone: 'success' },
  neutral: { label: 'Kết bình thường', tone: 'warning' },
  bad: { label: 'Kết chưa vui', tone: 'danger' },
} as const

// Tùy chọn trình phát lưu theo máy
function usePref<T extends string | boolean>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = kv.get(key)
      return raw === null ? initial : (JSON.parse(raw) as T)
    } catch {
      return initial
    }
  })
  const set = useCallback(
    (v: T) => {
      setValue(v)
      kv.set(key, JSON.stringify(v))
    },
    [key],
  )
  return [value, set]
}

const reducedMotion = () => prefersReducedMotion()

export default function StoryPlayer() {
  const { id = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const found = useMemo(() => findStory(cache, id), [cache, id])
  usePageTitle(found?.story.title ?? 'Truyện tương tác', { focus: !!found, back: '/stories' })
  if (!found)
    return (
      <NotFoundState
        title="Không tìm thấy truyện"
        message="Có thể truyện AI đã bị xóa hoặc chưa đồng bộ về máy này."
        backTo="/stories"
        backLabel="Về Truyện tương tác"
      />
    )
  return <Player key={found.story.id} story={found.story} source={found.source} />
}

function Player({ story, source }: { story: CinemaStory; source: 'builtin' | 'ai' }) {
  useStopSpeechOnLeave()
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  // Mở truyện: tiếp tục tiến độ hoặc tạo tiến độ mới (như cinema:start)
  const [opened] = useState(() => startStory(useApp.getState().cache, story, new Date()))
  const initial: StoryProgress = opened.progress
  useEffect(() => {
    if (opened.rows.length) useApp.getState().commit(opened.rows)
  }, [opened])
  const reducer = useCallback((s: PlayerState, a: PlayerAction) => playerReducer(story, s, a), [story])
  const [state, dispatch] = useReducer(reducer, undefined, () =>
    initPlayer(story, initial.currentSceneId, initial.path, !!initial.completedAt),
  )
  const [progress, setProgress] = useState(initial)
  const [sessionXp, setSessionXp] = useState(0)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [confirmRestart, setConfirmRestart] = useState(false)
  const [panel, setPanel] = useState<Panel>('script')
  const [notesOpen, setNotesOpen] = useState(false)
  const [subsOpen, setSubsOpen] = useState(false)
  const [subs, setSubs] = usePref<Subs>('lq.cinema.subs', 'both')
  const [voice, setVoice] = usePref<boolean>('lq.cinema.voice', true)
  const synced = useRef(0)
  const quizRef = useRef<HTMLDivElement>(null)

  const scene = sceneById(story, state.sceneId) as Scene
  const line = scene.lines[state.lineIndex]
  const characters = useMemo(() => new Map(story.characters.map((c) => [c.id, c])), [story])
  const speaker = line && line.characterId !== 'narrator' ? characters.get(line.characterId) : undefined
  const choiceOrder = useMemo(() => permutation(scene.choice?.options.length ?? 0), [scene])
  const quizOrder = useMemo(() => permutation(scene.quiz?.length ?? 0), [scene])
  const g = genreMeta(story.genre)

  // Chữ hiện dần như phụ đề gõ máy
  const lineKey = `${state.sceneId}:${state.lineIndex}`
  const full = line?.text ?? ''
  const [typing, setTyping] = useState({ key: '', n: 0 })
  const typed = reducedMotion() ? full.length : typing.key === lineKey ? typing.n : 0
  const typingDone = typed >= full.length
  useEffect(() => {
    if (typingDone) return
    const t = setTimeout(() => setTyping({ key: lineKey, n: Math.min(full.length, typed + 2) }), 28)
    return () => clearTimeout(t)
  }, [typed, typingDone, lineKey, full.length])

  // Đọc to từng dòng
  useEffect(() => {
    if (!voice || !line || state.phase !== 'lines') return
    speak(line.text)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lineKey, voice])

  // Rời cảnh: chấm, thưởng, lưu tiến độ (như cinema:advance)
  useEffect(() => {
    const exit = state.lastExit
    if (!exit || exit.seq <= synced.current) return
    synced.current = exit.seq
    try {
      const st = useApp.getState()
      const res = advanceStory(st.cache, story, exit, new Date())
      st.commit(res.rows)
      setProgress(res.progress)
      setSessionXp((x) => x + res.xp)
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : 'Không lưu được tiến độ.')
    }
  }, [state.lastExit, story])

  useEffect(() => {
    if (state.phase === 'quiz') quizRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
  }, [state.phase])

  // Tải lại tiến độ đã lưu (ví dụ sau khi học tiếp trên máy khác)
  const resync = () => {
    const p = storyProgress(useApp.getState().cache, story.id)
    setSyncError(null)
    if (!p) return
    synced.current = 0
    setProgress(p)
    dispatch({ type: 'reset', sceneId: p.currentSceneId, path: p.path, completed: !!p.completedAt })
  }

  const restart = () => {
    setConfirmRestart(false)
    stopSpeaking()
    const st = useApp.getState()
    const res = startStory(st.cache, story, new Date(), true)
    commit(res.rows)
    synced.current = 0
    setSessionXp(0)
    setSyncError(null)
    setProgress(res.progress)
    dispatch({ type: 'reset', sceneId: res.progress.currentSceneId, path: res.progress.path })
  }

  const advance = () => {
    if (state.phase === 'lines' && !typingDone) {
      setTyping({ key: lineKey, n: full.length })
      return
    }
    if (state.phase === 'lines' || state.phase === 'feedback' || state.phase === 'quiz') dispatch({ type: 'next' })
  }

  const presentIds = [...new Set(scene.lines.map((l) => l.characterId).filter((c) => c !== 'narrator'))]
  const chosen = state.choiceIndex !== null ? scene.choice?.options[state.choiceIndex] : undefined
  const ended = state.phase === 'ending'
  // Câu đang hiện ở thẻ thoại không lặp lại trong Lời thoại đã qua (p-en-b-11)
  const lineOnCard = !!line && !ended && state.phase === 'lines'
  const passedCount = Math.min(scene.lines.length, state.lineIndex + (lineOnCard ? 0 : 1))
  const expressions = useMemo(
    () => collectedExpressions(story, state.path, state.lineIndex),
    [story, state.path, state.lineIndex],
  )
  const quizReady = state.phase === 'quiz' && !state.quizAnswers.some((a) => a === null)

  return (
    <div className="space-y-3 pb-2">
      <div className="flex items-center gap-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-caption font-semibold text-muted">
          <span className="truncate">{g.vi}</span>
          <Chip tone="accent">{story.cefr}</Chip>
          {source === 'ai' && <Chip>AI</Chip>}
        </div>
        <IconBtn
          label={voice ? 'Tắt giọng đọc' : 'Bật giọng đọc'}
          active={voice}
          onClick={() => (voice ? (stopSpeaking(), setVoice(false)) : setVoice(true))}
        >
          {voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        </IconBtn>
        <IconBtn label={`Phụ đề: ${SUBS_LABEL[subs]}`} active={subs !== 'off'} onClick={() => setSubsOpen(true)}>
          {subs === 'off' ? <CaptionsOff className="size-5" /> : <Captions className="size-5" />}
        </IconBtn>
        <FavoriteButton kind="story" refId={story.id} title={story.title} />
        <IconBtn
          label="Xem từ đầu"
          onClick={() => (progress.path.length > 1 && !ended ? setConfirmRestart(true) : restart())}
        >
          <RotateCcw className="size-5" />
        </IconBtn>
      </div>

      {syncError && (
        <Notice tone="danger">
          <p>{syncError}</p>
          <Button size="sm" className="mt-2" icon={<RefreshCw className="size-4" />} onClick={resync}>
            Tải lại tiến độ
          </Button>
        </Notice>
      )}

      {/* Sân khấu: bấm để sang câu tiếp */}
      <button
        type="button"
        className="relative block aspect-video w-full overflow-hidden rounded-card bg-black text-left shadow-card"
        onClick={advance}
        aria-label="Câu tiếp"
        data-testid="cinema-stage"
      >
        <Backdrop key={scene.id} backdrop={scene.backdrop} mood={scene.mood} still={reducedMotion()} />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-black/70 px-3 py-1 text-caption text-white/80">
          <span className="truncate">{scene.title}</span>
          <span className="shrink-0">Cảnh {state.path.length}</span>
        </div>
        <div className="absolute left-2 top-8 flex flex-wrap gap-1.5">
          {presentIds.map((cid) => {
            const c = characters.get(cid)
            if (!c) return null
            const active = line?.characterId === cid && state.phase === 'lines'
            return (
              <span
                key={cid}
                className={cx(
                  'flex items-center gap-1 rounded-full bg-black/60 py-0.5 pl-0.5 pr-2 text-caption font-semibold text-white transition-opacity',
                  !active && state.phase === 'lines' && 'opacity-60',
                )}
                style={{ boxShadow: active ? `0 0 0 2px ${c.color}` : undefined }}
              >
                <span
                  className="flex size-5 items-center justify-center rounded-full text-caption font-bold text-black"
                  style={{ background: c.color }}
                >
                  {c.name.slice(0, 1)}
                </span>
                {c.name}
              </span>
            )
          })}
        </div>
        {state.phase === 'quiz' && (
          <span className="absolute inset-x-0 bottom-3 mx-auto w-fit rounded-full bg-accent px-3 py-1 text-caption font-semibold text-accent-ink">
            Kiểm tra nhanh – trả lời bên dưới
          </span>
        )}
        {ended && scene.ending && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 text-white">
            <div className="font-display text-title font-semibold">Hết truyện</div>
          </div>
        )}
      </button>

      {/* Lời thoại hiện tại */}
      {line && !ended && state.phase !== 'choice' && state.phase !== 'quiz' && (
        <Card padding="sm">
          <div className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-body font-bold" style={{ color: speaker?.color }}>
              {speaker ? speaker.name : <span className="font-normal italic text-muted">Người dẫn truyện</span>}
            </span>
            <SpeakButton text={line.text} />
          </div>
          {subs === 'off' ? (
            <p className="flex items-center gap-1 italic text-muted">
              <Volume2 className="size-4" /> Đã tắt phụ đề – hãy nghe kỹ…
            </p>
          ) : (
            <p className={cx('min-h-[1.75em] text-body-lg leading-snug', !speaker && 'italic text-muted')}>
              {full.slice(0, typed)}
              {!typingDone && <span className="ml-0.5 inline-block h-5 w-0.5 animate-pulse bg-text align-middle" />}
            </p>
          )}
          {subs === 'both' && typingDone && <p className="mt-1 text-body text-muted">{line.translationVi}</p>}
          {(line.expressions ?? []).length > 0 && typingDone && subs !== 'off' && (
            <div className="mt-2 flex flex-wrap gap-1">
              {(line.expressions ?? []).map((e) => (
                <Chip key={e.phrase} tone="accent">
                  <Sparkles className="size-3" /> {e.phrase}
                </Chip>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Lựa chọn câu nói */}
      {state.phase === 'choice' && scene.choice && (
        <Card padding="sm" className="space-y-2">
          <p className="font-display text-body-lg font-semibold">{scene.choice.prompt}</p>
          {choiceOrder.map((optionIndex, i) => {
            const o = scene.choice?.options[optionIndex]
            if (!o) return null
            return (
              <div key={optionIndex} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'choose', optionIndex })}
                  className="flex min-h-12 flex-1 items-center gap-2 rounded-card border border-line px-3 py-2 text-left active:bg-surface-2"
                  data-testid={`cinema-option-${i}`}
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-control bg-surface-3 text-body font-bold">
                    {i + 1}
                  </span>
                  <span className="flex-1">“{o.text}”</span>
                </button>
                <SpeakButton text={o.text} />
              </div>
            )
          })}
        </Card>
      )}

      {/* Nhận xét lựa chọn */}
      {state.phase === 'feedback' && chosen && (
        <Card padding="sm">
          <Chip tone={QUALITY[chosen.quality].tone}>{QUALITY[chosen.quality].label}</Chip>
          <p className="mt-2 text-body">“{chosen.text}”</p>
          <p className="mt-1 text-body text-muted">{chosen.feedbackVi}</p>
        </Card>
      )}

      {/* Câu hỏi hiểu cảnh */}
      {state.phase === 'quiz' && scene.quiz && (
        <div ref={quizRef} className="scroll-mt-3 space-y-2" data-testid="cinema-quiz">
          <h3 className="px-1 text-body font-semibold text-muted">Bạn có theo kịp cảnh này?</h3>
          {quizOrder.map((qi, shown) => {
            const q = scene.quiz?.[qi]
            if (!q) return null
            return (
              <QuizQuestion
                key={`${scene.id}-${q.id}`}
                q={q}
                index={shown}
                answered={state.quizAnswers[qi]}
                onAnswer={(choice) => dispatch({ type: 'answer', index: qi, choice })}
              />
            )
          })}
        </div>
      )}

      {/* Kết thúc */}
      {ended && scene.ending && (
        <Card className="space-y-2 text-center">
          <Chip tone={ENDING[scene.ending.type].tone} className="mx-auto">
            <Trophy className="size-3.5" /> {ENDING[scene.ending.type].label}
          </Chip>
          <p className="text-body-lg">{scene.ending.summaryEn}</p>
          <p className="text-body text-muted">{scene.ending.summaryVi}</p>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-body text-muted">
            {progress.quizTotal > 0 && (
              <span>
                Câu hỏi:{' '}
                <strong className="text-text">
                  {progress.quizCorrect}/{progress.quizTotal}
                </strong>
              </span>
            )}
            {progress.choices.length > 0 && (
              <span>
                Lựa chọn hay:{' '}
                <strong className="text-text">
                  {progress.choices.filter((c) => c.quality === 'great').length}/{progress.choices.length}
                </strong>
              </span>
            )}
            {sessionXp > 0 && (
              <span className="font-semibold text-accent">
                <Sparkles className="mr-1 inline size-4" />+{sessionXp} XP lần xem này
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <Button onClick={() => navigate('/stories')}>Truyện khác</Button>
            <Button variant="primary" icon={<RotateCcw className="size-4" />} onClick={restart}>
              {scene.ending.type === 'good' ? 'Xem lại' : 'Tìm kết tốt hơn'}
            </Button>
          </div>
        </Card>
      )}

      {/* Ghi chú cảnh: ba lối vào nhỏ mở một Sheet, để sân khấu, câu thoại và nút Câu tiếp chiếm trọn màn đầu */}
      <div className="flex justify-between gap-1" data-testid="cinema-notes">
        {(
          [
            ['script', 'Lời thoại'],
            ['phrases', `Cụm từ (${expressions.length})`],
            ['path', 'Hành trình'],
          ] as const
        ).map(([value, label]) => (
          <Button
            key={value}
            variant="ghost"
            size="sm"
            onClick={() => {
              setPanel(value)
              setNotesOpen(true)
            }}
          >
            {label}
          </Button>
        ))}
      </div>

      <Sheet open={notesOpen} onClose={() => setNotesOpen(false)} title="Ghi chú cảnh">
        <div className="space-y-3">
          <Segmented
            value={panel}
            onChange={setPanel}
            options={[
              { value: 'script', label: 'Lời thoại' },
              { value: 'phrases', label: `Cụm từ (${expressions.length})` },
              { value: 'path', label: 'Hành trình' },
            ]}
          />

          {panel === 'script' && (
            <div className="space-y-2">
              {scene.lines.slice(0, Math.max(0, passedCount)).map((l, i) => {
                const c = l.characterId !== 'narrator' ? characters.get(l.characterId) : undefined
                return (
                  <div key={i} className="flex items-start gap-1">
                    <div className="min-w-0 flex-1 py-1.5">
                      <div className="text-caption font-bold" style={{ color: c?.color }}>
                        {c?.name ?? 'Người dẫn truyện'}
                      </div>
                      <p className={cx('text-body', !c && 'italic text-muted')}>{l.text}</p>
                      {subs !== 'en' && <p className="text-caption text-faint">{l.translationVi}</p>}
                    </div>
                    <SpeakButton text={l.text} />
                  </div>
                )
              })}
              {passedCount === 0 && <p className="text-body text-muted">Các câu đã qua của cảnh này hiện ở đây.</p>}
            </div>
          )}

          {panel === 'phrases' && (
            <div className="space-y-2">
              {expressions.length === 0 ? (
                <p className="text-body text-muted">Các cụm từ hữu ích trong truyện sẽ được gom ở đây khi bạn xem.</p>
              ) : (
                expressions.map((e) => (
                  <div key={e.phrase} className="rounded-card border border-line bg-surface-2 p-2.5">
                    <div className="flex items-start gap-1">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">{e.phrase}</div>
                        <div className="text-body text-accent">{e.meaningVi}</div>
                      </div>
                      <SpeakButton text={e.phrase} />
                      <SaveWordButton
                        seed={{
                          word: e.phrase.slice(0, 80),
                          meaningVi: e.meaningVi,
                          meaningEn: e.explanation,
                          examples: [e.line],
                          context: e.line,
                          topic: 'cinema',
                          sourceModule: 'cinema',
                          sourceRef: story.id,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-caption text-muted">{e.explanation}</p>
                  </div>
                ))
              )}
            </div>
          )}

          {panel === 'path' && (
            <div>
              <ol className="relative space-y-2 border-l border-line pl-4">
                {state.path.map((sid, i) => {
                  const s = sceneById(story, sid)
                  const current = i === state.path.length - 1
                  const choice = progress.choices.find((c) => c.sceneId === sid)
                  return (
                    <li key={`${sid}-${i}`} className="relative text-body">
                      <span
                        className={cx(
                          'absolute -left-[1.3rem] top-1.5 size-2.5 rounded-full',
                          current ? 'bg-accent' : 'bg-line-strong',
                        )}
                      />
                      <span className={current ? 'font-semibold' : 'text-muted'}>
                        {i + 1}. {s?.title ?? sid}
                      </span>
                      {choice && (
                        <Chip tone={QUALITY[choice.quality].tone} className="ml-2">
                          {QUALITY[choice.quality].label}
                        </Chip>
                      )}
                    </li>
                  )
                })}
              </ol>
            </div>
          )}
        </div>
      </Sheet>

      <Sheet open={subsOpen} onClose={() => setSubsOpen(false)} title="Phụ đề">
        <Segmented
          value={subs}
          onChange={(v) => {
            setSubs(v)
            setSubsOpen(false)
          }}
          options={(['en', 'both', 'off'] as const).map((v) => ({ value: v, label: SUBS_LABEL[v] }))}
        />
      </Sheet>

      {/* Thanh hành động chính */}
      {!ended && state.phase !== 'choice' && (
        <ActionBar className="block">
          <Button
            variant="primary"
            className="w-full"
            disabled={state.phase === 'quiz' && !quizReady}
            icon={<ChevronRight className="size-4" />}
            onClick={advance}
            data-testid={state.phase === 'quiz' ? 'cinema-quiz-continue' : 'cinema-next'}
          >
            {state.phase === 'quiz'
              ? quizReady
                ? 'Xem tiếp'
                : 'Trả lời hết câu hỏi để xem tiếp'
              : state.phase === 'feedback'
                ? 'Tiếp tục'
                : !typingDone
                  ? 'Hiện cả câu'
                  : 'Câu tiếp'}
          </Button>
        </ActionBar>
      )}

      <Sheet open={confirmRestart} onClose={() => setConfirmRestart(false)} title="Xem lại từ đầu?">
        <p className="text-body text-muted">Hành trình và lựa chọn hiện tại sẽ được đặt lại. XP đã nhận vẫn được giữ.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmRestart(false)}>Huỷ</Button>
          <Button variant="primary" icon={<RotateCcw className="size-4" />} onClick={restart}>
            Xem từ đầu
          </Button>
        </div>
      </Sheet>
    </div>
  )
}
