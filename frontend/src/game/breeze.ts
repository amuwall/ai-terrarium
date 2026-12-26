import type { Game } from '../api/worlds'
import { wet } from './terrain'
import { ticksPerDay } from './time'

// Draw at world resolution. Wind travels across the meadow, so adjacent
// blades bend together even when the simulation is paused.
export function breeze(
  ctx: CanvasRenderingContext2D,
  g: Pick<Game, 'Tick' | 'Weather' | 'Season' | 'Tiles'>,
  time: number,
  ground: HTMLCanvasElement,
) {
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
      if (sun > -0.95 && g.Weather === '晴') {
        ctx.fillStyle = '#fffeb35c'
        for (let n = 0; n < 6; n++) {
          const dy = (n % 3) + 4
          ctx.fillRect(
            x + Math.round(sun * dy * 2) + ((n * 7) % 13) - 6 + drift,
            y + dy,
            2 + (n % 3),
            1,
          )
        }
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
    } else if (k === '瀑布') {
      ctx.fillStyle = '#eeffff'
      for (let j = 0; j < 4; j++) {
        ctx.fillRect(
          x - 4 + j * 2,
          y - 7 + Math.floor((time / 70 + 3 * j) % 7),
          1,
          3,
        )
        const t = (time / 540 + j * 0.31) % 1
        ctx.fillRect(
          x + Math.round((j % 2 ? 1 : -1) * (3 + t * 4)),
          y + 2 - Math.round(Math.sin(t * Math.PI) * 3),
          1,
          1,
        )
      }
    } else if (k === '河流' || k === '池塘') {
      ctx.fillStyle = '#b7ffff88'
      if (i % 5 === 0) ctx.fillRect(x + drift - 6, y + (i % 11) - 5, 4, 1)
      // Mirror narrow scanlines from the bank, with independent wave offsets.
      if (['树木', '鸟屋', '花园', '倒木'].includes(g.Tiles[i - 16])) {
        ctx.globalAlpha = 0.38
        for (let j = 0; j < 12; j++) {
          const w = 6 - Math.floor(j / 5)
          const dx = Math.round(Math.sin(time / 410 + j * 1.7 + i))
          ctx.drawImage(
            ground,
            x - w,
            y - 12 - j * 2,
            w * 2,
            1,
            x - w + dx,
            y - 7 + j,
            w * 2,
            1,
          )
        }
        ctx.globalAlpha = 1
      }
      if (phase > 0.5 && x > 183 && x < 248) {
        ctx.fillStyle = '#fffcd995'
        ctx.fillRect(x + drift - 3, y + Math.round(wind * 4), 6, 1)
        ctx.fillRect(x + drift + 1, y + 3, 3, 1)
      }
      if (i % 16 !== 15 && !wet(g.Tiles[i + 1])) {
        ctx.fillStyle = '#38786d'
        ctx.fillRect(x + 6, y + 3, 3, 2)
        ctx.fillStyle = '#ffe6ac'
        ctx.fillRect(x + 6, y + 2, 2, 1)
        ctx.fillStyle = '#426e40'
        ctx.fillRect(x + 8, y - 2, 1, 5)
        ctx.fillRect(x + 7 + drift, y - 3, 2, 2)
      }
    }
  }
  ctx.restore()
}
