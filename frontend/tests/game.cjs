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
  p.on('pageerror', (e) => errors.push(e.message))
  await p.click('#pause')
  assert.match(await p.innerText('#climate'), /春季/)
  const saved = p.waitForResponse(
    (r) => r.request().postDataJSON()?.Tool === '性格',
  )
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
  await c.click({
    position: { x: (box.width * 9) / 288, y: (box.height * 59) / 212 },
  })
  await p.waitForSelector('#animals button:nth-child(5)')
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  )
  assert.deepEqual(errors, [])
})
test('空世界仍能查看纪念册并重新引入动物', async (t) => {
  const p = await open(t)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/game', async (route) => {
    const response = await route.fetch()
    const game = await response.json()
    game.Animals = game.Animals.filter((a) => a.Kind === '松鼠')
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
  await c.click({
    position: { x: (box.width * 9) / 288, y: (box.height * 59) / 212 },
  })
  await p.waitForSelector('#animals button')
  assert.match(await p.innerText('#info'), /松鼠/)
  assert.deepEqual(errors, [])
})

test('推进响应保留等待期间新选中的动物', async (t) => {
  const p = await open(t)
  const initial = await p.innerText('#time')
  await p.route(
    '**/game',
    async (route) => {
      const response = await route.fetch()
      await p.click('#pause')
      await p.click('#animals button:nth-child(2)')
      assert.match(await p.innerText('#info'), /赤尾/)
      await route.fulfill({ response })
    },
    { times: 1 },
  )
  await p.waitForFunction(
    (time) => document.querySelector('#time').innerText !== time,
    initial,
  )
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
  p.on('pageerror', (e) => errors.push(e.message))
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
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  )
  assert.deepEqual(errors, [])
})

test('手账和图鉴展示真实记录，照片可下载并按世界隔离', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.click('#story')
  await p.click('.cover')
  assert.match(await p.innerText('.book blockquote'), /我来到/)
  assert.equal(await p.locator('.book canvas').evaluate((c) => c.width), 126)
  await p.click('#back')
  await p.click('#guide')
  assert.match(await p.innerText('#pages'), /4 \/ 12/)
  await p.click('#back')
  await p.click('#photo')
  await p.waitForSelector('#pages img')
  assert.match(await p.innerText('#pages'), /小白/)
  const download = p.waitForEvent('download')
  await p.click('#pages a')
  assert.match((await download).suggestedFilename(), /\.png$/)
  await p.reload()
  await p.waitForSelector('#animals button')
  await p.click('#album')
  await p.waitForSelector('#pages img')
  await p.click('#back')
  await p.click('#world')
  await p.click('#create')
  await p.waitForSelector('#create', { state: 'hidden' })
  await p.click('#album')
  assert.match(await p.innerText('#pages'), /还没有照片/)
})

test('欣赏与拖动镜头不会误种植，退出后可回到全景', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.getByText('树苗', { exact: true }).click()
  const actions = []
  p.on('request', (r) => {
    if (r.method() === 'POST') actions.push(r.postDataJSON().Tool)
  })
  await p.click('#plus')
  assert.equal(await p.innerText('#zoom'), '2×')
  const canvas = p.locator('#landscape canvas')
  await canvas.scrollIntoViewIfNeeded()
  const box = await canvas.boundingBox()
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width / 4, box.y + box.height / 4, {
    steps: 8,
  })
  await p.mouse.up()
  await p.click('#quiet')
  await canvas.click()
  assert.equal(await p.isVisible('#tools'), false)
  await p.keyboard.press('Escape')
  await p.click('#zoom')
  assert.equal(await p.innerText('#zoom'), '1×')
  assert.deepEqual(actions, [])
})

test('引入的兔子在读档后保留配色和图鉴记录', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.locator('#tools').getByText('兔子', { exact: true }).click()
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  const updated = p.waitForResponse(
    (r) => r.request().postDataJSON()?.Tool === '兔子',
  )
  await c.click({
    position: { x: (box.width * 9) / 288, y: (box.height * 59) / 212 },
  })
  const game = await (await updated).json()
  const rabbit = game.Animals[4]
  assert.notEqual(rabbit.Coat, game.Animals[0].Coat)
  assert.equal(
    rabbit.Sketches[0].Subjects.find((a) => a.Name === rabbit.Name).Coat,
    rabbit.Coat,
  )
  const icon = () =>
    p
      .locator('#animals button:nth-child(5) canvas')
      .evaluate((c) => c.toDataURL())
  const before = await icon()
  await p.reload()
  assert.equal(await icon(), before)
  await p.click('#guide')
  assert.match(await p.innerText('#pages'), /兔子\s+2 只在此/)
})

