import './style.css'
import './notebook.css'
import { yearbook } from './yearbook'
import { director } from './game/director'
import { illustration, terrain } from './game/terrain'
import { formatTime, lifeStage, ticksPerDay } from './game/time'
import * as api from './api/worlds'
import { startScene } from './game/meadow'
import { album, fieldGuide, storybook } from './notebook'
import { animals, sprite, landscaping } from './game/sprites'
import { almanac, conversation, coordinate, familyTree } from './life'
import { replay } from './replay'
import { action, element } from './paper'
import { challengePanel, blockedTool, isLocked, setupModes } from './challenges'
import { soundscape } from './game/soundscape'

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

type RecentWorld = api.World & { picture?: string }
function postcard(game: api.Game) {
  const canvas = element('canvas')
  canvas.width = 288
  canvas.height = 162
  const ctx = canvas.getContext('2d')!
  terrain(
    ctx,
    game.Tiles,
    16,
    game.Season,
    game.Trails,
    game.Tick,
    game.Snowprints,
  )
  for (const a of game.Animals)
    ctx.drawImage(
      sprite(a.Kind, a.Coat),
      (a.Pos % 16) * 18 + 1,
      Math.floor(a.Pos / 16) * 18 + 1,
    )
  return canvas.toDataURL()
}

