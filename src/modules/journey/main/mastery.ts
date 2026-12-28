import { mastery, type MistakeNote } from '@core/mastery'
import { mistakeResetById, patternId } from '@shared/evidence'
import type { Kernel } from '../../../main/kernel'
import { readEvidence, recordEvidence } from '../../../main/kernel/learner/evidence'

export class MasteryService {
  constructor(private readonly k: Kernel) {}

  private notes() {
    return this.k.db.all<MistakeNote & { id: number }>('SELECT * FROM learner_mistakes')
  }

  view(notes = this.notes()) {
    return mastery(readEvidence(this.k.db, true), this.k.now(), notes)
  }

  retryAnswer(id: string, run: string, item: string, choice: number) {
    const e = this.view().retryAnswer(id, run, item, choice)
    return !!e && recordEvidence(this.k.db, this.k.now().toISOString(), e.draft, e.id, e.novel)
  }

  dismiss(id: string) {
    const notes = this.notes()
    if (!this.view(notes).canDismiss(id)) return false
    const note = notes.find((n) => patternId(n.pattern_key) === id)
    if (note) this.k.learner.deleteMistake(note.id)
    else recordEvidence(this.k.db, this.k.now().toISOString(), mistakeResetById(id))
    return true
  }
}
