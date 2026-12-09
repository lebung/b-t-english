## v-desktop — needs-changes
The desktop baselines reproduce exactly: under-12px text 548 on 26/73 pages, arbitrary sizes 71, raw <button> 140, rawCard 118, hex outside cinema 91. Both desktop P0s and more than 40 P1 code references are accurate at HEAD bfe9fcc and assigned to sensible tasks. The plan still needs changes before execution:
- It treats the Card className-override bug as phone-only. Desktop has the same bug: 48 overrides lose to the default p-5.
- Task 2.4 would quietly remove the bilingual comparison in result review, Bank and Reports. On desktop the exam already pins its language.
- Several GĐ0 measurements and criteria cannot be met, or would mislead:
  - the under-12px metric reads SVG user units and only scans #main-scroll;
  - the determinism criterion runs into main-process Math.random;
  - ~70 findings cite evidence folders that exist only in a temp dir;
  - promised coverage (loading/error, focus, EPUB, 3 onboarding steps) is not in 0.1;
  - "1024×680" is the outer minimum window, not the content size;
  - nothing wider than 1280 is captured.
- The hex and rawCard guardrails have no allowlist and can be gamed by a class reorder or the radius rename.
CONFIRMED:
- Desktop census reproduces byte-identically: raw <button> 140, rawCard 118, arbitrary text sizes 71, hex 390 total / 299 cinema / 91 outside cinema.
- Desktop under-12px baseline of 548 text nodes on 26/73 pages reproduces from the dark-1280 manifest (504 at 1024).
- Desktop renders 20 distinct font sizes, as stated in §0 and §2.3 #2.
- contrast.txt reproduces: light --faint 2.92-3.45:1; five badge pairs 4.29-4.50; control borders 1.19-1.57; white on #60cdff ≈1.8.
- Proposed §4.1 colours pass: --faint #6b6b6b 4.51-5.33; dark #a8a8a8 4.78; success 5.13; warning 4.90; danger 5.05; CEFR A1 5.06 / A2 5.13; ember 5.08 (on their stated backgrounds).
- P0 IELTS ChartView (fontSize 10 in a 640-unit viewBox; ticks max/5 with toFixed(1)) is accurate and correctly assigned to task 1.3.
- P0 course lesson (primary 'Đánh dấu đã học xong', static activity list in CourseLessonPage) is accurate and correctly assigned to task 4.1.
- More than 40 desktop P1 code references checked are accurate at HEAD bfe9fcc; working-tree diffs are EOL-only.
- All 269 findings map to a PLAN task; per-phase counts are 81/43/51/55/36/3.
- 81 desktop screens = 73 pages + 5 overlays + 3 narrow; 260 + 20 shots.
- The English sidebar is cut off at both 1024×680 and 1280×800.
- Ctrl+K search is English-only, and picking a result switches app mode silently (App.tsx L156-163).
- No horizontal overflow in any desktop screenshot.
- §2.2 strengths hold: no gradients, reduced motion respected (styles.css L242, MotionConfig), ISTQB exam keyboard keys with a hint, Windows-style Settings.
- On desktop the ISTQB +25% toggle defaults to on and exam language to 'vi'; 2.4's 'mặc định tắt' is a deliberate change consistent with p-istqb-06.
- The desktop exam already pins its language (ExamPage L247-249 fixedLang), so the Vietnamese exam shows no translation or original-text toggle.
- Referenced infra exists: @shared alias, nvm Node 20.20.0 path and .nvmrc, test-results/ in .gitignore, tests/e2e as Playwright testDir. ui:* scripts and tests/visual do not exist yet and are correctly marked as new.

## v-phone — needs-changes
The phone part of the plan is aimed the right way. Its §1 phone baselines reproduce, every phone P1 I rechecked (more than 35) is still true and in the right place, and every existing phone path it names exists. There are no phone-only P0s. d-en-home-01 is P0 on both platforms and is confirmed in code at web/src/screens/en/journey/Lesson.tsx:287-348.

GĐ0's phone tooling is under-specified in three ways:
- **Shared build folder.** As written, the harness would rebuild web/dist. That is the folder the other session's `vite preview` on port 5180 is serving, and the reference harness hard-codes that port.
- **Error state in every shot.** All phone shots come out in the "server unreachable" state, not the normal or offline state.
- **No phone e2e.** There is no browser e2e for the phone, yet the plan asks for phone e2e tests and for choosing answers by test id.

