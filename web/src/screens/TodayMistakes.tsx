// "Lỗi cần sửa lại" trên Hôm nay: nạp sau, để luật và chữ của phần Năng lực không nằm trong gói mở đầu.
import { useMemo } from 'react'
import { MASTERY_PATH } from '@shared/mastery'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { TodayMistakeRow } from '../components/MasteryParts'
import { LinkButton, ListCard, SectionTitle } from '../components/ui'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

export default function TodayMistakes() {
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const MT = MASTERY_UI_TEXT[useApp((s) => s.lang)]
  const { engine } = useMasteryEngine()
  const openMistakes = useMemo(
    () => (cache && day && engine ? engine.masteryOf(cache, new Date()).mistakes : []),
    [cache, day, engine],
  )
  if (!openMistakes.length) return null
  return (
    <section className="mt-4" data-testid="today-mistakes" aria-label={MT.mistakesSectionTitle}>
      <SectionTitle
        action={
          openMistakes.length > 3 ? (
            <LinkButton to={MASTERY_PATH.mistakes} variant="ghost" size="sm" data-testid="today-mistakes-all">
              {MT.seeAllCount(openMistakes.length)}
            </LinkButton>
          ) : undefined
        }
      >
        {MT.mistakesSectionTitle}
      </SectionTitle>
      <ListCard>
        {openMistakes.slice(0, 3).map((m) => (
          <TodayMistakeRow key={m.id} mistake={m} />
        ))}
      </ListCard>
    </section>
  )
}