test('大量事件留在滚动日志里，不把地图卡片拉出大段空白', async (t) => {
  const p = await open(t)
  await p.route('**/game', async (route) => {
    const response = await route.fetch()
    const game = await response.json()
    game.Events = Array.from(
      { length: 30 },
      (_, i) =>
        '第 ' + (i + 1) + ' 天 · 走过河岸，遇见了喜欢树下乘凉的小松鼠。',
    )
    await route.fulfill({ response, json: game })
  })
  await p.reload()
  await p.waitForSelector('#log p:nth-child(30)')
  const result = await p.evaluate(() => {
    const log = document.getElementById('log')
    return [
      log.clientHeight,
      log.scrollHeight,
      document.querySelector('section').getBoundingClientRect().bottom -
        document.querySelector('.hint').getBoundingClientRect().bottom,
    ]
  })
  assert.ok(result[0] < result[1], result.join(' / '))
  assert.ok(result[2] < 180, result.join(' / '))
})

async function challenge(p, mode) {
  await p.click('#challenges')
  await p.selectOption('#mode', mode)
  await p.fill('#name', mode)
  await p.click('#create')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.match(await p.innerText('#objective'), new RegExp(mode))
  assert.match(await p.innerText('#pause'), /继续/)
  return p.evaluate(() => localStorage.world)
}

async function command(p, button, tool) {
  const updated = p.waitForResponse(
    (r) =>
      r.url().endsWith('/game') &&
      r.request().method() === 'POST' &&
      r.request().postDataJSON().Tool === tool,
  )
  await p.click(button)
  const r = await updated
  assert.equal(r.status(), 200)
  return r.json()
}

test('湿地复苏保存筑坝前后现场，日记可定位回放，问答与阅读均不改档', async (t) => {
  const p = await open(t)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const first = await p.evaluate(() => localStorage.world)
  const id = await challenge(p, '湿地复苏')
  assert.notEqual(first, id)
  let g
  for (let i = 0; i < 4; i++) g = await command(p, '#step', '推进')
  assert.equal(g.Tiles[72], '木坝')
  assert.equal(g.Almanac[0].Dams, 1)
  assert.equal(g.Archive, undefined)
  await p.reload()
  await p.waitForSelector('#animals button')
  await p.click('#story')
  await p.click('.cover')
  await p.waitForSelector('.book blockquote')
  assert.match(await p.innerText('.book blockquote'), /木坝/)
  await p.getByText('▶ 回放这一刻', { exact: true }).click()
  await p.waitForSelector('.reel canvas')
  const frame = () => p.locator('.reel canvas').evaluate((c) => c.toDataURL())
  const before = await frame()
  await p.locator('.reel input').press('End')
  assert.notEqual(await frame(), before)
  assert.match(await p.innerText('.captions'), /木坝/)
  await p.click('.reel .pager button:first-child')
  assert.equal(await p.locator('.reel input').inputValue(), '3')
  await p.getByText('‹ 回到手账', { exact: true }).click()
  await p.waitForSelector('.book')
  await p.click('#back')
  await p.click('#ask')
  await p.click('.questions button:first-child')
  await p.waitForSelector('.messages small')
  assert.match(await p.innerText('.messages'), /池塘/)
  await p.click('#back')
  await p.click('#nature')
  await p.waitForSelector('.almanac')
  assert.match(await p.innerText('.almanac'), /1 座木坝/)
  await p.click('#back')
  const after = await (
    await p.request.get(url + '/api/worlds/' + id + '/game')
  ).json()
  assert.deepEqual(after, g)
  await p.click('#world')
  await p.click('#recent button:nth-child(2)')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.equal(await p.isVisible('#quest'), false)
  assert.equal(await p.evaluate(() => localStorage.world), first)
  assert.deepEqual(errors, [])
})

