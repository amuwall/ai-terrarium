import './style.css'
import { formatTime, lifeStage, ticksPerDay } from './game/time'
import * as api from './api/worlds'
import { startScene } from './game/meadow'
import { sprite } from './game/sprites'

const el = (id: string) => document.getElementById(id)!
const dialog = document.querySelector('dialog')!
let world: api.World, state: api.Game
const logTabs = ['events', 'story', 'past'] as const
let logTab: (typeof logTabs)[number] = 'events'
let selected = 0,
  tool = '观察',
  paused = false,
  speed = 1,
  busy = false
let following = false
let timer: number
let nextTick = 0

function lastWorld() {
  try {
    const id = Number(localStorage.getItem('world'))
    if (Number.isSafeInteger(id) && id > 0) return id
  } catch {
    // Storage can be disabled independently of the game API.
  }
}

function recentWorlds(): api.World[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem('recent') || '[]')
    if (Array.isArray(data))
      return data
        .filter(
          (w) =>
            Number.isSafeInteger(w?.id) &&
            w.id > 0 &&
            typeof w.name === 'string',
        )
        .slice(0, 6)
  } catch {
    // Invalid or unavailable browser cache. SQLite still owns the saves.
  }
  return []
}

let recent = recentWorlds()
function remember(next: api.World) {
  recent = [next, ...recent.filter((w) => w.id !== next.id)].slice(0, 6)
  try {
    localStorage.setItem('world', String(next.id))
    localStorage.setItem('recent', JSON.stringify(recent))
  } catch {
    el('hint').textContent =
      '浏览器无法记录最近存档，请记下世界编号 #' + next.id
  }
}

const draw = startScene((p) => {
  if (!state) return
  const i = state.Animals.findIndex((a) => a.Pos === p)
  if (tool === '观察') {
    if (i >= 0) {
      selected = i
      render()
    }
    el('hint').textContent =
      state.Animals[i]?.Name || state.Tiles[p] || '空地 · 可种植或挖池塘'
  } else void act(tool, p)
})
function button(
  label: string,
  icon: string,
  active: boolean,
  onClick: () => void,
) {
  const b = document.createElement('button')
  b.append(sprite(icon), label)
  b.classList.toggle('active', active)
  b.onclick = onClick
  return b
}
function tools() {
  el('tools').replaceChildren(
    ...[
      '观察',
      '喂养',
      '青草',
      '胡萝卜',
      '鲜花',
      '树苗',
      '池塘',
      '兔子',
      '狐狸',
      '蝴蝶',
      '青蛙',
      '松鼠',
      '清除',
    ].map((k) =>
      button(k, k, k === tool, () => {
        tool = k
        if (following && k !== '观察') {
          following = false
          render()
        }
        tools()
      }),
    ),
  )
  el('hint').textContent =
    tool === '观察'
      ? '点击动物查看状态，点击地块查看资源'
      : tool === '喂养'
        ? '点击饥饿的动物喂食'
        : tool === '清除'
          ? '点击地块清除资源'
          : '点击空地放置' + tool
}
const follow = el('follow') as HTMLButtonElement
follow.onclick = () => {
  following = !following
  if (following) {
    tool = '观察'
    tools()
    logTab = 'story'
  }
  render()
}

function thought(a: api.Animal) {
  if (a.Action === '躲避') return '狐狸就在旁边，快跑！'
  if (state.Tick < a.GriefUntil) return '我有点想念' + a.Missed + '。'
  if (a.Thought) return a.Thought
  switch (a.Action) {
    case '休息': return '有些累了，歇一会儿吧。'
    case '进食': case '捕食': return '吃饱一点才有力气。'
    case '追踪猎物': return '我在找猎物的踪迹。'
    case '觅食': return '肚子饿了，去找点吃的。'
    case '靠近同伴': case '陪伴': return '想和同伴待在一起。'
    case '栖息': return '去找个舒服的地方。'
    default: return a.Goal === '寻找食物' ? '哪里能找到吃的呢？' : '看看周围有什么。'
  }
}

function render() {
  const animal = state.Animals[selected]
  follow.disabled = !animal
  follow.textContent = following ? '退出跟随' : '跟随观察'
  follow.setAttribute('aria-pressed', String(following))
  el('legend').hidden = !following
  el('thought').hidden = !animal
  el('thought').textContent = animal ? animal.Name + '　「' + thought(animal) + '」' : ''
  draw(state, selected, following)
  el('climate').textContent = (state.Season || '春') + '季　·　' + (state.Weather || '晴')
  el('time').textContent = formatTime(state.Tick)
  el('ai').textContent = state.AI
  el('count').textContent = state.Animals.length + ' 只动物'
  el('animals').replaceChildren(
    ...state.Animals.map((a, i) =>
      button(a.Name, a.Kind, i === selected, () => {
        selected = i
        render()
      }),
    ),
  )
  const a = state.Animals[selected]
  renderAnimal(a)
  renderLog(a)
}

