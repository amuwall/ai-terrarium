import type { Animal, Game } from './api/worlds'
import { ticksPerDay } from './game/time'
import { flying } from './game/sprites'
import { element } from './paper'
const targets: Record<string, (a: Animal[], g: Game) => boolean> = {
  初次相遇: (a) => a.length > 0,
  四位伙伴: (a) => a.length >= 4,
  亲子同框: (a) =>
    a.some((child) => a.some((parent) => child.Parents?.includes(parent.Name))),
  片刻小憩: (a) => a.some((v) => v.Action === '休息' || v.Action === '冬眠'),
  河狸筑坝: (a) => a.some((v) => v.Action === '筑坝'),
  花粉快递: (a) => a.some((v) => v.Kind === '蜜蜂' && v.Pollen > 0),
  秋日储粮: (a, g) => g.Season === '秋' && a.some((v) => v.Action === '藏果'),
  水下晚餐: (a, g) =>
    g.Tick % ticksPerDay >= ticksPerDay / 2 &&
    a.some((v) => v.Action === '滤食'),
  雪中漫步: (a, g) =>
    g.Weather === '雪' &&
    a.some(
      (v) =>
        g.Snowprints?.[v.Pos] === g.Tick &&
        !flying(v.Kind) &&
        v.Kind !== '小鱼',
    ),
}
export function trophies(id: number, g: Game, subjects?: Animal[]) {
  const key = 'terrarium:photos:' + id
  const card = element('article')
  let earned: string[] = []
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(stored))
      earned = Object.keys(targets).filter((k) => stored.includes(k))
    if (subjects) {
      const fresh = Object.keys(targets).filter(
        (k) => !earned.includes(k) && targets[k](subjects, g),
      )
      if (fresh.length) {
        earned.push(...fresh)
        localStorage.setItem(key, JSON.stringify(earned))
        card.append(element('p', '新发现 · ' + fresh.join('、')))
      }
    }
  } catch {
    card.append(element('p', '此浏览器无法保存摄影进度。'))
  }
  card.prepend(
    element(
      'strong',
      '摄影手册　' + earned.length + ' / ' + Object.keys(targets).length,
    ),
  )
  const row = element('div')
  for (const name of Object.keys(targets)) {
    const badge = element('span', name)
    if (earned.includes(name)) badge.className = 'seen'
    row.append(badge)
  }
  card.append(row)
  return card
}
