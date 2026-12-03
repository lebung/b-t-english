// AI tutor of the ISTQB mode: what the IPC channels return. Answers are grounded in the CTFL v4.0.1 syllabus extract,
// the Vietnamese lessons and the ISTQB Glossary; without an AI key the tutor answers from that material alone.

export interface TutorMessage {
  id: number
  role: 'user' | 'tutor'
  text: string
  /** Learning Objective the question was asked about (from a lesson or a reviewed question). */
  lo: string | null
  /** Learning Objectives the answer is based on (FL-x.y.z). */
  refs: string[]
  /** Glossary terms the answer uses. */
  terms: string[]
  /** A short question the learner can answer to check their own understanding. */
  followUp: string | null
  /** 'ai' = written by the AI from the grounding; 'rules' = assembled from the material without AI. */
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
