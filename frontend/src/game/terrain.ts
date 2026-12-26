import { sprite } from './sprites'
import { ticksPerDay } from './time'
import type { Sketch } from '../api/worlds'

export const wet = (t: string) =>
  ['池塘', '浅滩', '河流', '木坝', '河上木桥', '池上木桥', '瀑布'].includes(t)
const seasons: Record<string, string[]> = {
  春: [
    '#a6d966',
    '#8fc961',
    '#c7e97a',
    '#61a85b',
    '#205d50',
    '#308558',
    '#67b844',
    '#b4df55',
  ],
  夏: [
    '#8ac95a',
    '#79bb53',
    '#a8de67',
    '#579d54',
    '#164f4a',
    '#217955',
    '#46a653',
    '#9ed952',
  ],
  秋: [
    '#e7c36a',
    '#dcb15e',
    '#f6d87c',
    '#bf884a',
    '#794342',
    '#b95832',
    '#ed8538',
    '#ffcc55',
  ],
  冬: [
    '#dff3ef',
    '#ccdfeb',
    '#fffbed',
    '#99b9cc',
    '#2a5965',
    '#50868d',
    '#9ac6c7',
    '#f7fffa',
  ],
}
const plants = new Map<string, HTMLCanvasElement>()

// Shared pixel brush for the live landscape and the smaller journal scenes.
export function terrain(
  ctx: CanvasRenderingContext2D,
  tiles: string[],
  cols: number,
  season: string,
  trails?: number[],
  tick = 0,
  snowprints?: Record<number, number>,
) {
  const [grass, shade, light, deep, edge, low, leaf, tip] =
    seasons[season] ?? seasons.春
  const width = cols * 18,
    height = (tiles.length / cols) * 18
  let seed = 81
  const roll = (n: number) => (seed = (seed * 16807) % 2147483647) % n
  const box = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const oval = (x: number, y: number, w: number, h: number, c: string) => {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i / (h + 0.35)) ** 2))
      box(x - r, y + i, 2 * r + 1, 1, c)
    }
  }
  box(0, 0, width, height, grass)
  for (let i = 0; i < tiles.length * 2; i++)
    oval(
      roll(width),
      roll(height),
      4 + roll(13),
      2 + roll(5),
      i % 3 ? shade : grass,
    )
  for (let i = 0; i < tiles.length * 6; i++) {
    const x = roll(width),
      y = roll(height)
    box(x, y, 1 + roll(4), 1, i % 3 ? light : deep)
    if (i % 7 === 0) {
      box(x + 1, y - 2, 1, 2, deep)
      box(x + 3, y - 1, 1, 1, deep)
      if (i % 4 === 0) box(x, y - 3, 2, 1, i % 8 ? '#fff6c7' : '#ff997b')
    }
  }

  const each = (fn: (k: string, x: number, y: number, i: number) => void) =>
    tiles.forEach((k, i) =>
      fn(k, (i % cols) * 18 + 9, Math.floor(i / cols) * 18 + 9, i),
    )
  // Small, offset scuffs avoid drawing a road between two adjacent squares
  // that animals visited independently. The footprints deepen with use.
  if (season === '冬') {
    const phase = (tick % (ticksPerDay * 2)) / ticksPerDay
    if (phase < 0.5) {
      // Successively cover the last ochre patches during the first snowfall.
      for (let j = 0; j < tiles.length; j++) {
        const x = roll(width),
          y = roll(height),
          r = roll(9) + 2
        if ((j * 13) % 101 > phase * 202)
          oval(x, y, r, Math.floor(r / 2), '#b8b690')
      }
    }
    for (const [pos, step] of Object.entries(snowprints ?? {})) {
      const p = Number(pos),
        x = (p % cols) * 18 + 9,
        y = Math.floor(p / cols) * 18 + 9
      if (wet(tiles[p])) continue
      ctx.save()
      ctx.globalAlpha = Math.max(0, 1 - (tick - step) / (ticksPerDay / 6))
      for (let j = -1; j <= 1; j++) {
        const u = x + j * 5,
          v = y + (j === 0 ? 2 : -1)
        box(u - 1, v, 3, 2, '#83aabb')
        box(u - 1, v - 2, 1, 1, '#7294a9')
        box(u + 1, v - 2, 1, 1, '#7294a9')
        box(u - 1, v + 2, 3, 1, '#ffffff')
      }
      ctx.restore()
    }
  } else if (trails)
    each((tile, x, y, i) => {
      if (wet(tile) || trails[i] < 3) return
      const tint = season === '秋' ? '#d7a365' : '#d7c474'
      const print = '#b99257'
      const stage = Math.max(1, Math.floor(trails[i] / 3))
      const horizontal = (i * 37) % 11 < 5
      const slope = ((i * 13) % 7) - 3
      ctx.save()
      ctx.globalAlpha = 0.32 + stage * 0.12
      for (let j = -stage; j <= stage; j++) {
        const offset = Math.round((j * slope) / 3) + (Math.abs(j) % 2)
        const cx = x + (horizontal ? j * 3 : offset)
        const cy = y + (horizontal ? offset : j * 3)
        oval(cx, cy, 2 + ((i + j) % 2), 2, tint)
        if (j % 2) {
          box(cx, cy, 1, 1, print)
          box(cx - 1, cy - 1, 1, 1, print)
        }
      }
      ctx.restore()
    })
  // Blend short radial gradients to round the shoreline between neighbouring cells.
  const water = new Float32Array(width * height)
  each((k, x, y) => {
    if (!wet(k)) return
    for (let j = Math.max(0, y - 17); j < Math.min(y + 18, height); j++)
      for (let i = Math.max(0, x - 17); i < Math.min(x + 18, width); i++) {
        const falloff = Math.max(0, 1 - ((x - i) ** 2 + (y - j) ** 2) / 324)
        water[j * width + i] += falloff ** 3
      }
  })
  // A two-pass distance field puts the deeper blue in the centre of
  // a continuous lake, independent of the underlying tile grid.
  const inland = new Uint16Array(water.length)
  for (let p = 0; p < water.length; p++) {
    if (water[p] < 0.5) continue
    const west = p % width ? inland[p - 1] : width
    const north = p >= width ? inland[p - width] : height
    inland[p] = Math.min(west, north) + 1
  }
  const banks = [deep, '#ffe29c', '#368993', '#45babc']
  for (let p = water.length - 1; p >= 0; p--) {
    const v = water[p]
    if (v < 0.14) continue
    const x = p % width,
      y = Math.floor(p / width)
    if (x < width - 1) inland[p] = Math.min(inland[p], inland[p + 1] + 1)
    if (y < height - 1) inland[p] = Math.min(inland[p], inland[p + width] + 1)
    const edge = v + 0.035 * Math.sin(x * 0.6 + y * 0.4)
    if (edge <= 0.18) continue
    const depth = inland[p] + Math.sin(x / 6 + y / 3) * 1.5
    const shade = depth > 17 ? '#309ebf' : depth > 8 ? '#43bfc8' : '#67d9cf'
    const band = edge < 0.24 ? 0 : edge < 0.32 ? 1 : edge < 0.4 ? 2 : 3
    box(x, y, 1, 1, edge < 0.5 ? banks[band] : shade)
  }
  each((k, x, y, i) => {
    if (!k) {
      // Pebbles and woodland undergrowth stay subordinate to edible plants.
      if (i % 13 === 6) {
        oval(x - 2, y + 2, 5, 1, deep)
        oval(x - 3, y, 3, 2, '#789486')
        oval(x - 4, y - 1, 2, 1, season === '冬' ? '#fffef3' : '#c1d69f')
        box(x + 1, y + 1, 2, 1, '#f7eec5')
      }
      if (i % 7 === 3 && season !== '冬' && tiles[i - 1] === '树木') {
        for (const j of [-3, 2]) {
          box(x + j, y, 2, 3, '#fff4c8')
          oval(x + j, y - 1, 2, 1, '#b75339')
          box(x + j - 1, y - 2, 2, 1, '#ffcb72')
        }
      }
      return
    }
    if (wet(k)) {
      if (k.endsWith('木桥')) {
        ctx.save()
        ctx.translate(x, y)
        if (wet(tiles[i - 1]) && i % cols && !wet(tiles[i - cols]))
          ctx.rotate(Math.PI / 2)
        box(-9, -5, 18, 13, '#355862')
        for (let n = -9; n < 9; n += 3) {
          box(n, -6, 3, 12, '#754236')
          box(n, -6, 2, 11, '#d78b4c')
          box(n, -5, 2, 4, '#ffce79')
          box(n, 3, 1, 1, '#6b4236')
        }
        for (const j of [-7, 4]) {
          box(-9, j, 18, 2, '#663c35')
          box(-9, j, 18, 1, '#ffd387')
          for (const u of [-8, 6]) {
            box(u, j - 2, 3, 5, '#774433')
            box(u, j - 2, 3, 2, '#ffc885')
          }
        }
        ctx.restore()
      } else if (k === '瀑布') {
        if (!plants.has(k)) plants.set(k, sprite(k))
        ctx.drawImage(plants.get(k)!, x - 8, y - 11)
      } else if (k === '木坝') {
        box(x - 8, y - 4, 17, 10, '#377e7b')
        if (!plants.has(k)) plants.set(k, sprite(k))
        ctx.drawImage(plants.get(k)!, x - 8, y - 11)
        for (const d of [-6, -1, 5]) box(x + d, y - 5, 2, 11, '#744a37')
      } else if (k === '浅滩')
        for (const dx of [-6, 0, 6]) {
          oval(x + dx, y + 1, 2, 2, '#43888c')
          oval(x + dx, y, 2, 1, '#ffe6ad')
        }
      else {
        if (i % 3 === 1) box(x - 6, y + (i % 6), 5, 1, '#49b8bf')
        if ((i * 37 + Math.floor(i / cols) * 5) % 11 < 2) {
          oval(x + 2, y - 4, 3, 2, '#328e75')
          oval(x + 2, y - 5, 3, 1, '#93d754')
          box(x + 2, y - 7, 2, 2, '#fff5d2')
        }
        if (i % cols && !wet(tiles[i - 1]))
          for (let j = 0; j < 3; j++) {
            box(x - 10 + j * 2, y - 6 + j, 1, 6 - j, '#327859')
            box(x - 10 + j * 2, y - 7 + j, 1, 3, '#ac613a')
          }
      }
    } else if (k === '树木') {
      const variant = (i * 7 + Math.floor(i / cols) * 4) % 5
      const snow = season === '冬'
      const bloom = season === '春' && variant === 2
      const colors = bloom
        ? ['#834957', '#cb7183', '#ffabb1', '#fff1d6']
        : [edge, low, leaf, tip]
      const [dark, mid, lit, sun] = colors
      const h = variant === 1 ? 4 : 0
      oval(x + 1, y + 5, 9, 2, deep)
      box(x - 3, y - 8, 6, 14, '#553b36')
      box(x - 2, y - 6, 3, 12, '#a5613e')
      box(x - 2, y, 1, 4, '#df9653')
      box(x - 5, y + 5, 9, 2, '#704533')
      box(x - 4, y + 5, 3, 1, '#c58447')
      if (variant === 1) oval(x, y + 1, 1, 2, '#432f33')
      // Layer scalloped boughs with lit leaf clusters and dark cavities.
      const bough = (a: number, b: number, r: number, seed: number) => {
        oval(a, b, r, r - 1, dark)
        oval(a, b - 1, r - 1, r - 2, mid)
        oval(a - 1, b - 2, r - 2, r - 3, lit)
        for (let n = 0; n < 12; n++) {
          const dx = ((seed * 3 + n * 17) % (r * 2 - 2)) - r + 1
          const dy = Math.round(Math.sqrt(r * r - dx * dx))
          const top = n % 3 !== 0
          const c = top ? (n % 4 === 1 ? sun : lit) : n % 2 ? mid : dark
          box(a + dx - 1, b + (top ? -dy + 1 : dy - 2) + (n % 2), 3, 2, c)
        }
        oval(a - 2, b - r + 2, r - 4, 1, snow ? '#fffef9' : sun)
        box(a + 2, b - r + 3, 2, 1, sun)
        if (bloom) {
          box(a - 2, b - 1, 2, 1, '#ffedd5')
          box(a + 2, b + 1, 1, 1, '#ffedd5')
        }
      }
      if (variant === 0 || variant === 4) {
        // Drooping tiers on the evergreens.
        for (let n = 0; n < 3; n++) {
          const base = y - 2 - n * 6,
            radius = 10 - n * 2
          for (let k = 0; k <= radius; k++) {
            const w = Math.floor(k * 0.95)
            const yy = base - radius + k
            box(x - w, yy, 2 * w + 1, 1, edge)
            if (w > 0) box(x - w + 1, yy, Math.max(1, w * 2 - 2), 1, low)
            if (w > 1 && k < radius - 1) box(x - w + 1, yy, w, 1, leaf)
            if (snow || k < radius / 2)
              box(x - w, yy, w + 1, 1, snow ? '#f7ffff' : tip)
          }
          for (let j = -radius + 2; j < radius; j += 4)
            box(x + j, base, 3, 2, edge)
        }
      } else {
        bough(x - 5, y - 6 - h, 7, i)
        bough(x + 5, y - 7 - h, 7, i + 2)
        bough(x + (i % 3) - 1, y - 13 - h, 8, i + 3)
        bough(x - 1, y - 7 - h, 5, i + 5)
      }
    } else {
      if (!plants.has(k)) plants.set(k, sprite(k))
      oval(x, y + 6, 5, 1, deep)
      ctx.drawImage(plants.get(k)!, x - 8, y - 9)
    }
  })
}

export function illustration(s: {
  Season: string
  Tick?: number
  Tiles: string[]
  Subjects: Pick<Sketch['Subjects'][number], 'Kind' | 'Coat' | 'Cell'>[]
}) {
  const c = document.createElement('canvas')
  c.width = 126
  c.height = 68
  const ctx = c.getContext('2d')!
  ctx.fillStyle = (seasons[s.Season] ?? seasons.春)[0]
  ctx.fillRect(0, 0, c.width, 14)
  ctx.translate(0, 14)
  terrain(ctx, s.Tiles, 7, s.Season, undefined, s.Tick)
  for (const a of s.Subjects)
    ctx.drawImage(
      sprite(a.Kind, a.Coat || 0),
      (a.Cell % 7) * 18 + 1,
      Math.floor(a.Cell / 7) * 18 + 1,
    )
  return c
}
