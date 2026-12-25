import { lifeStage, ticksPerDay } from './time'
import Phaser from 'phaser'
import type { Game } from '../api/worlds'
import { sprite, kinds, poses } from './sprites'

const x = (p: number) => (p % 16) * 18 + 9
const y = (p: number) => Math.floor(p / 16) * 18 + 59
export function startScene(click: (p: number) => void) {
  let state: Game | undefined,
    selected = 0,
    following = false
  class Meadow extends Phaser.Scene {
    private layer!: Phaser.GameObjects.Container
    private animals: Phaser.GameObjects.Image[] = []
    private last?: Game
    private marks!: Phaser.GameObjects.Graphics
    private cursor!: Phaser.GameObjects.Graphics
    private stars!: Phaser.GameObjects.Graphics
    private sky!: Phaser.GameObjects.Graphics
    private night!: Phaser.GameObjects.Rectangle
    create() {
      for (const k of kinds) this.textures.addCanvas(k, sprite(k))
      for (const k of ['兔子', '狐狸', '松鼠', '蝴蝶', '青蛙']) {
        const sheet = this.textures.addCanvas(k + '-poses', poses(k))!
        for (let i = 0; i < 4; i++) sheet.add(i, 0, i * 16, 0, 16, 16)
      }
      this.sky = this.add.graphics().setDepth(9)
      const paint = this.add.graphics()
      const rect = (x: number, y: number, w: number, h: number, c: number) =>
        paint.fillStyle(c).fillRect(x, y, w, h)
      const oval = (x: number, y: number, w: number, h: number, c: number) => {
        for (let i = -h; i <= h; i++) {
          const r = Math.round(w * Math.sqrt(1 - (i / h) ** 2))
          rect(x - r, y + i, 2 * r + 1, 1, c)
        }
      }
      const rng = new Phaser.Math.RandomDataGenerator(['meadow'])
      const rand = (n: number) => rng.between(0, n)
      rect(0, 0, 288, 50, 0x87d9ec)
      rect(0, 20, 288, 30, 0xb7ebec)
      oval(216, 16, 11, 11, 0xfff3a4)
      for (const [cx, cy] of [
        [8, 13],
        [86, 7],
        [161, 19],
        [256, 8],
      ]) {
        for (let i = 0; i < 5; i++)
          oval(cx + i * 7, cy, 10, 3 + rand(4), 0xfffde4)
        rect(cx - 9, cy + 3, 48, 3, 0xfffde4)
      }
      for (let i = 0; i < 288; i += 2) {
        rect(
          i,
          Math.round(30 + 7 * Math.sin(i / 21) + 4 * Math.sin(i / 9)),
          2,
          25,
          0x76b8ac,
        )
        rect(i, Math.round(38 + 6 * Math.cos(i / 16)), 2, 22, 0x499a79)
      }
      rect(0, 50, 288, 162, 0xb3db70)
      for (let i = 0; i < 288; i += 6) {
        oval(i, 48, 7, 3 + rand(6), 0x44875a)
        oval(i, 49, 6, 2 + rand(5), 0x76b953)
      }
      for (let i = 0; i < 1200; i++)
        rect(
          rand(287),
          52 + rand(159),
          1 + rand(4),
          1,
          i % 2 ? 0x9acc60 : 0xd0e77a,
        )
      for (let i = 0; i < 100; i++) {
        const a = rand(287),
          b = 54 + rand(155)
        rect(a, b, 1, 2, 0x76ad50)
        rect(a + 2, b - 1, 1, 2, 0x76ad50)
        if (i % 3 === 0) rect(a, b - 1, 2, 1, 0xfff3ae)
      }
      this.layer = this.add.container()
      this.marks = this.add.graphics().setDepth(12)
      this.cameras.main.setBounds(0, 0, 288, 212)
      this.night = this.add
        .rectangle(0, 0, 576, 424, 0x142556)
        .setDepth(10)
        .setAlpha(0)
      this.stars = this.add.graphics().setDepth(11)
      this.stars.fillStyle(0xfff7d1).fillCircle(216, 16, 10)
      for (let i = 0; i < 38; i++)
        this.stars.fillRect(rand(287), rand(24), 1, 1)
      this.cursor = this.add.graphics().setDepth(13)
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
        const cell = this.cellAt(p)
        if (cell >= 0) click(cell)
      })
    }
    cellAt(p: Phaser.Input.Pointer) {
      const point = this.cameras.main.getWorldPoint(p.x, p.y)
      if (point.x < 0 || point.x >= 288 || point.y < 50 || point.y >= 212) return -1
      return Math.floor(point.x / 18) + 16 * Math.floor((point.y - 50) / 18)
    }
    observe(game: Game, time: number) {
      const focus = this.animals[selected]
      const camera = this.cameras.main
      const marks = this.marks.clear()
      if (following && focus) {
        camera.setZoom(2).centerOn(focus.x, focus.y)
        const a = game.Animals[selected]
        const mark = (pos: number, color: number, shape: string) => {
          const cx = x(pos), cy = y(pos)
          for (const width of [3, 1]) {
            marks.lineStyle(width, width === 3 ? 0x203f38 : color)
            if (shape === 'food') {
              marks.beginPath().moveTo(cx, cy - 8).lineTo(cx + 8, cy)
                .lineTo(cx, cy + 8).lineTo(cx - 8, cy).closePath().strokePath()
            } else if (shape === 'danger') {
              marks.lineBetween(cx - 6, cy - 6, cx + 6, cy + 6)
                .lineBetween(cx - 6, cy + 6, cx + 6, cy - 6)
            } else {
              marks.lineBetween(cx - 8, cy - 5, cx - 2, cy - 5)
                .lineBetween(cx - 5, cy - 8, cx - 5, cy - 2)
            }
          }
        }
        for (const pos of a.Forage ?? []) mark(pos, 0xfff29b, 'food')
        if (game.Tick < a.DangerUntil) mark(a.DangerCell, 0xff8677, 'danger')
        if (game.Tick < game.PlayerUntil) mark(game.PlayerCell, 0x87eaff, 'player')
      } else camera.setZoom(1).setScroll(0, 0)

      this.cursor.clear()
      const cell = this.cellAt(this.input.activePointer)
      if (cell >= 0 && this.input.manager.isOver)
        this.cursor.lineStyle(1, 0xffffff).strokeRect(x(cell) - 9, y(cell) - 9, 18, 18)
      if (!focus) return
      const a = game.Animals[selected]
      const cx = Math.round(focus.x), cy = Math.round(focus.y) - 14
      marks.fillStyle(0x203f38).fillTriangle(cx - 3, cy + 3, cx + 3, cy + 3, cx, cy + 6)
      if (!following && time % 4500 > 1800) return
      const icon = a.Action === '躲避' ? ['010','010','010','000','010']
        : game.Tick < a.GriefUntil ? ['00000','01010','00000','01110','10001']
        : a.Action === '休息' ? ['11111','00010','00100','01000','11111']
        : a.Action === '靠近你' || a.Goal === '接受喂养' ? ['01010','11111','11111','01110','00100']
        : a.Action === '觅食' || a.Action === '进食' ? ['00010','00100','11111','01110','00100']
        : ['01110','00001','00110','00000','00100']
      marks.fillRoundedRect(cx - 6, cy - 5, 12, 10, 2)
        .fillStyle(0xfffbe0).fillRoundedRect(cx - 5, cy - 4, 10, 8, 1)
        .fillStyle(a.Action === '躲避' || a.Action === '靠近你' ? 0xc34a43 : 0x225641)
      icon.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === '1') marks.fillRect(cx + i - (row.length >> 1), cy + j - 2, 1, 1)
      })
    }
    update(time: number) {
      if (!state) return
      if (this.last !== state) {
        this.last = state
        while (this.animals.length > state.Animals.length)
          this.animals.pop()!.destroy()
        this.layer.removeAll(true)
        state.Tiles.forEach((k, p) => {
          if (!k) return
          const a = x(p),
            b = y(p)
          if (k === '池塘' || k === '河流' || k === '浅滩') {
            const water = this.add.graphics()
            this.layer.add(water)
            water.fillStyle(0x54abab).fillRoundedRect(a - 10, b - 10, 20, 20, 5)
            water.fillStyle(0x70d6db).fillRoundedRect(a - 9, b - 8, 18, 17, 4)
            if (k === '浅滩') {
              for (const dx of [-6, 0, 6])
                water.fillStyle(0xefe1b2).fillRect(a + dx - 2, b - 1, 5, 3)
            }
            water.fillStyle(0xd6ffff).fillRect(a - 5, b + (p % 7) - 3, 6, 1)
          } else {
            const tree = k === '树木'
            if (tree)
              this.layer.add(this.add.ellipse(a, b + 5, 22, 5, 0x76b155))
            this.layer.add(
              this.add
                .image(a, b + 7, k)
                .setOrigin(0.5, 1)
                .setScale(tree ? 2 : 1),
            )
          }
        })
        state.Animals.forEach((a, i) => {
          let img = this.animals[i]
          if (!img) {
            img = this.add.image(x(a.Pos), y(a.Pos), a.Kind).setDepth(3)
            this.animals.push(img)
          }
          this.tweens.killTweensOf(img)
          if (img.name !== a.Name) {
            img.name = a.Name
            img.setPosition(x(a.Pos), y(a.Pos))
          }
          img.setTexture(a.Kind + '-poses')
          const stage = lifeStage(a.Age)
          img.setScale(stage === '幼年' ? 0.82 : 1)
          img.setTint(stage === '老年' ? 0xddd6c9 : 0xffffff)
          if (img.x !== x(a.Pos)) img.flipX = img.x > x(a.Pos)
          this.tweens.add({
            targets: img,
            x: x(a.Pos),
            y: y(a.Pos),
            duration: 300,
            ease: 'Sine.inOut',
          })
        })
        this.night.setAlpha(
          Math.min(
            1,
            Math.max(0, ((state.Tick % ticksPerDay) - (ticksPerDay / 2 - 6)) / 6),
            (ticksPerDay - (state.Tick % ticksPerDay)) / 6,
          ) * 0.53,
        )
        this.stars.setAlpha(this.night.alpha / 0.53)
      }
      const weather = state.Weather
      this.sky.clear()
      if (weather === '雨' || weather === '风暴' || weather === '雪') {
        const snow = weather === '雪'
        this.sky.fillStyle(0x27425c, weather === '风暴' ? 0.3 : 0.09)
          .fillRect(0, 0, 288, 212).fillStyle(0xffffff, 0.72)
        for (let i = 0; i < 70; i++)
          this.sky.fillRect((i * 71) % 288, (i * 37 + time / (snow ? 45 : 8)) % 212, 1, snow ? 1 : 4)
      } else if (weather === '干旱' || state.Season === '秋') {
        this.sky.fillStyle(0xffae41, 0.19).fillRect(0, 0, 288, 212)
      }
      this.animals.forEach((img, i) => {
        const a = state!.Animals[i]
        const active = Math.floor(time / 230 + i) % 2
        const eating = a.Action === '进食' || a.Action === '捕食'
        img.setFrame(a.Action === '休息' ? 3 : active * (eating ? 2 : 1))
        const bob =
          a.Action === '休息'
            ? 0
            : Math.round(Math.sin(time / 190 + i) * (a.Kind === '蝴蝶' ? 3 : 1))
        img.setOrigin(0.5, 0.55 + bob / 16)
      })
      this.observe(state, time)
    }
  }
  new Phaser.Game({
    type: Phaser.CANVAS,
    parent: 'landscape',
    width: 288,
    height: 212,
    pixelArt: true,
    audio: { noAudio: true },
    banner: false,
    scene: Meadow,
    fps: { target: 30, forceSetTimeOut: true },
  })
  return (g: Game, i: number, follow: boolean) => {
    following = follow
    state = g
    selected = i
  }
}
