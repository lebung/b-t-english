// Trang Phiêu lưu (desktop GamePage): nhân vật, bản đồ 7 vùng, nhiệm vụ, thành tích, phần thưởng
import {
  ArrowRight,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  CircleHelp,
  Flame,
  Lock,
  Palette,
  ScrollText,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Sun,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { addDays, localDateKey } from '@core/dates'
import { levelTitleBi, type GeneratedQuest } from '@core/game'
import type { Achievement, GameState, Quest, RegionKey, RegionProgress } from '@shared/types'
import { estimateTextWidth } from '@shared/chartAxis'
import { NAMES } from '@shared/names'
import { achievementProgressText, featuredAchievements, PROGRESS_ROLE_TEXT } from '@shared/progressRoles'
import { chartFontPx, useElementWidth } from '../../../components/chart'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  Empty,
  LoadingState,
  ProgressBar,
  SectionTitle,
  Segmented,
  Sheet,
} from '../../../components/ui'
import {
  achievementsOf,
  activityRows,
  dailyMinutesOf,
  gameState,
  minutesOn,
  questsOf,
  skillLevelsOf,
  xpRows,
} from '../../../lib/en-path/adventure'
import {
  accentThemes,
  arcPath,
  filterAchievements,
  MAP_SIZE,
  MASTERY_REQUIRED_STAGE,
  MAX_STAGE,
  normalizeRegions,
  questDisplay,
  questFraction,
  recommendedRegion,
  REGION_LAYOUT,
  REGION_RADIUS,
  regionMeta,
  regionsBlockingMastery,
  restDayRechargeDate,
  sortAchievements,
  STAGE_NAMES,
  stageColor,
  stageFraction,
  stageName,
  TIER_LABEL,
  trailSegments,
  xpToNextStage,
  type AchievementFilter,
} from '../../../lib/en-path/adventure-meta'
import { buildDeck, countDue } from '../../../lib/review'
import { kv, useApp } from '../../../store'
import { resolveAchievementIcon } from './achievementIcons'
import { LandmarkArt } from './Landmarks'

const fmt = (n: number) => Math.round(n).toLocaleString('vi-VN')
const shortDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

// Bộ nhiệm vụ ngày được chốt một lần mỗi ngày (desktop lưu bảng quests; điện thoại lưu trên máy)
function usePinnedDaily(userId: string | null, today: string) {
  const key = `lq.adventure.daily.${userId ?? 'anon'}`
  const read = (): GeneratedQuest[] | null => {
    try {
      const v = JSON.parse(kv.get(key) ?? 'null') as { day?: string; quests?: GeneratedQuest[] } | null
      return v?.day === today && Array.isArray(v.quests) ? v.quests : null
    } catch {
      return null
    }
  }
  const save = (quests: GeneratedQuest[]) => {
    try {
      kv.set(key, JSON.stringify({ day: today, quests }))
    } catch {
      // bỏ qua: không lưu được thì lần sau sinh lại
    }
  }
  return { read, save }
}

// Huy hiệu cấp độ
function LevelCrest({ level }: { level: number }) {
  return (
    <div className="relative size-[4.5rem] shrink-0" aria-hidden>
      <svg viewBox="0 0 100 110" className="size-full">
        <path d="M50 4 L92 20 L88 62 Q84 90 50 106 Q16 90 12 62 L8 20 Z" style={{ fill: 'var(--accent)' }} />
        <path
          d="M50 13 L83 26 L80 61 Q76 83 50 96 Q24 83 20 61 L17 26 Z"
          style={{ fill: 'var(--surface)' }}
          opacity={0.9}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pt-1">
        <span className="text-caption font-semibold text-muted">Lv</span>
        <span className="font-display text-title font-semibold leading-none">{level}</span>
      </div>
    </div>
  )
}

