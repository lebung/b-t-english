// Phân biệt nội dung từ ngoài đưa vào trình soạn (mở bài, "Làm lại từ đầu") với bản dội lại của chữ vừa gõ.
// React vẽ lại chậm hơn tay gõ: nội dung truyền xuống có thể cũ hơn trình soạn, ghi đè theo nó là mất chữ.

export interface EditorEcho {
  /** Trình soạn vừa báo nội dung mới lên trên. */
  typed: (value: string) => void
  /** Nội dung vừa truyền xuống: true khi phải ghi vào trình soạn. */
  shouldApply: (incoming: string, current: string) => boolean
}

export function editorEcho(initial: string): EditorEcho {
  let last = initial
  // Các bản đã báo lên mà chưa thấy quay lại, theo thứ tự gõ
  let pending: string[] = []
  return {
    typed: (value) => void pending.push(value),
    shouldApply: (incoming, current) => {
      if (incoming === current) {
        last = incoming
        pending = []
        return false
      }
      if (incoming === last) return false
      last = incoming
      const at = pending.indexOf(incoming)
      if (at >= 0) {
        pending = pending.slice(at + 1)
        return false
      }
      pending = []
      return true
    },
  }
}
