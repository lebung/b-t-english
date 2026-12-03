// Các module nạp ở main process; thêm module = thêm một dòng ở đây
import { cinemaMain } from './cinema/main'
import { codeMain } from './code/main'
import { coachMain } from './coach/main'
import { grammarMain } from './grammar/main'
import { journeyMain } from './journey/main'
import { listeningMain } from './listening/main'
import { readingMain } from './reading/main'
import { speakingMain } from './speaking/main'
import { tutorMain } from './tutor/main'
import { voaMain } from './voa/main'
import { ieltsMain } from './ielts/main'
import { istqbMain } from './istqb/main'
import type { ModuleMain } from './types.main'
import { writingMain } from './writing/main'

export const MODULES_MAIN: ModuleMain[] = [
  journeyMain,
  listeningMain,
  speakingMain,
  readingMain,
  writingMain,
  grammarMain,
  cinemaMain,
  tutorMain,
  coachMain,
  codeMain,
  voaMain,
  ieltsMain,
  istqbMain,
]
