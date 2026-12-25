// Tab của một mục gộp trên thanh bên (PLAN 3.2, Q2): đặt trên đầu trang, mỗi tab mở một trang cũ (đường dẫn giữ nguyên)
import { NAMES } from '@shared/names'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTx } from '../../i18n'
import { NAV_SECTIONS, sectionTabFor, type NavSection } from '../../lib/navSections'
import { TabList } from '../ui'

const SECTION_LABEL: Record<NavSection, { en: string; vi: string }> = {
  journey: NAMES.english.journey,
  skills: NAMES.english.skills,
  progress: NAMES.english.progress,
}

export function SectionTabs({ section }: { section: NavSection }) {
  const tx = useTx()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = sectionTabFor(section, pathname)
  return (
    <TabList
      className="mb-5"
      label={tx(SECTION_LABEL[section])}
      value={current.id}
      onChange={(id) => {
        const tab = NAV_SECTIONS[section].find((t) => t.id === id)
        if (tab && tab.id !== current.id) navigate(tab.path)
      }}
      items={NAV_SECTIONS[section].map((t) => ({ value: t.id, label: tx(t.label), testId: `section-tab-${t.id}` }))}
    />
  )
}
