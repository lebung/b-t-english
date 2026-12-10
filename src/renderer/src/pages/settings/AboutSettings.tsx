// Cập nhật app, chẩn đoán (phiên bản, đường dẫn, CSDL, nhà cung cấp, log) và ghi công
import { ChevronRight, Copy, FileText, FolderOpen, Info, RefreshCw, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { UpdateCard } from '../../components/shell/Updates'
import { Button, ErrorState, LoadingBlock, Modal, SettingRow, SettingsCard } from '../../components/ui'
import { useL } from '../../i18n'
import { api, toApiError, useApi } from '../../lib/api'
import { copyText } from '../../lib/clipboard'
import { useApp } from '../../lib/store'

// Tên tiếng Việt của các bảng đếm ở Chẩn đoán (màn hình không hiện tên bảng CSDL; báo cáo sao chép giữ tên gốc)
const TABLE_LABEL: Record<string, { en: string; vi: string }> = {
  vocabulary: { en: 'Words', vi: 'Từ vựng' },
  review_logs: { en: 'Card reviews', vi: 'Lượt ôn thẻ' },
  activity_log: { en: 'Activities', vi: 'Hoạt động' },
  xp_events: { en: 'XP events', vi: 'Lần nhận XP' },
  writing_submissions: { en: 'Writing tasks', vi: 'Bài viết' },
  speaking_sessions: { en: 'Speaking sessions', vi: 'Lượt luyện nói' },
  tutor_messages: { en: 'Tutor messages', vi: 'Tin nhắn gia sư' },
  story_progress: { en: 'Stories played', vi: 'Truyện đã chơi' },
}

// Trang About: cập nhật, chẩn đoán, ghi công
export function AboutSettings() {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const { data, error, loading, reload } = useApi('app:diagnostics', undefined)
  const [logs, setLogs] = useState<string | null>(null)

  if (loading && !data) return <LoadingBlock rows={4} />
  if (error || !data) return <ErrorState error={error ?? 'Error'} onRetry={reload} />

  const keyState = (p: { hasKey: boolean; model: string }) =>
    `${p.hasKey ? L('key set', 'đã có key') : L('no key', 'chưa có key')} · ${p.model}`
  // Hàng chính: điều người dùng cần biết; phần kỹ thuật thu gọn trong "Chi tiết kỹ thuật"
  const main: [string, string][] = [
    [L('Version', 'Phiên bản'), data.appVersion],
    [
      L('Internet', 'Internet'),
      data.online === null ? '?' : data.online ? L('online', 'đang kết nối') : L('offline', 'ngoại tuyến'),
    ],
    [
      L('Key encryption', 'Mã hóa key'),
      data.encryptionAvailable
        ? L('Windows DPAPI (on)', 'Windows DPAPI (đang bật)')
        : L('Unavailable', 'Không khả dụng'),
    ],
    ['Gemini', keyState(data.aiProviders.gemini)],
    ['OpenAI', keyState(data.aiProviders.openai)],
  ]
  const tech: [string, string][] = [
    ['Electron / Chromium / Node', `${data.electron} / ${data.chrome} / ${data.node}`],
    [L('Platform', 'Nền tảng'), data.platform],
    [L('Data folder', 'Thư mục dữ liệu'), data.userDataPath],
    [
      L('Database', 'Cơ sở dữ liệu'),
      `${data.dbPath} (${Math.round(data.dbSizeBytes / 1024)} KB, schema v${data.schemaVersion})`,
    ],
    [L('Log file', 'File nhật ký'), data.logPath],
  ]
  const report = [
    ...[...main, ...tech].map(([k, v]) => `${k}: ${v}`),
    ...Object.entries(data.tableCounts).map(([k, v]) => `${k}: ${v}`),
  ].join('\n')

  return (
    <div className="space-y-6" data-testid="diagnostics">
      <UpdateCard />
      <SettingsCard
        icon={<Stethoscope />}
        title={L('Diagnostics', 'Chẩn đoán')}
        desc={L(
          'Copy the report when you need to describe a problem. API keys are never included.',
          'Sao chép báo cáo khi cần mô tả một lỗi. Báo cáo không chứa API key.',
        )}
        actions={
          <>
            <Button size="sm" variant="ghost" icon={<RefreshCw className="size-4" />} onClick={reload}>
              {L('Refresh', 'Làm mới')}
            </Button>
            <Button
              size="sm"
              icon={<Copy className="size-4" />}
              onClick={async () =>
                (await copyText(report))
                  ? toast({ kind: 'success', title: L('Copied', 'Đã sao chép') })
                  : toast({ kind: 'error', title: L('Could not copy to the clipboard', 'Không sao chép được') })
              }
            >
              {L('Copy report', 'Sao chép báo cáo')}
            </Button>
          </>
        }
      >
        {main.map(([k, v]) => (
          <SettingRow key={k} title={k}>
            <span className="text-body text-muted">{v}</span>
          </SettingRow>
        ))}
        <SettingRow
          title={L('Your data on this PC', 'Dữ liệu trên máy này')}
          desc={Object.entries(data.tableCounts)
            .map(([k, v]) => `${L(TABLE_LABEL[k]?.en ?? k, TABLE_LABEL[k]?.vi ?? k)} ${v}`)
            .join(' · ')}
          testId="diagnostics-counts"
        />
        <details className="group border-t border-line pt-3" data-testid="diagnostics-tech">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-body font-medium text-muted hover:text-text">
            <ChevronRight className="size-4 transition-transform group-open:rotate-90" />
            {L('Technical details', 'Chi tiết kỹ thuật')}
          </summary>
          <dl className="mt-3 grid grid-cols-[180px_1fr] gap-x-4 gap-y-2 text-body">
            {tech.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="font-mono text-caption break-all">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex gap-2">
            <Button
              size="sm"
              icon={<FileText className="size-4" />}
              onClick={() =>
                api('app:logs')
                  .then(setLogs)
                  .catch((err) => toast({ kind: 'error', title: toApiError(err).message }))
              }
            >
              {L('View log', 'Xem nhật ký')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<FolderOpen className="size-4" />}
              onClick={() => api('app:openFolder', { which: 'data' }).catch(() => undefined)}
            >
              {L('Open data folder', 'Mở thư mục dữ liệu')}
            </Button>
          </div>
        </details>
      </SettingsCard>

      <SettingsCard
        icon={<Info />}
        title={`B&T English ${data.appVersion}`}
        desc={L(
          'All lessons, stories, dialogues and the dictionary are original content written for B&T English. Open-source parts are credited below.',
          'Toàn bộ bài học, truyện tương tác, hội thoại và từ điển là nội dung gốc viết riêng cho B&T English. Các phần mã nguồn mở được ghi công bên dưới.',
        )}
      >
        <ul className="space-y-1 text-body text-muted">
          <li>• Sprigo (MIT) — {L('course outline A1→C2', 'khung giáo trình A1→C2')}</li>
          <li>
            • Cadence (MIT) — {L('pronunciation path and phoneme alignment', 'lộ trình phát âm và căn chỉnh âm vị')}
          </li>
          <li>• ts-fsrs (MIT) — {L('spaced-repetition scheduling', 'thuật toán ôn tập ngắt quãng')}</li>
          <li>
            • VocabReader (MIT) — {L('ideas for contextual review prompts', 'ý tưởng prompt ôn từ theo ngữ cảnh')}
          </li>
        </ul>
        <p className="mt-2 text-caption text-muted">
          {L(
            'Full license texts: THIRD_PARTY_NOTICES.md in the installation folder.',
            'Toàn văn giấy phép: THIRD_PARTY_NOTICES.md trong thư mục cài đặt.',
          )}
        </p>
      </SettingsCard>

      <Modal open={logs !== null} onClose={() => setLogs(null)} title={L('Application log', 'Nhật ký ứng dụng')} wide>
        <pre className="max-h-[60vh] overflow-auto rounded-card bg-surface-2 p-3 font-mono text-caption leading-relaxed whitespace-pre-wrap text-muted">
          {logs || L('(empty)', '(trống)')}
        </pre>
      </Modal>
    </div>
  )
}