// Thẻ nhân vật: cấp, XP, streak, hôm nay
function Hero({ game, todayMinutes, dailyGoal }: { game: GameState; todayMinutes: number; dailyGoal: number }) {
  const [help, setHelp] = useState(false)
  const T = PROGRESS_ROLE_TEXT.vi
  const recharge = restDayRechargeDate(game.streak.restDaysUsedRecently)
  const yesterday = addDays(localDateKey(), -1)
  const covering = !game.streak.activeToday && game.streak.restDaysUsedRecently.includes(yesterday)
  return (
    <Card>
      <div className="flex items-center gap-4">
        <LevelCrest level={game.level} />
        <div className="min-w-0 flex-1">
          <div className="text-caption font-semibold text-muted">Cấp {game.level}</div>
          <div className="truncate text-subtitle font-semibold text-accent">{levelTitleBi(game.levelTitle).vi}</div>
          <ProgressBar className="mt-2" value={game.xpIntoLevel / Math.max(1, game.xpForNextLevel)} />
          <div className="mt-1 flex justify-between gap-2 font-mono text-caption text-faint">
            <span>
              {fmt(game.xpIntoLevel)}/{fmt(game.xpForNextLevel)} XP
            </span>
            <span>còn {fmt(Math.max(0, game.xpForNextLevel - game.xpIntoLevel))}</span>
          </div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-card bg-surface-2 p-3">
          <div className="flex items-center gap-1.5 text-caption text-muted">
            <Flame className={cx('size-4', game.streak.current > 0 ? 'text-warning' : 'text-faint')} />
            Chuỗi ngày
          </div>
          <div className="mt-0.5 font-display text-subtitle font-semibold">{game.streak.current}</div>
          <div className="text-caption text-faint">
            Kỷ lục {game.streak.longest} · {game.streak.activeToday ? 'đã học hôm nay' : 'hôm nay chưa học'}
          </div>
        </div>
        <div className="rounded-card bg-surface-2 p-3">
          <div className="text-caption text-muted">Hôm nay</div>
          <div className="mt-0.5 font-display text-subtitle font-semibold">+{fmt(game.todayXp)} XP</div>
          <ProgressBar
            className="mt-1.5"
            tone={todayMinutes >= dailyGoal ? 'success' : 'accent'}
            value={todayMinutes / Math.max(1, dailyGoal)}
          />
          <div className="mt-1 text-caption text-faint">
            {fmt(todayMinutes)}/{dailyGoal} phút
          </div>
        </div>
      </div>

      {/* Khiên ngày nghỉ: một dòng trạng thái, lời giải thích trong Sheet (d-en-home-15) */}
      <button
        type="button"
        onClick={() => setHelp(true)}
        data-testid="adventure-shield"
        className="mt-1 flex min-h-11 w-full items-center gap-2 rounded-control px-1 text-left text-caption text-muted active:bg-surface-2"
      >
        {game.streak.restDayAvailable ? (
          <ShieldCheck className="size-4 shrink-0 text-success" />
        ) : (
          <ShieldOff className="size-4 shrink-0 text-warning" />
        )}
        <span className="min-w-0 flex-1 truncate">
          {game.streak.restDayAvailable
            ? T.shieldReady
            : covering
              ? T.shieldCovering
              : T.shieldUsed(recharge ? shortDate(recharge) : '—')}
        </span>
        <CircleHelp className="size-4 shrink-0 text-faint" />
      </button>
      <Sheet open={help} onClose={() => setHelp(false)} title="Khiên ngày nghỉ là gì?">
        <p className="mb-2 text-body font-semibold">
          {game.streak.restDayAvailable
            ? 'Khiên đang sẵn sàng: lỡ một ngày, chuỗi vẫn được giữ.'
            : covering
              ? 'Khiên đang che cho hôm qua. Học hôm nay để giữ chuỗi nhé.'
              : `Khiên đã dùng, hồi lại vào ${recharge ? shortDate(recharge) : '—'}.`}
        </p>
        <p className="text-body leading-relaxed text-muted">
          Lỡ một ngày, chuỗi ngày học vẫn được giữ (mỗi 7 ngày dùng một lần). Nghỉ hai ngày liền thì chuỗi kết thúc –
          tổng số ngày đã học không bao giờ bị trừ.
        </p>
        {game.streak.restDaysUsedRecently.length > 0 && (
          <p className="mt-2 text-body text-muted">
            Đã dùng vào {game.streak.restDaysUsedRecently.map(shortDate).join(', ')}
            {recharge ? `; hồi lại vào ${shortDate(recharge)}` : ''}.
          </p>
        )}
      </Sheet>
    </Card>
  )
}

