// Trạng thái runtime Java: tìm JDK khi mount, hỏi lại trong lúc đang cài
import { useCallback, useEffect, useState } from 'react'
import { api } from '@/lib/api'
import type { JavaRuntimeStatus } from '../../shared/types'

const INITIAL: JavaRuntimeStatus = {
  state: 'checking',
  source: null,
  version: null,
  percent: null,
  phase: null,
  downloadBytes: null,
  error: null,
}

// Hook trạng thái runtime Java kèm hành động cài đặt
export function useJavaRuntime() {
  const [status, setStatus] = useState<JavaRuntimeStatus>(INITIAL)

  const load = useCallback((refresh = false) => {
    api('code:runtime', refresh ? { refresh: true } : undefined)
      .then(setStatus)
      .catch(() => setStatus((s) => ({ ...s, state: 'error', error: 'Không kiểm tra được Java.' })))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (status.state !== 'installing' && status.state !== 'checking') return
    const t = setInterval(() => load(), 1000)
    return () => clearInterval(t)
  }, [status.state, load])

  const install = useCallback(() => {
    api('code:installRuntime')
      .then(setStatus)
      .catch(() => undefined)
  }, [])

  return { status, install, refresh: () => load(true) }
}
