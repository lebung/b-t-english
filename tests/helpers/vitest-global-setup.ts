// Thư mục kernel của lượt chạy nằm dưới một thư mục tạm, xoá khi xong (LQ_TEST_KEEP_DATA=1 để giữ)
import { createRunRoot, sweepStaleTempDirs } from './tempRoot'

export default function globalSetup() {
  sweepStaleTempDirs(['lq-test-'])
  return createRunRoot('lq-test-run-', 'LQ_TEST_TMP', { keep: process.env.LQ_TEST_KEEP_DATA === '1' })
}
