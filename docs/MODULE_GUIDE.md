# Hướng dẫn viết module – B&T English (kiến trúc v2)

Tài liệu này là "hợp đồng" chung cho mọi module. Code và comment viết bằng tiếng Anh; nhãn giao diện luôn có cả tiếng Anh và tiếng Việt.

## 1. Cấu trúc một module

Lấy ví dụ module `listening`:

```
src/modules/listening/
  contract.ts        IPC channel của module, tên dạng 'listening:*'. Input là zod schema, output là type.
  types.ts           (tùy chọn) type output dùng chung giữa main và renderer. Chỉ chứa type thuần.
  main/index.ts      export const listeningMain: ModuleMain = { id, migrations?, register(router, kernel) }
  main/service.ts    nghiệp vụ, không import Electron; test được bằng Vitest
  main/prompts.ts    prompt AI (jsonPrompt / textPrompt), bắt buộc có hàm mock
  renderer/index.tsx export const listeningRenderer: ModuleRenderer = { id, routes, nav }
  renderer/pages/*   trang React, nạp lười bằng React.lazy
  renderer/components/*
```

- **Đăng ký:** đã có sẵn trong `src/modules/contract.ts`, `registry.main.ts` và `registry.renderer.tsx`. Không cần sửa các file này.
- **Khai báo channel:**

  ```ts
  'listening:list': channel<TrackSummary[]>()(z.object({ cefr: CefrSchema.optional() }).optional())
  ```

  Không có input thì dùng `NoInput`.

- **Đăng ký handler:**

  ```ts
  router.handle('listening:list', (input) => service.list(input))
  ```

  Input đã được validate, kiểu được suy ra tự động. Muốn trả lỗi cho người dùng thì `throw new UserError(code, messageVi)` (import từ `src/main/ipc/router`).

- **Bảng riêng:** chỉ tạo khi bảng sẵn có không đủ. Khai báo qua `migrations: [{ version: 1, name, sql }]` và đặt tên bảng bắt đầu bằng `<module>_`.
- **Đồng bộ nhiều máy:** bảng riêng mặc định không được đồng bộ. Muốn đồng bộ thì thêm một dòng vào `SYNC_TABLES` (`src/main/kernel/cloud/syncTables.ts`), trigger sẽ được tự cài lúc chạy. Quy tắc khóa xem mục "Hợp đồng dữ liệu đồng bộ" trong `docs/ONLINE_PLAN.md`. Không đồng bộ dữ liệu bí mật, cache hay dữ liệu tính lại được.

## 2. Kernel API (main) – `kernel: Kernel`

