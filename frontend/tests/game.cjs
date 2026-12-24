const { chromium } = require('playwright')
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const url = process.env.GAME_URL || 'http://127.0.0.1:5173'
let browser
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
})
after(async () => browser?.close())
async function open(t, setup) {
  const page = await browser.newPage({
    viewport: { width: Number(process.env.VIEW_WIDTH || 1280), height: 900 },
  })
  t.after(() => page.close())
  page.setDefaultTimeout(3500)
  if (setup) await page.addInitScript(setup)
  await page.goto(url)
  await page.waitForSelector('#animals button')
  return page
}
test('缓存不可读时仍可启动', async (t) => {
  await open(t, () =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked')
      },
    }),
  )
})
test('损坏的最近列表不会阻止打开存档', async (t) => {
  const p = await open(t, () => (localStorage.recent = '{'))
  await p.click('#world')
  assert.equal(await p.isVisible('dialog'), true)
})
test('缓存写入失败后标题和实际推进目标一致', async (t) => {
  const p = await open(t)
  await p.click('#world')
  await p.evaluate(
    () =>
      (Storage.prototype.setItem = () => {
        throw new DOMException('full', 'QuotaExceededError')
      }),
  )
  await p.fill('#name', '新草地')
  const created = p.waitForResponse(
    (r) => r.url().endsWith('/api/worlds') && r.status() === 201,
  )
  await p.click('#create')
  const { id } = await (await created).json()
  await p.waitForSelector('dialog', { state: 'hidden' })
  assert.match(await p.innerText('#world'), /新草地/)
  const r = await p.waitForRequest((r) => r.method() === 'POST')
  assert.ok(r.url().endsWith('/worlds/' + id + '/game'))
})
test('编号回车只读取存档', async (t) => {
  const p = await open(t)
  await p.click('#world')
  const id = await p.evaluate(() => localStorage.world)
  await p.fill('#id', id)
  const request = p.waitForRequest((r) => r.url().includes('/api/worlds'))
  await p.press('#id', 'Enter')
  const r = await request
  assert.equal(r.method(), 'GET')
  assert.ok(r.url().endsWith('/worlds/' + id))
})
test('连续操作时模拟照常推进，暂停时停止推进', async (t) => {
  const p = await open(t)
  await p.getByText('树苗', { exact: true }).click()
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  const initial = await p.innerText('#time')
  for (let i = 0; i < 7; i++) {
    await c.click({
      position: { x: (box.width * 9) / 288, y: (box.height * 59) / 212 },
    })
    await p.waitForTimeout(200)
  }
  assert.notEqual(await p.innerText('#time'), initial)
  await p.click('#pause')
  const paused = await p.innerText('#time')
  await p.waitForTimeout(1100)
  assert.equal(await p.innerText('#time'), paused)
})
