// Vitest global setup: the test kernels' folders of this run (tempDir in kernel.ts) go under one
// temporary parent folder, removed when the run ends (LQ_TEST_KEEP_DATA=1 keeps it for debugging).
import { createRunRoot, sweepStaleTempDirs } from './tempRoot'

export default function globalSetup() {
  sweepStaleTempDirs(['lq-test-'])
  return createRunRoot('lq-test-run-', 'LQ_TEST_TMP', { keep: process.env.LQ_TEST_KEEP_DATA === '1' })
}
