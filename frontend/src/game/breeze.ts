import type { Game } from '../api/worlds'
import { wet } from './terrain'
import { ticksPerDay } from './time'

// Draw at world resolution. Wind travels across the meadow, so adjacent
// blades bend together even when the simulation is paused.
export function breeze(ctx: CanvasRenderingContext2D, g: Game, time: number) {
  const phase = (g.Tick % ticksPerDay) / ticksPerDay
  const sun = Math.cos(phase * Math.PI * 2)
  const gust = g.Weather === '风暴' ? 2 : 1
  ctx.save()
  for (let i = 0; i < g.Tiles.length; i++) {
    const k = g.Tiles[i],
      x = (i % 16) * 18 + 9,
      y = Math.floor(i / 16) * 18 + 59
    const wind = Math.sin(time / 650 - x / 25 + y / 18)
    const drift = Math.round(wind * gust)
    if (k === '树木') {
      ctx.fillStyle = '#17453930'
      for (let j = 0; j < 7; j++) {
        const w = 4 + Math.round(Math.sin((j / 7) * Math.PI) * 6)
        ctx.fillRect(x - w + Math.round(j * sun * 2), y + 3 + j, w * 2, 1)
      }
      if (g.Season === '冬') continue
      ctx.fillStyle = g.Season === '秋' ? '#ffcf67ba' : '#f4ffac99'
      for (let n = 0; n < 4; n++) {
        const dx = ((i + 5 * n) % 13) - 6
        ctx.fillRect(x + dx + drift, y - 11 + ((n * i) % 5), 2, 1)
      }
      if (i % 3 === 0) {
        const t = (time / 3700 + i * 0.39) % 1
        ctx.fillStyle = g.Season === '秋' ? '#f77938' : '#e7ed70'
        ctx.fillRect(
          x + Math.round(8 * Math.sin(4 * t) + 5 * t),
          y - 10 + Math.floor(17 * t),
          2,
          1,
        )
      }
    } else if (!k && g.Season !== '冬') {
      const a = x + (i % 7) - 3,
        b = y + (i % 9) - 4
      ctx.fillStyle = g.Season === '秋' ? '#b57a39' : '#519846'
      ctx.fillRect(a, b, 1, 2)
      ctx.fillRect(a + drift, b - 1, 1, 1)
      ctx.fillRect(a + 2 + drift, b, 1, 2)
      if (wind > 0.45) {
        ctx.fillStyle = '#fff7a5af'
        ctx.fillRect(a + drift, b - 2, 2, 1)
      }
    } else if (wet(k) && k !== '木坝' && k !== '浅滩') {
      ctx.fillStyle = '#b7ffff88'
      if (i % 5 === 0) ctx.fillRect(x + drift - 6, y + (i % 11) - 5, 4, 1)
      if (g.Tiles[i - 16] === '树木') {
        ctx.fillStyle = '#24696866'
        for (let j = 0; j < 5; j++)
          ctx.fillRect(x - 5 + ((j + drift) % 3), y - 8 + j * 2, 11 - j, 1)
      }
    }
  }
  ctx.restore()
}
