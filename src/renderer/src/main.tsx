import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import { App } from './App'
import { toApiError } from './lib/api'
import { useApp } from './lib/store'
import './styles.css'

// Lưới an toàn: hành động lỗi chưa bắt sẽ hiện toast; vẫn log lỗi để E2E phát hiện
window.addEventListener('unhandledrejection', (e) => {
  e.preventDefault()
  const err = toApiError(e.reason)
  // db_closed: đang khôi phục backup và app sắp khởi động lại, không báo gì
  if (err.code === 'db_closed') return
  console.error('Unhandled rejection:', err.message)
  if ((e.reason as Error | undefined)?.name !== 'AbortError')
    useApp.getState().toast({ kind: 'error', title: err.message.slice(0, 300) })
})

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
