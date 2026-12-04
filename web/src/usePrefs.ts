// Hồ sơ học của tài khoản đang đăng nhập: đọc từ cache đồng bộ, sửa thì ghi dòng account_prefs
import { useCallback, useMemo } from 'react'
import { accountPrefs, prefsRows, type AccountPrefs } from './lib/prefs'
import { useApp } from './store'

export function usePrefs(): [AccountPrefs, (patch: Partial<AccountPrefs>) => void] {
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const prefs = useMemo(() => accountPrefs(cache), [cache])
  const update = useCallback(
    (patch: Partial<AccountPrefs>) => commit(prefsRows(accountPrefs(useApp.getState().cache), patch, new Date())),
    [commit],
  )
  return [prefs, update]
}