test('无人干预可逐日快进，不能偷偷喂养，失败后重新开放沙盒', async (t) => {
  const p = await open(t)
  await challenge(p, '无人干预')
  await command(p, '#startWatch', '开始观察')
  await p.waitForSelector('#advanceDay')
  await p.click('#pause')
  assert.ok(await p.locator('#trait').isDisabled())
  assert.ok(
    await p.locator('#tools').getByText('喂养', { exact: true }).isDisabled(),
  )
  const first = await command(p, '#advanceDay', '静观一天')
  assert.equal(first.Tick, 120)
  await p.reload()
  await p.waitForSelector('#advanceDay')
  assert.ok(
    await p.locator('#tools').getByText('树苗', { exact: true }).isDisabled(),
  )
  let g = first
  for (let i = 1; i < 12 && g.Challenge.Status === '进行中'; i++)
    g = await command(p, '#advanceDay', '静观一天')
  assert.equal(g.Challenge.Status, '未达成')
  await p.waitForSelector('#advanceDay', { state: 'hidden' })
  assert.match(await p.innerText('#objective'), /未达成/)
  assert.ok(
    await p.locator('#tools').getByText('兔子', { exact: true }).isEnabled(),
  )
})

test('亲子家族树可切换成员并回到选中动物', async (t) => {
  const p = await open(t)
  const id = await challenge(p, '最后的兔子')
  assert.equal(
    await p.locator('#tools').getByText('兔子', { exact: true }).isDisabled(),
    true,
  )
  const endpoint = url + '/api/worlds/' + id + '/game'
  let g = await (await p.request.get(endpoint)).json()
  for (let i = 0; i < 240 && g.Animals.length === 2; i++) {
    let r = await p.request.post(endpoint, {
      data: { Tool: '推进', Revision: g.Revision },
    })
    if (r.status() === 429) {
      await p.waitForTimeout(120)
      continue
    }
    assert.equal(r.status(), 200)
    g = await r.json()
  }
  assert.equal(g.Animals.length, 3)
  await p.reload()
  await p.waitForSelector('#animals button:nth-child(3)')
  await p.click('#family')
  await p.waitForSelector('.relatives button')
  const child = g.Animals[2].Name
  await p
    .locator('.family')
    .getByRole('button', { name: child, exact: true })
    .click()
  assert.match(await p.innerText('.member'), new RegExp(child))
  assert.match(await p.innerText('.relatives:first-child'), /小灰/)
  assert.match(await p.innerText('.family blockquote'), /小白|小灰/)
  await p.click('.member button')
  assert.match(await p.innerText('#info'), new RegExp(child))
  assert.equal(await p.isVisible('#notebook'), false)
})
test('环境声需要主动开启，实际产生信号并能静音和关闭', async (t) => {
  const p = await open(t, () => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination instanceof AudioDestinationNode) {
        window.soundContext = this.context
        window.meter = this.context.createAnalyser()
        connect.call(this, window.meter)
        window.readLevel = () => {
          const samples = new Float32Array(window.meter.fftSize)
          window.meter.getFloatTimeDomainData(samples)
          return Math.max(...samples.map(Math.abs))
        }
      }
      return connect.call(this, destination, ...args)
    }
  })
  assert.equal(await p.evaluate(() => !!window.soundContext), false)
  await p.click('#pause')
  await p.click('#sound')
  await p.waitForFunction(() => window.readLevel?.() > 0.0001)
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'true')
  await p.locator('#volume').press('Home')
  await p.waitForFunction(() => window.readLevel() < 0.00001)
  await p.locator('#volume').press('End')
  await p.waitForFunction(() => window.readLevel() > 0.0001)
  await p.click('#sound')
  await p.waitForFunction(() => window.soundContext.state === 'suspended')
  assert.equal(await p.isVisible('#volume'), false)
})

test('挑战列表加载中不可误建自由世界，切换入口不覆盖玩家对玩法的选择', async (t) => {
  const p = await open(t)
  let resolve
  const promise = new Promise((complete) => {
    resolve = complete
  })
  await p.route('**/api/modes', async (route) => {
    await promise
    await route.continue()
  })
  await p.click('#challenges')
  const disabled = await p.locator('#create').isDisabled()
  await p.click('#close')
  await p.click('#world')
  resolve()
  await p.waitForSelector('#mode option:nth-child(8)', { state: 'attached' })
  assert.equal(await p.inputValue('#mode'), '')
  assert.equal(disabled, true)
  assert.equal(await p.locator('#create').isEnabled(), true)
})