| Thành phần                                           | Dùng để                                                                                                                                                                                                                                             |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kernel.content`                                     | Nội dung gốc đã validate: `reading()`, `listening()`, `grammar()`, `writingPrompts()`, `speakingPrompts()`, `stories()`, `assessment()`, `dictionary()`, `lookup(word)`                                                                             |
| `kernel.learner`                                     | Hồ sơ và trình độ: `profile()`, `skillLevels()`, `setSkillLevel()`, `addSkillProgress(skill, delta)`, `overallCefr()`, `recordMistake({category, pattern, example, correction})`, `mistakes()`, `summary()`                                         |
| `kernel.progress.record(event)`                      | **Cách duy nhất** để cộng XP, tính quest, achievement, streak và thống kê. `event` gồm `{ type: ActivityType, module, skill, minutes, score (0..1), ref, title, speakingSeconds }`. Trả về `Reward`; UI tự hiện hiệu ứng nhận thưởng qua push event |
| `kernel.vocab`                                       | Kho từ chung: `save({...sourceModule})`, `findByWord`, `lookup`                                                                                                                                                                                     |
| `kernel.ai`                                          | `isAvailable()` và `run(prompt, input, { level? })`, trả `{ data, provider, model }`. Lỗi là `AiError`, router tự đổi thành thông báo tiếng Việt kèm nút mở Cài đặt AI. Ngoài ra có `transcribe(...)`                                               |
| `kernel.db`                                          | SQLite: `all`, `get`, `value`, `run`, `transaction(fn)` (fn phải đồng bộ)                                                                                                                                                                           |
| `kernel.settings`                                    | `get()`, `getFlag()`, `setFlag()`                                                                                                                                                                                                                   |
| `kernel.cloud`, `kernel.sync`, `kernel.cloudBackups` | Tài khoản online tùy chọn (Supabase): `cloud.isSignedIn()`, `cloud.rpc/json/invoke`; `sync.syncNow()`, `sync.status()`; `cloudBackups.create/list`                                                                                                  |
| `kernel.now()`                                       | Thời gian hiện tại (dùng hàm này thay vì `new Date()` để test được)                                                                                                                                                                                 |
| `kernel.log`                                         | `info`, `warn`, `error`. Không bao giờ log nội dung API key                                                                                                                                                                                         |

Bảng sẵn có trong `src/main/db/migrations/v1_initial.ts`:

- `listening_history`, `speaking_sessions`, `reading_history`, `reading_highlights`, `writing_submissions`
- `stories`, `story_progress`
- `tutor_conversations`, `tutor_messages`
- `lessons`, `lesson_attempts` (lưu điểm và tiến độ cho grammar, pronunciation…)
- `roadmaps`, `roadmap_weeks`, `assessments`, `assessment_answers`
- `generated_content`: chỉ nhận `kind` là `reading`, `listening` hoặc `lesson`

**ActivityType tương ứng:**

| Module    | ActivityType                                        |
| --------- | --------------------------------------------------- |
| listening | `listening_done`                                    |
| speaking  | `speaking_done` (kèm `speakingSeconds`)             |
| reading   | `reading_done`                                      |
| writing   | `writing_submitted`                                 |
| grammar   | `grammar_done`                                      |
| cinema    | `cinema_scene`; `story_completed` khi kết thúc phim |
| tutor     | `tutor_message`                                     |
| journey   | `lesson_completed`, `assessment_done`               |

Sau mỗi hoạt động có kết quả, gọi `kernel.learner.addSkillProgress(skill, delta)` với `delta` từ 0.5 đến 3 tùy chất lượng.

## 3. Prompt AI

```ts
export const feedbackPrompt = jsonPrompt<Input, Output>({
  id: 'writing.feedback', version: 1, skill: 'writing', schema: OutputSchema,
  build: (input, ctx) => ({ system: [..., ctx.learnerLine, ctx.constraints, ctx.languageInstruction, JSON_ONLY].join('\n'), messages: [...] }),
  check: (input, out) => (leaksAnswer(out.question, input.answer) ? 'The question reveals the answer' : null),
  mock: (input, ctx) => ({ ...output hợp lệ, cố định... }),
})
```

- **`ctx`** cung cấp:
  - `level`: CEFR của kỹ năng tương ứng;
  - `constraints`: giới hạn ngôn ngữ theo cấp;
  - `languageInstruction`: ngôn ngữ dùng để giải thích (en / vi / mixed);
  - `learnerLine`: tóm tắt người học;
  - `learner.mistakes`: các lỗi hay lặp lại;
  - `tutorStyle`.
- **`mock`** bắt buộc. Kết quả phải hợp lệ với schema và cố định (deterministic). Khi chạy E2E (`LQ_E2E=1`), mọi lệnh gọi AI trả về mock.
- **Không có AI key** thì module vẫn phải dùng được: dùng nội dung gốc, chấm offline bằng heuristic (`@core/text`), và hiển thị rõ tính năng nào cần AI.
- **Nhãn kết quả:** điểm do AI chấm phải gắn `<AiBadge />` ("AI ước lượng"). Điểm heuristic ghi "ước lượng thô".
- **Prompt chuyển từ repo MIT** (Sprigo, VocabReader…): dòng đầu file ghi `// Derived from <repo>@<commit> (MIT, © <author>)`. Babblr, ThirtyTutors và EchoType chỉ được lấy ý tưởng, không chép văn bản.

