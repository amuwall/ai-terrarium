import './style.css'
import * as api from './api/worlds'
import { startScene } from './game/meadow'
import { sprite } from './game/sprites'

const el = (id: string) => document.getElementById(id)!
const dialog = document.querySelector('dialog')!
let world: api.World, state: api.Game
let selected = 0,
  tool = '观察',
  story = false,
  paused = false,
  speed = 1,
  busy = false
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
      '清除',
    ].map((k) =>
      button(k, k, k === tool, () => {
        tool = k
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
function render() {
  draw(state, selected)
  const t = state.Tick % 120
  el('time').textContent =
    (t < 60 ? '☀　' : '☾　') +
    '第 ' +
    (1 + Math.floor(state.Tick / 120)) +
    ' 天　' +
    String((6 + Math.floor(t / 5)) % 24).padStart(2, '0') +
    ':' +
    String((t % 5) * 12).padStart(2, '0')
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
  const info = el('info')
  const head = document.createElement('strong')
  head.textContent = a.Name + ' · ' + a.Kind + '　' + a.Trait + '　' + a.Action
  const age = document.createElement('p')
  const friends = Object.keys(a.Friends).filter((k) => a.Friends[k] >= 5)
  age.textContent =
    '年龄 ' +
    Math.floor(a.Age / 120) +
    ' 天　朋友 ' +
    (friends.join('、') || '暂无')
  info.replaceChildren(head, age)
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
  el('events').classList.toggle('chosen', !story)
  el('story').classList.toggle('chosen', story)
  const lines = story
    ? [...(a.Memory ? ['重要记忆 · ' + a.Memory] : []), ...a.Diary]
    : state.Events
  el('log').replaceChildren(
    ...lines.map((line) => {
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
async function act(action: string, cell?: number) {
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
    state = await api.game(world.id, state.Revision, action, cell)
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
    paused = false
    story = false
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
el('events').onclick = () => {
  story = false
  if (state) render()
}
el('story').onclick = () => {
  story = true
  if (state) render()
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
