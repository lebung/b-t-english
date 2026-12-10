// Điểm vào Electron: tạo kernel, đăng ký IPC, mở cửa sổ và chạy nhắc nhở
import fs from 'node:fs'
import path from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  net,
  safeStorage,
  session,
  shell,
  Tray,
  type WebContents,
} from 'electron'
import type { AppUpdater } from 'electron-updater'
import { CHANNELS } from '@modules/contract'
import { MODULES_MAIN } from '@modules/registry.main'
import { localDateKey } from '@core/dates'
import { createKernel, type Kernel } from './kernel'
import { KeyStore } from './kernel/secure/keyStore'
import { Logger } from './kernel/logger'
import { IpcRouter } from './ipc/router'
import { registerKernelHandlers, type HostBridge } from './ipc/kernelHandlers'
import { importLegacyTelegramConfig } from './kernel/telegram/legacy'
import { startCloudServices } from './kernel/cloud/background'
import { UpdateService, type UpdaterLike } from './update/updateService'
import { readE2eSeam } from './e2eSeam'
import { TRAY_ROUTES, UPDATE_READY_ROUTE } from './appRoutes'

// Chế độ dev: chỉ khi chạy từ mã nguồn và có URL renderer
const isDev = !app.isPackaged && !!process.env.ELECTRON_RENDERER_URL
// Chế độ test (AI giả, dữ liệu riêng) không bao giờ bật ở bản phát hành
const isE2E = process.env.LQ_E2E === '1' && !app.isPackaged
// Test E2E không được phụ thuộc JDK cài sẵn trên máy
if (isE2E) process.env.LQ_CODE_JAVA ??= 'none'
// Test E2E chạy cửa sổ trong suốt hoàn toàn: không thấy, bấm xuyên qua, không giành tiêu điểm, không hiện ở thanh tác vụ.
// Cửa sổ vẫn nằm trên màn hình để Windows tính đúng cỡ vùng nội dung (đặt ngoài màn hình thì cỡ bị sai).
// Tắt dò cửa sổ bị che để trang vẫn "đang hiện" (đồng hồ, hoạt ảnh chạy như thường). LQ_E2E_SHOW=1 để xem cửa sổ.
const e2eHidden = isE2E && process.env.LQ_E2E_SHOW !== '1'
if (e2eHidden) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

// Bản phát hành từ chối cờ debug và điều khiển từ xa
if (app.isPackaged && process.argv.some((a) => /^--(inspect|remote-debugging|remote-allow-origins|js-flags)/.test(a))) {
  app.exit(1)
}

// Giữ tên thư mục dữ liệu cũ để đổi tên sản phẩm không làm mất CSDL, khoá, bản sao lưu
app.setPath('userData', process.env.LQ_USER_DATA || path.join(app.getPath('appData'), 'Lingua Quest'))
app.setAppUserModelId('com.linguaquest.app')

// Chỉ cho chạy một bản; test E2E được mở nhiều bản
if (!isE2E && !app.requestSingleInstanceLock()) {
  app.quit()
}

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
const stopBackground: (() => void)[] = []
// Windows tự khởi động lúc đăng nhập: ẩn xuống khay cho đến khi người học mở
const startHidden = process.argv.includes('--hidden')
let kernel: Kernel | null = null
let updates: UpdateService | null = null
let logger: Logger | null = null
const allowedChannels = new Set<string>(CHANNELS)

// Thư mục chứa sql-wasm (bản đóng gói hoặc node_modules)
function wasmDir(): string {
  if (app.isPackaged) return path.join(process.resourcesPath, 'sql-wasm')
  // Lùi về tìm theo Node khi chạy từ thư mục khác (vd electron out/main)
  const fromAppPath = path.join(app.getAppPath(), 'node_modules', 'sql.js', 'dist')
  return fs.existsSync(path.join(fromAppPath, 'sql-wasm.wasm')) ? fromAppPath : path.dirname(require.resolve('sql.js'))
}