test('挑战画册和选择框同步，命名保留，进度显示所有任务', async (t) => {
  const p = await open(t)
  await p.click('#challenges')
  await p.waitForSelector('#scenarios button')
  assert.equal(await p.locator('#scenarios canvas').count(), 6)
  await p
    .locator('#scenarios')
    .getByRole('button', { name: '湿地复苏' })
    .click()
  assert.equal(await p.inputValue('#mode'), '湿地复苏')
  assert.equal(await p.inputValue('#name'), '湿地复苏')
  await p.fill('#name', '初春的花园')
  await p.selectOption('#mode', '荒芜之地')
  assert.match(await p.innerText('#scenarios [aria-pressed=true]'), /荒芜之地/)
  assert.equal(await p.inputValue('#name'), '初春的花园')
  await p.click('#create')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.match(await p.innerText('#world'), /初春的花园/)
  assert.match(await p.innerText('#objective'), /0\s*\/\s*2/)
  assert.equal(await p.locator('#requirements progress').count(), 2)
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  )
})

test('触屏在挑战目标收起后仍能准确引入青蛙，通关后自动暂停并回顾', async (t) => {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  t.after(() => p.close())
  p.setDefaultTimeout(4500)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(url)
  await p.waitForSelector('#animals button')
  await p.tap('#challenges')
  await p.locator('#scenarios').getByRole('button', { name: '湿地复苏' }).tap()
  await p.tap('#create')
  await p.waitForSelector('#mission')
  await p.tap('#mission')
  await p.locator('#tools').getByText('青蛙', { exact: true }).tap()
  const c = p.locator('#landscape canvas')
  await c.scrollIntoViewIfNeeded()
  const b = await c.boundingBox()
  const placed = p.waitForResponse(
    (r) => r.url().endsWith('/game') && r.request().method() === 'POST',
  )
  await c.tap({
    position: {
      x: (b.width * (9 * 18 + 9)) / 288,
      y: (b.height * (5 * 18 + 59)) / 212,
    },
  })
  let g = await (await placed).json()
  assert.equal(
    g.Animals?.[1]?.Pos,
    89,
    JSON.stringify(g.Animals?.[1] ?? g.error),
  )
  for (let i = 0; i < 40 && g.Challenge.Status === '进行中'; i++)
    g = await command(p, '#step', '推进')
  assert.equal(g.Challenge.Status, '已完成')
  await p.waitForSelector('#results')
  assert.match(await p.innerText('#pause'), /继续/)
  assert.ok(await p.isVisible('#requirements'))
  await p.tap('#results')
  await p.waitForSelector('.reel')
  assert.match(await p.innerText('.captions'), /已完成/)
  assert.equal(await p.inputValue('.reelHeader select'), g.Animals[1].Name)
  await p.locator('.reel .pager button:nth-child(2)').tap()
  await p.waitForFunction(
    () => Number(document.querySelector('.reel input').value) > 0,
  )
  await p.tap('#back')
  assert.deepEqual(errors, [])
  await p.reload()
  await p.waitForSelector('#results')
  assert.match(await p.innerText('#objective'), /已完成/)
  const original = await p.evaluate(() => localStorage.world)
  await p.evaluate(() => localStorage.removeItem('recent'))
  await p.reload()
  await p.waitForSelector('#results')
  await p.tap('#challenges')
  await p.waitForSelector('#scenarios button[value="湿地复苏"] small')
  await p.tap('#scenarios button[value="湿地复苏"]')
  assert.match(
    await p.innerText('#resume'),
    new RegExp('#' + original + ' .*已完成'),
  )
  await p.tap('#resume')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.equal(await p.evaluate(() => localStorage.world), original)
})

test('推进时保留观察列表的键盘焦点和当前动物', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.click('#animals button:nth-child(3)')
  await p.locator('#animals button:nth-child(3)').focus()
  const updated = p.waitForResponse(
    (r) => r.url().endsWith('/game') && r.request().method() === 'POST',
  )
  await p.evaluate(() => document.querySelector('#step').click())
  await updated
  await p.waitForFunction(() =>
    document.querySelector('#time').textContent.includes('06:12'),
  )
  assert.equal(
    await p.evaluate(() => document.activeElement.textContent),
    '点点',
  )
  assert.match(await p.innerText('#info'), /点点/)
})