function recentWorlds(): RecentWorld[] {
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

const scene = startScene((p) => {
  if (!state) return
  const i = state.Animals.findIndex((a) => a.Pos === p)
  if (tool === '观察') {
    if (i >= 0) {
      selected = i
      render()
    }
    el('hint').textContent =
      state.Animals[i]?.Name ||
      coordinate(p) +
        ' · ' +
        (state.Tiles[p] || (isLocked(state) ? '空地' : '空地 · 可种植或挖池塘'))
  } else void act(tool, p)
})
const audio = soundscape(() => state, scene.center)
const sound = el('sound') as HTMLButtonElement
const volume = el('volume') as HTMLInputElement
sound.onclick = async () => {
  sound.disabled = true
  try {
    const on = await audio.toggle()
    sound.textContent = on ? '声音开' : '声音关'
    sound.title = on ? '关闭环境声' : '打开环境声'
    sound.setAttribute('aria-pressed', String(on))
    volume.hidden = !on
  } catch {
    el('hint').textContent = '当前浏览器无法播放环境声。'
  } finally {
    sound.disabled = false
  }
}
volume.oninput = () => audio.volume(volume.valueAsNumber / 100)
let paths = false
el('paths').onclick = () => {
  paths = !paths
  el('paths').setAttribute('aria-pressed', String(paths))
  scene.paths(paths)
  if (paths) el('hint').textContent = '橙色越深，最近从这里经过的次数越多。'
  else tools()
}
const showModes = setupModes((id) => void enter(id))
const updateChallenge = challengePanel()
el('startWatch').onclick = () => {
  if (busy) return
  tool = '观察'
  tools()
  void act('开始观察')
}
el('advanceDay').onclick = () => void act('静观一天')
el('step').onclick = () => void act('推进')

function button(
  label: string,
  icon: string,
  active: boolean,
  onClick: () => void,
  variant = 0,
) {
  const b = document.createElement('button')
  b.append(sprite(icon, variant), label)
  b.classList.toggle('active', active)
  b.onclick = onClick
  return b
}
const toolsList = [
  '观察',
  '喂养',
  '青草',
  '胡萝卜',
  '鲜花',
  '树苗',
  '池塘',
  ...animals,
  ...landscaping,
  '清除',
]
const toolButtons = toolsList.map((k) =>
  button(k, k, k === tool, () => {
    tool = k
    if (following && k !== '观察') {
      following = false
      render()
    }
    tools()
  }),
)
const rack = el('tools')
rack.replaceChildren(...toolButtons)
const categories = [
  ['互动', '观察'],
  ['种植', '青草'],
  ['动物', '兔子'],
  ['新伙伴', '小鱼'],
  ['景观', '木桥'],
  ['清理', '清除'],
]
for (const [label, first] of categories) {
  const b = action(label, () => {
    const target = toolButtons[toolsList.indexOf(first)]
    rack.scrollLeft = target.offsetLeft
    target.focus({ preventScroll: true })
  })
  el('categories').append(b)
}
el('moreTools').onclick = () => {
  rack.scrollLeft =
    rack.scrollLeft + rack.clientWidth >= rack.scrollWidth - 1
      ? 0
      : rack.scrollLeft + rack.clientWidth - 32
}
function updateRack() {
  const last = rack.scrollLeft + rack.clientWidth >= rack.scrollWidth - 1
  const arrow = el('moreTools')
  arrow.textContent = last ? '‹' : '›'
  arrow.setAttribute('aria-label', last ? '回到工具栏开头' : '向后浏览工具')
}
rack.onscroll = updateRack
new ResizeObserver(updateRack).observe(rack)

const tips: Record<string, string> = {
  木桥: '点河流或池塘架桥。清除木桥会恢复原水面。',
  花园: '放在空地，周围会开花。春夏秋白天可迎来蝴蝶。',
  鸟屋: '放在空地，吸引小鸟来定居。回屋睡觉恢复更多体力。',
  瀑布: '放在空地，形成深水和虫源。春夏秋可迎来青蛙。',
  倒木: '放在空地，周围会出现昆虫，吸引捕虫的动物。',
  小鱼: '放进深水或浅滩。小鱼在深水滤食，浮游生物每半天恢复。',
  猫头鹰: '喜欢白天休息，夜间飞出树林捕虫。',
  梅花鹿: '在草地放入两只，观察它们结伴活动。',
  刺猬: '喜欢昆虫。冬季前把它喂饱，看看它如何冬眠。',
  松鼠: '秋天在浆果附近放入松鼠，旁边留块空地给它藏果。',
  观察: '点击动物查看状态，点击地块查看资源',
  喂养: '点击饥饿的动物喂食',
  清除: '点击无人占用的地块清除资源',
  蜜蜂: '在两朵花附近放入蜜蜂，留一块空地等它授粉。',
  小鸟: '把小鸟放在浆果附近，等它吃饱后飞去播种。',
  河狸: '把河狸放到树木和河道附近，给新池塘留出空地。',
  青蛙: '在水里或岸边放入青蛙，观察它自己捕虫。',
  树苗: '在空地上种树，经过两轮生长后会长成大树。',
}
function tools() {
  toolButtons.forEach((b, i) => {
    const k = toolsList[i]
    b.disabled = !!state && blockedTool(state, k)
    b.classList.toggle('active', k === tool)
    b.setAttribute('aria-pressed', String(k === tool))
  })
  el('hint').textContent =
    state && isLocked(state)
      ? '观察期间无法改变世界。静观一天会逐步模拟并暂停。'
      : (tool === '观察' ? '' : tool + ' · ') +
        (tips[tool] ?? '点击空地放置' + tool)
}
const notebook = el('notebook') as HTMLDialogElement
let reading = new AbortController()
let pending: Promise<api.Game> | undefined
function read(content: HTMLElement) {
  clearTimeout(timer)
  reading.abort()
  reading = new AbortController()
  el('pages').replaceChildren(content)
  notebook.showModal()
  notebook.scrollTop = 0
  return reading.signal
}
notebook.onclose = () => {
  if (notebook.open) return
  reading.abort()
  el('pages').replaceChildren()
  schedule(true)
}
el('back').onclick = () => notebook.close()

// An in-flight step may finish after a player opens a book. Wait for that
// revision, then ignore late reads if the notebook has already been closed.
async function page(
  build: (signal: AbortSignal) => Promise<HTMLElement> | HTMLElement,
) {
  if (!state || shooting) return
  const signal = read(element('p', '正在翻开手账…'))
  try {
    if (pending) await pending
    if (signal.aborted) return
    const content = await build(signal)
    if (!signal.aborted) el('pages').replaceChildren(content)
  } catch (error) {
    if (!signal.aborted)
      el('pages').replaceChildren(element('p', String(error)))
  }
}
el('guide').onclick = () => void page(() => fieldGuide(state))
el('album').onclick = () => void page(() => album(world, state))
el('nature').onclick = openNature
function openNature() {
  void page(() => {
    const book = almanac(state)
    const open = action(
      '世界变迁 · 年度回顾',
      () =>
        void page(async (signal) => {
          const history = await api.archive(world.id, state.Revision, signal)
          const view = yearbook(state, history, signal)
          view.append(action('‹ 回到自然志', openNature))
          return view
        }),
    )
    book.querySelector('h2')!.after(open)
    return book
  })
}
el('results').onclick = () =>
  void page(async (signal) => {
    const archive = await api.archive(world.id, state.Revision, signal)
    const clip = archive.Clips?.find((c) => c.Conclusion)
    return clip
      ? replay(archive, signal, clip, state.Challenge?.Focus)
      : almanac(state)
  })
el('replay').onclick = () =>
  void page(async (signal) => {
    const archive = await api.archive(world.id, state.Revision, signal)
    return replay(archive, signal, undefined, state.Animals[selected]?.Name)
  })
el('family').onclick = () => openFamily(state?.Animals[selected]?.Name)
function openFamily(name?: string) {
  void page(async (signal) => {
    const archive = await api.archive(world.id, state.Revision, signal)
    return relatives(archive, name)
  })
}
function relatives(archive: api.Archive, name?: string) {
  return familyTree(
    state,
    archive,
    name ?? archive.Departed?.[0]?.Name,
    (member) => {
      const i = state.Animals.findIndex((a) => a.Name === member)
      if (i < 0) return
      selected = i
      notebook.close()
      render()
      el('landscape').scrollIntoView({ block: 'nearest' })
    },
    openStory,
  )
}
el('ask').onclick = () => {
  const name = state?.Animals[selected]?.Name
  void page((signal) => {
    const a = state.Animals.find((a) => a.Name === name)
    return a
      ? conversation(world.id, state, a, signal)
      : element('p', '它已离世，可以在家族树里回顾它的经历。')
  })
}
function openStory(name: string) {
  void page(async (signal) => {
    const archive = await api.archive(world.id, state.Revision, signal)
    const a =
      state.Animals.find((animal) => animal.Name === name) ??
      archive.Departed?.find((animal) => animal.Name === name)
    if (!a?.Sketches?.length) return relatives(archive, name)
    const book = storybook(
      a,
      archive.Clips ?? [],
      (clip) => {
        const controller = new AbortController()
        signal.addEventListener('abort', () => controller.abort(), {
          once: true,
        })
        const back = action('‹ 回到手账', () => {
          controller.abort()
          el('pages').replaceChildren(book)
        })
        el('pages').replaceChildren(
          back,
          replay(archive, controller.signal, clip, a.Name),
        )
      },
      () => openFamily(a.Name),
    )
    return book
  })
}
let shooting = false
el('photo').onclick = () => {
  if (!state || shooting) return
  if (busy || shooting) {
    el('hint').textContent = '正在保存，请稍后拍照'
    return
  }
  shooting = true
  clearTimeout(timer)
  const frame = state,
    source = world
  scene.capture((image, subjects) => {
    shooting = false
    read(album(source, frame, image, subjects))
  })
}
let zoom = 1
function magnify(value: number) {
  zoom = Math.max(1, Math.min(4, value))
  scene.zoom(zoom)
  el('view').classList.toggle('closeup', zoom > 1)
  el('zoom').textContent = zoom + '×'
  if (following) {
    following = false
    render()
  }
  if (zoom > 1) el('hint').textContent = '拖动画面移动镜头，点击倍率回到全景'
  else tools()
}
el('plus').onclick = () => magnify((following ? 2 : zoom) + 1)
el('minus').onclick = () => magnify((following ? 2 : zoom) - 1)
el('zoom').onclick = () => magnify(1)
const subtitles = el('subtitles')
const film = director(subtitles)
function direct(on: boolean) {
  subtitles.hidden = !on
  el('direct').setAttribute('aria-pressed', String(on))
  el('direct').textContent = on ? '停止运镜' : '纪录片'
  if (on) film.focus(world.id, state, performance.now())
  else film.stop()
  scene.direct(on ? (time) => film.focus(world.id, state, time) : undefined)
}
el('direct').onclick = () => {
  if (!state) return
  if (!document.body.classList.contains('quiet')) toggleQuiet()
  direct(!!subtitles.hidden)
}
function toggleQuiet() {
  const quiet = document.body.classList.toggle('quiet')
  scene.quiet(quiet)
  if (!quiet) direct(false)
  el('quiet').textContent = quiet ? '退出欣赏' : '欣赏'
}
el('quiet').onclick = toggleQuiet
document.addEventListener('keydown', (e) => {
  if (
    e.key === 'Escape' &&
    !notebook.open &&
    document.body.classList.contains('quiet')
  )
    toggleQuiet()
})
const follow = el('follow') as HTMLButtonElement
follow.onclick = () => {
  following = !following
  if (following) {
    zoom = 1
    scene.zoom(1)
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
    case '冬眠':
      return '等春天暖起来再叫我吧。'
    case '滤食':
      return '水里漂着一口一口的小点心。'
    case '结伴':
      return '等等我，我也来了！'
    case '休息':
      return '有些累了，歇一会儿吧。'
    case '进食':
    case '捕食':
      return '吃饱一点才有力气。'
    case '追踪猎物':
      return '我在找猎物的踪迹。'
    case '觅食':
      return (
        (
          {
            胆小: '先看看四周，再去找吃的。',
            活泼: '开饭啦，快跑几步！',
            好奇: '今天会找到什么好吃的呢？',
            懒惰: '要是食物就在脚边就好了。',
          } as Record<string, string>
        )[a.Trait] ?? '肚子饿了，去找点吃的。'
      )
    case '靠近同伴':
    case '陪伴':
      return '想和同伴待在一起。'
    case '栖息':
      return '去找个舒服的地方。'
    default:
      return a.Goal === '寻找食物' ? '哪里能找到吃的呢？' : '看看周围有什么。'
  }
}

function render(entering = false) {
  updateChallenge(state, entering)
  const animal = state.Animals[selected]
  el('zoom').textContent = (following ? 2 : zoom) + '×'
  follow.disabled = !animal
  ;(el('ask') as HTMLButtonElement).disabled = !animal
  ;(el('trait') as HTMLSelectElement).disabled = isLocked(state)
  follow.textContent = following ? '退出跟随' : '跟随观察'
  follow.setAttribute('aria-pressed', String(following))
  el('legend').hidden = !following
  el('thought').hidden = !animal
  el('thought').textContent = animal
    ? animal.Name + '　「' + thought(animal) + '」'
    : ''
  el('view').classList.toggle('closeup', zoom > 1 || following)
  scene.draw(state, selected, following)
  el('climate').textContent =
    (state.Season || '春') +
    '季　·　' +
    (state.Weather || '晴') +
    (state.Wonder ? ' · ' + state.Wonder : '')
  el('time').textContent = formatTime(state.Tick)
  el('ai').textContent = state.AI
  el('count').textContent = state.Animals.length + ' 只动物'
  renderRoster()
  const a = state.Animals[selected]
  renderAnimal(a)
  renderLog(a)
}

// Rebuilding all the pixel portraits every tick would also discard focus.
let rosterKey = '',
  portrait = ''
function renderRoster() {
  const roster = el('animals')
  const key = JSON.stringify([
    world.id,
    ...state.Animals.map((a) => [a.Name, a.Kind, a.Coat]),
  ])
  if (key !== rosterKey) {
    rosterKey = key
    const previous = roster.contains(document.activeElement)
      ? document.activeElement?.textContent
      : null
    roster.replaceChildren(
      ...state.Animals.map((a, i) =>
        button(
          a.Name,
          a.Kind,
          i === selected,
          () => {
            selected = i
            render()
          },
          a.Coat,
        ),
      ),
    )
    if (previous)
      Array.from(roster.querySelectorAll('button'))
        .find((b) => b.textContent === previous)
        ?.focus({ preventScroll: true })
  }
  Array.from(roster.children).forEach((b, i) => {
    b.classList.toggle('active', i === selected)
    b.setAttribute('aria-pressed', String(i === selected))
  })
  const next = world.id + '-' + state.Animals[selected]?.Name
  const active = roster.children[selected]
  if (active && portrait !== next) {
    const clip = roster.getBoundingClientRect()
    const box = active.getBoundingClientRect()
    if (box.top < clip.top || box.bottom > clip.bottom)
      roster.scrollTop += box.top - clip.top - 10
  }
  portrait = next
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
    (friends.length > 3
      ? friends.slice(0, 3).join('、') + '等 ' + friends.length + ' 位'
      : friends.join('、') || '暂无')
  age.title = friends.join('、')
  const detail = document.createElement('p')
  detail.textContent = [
    lifeStage(a.Age),
    a.Goal || '观察环境',
    a.Favourite && '偏爱 · ' + a.Favourite,
    a.Lesson &&
      '家传地点 · ' +
        coordinate(a.Lesson.Cell) +
        '（' +
        a.Lesson.Teacher +
        '教会' +
        (a.Lesson.Visited ? '，已回访' : '') +
        '）',
    a.Guest && '野生访客 · 已定居',
    a.Coat === 4 && '稀有花纹 · 星辉',
    a.RestSpot > 0 && '睡窝 · ' + coordinate(a.RestSpot - 1),
    a.Gift && '送给你 · ' + a.Gift,
    a.Twig && '正带着树枝',
    a.SeedFrom > 0 && '正带着种子',
    a.Pollen > 0 && '正带着花粉',
    a.Parents && '父母 · ' + a.Parents.join('、'),
    a.Helper && '曾获帮助 · ' + a.Helper,
    a.Rival && '曾竞争 · ' + a.Rival,
    a.Visited && '足迹 · ' + a.Visited.join('、'),
  ]
    .filter(Boolean)
    .join('　')
  const face = sprite(a.Kind, a.Coat)
  face.className = 'portrait'
  face.title = a.Mood >= 75 ? '心情很好' : a.Mood < 40 ? '需要关心' : '心情平静'
  face.dataset.mood = a.Mood >= 75 ? 'happy' : a.Mood < 40 ? 'low' : 'calm'
  info.replaceChildren(face, head, age, detail)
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

let logKey = ''
let logSource = ''
function renderLog(a: api.Animal | undefined) {
  const lines = logLines(a)
  const source = JSON.stringify([
    world.id,
    logTab,
    logTab === 'story' ? a?.Name : null,
  ])
  const signature = JSON.stringify([
    source,
    lines,
    a?.Sketches?.[0]?.Tick,
    a?.Sketches?.length,
  ])
  if (signature === logKey) return
  logKey = signature
  if (source !== logSource) el('log').scrollTop = 0
  logSource = source
  for (const tab of logTabs) el(tab).classList.toggle('chosen', tab === logTab)
  el('log').replaceChildren(
    ...lines.map((line) => {
      const p = document.createElement('p')
      p.textContent = line
      return p
    }),
  )
  if (logTab === 'past' && state.Memorial?.length) {
    el('log').prepend(action('在家族树中回忆它们', () => openFamily()))
  }
  if (logTab === 'story' && a?.Sketches?.length) {
    const open = document.createElement('button')
    open.className = 'cover'
    open.append(
      illustration(a.Sketches[0]),
      '翻开手账 · ' + (a.Sketches.length + Number(!!a.FirstPage)) + ' 幅',
    )
    open.onclick = () => openStory(a.Name)
    el('log').prepend(open)
  }
}
function schedule(reset = false) {
  clearTimeout(timer)
  if (reset) nextTick = performance.now() + 1000 / speed
  if (!paused && !notebook.open && !shooting && !dialog.open && !busy && state)
    timer = window.setTimeout(
      () => void act('推进'),
      Math.max(0, nextTick - performance.now()),
    )
  el('step').hidden = !paused
  el('pause').textContent = paused ? '▶　继续' : 'Ⅱ　暂停'
}
async function act(action: string, cell?: number, trait?: string) {
  if (!state) return
  if (busy || shooting) {
    el('hint').textContent = '正在保存，请稍后再试'
    return
  }
  busy = true
  clearTimeout(timer)
  // Player actions keep the current deadline, even when the request fails.
  if (action === '推进') nextTick = performance.now() + 1000 / speed
  try {
    const wasLocked = isLocked(state),
      previousStatus = state.Challenge?.Status
    pending = api.game(world.id, state.Revision, action, cell, trait)
    const next = await pending
    if (cell !== undefined) audio.action(action)
    const name = state.Animals[selected]?.Name
    state = next
    const statusChanged = state.Challenge?.Status !== previousStatus
    if (
      statusChanged &&
      (state.Challenge?.Status === '已完成' ||
        state.Challenge?.Status === '未达成')
    )
      paused = true
    if (action === '开始观察') {
      paused = false
      nextTick = performance.now() + 1000 / speed
    }
    if (action === '静观一天') paused = true
    const index = state.Animals.findIndex((a) => a.Name === name)
    if (index < 0 && following) {
      following = false
      logTab = 'past'
    }
    selected = Math.max(0, index)
    render()
    el('saved').textContent = '✓ 已保存'
    if (cell !== undefined || statusChanged || wasLocked !== isLocked(state))
      tools()
  } catch (e) {
    el('hint').textContent = String(e)
    if (action === '推进' || String(e).includes('存档')) {
      paused = true
      el('saved').textContent = '请重新读取'
    }
  } finally {
    busy = false
    pending = undefined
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
      : await api.create(
          (el('name') as HTMLInputElement).value,
          (el('mode') as HTMLSelectElement).value,
        )
    const g = await api.game(next.id)
    world = next
    state = g
    selected = 0
    following = false
    paused = !!g.Challenge
    paths = false
    scene.paths(false)
    el('paths').setAttribute('aria-pressed', 'false')
    logTab = 'events'
    tool = '观察'
    rack.scrollLeft = 0
    magnify(1)
    el('error').textContent = ''
    el('world').textContent = world.name + ' ▾'
    el('current').textContent = '当前世界 #' + world.id + ' · ' + world.name
    el('saved').textContent = '✓ 已保存'
    dialog.close()
    render(true)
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
  const speeds = [1, 2, 4, 8, 0.5]
  speed = speeds[(speeds.indexOf(speed) + 1) % speeds.length]
  el('speed').textContent = speed + '×'
  schedule(true)
}
el('world').onclick = () => openSaves(false)
el('challenges').onclick = () => openSaves(true)
function openSaves(challenge: boolean) {
  if (shooting) return
  clearTimeout(timer)
  const current = recent.find((w) => w.id === world?.id)
  if (current && state) current.picture = postcard(state)
  el('recent').replaceChildren(
    ...recent.map((w) => {
      const b = document.createElement('button')
      b.textContent = '#' + w.id + ' · ' + w.name
      if (
        typeof w.picture === 'string' &&
        w.picture.startsWith('data:image/png;base64,')
      ) {
        const thumb = element('img')
        thumb.src = w.picture
        thumb.alt = ''
        b.prepend(thumb)
      }
      b.type = 'button'
      b.onclick = () => void enter(w.id)
      return b
    }),
  )
  el('error').textContent = ''
  dialog.showModal()
  void showModes(challenge)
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
  if (!(el('create') as HTMLButtonElement).disabled) void enter()
}
el('load-form').onsubmit = (e) => {
  e.preventDefault()
  const id = Number((el('id') as HTMLInputElement).value)
  if (Number.isSafeInteger(id) && id > 0) void enter(id)
  else el('error').textContent = '请输入有效编号'
}
tools()
void enter(lastWorld())
