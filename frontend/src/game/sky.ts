import type { Game } from '../api/worlds'
import { ticksPerDay } from './time'

// The meadow and recorded scenes use the same horizon and daylight clock.
const hills: Record<string, string[]> = {
  春: [
    '#87d9ec',
    '#b7ebec',
    '#76b8ac',
    '#499a79',
    '#367762',
    '#4b936c',
    '#286854',
    '#559f62',
    '#84c967',
  ],
  夏: [
    '#6dcced',
    '#b5ebea',
    '#60b0a0',
    '#378b72',
    '#286859',
    '#418462',
    '#1f6552',
    '#4e9a58',
    '#79bf4c',
  ],
  秋: [
    '#9cd6df',
    '#ffebbc',
    '#beae7e',
    '#af764f',
    '#744837',
    '#a3613c',
    '#914634',
    '#cf743a',
    '#e5a643',
  ],
  冬: [
    '#9bc5df',
    '#e2f7f7',
    '#95b8cf',
    '#6994a8',
    '#375c72',
    '#6997a4',
    '#47637f',
    '#acd1d8',
    '#edf9f5',
  ],
}

export function horizon(
  ctx: CanvasRenderingContext2D,
  season: string,
  tick = 30,
  seconds = 0,
) {
  const [sky, haze, far, near, fir, pine, low, leaf, tip] =
    hills[season] ?? hills.春
  let seed = 473
  const rand = (n: number) => (seed = (seed * 16807) % 2147483647) % (n + 1)
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const oval = (x: number, y: number, w: number, h: number, c: string) => {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i / h) ** 2))
      rect(x - r, y + i, 2 * r + 1, 1, c)
    }
  }
  const phase = (tick % ticksPerDay) / ticksPerDay
  const dawn = Math.abs(Math.sin(phase * 2 * Math.PI))
  const night = phase >= 0.5
  const gradient = ctx.createLinearGradient(0, 0, 0, 46)
  gradient.addColorStop(0, night ? '#253068' : dawn < 0.45 ? '#86bbd9' : sky)
  gradient.addColorStop(1, night ? '#91769e' : dawn < 0.45 ? '#ffcd8c' : haze)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 288, 50)
  if (!night) {
    const x = Math.round(248 - 410 * phase),
      y = 23 - Math.round(dawn * 12)
    oval(x, y, 16, 16, '#fff8a044')
    oval(x, y, 11, 11, '#fff3a4')
    oval(x, y, 9, 9, '#fffad0')
  }
  for (const [cx, cy] of [
    [8, 13],
    [86, 8],
    [161, 19],
    [256, 8],
  ]) {
    const offset = (cx + Math.floor(seconds * (cy === 8 ? 1 : 2))) % 350
    const radii = Array.from({ length: 5 }, () => 3 + rand(4))
    for (const left of [offset, offset - 350]) {
      radii.forEach((r, i) =>
        oval(left + i * 7, cy, 10, r, night ? '#616993' : '#fffde4'),
      )
      rect(left - 9, cy + 3, 48, 3, night ? '#505882' : '#e4f4df')
      rect(left, cy + 6, 34, 1, night ? '#44497b' : '#fffbe0')
    }
  }
  for (let i = 0; i < 288; i += 2) {
    const edge = Math.round(30 + 7 * Math.sin(i / 21) + 4 * Math.sin(i / 9))
    rect(i, edge, 2, 50 - edge, far)
    if (season === '冬' && edge < 27)
      rect(i, edge, 2, Math.min(4, 27 - edge), tip)
    const ridge = Math.round(38 + 6 * Math.cos(i / 16))
    rect(i, ridge, 2, 50 - ridge, near)
  }
  for (let i = 0; i < 288; i += 3 + rand(5)) {
    const base = 45 + rand(4),
      height = 7 + rand(10)
    for (let j = 0; j < height; j++) {
      const half = Math.floor(j / 4)
      rect(i - half, base - height + j, half * 2 + 1, 1, fir)
      if (half) rect(i - half, base - height + j, half, 1, pine)
    }
  }
  for (let i = 0; i < 288; i += 6) {
    oval(i, 47, 7, 3 + rand(3), low)
    oval(i, 47, 6, 2 + rand(3), leaf)
    oval(i - 1, 46, 4, 1 + rand(3), tip)
  }
}

type Sky = Pick<Game, 'Tick' | 'Season' | 'Weather' | 'Wonder'> & {
  Mode?: string
}