test('准备时间不被计入无人干预，开始后留出完整一步', async (t) => {
  const p = await open(t)
  await challenge(p, '无人干预')
  await p.waitForTimeout(1100)
  const commands = []
  p.on('request', (r) => {
    if (r.url().endsWith('/game') && r.method() === 'POST')
      commands.push(r.postDataJSON().Tool)
  })
  await command(p, '#startWatch', '开始观察')
  await p.waitForSelector('#advanceDay')
  await p.waitForTimeout(250)
  await p.click('#pause')
  assert.deepEqual(commands, ['开始观察'])
})

test('在保存过程中打开回放会等待新版本，合上后迟到的档案不替换自然志', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  let release
  const pending = new Promise((resolve) => {
    release = resolve
  })
  await p.route('**/game', async (route) => {
    const response = await route.fetch()
    await pending
    await route.fulfill({ response })
  })
  const versions = []
  p.on('request', (r) => {
    if (r.url().includes('/archive?'))
      versions.push(new URL(r.url()).searchParams.get('revision'))
  })
  await p.click('#step')
  await p.click('#replay')
  await p.waitForSelector('#notebook')
  assert.deepEqual(versions, [])
  release()
  await p.waitForSelector('.reel')
  assert.deepEqual(versions, ['1'])
  await p.click('#back')
  let finish
  const deferred = new Promise((resolve) => {
    finish = resolve
  })
  await p.route('**/archive?*', async (route) => {
    const response = await route.fetch()
    await deferred
    await route.fulfill({ response }).catch(() => {})
  })
  const requested = p.waitForRequest((r) => r.url().includes('/archive?'))
  await p.click('#replay')
  await requested
  await p.click('#back')
  await p.click('#nature')
  await p.waitForSelector('.almanac')
  finish()
  await p.waitForTimeout(180)
  assert.ok(await p.isVisible('.almanac'))
  assert.equal(await p.isVisible('.reel'), false)
})

test('浏览器没有音频接口仍可创建世界并进行离线问答', async (t) => {
  const p = await open(t, () =>
    Object.defineProperty(window, 'AudioContext', { value: undefined }),
  )
  await p.click('#pause')
  await p.click('#sound')
  await p.waitForFunction(() =>
    document.querySelector('#hint').textContent.includes('无法播放'),
  )
  assert.equal(await p.getAttribute('#sound', 'aria-pressed'), 'false')
  await challenge(p, '最后的兔子')
  await p.click('#ask')
  await p.locator('.questions button:nth-child(4)').click()
  await p.waitForSelector('.messages small')
  assert.match(await p.innerText('.messages'), /本地回答/)
  await p.click('#back')
  assert.equal((await command(p, '#step', '推进')).Tick, 1)
})

test('温馨乐园可正常观察，挑战目录异常时仍能创建自由沙盒', async (t) => {
  const p = await open(t)
  await p.route(
    '**/api/modes',
    (route) => route.fulfill({ status: 503, json: { error: 'busy' } }),
    { times: 1 },
  )
  await p.click('#challenges')
  await p.waitForSelector('#scenarios button')
  assert.equal(await p.isDisabled('#create'), true)
  await p.click('#close')
  await p.click('#world')
  await p.selectOption('#mode', '温馨乐园')
  await p.click('#create')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.match(await p.innerText('#objective'), /温馨乐园/)
  assert.ok(!(await p.isVisible('#mission')))
  await p.click('#world')
  await p.click('#create')
  await p.waitForSelector('#saves', { state: 'hidden' })
  assert.equal(await p.isVisible('#quest'), false)
})

test('同一步先筑坝再清空河道，回顾定位结局并保留原来的筑坝回放', async (t) => {
  const p = await open(t)
  const id = await challenge(p, '湿地复苏')
  let g
  for (let i = 0; i < 4; i++) g = await command(p, '#step', '推进')
  const endpoint = url + '/api/worlds/' + id + '/game'
  for (const [Cell, tile] of g.Tiles.entries()) {
    if (tile !== '河流' && tile !== '木坝') continue
    const result = await p.request.post(endpoint, {
      data: { Tool: '清除', Cell, Revision: g.Revision },
    })
    assert.equal(result.status(), 200)
    g = await result.json()
  }
  assert.equal(g.Challenge.Status, '未达成')
  assert.equal(g.Tick, 4)
  await p.reload()
  await p.waitForSelector('#results')
  await p.click('#results')
  await p.waitForSelector('.reel')
  assert.match(await p.innerText('.captions'), /已清除/)
  assert.equal(await p.locator('.clips button.active').count(), 1)
  await p
    .locator('.clips')
    .getByText(/用树枝筑起木坝/)
    .click()
  assert.match(await p.innerText('.captions'), /多了一方池塘/)
  assert.equal(await p.locator('.clips button.active').count(), 1)
})

