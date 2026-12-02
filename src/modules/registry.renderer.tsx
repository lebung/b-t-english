// Feature modules loaded by the renderer. Adding a module = adding one line here.
import { cinemaRenderer } from './cinema/renderer'
import { coachRenderer } from './coach/renderer'
import { codeRenderer } from './code/renderer'
import { gameRenderer } from './game/renderer'
import { grammarRenderer } from './grammar/renderer'
import { ieltsRenderer } from './ielts/renderer'
import { istqbRenderer } from './istqb/renderer'
import { journeyRenderer } from './journey/renderer'
import { listeningRenderer } from './listening/renderer'
import { readingRenderer } from './reading/renderer'
import { speakingRenderer } from './speaking/renderer'
import { tutorRenderer } from './tutor/renderer'
import type { ModuleRenderer } from './types.renderer'
import { vocabularyRenderer } from './vocabulary/renderer'
import { voaRenderer } from './voa/renderer'
import { writingRenderer } from './writing/renderer'

export const MODULES_RENDERER: ModuleRenderer[] = [
  journeyRenderer,
  listeningRenderer,
  speakingRenderer,
  readingRenderer,
  writingRenderer,
  ieltsRenderer,
  grammarRenderer,
  vocabularyRenderer,
  cinemaRenderer,
  tutorRenderer,
  gameRenderer,
  coachRenderer,
  codeRenderer,
  voaRenderer,
  istqbRenderer,
]
