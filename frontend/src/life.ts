import type { Game, Animal, Archive, Biography, DayNote } from './api/worlds'
import { ask } from './api/worlds'
import { sprite } from './game/sprites'
import { formatTime, ticksPerDay } from './game/time'
import { action, element, titled } from './paper'

export function coordinate(p: number) {
  return '第 ' + ((p % 16) + 1) + ' 列第 ' + (Math.floor(p / 16) + 1) + ' 行'
}

type Life = Animal | Biography
export function familyTree(
  g: Game,
  archive: Archive,
  name: string | undefined,
  observe: (name: string) => void,
  openStory: (name: string) => void,
) {
  const family = titled('家族树', 'family')
  const people: Life[] = [...g.Animals, ...(archive.Departed ?? [])]
  if (!people.length) {
    family.append(
      element('p', '暂时没有家族记录。引入动物，看看谁会在这里安家。'),
    )
    return family
  }
  const all = new Map(people.map((a) => [a.Name, a]))
  const who = element('select')
  who.setAttribute('aria-label', '查看家族成员')
  who.append(
    ...people.map((a) => {
      const opt = element(
        'option',
        a.Name + ' · ' + a.Kind + ('Reason' in a ? '（已离世）' : ''),
      )
      opt.value = a.Name
      return opt
    }),
  )
  const tree = element('div')
  family.append(who, tree)
  function relatives(text: string, names: string[], empty: string) {
    const level = element('div')
    level.className = 'relatives'
    level.append(element('small', text))
    if (!names.length) level.append(element('p', empty))
    for (const n of names) {
      const a = all.get(n)
      const link = action(n, () => {
        if (a) show(a)
      })
      if (a) {
        link.prepend(sprite(a.Kind, a.Coat))
        if ('Reason' in a) link.append(element('small', '已离世'))
      } else {
        link.disabled = true
        link.append(element('small', '无档案'))
      }
      level.append(link)
    }
    return level
  }
  function show(a: Life) {
    who.value = a.Name
    const children = people
      .filter((child) => child.Parents?.includes(a.Name))
      .map((child) => child.Name)
    const center = element('div')
    center.className = 'member'
    center.append(
      sprite(a.Kind, a.Coat),
      element('strong', a.Name + ' · ' + a.Trait),
      element('p', a.Kind + '　' + Math.floor(a.Age / ticksPerDay) + ' 天'),
    )
    if ('Reason' in a) {
      center.append(element('small', formatTime(a.Tick) + ' · ' + a.Reason))
    } else {
      center.append(action('去看看它', () => observe(a.Name)))
    }
    tree.replaceChildren(
      relatives('双亲', a.Parents ?? [], '没有记录双亲'),
      center,
      relatives('后代', children, '还没有后代的记录'),
    )
    const h = a.Lesson
    if (h) {
      const note = element(
        'blockquote',
        h.Teacher +
          '带我认得' +
          coordinate(h.Cell) +
          '。' +
          (h.Origin !== h.Teacher
            ? '这条路是从' + h.Origin + '那里一代代传下来的。'
            : '') +
          (h.Visited ? '后来我也在那里吃到了东西。' : '还没在那里吃到过东西。'),
      )
      tree.append(note)
    }
    if ('Friends' in a) {
      const friends = Object.keys(a.Friends).filter((n) => a.Friends[n] >= 5)
      if (friends.length) {
        const links = element('div')
        links.className = 'friends'
        links.append(element('h3', '朋友'))
        for (const n of friends) {
          const friend = all.get(n)
          if (friend) links.append(action(n, () => show(friend)))
        }
        tree.append(links)
      }
    }
    tree.append(element('h3', 'Life Story'))
    if (a.Sketches?.length)
      tree.append(action('翻开生命绘本', () => openStory(a.Name)))
    const stories = a.History?.length ? a.History : 'Diary' in a ? a.Diary : []
    for (const line of stories) tree.append(element('p', line))
    tree.append(element('small', '家族树保留在世成员和最近 40 只离世成员。'))
  }
  who.onchange = () => show(all.get(who.value)!)
  show(all.get(name ?? '') ?? people[0])
  return family
}