## 4. Renderer

- **Gọi API:**
  - `api('listening:list', input)` có kiểu đầy đủ;
  - `useApi(channel, input, deps)` trả `{ data, error, loading, reload, setData }`;
  - `useAction(fn)` trả `{ run, pending, error }`.
- **Song ngữ:**
  - `const L = useL()` rồi `L('Start', 'Bắt đầu')`;
  - `useTx()` cho object `{ en, vi }`;
  - `useFormat()` cho số và ngày.
- **UI:** `@/components/ui` gồm:
  - nút và thẻ: `Button`, `IconButton`, `StretchedButton` (nút tiêu đề phủ cả thẻ bấm được, nút phụ nằm trên), `Card` (prop `padding`, `tone`, `as`), `ChoiceCard`, `Panel`, `Callout`;
  - đầu trang và bố cục: `PageHeader` (`back`, `meta`, `size`), `BackLink`, `Section`;
  - tab và lọc: `TabList` (tab gạch chân), `SegmentedControl`, `FilterChips`, `FilterBar` (hàng lọc không rớt ô lẻ), `Tabs`;
  - số liệu: `StatTile`, `Meter`, `ScoreRing`, `ProgressBar`, `ProgressRing`, `Badge`, `CefrBadge`;
  - biểu đồ: `ChartText`, `ChartYAxis`, `ChartXLabels`, `useElementWidth`, `chartColor` (toán trục chung ở `src/shared/chartAxis.ts`, màu `--chart-1…8`);
  - trạng thái: `Spinner`, `Skeleton`, `LoadingBlock`, `EmptyState` (luôn có bước tiếp), `ErrorState` (có Thử lại; `compact` trong thẻ), `NotFoundState`, `OfflineNote`, `NetLabel`, `useNet`;
  - nhập liệu: `Input`, `TimeInput`, `DateInput`, `Textarea`, `Select`, `Field`, `Toggle`, `CharCount`;
  - hộp thoại: `Modal`, `ConfirmDialog`, `useEscapeLayer`, `Kbd`;
  - Cài đặt: `SettingsCard`, `SettingRow` (mẫu Windows Settings);
  - `cx` (gộp class, lớp sau thắng lớp trước cùng nhóm).
- **Thành phần học tập:** `@/components/learning` gồm:
  - `SpeakButton`, `SpeakChip`, `AiBadge`;
  - `SaveWordButton`;
  - `InteractiveText` (bấm vào từ để tra và lưu), `WordPopover`;
  - `FavoriteButton`, `RecordButton`, `PlayRecordingButton`, `QuizQuestion`;
  - `NextStepCard`, `pickNextStep`, `StatStrip` (khối Việc tiếp theo và dải số liệu, PLAN UX 2.2);
  - `FocusLayout` (`layout: 'focus'`, `fill`), `FocusExitDialog`, `ExamKit` (`ExamHeader`, `ExamTimer`, `QuestionNavigator`, `OptionList`, `ExamNavBar`, `ExamSubmitSummary`, `ReviewNavigator`, `ReadSizePicker`, `useExamKeys`) – chế độ tập trung và màn làm bài (ISTQB, OCP, IELTS), PLAN UX 2.1, 2.5, 5.2, 5.6;
  - `ReadingLayout` (mục lục, thanh tiến độ đọc, "Đọc tiếp"), `SplitPane` (hai cột kéo vạch chia, tỉ lệ lưu ở localStorage);
  - `LibraryHeader`, `ContinueCard`, `LibraryCard`, `FirstStudyButton` (thư viện kỹ năng: thẻ đầu trong màn đầu, PLAN UX 4.5).