test('纪录片自动运镜和退出保持选择、暂停及工具，摄影手册只统计镜头内动物', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.click('#animals button:nth-child(2)')
  const commands = []
  p.on('request', (r) => {
    if (r.method() === 'POST') commands.push(r.postDataJSON())
  })
  await p.click('#direct')
  await p.waitForSelector('#subtitles')
  assert.match(await p.innerText('#subtitles'), /小白|点点|赤尾|小青/)
  assert.equal(await p.isVisible('#tools'), false)
  await p.keyboard.press('Escape')
  assert.equal(await p.isVisible('#subtitles'), false)
  assert.equal(
    await p.getAttribute('#animals button:nth-child(2)', 'aria-pressed'),
    'true',
  )
  assert.match(await p.innerText('#pause'), /继续/)
  await p.click('#follow')
  await p.click('#photo')
  await p.waitForSelector('#pages img')
  assert.doesNotMatch(await p.innerText('#pages article p'), /四位伙伴/)
  await p.click('#back')
  await p.click('#zoom')
  await p.click('#photo')
  await p.waitForSelector('#pages img')
  assert.match(await p.innerText('#pages article'), /新发现 · .*四位伙伴/)
  await p.click('#back')
  await p.click('#album')
  assert.match(await p.innerText('#pages article'), /摄影手册\s+2 \/ 9/)
  assert.deepEqual(commands, [])
})

test('枫叶山谷的松鼠藏果写入绘本，能导出长图并读档查看', async (t) => {
  const p = await open(t)
  await p.click('#world')
  await p.selectOption('#mode', '枫叶山谷')
  await p.click('#create')
  await p.waitForSelector('#saves', { state: 'hidden' })
  await p.click('#pause')
  await command(p, '#step', '推进')
  const g = await command(p, '#step', '推进')
  assert.equal(g.Tiles[2], '藏果')
  await p.click('#story')
  await p.click('.cover')
  await p.waitForSelector('.book')
  assert.match(await p.innerText('.book blockquote'), /埋下/)
  const download = p.waitForEvent('download')
  await p.getByText('收藏绘本 · 下载长图').click()
  const file = await download
  assert.equal(file.suggestedFilename(), '栗子-Life Story.png')
  const buffer = require('node:fs').readFileSync(await file.path())
  assert.equal(buffer.readUInt32BE(16), 600)
  assert.ok(buffer.readUInt32BE(20) > 900)
  await p.reload()
  await p.waitForSelector('#animals button')
  await p.click('#pause')
  await p.click('#family')
  await p.getByText('翻开生命绘本').click()
  assert.match(await p.innerText('.book blockquote'), /埋下/)
})

test('静观一天后可以逐帧查看年内变迁，不写入回放动作', async (t) => {
  const p = await open(t)
  await challenge(p, '无人干预')
  await command(p, '#startWatch', '开始观察')
  await p.click('#pause')
  const g = await command(p, '#advanceDay', '静观一天')
  await p.click('#nature')
  await p.getByText('世界变迁 · 年度回顾').click()
  await p.waitForSelector('.yearbook')
  assert.match(await p.innerText('.yearbook strong'), /第 2 天/)
  await p.locator('.yearbook input').press('Home')
  assert.match(await p.innerText('.yearbook strong'), /第 1 天/)
  await p.getByText('播放变迁').click()
  await p.waitForFunction(
    () => document.querySelector('.yearbook input').value === '1',
  )
  await p.getByText('‹ 回到自然志').click()
  await p.waitForSelector('.almanac')
  await p.click('#back')
  const revision = await p.evaluate(
    async () =>
      (
        await (
          await fetch('/api/worlds/' + localStorage.world + '/game')
        ).json()
      ).Revision,
  )
  assert.equal(revision, g.Revision)
})

