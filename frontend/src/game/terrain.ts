import { sprite } from './sprites'
import type { Sketch } from '../api/worlds'

export const wet = (t: string) => ['池塘', '浅滩', '河流', '木坝'].includes(t)
const seasons: Record<string, string[]> = {
  春: [
    '#acd969',
    '#99ce62',
    '#c7e97a',
    '#6cab54',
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
  for (let i = 0; i < tiles.length * 9; i++) {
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
  if (trails)
    each((tile, x, y, i) => {
      if (wet(tile) || trails[i] < 3) return
      const winter = season === '冬'
      const tint = winter ? '#b8cbd5' : season === '秋' ? '#d7a365' : '#d7c474'
      const print = winter ? '#93aec4' : '#b99257'
      const stage = Math.floor(trails[i] / 3)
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
  const banks = [deep, '#ffe29c', '#368993', '#45babc', '#66d9ce']
  water.forEach((v, p) => {
    if (v < 0.14) return
    const x = p % width,
      y = Math.floor(p / width)
    const depth = v + 0.035 * Math.sin(x * 0.6 + y * 0.4)
    if (depth > 0.18)
      box(
        x,
        y,
        1,
        1,
        banks[
          depth < 0.24
            ? 0
            : depth < 0.32
              ? 1
              : depth < 0.4
                ? 2
                : depth < 0.5
                  ? 3
                  : 4
        ],
      )
  })
  each((k, x, y, i) => {
    if (!k) return
    if (wet(k)) {
      if (k === '木坝') {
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
        box(x - 6, y + 3, 6, 1, '#49b8bf')
        if (i % 4 === 1) {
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
      oval(x + 3, y + 5, 12, 3, deep)
      box(x - 3, y - 7, 7, 14, '#633f35')
      box(x - 2, y - 4, 3, 10, '#ba7745')
      box(x - 5, y + 5, 3, 2, '#754230')
      const crown = (a: number, b: number, r: number) => {
        oval(a, b, r, r - 1, edge)
        oval(a, b - 1, r - 1, r - 2, low)
        oval(a - 1, b - 3, r - 2, r - 3, leaf)
        oval(a - 2, b - 5, r - 4, 1, tip)
        box(a + 2, b - 4, 2, 1, tip)
      }
      crown(x - 5, y - 6, 7)
      crown(x + 5, y - 7, 7)
      crown(x + (i % 3) - 1, y - 13 - (i % 2), 8)
    } else {
      if (!plants.has(k)) plants.set(k, sprite(k))
      oval(x, y + 6, 5, 1, deep)
      ctx.drawImage(plants.get(k)!, x - 8, y - 9)
    }
  })
}

export function illustration(s: {
  Season: string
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
  terrain(ctx, s.Tiles, 7, s.Season)
  for (const a of s.Subjects)
    ctx.drawImage(
      sprite(a.Kind, a.Coat || 0),
      (a.Cell % 7) * 18 + 1,
      Math.floor(a.Cell / 7) * 18 + 1,
    )
  return c
}