- **Bản điện thoại** (`web/src/components/`): `ui.tsx` (`Button`, `LinkButton` – liên kết trông như nút, không bọc `<Link>` quanh `<Button>`; `Card`, `ListCard`, `RowLink`, `SectionTitle`, `IconButton` 44px bắt buộc `aria-label`, `Segmented`, `SubTabs`, `SubTabLinks`, `HScroll`, `Chip`, `Stat`, `Sheet` (tay nắm, vuốt để đóng, prop `footer` dính đáy), `ActionBar` (thanh đáy duy nhất), `Banner`, `Notice`, `NeedsNetworkNotice`, `Empty`, `ErrorState`, `NotFoundState`, `LoadingState`, `ConfirmDialog`, `Toggle`, `BarChart`), `NextStep.tsx` (`NextStepCard`, `StatStrip`), `Library.tsx`, `Focus.tsx` (`FocusLayout`, `ExitDialog`), `Reading.tsx` (`ReadingLayout`), `FilterBar.tsx`, `ExamKit/` (`ExamHeader`, `ExamBar`, `OptionList`, `QuestionNavigator`, `SubmitSheet`, `ReviewGrid`), `chart.tsx`, `Page.tsx` (`usePageTitle`, `useActionSlot`). Cùng tên, cùng hành vi với bản máy tính khi có thể; cuộn về đầu bằng `scrollMainToTop()` (`web/src/lib/scroll.ts`), không dùng `window.scrollTo`.
- **Âm thanh:** `@/lib/audio` gồm:
  - `speak(text, { accent, rate, gender })` và `speakSequence(lines)`;
  - `stopSpeaking()`;
  - `useRecorder()`;
  - `transcribe(recording, hint)`;
  - `analysePauses()`.
- **Store:** `@/lib/store` cung cấp:
  - `useApp(s => s.profile | settings | game | dueCards)`;
  - `useApp.getState().toast({...})`;
  - `refreshGame()`.
- **Route:**
  - Router dạng hash (`useNavigate`, `useParams`, `useSearchParams`).
  - Mỗi trang có `data-testid="page-<module>"` ở phần tử gốc. Nút quan trọng có `data-testid` rõ nghĩa.
