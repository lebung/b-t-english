// Thư mục dữ liệu của lượt chạy nằm trong một thư mục tạm, xoá khi chạy xong
import { createRunRoot, sweepStaleTempDirs } from '../helpers/tempRoot'

export default function globalSetup() {
  sweepStaleTempDirs(['lq-e2e-'])
  return createRunRoot('lq-e2e-run-', 'LQ_E2E_TMP', { keep: process.env.LQ_E2E_KEEP_DATA === '1' })
}
