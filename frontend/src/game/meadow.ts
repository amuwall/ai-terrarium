import { breeze } from './breeze'
import { atmosphere, horizon } from './sky'
import { lifeStage, ticksPerDay } from './time'
import Phaser from 'phaser'
import type { Game } from '../api/worlds'
import {
  sprite,
  kinds,
  poses,
  pose,
  poseCount,
  animals,
  flying,
} from './sprites'
import { terrain, wet } from './terrain'

const x = (p: number) => (p % 16) * 18 + 9
const y = (p: number) => Math.floor(p / 16) * 18 + 59
export function startScene(click: (p: number) => void) {
  let state: Game | undefined,
    selected = 0,
    following = false,
    quiet = false,
    paths = false,
    zoom = 1
  let direct: ((time: number) => number) | undefined
  let shot: ((image: string, subjects: Game['Animals']) => void) | undefined
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let center = { x: 144, y: 106, zoom: 1 }
  let panX = 144,
    panY = 106
  class Meadow extends Phaser.Scene {
    private skyline!: Phaser.Textures.CanvasTexture
    private wind!: Phaser.Textures.CanvasTexture
    private cloudStep = -1
    private ground!: Phaser.Textures.CanvasTexture
    private ripples!: Phaser.GameObjects.Graphics
    private glow!: Phaser.GameObjects.Graphics
    private shadows!: Phaser.GameObjects.Graphics
    private drag?: {
      x: number
      y: number
      cx: number
      cy: number
      moved: boolean
    }
    private animals: Phaser.GameObjects.Image[] = []
    private last?: Game
    private marks!: Phaser.GameObjects.Graphics
    private cursor!: Phaser.GameObjects.Graphics
    private sky!: Phaser.Textures.CanvasTexture
    create() {
      for (const k of kinds) this.textures.addCanvas(k, sprite(k))
      for (const k of animals) {
        for (let v = 0; v < 5; v++) {
          const sheet = this.textures.addCanvas(k + '-poses' + v, poses(k, v))!
          for (let i = 0; i < poseCount; i++) sheet.add(i, 0, i * 16, 0, 16, 16)
        }
      }
      this.sky = this.textures.createCanvas('sky', 288, 212)!
      this.add.image(0, 0, 'sky').setOrigin(0).setDepth(9)
      this.skyline = this.textures.createCanvas('horizon', 288, 50)!
      this.add.image(0, 0, 'horizon').setOrigin(0)
      this.ground = this.textures.createCanvas('terrain', 288, 212)!
      this.add.image(0, 0, 'terrain').setOrigin(0)
      this.wind = this.textures.createCanvas('wind', 288, 212)!
      this.add.image(0, 0, 'wind').setOrigin(0)
      this.ripples = this.add.graphics()
      this.shadows = this.add.graphics()
      this.glow = this.add.graphics().setDepth(11)
      this.marks = this.add.graphics().setDepth(12)
      this.cameras.main.setBounds(0, 0, 288, 212)
      this.cursor = this.add.graphics().setDepth(13)
      // Expanding a mission or the sound controls can move the canvas without
      // a window resize. Refresh Phaser's page-to-world transform before input.
      const refresh = () => this.scale.refresh()
      const canvas = this.game.canvas
      canvas.addEventListener('pointerenter', refresh)
      canvas.addEventListener('pointerdown', refresh)
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        canvas.removeEventListener('pointerenter', refresh)
        canvas.removeEventListener('pointerdown', refresh)
      })
      this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
        const c = this.cameras.main
        this.drag = {
          x: p.x,
          y: p.y,
          cx: c.midPoint.x,
          cy: c.midPoint.y,
          moved: false,
        }
      })
      this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        const start = this.drag
        if (!start || !p.isDown) return
        const dx = p.x - start.x,
          dy = p.y - start.y
        if (Math.hypot(dx, dy) < 3 && !start.moved) return
        start.moved = true
        if (direct || following || zoom === 1) return
        panX = Phaser.Math.Clamp(
          start.cx - dx / zoom,
          144 / zoom,
          288 - 144 / zoom,
        )
        panY = Phaser.Math.Clamp(
          start.cy - dy / zoom,
          106 / zoom,
          212 - 106 / zoom,
        )
      })
      this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
        const start = this.drag
        this.drag = undefined
        if (!start || start.moved || quiet) return
        const cell = this.cellAt(p)
        if (cell >= 0) click(cell)
      })
    }
    cellAt(p: Phaser.Input.Pointer) {
      const point = this.cameras.main.getWorldPoint(p.x, p.y)
      if (point.x < 0 || point.x >= 288 || point.y < 50 || point.y >= 212)
        return -1
      return Math.floor(point.x / 18) + 16 * Math.floor((point.y - 50) / 18)
    }
    observe(game: Game, time: number) {
      const focus = this.animals[selected]
      const camera = this.cameras.main
      const marks = this.marks.clear()
      this.cursor.clear()
      if (direct) {
        const target = this.animals[direct(time)]
        const z = target ? 1.85 : 1
        const speed = reducedMotion.matches ? 1 : 0.085
        const lerp = (a: number, b: number) =>
          Math.abs(b - a) < 0.02 ? b : a + (b - a) * speed
        camera
          .setZoom(lerp(center.zoom, z))
          .centerOn(
            lerp(center.x, target?.x ?? 144),
            lerp(center.y, target?.y ?? 106),
          )
      } else if (following && focus)
        camera.setZoom(2).centerOn(focus.x, focus.y)
      else camera.setZoom(zoom).centerOn(panX, panY)
      center = { x: camera.midPoint.x, y: camera.midPoint.y, zoom: camera.zoom }
      if (quiet || shot) return
      if (paths) {
        game.Trails.forEach((visits, p) => {
          if (visits === 0 || wet(game.Tiles[p])) return
          marks
            .fillStyle(0xe26b32, 0.13 + visits * 0.055)
            .fillCircle(x(p), y(p), 3 + Math.floor(visits / 2))
        })
      }
      if (following && focus) {
        const a = game.Animals[selected]
        const mark = (pos: number, color: number, shape: string) => {
          const cx = x(pos),
            cy = y(pos)
          for (const width of [3, 1]) {
            marks.lineStyle(width, width === 3 ? 0x203f38 : color)
            if (shape === 'food') {
              marks
                .beginPath()
                .moveTo(cx, cy - 8)
                .lineTo(cx + 8, cy)
                .lineTo(cx, cy + 8)
                .lineTo(cx - 8, cy)
                .closePath()
                .strokePath()
            } else if (shape === 'danger') {
              marks
                .lineBetween(cx - 6, cy - 6, cx + 6, cy + 6)
                .lineBetween(cx - 6, cy + 6, cx + 6, cy - 6)
            } else {
              marks
                .lineBetween(cx - 8, cy - 5, cx - 2, cy - 5)
                .lineBetween(cx - 5, cy - 8, cx - 5, cy - 2)
            }
          }
        }
        if (a.RestSpot) {
          const px = x(a.RestSpot - 1),
            py = y(a.RestSpot - 1)
          marks
            .lineStyle(2, 0xfff5db)
            .strokeTriangle(px - 5, py, px, py - 5, px + 5, py)
            .strokeRect(px - 3, py, 6, 4)
        }
        if (a.Lesson)
          marks
            .lineStyle(2, 0xa053ab)
            .strokeCircle(x(a.Lesson.Cell), y(a.Lesson.Cell), 7)
        for (const pos of a.Forage ?? []) mark(pos, 0xfff29b, 'food')
        if (game.Tick < a.DangerUntil) mark(a.DangerCell, 0xff8677, 'danger')
        if (game.Tick < game.PlayerUntil)
          mark(game.PlayerCell, 0x87eaff, 'player')
      }

      const cell = this.cellAt(this.input.activePointer)
      if (cell >= 0 && this.input.manager.isOver)
        this.cursor
          .lineStyle(1, 0xffffff)
          .strokeRect(x(cell) - 9, y(cell) - 9, 18, 18)
      if (!focus) return
      const a = game.Animals[selected]
      const cx = Math.round(focus.x),
        cy = Math.round(focus.y) - 14
      marks
        .fillStyle(0x203f38)
        .fillTriangle(cx - 3, cy + 3, cx + 3, cy + 3, cx, cy + 6)
      if (!following && time % 4500 > 1800) return
      const icon =
        a.Action === '躲避'
          ? ['010', '010', '010', '000', '010']
          : game.Tick < a.GriefUntil
            ? ['00000', '01010', '00000', '01110', '10001']
            : a.Action === '休息'
              ? ['11111', '00010', '00100', '01000', '11111']
              : a.Action === '赠礼' ||
                  a.Action === '靠近你' ||
                  a.Goal === '接受喂养'
                ? ['01010', '11111', '11111', '01110', '00100']
                : a.Action === '觅食' || a.Action === '进食'
                  ? ['00010', '00100', '11111', '01110', '00100']
                  : ['01110', '00001', '00110', '00000', '00100']
      marks
        .fillRoundedRect(cx - 6, cy - 5, 12, 10, 2)
        .fillStyle(0xfffbe0)
        .fillRoundedRect(cx - 5, cy - 4, 10, 8, 1)
        .fillStyle(
          a.Action === '躲避' || a.Action === '靠近你' ? 0xc34a43 : 0x225641,
        )
      icon.forEach((row, j) => {
        for (let i = 0; i < row.length; i++)
          if (row[i] === '1')
            marks.fillRect(cx + i - (row.length >> 1), cy + j - 2, 1, 1)
      })
    }
    update(time: number) {
      if (!state) return
      const second = Math.floor(time / 1000)
      if (
        this.cloudStep !== second ||
        this.last?.Tick !== state.Tick ||
        this.last?.Season !== state.Season
      ) {
        horizon(this.skyline.context, state.Season, state.Tick, second)
        this.skyline.refresh()
        this.cloudStep = second
      }
      if (this.last !== state) {
        if (
          this.last?.Season !== state.Season ||
          (state.Season === '冬' && this.last.Tick !== state.Tick) ||
          state.Tiles.some((k, i) => this.last?.Tiles[i] !== k) ||
          state.Trails.some(
            (v, i) =>
              Math.floor(v / 3) !== Math.floor((this.last?.Trails[i] ?? 0) / 3),
          )
        ) {
          const ctx = this.ground.context
          ctx.clearRect(0, 0, 288, 212)
          ctx.save()
          ctx.translate(0, 50)
          terrain(
            ctx,
            state.Tiles,
            16,
            state.Season,
            state.Trails,
            state.Tick,
            state.Snowprints,
          )
          ctx.restore()
          this.ground.refresh()
        }
        const previous = this.last
        this.last = state
        while (this.animals.length > state.Animals.length)
          this.animals.pop()!.destroy()
        state.Animals.forEach((a, i) => {
          let img = this.animals[i]
          if (!img) {
            img = this.add.image(x(a.Pos), y(a.Pos), a.Kind).setDepth(3)
            this.animals.push(img)
          }
          const prior = previous?.Animals[i]
          const newArrival = img.name !== a.Name
          img.name = a.Name
          img.setTexture(a.Kind + '-poses' + (a.Coat || 0))
          const stage = lifeStage(a.Age)
          img.setScale(stage === '幼年' ? 1.1 : 1.27)
          img.setTint(stage === '老年' ? 0xddd6c9 : 0xffffff)
          // A full day of observation or a load is a cut, never a flight
          // through occupied terrain. An unrelated edit keeps the current tween.
          if (!newArrival && prior?.Pos === a.Pos) return
          this.tweens.killTweensOf(img)
          if (newArrival || !previous || state!.Tick !== previous.Tick + 1) {
            img.setPosition(x(a.Pos), y(a.Pos))
            img.flipX = false
            return
          }
          if (img.x !== x(a.Pos)) img.flipX = img.x > x(a.Pos)
          this.tweens.add({
            targets: img,
            x: x(a.Pos),
            y: y(a.Pos),
            duration: 300,
            ease: 'Sine.inOut',
          })
        })
      }
      this.wind.context.clearRect(0, 0, 288, 212)
      breeze(this.wind.context, state, time, this.ground.canvas)
      this.wind.refresh()
      const sky = this.sky.context
      sky.clearRect(0, 0, 288, 212)
      atmosphere(sky, state, time)
      this.sky.refresh()
      this.glow.clear()
      this.ambience(state, time)
      this.shadows.clear().fillStyle(0x245343, 0.32)
      this.animals.forEach((img, i) => {
        const a = state!.Animals[i]

        const eating =
          a.Action === '滤食' || a.Action === '进食' || a.Action === '捕食'
        const moving =
          this.tweens.isTweening(img) &&
          Math.hypot(img.x - x(a.Pos), img.y - y(a.Pos)) > 0.1
        const rest = a.Action === '休息' || a.Action === '冬眠'
        img.setFrame(pose(a.Kind, a.Action, moving, time + i * 817))
        const lift =
          a.Action === '嬉戏'
            ? Math.abs(Math.sin(time / 195)) * 6
            : flying(a.Kind) && !rest && !eating
              ? 3 + Math.sin(time / (a.Kind === '蜜蜂' ? 115 : 230) + i) * 2
              : moving && (a.Kind === '兔子' || a.Kind === '青蛙')
                ? Math.sin((Math.PI * (img.x + img.y - 14)) / 18) ** 2 * 4
                : rest
                  ? 0
                  : Math.sin(time / 390 + i) * 0.7
        img.setOrigin(0.5, 0.55 + Math.round(lift) / 16)
        const side = img.flipX ? -1 : 1
        const px = Math.round(img.x),
          py = Math.round(img.y - lift)
        if (a.Action === '嬉戏' || a.Action === '赠礼' || a.Action === '陪伴') {
          const rise = (time / 1350 + i) % 1
          const cx = px + 6,
            cy = py - 7 - Math.floor(rise * 6)
          this.glow
            .fillStyle(0xff7877, 1 - rise)
            .fillRect(cx - 2, cy, 2, 2)
            .fillRect(cx + 1, cy, 2, 2)
            .fillRect(cx - 1, cy + 1, 3, 2)
            .fillRect(cx, cy + 3, 1, 1)
        }
        if (a.Twig) {
          // Lodge material rides in the beaver's mouth until a dam is built.
          this.glow
            .lineStyle(2, 0x62452d)
            .lineBetween(px + 4 * side, py + 5, px + 10 * side, py - 2)
          this.glow.fillStyle(0xc68547).fillRect(px + 6 * side, py + 1, 2, 2)
          this.glow.fillStyle(0x669d3b).fillRect(px + 9 * side, py - 3, 2, 2)
        } else if (a.SeedFrom) {
          this.glow
            .fillStyle(0x663735)
            .fillRect(px + 7 * side - 1, py + 2, 3, 3)
          this.glow.fillStyle(0xee9c4f).fillRect(px + 7 * side, py + 2, 2, 2)
        } else if (a.Pollen) {
          for (let n = 0; n < 3; n++) {
            const dx = (n * 3 + Math.floor(time / 130)) % 8
            this.glow
              .fillStyle(0xffed62, 1 - dx / 10)
              .fillRect(px - (dx + 3) * side, py + n * 2, 2, 2)
          }
        }
        const tile = state!.Tiles[a.Pos]
        if (
          (a.Kind === '河狸' || a.Kind === '青蛙' || a.Kind === '小鱼') &&
          (tile === '河流' || tile === '池塘' || tile === '瀑布')
        ) {
          const r = (time / 480 + i) % 2
          this.glow
            .lineStyle(1, 0xf5ffdd, 0.8 - r * 0.32)
            .strokeEllipse(px, py + 5, 11 + 4 * r, 2 + r * 2)
        }
        if (state!.Season === '冬' && !flying(a.Kind) && !wet(tile)) {
          const p = (time / 2300 + i * 0.4) % 1
          if (p < 0.65)
            this.glow
              .fillStyle(0xffffff, 0.65 - p)
              .fillEllipse(
                px + side * (4 + p * 6),
                py + 1 - p * 6,
                2 + 6 * p,
                2 + p * 2,
              )
        }
        if (moving && !flying(a.Kind)) {
          for (let j = 0; j < 3; j++) {
            const p = (time / 310 + j / 3) % 1
            this.glow
              .fillStyle(wet(tile) ? 0xd9ffff : 0xf9e195, 1 - p)
              .fillRect(
                px - side * (3 + 6 * p),
                py + 5 - Math.sin(p * Math.PI) * 4,
                2,
                1,
              )
          }
        }
        if (
          ['筑坝', '挖洞', '藏果', '筑巢', '授粉', '播种'].includes(a.Action)
        ) {
          const color =
            a.Kind === '河狸'
              ? 0x874824
              : a.Kind === '蜜蜂'
                ? 0xffd038
                : 0xefff72
          for (let j = 0; j < 4; j++) {
            const r = time / 290 + j * 1.6
            this.glow
              .fillStyle(color)
              .fillRect(
                Math.round(img.x + Math.cos(r) * 8),
                Math.round(img.y + Math.sin(r) * 6),
                2,
                2,
              )
          }
        }
        const offset = Math.cos(
          ((state!.Tick % ticksPerDay) * Math.PI * 2) / ticksPerDay,
        )
        this.shadows.fillEllipse(
          img.x + offset * 3,
          img.y + 6,
          11 - lift + Math.abs(offset) * 4,
          4,
        )
        if (a.Coat === 4) {
          const u = Math.round(px + 9 * Math.cos(time / 590 + i)),
            v = Math.round(py - 6 + 4 * Math.sin(time / 470))
          this.glow
            .fillStyle(0xfff8ae, 0.7 + 0.3 * Math.cos(time / 160))
            .fillRect(u - 2, v, 5, 1)
            .fillRect(u, v - 2, 1, 5)
        }
      })
      this.observe(state, time)
      if (shot) {
        const capture = shot
        shot = undefined
        const current = state
        this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
          const view = this.cameras.main.worldView
          const subjects = current.Animals.filter((_, i) =>
            view.contains(this.animals[i].x, this.animals[i].y),
          )
          capture(this.game.canvas.toDataURL(), subjects)
        })
      }
    }
    ambience(game: Game, time: number) {
      const water = this.ripples.clear()
      game.Tiles.forEach((k, p) => {
        if (!wet(k) || k.endsWith('木桥') || k === '木坝') return
        const a = x(p),
          b = y(p)
        const phase = time / 700 + p * 13
        if (Math.cos(phase) > 0.05)
          water
            .fillStyle(0xf2ffed, 0.5 + 0.3 * Math.cos(phase))
            .fillRect(
              a - 4 + Math.round(3 * Math.sin(phase)),
              b + (p % 9) - 4,
              5,
              1,
            )
        if (k !== '浅滩' && (game.Weather === '雨' || p % 4 === 0)) {
          const r = (phase % 2) * 3
          water
            .lineStyle(1, 0xffffff, 0.6 - r / 10)
            .strokeEllipse(a, b + 3, r * 2, r)
        }
      })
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
  return {
    direct(fn: typeof direct) {
      direct = fn
    },
    zoom(value: number) {
      zoom = value
      if (value === 1) {
        panX = 144
        panY = 106
      }
    },
    center() {
      return center
    },
    paths(value: boolean) {
      paths = value
    },
    quiet(value: boolean) {
      quiet = value
    },
    capture(callback: NonNullable<typeof shot>) {
      shot = callback
    },
    draw(g: Game, i: number, follow: boolean) {
      following = follow
      state = g
      selected = i
    },
  }
}
