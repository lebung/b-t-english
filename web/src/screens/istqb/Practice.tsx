// Chọn loại bài: đề thi thử chuẩn 40 câu, luyện thích ứng, chẩn đoán điểm yếu (như desktop)
import { ClipboardList, FileText, Languages, PlayCircle, Stethoscope, Target, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Card, Notice, Segmented, Sheet, Toggle } from '../../components/ui'
import { QUESTION_LANGS, type QuestionLang } from '@modules/istqb/shared/lang'
import { LO_BY_ID } from '@modules/istqb/main/content'
import { aiErrorText } from '../../lib/ai'
import { questionsFromCache, startAttempt, StartError, weakLos, type StartMode } from '../../lib/istqb'
import { bankVersions, prepareDiagnostic } from '../../lib/istqb-practice/bank'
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
    <Card className={primary ? 'border-accent/40' : undefined}>
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">{title}</h3>
          <p className="mt-0.5 text-sm text-muted">{body}</p>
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
  const update = (p: Partial<typeof prefs>) => {
    const next = { ...prefs, ...p }
    setPrefs(next)
    savePrefs(next)
  }
  const minutes = nonNative ? SYLLABUS.exam.minutesNonNative : SYLLABUS.exam.minutes

  const start = async (
    mode: StartMode,
    focusLos?: string[],
    lang: QuestionLang = acct.istqbLang,
    examLang?: 'vi',
  ) => {
    if (!userId || run) return
    setBusy(
      examLang ? 'standardvi' : mode + (focusLos ? 'focus' : '') + (lang === 'en' && acct.istqbLang !== 'en' ? 'en' : ''),
    )
    setErr(null)
    let notes: string[] = []
    let questions = questionsList
    try {
      // Chẩn đoán trung thực chỉ dùng câu chưa làm: thiếu thì AI tạo thêm (như desktop prepareDiagnostic)
      if (mode === 'diagnostic') {
        const focus = (focusLos?.length ? focusLos : weakLos(done)).filter((lo) => LO_BY_ID.has(lo)).slice(0, 8)
        if (focus.length) {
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
        lang,
        examLang,
      })
      saveRun(userId, { ...a, resumedAt: new Date().toISOString() })
      navigate('/istqb/exam')
    } catch (e) {
      setErr([e instanceof StartError ? e.message : 'Không dựng được đề. Thử lại.', ...notes].join(' '))
    } finally {
      setBusy(null)
      setBusyText(null)
    }
  }

  return (
    <div className="space-y-3">
      {run && (
        <Card className="border-accent/40 bg-accent/10">
          <div className="flex items-start gap-3">
            <PlayCircle className="mt-0.5 size-6 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">Bạn đang có bài chưa nộp</div>
              <div className="text-xs text-muted">{run.config.title}</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="ghost" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDiscard(true)}>
              Huỷ bài
            </Button>
            <Button variant="primary" onClick={() => navigate('/istqb/exam')}>
              Làm tiếp
            </Button>
          </div>
        </Card>
      )}

      {focusLo && !run && (
        <ModeCard
          primary
          icon={<Target className="size-5" />}
          title={`Luyện riêng ${focusLo}`}
          body="Bài luyện thích ứng chỉ gồm câu của Learning Objective này, ưu tiên câu chưa gặp."
        >
          <Button
            variant="primary"
            className="w-full"
            loading={busy === 'adaptivefocus'}
            onClick={() => void start('adaptive', [focusLo])}
          >
            Luyện {focusLo}
          </Button>
        </ModeCard>
      )}

      {diagLos.length > 0 && !run && (
        <ModeCard
          primary
          icon={<Stethoscope className="size-5" />}
          title="Chẩn đoán các LO đã chọn"
          body={`${diagLos.join(', ')} – chỉ dùng câu bạn chưa từng làm. Thiếu câu mới thì AI tạo thêm (qua kiểm tra chất lượng) trước khi bắt đầu.`}
        >
          <Button
            variant="primary"
            className="w-full"
            loading={busy === 'diagnosticfocus'}
            disabled={!!busy}
            onClick={() => void start('diagnostic', diagLos)}
            data-testid="istqb-start-diag"
          >
            Bắt đầu chẩn đoán
          </Button>
          {busy === 'diagnosticfocus' && busyText && <p className="text-xs text-accent">{busyText}</p>}
        </ModeCard>
      )}

      <Card className="py-1">
        <div className="py-3">
          <div className="text-[0.9375rem] font-medium">Ngôn ngữ đề</div>
          <p className="mb-2 text-xs text-muted">
            {QUESTION_LANGS.find((l) => l.value === acct.istqbLang)?.hint}. Đổi được ngay trong lúc làm bài.
          </p>
          <Segmented
            value={acct.istqbLang}
            options={QUESTION_LANGS.map((l) => ({ value: l.value, label: l.label }))}
            onChange={(v) => setAcct({ istqbLang: v })}
          />
        </div>
        <div className="border-t border-line" />
        <Toggle
          checked={nonNative}
          onChange={(v) => {
            update({ nonNative: v })
            setAcct({ nonNative: v })
          }}
          label="Thêm 25% thời gian"
          hint={`Bật nếu bạn sẽ thi bằng tiếng Anh (không phải tiếng mẹ đẻ): ${SYLLABUS.exam.minutesNonNative} phút. Thi bằng tiếng Việt thì chỉ có ${SYLLABUS.exam.minutes} phút.`}
        />
        <div className="border-t border-line" />
        <Toggle
          checked={prefs.instant}
          onChange={(v) => update({ instant: v })}
          label="Xem đáp án ngay sau mỗi câu"
          hint="Áp dụng cho luyện thích ứng và chẩn đoán. Đề chuẩn luôn chấm khi nộp như thi thật."
        />
      </Card>

      {err && <Notice tone="danger">{err}</Notice>}

      <ModeCard
        primary
        icon={<ClipboardList className="size-5" />}
        title="Đề thi thử chuẩn"
        body={`40 câu theo đúng phân bổ chương và cấp K của ISTQB, ${minutes} phút, đạt từ ${SYLLABUS.exam.passScore}/40. Ưu tiên câu bạn chưa gặp. Dùng để đo mức sẵn sàng.`}
      >
        <Button
          variant="primary"
          className="w-full"
          loading={busy === 'standard'}
          disabled={!!run}
          onClick={() => void start('standard')}
          data-testid="istqb-start-standard"
        >
          Thi thử 40 câu
        </Button>
        {acct.istqbLang !== 'en' && (
          <Button
            variant="ghost"
            className="w-full"
            loading={busy === 'standarden'}
            disabled={!!run}
            onClick={() => void start('standard', undefined, 'en')}
            data-testid="istqb-start-standard-en"
          >
            Thi như thật bằng tiếng Anh
          </Button>
        )}
      </ModeCard>

      <ModeCard
        icon={<Languages className="size-5" />}
        title="Đề thi thử tiếng Việt"
        body={`Như kỳ thi CTFL bản tiếng Việt: 40 câu cùng phân bổ đề chuẩn, chỉ hiện tiếng Việt (không xem được bản gốc), ${SYLLABUS.exam.minutes} phút, không cộng thêm giờ. Điểm tách riêng để so với thi bằng tiếng Anh.`}
      >
        <Button
          className="w-full"
          loading={busy === 'standardvi'}
          disabled={!!run}
          onClick={() => void start('standard', undefined, 'vi', 'vi')}
          data-testid="istqb-start-standard-vi"
        >
          Thi bằng tiếng Việt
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
        <Button
          className="w-full"
          loading={busy === 'adaptive'}
          disabled={!!run}
          onClick={() => void start('adaptive')}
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
          disabled={!!run || done.length === 0}
          onClick={() => void start('diagnostic')}
        >
          Làm bài chẩn đoán
        </Button>
        {busy === 'diagnostic' && busyText && <p className="text-xs text-accent">{busyText}</p>}
        {done.length === 0 && <p className="text-xs text-faint">Cần nộp ít nhất một bài trước.</p>}
      </ModeCard>

      <Card className="flex items-start gap-3 bg-surface-2 shadow-none">
        <FileText className="mt-0.5 size-5 shrink-0 text-faint" />
        <p className="text-xs text-muted">
          Đề mẫu chính thức ISTQB và câu nhập trên máy tính chỉ lưu trên máy đã nhập (không đồng bộ), nên chế độ "Đề
          mẫu" chỉ làm được trên máy tính. Câu bạn nhập trên điện thoại này được dùng trong bài luyện ở đây. Ngân hàng
          câu luyện: {questions.filter((q) => q.status === 'approved' && !q.official).length} câu đã duyệt.
        </p>
      </Card>

      <Sheet open={confirmDiscard} onClose={() => setConfirmDiscard(false)} title="Huỷ bài đang làm?">
        <p className="text-sm text-muted">Bài chưa nộp sẽ bị xoá và không tính vào kết quả.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmDiscard(false)}>Giữ lại</Button>
          <Button
            variant="danger"
            onClick={() => {
              if (userId) clearRun(userId)
              setRun(null)
              setConfirmDiscard(false)
            }}
          >
            Huỷ bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}
