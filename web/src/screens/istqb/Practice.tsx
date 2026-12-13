// Chọn loại bài: đề thi thử chuẩn 40 câu, luyện thích ứng, chẩn đoán điểm yếu (như desktop).
// PLAN UX 2.5: các bài thi đứng trước khối cài đặt; có bài dở thì nút bắt đầu không bị tắt mà hỏi
// "Làm tiếp bài cũ" hay "Hủy bài cũ và bắt đầu đề này".
import { ClipboardList, Database, FileText, PlayCircle, Stethoscope, Target, Trash2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ExamLangPicker } from '../../components/ExamLang'
import { Button, Card, ConfirmDialog, ListCard, Notice, RowLink, Segmented, Sheet, Toggle } from '../../components/ui'
import { useFocusExitText } from '../../components/Focus'
import { readExamLang } from '@shared/istqbExamLang'
import { NAMES } from '@shared/names'
import { runningAttemptText } from '@shared/focusExit'
import { RESULT_TEXT, unseenLeftText } from '@shared/istqbResult'
import { useOnline } from '@shared/useOnline'
import { LO_BY_ID } from '@modules/istqb/main/content'
import { aiErrorText } from '../../lib/ai'
import { diagnosticPerLo, questionsFromCache, startAttempt, StartError, weakLos, type StartMode } from '../../lib/istqb'
import { bankVersions, prepareDiagnostic, unseenCount } from '../../lib/istqb-practice/bank'
import { applyWrites, privateData } from '../../lib/istqb-practice/local'
import { useApp } from '../../store'
import { usePrefs } from '../../usePrefs'
import {
  ask,
  clearRun,
  loadPrefs,
  loadRun,
  newRowKey,
  now,
  saveRun,
  savePrefs,
  SYLLABUS,
  useIstqb,
  uuid,
} from './parts'

function ModeCard({
  icon,
  title,
  body,
  children,
  primary,
}: {
  icon: ReactNode
  title: string
  body: string
  children: ReactNode
  primary?: boolean
}) {
  return (
    <Card tone={primary ? 'accent' : null}>
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-0.5 text-body text-muted">{body}</p>
        </div>
      </div>
      <div className="mt-3 space-y-2">{children}</div>
    </Card>
  )
}

