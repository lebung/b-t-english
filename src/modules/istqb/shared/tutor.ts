// Gia sư AI của mode ISTQB: kiểu dữ liệu các kênh IPC trả về

export interface TutorMessage {
  id: number
  role: 'user' | 'tutor'
  text: string
  lo: string | null
  refs: string[]
  terms: string[]
  followUp: string | null
  source: 'ai' | 'rules'
  provider: string | null
  model: string | null
  createdAt: string
}

export interface TutorThreadView {
  thread: string
  title: string
  messages: TutorMessage[]
}

export interface TutorThreadItem {
  thread: string
  title: string
  messages: number
  updatedAt: string
}
