// Tab của một mục gộp trên thanh bên (PLAN 3.2, Q2): đặt trên đầu trang, mỗi tab mở một trang cũ (đường dẫn giữ nguyên)
import { useLocation, useNavigate } from 'react-router-dom'
import { useL, useTx } from '../../i18n'
import { NAV_SECTIONS, sectionTabFor, type NavSection } from '../../lib/navSections'
import { TabList } from '../ui'

export function SectionTabs({ section }: { section: NavSection }) {
  const tx = useTx()
  const L = useL()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const current = sectionTabFor(section, pathname)
  return (
    <TabList
      className="mb-5"
      label={section === 'progress' ? L('Progress', 'Tiến độ') : L('Journey', 'Hành trình')}
      value={current.id}
      onChange={(id) => {
        const tab = NAV_SECTIONS[section].find((t) => t.id === id)
        if (tab && tab.id !== current.id) navigate(tab.path)
      }}
      items={NAV_SECTIONS[section].map((t) => ({ value: t.id, label: tx(t.label), testId: `section-tab-${t.id}` }))}
    />
  )
}
