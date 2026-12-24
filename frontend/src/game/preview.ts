import Phaser from 'phaser'

// This illustration has no simulation state or effect on the save.
class Meadow extends Phaser.Scene {
  create() {
    const paint = this.add.graphics()
    const rect = (x: number, y: number, w: number, h: number, color: number) =>
      paint.fillStyle(color).fillRect(x, y, w, h)
    const oval = (x: number, y: number, w: number, h: number, color: number) => {
      for (let dy = -h; dy <= h; dy++) {
        const r = Math.round(w * Math.sqrt(1 - (dy / h) ** 2))
        rect(x - r, y + dy, 2 * r + 1, 1, color)
      }
    }
    const rng = new Phaser.Math.RandomDataGenerator(['meadow'])
    const random = (max: number) => rng.between(0, max)

    rect(0, 0, 288, 96, 0x8dd8ed)
    rect(0, 25, 288, 30, 0xb8eaeb)
    oval(182, 21, 12, 12, 0xfff6b6)
    for (const [x, y] of [[12, 15], [75, 10], [144, 30], [204, 17]]) {
      for (let i = 0; i < 5; i++) oval(x + i * 8, y, 10, 2 + random(5), 0xfffde4)
      rect(x - 11, y + 2, 56, 4, 0xfffde4)
      rect(x + 2, y + 7, 43, 2, 0xd4f4f1)
    }
    for (let x = 0; x < 288; x += 2) {
      rect(x, Math.round(44 + 8 * Math.sin(x / 21) + 4 * Math.sin(x / 9)), 2, 30, 0x76b8ac)
      rect(x, Math.round(52 + 6 * Math.cos(x / 16)), 2, 25, 0x5c9c83)
    }
    rect(0, 58, 288, 38, 0xb7dc6c)
    for (let x = 0; x < 288; x += 5) oval(x, 56, 6, 3 + random(6), 0x71b561)
    for (let i = 0; i < 500; i++) {
      rect(random(287), 61 + random(35), 1 + random(4), 1, i % 2 ? 0x99ca59 : 0xd9e981)
    }
    oval(210, 78, 49, 12, 0x619e59)
    oval(210, 79, 47, 11, 0xffdc89)
    oval(210, 78, 46, 10, 0x55b6bb)
    oval(210, 79, 44, 8, 0x7bdada)
    for (let i = 0; i < 22; i++) rect(176 + random(64), 74 + random(9), 3 + random(5), 1, 0xd1faff)

    for (const [x, y] of [[8, 68], [66, 64], [236, 62], [280, 71], [35, 80], [261, 80]]) {
      oval(x, y, 26, 4, 0x82b652)
      rect(x - 5, y - 36, 11, 36, 0x61463c)
      rect(x - 3, y - 36, 4, 35, 0xae7141)
      rect(x - 8, y - 2, 17, 3, 0x61463c)
      for (const [dx, dy] of [[-11, -32], [12, -34], [0, -46]]) {
        oval(x + dx, y + dy, 19, 16, 0x285e48)
        oval(x + dx, y + dy - 4, 18, 14, 0x418851)
        oval(x + dx - 2, y + dy - 8, 15, 11, 0x74b84d)
        for (let i = 0; i < 18; i++) {
          rect(x + dx - 12 + random(20), y + dy - 15 + random(10), 3, 2, 0xabd758)
        }
      }
    }
    for (let i = 0; i < 55; i++) {
      const x = random(287), y = 68 + random(28)
      if (x > 112 && x < 252 && y < 91) continue
      rect(x, y, 1, 4, 0x508a44)
      rect(x - 1, y - 1, 3, 2, i % 2 ? 0xfff8d9 : 0xff956d)
      rect(x, y, 1, 1, 0xffce46)
    }

    oval(137, 81, 16, 3, 0x709c4a)
    const rabbit = [
      '     ##  ##   ',
      '     #w# #w#  ',
      '     #wp##p#  ',
      '     #wp##p#  ',
      '     #wwwww#  ',
      '    #wwwwwww# ',
      '   #wwwwww#w# ',
      '  #wwwwwwpwws#',
      '##wwwwwwwwss# ',
      '#wwwsswwws##  ',
      ' #swwwwsww#   ',
      '  #########   ',
    ]
    const colors: Record<string, number> = { '#': 0x503f3e, w: 0xfffde8, p: 0xffab92, s: 0xe1ccb1 }
    rabbit.forEach((row, y) => [...row].forEach((pixel, x) => {
      if (pixel !== ' ') rect(124 + x * 2, 59 + y * 2, 2, 2, colors[pixel])
    }))
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => this.game.loop.sleep())
  }
}

export function startPreview() {
  return new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'landscape',
    width: 288,
    height: 96,
    pixelArt: true,
    audio: { noAudio: true },
    banner: false,
    scene: Meadow,
  })
}
