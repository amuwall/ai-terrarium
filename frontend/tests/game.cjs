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
test('生态地图、性格存档和纪念册', async (t) => {
  const errors = []
  const p = await open(t)
  p.on('pageerror', e => errors.push(e.message))
  await p.click('#pause')
  assert.match(await p.innerText('#climate'), /春季/)
  const saved = p.waitForResponse(r => r.request().postDataJSON()?.Tool === '性格')
  await p.selectOption('#trait', '活泼')
  assert.equal((await saved).status(), 200)
  await p.reload()
  await p.waitForSelector('#animals button')
  assert.equal(await p.inputValue('#trait'), '活泼')
  await p.click('#past')
  assert.match(await p.innerText('#log'), /离世/)
  await p.getByText('松鼠', { exact: true }).click()
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  await c.click({ position: { x: box.width * 9 / 288, y: box.height * 59 / 212 } })
  await p.waitForSelector('#animals button:nth-child(5)')
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
})
test('空世界仍能查看纪念册并重新引入动物', async (t) => {
  const p = await open(t)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.route('**/game', async route => {
    const response = await route.fetch()
    const game = await response.json()
    game.Animals = game.Animals.filter(a => a.Kind === '松鼠')
    game.Memorial = ['第 12 天 · 小白走完了一生。']
    await route.fulfill({ response, json: game })
  })
  await p.reload()
  await p.waitForSelector('#custom', { state: 'hidden' })
  await p.click('#pause')
  await p.click('#past')
  assert.match(await p.innerText('#log'), /小白/)
  await p.getByText('松鼠', { exact: true }).click()
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  await c.click({ position: { x: box.width * 9 / 288, y: box.height * 59 / 212 } })
  await p.waitForSelector('#animals button')
  assert.match(await p.innerText('#info'), /松鼠/)
  assert.deepEqual(errors, [])
})

test('推进响应保留等待期间新选中的动物', async (t) => {
  const p = await open(t)
  const initial = await p.innerText('#time')
  await p.route('**/game', async route => {
    const response = await route.fetch()
    await p.click('#pause')
    await p.click('#animals button:nth-child(2)')
    assert.match(await p.innerText('#info'), /赤尾/)
    await route.fulfill({ response })
  }, { times: 1 })
  await p.waitForFunction(time => document.querySelector('#time').innerText !== time, initial)
  assert.match(await p.innerText('#info'), /赤尾/)
})

test('切换日志页签时只显示并选中对应记录', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  for (const [tab, content] of [
    ['story', /我来到/],
    ['past', /离世/],
    ['events', /小白来到/],
  ]) {
    await p.click('#' + tab)
    assert.equal(await p.locator('button.chosen').getAttribute('id'), tab)
    assert.match(await p.innerText('#log'), content)
  }
})

test('跟随镜头能点中小白、切换动物并在布置时回到全景', async (t) => {
  const p = await open(t)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.click('#pause')
  await p.click('#follow')
  assert.equal(await p.isVisible('#legend'), true)
  assert.equal(await p.getAttribute('#story', 'class'), 'chosen')
  assert.match(await p.innerText('#thought'), /小白/)
  await p.waitForTimeout(350)
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  await c.click({ position: { x: box.width / 2, y: box.height / 2 } })
  assert.equal(await p.innerText('#hint'), '小白')
  await p.click('#animals button:nth-child(2)')
  assert.match(await p.innerText('#thought'), /赤尾/)
  assert.equal(await p.getAttribute('#follow', 'aria-pressed'), 'true')
  await p.getByText('喂养', { exact: true }).click()
  assert.equal(await p.isVisible('#legend'), false)
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
})
