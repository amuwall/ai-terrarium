import { breeze } from './breeze'
import type { Frame } from '../api/worlds'
import { horizon, atmosphere } from './sky'
import { flying, poses, pose as animalPose } from './sprites'
import { terrain } from './terrain'
import { lifeStage } from './time'

const point = (cell: number) =>
  [(cell % 16) * 18 + 9, Math.floor(cell / 16) * 18 + 59] as const

// Only consecutive, adjacent positions are interpolated. Births, deaths,
// terrain changes and player edits appear at their actual snapshot boundary.
export function recording(canvas: HTMLCanvasElement) {
  canvas.width = 288
  canvas.height = 212
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  const sheets = new Map<string, HTMLCanvasElement>()
  const ground = document.createElement('canvas')
  ground.width = canvas.width
  ground.height = canvas.height
  const brush = ground.getContext('2d')!
  let previous: Frame | undefined

  return function draw(
    frames: Frame[],
    index: number,
    focus: string,
    fraction = 0,
  ) {
    const f = frames[index],
      next = frames[index + 1]
    if (previous !== f) {
      horizon(brush, f.Season, f.Tick)
      brush.save()
      brush.translate(0, 50)
      terrain(brush, f.Tiles, 16, f.Season, f.Trails, f.Tick, f.Snowprints)
      brush.restore()
      previous = f
    }
    ctx.drawImage(ground, 0, 0)
    const time = (f.Tick + fraction) * 480
    breeze(ctx, f, time, ground)
    const motion = (1 - Math.cos(Math.PI * fraction)) / 2
    function position(a: Frame['Subjects'][number]) {
      const b =
        next?.Tick === f.Tick + 1
          ? next.Subjects.find((b) => b.Name === a.Name)
          : undefined
      let [x, y] = point(a.Cell)
      const [u, v] = point(b?.Cell ?? a.Cell)
      const moving = Math.abs(x - u) + Math.abs(y - v) === 18
      const step = moving ? motion : 0
      const flip = u < x
      x = Math.round(x + (u - x) * step)
      y = Math.round(y + (v - y) * step)
      return { x, y, step, moving, flip }
    }
    const target = f.Subjects.find((a) => a.Name === focus)
    const marker = target ? position(target) : undefined
    for (const [width, color] of [
      [3, '#61452c'],
      [1, '#ffe469'],
    ] as const) {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      let connected = false
      for (let i = 0; i <= index; i++) {
        const a = frames[i].Subjects.find((a) => a.Name === focus)
        if (!a) {
          connected = false
          continue
        }
        const [x, y] = point(a.Cell)
        if (connected) ctx.lineTo(x + 0.5, y + 7.5)
        else ctx.moveTo(x + 0.5, y + 7.5)
        connected = true
      }
      if (marker && connected) ctx.lineTo(marker.x + 0.5, marker.y + 7.5)
      ctx.stroke()
    }
    for (const a of f.Subjects) {
      const key = a.Kind + a.Coat
      if (!sheets.has(key)) sheets.set(key, poses(a.Kind, a.Coat))
      const { x, y, step, moving, flip } = position(a)
      const rest = a.Action === '休息' || a.Action === '冬眠',
        eating = a.Action === '进食' || a.Action === '捕食'
      const fly = flying(a.Kind) && !rest && !eating
      const pose = animalPose(a.Kind, a.Action, moving, time)
      const size = lifeStage(a.Age) === '幼年' ? 16 : 18
      const lift = fly ? 3 : Math.round(Math.sin(Math.PI * step) * 3)
      ctx.fillStyle = '#24534355'
      ctx.fillRect(x - 5, y + 5, 10, 2)
      ctx.save()
      ctx.translate(x, y - lift - 1)
      if (flip) ctx.scale(-1, 1)
      ctx.drawImage(
        sheets.get(key)!,
        pose * 16,
        0,
        16,
        16,
        -size / 2,
        -size / 2,
        size,
        size,
      )
      ctx.restore()
    }
    atmosphere(ctx, f, time)
    if (marker) {
      const { x, y } = marker
      ctx.fillStyle = '#31442c'
      ctx.fillRect(x - 4, y - 14, 9, 4)
      ctx.fillRect(x - 2, y - 10, 5, 2)
      ctx.fillStyle = '#fff5a5'
      ctx.fillRect(x - 3, y - 13, 7, 2)
      ctx.fillRect(x - 1, y - 11, 3, 2)
      for (const [width, color] of [
        [3, '#4a4c2d'],
        [1, '#fff8be'],
      ] as const) {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.strokeRect(x - 8.5, y - 8.5, 17, 17)
      }
    }
  }
}
