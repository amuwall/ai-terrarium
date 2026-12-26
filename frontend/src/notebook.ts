import { chapter, exportBook, type Life } from './keepsake'
import { trophies } from './photography'
import { element, action } from './paper'
import type { Game, Animal, World, Clip } from './api/worlds'
import { sprite } from './game/sprites'
import { illustration } from './game/terrain'
import { formatTime } from './game/time'

const profiles: Record<string, [string, string[]]> = {
  兔子: [
    '喜欢青草和胡萝卜。在沙盒中长到四分之一天，试着留出空地等它挖洞。',
    ['躲避', '挖洞'],
  ],
  刺猬: ['白天休息，夜里找昆虫。冬天吃饱后会蜷起来冬眠。', ['冬眠']],
  猫头鹰: ['在森林上空盘旋，白天吃饱后休息，夜间出发捕虫。', []],
  梅花鹿: [
    '喜欢青草和灌丛。在沙盒中，离群的小鹿会尝试跟上前面的鹿。',
    ['结伴'],
  ],
  小鱼: ['只能生活在水里，深水中的浮游生物每半天补充一次。', ['滤食']],
  狐狸: ['饥饿时会追踪兔子和松鼠，也能靠浆果充饥。', ['追踪猎物', '捕食']],
  蝴蝶: ['在花间飞舞，能飞过河流和林木。', []],
  青蛙: ['能在深水中游动，最喜欢寻找昆虫。', []],
  蜜蜂: [
    '采过花蜜后会携带花粉，找到另一朵花时，能在附近空地结出浆果。',
    ['携粉', '授粉'],
  ],
  小鸟: [
    '吃下浆果，飞出两格后寻找空地播种。每天最多种一株，树冠间会留出空隙。',
    ['携种', '播种', '筑巢'],
  ],
  河狸: [
    '吃青草和浆果。会在树旁拾枝，前往河边筑坝，让旁边的空地变成池塘。世界里最多保留三座木坝。',
    ['拾枝', '运枝', '筑坝'],
  ],
  松鼠: [
    '在沙盒的秋天，给它身旁留一颗浆果和一块空地。没被吃掉的冬粮可能在春天发芽。',
    ['躲避', '藏果'],
  ],
}

export function fieldGuide(game: Game) {
  const guide = element('div', '')
  const discoveries = game.Discoveries
  guide.append(
    element(
      'h2',
      '自然图鉴 · ' +
        Object.keys(discoveries).length +
        ' / ' +
        Object.keys(profiles).length,
    ),
    element(
      'p',
      '每个世界独立记录。动物第一次做出新动作时，会点亮相应的标签。',
    ),
  )
  for (const [kind, [description, extra]] of Object.entries(profiles)) {
    const card = element('article', '')
    const actions = discoveries[kind]
    const icon = sprite(kind)
    if (!actions) icon.style.filter = 'brightness(0.35)'
    card.append(
      icon,
      element(
        'strong',
        kind +
          '　' +
          (actions
            ? game.Animals.filter((a) => a.Kind === kind).length + ' 只在此'
            : '尚未发现'),
      ),
      element('p', actions ? description : '用工具栏引入这种动物。'),
    )
    if (actions) {
      const targets = new Set([
        '探索',
        '觅食',
        '进食',
        '休息',
        '陪伴',
        '跟随双亲',
        '归巢',
        ...extra,
        ...actions,
      ])
      for (const name of targets) {
        const badge = element(
          'span',
          actions.includes(name) ? '✓ ' + name : name,
        )
        if (actions.includes(name)) badge.className = 'seen'
        card.append(badge)
      }
    }
    guide.append(card)
  }
  return guide
}

export function storybook(
  a: Life,
  clips: Clip[],
  watch: (clip: Clip) => void,
  family: () => void,
) {
  const pages = [...(a.Sketches ?? [])]
  if (a.FirstPage) pages.push(a.FirstPage)
  const book = element('div', '')
  book.className = 'book'
  let index = 0
  function turn() {
    const s = pages[index]
    const prev = element('button', '‹ 上一页'),
      next = element('button', '下一页 ›')
    prev.disabled = index === 0
    next.disabled = index === pages.length - 1
    prev.onclick = () => {
      index--
      turn()
    }
    next.onclick = () => {
      index++
      turn()
    }
    const controls = element('div', '')
    controls.append(
      prev,
      element('small', index + 1 + ' / ' + pages.length),
      next,
    )
    book.replaceChildren(
      element('h2', a.Name + ' · Life Story'),
      element('strong', chapter(s)),
      element('p', formatTime(s.Tick) + '　' + s.Season + '季 · ' + s.Weather),
      illustration(s),
      element('blockquote', s.Line),
      controls,
    )
    const clip = clips.find(
      (c) =>
        c.Tick === s.Tick &&
        c.Moments.some(
          (m) => m.Name === a.Name && s.Line.endsWith('我' + m.Line),
        ),
    )
    if ('Reason' in a)
      book.append(element('p', formatTime(a.Tick) + ' · ' + a.Reason))
    book.append(action('收藏绘本 · 下载长图', () => exportBook(a, pages)))
    if (clip) book.append(action('▶ 回放这一刻', () => watch(clip)))
    book.append(action('查看家族树', family))
  }
  turn()
  return book
}

interface Photo {
  image: string
  caption: string
  subjects: string
}
const key = (id: number) => 'terrarium:album:' + id
function photos(id: number): Photo[] {
  const list: Photo[] = JSON.parse(localStorage.getItem(key(id)) || '[]')
  return list
    .filter(
      (p) =>
        typeof p?.image === 'string' &&
        p.image.startsWith('data:image/png;base64,'),
    )
    .slice(0, 12)
}
export function album(
  world: World,
  game: Game,
  image?: string,
  subjects?: Animal[],
) {
  const gallery = element('div', '')
  gallery.append(
    element('h2', world.name + ' · 相册'),
    trophies(world.id, game, subjects),
    element('p', '此浏览器为每个世界保留最近 12 张照片。点击照片可下载 PNG。'),
  )
  let list: Photo[] = []
  const photo = image
    ? {
        image,
        caption:
          formatTime(game.Tick) +
          '　' +
          game.Season +
          '季 · ' +
          game.Weather +
          (game.Wonder ? '　' + game.Wonder : ''),
        subjects:
          subjects?.map((a) => a.Name + ' · ' + a.Action).join('　') ?? '',
      }
    : undefined
  try {
    list = photos(world.id)
    if (photo) {
      list = [photo, ...list].slice(0, 12)
      localStorage.setItem(key(world.id), JSON.stringify(list))
    }
  } catch {
    if (photo) list = [photo]
    gallery.append(
      element(
        'p',
        photo ? '无法保存到浏览器，请点击照片下载。' : '无法读取浏览器相册。',
      ),
    )
  }
  if (!list.length)
    gallery.append(element('p', '还没有照片。调好镜头，按下「拍照」吧。'))
  for (const item of list) {
    const link = element('a', '')
    const preview = new Image()
    preview.src = link.href = item.image
    preview.alt = item.caption
    link.download = world.name + '-' + item.caption + '.png'
    link.append(preview)
    gallery.append(
      link,
      element('strong', item.caption),
      element('p', item.subjects),
    )
  }
  return gallery
}