// Thư mục thư viện Java cho module Code
function javaLibDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'java-lib')
    : path.join(app.getAppPath(), 'resources', 'java-lib')
}

// Chỉ tin URL của chính ứng dụng (file:// hoặc server dev)
function isAppUrl(url: string): boolean {
  if (url.startsWith('file://')) return true
  const dev = process.env.ELECTRON_RENDERER_URL
  return !!dev && url.startsWith(dev)
}

// Đẩy sự kiện từ main sang renderer nếu cửa sổ còn sống
function push(contents: WebContents | undefined, event: string, payload: unknown) {
  if (contents && !contents.isDestroyed()) contents.send('lq:push', event, payload)
}

// Tạo cửa sổ chính với sandbox, cách ly ngữ cảnh và chặn điều hướng lạ
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1024,
    minHeight: 680,
    // Kích thước tính cho vùng nội dung (không gồm khung cửa sổ): nhỏ nhất đúng 1024×680 như harness và e2e đo
    useContentSize: true,
    show: false,
    backgroundColor: '#202020',
    title: 'B&T English',
    autoHideMenuBar: true,
    ...(e2eHidden ? { opacity: 0, skipTaskbar: true, focusable: false } : {}),
    icon: path.join(app.getAppPath(), 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
      devTools: !app.isPackaged,
    },
  })
  mainWindow.once('ready-to-show', () => {
    if (e2eHidden) {
      mainWindow?.setIgnoreMouseEvents(true)
      mainWindow?.showInactive()
    } else if (!startHidden || isE2E) mainWindow?.show()
  })
  // Bật chạy nền thì đóng cửa sổ chỉ ẩn đi (bot Telegram, nhắc nhở vẫn chạy)
  mainWindow.on('close', (e) => {
    if (quitting || isE2E || !kernel?.settings.get().runInBackground) return
    e.preventDefault()
    mainWindow?.hide()
  })
  // Chỉ mở liên kết https ra trình duyệt ngoài, không mở cửa sổ mới
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // Chặn điều hướng ra ngoài ứng dụng
  mainWindow.webContents.on('will-navigate', (e, url) => {
    if (!isAppUrl(url)) e.preventDefault()
  })
  if (isDev && process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
}