export default function IstqbPractice() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const focusLo = params.get('lo')
  // Chẩn đoán trên các LO chọn sẵn (từ trang kết quả, bài học, dashboard): ?diag=FL-1.1.1,FL-4.2.2
  const diagLos = (params.get('diag') ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((lo) => LO_BY_ID.has(lo))
    .slice(0, 8)
  // Mở từ nút "Luyện lại các LO sai" của trang kết quả (PLAN UX 2.6): cùng bài chẩn đoán, tên theo nút đã bấm
  const fromResult = params.get('src') === 'result'
  const online = useOnline()
  const userId = useApp((s) => s.userId)
  const { attempts, done, questions } = useIstqb()
  const questionsList = questions
  const [prefs, setPrefs] = useState(loadPrefs)
  const [acct, setAcct] = usePrefs()
  // Thêm giờ và ngôn ngữ đề theo tài khoản; máy chưa có hồ sơ thì dùng lựa chọn cũ trên máy
  const nonNative = acct.updatedAt ? acct.nonNative : prefs.nonNative
  const [busy, setBusy] = useState<string | null>(null)
  const [busyText, setBusyText] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [run, setRun] = useState(() => loadRun(userId))
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  // Bài người học vừa bấm bắt đầu trong lúc có bài dở: chờ chọn làm tiếp bài cũ hay hủy để bắt đầu bài này
  const [pending, setPending] = useState<{ mode: StartMode; focusLos?: string[]; sampleSet?: string } | null>(null)
  const lang = useApp((s) => s.lang)
  const exitText = useFocusExitText()
  const runText = runningAttemptText(lang, run?.config.title ?? '')
  // Một nút chính trên màn: "Làm tiếp" khi có bài dở, bài theo LO/chẩn đoán được mở tới, còn lại là đề chuẩn
  const focusPrimary = !run
  const standardPrimary = !run && !focusLo && diagLos.length === 0
  const update = (p: Partial<typeof prefs>) => {
    const next = { ...prefs, ...p }
    setPrefs(next)
    savePrefs(next)
  }
  // Ngôn ngữ đề thi chọn trước khi làm; trong bài không đổi, không có bản dịch. Tiếng Việt không cộng thêm giờ.
  // 'bi' (Song ngữ của bản cũ) đọc như 'vi', không ghi lại hồ sơ (PLAN 2.4)
  const examLang = readExamLang(acct.istqbLang)
  // Các bộ đề mẫu chính thức đã có (đồng bộ từ máy tính)
  const sampleSets = Object.entries(
    questions
      .filter((q) => q.official && q.status === 'approved')
      .reduce<Record<string, { count: number; vi: boolean }>>((m, q) => {
        const p = q.provenance as { sampleSet?: string; lang?: string }
        if (!p.sampleSet) return m
        const cur = m[p.sampleSet] ?? { count: 0, vi: true }
        m[p.sampleSet] = { count: cur.count + 1, vi: cur.vi && p.lang === 'vi' }
        return m
      }, {}),
  )
    .map(([set, v]) => ({ set, ...v }))
    .sort((a, b) => a.set.localeCompare(b.set))
  // Câu chưa làm có sẵn cho các LO chọn sẵn: khi mất mạng chỉ dùng chúng, không gọi AI tạo thêm
  const cache = useApp((s) => s.cache)
  const diagStock = useMemo(() => {
    if (!diagLos.length) return null
    const versions = bankVersions(cache, privateData())
    const perLo = diagnosticPerLo(diagLos.length)
    const have = diagLos.reduce((n, lo) => n + Math.min(perLo, unseenCount(lo, versions, done)), 0)
    return { have, need: perLo * diagLos.length }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cache, done, diagLos.join(',')])
  const offlineShort = !online && !!diagStock && diagStock.have < 3
  const minutes = examLang === 'en' && nonNative ? SYLLABUS.exam.minutesNonNative : SYLLABUS.exam.minutes

  const start = (mode: StartMode, focusLos?: string[], sampleSet?: string) => {
    if (run) setPending({ mode, focusLos, sampleSet })
    else void begin(mode, focusLos, sampleSet)
  }
  const begin = async (mode: StartMode, focusLos?: string[], sampleSet?: string) => {
    if (!userId) return
    setBusy(mode + (focusLos ? 'focus' : '') + (sampleSet ?? ''))
    setErr(null)
    let notes: string[] = []
    let questions = questionsList
    try {
      // Chẩn đoán trung thực chỉ dùng câu chưa làm: thiếu thì AI tạo thêm (như desktop prepareDiagnostic).
      // Mất mạng: không gọi AI, bắt đầu bằng câu chưa làm có sẵn trong ngân hàng (PLAN UX 2.6)
      if (mode === 'diagnostic') {
        const focus = (focusLos?.length ? focusLos : weakLos(done)).filter((lo) => LO_BY_ID.has(lo)).slice(0, 8)
        if (focus.length && !online) focusLos = focus
        else if (focus.length) {
          setBusyText('Đang kiểm tra câu mới cho các LO…')
          const prep = await prepareDiagnostic(
            ask,
            { focusLos: focus, versions: bankVersions(useApp.getState().cache, privateData()), done },
            now,
            newRowKey,
            uuid,
          )
          applyWrites(prep.writes)
          notes = [...prep.notes, ...(prep.aiError ? [aiErrorText(prep.aiError)] : [])]
          questions = questionsFromCache(useApp.getState().cache, privateData())
          focusLos = focus
        }
      }
      const a = await startAttempt({
        mode,
        nonNative,
        size: focusLos ? Math.min(prefs.size, 10) : prefs.size,
        attempts,
        questions,
        now: new Date(),
        uuid: () => crypto.randomUUID(),
        instant: prefs.instant,
        focusLos,
        lang: examLang,
        sampleSet,
        ...(examLang === 'vi' ? { examLang: 'vi' as const } : {}),
      })
      saveRun(userId, { ...a, resumedAt: new Date().toISOString() })
      navigate('/istqb/exam')
    } catch (e) {
      const offlineUnseen = !online && e instanceof StartError && e.code === 'no_unseen'
      setErr(
        offlineUnseen
          ? `${unseenLeftText(diagStock?.have ?? 0)}.`
          : [e instanceof StartError ? e.message : 'Không dựng được đề. Thử lại.', ...notes].join(' '),
      )
    } finally {
      setBusy(null)
      setBusyText(null)
    }
  }

  return (
    <div className="space-y-3">
      {run && (
        <Card tone="accent">
          <div className="flex items-start gap-3">
            <PlayCircle className="mt-0.5 size-6 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <div className="text-body font-semibold">{runText.title}</div>
              <div className="text-caption text-muted">{run.config.title}</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDiscard(true)}>
              {exitText.discard}
            </Button>
            <Button variant="primary" onClick={() => navigate('/istqb/exam')}>
              Làm tiếp
            </Button>
          </div>
        </Card>
      )}

      {focusLo && (
        <ModeCard
          primary={focusPrimary}
          icon={<Target className="size-5" />}
          title={`Luyện riêng ${focusLo}`}
          body="Bài luyện thích ứng chỉ gồm câu của mục tiêu học (LO) này, ưu tiên câu chưa gặp."
        >
          <Button
            variant={focusPrimary ? 'primary' : 'secondary'}
            className="w-full"
            loading={busy === 'adaptivefocus'}
            onClick={() => start('adaptive', [focusLo])}
          >
            Luyện {focusLo}
          </Button>
        </ModeCard>
      )}

      {diagLos.length > 0 && (
        <ModeCard
          primary={focusPrimary}
          icon={<Stethoscope className="size-5" />}
          title={fromResult ? RESULT_TEXT.retryWrongLos : 'Chẩn đoán các LO đã chọn'}
          body={`${diagLos.join(', ')} – chỉ dùng câu bạn chưa từng làm. ${
            online
              ? 'Thiếu câu mới thì AI tạo thêm (qua kiểm tra chất lượng) trước khi bắt đầu.'
              : 'Đang ngoại tuyến: chỉ dùng câu mới có sẵn trên máy.'
          }`}
        >
          {!online && diagStock && diagStock.have < diagStock.need && (
            <p className="text-caption text-muted" data-testid="istqb-diag-unseen">
              {unseenLeftText(diagStock.have)}.
            </p>
          )}
          <Button
            variant={focusPrimary ? 'primary' : 'secondary'}
            className="w-full"
            loading={busy === 'diagnosticfocus'}
            disabled={!!busy || offlineShort}
            onClick={() => start('diagnostic', diagLos)}
            data-testid="istqb-start-diag"
          >
            {fromResult ? 'Bắt đầu luyện lại' : 'Bắt đầu chẩn đoán'}
          </Button>
          {busy === 'diagnosticfocus' && busyText && <p className="text-caption text-accent">{busyText}</p>}
        </ModeCard>
      )}

      {err && <Notice tone="danger">{err}</Notice>}

      <ModeCard
        primary={standardPrimary}
        icon={<ClipboardList className="size-5" />}
        title="Đề thi thử chuẩn"
        body={`40 câu theo đúng phân bổ chương và cấp K của ISTQB, ${examLang === 'vi' ? 'toàn bộ bằng tiếng Việt' : 'nguyên bản tiếng Anh'}, ${minutes} phút, đạt từ ${SYLLABUS.exam.passScore}/40. Ưu tiên câu bạn chưa gặp. Dùng để đo mức sẵn sàng.`}
      >
        <Button
          variant={standardPrimary ? 'primary' : 'secondary'}
          className="w-full"
          loading={busy === 'standard'}
          onClick={() => start('standard')}
          data-testid="istqb-start-standard"
        >
          Thi thử 40 câu
        </Button>
      </ModeCard>

      <ModeCard
        icon={<Target className="size-5" />}
        title="Luyện thích ứng"
        body="Dồn vào LO yếu, LO chưa làm hoặc lâu chưa luyện, cấp K bạn hay sai. Điểm không dùng để dự đoán kết quả thi."
      >
        <Segmented
          value={String(prefs.size)}
          options={[10, 20, 30, 40].map((n) => ({ value: String(n), label: `${n} câu` }))}
          onChange={(v) => update({ size: Number(v) })}
        />
        <Toggle
          checked={prefs.instant}
          onChange={(v) => update({ instant: v })}
          label="Xem đáp án ngay sau mỗi câu"
          hint="Áp dụng cho luyện thích ứng và chẩn đoán. Đề chuẩn luôn chấm khi nộp như thi thật."
        />
        <Button
          className="w-full"
          loading={busy === 'adaptive'}
          onClick={() => start('adaptive')}
          data-testid="istqb-start-adaptive"
        >
          Luyện {prefs.size} câu
        </Button>
      </ModeCard>

      <ModeCard
        icon={<Stethoscope className="size-5" />}
        title="Chẩn đoán điểm yếu"
        body="Chỉ dùng câu bạn chưa từng làm, cho các LO yếu nhất – kiểm chứng bạn đã thật sự hiểu hay chỉ nhớ câu."
      >
        <Button
          className="w-full"
          loading={busy === 'diagnostic'}
          disabled={done.length === 0}
          onClick={() => start('diagnostic')}
        >
          Làm bài chẩn đoán
        </Button>
        {busy === 'diagnostic' && busyText && <p className="text-caption text-accent">{busyText}</p>}
        {done.length === 0 && <p className="text-caption text-muted">Cần nộp ít nhất một bài trước.</p>}
      </ModeCard>

      <ModeCard
        icon={<FileText className="size-5" />}
        title="Đề mẫu chính thức ISTQB"
        body={
          sampleSets.length
            ? 'Đề mẫu chính thức đã nhập trên máy tính, đồng bộ qua tài khoản của bạn. Làm như thi thật, chấm khi nộp.'
            : 'Chưa có đề mẫu nào trên tài khoản. Đề mẫu nhập trên máy tính sẽ tự đồng bộ sang đây.'
        }
      >
        {sampleSets.map((s) => (
          <Button
            key={s.set}
            className="w-full"
            loading={busy === 'sample' + s.set}
            onClick={() => start('sample', undefined, s.set)}
            data-testid={`istqb-start-sample-${s.set}`}
          >
            Đề mẫu {s.set}
            {s.vi ? ' (tiếng Việt)' : ''} · {s.count} câu
          </Button>
        ))}
      </ModeCard>

      {/* Ngân hàng câu hỏi nằm dưới tab Luyện thi (PLAN UX Q3, 3.6) */}
      <ListCard data-testid="istqb-practice-bank">
        <RowLink
          to="/istqb/bank"
          right={
            <span className="shrink-0 text-caption text-muted">
              {questions.filter((q) => q.status === 'approved' && !q.official).length} câu đã duyệt
            </span>
          }
        >
          <span className="flex items-center gap-3">
            <Database className="size-5 shrink-0 text-accent" />
            <span className="font-semibold">{NAMES.istqb.bank.vi}</span>
          </span>
        </RowLink>
      </ListCard>

      <Card padding="rows">
        <ExamLangPicker
          value={examLang}
          onChange={(v) => setAcct({ istqbLang: v })}
          extraTime={nonNative}
          onExtraTime={(v) => {
            update({ nonNative: v })
            setAcct({ nonNative: v })
          }}
          minutes={SYLLABUS.exam.minutes}
          minutesNonNative={SYLLABUS.exam.minutesNonNative}
        />
      </Card>

      <ConfirmDialog
        open={confirmDiscard}
        title={exitText.discardTitle}
        body={exitText.discardMessage}
        cancelLabel={exitText.continue}
        confirmLabel={exitText.discardConfirm}
        danger
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          if (userId) clearRun(userId)
          setRun(null)
          setConfirmDiscard(false)
        }}
      />

      <Sheet open={!!pending} onClose={() => setPending(null)} title={runText.title}>
        <div className="space-y-3" data-testid="istqb-running-prompt">
          <p className="text-muted">{runText.message}</p>
          <div className="grid gap-2">
            <Button variant="primary" size="lg" autoFocus onClick={() => navigate('/istqb/exam')}>
              {runText.resume}
            </Button>
            <Button
              variant="danger"
              className="h-auto min-h-11 whitespace-normal py-2"
              onClick={() => {
                const p = pending
                if (userId) clearRun(userId)
                setRun(null)
                setPending(null)
                if (p) void begin(p.mode, p.focusLos, p.sampleSet)
              }}
              data-testid="istqb-running-replace"
            >
              {runText.replace}
            </Button>
          </div>
        </div>
      </Sheet>
    </div>
  )
}
