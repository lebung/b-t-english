// Playwright global setup: the apps' data folders of this run go under one temporary parent folder,
// removed when the run ends (LQ_E2E_KEEP_DATA=1 keeps it for debugging).
import { createRunRoot, sweepStaleTempDirs } from '../helpers/tempRoot'

export default function globalSetup() {
  sweepStaleTempDirs(['lq-e2e-'])
  return createRunRoot('lq-e2e-run-', 'LQ_E2E_TMP', { keep: process.env.LQ_E2E_KEEP_DATA === '1' })
}
