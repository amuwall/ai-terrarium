import { animals, landscaping } from './game/sprites'
import { illustration } from './game/terrain'
import {
  modes,
  challenges,
  type ChallengeEntry,
  type Game,
  type Mode,
} from './api/worlds'
import { action, element } from './paper'
import { ticksPerDay } from './game/time'

// Hand-composed cover art uses the same 7 × 3 brush as Life Story.
const covers: Record<
  string,
  [string, Record<number, string>, Record<number, string>]
> = {
  荒芜之地: [
    '春',
    {
      0: '树苗',
      5: '树木',
      7: '鲜花',
      9: '鲜花',
      12: '青草',
      15: '鲜花',
      17: '树苗',
      19: '鲜花',
      20: '青草',
    },
    { 3: '蜜蜂' },
  ],
  最后的兔子: [
    '春',
    {
      0: '树木',
      2: '青草',
      5: '树木',
      6: '树木',
      8: '鲜花',
      14: '青草',
      16: '胡萝卜',
      18: '青草',
      20: '鲜花',
    },
    { 9: '兔子', 11: '兔子', 17: '兔子' },
  ],
  漫长冬季: [
    '冬',
    {
      0: '树木',
      1: '树木',
      4: '树木',
      5: '池塘',
      6: '池塘',
      13: '池塘',
      15: '青草',
      17: '浆果',
      20: '青草',
    },
    { 9: '松鼠', 12: '青蛙', 18: '兔子' },
  ],
  失衡森林: [
    '秋',
    {
      0: '树木',
      1: '树木',
      4: '树木',
      6: '树木',
      9: '青草',
      10: '浆果',
      14: '树木',
      16: '青草',
      18: '青草',
    },
    { 8: '狐狸', 12: '松鼠', 19: '兔子' },
  ],
  湿地复苏: [
    '夏',
    {
      0: '树木',
      3: '河流',
      5: '树木',
      6: '树木',
      8: '青草',
      10: '木坝',
      11: '池塘',
      14: '鲜花',
      17: '河流',
      18: '池塘',
      19: '青草',
    },
    { 9: '河狸', 12: '青蛙' },
  ],
  无人干预: [
    '夏',
    {
      1: '树木',
      2: '树木',
      4: '树木',
      5: '树木',
      7: '树木',
      9: '青草',
      12: '鲜花',
      15: '池塘',
      16: '池塘',
      18: '青草',
      20: '树木',
    },
    { 3: '小鸟', 8: '兔子', 11: '蝴蝶' },
  ],
}

function preview(name: string) {
  const [Season, plants, animals] = covers[name] ?? covers.无人干预
  return illustration({
    Season,
    Tiles: Array.from({ length: 21 }, (_, i) => plants[i] ?? ''),
    Subjects: Object.entries(animals).map(([p, Kind], i) => ({
      Kind,
      Cell: Number(p),
      Coat: i,
    })),
  })
}

export function setupModes(load: (id: number) => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#saves')!
  const choices = document.querySelector<HTMLSelectElement>('#mode')!
  const create = document.querySelector<HTMLButtonElement>('#create')!
  const name = document.querySelector<HTMLInputElement>('#name')!
  const description = document.getElementById('description')!
  const board = document.getElementById('scenarios')!
  const stars = document.getElementById('stars')!
  const resume = document.querySelector<HTMLButtonElement>('#resume')!
  let entries: Record<string, ChallengeEntry> = {}
  let catalog: Mode[] = []
  let request: Promise<Mode[]> | undefined,
    opening = 0
  let suggested = name.defaultValue

  function savedWorld() {
    const g = entries[choices.value]?.Latest
    resume.hidden = !g
    if (g) {
      const w = g.World
      resume.textContent =
        '读取 #' +
        w.id +
        ' · ' +
        w.name +
        '　' +
        g.Status +
        ' · 第 ' +
        (Math.floor(g.Tick / ticksPerDay) + 1) +
        ' 天'
      resume.onclick = () => load(w.id)
    }
  }

  function explain() {
    savedWorld()
    const m = catalog[choices.selectedIndex]
    if (name.value === suggested) {
      suggested = m?.Name || name.defaultValue
      name.value = suggested
    }
    description.textContent = m
      ? [m.Goal, m.Hint].filter(Boolean).join(' ')
      : ''
    create.textContent = m?.Hint ? '创建挑战世界' : '创建世界'
    for (const b of board.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.value === m?.Name))
    }
  }

  function card(m: Mode) {
    const button = action('', () => {
      choices.value = m.Name
      explain()
    })
    button.value = m.Name
    button.title = m.Goal
    button.append(preview(m.Name), element('span', m.Name))
    return button
  }

  choices.onchange = explain
  return async function open(challenge: boolean) {
    const token = ++opening
    stars.textContent = ''
    entries = {}
    resume.hidden = true
    dialog.classList.toggle('choosing', challenge)
    dialog.querySelector('h2')!.textContent = challenge
      ? '生态挑战'
      : '世界存档'
    dialog.scrollTop = 0
    board.hidden = !challenge
    board.replaceChildren()
    choices.value = ''
    choices.disabled = !catalog.length
    create.disabled = challenge && !catalog.length
    if (!catalog.length) {
      description.textContent = '正在读取玩法…'
      try {
        request ??= modes()
        const data = await request
        if (token !== opening) return
        catalog = data
        choices.replaceChildren(
          ...catalog.map((m) => {
            const option = element(
              'option',
              (m.Hint ? '挑战 · ' : '') + (m.Name || '自由沙盒'),
            )
            option.value = m.Name
            return option
          }),
        )
      } catch {
        if (token !== opening) return
        request = undefined
        description.textContent = challenge
          ? '暂时无法读取挑战，请重试。'
          : '暂时无法读取玩法，仍可创建自由沙盒。'
        if (challenge)
          board.append(action('重新加载挑战', () => void open(true)))
        return
      }
    }
    const scenarios = catalog.filter((m) => m.Hint)
    if (challenge) board.replaceChildren(...scenarios.map(card))
    choices.value = challenge ? scenarios[0].Name : ''
    choices.disabled = create.disabled = false
    explain()
    if (!challenge) return
    try {
      const saves = await challenges()
      if (token !== opening) return
      entries = saves
      let earned = 0
      for (const b of board.querySelectorAll('button')) {
        if (!entries[b.value]?.Completed) continue
        earned++
        const star = element('small', '★')
        star.setAttribute('aria-label', '已完成')
        b.append(star)
      }
      stars.textContent = '已完成 ' + earned + ' / ' + scenarios.length
      savedWorld()
    } catch {
      if (token === opening) stars.textContent = '暂时无法读取进度'
    }
  }
}

