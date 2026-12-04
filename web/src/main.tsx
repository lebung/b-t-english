import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Đăng ký service worker offline (chỉ bản production trên web; app iOS đã chứa sẵn file nên không cần)
const inNativeApp = window.location.protocol === 'capacitor:'
if (import.meta.env.PROD && !inNativeApp && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch((e: unknown) => console.warn('SW registration failed', e))
  })
}