// Một địa danh trên bản đồ
function RegionNode({
  region,
  selected,
  onSelect,
  u,
}: {
  region: RegionProgress
  selected: boolean
  onSelect: () => void
  // Tỉ lệ bù khi bản đồ thu nhỏ theo bề rộng thẻ: chữ hiển thị giữ đúng cỡ caption thật
  u: number
}) {
  const meta = regionMeta(region.key)
  const fp = chartFontPx()
  const nameW = estimateTextWidth(meta.name, fp + 1) * 1.08 + 16
  const plateW = Math.max(140, nameW * u)
  const plateH = (fp * 2 + 12) * u
  const shift = Math.max(0, 4 - (meta.x - plateW / 2)) + Math.min(0, MAP_SIZE.width - 4 - (meta.x + plateW / 2))
  const badgeR = Math.max(11, fp * 0.9 * u)
  const R = REGION_RADIUS
  const color = stageColor(region.stage, region.unlocked)
  const frac = region.unlocked ? stageFraction(region) : 0
  const maxed = region.stage >= MAX_STAGE
  return (
    <g
      transform={`translate(${meta.x} ${meta.y})`}
      role="button"
      tabIndex={0}
      aria-label={`${meta.name} – ${region.unlocked ? `cấp ${region.stage}/${MAX_STAGE}, ${stageName(region.stage)}` : 'đang khóa'}`}
      className="cursor-pointer outline-none"
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect()
        }
      }}
    >
      <circle r={R + 12} fill="transparent" />
      <circle r={R} strokeWidth={5} style={{ fill: 'var(--surface)', stroke: 'var(--surface-3)' }} />
      {region.unlocked &&
        (maxed ? (
          <circle r={R} fill="none" strokeWidth={5} style={{ stroke: 'var(--warning)' }} />
        ) : (
          frac > 0 && (
            <path
              d={arcPath(0, 0, R, frac)}
              fill="none"
              strokeWidth={5}
              strokeLinecap="round"
              style={{ stroke: 'var(--accent)' }}
            />
          )
        ))}
      {selected && (
        <circle r={R + 7} fill="none" strokeWidth={2} strokeDasharray="5 6" style={{ stroke: 'var(--accent)' }} />
      )}
      <g transform="scale(0.62)" style={{ opacity: region.unlocked ? 1 : 0.6 }}>
        <LandmarkArt kind={meta.landmark} color={color} locked={!region.unlocked} />
      </g>
      {!region.unlocked && (
        <g transform={`translate(${R * 0.62} ${-R * 0.62})`}>
          <circle r={11} style={{ fill: 'var(--surface-2)', stroke: 'var(--line-strong)' }} />
          <Lock x={-6} y={-6} width={12} height={12} style={{ color: 'var(--muted)' }} />
        </g>
      )}
      <g transform={`translate(${-R * 0.72} ${R * 0.62})`}>
        <circle
          r={badgeR}
          strokeWidth={2}
          style={{ fill: maxed ? 'var(--warning)' : 'var(--surface-2)', stroke: color }}
        />
        <text
          textAnchor="middle"
          dy="0.35em"
          fontSize={fp * u}
          fontWeight={700}
          style={{ fill: maxed ? 'var(--accent-ink)' : 'var(--text)' }}
        >
          {region.stage}
        </text>
      </g>
      <g transform={`translate(0 ${R + 10})`}>
        <rect
          x={shift - plateW / 2}
          y={0}
          width={plateW}
          height={plateH}
          rx={10}
          style={{
            fill: 'color-mix(in oklab, var(--surface) 92%, transparent)',
            stroke: selected ? 'var(--accent)' : 'var(--line-strong)',
          }}
        />
        <text
          x={shift}
          y={(fp + 3) * u}
          textAnchor="middle"
          fontSize={(fp + 1) * u}
          fontWeight={700}
          style={{ fill: 'var(--text)' }}
        >
          {meta.name}
        </text>
        <text
          x={shift}
          y={(fp * 2 + 5) * u}
          textAnchor="middle"
          fontSize={fp * u}
          style={{ fill: region.unlocked ? 'var(--muted)' : 'var(--faint)' }}
        >
          {region.unlocked
            ? region.xp > 0
              ? `${stageName(region.stage)} · ${fmt(region.xp)} XP`
              : stageName(region.stage)
            : 'Đang khóa'}
        </text>
      </g>
    </g>
  )
}