export function isLocked(g: Game) {
  return g.Mode === '无人干预' && g.Challenge?.Status === '进行中'
}
export function blockedTool(g: Game, tool: string) {
  if (tool === '观察') return false
  if (isLocked(g) || (g.Challenge && landscaping.includes(tool))) return true
  if (g.Challenge?.Status !== '进行中') return false
  return ['最后的兔子', '漫长冬季'].includes(g.Mode) && animals.includes(tool)
}
export function challengePanel() {
  const panel = document.getElementById('quest')!
  const objective = document.getElementById('objective')!
  const requirements = document.getElementById('requirements')!
  const details = document.getElementById('mission')!
  const results = document.getElementById('results')!
  const start = document.querySelector<HTMLButtonElement>('#startWatch')!
  const advance = document.querySelector<HTMLButtonElement>('#advanceDay')!
  function expand(open: boolean) {
    requirements.hidden = !open
    details.textContent = open ? '收起' : '目标'
    details.setAttribute('aria-expanded', String(open))
  }
  details.onclick = () => expand(!!requirements.hidden)
  let status = ''
  return (g: Game, entering = false) => {
    const c = g.Challenge
    panel.hidden = !g.Mode
    if (!g.Mode) return
    start.hidden = c?.Status !== '准备中'
    advance.hidden = !isLocked(g)
    details.hidden = !c
    objective.textContent = c
      ? g.Mode + ' · ' + c.Status
      : g.Mode !== '温馨乐园'
        ? ((
            {
              迷雾森林: '迷雾森林 · 入夜后留意林间的捕虫者',
              月光湿地: '月光湿地 · 沿着水波寻找滤食的小鱼',
              枫叶山谷: '枫叶山谷 · 看看栗子把浆果埋在了哪里',
            } as Record<string, string>
          )[g.Mode] ?? g.Mode)
        : '温馨乐园 · 自然老去，免于捕食和饥饿伤害'
    const finished = c?.Status === '已完成' || c?.Status === '未达成'
    panel.classList.toggle('finished', finished)
    panel.classList.toggle('won', c?.Status === '已完成')
    results.hidden = !finished
    if (!c) {
      expand(false)
      return
    }
    if (entering || status !== c.Status)
      expand(c.Status !== '进行中' || entering)
    status = c.Status
    const rows = c.Progress.map((p) => {
      const row = element('div', p.Label)
      const meter = element('progress')
      meter.max = p.Target
      meter.value = p.Value
      meter.setAttribute('aria-label', p.Label)
      const range = p.Maximum ? p.Target + '–' + p.Maximum : p.Target
      if (p.Maximum && p.Value > p.Maximum) row.classList.add('excess')
      row.append(meter, p.Value + ' / ' + range)
      return row
    })
    start.disabled = c.Status === '准备中' && c.Progress[0].Value < 2
    requirements.replaceChildren(
      element('p', c.Goal),
      ...rows,
      element(
        'p',
        c.Reason
          ? '第 ' +
              (Math.floor(c.FinishedAt / ticksPerDay) + 1) +
              ' 天 · ' +
              c.Reason +
              '。可以在这里继续自由游玩。'
          : c.Hint,
      ),
    )
    if (!finished) {
      const last = c.Progress.at(-1)!
      if (isLocked(g)) {
        objective.textContent +=
          '　' +
          Math.floor(last.Value / ticksPerDay) +
          ' / ' +
          last.Target / ticksPerDay +
          ' 天'
      } else if (c.Progress.length === 1 || g.Mode === '失衡森林') {
        objective.textContent += '　' + last.Value + ' / ' + last.Target
      } else {
        const met = c.Progress.filter((p) => p.Value >= p.Target).length
        objective.textContent += '　' + met + ' / ' + c.Progress.length + ' 项'
      }
    }
  }
}
