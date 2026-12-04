// Sổ đăng ký các việc AI mà function "ai" nhận; mỗi nhóm mảng học khai báo trong file riêng
import { TASKS as code } from './code.ts'
import { TASKS as enCore } from './en-core.ts'
import { TASKS as enMedia } from './en-media.ts'
import { TASKS as enPath } from './en-path.ts'
import { TASKS as enProduce } from './en-produce.ts'
import { TASKS as istqbA } from './istqb-a.ts'
import { TASKS as istqbB } from './istqb-b.ts'
import { sttTask } from './stt.ts'
import type { AiTask } from './types.ts'

export const AI_TASKS: Record<string, AiTask> = {
  stt: sttTask,
  ...enCore,
  ...enMedia,
  ...enProduce,
  ...enPath,
  ...istqbA,
  ...istqbB,
  ...code,
}