export function conversation(
  id: number,
  g: Game,
  a: Animal,
  signal: AbortSignal,
) {
  const root = titled('和' + a.Name + '聊聊', 'chat')
  const head = element('div')
  head.className = 'chatHead'
  head.append(
    sprite(a.Kind, a.Coat),
    element('strong', a.Trait + '的' + a.Kind),
    element('small', formatTime(g.Tick)),
  )
  const messages = element('div')
  messages.className = 'messages'
  const menu = element('div')
  menu.className = 'questions'
  async function say(topic: string) {
    for (const b of menu.querySelectorAll('button')) b.disabled = true
    const mine = element('p', topic)
    mine.className = 'me'
    const reply = element('blockquote', '…')
    messages.append(mine, reply)
    messages.scrollTop = messages.scrollHeight
    try {
      const result = await ask(id, g.Revision, a.Name, topic, signal)
      reply.textContent = result.Text
      reply.append(
        element('small', result.AI ? 'AI 选自已核实的回答' : '本地回答'),
      )
    } catch (e) {
      reply.textContent = String(e)
    } finally {
      for (const b of menu.querySelectorAll('button')) b.disabled = false
      while (messages.children.length > 20) messages.firstElementChild?.remove()
      messages.scrollTop = messages.scrollHeight
    }
  }
  for (const q of [
    '今天过得怎样？',
    '你记得哪些地方？',
    '你想念谁？',
    '你还记得我吗？',
    '讲一件难忘的事吧。',
    '这里发生了什么？',
  ]) {
    menu.append(action(q, () => void say(q)))
  }
  root.append(
    head,
    messages,
    menu,
    element('small', '谈话期间时间暂停。聊天内容不写入存档。'),
  )
  return root
}

function chronicle(n: DayNote) {
  const sentences: string[] = []
  if (n.Births) sentences.push('这里迎来了 ' + n.Births + ' 只幼崽。')
  if (n.Lessons) sentences.push(n.Lessons + ' 只幼崽跟着家人认得了觅食的路。')
  if (n.Pollinations)
    sentences.push('蜜蜂在花间授粉 ' + n.Pollinations + ' 次，留下了新的浆果。')
  if (n.Seeds) sentences.push('种子发芽，长出了 ' + n.Seeds + ' 株树苗。')
  if (n.Dams)
    sentences.push('河狸筑起 ' + n.Dams + ' 座木坝，岸边有了新的池塘。')
  if (n.Deaths) sentences.push('我们也告别了 ' + n.Deaths + ' 位伙伴。')
  if (n.Wonders) sentences.push('这一天还能看见' + n.Wonders.join('、') + '。')
  return (
    sentences.join('') ||
    (n.Meals ? '动物们自己找到了 ' + n.Meals + ' 顿食物。' : '这段时间很安静。')
  )
}

export function almanac(g: Game) {
  const root = titled('世界自然志', 'almanac')
  const list = element('div')
  const chart = element('div')
  chart.className = 'historyChart'
  const max = Math.max(1, ...g.Almanac.map((n) => n.Residents))
  function select(i: number) {
    const n = g.Almanac[i]
    for (const b of chart.querySelectorAll('button'))
      b.classList.toggle('active', Number(b.dataset.index) === i)
    const label =
      '第 ' +
      (Math.floor(n.Start / ticksPerDay) + 1) +
      ' 天 · ' +
      n.Season +
      '季 · ' +
      n.Weather +
      (i === 0 ? '　今天' : '')
    const previous = action('‹ 前一天', () => select(i + 1))
    const next = action('后一天 ›', () => select(i - 1))
    previous.disabled = i === g.Almanac.length - 1
    next.disabled = i === 0
    const pager = element('div')
    pager.className = 'pager'
    pager.append(previous, element('strong', label), next)
    list.replaceChildren(
      pager,
      element('blockquote', chronicle(n)),
      element(
        'p',
        n.Residents +
          ' 只动物　' +
          n.Trees +
          ' 棵树　' +
          n.Water +
          ' 格水域　' +
          n.Meals +
          ' 次自主进食',
      ),
    )
    if (n.Start % ticksPerDay !== 0)
      list.append(
        element('small', '本页从 ' + formatTime(n.Start) + ' 开始记录。'),
      )
    for (const line of n.Highlights ?? []) list.append(element('p', line))
  }
  g.Almanac.forEach((n, i) => {
    const bar = action('', () => select(i))
    bar.title =
      '第 ' +
      (Math.floor(n.Start / ticksPerDay) + 1) +
      ' 天 · ' +
      n.Residents +
      ' 只'
    bar.setAttribute('aria-label', bar.title)
    bar.dataset.index = String(i)
    const fill = element('span')
    fill.style.height = Math.max(3, (100 * n.Residents) / max) + '%'
    bar.append(fill)
    chart.prepend(bar)
  })
  root.append(
    element('p', '种群数量随时间的变化 · 点击柱子翻阅最近 16 天'),
    chart,
    list,
    element('h3', '奇观收藏'),
  )
  for (const [name, hint] of Object.entries({
    雨后彩虹: '雨天过后的晴朗清晨',
    百花盛开: '春日晴天，种下十朵花',
    萤火虫之夜: '夏夜留出至少四格水域',
    枫叶雨: '沙盒秋日午后，保留四棵大树，避开风暴',
    冬夜极光: '沙盒冬季的第二晚，抬头看北方',
    流星雨: '在晴朗的夜里守候',
  })) {
    const unlocked = g.Wonders?.[name]
    root.append(
      element(
        'p',
        unlocked === undefined
          ? '◇ ' + name + '　' + hint
          : '◆ ' + name + '　初见于 ' + formatTime(unlocked),
      ),
    )
  }
  select(0)
  return root
}
