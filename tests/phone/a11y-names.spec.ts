// Truy cập trên điện thoại (PLAN UX 6.2): mọi nút, liên kết, ô nhập và công tắc đang hiện trên mọi route có tên đọc
// được (cùng luật với routes.spec.ts của máy tính), và không có phần tử bấm được nằm trong phần tử bấm được khác
// (liên kết bọc nút: VoiceOver đọc hai lần, phải lướt qua hai điểm dừng – phát hiện p-en-a-19).
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const LESSON_ID = 'a1-basic-greetings'
const UNIT_ID = 'a1-greetings'

// Cùng danh sách route với bộ chụp ảnh điện thoại (scripts/ui-shots-phone.cjs)
const ROUTES: Record<'english' | 'istqb' | 'code', string[]> = {
  english: [
    '/',
    '/learn',
    '/review',
    '/tutor',
    '/stats',
    '/coach/reports',
    '/settings',
    '/journey',
    '/journey/onboarding',
    '/journey/assessment',
    '/journey/roadmap',
    '/journey/course',
    `/journey/course/${LESSON_ID}`,
    `/journey/test?unit=${UNIT_ID}`,
    '/journey/test?level=A1',
    '/vocab',
    '/vocab/add',
    '/vocab/levels',
    '/vocab/practice',
    '/vocab/dictionary',
    '/grammar',
    '/grammar/gr-to-be',
    '/reading',
    '/reading/rd-a1-new-neighbour',
    '/listening',
    '/listening/ls-a1-directions',
    '/voa',
    '/voa/voa-l1-01',
    '/stories',
    '/stories/the-lost-key',
    '/speaking',
    '/speaking/practice/sp-shadow-greetings',
    '/speaking/pronunciation',
    '/speaking/pronunciation/m1-theory',
    '/speaking/history',
    '/writing',
    '/writing/write',
    '/writing/history',
    '/ielts',
    '/ielts/mock/1',
    '/ielts/test/listening/lt_test_1',
    '/ielts/test/reading/rt_academic_1',
    '/ielts/test/writing/wp_core_ac1_bar_transport_modes',
    '/ielts/test/speaking/set_festival_celebration_801',
    '/ielts/history',
    '/adventure',
    '/coach',
    '/coach/ask',
    '/coach/schedule',
  ],
  istqb: [
    '/istqb',
    '/istqb/practice',
    '/istqb/exam',
    '/istqb/learn',
    '/istqb/learn/FL-1.1.1',
    '/istqb/glossary',
    '/istqb/history',
    '/istqb/dashboard',
    '/istqb/dashboard?tab=chapters',
    '/istqb/dashboard?tab=gaps',
    '/istqb/reports',
    '/istqb/tutor',
    '/istqb/bank',
  ],
  code: [
    '/code',
    '/code/course',
    '/code/course/placement',
    '/code/course/ex/lasagna',
    '/code/learn',
    '/code/learn/values',
    '/code/practice',
    '/code/mock',
    '/code/history',
  ],
}

interface Problems {
  unnamed: string[]
  nested: string[]
}

// Quét trang hiện tại: phần tử điều khiển thiếu tên, và phần tử bấm được lồng trong phần tử bấm được khác
function scan(page: Page): Promise<Problems> {
  return page.evaluate(() => {
    const CONTROL =
      'button, a[href], [role=button], [role=link], [role=switch], [role=tab], [role=checkbox], [role=radio], input:not([type=hidden]):not([type=file]), select, textarea'
    const INTERACTIVE = 'button, a[href], [role=button], [role=link], [role=switch], [role=tab]'
    // Tên đọc được: aria-label/labelledby, title, <label> gắn kèm, chữ bên trong hoặc ảnh có alt
    const named = (el: Element): boolean => {
      if (el.getAttribute('aria-label')?.trim() || el.getAttribute('title')?.trim()) return true
      const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? []
      if (ids.some((id) => document.getElementById(id)?.textContent?.trim())) return true
      const id = el.getAttribute('id')
      if (id && document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent?.trim()) return true
      if (el.closest('label')?.textContent?.trim()) return true
      // Ô nhập chỉ có placeholder thì trình đọc màn hình không chắc đọc: phải có nhãn thật
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return false
      return !!(el as HTMLElement).innerText?.trim() || !!el.querySelector('img[alt]:not([alt=""])')
    }
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect()
      return (
        r.width > 0 &&
        r.height > 0 &&
        getComputedStyle(el).visibility !== 'hidden' &&
        !el.closest('[aria-hidden="true"], [inert]') &&
        // Nội dung của <details> đang đóng không hiện
        !el.closest('details:not([open]) > :not(summary)')
      )
    }
    const describe = (el: Element) => `${location.hash} ${el.outerHTML.replace(/\s+/g, ' ').slice(0, 180)}`
    const controls = [...document.querySelectorAll(CONTROL)].filter(visible)
    return {
      unnamed: controls.filter((el) => !named(el)).map(describe),
      nested: [...document.querySelectorAll(INTERACTIVE)]
        .filter(visible)
        .filter((el) => el.parentElement?.closest(INTERACTIVE))
        .map(describe),
    }
  })
}

for (const mode of ['english', 'istqb', 'code'] as const) {
  test(`${mode}: mọi điều khiển đang hiện có tên truy cập, không có nút lồng trong liên kết`, async ({ phone }) => {
    test.setTimeout(240_000)
    const { page } = phone
    await phone.open(ROUTES[mode][0] ?? '/')
    const all: Problems = { unnamed: [], nested: [] }
    for (const route of ROUTES[mode]) {
      await phone.go(route)
      await expect(page.locator('main').first()).toBeVisible()
      // Chờ dữ liệu của trang (đọc từ kho cục bộ, không mạng) và hoạt ảnh mở trang
      await page.waitForTimeout(500)
      const p = await scan(page)
      all.unnamed.push(...p.unnamed)
      all.nested.push(...p.nested)
    }
    expect(all).toEqual({ unnamed: [], nested: [] })
    expect(phone.errors).toEqual([])
  })
}

// Trang kết quả ISTQB (route có mã lượt làm): đề chuẩn và bài luyện của bộ dữ liệu mẫu
test('istqb: trang kết quả đề chuẩn và bài luyện có tên truy cập, không lồng nhau', async ({ phone }) => {
  const { page } = phone
  const attempts = phone.fx.datasets.main
    .filter((r) => r.tbl === 'istqb_attempts')
    .map((r) => JSON.parse(String(r.data.data)) as { id: string; mode: string })
  const ids = ['standard', 'adaptive'].map((m) => attempts.filter((a) => a.mode === m).at(-1)?.id)
  expect(ids.every(Boolean)).toBe(true)
  await phone.open('/istqb')
  const all: Problems = { unnamed: [], nested: [] }
  for (const id of ids) {
    await phone.go(`/istqb/result/${id}`)
    await expect(page.getByTestId('istqb-score-card')).toBeVisible()
    await page.waitForTimeout(500)
    const p = await scan(page)
    all.unnamed.push(...p.unnamed)
    all.nested.push(...p.nested)
  }
  expect(all).toEqual({ unnamed: [], nested: [] })
  expect(phone.errors).toEqual([])
})
