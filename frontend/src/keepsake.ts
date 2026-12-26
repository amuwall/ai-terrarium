import type { Animal, Biography, Sketch } from './api/worlds'
import { illustration } from './game/terrain'
import { formatTime } from './game/time'
import { element } from './paper'

export type Life = Animal | Biography

export function chapter(s: Sketch) {
  const line = s.Line
  if (/出生了|来到这片/.test(line)) return '初见世界'
  if (/迎来了孩子|认得了|教我认/.test(line)) return '家人的足迹'
  if (/送给你/.test(line)) return '给你的礼物'
  if (/朋友|想念|重逢/.test(line)) return '相遇与牵挂'
  if (/筑起|安了家|建好了/.test(line)) return '在这里安家'
  if (/躲到|争夺/.test(line)) return '惊险时刻'
  if (/长大成年/.test(line)) return '长大的日子'
  return '草木之间'
}

// A portable copy survives both the rolling family archive and a change
// of browser. Render original journal evidence in chronological order.
export function exportBook(a: Life, pages: Sketch[]) {
  const canvas = element('canvas')
  const width = 600
  const measure = canvas.getContext('2d')!
  const font = '20px system-ui, sans-serif'
  measure.font = font
  function wrap(text: string) {
    const lines: string[] = []
    let line = ''
    for (const c of text) {
      if (measure.measureText(line + c).width > 504) {
        lines.push(line)
        line = ''
      }
      line += c
    }
    return [...lines, line]
  }
  const entries = pages
    .slice()
    .reverse()
    .map((s) => ({ s, lines: wrap(s.Line) }))
  canvas.width = width
  canvas.height =
    150 + entries.reduce((h, p) => h + 390 + 32 * p.lines.length, 0)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#fff8e3'
  ctx.fillRect(0, 0, width, canvas.height)
  ctx.fillStyle = '#214f40'
  ctx.fillRect(0, 0, width, 92)
  ctx.fillStyle = '#fff8e3'
  ctx.font = 'bold 30px system-ui'
  ctx.fillText(a.Name + '  ·  Life Story', 48, 56)
  ctx.translate(48, 92)
  for (const { s, lines } of entries) {
    ctx.fillStyle = '#935f36'
    ctx.font = font
    ctx.fillText(
      chapter(s) +
        '　' +
        formatTime(s.Tick) +
        '　' +
        s.Season +
        ' · ' +
        s.Weather,
      0,
      42,
      504,
    )
    ctx.drawImage(illustration(s), 0, 60, 504, 272)
    ctx.fillStyle = '#214f40'
    lines.forEach((line, i) => ctx.fillText(line, 0, 368 + i * 32))
    ctx.translate(0, 390 + 32 * lines.length)
  }
  ctx.font = font
  ctx.fillText(
    'Reason' in a
      ? formatTime(a.Tick) + '　' + a.Reason
      : 'AI Terrarium　·　' + a.Kind + '　' + a.Trait,
    0,
    20,
    504,
  )
  const link = element('a')
  link.download = a.Name + '-Life Story.png'
  link.href = canvas.toDataURL()
  link.click()
}
