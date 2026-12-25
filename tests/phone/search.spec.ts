// Tìm kiếm ngoại tuyến trên điện thoại (GĐ3): gõ không dấu ra kết quả, giữ từ khóa khi quay lại, mở đúng thuật ngữ, "Mở gần đây"
import { expect, test } from './phone'

test.describe('Tìm kiếm điện thoại', () => {
  test('gõ nhanh không mất chữ, mở kết quả rồi quay lại vẫn giữ từ khóa', async ({ phone }) => {
    const { page } = phone
    await phone.open('/')
    await page.getByTestId('header-search').click()
    const input = page.getByTestId('search-input')
    await expect(input).toBeFocused()
    await input.pressSequentially('ngu phap tieng anh', { delay: 5 })
    await expect(input).toHaveValue('ngu phap tieng anh')
    await input.fill('ngu phap')
    const first = page.getByTestId('search-group-current').getByTestId('search-result').first()
    await expect(first).toContainText('Ngữ pháp')
    await first.click()
    await expect(page).toHaveURL(/#\/grammar$/)
    await page.goBack()
    await expect(input).toHaveValue('ngu phap')
    await page.getByTestId('search-clear').click()
    await expect(page.getByTestId('search-recent').getByTestId('search-result')).toHaveCount(1)
    await page.getByTestId('search-clear-recent').click()
    await expect(page.getByTestId('search-recent')).toHaveCount(0)
  })

  test('nội dung học tải xong thì tìm được bài học; thuật ngữ ISTQB mở đúng mục', async ({ phone }) => {
    const { page } = phone
    await phone.open('/search?q=regression%20testing')
    const term = page
      .getByTestId('search-result')
      .filter({ hasText: /^regression testing/i })
      .first()
    await expect(term).toBeVisible()
    await expect(page.getByTestId('search-group-other')).toBeVisible()
    await term.click()
    await expect(page).toHaveURL(/\/istqb\/glossary\?term=/)
    const slug = decodeURIComponent(new URL(page.url()).hash.split('term=')[1] ?? '')
    await expect(page.locator(`#term-${slug}`)).toBeInViewport()
    await expect(page.locator(`#term-${slug} [aria-expanded="true"]`)).toBeVisible()
  })

  test('không có kết quả thì hiện hướng dẫn', async ({ phone }) => {
    await phone.open('/search?q=zzqqxx')
    await expect(phone.page.getByText('zzqqxx')).toHaveCount(0)
    await expect(phone.page.getByTestId('page-search')).toContainText(/Không tìm thấy|Không có kết quả|Chưa tìm thấy/)
  })
})