function renderAnimal(a: api.Animal | undefined) {
  const info = el('info')
  el('custom').hidden = !a
  if (!a) {
    info.textContent = '这里暂时没有动物，可以从工具栏引入。'
    return
  }
  const trait = el('trait') as HTMLSelectElement
  trait.value = a.Trait
  trait.onchange = () => void act('性格', a.Pos, trait.value)
  const head = document.createElement('strong')
  head.textContent = a.Name + ' · ' + a.Kind + '　' + a.Trait + '　' + a.Action
  const age = document.createElement('p')
  const friends = Object.keys(a.Friends).filter((k) => a.Friends[k] >= 5)
  age.textContent =
    '年龄 ' +
    Math.floor(a.Age / ticksPerDay) +
    ' 天　朋友 ' +
    (friends.join('、') || '暂无')
  const detail = document.createElement('p')
  detail.textContent = [
    lifeStage(a.Age),
    a.Goal || '观察环境',
    a.Parents && '父母 · ' + a.Parents.join('、'),
    a.Helper && '曾获帮助 · ' + a.Helper,
    a.Rival && '曾竞争 · ' + a.Rival,
    a.Visited && '足迹 · ' + a.Visited.join('、'),
  ].filter(Boolean).join('　')
  info.replaceChildren(head, age, detail)
  for (const [key, v] of Object.entries({
    生命: a.Health,
    饥饿: a.Hunger,
    能量: a.Energy,
    心情: a.Mood,
    信任: a.Affinity,
  })) {
    const row = document.createElement('div')
    const bar = document.createElement('progress')
    bar.max = 100
    bar.value = v
    row.append(key, bar, String(v))
    info.append(row)
  }
}

function logLines(a: api.Animal | undefined) {
  if (logTab === 'past') return state.Memorial ?? ['这里会留下离世动物的记录。']
  if (logTab !== 'story' || !a) return state.Events

  const history = (a.History ?? []).filter((line) => !a.Diary.includes(line))
  return [
    ...(a.Memory ? ['重要记忆 · ' + a.Memory] : []),
    ...a.Diary,
    ...history.map((line) => '往事 · ' + line),
  ]
}

function renderLog(a: api.Animal | undefined) {
  for (const tab of logTabs) el(tab).classList.toggle('chosen', tab === logTab)
  el('log').replaceChildren(
    ...logLines(a).map((line) => {
      const p = document.createElement('p')
      p.textContent = line
      return p
    }),
  )
}
function schedule(reset = false) {
  clearTimeout(timer)
  if (reset) nextTick = performance.now() + 1000 / speed
  if (!paused && !dialog.open && !busy && state)
    timer = window.setTimeout(
      () => void act('推进'),
      Math.max(0, nextTick - performance.now()),
    )
  el('pause').textContent = paused ? '▶　继续' : 'Ⅱ　暂停'
}
async function act(action: string, cell?: number, trait?: string) {
  if (!state) return
  if (busy) {
    el('hint').textContent = '正在保存，请稍后再试'
    return
  }
  busy = true
  clearTimeout(timer)
  // Player actions keep the current deadline, even when the request fails.
  if (action === '推进') nextTick = performance.now() + 1000 / speed
  try {
    const next = await api.game(world.id, state.Revision, action, cell, trait)
    const name = state.Animals[selected]?.Name
    state = next
    const index = state.Animals.findIndex(a => a.Name === name)
    if (index < 0 && following) {
      following = false
      logTab = 'past'
    }
    selected = Math.max(0, index)
    render()
    el('saved').textContent = '✓ 已保存'
    if (cell !== undefined) tools()
  } catch (e) {
    el('hint').textContent = String(e)
    if (cell === undefined || String(e).includes('存档')) {
      paused = true
      el('saved').textContent = '请重新读取'
    }
  } finally {
    busy = false
    schedule()
  }
}
async function enter(id?: number) {
  if (busy) {
    el('error').textContent = '正在保存，请稍后再试'
    return
  }
  busy = true
  try {
    const next = id
      ? await api.load(id)
      : await api.create((el('name') as HTMLInputElement).value)
    const g = await api.game(next.id)
    world = next
    state = g
    selected = 0
    following = false
    paused = false
    logTab = 'events'
    tool = '观察'
    tools()
    el('error').textContent = ''
    el('world').textContent = world.name + ' ▾'
    el('current').textContent = '当前世界 #' + world.id + ' · ' + world.name
    el('saved').textContent = '✓ 已保存'
    dialog.close()
    render()
    remember(next)
  } catch (e) {
    el('error').textContent = String(e)
    dialog.showModal()
  } finally {
    busy = false
    schedule(true)
  }
}
for (const tab of logTabs) {
  el(tab).onclick = () => {
    logTab = tab
    if (state) renderLog(state.Animals[selected])
  }
}
el('pause').onclick = () => {
  paused = !paused
  schedule(true)
}
el('speed').onclick = () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : 1
  el('speed').textContent = speed + '×'
  schedule(true)
}
el('world').onclick = () => {
  clearTimeout(timer)
  el('recent').replaceChildren(
    ...recent.map((w) => {
      const b = document.createElement('button')
      b.textContent = '#' + w.id + ' · ' + w.name
      b.type = 'button'
      b.onclick = () => void enter(w.id)
      return b
    }),
  )
  dialog.showModal()
}
dialog.onclose = () => schedule(true)
dialog.oncancel = (e) => {
  if (!state) e.preventDefault()
}
el('close').onclick = () => {
  if (state) dialog.close()
}
el('create-form').onsubmit = (e) => {
  e.preventDefault()
  void enter()
}
el('load-form').onsubmit = (e) => {
  e.preventDefault()
  const id = Number((el('id') as HTMLInputElement).value)
  if (Number.isSafeInteger(id) && id > 0) void enter(id)
  else el('error').textContent = '请输入有效编号'
}
tools()
void enter(lastWorld())
