// Gõ nhanh trong trình soạn Java lúc máy chậm: không ký tự nào bị bản dữ liệu cũ hơn ghi đè
import { expect, test } from '@playwright/test'
import { launchApp, switchMode, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.evaluate(async () => {
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['movies'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    })
    await window.lq.invoke('journey:placementSkip')
  })
  await lq.page.reload()
})
test.afterAll(async () => {
  await lq?.close()
})

test('Java editor keeps every character typed while the app is slow', async () => {
  test.setTimeout(60_000)
  const { page } = lq
  await page.evaluate(() => (window.location.hash = '#/'))
  await switchMode(page, 'code')
  await page.evaluate(() => (window.location.hash = '#/code/lasagna'))
  await page.getByTestId('code-to-tasks').click()
  const lines = page.locator('.monaco-editor .view-lines').first()
  await expect(lines).toBeVisible()
  await lines.click()
  await page.keyboard.press('Control+Home')
  const text = '//' + 'abcdefghijklmnopqrstuvwxyz0123456789'.repeat(2)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 })
  await page.keyboard.type(text, { delay: 25 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  await page.keyboard.press('Enter')
  await expect(lines).toContainText(text)
})
