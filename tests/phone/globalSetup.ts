// Build PWA (bỏ qua khi PHONE_NO_BUILD=1) và mở preview trên cổng trống; trả hàm tắt server (teardown)
import { createRequire } from 'node:module'
import path from 'node:path'

interface WebServer {
  buildWeb(outDir?: string): string
  startPreview(outDir?: string): Promise<{ url: string; port: number; pid: number; stop(): void }>
}

const load = createRequire(__filename)
const server = load(path.resolve(__dirname, '../../scripts/web-test-server.cjs')) as WebServer

export default async function globalSetup(): Promise<() => void> {
  if (process.env.PHONE_NO_BUILD !== '1') server.buildWeb()
  const s = await server.startPreview()
  // Test đọc địa chỉ qua biến môi trường (worker kế thừa từ tiến trình chính)
  process.env.LQ_PHONE_URL = s.url
  return () => s.stop()
}