GĐ1's phone scope is also miscounted:
- **Card overrides.** The Card class-override bug is much wider than "77 chỗ p-0": 38 p-0 plus 28 p-3/p-3.5 padding overrides and 23 colour overrides are silently dropped today. The planned class-merge helper will suddenly apply all of them.
- **Bottom bars.** The ActionBar list names about a third of the 22 hand-made bottom bars, and no counter checks for them.

Finally, the main-scroll helper arrives in GĐ3, after GĐ2 has already rebuilt the ISTQB exam, which never scrolls back to the top on a new question. The other issues are minor accuracy and sequencing fixes.
CONFIRMED:
- PROMPT.md:84 is correct: the phone scroll container is <main> (App.tsx:409-412 overflow-y-auto; styles.css:78-82 html/body/#root height 100%), so window.scrollTo does nothing.
- Phone text <12px: 1,452 of 6,925 text elements on 71/72 screens, and phone controls <44px: 302/1,890. Both reproduce from AUDIT phone/manifest.json (72 dark-390 shots, harness pageStats definitions).
- ui_census phone counts match §1: arbitrary text sizes 182, raw <button> 193, raw cards 58, hex outside en/stories 15 (13 ChartView.tsx data colours + 2 App.tsx:162 theme-color).
- Hand-made phone bottom bars: 22 sites in about 20 files; backdrop-blur in 11 files ('14–20 bản, 11 kính mờ' holds).
- 1.7's diagnosis holds: main pb-8 makes sticky bottom bars float 32px above the tab bar; the -bottom-8/-top-3 hacks in code/Practice.tsx:161, voa/VoaLesson.tsx:241 and istqb/Exam.tsx:235 compensate for it.
- findings.json has 0 phone-only P0 and 42 phone P1. I rechecked 35+ P1 (p-cross-01..09, p-istqb-01..09, p-code-01..08, p-en-a-01..04, p-en-b-01..06, p-shell-core-01..06) against code and shots: all still true and correctly located.
- The phone side of cross-platform P0 d-en-home-01 holds in code: Lesson.tsx:287-348 has a static 'Hoạt động' list and a primary 'Đánh dấu đã học xong'.
- web/src/App.tsx TABS: the English bar already matches Q3's order (only 'Thống kê' becomes 'Tiến độ'); Code needs only the history→Tiến độ label change; ISTQB needs restructuring.
- Existing phone paths named in GĐ1–GĐ6 exist; ActionBar, IconButton, ListCard, FilterChips, HScroll, SubTabs, ErrorState, NextStepCard, ExamKit, lib/syncStatus.ts and scrollMainToTop are correctly marked new.
- The phone uses one blue accent for every mode. The planned ISTQB #A9A3FF/#4B40B8 and code #5BD6A0 match the desktop module colours; #086b41 is the planned contrast fix for #0B7A4B.
- All 17 phone design tokens have the same values as desktop in both themes.
- The pending-count mismatch is real: the header counts pending 'việc' (App.tsx:203-214), while Settings shows queue rows as 'dòng' (Settings.tsx:20,110).
- web/dist on the 5180 server is the 1.5.6 build. The only web change since is the version bump, so the audit's phone shots reflect current code.

## v-system — needs-changes
The §4 design system is mostly accurate and buildable. Every "current" colour in table 4.1 matches the real CSS, the proposed values reproduce the plan's WCAG numbers, and the role-named Tailwind 4 tokens are valid and clash with nothing. The --default-mono-font-family approach and the @shared import from web/ are confirmed. What will hurt the agents that run GĐ1 is the automated gates: the 1.8 token test contradicts the per-platform type scale (blocker), and the ui:metrics gate cannot pass inside GĐ1 (no allowlist, hex required in modeHome.look, the 11px tab-label exception has no token). Other important gaps: the scale ignores ~2,700 default Tailwind size usages, and the most-used radius (rounded-xl, 6px) has no role. Several "new" phone components already exist in web/src/lib/istqb-analysis/kit.tsx. The 16px body-lg rests on a desktop size setting that does not exist. max-w-3xl gives ~105 characters, not ~72. The selected phone Segmented fails 4.5:1 in ISTQB dark. The mode-home pattern can show two "Làm tiếp" calls to action. All fixes are text edits to PLAN §4/1.x and PROMPT B1/A§4. Notes: C:\Users\Admin\AppData\Local\Temp\claude\1602da34b508c728\c4ae2589-66ad-4540-9481-4113589584ab\scratchpad\review\v-system.md
CONFIRMED:
- Every 'current' value in table 4.1 matches the real CSS or module code (faint #8a8a8a/#9a9a9a, success #0f7b0f, warning #9d5d00, danger #c42b1c, cefr-a1 #0f7b0f, cefr-a2 #00727a, code light #0B7A4B, ember light #b6470a), and the AUDIT contrast.txt baseline agrees.
- Proposed values reproduce the table's numbers: faint light #6b6b6b 4.51–5.33; faint dark #a8a8a8 4.78 on surface-3; success 5.14, warning 4.91, danger 5.07, CEFR A1 5.06, A2 5.12, code #086b41 5.24, ember #a33f08 5.09 (each on its own tint over surface).
- --line-control (dark white 0.54 / light black 0.45) reaches at least 3:1 on all five surfaces (3.26–5.68); 36% disabled text is 2.5–3.3:1, which WCAG exempts, as the plan says.
- Mode accents ISTQB #A9A3FF/#4B40B8 and Code #5BD6A0/#086b41 pass 4.5:1 as text on every surface (min 5.08) and with accent-ink (9.37 / 7.71 / 11.57 / 6.58).
- Tailwind 4.3.4 supports --text-X--line-height/--letter-spacing/--font-weight sub-keys and @theme static.
- The role names caption…display, --radius-control/--radius-card and --line-control clash with no existing token or utility, and none is used in code yet.
- Preflight styles code/kbd/samp/pre through --default-mono-font-family, which defaults to --font-mono, so setting it separately keeps --font-mono (Segoe UI) for IPA. Kbd and the tutor's RichText use an explicit font-mono class and are unaffected.
- Desktop and phone compile separate @theme blocks, so separate body sizes (14/20 vs 15/22) are technically feasible.
- web/ has the @shared alias (web/vite.config.ts:17; web/tsconfig.json paths over base baseUrl '.'), its typecheck includes ../src/shared/**, it already imports @shared/markdown and @shared/resetScope, and vitest aliases @shared. src/shared/names.ts is feasible as pure data.
- The phone font-size option works by setting html font-size (web/src/App.tsx:331-333), so rem tokens follow it on the phone.
- Radius duplicates claim is correct (md=lg=4px, 2xl=3xl=8px); PageHeader uses text-3xl (30px); desktop IconButton is 36px (size-9); the phone header title is 17px semibold.
- All other components the plan calls existing are at the cited places (desktop ui/index.tsx: Button, IconButton, Card, PageHeader, Tabs, StatTile, Select, DateInput, Modal, ConfirmDialog, EmptyState, ErrorState; phone ui.tsx: Button, Card, Segmented, Stat, Notice, Sheet, Empty; Callout/Panel/Meter/ScoreRing in the desktop ISTQB kit).
- Every component is built in a phase before its first use: ChartAxis, FilterBar, SegmentedControl, SubTabs and ActionBar in GĐ1; NextStepCard, StatStrip, ExamKit and ReadingLayout in GĐ2, ahead of GĐ4–5; LibraryHeader and ContinueCard first within GĐ4.
- All paths cited in PLAN §4 and PROMPT A exist or are clearly new. Also verified: nvm v20.20.0 and .nvmrc, APP_VERSION in web/src/store.ts, 2× MARKETING_VERSION, ios_publish.py --copy with LQ_CLOUD_CONFIG, the cloud.url/anonKey keys, launchApp(), the lebung remote, and that MODULE_GUIDE §4 contains the three outdated phrases 0.6 removes.

## c-feasibility — needs-changes
At the component level the plan is well sequenced, and its census, contrast and finding baselines reproduce exactly. As written, though, an agent cannot execute it phase by phase without guessing or causing harm, for three reasons. (1) GĐ0 never says how the phone build is made or served. The obvious route (`npm run web:build`) overwrites web/dist, which another session's `vite preview` on port 5180 serves to the user's iPhone. Skipping the build means every phone shot comes from a stale build. (2) 3.1 tells the agent to translate "Review 12 due words" at its source. That string decides how the daily plan is sorted, routed and marked done on both platforms, so translating it breaks those features silently. (3) The visual-review rules require opening every changed screen at every size after each slice and each checkpoint. That is about 650 screens and 900+ PNGs per full capture, far more than an agent can read.

Measurement is also weaker than the criteria assume:
- The "two runs identical" goal cannot be met. ISTQB uses unseeded Math.random in the main process, the daily plan is seeded from the real date, and page.clock only reaches the renderer.
- The metrics miss text in the app shell, in portals and in SVG.
- The rawCard counter collapses to 0 after the radius rename, whether or not the migration really happened.
- Most "done" criteria are about layout geometry, but nothing measures layout.
- Every phone shot is taken in the sync-error state.
- 97 evidence references point to shot names the harness does not produce.
- The baseline sits in a temporary folder that gets deleted.

Smaller problems: no phase lists the tests its changes will break, the 1.8 guards contradict §4 and the 6.1 schedule, the spelling sweep has no definition, several B-prompt task orders use things before they are built, and GĐ1–GĐ3 are each too large to ship as one release.
CONFIRMED:
- The census baselines in PLAN reproduce exactly: desktop rawButton 140, rawCard 118, arbitrary text 71, hex 390; phone 193 / 58 / 182 / 301.
- The "Phát hiện" lines match findings.json: 269 findings (2 P0, 93 P1, 149 P2, 25 P3).
- All 298 distinct evidence PNG references in findings.json exist in the audit output.
- The current §4.1 token values match both styles.css files, and the proposed values reach the stated contrast ratios (e.g. faint light #6b6b6b ≥4.5, success #0c6e0c 5.13, danger #b42619 5.05).
- The English desktop sidebar has 15 entries and the Code sidebar has 3, as PLAN states.
- Port 5180 is held by another session's vite preview, so "Không dùng cổng 5180" is correct.
- test:e2e uses testDir tests/e2e, so specs in tests/visual will not run in the normal gate.
- test-results/ and web/dist/ are gitignored.
- Pillow is available, so ui_sheet.py needs no new dependency.
- The Chromium build that Playwright 1.64.1 expects is not installed, so the Edge fallback is required (the audit ran on msedge).
- On phone at 320×568, the ISTQB exam chrome takes about one third of the screen, as PLAN states.
- These build-before-use orders are correct: focus mode 2.1→5.3/5.6, ExamKit 2.5→5.2, ReadingLayout 2.9→5.4, NextStepCard/StatStrip 2.2→4.x/5.1, FilterBar/SegmentedControl 1.5→2.x/4.5, SubTabs/ErrorState/Sheet 1.6→later, ActionBar 1.7→2.5/5.2.
- The B1–B6 orders each cover every task of their phase exactly once.
- Audit capture runtime: desktop 5.5 min, phone about 5 min.

## c-ux — needs-changes
The direction is right for this user. It keeps Fluent, fixes contrast and the type scale first, puts ISTQB as the first content phase, adds focus mode for exams, and makes the result page lead to the wrong answers. The ISTQB part, though, is specified loosely in exactly the places this user will notice.

1. The new ISTQB home order (2.3) does not place the desktop practice launcher, the only place to start a mock or sample exam. It also leaves out the exam-date countdown and daily-goal progress.
2. The desktop exam-bar spec contradicts itself about "Nộp bài". It also says nothing about "Hủy bài" or the side question grid.
3. Two ISTQB instructions are factually wrong: "Chẩn đoán LO" is marked "Cần mạng" although it works offline, and the "Làm bài chẩn đoán" button is offered in a state where it cannot run.
4. 2.4 goes beyond the user's in-exam request. It would remove the "Xem bản gốc tiếng Anh" button from result review.
5. All ISTQB evidence was captured with zero standard exams, so readiness, chapter and result decisions were judged on empty states the user never sees.
6. The decisions section never asks for the exam date or a freeze window. Q3 hides the ISTQB tab moves; there is no before→after. 2.7 can apply them in GĐ2 without GĐ3's safeguards.
7. Change protection is thin. Mid-phase releases need only passing tests, and the early GĐ1 release would ship the font-size change before the Button no-wrap fix, the same kind of defect behind 1.45.5. Release notes never reach the phone. No rule keeps familiar controls where they are.
8. The 4.7 name table bans "Lộ trình học", which is also the current title of the ISTQB lessons page.

All of these can be fixed with targeted edits to PLAN 2.x, §0, §3, §4.6–4.7 and PROMPT A §9/§10, B2 and C.
CONFIRMED:
- PLAN 4.1 contrast baselines match AUDIT contrast.txt: light --faint 2.92–3.45 (fail), dark --faint 4.04 on surface-3.
- The user explicitly asked for no translation, original-text toggle or bilingual mode inside exams (commit 800ba8c, release 1.45.3); exam sessions already lock language on both platforms.
- The phone ISTQB exam already hides the tab bar and has a grid Sheet with 'Nộp bài' (phone-extra/istqb__exam-grid-sheet__dark-390.png).
- Phone exam chrome takes about one third of 320×568 (phone/istqb__exam__dark-320.png), as GĐ2 says.
- At 1024×680 the desktop exam needs scrolling to reach 'Câu sau' (desktop/istqb__exam__dark-1024.png).
- The ISTQB home has two competing language selectors, 3-way in the 'Hôm nay' strip and 2-way in 'Luyện tập' (d-istqb-02 holds).
- The phone ISTQB result's only primary button is the AI 'Báo cáo đánh giá', with the review list pushed down (p-istqb-04 holds).
- The English desktop sidebar has 15 items and is cut at 1280×800, so Q2's 15→12 arithmetic is correct.
- Current phone tab sets per mode match p-cross-01 (web/src/App.tsx:97-127).
- The desktop Button has no shrink-0/whitespace-nowrap, so the 1.5 fix is needed.
- Desktop starts standard, adaptive and sample exams only from the ISTQB home (HomePage.tsx:101); there is no desktop practice page.
- The harness known bugs are real: english__dashboard__dark-1024.png actually shows the ISTQB home, and the phone ISTQB result has 0 answers.
- The spelling split in Q4 is real: phone i18n uses 'Khoá Java', desktop uses 'Khóa video'.
- The desktop update dialog shows CHANGELOG notes, so the B2/B3 CHANGELOG instructions do reach desktop users.

## c-prompt — needs-changes
Read as a fresh agent would, the prompt set is well built: clear role, reasons given for rules, concrete values, a definition of done, and PROGRESS.md as memory that survives compaction. But several steps go wrong when executed literally in this environment.
- **Release (blocker):** the desktop release never passes LQ_CLOUD_CONFIG, so every installer drops the built-in sync server (feature since 1.43.0).
- **Screenshot storage:** a visual Playwright config with only testDir would wipe test-results/ on every run, deleting the GĐ0 baseline and other sessions' folders.
- **Comparisons:** every phase compares against the GĐ0 baseline, so from 1.2 onwards every screen shows as changed and the diff stops catching regressions.
- **Review load:** "view every screen at every size" means roughly 800 images, too many for one agent or one reviewer subagent.
- **ui:metrics gate:** it fails on hex colours from GĐ1, but hex cleanup is planned for GĐ6.
- **Phone tooling:**
  - phone shots must rebuild web/dist, which another session's vite preview on port 5180 is serving;
  - no phone e2e runner exists for the GĐ3 criteria.
- **Release commands:**
  - gh is not installed;
  - env vars do not persist between Bash calls;
  - ios_publish needs GH_TOKEN and is never told to check that CI built HEAD.
- **Question rule:** the rule for asking questions cannot be carried out as written and conflicts with the memory loaded in every session ("don't ask, keep finding work").
- **PROGRESS template:** it lacks the fields needed to resume a release or a review that is in flight.

Smaller gaps:
- the git commit command fails for new files;
- scripts/** is excluded from lint;
- the reading list and task order are inconsistent;
- the skill cannot pass the Q1–Q4 answers;
- the usage steps leave out where the answers go, permission mode, and not using a worktree.

All fixes are targeted. No rework of the structure is needed.
CONFIRMED:
- package.json has typecheck, lint, test and test:e2e; ui:shots, ui:shots:phone and ui:metrics do not exist yet, as A §7 says (GĐ0 creates them)
- test:e2e runs electron-vite build first; routes.spec.ts writes 50 PNGs to docs/screenshots
- launchApp() in tests/e2e/fixtures.ts uses a fresh temp data dir
- nvm v20.20.0 exists and matches .nvmrc
- Remote `lebung` exists and main tracks lebung/main
- The phone version files (web/src/store.ts:29 APP_VERSION '1.5.7', two MARKETING_VERSION lines in project.pbxproj) are the same ones the last release commit a55e09c touched
- scripts/ios_publish.py supports --copy and LQ_CLOUD_CONFIG; app_settings has flag:cloud.url and flag:cloud.anonKey (key names checked read-only)
- findings.json has 269 findings (P0 2, P1 93, P2 149, P3 25); per-phase counts 81/43/51/55/36/3 match the PLAN §0 table
- The two P0s are d-en-productive-01 (task 1.3) and d-en-home-01 (task 4.1), as B1 and B4 state; every P0/P1 has screenshot evidence
- PLAN 4.1 'Hiện tại' token values match styles.css; the ISTQB and Code accents match modeHome.look
- Electron minWidth 1024 / minHeight 680 and the sidebar collapse below 900 CSS px (Shell.tsx:197) justify the 1024 and 880 sizes
- Census baseline of 140 raw buttons and 118 raw cards on desktop matches PLAN §1
- All B1 must-view screen names exist in the audit shot set
- An istqb:discard IPC already exists, so 2.5's 'Hủy bài cũ' needs no new channel
- On the phone ISTQB exam at 320, header, progress and bottom bar take about one third of the height, as GĐ2 states
- git 'M' on migrations.ts, TutorAnswer.tsx and istqb-bank.test.ts is line-endings only, with no foreign content
- Section E frontmatter keys (name, description, argument-hint, disable-model-invocation) are valid and $ARGUMENTS substitution works
- No .env files exist; the prompts point the agent at no secret file beyond the token line and the two DB keys
- Pillow 12.2 is installed for the Python tools

## c-risk — needs-changes
Phasing, screenshot gating and one commit per slice are sound, but an agent following the documents literally would hit these execution-safety gaps:
- Launching the app from source opens the user's real data, and PLAN L788 asks for a hand-run practice "trên bản build" with no temp-data rule.
- PROMPT A§10 ships desktop installers without the built-in Supabase server (LQ_CLOUD_CONFIG is never set) and depends on a gh CLI that is not installed.
- The GĐ3 redirects ignore the routes stored in the DB, the coach AI's route list, the tray and notification routes, and the analytics route mapping.
- In-progress state kept in renderer localStorage is unprotected, and PLAN §7 wrongly says everything is in the DB.
- web/dist (served on 5180), out/ and docs/screenshots are shared with other sessions.
- The checks run on the shared dirty tree, while the release is built from a different tree (HEAD in a worktree).
- The GĐ0 baseline can be wiped by Playwright, and 97 evidence refs in findings.json will not resolve.
- Every phone capture shows the sync-error banner.
- There is no rollback path, and the phone IPA and AltStore entry are overwritten.
- The phone has no automated UI regression tests.
- The token-equality test could silently change the iPhone font stack.
- English names for the renames are not specified.
CONFIRMED:
- Version bump locations are correct: package.json; package-lock.json L3 and L9; web/src/store.ts:29 APP_VERSION; MARKETING_VERSION at project.pbxproj L310 and L332.
- ios_publish.py refuses to publish unless the CI IPA's CFBundleShortVersionString equals APP_VERSION ('IPA trên CI không phải bản …').
- ios.yml triggers on web/**, mobile/**, src/core/** and src/shared/** with cancel-in-progress, and only updates the ios-latest prerelease. AltStore changes only through ios_publish.py.
- release.cjs refuses to republish an existing tag and uploads to a draft before marking it latest.
- The user DB has non-empty flag:cloud.url and flag:cloud.anonKey, so the phone cloud-config step is feasible (checked read-only, values not printed).
- Port 5180 is held by another session's vite preview of this checkout; PLAN 0.2 already says the harness uses its own port.
- launchApp() always uses a temp LQ_USER_DATA, and packs load only from <userData>/istqb-packs, so e2e runs and harness shots cannot contain official ISTQB text. routes.spec.ts has no ISTQB routes.
- findings.json contains no official or sample-exam text, and docs/istqb/official/*.pdf is gitignored.
- findings.json has 269 findings (2 P0, 93 P1, 149 P2, 25 P3), and all 646 image refs exist in the audit folder.
- Both platforms have an English UI; the default uiLanguage is 'vi'.
- Reduced motion is honoured on desktop (media query, data-reduce-motion, MotionConfig) and on the phone (media query).
- RELEASING.md documents desktop recall (delete the release, then publish a higher version); the app never auto-downgrades.
- Shell already has a 'bare' layout (used by onboarding) that hides the sidebar, top bar and update banner, so focus mode can reuse it.
- The modeHome.look accents for Code and ISTQB match PLAN 4.1.
- The lebung git remote URL contains only a username, no token.
- The source tree has no .env files or build-time secrets, so a worktree build is complete apart from the cloud config file.

## c-complete — needs-changes
Traceability holds. All 95 P0/P1 findings are in Appendix A, every task's "Phát hiện" line matches findings.json, and the §1 baselines and §2.1 audit numbers reproduce. Completeness has gaps that would leave an executing agent guessing or unable to meet a criterion:
- The desktop ISTQB exam launcher, including official sample exams, has no destination after §2.3/§2.7.
- The "no translation / no original" rule is not limited to the exam screen, so it would remove the user-requested translation report on the phone review page.
- The GĐ0 rule that two capture runs must be identical cannot be met: exams are assembled randomly in the main process.
- The phone harness captures only the server-unreachable state and seeds no data.
- Many screens and states are neither captured nor tasked: IELTS and OCP results, loading/not-found, focus rings, EPUB, onboarding steps 6-8, phone font scale, phone English and 320 light.
- 63 findings cite audit images that live in a temp folder and will never be regenerated.
- No phone e2e setup exists, yet criteria require phone e2e tests.
- PROMPT §9 questions have no default answer, but the user does not answer questions.
Coverage by state: light theme at 1024 is in §0.1. 320 dark is in §0.2. English UI exists on desktop only. Focus rings, screen-reader labels and reduced motion are tasked (§1.5/§6.2/§6.3), but nothing captures or tests them. Offline, slow network, first-run and the large font setting are effectively uncovered.
CONFIRMED:
- findings.json has 269 findings: P0 2, P1 93, P2 149, P3 25; by phase 81/43/51/55/36/3, matching the §0 table.
- Appendix A's 95 P0/P1 rows and every task's "Phát hiện" line match findings.json (0 mismatches).
- Audit manifests: desktop 81 screens (73 pages + 8 overlays), 260 + 20 shots; phone 73 screens, 196 + 16 shots; 320 covers only 9 screens.
- §1 baselines reproduce: desktop 548 text elements <12px on 26/73 pages; phone 1,452 (21.0%) on 71/72; phone 302/1,890 controls <44px.
- §4.1 current contrast values match contrast.txt (light faint 2.92–3.45, control borders 1.19–1.57, badge pairs below 4.5).
- Census counts match census.txt: raw buttons 140/193, raw cards 118/58, arbitrary text sizes 71/182, hex 91 desktop (ex cinema) / ~15 phone (ex stories).
- §0.1 adds desktop light 1024 and English UI at 1024; §0.2 captures 320 dark for every phone screen incl. exam sheets and avoids port 5180.
- In-exam language lock already exists on both platforms (phone Exam.tsx passes locked; desktop ExamPage fixedLang), consistent with 800ba8c/9e581aa.
- Keeping official ISTQB sample content out of repo, tests and committed images (PROMPT L253, PLAN §6 L1214) matches 474f47c.
- The English sidebar has 15 items, so the §1 row (last item clipped at 1024×680) is accurate.
- The Ctrl+K palette opens empty, and the audit's desktop ISTQB result shot shows the locked state.
- Phone font-scale options 0.9/1/1.15/1.3 exist and are saved per account (prefs.ts:13-18, Settings "Cỡ chữ").
- Desktop components/ui already has Skeleton, LoadingBlock, EmptyState and ErrorState; the loading/error component gap is phone-only.
- PLAN's risk note about another session's uncommitted ISTQB files (TutorAnswer.tsx, migrations.ts) matches git status.