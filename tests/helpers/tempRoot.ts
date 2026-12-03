// Temporary folders for test runs: every run gets its own parent folder in the OS temp directory,
// removed by the global teardown, so a run never leaves data behind (each e2e launch alone is ~300 MB).
// Folders left by a run that was killed before its teardown are swept by the next run.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Older than this, a leftover folder cannot belong to a run that is still going. */
const STALE_AFTER_MS = 6 * 60 * 60 * 1000

/** Removes a folder and everything in it; Windows may still hold a file of a just-closed process, hence the retries. */
export function removeDirSync(dir: string): boolean {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    return true
  } catch {
    return false
  }
}

export async function removeDir(dir: string): Promise<boolean> {
  try {
    await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    return true
  } catch {
    return false
  }
}

/** Removes folders in the OS temp directory that start with one of `prefixes` and were last changed over 6 hours ago. */
export function sweepStaleTempDirs(prefixes: string[]): number {
  const tmp = os.tmpdir()
  const cutoff = Date.now() - STALE_AFTER_MS
  let removed = 0
  let entries: fs.Dirent[]
  try {
    entries = fs.readdirSync(tmp, { withFileTypes: true })
  } catch {
    return 0
  }
  for (const e of entries) {
    if (!e.isDirectory() || !prefixes.some((p) => e.name.startsWith(p))) continue
    const dir = path.join(tmp, e.name)
    try {
      if (fs.statSync(dir).mtimeMs > cutoff) continue
    } catch {
      continue
    }
    if (removeDirSync(dir)) removed++
  }
  return removed
}

/**
 * Creates the parent folder for this run and publishes it in `process.env[envVar]` (workers start
 * after the global setup and inherit it). Returns the teardown that removes it.
 */
export function createRunRoot(prefix: string, envVar: string, opts: { keep?: boolean } = {}): () => void {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  process.env[envVar] = root
  return () => {
    if (opts.keep) {
      console.warn(`Test data kept in ${root}`)
      return
    }
    removeDirSync(root)
  }
}