// Siết quyền và CSP cho phiên mặc định
function hardenSession() {
  const ses = session.defaultSession
  // Chỉ app được dùng micro (luyện nói) và ghi clipboard, còn lại bị từ chối
  ses.setPermissionRequestHandler((_wc, permission, cb, details) => {
    const mediaTypes = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
    if (permission === 'clipboard-sanitized-write') return cb(isAppUrl(details.requestingUrl))
    cb(permission === 'media' && isAppUrl(details.requestingUrl) && mediaTypes.every((m) => m === 'audio'))
  })
  ses.setPermissionCheckHandler(
    (_wc, permission, origin) =>
      (permission === 'media' || permission === 'clipboard-sanitized-write') && isAppUrl(origin),
  )
  // Chính sách CSP chặt; chỉ nới ở chế độ dev
  const csp = [
    "default-src 'self'",
    `script-src 'self'${isDev ? " 'unsafe-inline'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob: data: https://voa-video-ns.akamaized.net https://voa-video.voanews.eu https://voa-audio.voanews.eu",
    "font-src 'self' data:",
    `connect-src 'self'${isDev ? ' ws: http://localhost:*' : ''}`,
    "object-src 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
  ].join('; ')
  ses.webRequest.onHeadersReceived((details, cb) => {
    cb({ responseHeaders: { ...details.responseHeaders, 'Content-Security-Policy': [csp] } })
  })
}

// Cầu nối các thao tác của hệ điều hành (hộp thoại, thông báo, cập nhật) cho handler IPC
function hostBridge(upd: UpdateService): HostBridge {
  return {
    version: app.getVersion(),
    versions: { electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node },
    async saveFile(opts) {
      const res = await dialog.showSaveDialog(mainWindow as BrowserWindow, {
        title: opts.title,
        defaultPath: path.join(app.getPath('documents'), opts.defaultName),
        filters: opts.filters,
      })
      return res.canceled || !res.filePath ? null : res.filePath
    },
    async openFile(opts) {
      const res = await dialog.showOpenDialog(mainWindow as BrowserWindow, {
        title: opts.title,
        filters: opts.filters,
        properties: ['openFile'],
      })
      return res.canceled ? null : (res.filePaths[0] ?? null)
    },
    openExternal: (url) => shell.openExternal(url),
    async openPath(dir) {
      await shell.openPath(dir)
    },
    notify(title, body) {
      if (Notification.isSupported()) new Notification({ title, body, silent: false }).show()
    },
    relaunch() {
      kernel?.db.close()
      app.relaunch()
      app.exit(0)
    },
    applySystemSettings: (s) => applyLoginItem(s.launchAtLogin),
    online: () => net.isOnline(),
    updates: upd,
  }
}

// Tự cập nhật từ GitHub Releases; chỉ bản cài NSIS, bỏ qua dev, test và portable
function createUpdateService(k: Kernel): UpdateService {
  const portable = !!process.env.PORTABLE_EXECUTABLE_FILE
  let updater: UpdaterLike | null = null
  if (app.isPackaged && !isE2E && !portable) {
    // Nạp lười để bản dev và test không khởi động electron-updater
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { autoUpdater } = require('electron-updater') as { autoUpdater: AppUpdater }
    autoUpdater.logger = {
      info: (m: unknown) => logger?.info(`updater: ${String(m)}`),
      warn: (m: unknown) => logger?.warn(`updater: ${String(m)}`),
      error: (m: unknown) => logger?.warn(`updater: ${String(m)}`),
      debug: () => undefined,
    }
    updater = autoUpdater as unknown as UpdaterLike
  }
  return new UpdateService({
    currentVersion: app.getVersion(),
    updater,
    unsupportedReason: portable ? 'portable' : 'dev',
    autoUpdate: () => k.settings.get().autoUpdate,
    publish: (s) => push(mainWindow?.webContents, 'update-status', s),
    notifyReady: (version) => {
      const vi = k.settings.get().uiLanguage !== 'en'
      k.notify(
        'B&T English',
        vi
          ? `Bản ${version} đã tải xong. Mở ứng dụng và bấm "Cập nhật ngay" để cài.`
          : `Version ${version} is ready. Open the app and click "Update now" to install it.`,
        UPDATE_READY_ROUTE,
      )
    },
    // Đẩy nốt dữ liệu đồng bộ rồi ghi DB trước khi cài bản mới
    beforeInstall: async () => {
      quitting = true
      if (!syncFlushed && !isE2E) {
        syncFlushed = true
        await k.sync.flushBeforeQuit(4000).catch(() => undefined)
      }
      k.db.flush()
    },
    log: logger ?? undefined,
  })
}

// Hiện cửa sổ chính (tạo lại nếu cần) và điều hướng tới route
function showWindow(route?: string) {
  if (!mainWindow) createWindow()
  mainWindow?.show()
  if (mainWindow?.isMinimized()) mainWindow.restore()
  mainWindow?.focus()
  if (route) push(mainWindow?.webContents, 'navigate', route)
}

// Đăng ký khởi động cùng Windows; không đăng ký cho bản dev/test
function applyLoginItem(enabled: boolean) {
  if (isE2E || !app.isPackaged) return
  app.setLoginItemSettings({ openAtLogin: enabled, args: ['--hidden'] })
}

// Tạo biểu tượng khay hệ thống với menu nhanh
function createTray() {
  const icon = nativeImage
    .createFromPath(path.join(app.getAppPath(), 'build', 'icon.png'))
    .resize({ width: 16, height: 16 })
  tray = new Tray(icon)
  tray.setToolTip('B&T English')
  const vi = kernel?.settings.get().uiLanguage !== 'en'
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: vi ? 'Mở B&T English' : 'Open B&T English', click: () => showWindow() },
      { label: vi ? 'Ôn thẻ' : 'Review cards', click: () => showWindow(TRAY_ROUTES.review) },
      { label: vi ? 'Huấn luyện AI' : 'AI coach', click: () => showWindow(TRAY_ROUTES.coach) },
      { type: 'separator' },
      {
        label: vi ? 'Thoát hẳn' : 'Quit',
        click: () => {
          quitting = true
          app.quit()
        },
      },
    ]),
  )
  tray.on('click', () => showWindow())
}

// Khởi động toàn bộ: kernel, IPC, cửa sổ và dịch vụ nền
async function bootstrap() {
  const userData = app.getPath('userData')
  logger = new Logger(path.join(userData, 'logs'))
  logger.info(`starting B&T English ${app.getVersion()} (electron ${process.versions.electron}, e2e=${isE2E})`)
  process.on('uncaughtException', (err) => logger?.error(`uncaught: ${err.stack ?? err.message}`))
  process.on('unhandledRejection', (err) => logger?.error(`unhandled rejection: ${String(err)}`))

  const moduleMigrations = Object.fromEntries(
    MODULES_MAIN.filter((m) => m.migrations?.length).map((m) => [m.id, m.migrations ?? []]),
  )
  // Tạo kernel với đường dẫn dữ liệu, mã hoá khoá và cấu hình đám mây
  kernel = await createKernel({
    paths: {
      userData,
      dbFile: path.join(userData, 'data', 'lingua-quest.sqlite'),
      backups: path.join(userData, 'backups'),
      keysFile: KeyStore.defaultPath(userData),
      logs: path.join(userData, 'logs'),
      wasmDir: wasmDir(),
      javaLibDir: javaLibDir(),
    },
    cipher: safeStorage,
    mockAi: isE2E,
    // Test chụp ảnh: seed và giờ cố định (chỉ khi LQ_E2E=1 và chưa đóng gói)
    ...readE2eSeam(process.env, isE2E),
    log: logger,
    moduleMigrations,
    cloudDefaults: builtInCloud(),
  })
  const k = kernel
  k.push = (event, payload) => push(mainWindow?.webContents, event, payload)
  k.notify = (title, body, route) => {
    if (!Notification.isSupported()) return
    const n = new Notification({ title, body })
    n.on('click', () => showWindow(route))
    n.show()
  }
  // Chuyển bí mật của bot Python cũ vào kho mã hoá một lần rồi xoá file cũ
  const legacy = importLegacyTelegramConfig(k)
  if (legacy.length) logger.info(`imported from the old Telegram bot: ${legacy.join(', ')}`)
  // Phát phần thưởng XP/huy hiệu sang renderer
  k.progress.onReward((reward) => k.push('reward', reward))

  updates = createUpdateService(k)
  const router = new IpcRouter(logger, { repeatWindowMs: 1500 })
  registerKernelHandlers(router, k, hostBridge(updates))
  for (const m of MODULES_MAIN) m.register(router, k)
  const missing = router.missing()
  if (missing.length) logger.warn(`IPC channels without handler: ${missing.join(', ')}`)

  // Cổng IPC duy nhất: kiểm tra nguồn gửi và kênh trước khi điều phối
  ipcMain.handle('lq:invoke', async (event, channel: unknown, payload: unknown) => {
    const url = event.senderFrame?.url ?? ''
    if (!isAppUrl(url)) return { ok: false, error: { code: 'forbidden', message: 'Untrusted sender' } }
    if (typeof channel !== 'string' || !allowedChannels.has(channel)) {
      return { ok: false, error: { code: 'unknown_channel', message: 'Unknown channel' } }
    }
    return router.dispatch(channel, payload)
  })

  try {
    // Tự sao lưu mỗi ngày một lần (giữ 10 bản gần nhất)
    const today = localDateKey()
    if (k.settings.getFlag('lastAutoBackup') !== today && k.vocab.stats().total + k.progress.totalXp() > 0) {
      k.data.createBackup('auto')
      k.settings.setFlag('lastAutoBackup', today)
    }
  } catch (err) {
    logger.warn(`auto backup failed: ${String(err)}`)
  }

  hardenSession()
  Menu.setApplicationMenu(null)
  createWindow()
  // Dịch vụ nền (Telegram, nhắc học) chỉ chạy ở app thật, không chạy trong test
  if (!isE2E) {
    createTray()
    applyLoginItem(k.settings.get().launchAtLogin)
    const tg = k.telegram as { start?: () => () => void }
    if (tg.start) stopBackground.push(tg.start())
    for (const m of MODULES_MAIN) {
      const stop = m.start?.(k)
      if (stop) stopBackground.push(stop)
    }
    // Đồng bộ tài khoản khi mở, mỗi 5 phút và sao lưu đám mây hằng ngày
    stopBackground.push(startCloudServices(k))
    // Kiểm tra bản mới sau khi mở và mỗi 6 giờ (chỉ bản cài)
    stopBackground.push(updates.start())
  }
}

// Đẩy thay đổi đồng bộ còn chờ (có giới hạn thời gian) trước khi đóng DB
let syncFlushed = false
function flushSyncThen(done: () => void): boolean {
  if (syncFlushed || !kernel || isE2E) return false
  syncFlushed = true
  void kernel.sync.flushBeforeQuit(4000).finally(done)
  return true
}

app.on('second-instance', () => showWindow())

// Cấm nhúng webview
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (e) => e.preventDefault())
})

// Lỗi khởi động được ghi log và hiện hộp thoại rồi thoát
app
  .whenReady()
  .then(bootstrap)
  .catch((err: unknown) => {
    logger?.error(`fatal startup error: ${err instanceof Error ? (err.stack ?? err.message) : String(err)}`)
    dialog.showErrorBox(
      'B&T English',
      `Không thể khởi động ứng dụng.\n\n${err instanceof Error ? err.message : String(err)}\n\nNhật ký: ${app.getPath('userData')}\\logs`,
    )
    app.exit(1)
  })

// Đóng hết cửa sổ: đồng bộ nốt rồi đóng DB và thoát
app.on('window-all-closed', () => {
  const close = () => {
    kernel?.db.close()
    app.quit()
  }
  if (!flushSyncThen(close)) close()
})

// Thoát thật (chạy nền chỉ ẩn cửa sổ): dừng dịch vụ nền, ghi DB
app.on('before-quit', (event) => {
  if (flushSyncThen(() => app.quit())) {
    event.preventDefault()
    return
  }
  quitting = true
  // Dừng từng dịch vụ nền, lỗi một cái không chặn các cái khác
  for (const stop of stopBackground.splice(0)) {
    try {
      stop()
    } catch {
      // Bỏ qua lỗi
    }
  }
  try {
    kernel?.db.flush()
  } catch (err) {
    logger?.error(`flush on quit failed: ${String(err)}`)
  }
})

// Máy chủ Supabase gắn sẵn: file cloud-config.json trong resources của bản cài (tạo lúc phát hành), hoặc biến môi trường
function builtInCloud(): { url?: string; anonKey?: string } {
  if (process.env.LQ_CLOUD_URL && process.env.LQ_CLOUD_ANON_KEY)
    return { url: process.env.LQ_CLOUD_URL, anonKey: process.env.LQ_CLOUD_ANON_KEY }
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.resourcesPath, 'cloud-config.json'), 'utf8')) as {
      url?: unknown
      anonKey?: unknown
    }
    if (typeof raw.url === 'string' && typeof raw.anonKey === 'string') return { url: raw.url, anonKey: raw.anonKey }
  } catch {
    // Không có file: người dùng tự nhập máy chủ như trước
  }
  return {}
}
