// Điều hướng chỉ khi component gọi còn trên màn hình: phản hồi muộn không kéo học viên quay lại
import { useCallback, useEffect, useRef } from 'react'
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom'

// Hook điều hướng bỏ qua khi component đã unmount
export function useSafeNavigate() {
  const navigate = useNavigate()
  const mounted = useRef(true)
  // Theo dõi component còn mount
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return useCallback(
    (to: To, options?: NavigateOptions) => {
      if (mounted.current) void navigate(to, options)
    },
    [navigate],
  )
}