// Wall-clock time affects only the decorative motion between simulation steps.
export function atmosphere(
  ctx: CanvasRenderingContext2D,
  game: Sky,
  time: number,
) {
  const phase = game.Tick % ticksPerDay
  const night = Math.min(
    1,
    Math.max(0, (phase - (ticksPerDay / 2 - 6)) / 6),
    (ticksPerDay - phase) / 6,
  )
  const gold = Math.max(
    0,
    1 - Math.min(phase, Math.abs(phase - 54), ticksPerDay - phase) / 10,
  )
  const cast = (color: string, alpha: number) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 288, 212)
  }
  ctx.save()
  const weather = game.Weather
  if (weather === '雨' || weather === '风暴' || weather === '雪') {
    const snow = weather === '雪'
    cast('#27425c', weather === '风暴' ? 0.3 : 0.09)
    ctx.fillStyle = '#ffffff'
    ctx.globalAlpha = 0.72
    for (let i = 0; i < 70; i++) {
      const drift = snow ? Math.round(Math.sin(i + time / 760) * 4) : 0
      ctx.fillRect(
        ((i * 71) % 288) + drift,
        Math.floor((i * 37 + time / (snow ? 45 : 8)) % 212),
        1,
        snow ? 1 : 4,
      )
    }
  } else if (weather === '干旱' || game.Season === '秋') cast('#ffae41', 0.1)
  if (phase < 20 && (game.Mode === '迷雾森林' || weather === '晴')) {
    ctx.fillStyle = '#fffbe3'
    ctx.globalAlpha =
      (1 - phase / 20) * (game.Mode === '迷雾森林' ? 0.21 : 0.09)
    for (let i = 0; i < 10; i++) {
      const x = Math.round((i * 71 + time / 100) % 390) - 90,
        y = 42 + i * 9
      ctx.fillRect(x, y, 94, 4)
      ctx.fillRect(x + 13, y - 3, 62, 3)
      ctx.fillRect(x + 23, y + 4, 57, 2)
    }
  }
  if (night) {
    cast('#142556', night * 0.43)
    ctx.globalAlpha = night
    ctx.fillStyle = '#fff7d1'
    for (let i = -10; i <= 10; i++) {
      const r = Math.round(Math.sqrt(100 - i * i))
      ctx.fillRect(216 - r, 16 + i, 2 * r + 1, 1)
    }
    for (let i = 0; i < 38; i++)
      ctx.fillRect((i * 73) % 287, (i * 37 + i * i) % 24, 1, 1)
  }
  if (gold) cast('#ffad61', gold * 0.14)
  if (game.Wonder === '雨后彩虹') {
    ctx.globalAlpha = 0.82
    const colors = [
      '#f99783',
      '#ffbc75',
      '#ffee91',
      '#b9ed8a',
      '#85d9e0',
      '#bba7dd',
    ]
    colors.forEach((color, j) => {
      ctx.fillStyle = color
      for (let n = 0; n <= 68; n++) {
        const y = 43 - Math.round(Math.sin((n * Math.PI) / 68) * (40 - 2 * j))
        if (y < 34) ctx.fillRect(40 + n * 2, y, 2, 3)
      }
    })
  }
  if (game.Wonder === '冬夜极光') {
    for (let x = 0; x < 288; x += 2) {
      const wave = x / 31 + time / 2400
      const rim = Math.round(
        16 + 7 * Math.sin(wave) + 4 * Math.sin(x / 12 - time / 1800),
      )
      const strength = 0.55 + 0.35 * Math.cos(x / 9 + time / 900)
      for (let j = 0; j < 7; j++) {
        ctx.fillStyle = j < 2 ? '#90ffcf' : j < 5 ? '#50d6de' : '#be97ff'
        ctx.globalAlpha = strength * (1 - j / 7) * 0.75
        ctx.fillRect(x, rim - j * 3, 2, 3)
      }
    }
  }
  if (game.Wonder === '枫叶雨') {
    for (let i = 0; i < 46; i++) {
      const t = time / (3100 + i * 41) + i * 0.37
      const x =
        Math.floor((i * 71 + time / 82 + 10 * Math.cos(t * 12)) % 294) - 3
      const y = 30 + Math.floor((t % 1) * 185)
      ctx.globalAlpha = 0.92
      ctx.fillStyle = ['#be4134', '#ffb437', '#e96822'][i % 3]
      ctx.fillRect(x, y, 3, 2)
      ctx.fillRect(x + 1, y - 1, 1, 4)
      ctx.fillStyle = '#ffe080'
      ctx.fillRect(x + (Math.sin(t * 15) > 0 ? 2 : 0), y, 1, 1)
    }
  }
  if (game.Wonder === '流星雨') {
    ctx.fillStyle = '#fff5ba'
    for (let k = 0; k < 4; k++) {
      const tail = (time / 1400 + k * 0.29) % 1
      if (tail > 0.65) continue
      for (let n = 0; n < 10; n++) {
        const x = Math.round(56 + 64 * k - 60 * tail) + n * 2
        const y = Math.round(30 * tail) - n
        ctx.globalAlpha = 1 - n / 10
        ctx.fillRect(x, y, 2, 1)
      }
    }
  }
  const motes =
    game.Wonder === '萤火虫之夜' ? 96 : game.Wonder === '百花盛开' ? 68 : 22
  for (let i = 0; i < motes; i++) {
    const x = Math.round((i * 47 + time / 200) % 288)
    const y = Math.round(62 + ((i * 37) % 142) + Math.sin(time / 760 + i) * 5)
    if (night > 0.47 && game.Season !== '冬') {
      const blink = (1 + Math.sin(time / 380 + i)) / 2
      ctx.fillStyle = '#faff79'
      ctx.globalAlpha = blink * 0.2
      ctx.fillRect(x - 2, y - 2, 5, 5)
      ctx.fillStyle = '#ffff98'
      ctx.globalAlpha = blink
      ctx.fillRect(x, y, 2, 1)
    } else if (game.Season === '秋' || game.Season === '春') {
      ctx.fillStyle = game.Season === '春' ? '#ffe3ce' : '#ff8841'
      ctx.globalAlpha = 0.85
      ctx.fillRect(x, y, 2, 1)
    }
  }
  ctx.restore()
}