- **Thiết kế:**
  - Fluent 2 phẳng, sáng và tối đều làm thật. Giá trị cụ thể ở `docs/ux-upgrade/PLAN.md` mục 3 và 4.
  - Chỉ dùng token trong hai file `src/renderer/src/styles.css` và `web/src/styles.css` (`bg-surface`, `text-muted`, `border-line`, `text-accent`…). Không hard-code màu, trừ hình minh họa.
  - Màu nhấn từng chế độ lấy từ một nguồn: `src/shared/modeAccents.ts` (tạo ở việc 1.1; trước đó là `modeHome.look`).
  - Bo góc hai vai trò: `rounded-control` (4px) cho nút, ô nhập, chip vuông; `rounded-card` (8px) cho thẻ, hộp thoại, sheet; `rounded-full` chỉ cho avatar, chấm, chip viên thuốc, nút tròn. Từ GĐ6 `@theme` đặt `--radius-*: initial` nên `rounded-xl`, `rounded-2xl`… không còn tác dụng.
  - Cỡ chữ theo thang đặt tên theo vai trò: `text-caption` (12px), `text-footnote`, `text-body`, `text-body-lg`, `text-body-read` (máy tính, chữ đọc), `text-subtitle`, `text-title`, `text-display`; điện thoại thêm `text-tab` (chỉ nhãn thanh tab). Từ GĐ6 `@theme` đặt `--text-*: initial` nên `text-sm`, `text-lg`… không còn tác dụng; không dùng cỡ tùy ý như `text-[11px]`. Điện thoại chữ thân 15px.
  - Mã màu hex chỉ ở hai file token và danh sách cho phép (`scripts/ui_allowlist.json`, mỗi mục có lý do). Chữ trên nền màu nhấn dùng `text-accent-ink`, chữ trên ảnh/video dùng lớp `.on-media`.
  - Hàng rào chỉ cho giảm: `npm run ui:metrics -- --check` báo lỗi khi một số đếm (hex, cỡ chữ, bo góc cũ, thanh đáy, kính mờ, Card ghi đè, nút/thẻ tự dựng…) vượt `scripts/ui_metrics_baseline.json`, và khi một số trong bảng chặn cứng khác 0. Nút hay thẻ tự dựng mới phải dùng component chung, hoặc thêm mục danh sách cho phép kèm lý do.
  - Thẻ bấm được có nút bên trong dùng `StretchedButton` (một điểm dừng Tab, không lồng nút trong nút); không cho thẻ nhô lên khi rê chuột.
  - Bàn phím: nút "Bỏ qua tới nội dung" là điểm dừng Tab đầu tiên; nút biểu tượng nào cũng có tên truy cập (`routes.spec.ts` và `tests/phone/a11y-names.spec.ts` quét).
  - Không gradient, kính mờ (`backdrop-blur`) hay glow; bóng chỉ `--shadow` và `--shadow-flyout`.
  - Dùng component chung (`@/components/ui`, kit của module) trước; thiếu biến thể thì thêm vào component chung, không tự dựng trong màn. Đầu trang dùng `PageHeader`.
  - Mỗi màn đúng một nút chính; các hành động khác là nút phụ hoặc liên kết.
  - **Việc tiếp theo và luật một nút chính** (PLAN UX 2.2, cả hai nền tảng):
    - mỗi màn một nút `primary`; trang chủ mỗi chế độ đặt nút đó trong `NextStepCard` (máy tính: `@/components/learning`; điện thoại: `web/src/components/NextStep.tsx`), ngay dưới đầu trang;
    - `NextStepCard` nói một câu việc gì, vì sao, mất bao lâu; một nút chính; tối đa hai gợi ý phụ dạng liên kết;
    - thứ tự ưu tiên của việc (`pickNextStep`): bài dở ("Làm tiếp") → việc của kế hoạch hôm nay → thiết lập (thiết lập là dải gọn với nút phụ, không giành nút chính). Có bài dở thì chính thẻ này hiện "Làm tiếp", không có thẻ "Làm tiếp" riêng;
    - nút "Tạo … bằng AI" luôn là nút phụ, kể cả khi trang chưa có nội dung;
    - ở 1024×680 (máy tính) và 390×844 (điện thoại) việc chính nằm trong màn đầu, không cần cuộn;
    - số liệu dùng `StatStrip` (một dòng 3–4 con số) đặt sau việc cần làm, không dùng lưới ô số ở trang làm việc; số chi tiết để ở trang Phân tích hoặc Thống kê;
    - luật chọn việc của từng chế độ là hàm thuần, có unit test; không đổi logic phân tích hay chọn câu. ISTQB: điện thoại dùng `istqbNextStep` trong `src/shared/nextStep.ts` (lời chung, kiểu `NextStepPlan`), máy tính dùng `src/modules/istqb/renderer/nextStep.ts` cùng lời; ánh xạ việc sang đường dẫn làm ở tầng giao diện.
  - Điện thoại: vùng bấm ít nhất 44px mỗi chiều, hành động chính ở nửa dưới màn.
  - Chuyển động nhẹ, chỉ để đáp lại thao tác (150–250ms), tôn trọng chế độ giảm chuyển động – cả phần chạy bằng JS (máy tính `MotionConfig skipAnimations` theo Windows hoặc Cài đặt; điện thoại theo `prefers-reduced-motion`): không chuyển trang, không pháo giấy, cuộn nhảy thẳng. Hộp chúc mừng che màn chỉ cho lên cấp và thành tích; nhiệm vụ xong chỉ hiện toast.
  - Màn làm bài (thi, luyện, bài tập Java máy tính, IELTS) chạy ở chế độ tập trung: máy tính `layout: 'focus'` (ẩn thanh bên, thanh trên), điện thoại đầu trang mảnh và `ActionBar`; thoát luôn hỏi "Lưu và thoát / Hủy bài này".
  - Icon dùng `lucide-react`.
  - Luôn có trạng thái loading, empty và error, mỗi trạng thái nói người dùng làm gì tiếp.
