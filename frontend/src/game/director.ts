import type { Animal, Game } from '../api/worlds'
import { ask } from '../api/worlds'
import { formatTime } from './time'

const work: Record<string, string> = {
  嬉戏: '正挨着家人开心地玩耍。',
  来访: '循着新景观的气息，来这里安家了。',
  赠礼: '给你送来了一件小礼物。',
  授粉: '刚把花粉带到了另一朵花上。',
  藏果: '刚为冬天埋下了一颗浆果。',
  筑坝: '刚刚筑好木坝，岸边多了一方池塘。',
  挖洞: '刚在这里挖好了兔洞。',
  筑巢: '刚刚安好了自己的小窝。',
  播种: '刚刚让一颗种子在远处落了脚。',
  躲避: '发现了狐狸，正在躲避。',
  跟随双亲: '正跟着家人认路。',
  滤食: '刚从水里滤出一餐。',
  结伴: '正在追赶前面的鹿。',
  归巢: '正在回睡窝的路上。',
  冬眠: '蜷起身子，在睡梦里过冬。',
}

export function director(caption: HTMLElement) {
  let name = '',
    due = 0,
    previous = '',
    request: AbortController | undefined
  let voice = ''
  let last: Game | undefined,
    index = -1
  function choose(g: Game, time: number) {
    const residents = g.Animals
    const start = residents.findIndex((a) => a.Name === name) + 1
    const order = residents.slice(start).concat(residents.slice(0, start))
    const special = order.find((a) => work[a.Action] && a.Name !== name)
    if (
      time >= due ||
      !residents.some((a) => a.Name === name) ||
      (special && time >= due - 3800)
    ) {
      name = (special ?? order[0])?.Name ?? ''
      due = time + 8500
    }
    return residents.findIndex((a) => a.Name === name)
  }
  function narrate(id: number, g: Game, a: Animal | undefined) {
    if (!a) {
      caption.textContent =
        formatTime(g.Tick) +
        '　' +
        g.Season +
        '季 · ' +
        g.Weather +
        '　' +
        (g.Wonder || '草木仍在生长。')
      return
    }
    if (previous !== name) {
      previous = name
      voice = ''
      request?.abort()
      // The optional model chooses a verified, past-tense detail. It never
      // controls the camera or delays the next simulation step.
      if (g.AI.startsWith('AI · ')) {
        const controller = (request = new AbortController())
        void ask(id, g.Revision, name, '纪录片旁白', controller.signal)
          .then((result) => {
            if (!controller.signal.aborted && result.AI) {
              voice = result.Text
              last = undefined
            }
          })
          .catch(() => {})
      }
    }
    const line = work[a.Action] ?? (voice || a.Name + '正在' + a.Action + '。')
    caption.textContent =
      g.Season + ' · ' + a.Kind + '　' + (work[a.Action] ? a.Name : '') + line
  }
  return {
    focus(id: number, g: Game, time: number) {
      if (last === g && time < due) return index
      last = g
      index = choose(g, time)
      narrate(id, g, g.Animals[index])
      return index
    },
    stop() {
      request?.abort()
      previous = name = voice = ''
      due = 0
      last = undefined
      index = -1
      caption.textContent = ''
    },
  }
}