// Chi tiết vùng: truyện, giai đoạn, XP còn thiếu, nút luyện
function RegionDetail({
  region,
  regions,
  recommended,
  onPick,
}: {
  region: RegionProgress
  regions: RegionProgress[]
  recommended: RegionKey
  onPick: (k: RegionKey) => void
}) {
  const navigate = useNavigate()
  const meta = regionMeta(region.key)
  const maxed = region.stage >= MAX_STAGE
  const blocking = regionsBlockingMastery(regions)
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 text-caption text-muted">
        <span>{meta.skill}</span>
        {region.key === recommended && region.unlocked && !maxed && (
          <Chip tone="accent">
            <Sparkles className="size-3" /> Nên luyện
          </Chip>
        )}
      </div>
      <p className="mt-2 text-body leading-relaxed text-muted">{meta.lore}</p>
      <div className="mt-3 flex items-center justify-between text-caption">
        <span className="font-semibold">{region.unlocked ? stageName(region.stage) : 'Đang khóa'}</span>
        <span className="text-faint">
          Cấp {region.stage}/{MAX_STAGE}
        </span>
      </div>
      <div className="mt-1.5 flex gap-1" aria-hidden>
        {STAGE_NAMES.slice(1).map((s, i) => (
          <div
            key={s}
            className={cx(
              'h-1.5 flex-1 rounded-full',
              i < region.stage ? (maxed ? 'bg-warning' : 'bg-accent') : 'bg-surface-3',
            )}
          />
        ))}
      </div>
      {region.unlocked ? (
        <div className="mt-3 rounded-card bg-surface-2 p-3">
          <div className="flex items-baseline justify-between text-body">
            <span className="text-muted">XP của vùng</span>
            <span className="font-display text-body-lg font-semibold">{fmt(region.xp)}</span>
          </div>
          {maxed ? (
            <p className="mt-1 text-caption text-warning">Đã chinh phục hoàn toàn – huyền thoại của vùng đất này!</p>
          ) : (
            <>
              <ProgressBar className="mt-2" value={stageFraction(region)} />
              <p className="mt-1.5 text-caption text-muted">
                Còn {fmt(xpToNextStage(region))} XP để lên {stageName(region.stage + 1)}
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="mt-3 rounded-card border border-dashed border-line p-3 text-caption text-muted">
          <p>
            Mở khóa khi mọi vùng đạt cấp {MASTERY_REQUIRED_STAGE} ({STAGE_NAMES[MASTERY_REQUIRED_STAGE]}).
          </p>
          {blocking.length > 0 && (
            <ul className="mt-2 divide-y divide-line">
              {blocking.map((b) => (
                <li key={b.key}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-text"
                    onClick={() => onPick(b.key)}
                  >
                    <span className="truncate">{regionMeta(b.key).name}</span>
                    <span className="shrink-0 text-faint">
                      {b.stage}/{MASTERY_REQUIRED_STAGE}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <Button
        variant="primary"
        className="mt-4 w-full"
        icon={<ArrowRight className="size-4" />}
        onClick={() => navigate(meta.route)}
      >
        {region.unlocked ? 'Luyện tại đây' : 'Mở lộ trình'}
      </Button>
    </div>
  )
}

// Vùng nên luyện tiếp: một nút chính của trang (PLAN UX 4.3: đứng trước nhiệm vụ và bản đồ)
function RecommendCard({ regions }: { regions: RegionProgress[] }) {
  const navigate = useNavigate()
  const rec = regions.find((r) => r.key === recommendedRegion(regions))
  if (!rec) return null
  return (
    <Card className="mt-3 flex items-center gap-3" data-testid="adventure-recommend">
      <div className="min-w-0 flex-1">
        <div className="text-caption text-muted">Nên luyện tiếp</div>
        <div className="truncate font-semibold">{regionMeta(rec.key).name}</div>
        <div className="text-caption text-faint">
          {rec.stage >= MAX_STAGE ? 'Đã chinh phục' : `Còn ${fmt(xpToNextStage(rec))} XP để lên cấp`}
        </div>
      </div>
      <Button variant="primary" onClick={() => navigate(regionMeta(rec.key).route)}>
        Luyện
      </Button>
    </Card>
  )
}

// Chiều cao khung bản đồ khi thu gọn (khoảng hai vùng); mở ra xem cả bảy vùng
const MAP_COLLAPSED_REM = 20

// Bản đồ dọc: con đường dích dắc qua bảy vùng, chạm vùng để xem chi tiết.
// Mặc định thu gọn quanh vùng nên luyện (p-en-b-17); nút "Xem toàn bộ bản đồ" mở hết.
function AdventureMap({ regions }: { regions: RegionProgress[] }) {
  const recommended = useMemo(() => recommendedRegion(regions), [regions])
  const [open, setOpen] = useState<RegionKey | null>(null)
  const [full, setFull] = useState(false)
  const segments = useMemo(() => trailSegments(regions), [regions])
  const shown = regions.find((r) => r.key === open)
  const T = PROGRESS_ROLE_TEXT.vi
  const { ref: mapRef, width: mapWidth } = useElementWidth<HTMLDivElement>(MAP_SIZE.width)
  const u = Math.max(1, MAP_SIZE.width / Math.max(1, mapWidth))
  // Bảng tên cao lên theo cỡ chữ thật: nới khung bản đồ phía dưới để bảng tên vùng cuối không bị cắt
  const fp = chartFontPx()
  const mapH = Math.max(MAP_SIZE.height, ...REGION_LAYOUT.map((m) => m.y + REGION_RADIUS + 10 + (fp * 2 + 12) * u + 6))
  const frameRef = useRef<HTMLDivElement>(null)
  // Thu gọn: cuộn khung để vùng nên luyện nằm giữa
  useEffect(() => {
    const el = frameRef.current
    const meta = REGION_LAYOUT.find((m) => m.key === recommended)
    if (!el || !meta) return
    if (full) {
      el.scrollTop = 0
      return
    }
    const scale = mapWidth / MAP_SIZE.width
    el.scrollTop = Math.max(0, meta.y * scale - el.clientHeight / 2)
  }, [full, recommended, mapWidth])
  return (
    <>
      <div
        ref={frameRef}
        data-testid="adventure-map"
        data-collapsed={!full}
        className="overflow-hidden rounded-card border border-line bg-surface shadow-card"
        style={full ? undefined : { maxHeight: `${MAP_COLLAPSED_REM}rem` }}
      >
        <div ref={mapRef}>
          <svg
            viewBox={`0 0 ${MAP_SIZE.width} ${mapH}`}
            className="block h-auto w-full select-none"
            role="group"
            aria-label="Bản đồ phiêu lưu với bảy vùng đất"
          >
            <defs>
              <pattern id="lq-map-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                <path d="M30 0 H0 V30" fill="none" strokeWidth={1} style={{ stroke: 'var(--line)' }} />
              </pattern>
            </defs>
            <rect width={MAP_SIZE.width} height={mapH} fill="url(#lq-map-grid)" opacity={0.5} />
            <ellipse cx={110} cy={500} rx={120} ry={80} style={{ fill: 'var(--info)' }} opacity={0.1} />
            <g fill="none" strokeLinecap="round">
              {segments.map((s) => (
                <path
                  key={`${s.from}-b`}
                  d={s.d}
                  strokeWidth={9}
                  opacity={0.7}
                  style={{ stroke: 'var(--surface-3)' }}
                />
              ))}
              {segments.map((s) => (
                <path
                  key={`${s.from}-d`}
                  d={s.d}
                  strokeWidth={3}
                  strokeDasharray={s.active ? undefined : '2 9'}
                  style={{ stroke: s.active ? 'var(--accent)' : 'var(--faint)' }}
                />
              ))}
            </g>
            {REGION_LAYOUT.map((m) => {
              const r = regions.find((x) => x.key === m.key)
              return r ? (
                <RegionNode key={m.key} region={r} selected={open === m.key} onSelect={() => setOpen(m.key)} u={u} />
              ) : null
            })}
          </svg>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2">
        <p className="min-w-0 flex-1 px-1 text-caption text-faint">
          Chạm một vùng để xem chi tiết. XP mỗi kỹ năng nâng cấp vùng đó.
        </p>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={full}
          data-testid="adventure-map-toggle"
          onClick={() => setFull((v) => !v)}
        >
          {full ? T.hideMap : T.showMap}
        </Button>
      </div>
      <Sheet open={!!shown} onClose={() => setOpen(null)} title={shown ? regionMeta(shown.key).name : ''}>
        {shown && <RegionDetail region={shown} regions={regions} recommended={recommended} onPick={setOpen} />}
      </Sheet>
    </>
  )
}

// Một nhiệm vụ
function QuestRow({ quest }: { quest: Quest }) {
  const done = !!quest.completedAt
  const disp = questDisplay(quest)
  const row = (
    <>
      <div
        className={cx(
          'flex size-10 shrink-0 items-center justify-center rounded-control',
          done ? 'bg-success/15 text-success' : 'bg-accent/15 text-accent',
        )}
      >
        {done ? <CheckCircle2 className="size-5" /> : <ScrollText className="size-5" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <span className={cx('text-body font-medium', done && 'text-muted line-through')}>{quest.titleVi}</span>
          <Chip tone={done ? 'success' : 'warning'}>+{quest.xpReward} XP</Chip>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <ProgressBar value={questFraction(quest)} tone={done ? 'success' : 'accent'} className="flex-1" />
          <span className="shrink-0 font-mono text-caption text-muted">
            {Math.min(disp.value, disp.target)}/{disp.target}
            {disp.unit ? ` ${disp.unit}` : ''}
          </span>
        </div>
      </div>
    </>
  )
  return done ? (
    <li className="flex items-center gap-3 px-4 py-3">{row}</li>
  ) : (
    <li>
      <Link to={quest.route || '/'} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
        {row}
        <ArrowRight className="size-4 shrink-0 text-faint" />
      </Link>
    </li>
  )
}

// Nhóm nhiệm vụ (ngày hoặc tuần)
function QuestGroup({ title, icon, quests, note }: { title: string; icon: ReactNode; quests: Quest[]; note: string }) {
  const done = quests.filter((q) => q.completedAt).length
  return (
    <>
      <SectionTitle
        action={
          <span className="text-caption text-faint">
            {done}/{quests.length} xong
          </span>
        }
      >
        <span className="inline-flex items-center gap-1.5">
          {icon}
          {title}
        </span>
      </SectionTitle>
      <Card padding="none">
        <ul className="divide-y divide-line">
          {quests.map((q) => (
            <QuestRow key={`${q.period}-${q.key}`} quest={q} />
          ))}
        </ul>
        <p className="border-t border-line px-4 py-2 text-caption text-faint">{note}</p>
      </Card>
    </>
  )
}

const TIER_TONE: Record<Achievement['tier'], string> = {
  bronze: 'var(--warning)',
  silver: 'var(--muted)',
  gold: 'var(--warning)',
  legend: 'var(--accent)',
}

// Thành tích (d-en-home-17, p-en-b-17): mặc định 6 huy hiệu (đã đạt trước, rồi sắp đạt); "Xem tất cả" mở cả lưới
// kèm bộ lọc. Huy hiệu chưa đạt viền xám, chỉ tô màu bậc khi đã đạt; số đếm theo đúng đơn vị (d-en-home-16).
const FEATURED = 6
function Achievements({ list }: { list: Achievement[] }) {
  const [filter, setFilter] = useState<AchievementFilter>('all')
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<Achievement | null>(null)
  const sorted = useMemo(() => sortAchievements(list), [list])
  const featured = useMemo(() => featuredAchievements(sorted, FEATURED), [sorted])
  const shown = all ? filterAchievements(sorted, filter) : featured
  const unlocked = sorted.filter((a) => a.unlockedAt !== null).length
  const T = PROGRESS_ROLE_TEXT.vi
  return (
    <>
      <SectionTitle
        action={
          <span className="text-caption text-faint">
            Đã đạt {unlocked}/{sorted.length}
          </span>
        }
      >
        Thành tích
      </SectionTitle>
      {all && (
        <div className="mb-3">
          <Segmented
            value={filter}
            onChange={setFilter}
            label="Lọc thành tích"
            options={[
              { value: 'all', label: `Tất cả` },
              { value: 'unlocked', label: `Đã đạt (${unlocked})` },
              { value: 'locked', label: `Chưa đạt (${sorted.length - unlocked})` },
            ]}
          />
        </div>
      )}
      {shown.length === 0 ? (
        <Empty icon={<Trophy className="size-8" />}>
          {filter === 'locked'
            ? 'Bạn đã sưu tầm mọi huy hiệu. Thật huyền thoại!'
            : 'Hoàn thành bài học, lưu từ hoặc giữ chuỗi ngày học để nhận huy hiệu đầu tiên.'}
        </Empty>
      ) : (
        <ul className="grid grid-cols-3 gap-2" data-testid="adventure-achievements">
          {shown.map((a) => {
            const Icon = resolveAchievementIcon(a.icon)
            const done = a.unlockedAt !== null
            return (
              <li key={a.key}>
                <button
                  type="button"
                  onClick={() => setOpen(a)}
                  data-done={done}
                  aria-label={`${a.titleVi} – ${done ? 'đã đạt' : `chưa đạt, ${achievementProgressText(a)}`}`}
                  className={cx(
                    'flex h-full min-h-28 w-full flex-col items-center rounded-card border p-2 text-center active:bg-surface-2',
                    done ? 'border-line-strong bg-surface' : 'border-dashed border-line bg-transparent',
                  )}
                >
                  <span
                    className="flex size-12 items-center justify-center rounded-full p-[3px]"
                    style={{ background: done ? TIER_TONE[a.tier] : 'var(--line-strong)' }}
                  >
                    <span
                      className={cx(
                        'flex size-full items-center justify-center rounded-full',
                        done ? 'bg-surface' : 'bg-surface-2',
                      )}
                    >
                      <Icon className="size-5" style={{ color: done ? TIER_TONE[a.tier] : 'var(--faint)' }} />
                    </span>
                  </span>
                  <span
                    className={cx(
                      'mt-1.5 line-clamp-2 text-caption leading-tight',
                      done ? 'font-semibold' : 'text-muted',
                    )}
                  >
                    {a.titleVi}
                  </span>
                  {!done && (
                    <span className="mt-auto w-full pt-1.5">
                      <ProgressBar value={a.progress} />
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {sorted.length > FEATURED && (
        <Button
          variant="ghost"
          className="mt-2 w-full"
          aria-expanded={all}
          data-testid="adventure-achievements-all"
          onClick={() => {
            setAll((v) => !v)
            setFilter('all')
          }}
        >
          {all ? T.collapse : T.seeAll(sorted.length)}
        </Button>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.titleVi ?? ''}>
        {open && (
          <div>
            <p className="text-body text-muted">{open.descriptionVi}</p>
            <div className="mt-3 flex items-center gap-2 text-body">
              <Chip tone={open.unlockedAt !== null ? 'success' : 'neutral'}>
                {open.unlockedAt !== null ? 'Đã đạt' : 'Chưa đạt'}
              </Chip>
              <span className="text-caption text-faint">Bậc {TIER_LABEL[open.tier]}</span>
              {open.unlockedAt ? (
                <span className="text-caption text-faint">· {shortDate(open.unlockedAt.slice(0, 10))}</span>
              ) : null}
            </div>
            <ProgressBar
              className="mt-3"
              value={open.progress}
              tone={open.unlockedAt !== null ? 'success' : 'accent'}
            />
            <div className="mt-1 font-mono text-caption text-muted" data-testid="achievement-progress">
              {achievementProgressText(open)}
            </div>
          </div>
        )}
      </Sheet>
    </>
  )
}

// Phần thưởng: màu nhấn mở khóa theo cấp (đổi màu ở bản máy tính)
function Rewards({ level }: { level: number }) {
  return (
    <>
      <SectionTitle>Phần thưởng · màu giao diện</SectionTitle>
      <Card padding="none">
        <ul className="divide-y divide-line">
          {accentThemes().map((t) => {
            const open = level >= t.level
            return (
              <li key={t.key} className="flex min-h-12 items-center gap-3 px-4 py-2.5">
                <span
                  className={cx('size-8 shrink-0 rounded-control', !open && 'opacity-40')}
                  style={{ background: t.swatch }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 text-body">{t.name}</span>
                {open ? (
                  <Chip tone="success">Đã mở</Chip>
                ) : (
                  <Chip>
                    <Lock className="size-3" /> Cấp {t.level}
                  </Chip>
                )}
              </li>
            )
          })}
        </ul>
        <p className="flex items-start gap-2 border-t border-line px-4 py-2 text-caption text-faint">
          <Palette className="mt-px size-3.5 shrink-0" /> Màu đã mở được áp dụng trong Cài đặt của bản máy tính.
        </p>
      </Card>
    </>
  )
}

// Trang Phiêu lưu
export default function GamePage() {
  usePageTitle('Phiêu lưu')
  const cache = useApp((s) => s.cache)
  const userId = useApp((s) => s.userId)
  const today = localDateKey()
  const pin = usePinnedDaily(userId, today)
  const data = useMemo(() => {
    if (!cache) return null
    const now = new Date()
    const acts = activityRows(cache)
    const xp = xpRows(cache)
    const dailyMinutes = dailyMinutesOf(cache)
    const quests = questsOf(acts, xp, {
      now,
      dailyMinutes,
      dueCards: countDue(buildDeck(cache, now), now),
      levels: skillLevelsOf(cache),
      pinnedDaily: pin.read(),
    })
    return {
      game: gameState(cache, now),
      quests,
      achievements: achievementsOf(cache, now),
      todayMinutes: minutesOn(acts, localDateKey(now)),
      dailyMinutes,
    }
    // pin đổi theo ngày; đọc lại khi cache đổi là đủ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cache, today])
  const templates = data?.quests.dailyTemplates
  useEffect(() => {
    if (templates && !pin.read()) pin.save(templates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates])

  if (!data) return <LoadingState />
  const regions = normalizeRegions(data.game.regions)
  return (
    <div className="pb-4">
      <p className="mb-3 px-1 text-body text-muted">
        Mỗi bài học đưa bạn đi tiếp trên bản đồ – từ những từ đầu tiên tới B2 / IELTS 6.5.
      </p>
      <Hero game={data.game} todayMinutes={data.todayMinutes} dailyGoal={data.dailyMinutes} />
      <RecommendCard regions={regions} />

      <QuestGroup
        title="Nhiệm vụ ngày"
        icon={<Sun className="size-4 text-accent" />}
        quests={data.quests.daily}
        note="Nhiệm vụ mới mỗi sáng, ưu tiên kỹ năng còn yếu. Tiến độ tính từ mọi thiết bị."
      />
      <QuestGroup
        title="Nhiệm vụ tuần"
        icon={<CalendarRange className="size-4 text-accent" />}
        quests={data.quests.weekly}
        note="Nhiệm vụ tuần làm mới vào thứ Hai. Thưởng XP nhiệm vụ được cộng trên bản máy tính."
      />

      <SectionTitle
        action={
          <Link to="/stats" className="inline-flex min-h-11 items-center gap-1 px-1 text-body text-accent">
            <BarChart3 className="size-4" /> {NAMES.english.progress.vi}
          </Link>
        }
      >
        Bản đồ phiêu lưu
      </SectionTitle>
      <AdventureMap regions={regions} />

      <Achievements list={data.achievements} />
      <Rewards level={data.game.level} />
    </div>
  )
}