- **Không cài thêm dependency.** Biểu đồ và minh họa tự vẽ bằng SVG.

**Phân chia route** (không dùng route của module khác):

| Module     | Route                                                |
| ---------- | ---------------------------------------------------- |
| journey    | `/`, `/onboarding`, `/journey/*`, `/assessment`      |
| listening  | `/listening`, `/listening/:id`                       |
| speaking   | `/speaking/*`                                        |
| reading    | `/reading`, `/reading/:id`                           |
| writing    | `/writing/*`                                         |
| grammar    | `/grammar`, `/grammar/:id`                           |
| cinema     | `/cinema`, `/cinema/:id`                             |
| tutor      | `/tutor`, `/tutor/:id`                               |
| vocabulary | `/vocabulary`, `/vocabulary/review`, `/vocabulary/*` |
| game       | `/game`, `/stats`                                    |

**Route mà tìm kiếm toàn cục và quest sẽ mở:**

- `/reading/:id`, `/listening/:id`, `/cinema/:id`, `/grammar/:id`;
- `/writing?prompt=<id>`, `/speaking?prompt=<id>`;
- `/vocabulary?word=<id>`, `/vocabulary?lookup=<word>`, `/vocabulary/review`.

**Thứ tự menu (`nav.order`) của chế độ Tiếng Anh** (12 mục, PLAN UX 3.2; nhãn lấy từ `src/shared/names.ts` khi có):

| Nhóm       | Mục và thứ tự                                                          |
| ---------- | ---------------------------------------------------------------------- |
| `home`     | Hôm nay 0, Hành trình 1 (tab Hành trình · Giáo trình · Khóa video VOA) |
| `skills`   | Nghe 10, Nói 11, Đọc 12, Viết 13, Ngữ pháp 14, Thi thử IELTS 16        |
| `play`     | Từ vựng 20 (`badge: 'dueCards'`), Truyện tương tác 21, Gia sư AI 22    |
| `progress` | Tiến độ 30 (`/stats`, tab Tổng quan · Phiêu lưu · Huấn luyện AI)       |

ISTQB và Lập trình khai báo `mode` trong nav của module mình (ISTQB nhóm Hôm nay / Học / Luyện / Tiến độ, Ctrl+1–8 theo thứ tự này; Lập trình: Hôm nay, Chứng chỉ OCP). Trang đầu của cả ba chế độ tên "Hôm nay".

## 5. Kiểm thử

- **Test tích hợp:** `tests/integration/modules/<module>.test.ts`. Dùng `makeApp()` trong `tests/helpers/kernel.ts` để có router đầy đủ với AI mock, rồi gọi `await call('listening:list')`.
- **Test logic thuần:** `tests/unit/<module>-*.test.ts`.
- **Lệnh chạy:**
  - `npx vitest run tests/integration/modules/<module>.test.ts --reporter=default`
  - `npx tsc --noEmit -p tsconfig.node.json`
  - `npx tsc --noEmit -p tsconfig.web.json`

  Khi nhiều người làm song song, chỉ sửa lỗi nằm trong file của mình.

## 6. Quy tắc

- **Phạm vi sửa:** chỉ sửa file trong thư mục module của mình và file test của module. Cần đổi Kernel hoặc component dùng chung thì báo lại, không tự sửa.
- **Nội dung:** 100% tự viết. Không dùng phim, kịch bản hay audio có bản quyền.
- **Bảo mật:**
  - Không đọc hay ghi API key.
  - Không render HTML thô từ dữ liệu ngoài. Nếu bắt buộc, chỉ cho phép thẻ trong allowlist.
  - Không dùng `dangerouslySetInnerHTML` với nội dung AI.
- **Định dạng:** Prettier (không dấu chấm phẩy, nháy đơn, rộng 120), TypeScript strict, tên định danh tiếng Anh.