test('标题在深色背景上保持清晰，分类跳转可见，缩放时工具不遮挡地块', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  const contrast = await p.evaluate(() => {
    const brightness = (s) =>
      s
        .match(/\d+/g)
        .slice(0, 3)
        .reduce((v, n, i) => {
          const c = Number(n) / 255
          return (
            v +
            [0.2126, 0.7152, 0.0722][i] *
              (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
          )
        }, 0.05)
    return (
      brightness(getComputedStyle(document.querySelector('nav b')).color) /
      brightness(
        getComputedStyle(document.querySelector('header')).backgroundColor,
      )
    )
  })
  assert.ok(contrast >= 4.5, 'title contrast ' + contrast)
  await p.getByText('新伙伴', { exact: true }).click()
  assert.ok(
    await p.evaluate(() => {
      const clip = document.getElementById('tools').getBoundingClientRect()
      const fish = Array.from(document.querySelectorAll('#tools button'))
        .find((b) => b.textContent === '小鱼')
        .getBoundingClientRect()
      return fish.left >= clip.left - 1 && fish.right <= clip.right + 1
    }),
  )
  await p.click('#plus')
  const map = await p.locator('#landscape').boundingBox(),
    lens = await p.locator('#lens').boundingBox()
  assert.ok(lens.y + lens.height <= map.y)
})

test('纪录片中拖动不改变退出后的手动镜头', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.click('#plus')
  const canvas = p.locator('#landscape canvas')
  const inspect = async () => {
    await p.waitForTimeout(200)
    await canvas.click()
    return p.innerText('#hint')
  }
  const before = await inspect()
  assert.match(before, /第 .* 列第 .* 行/)
  await p.click('#direct')
  await p.waitForSelector('#subtitles')
  const box = await canvas.boundingBox()
  const y = box.y + box.height / 2
  await p.mouse.move(box.x + box.width / 2, y)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.8, y, { steps: 12 })
  await p.mouse.up()
  await p.keyboard.press('Escape')
  assert.equal(await inspect(), before)
  assert.equal(await p.innerText('#zoom'), '2×')
})

test('秋日储粮按快门时的季节判定，即使入冬仍保留藏果动作', async (t) => {
  const p = await open(t)
  for (const season of ['冬', '秋']) {
    await p.route('**/game', async (route) => {
      const response = await route.fetch()
      const g = await response.json()
      g.Tick = season === '冬' ? 720 : 719
      g.Season = season
      g.Weather = season === '冬' ? '雪' : '风暴'
      Object.assign(g.Animals[0], { Kind: '松鼠', Action: '藏果' })
      await route.fulfill({ response, json: g })
    })
    await p.reload()
    await p.waitForSelector('#animals button')
    await p.click('#pause')
    await p.click('#photo')
    await p.waitForSelector('#pages img')
    const badges = await p.locator('#pages article .seen').allTextContents()
    assert.equal(badges.includes('秋日储粮'), season === '秋')
    await p.click('#back')
    await p.unroute('**/game')
  }
})

test('景观工具可以架桥、还原水面并迎来定居的蝴蝶', async (t) => {
  const p = await open(t)
  await p.click('#pause')
  await p.getByText('景观', { exact: true }).click()
  const c = p.locator('#landscape canvas')
  const box = await c.boundingBox()
  async function place(tool) {
    await p.locator('#tools').getByText(tool, { exact: true }).click()
    const response = p.waitForResponse(
      (r) => r.request().postDataJSON()?.Tool === tool,
    )
    await c.click({
      position: { x: (box.width * 9) / 288, y: (box.height * 59) / 212 },
    })
    const r = await response
    assert.equal(r.status(), 200)
    return r.json()
  }
  await place('池塘')
  assert.equal((await place('木桥')).Tiles[0], '池上木桥')
  assert.equal((await place('清除')).Tiles[0], '池塘')
  await place('清除')
  let g = await place('花园')
  while (g.Tick < 15) g = await command(p, '#step', '推进')
  const guest = g.Animals.find((a) => a.Guest)
  assert.equal(guest?.Kind, '蝴蝶')
  await p.reload()
  await p.waitForSelector('#animals button')
  await p.locator('#animals').getByText(guest.Name, { exact: true }).click()
  assert.match(await p.innerText('body'), /野生访客/)
})
