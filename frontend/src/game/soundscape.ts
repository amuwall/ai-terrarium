import type { Game } from '../api/worlds'
import { ticksPerDay } from './time'
import { wet } from './terrain'

type View = { x: number; y: number; zoom: number }

// All noise, calls and spatial cues run locally and use the audio clock. They
// never consume simulation randomness or require a connection to a sound bank.
export function soundscape(game: () => Game | undefined, camera: () => View) {
  let engine: ReturnType<typeof createEngine> | undefined
  let timer: number | undefined
  let generation = 0
  let enabled = false
  let volume = 0.4

  async function sync() {
    const current = ++generation
    clearInterval(timer)
    if (!engine) return
    if (!enabled || document.hidden) {
      await engine.ctx.suspend()
      return
    }
    await engine.ctx.resume()
    if (current !== generation || !enabled || document.hidden) return
    function update() {
      const g = game()
      if (g) engine?.update(g, camera(), volume)
    }
    update()
    timer = window.setInterval(update, 350)
  }
  document.addEventListener('visibilitychange', () => {
    void sync().catch(() => {})
  })
  return {
    async toggle() {
      engine ??= createEngine()
      enabled = !enabled
      try {
        await sync()
      } catch (error) {
        enabled = false
        throw error
      }
      return enabled
    },
    volume(value: number) {
      volume = Math.min(1, Math.max(0, value))
    },
    action(tool: string) {
      if (enabled && !document.hidden) engine?.action(tool, volume)
    },
  }
}

function createEngine() {
  const ctx = new AudioContext()
  const mix = ctx.createGain()
  mix.gain.value = 0
  mix.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function layer(frequency: number, q: number) {
    const source = ctx.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    const gain = ctx.createGain()
    gain.gain.value = 0
    const pan = ctx.createStereoPanner()
    source.connect(filter).connect(gain).connect(pan).connect(mix)
    source.start(0, Math.random() * 4)
    return (level: number, direction = 0) => {
      gain.gain.setTargetAtTime(level, ctx.currentTime, 0.42)
      pan.pan.setTargetAtTime(direction, ctx.currentTime, 0.32)
    }
  }
  const leaves = layer(660, 0.78),
    stream = layer(1700, 0.55),
    rain = layer(4700, 0.65),
    gust = layer(190, 0.95)

  function call(
    start: number,
    from: number,
    to: number,
    length: number,
    level: number,
    side = 0,
  ) {
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    const pan = ctx.createStereoPanner()
    pan.pan.value = side
    osc.frequency.setValueAtTime(from, start)
    osc.frequency.exponentialRampToValueAtTime(to, start + length)
    amp.gain.setValueAtTime(0, start)
    amp.gain.linearRampToValueAtTime(level, start + length * 0.16)
    amp.gain.exponentialRampToValueAtTime(0.0001, start + length)
    osc.connect(amp).connect(pan).connect(mix)
    osc.start(start)
    osc.stop(start + length + 0.01)
  }
  let nextCall = 0
  function update(g: Game, view: View, volume: number) {
    const t = ctx.currentTime
    let water = 0,
      forest = 0,
      balance = 0
    g.Tiles.forEach((tile, i) => {
      if (!wet(tile) && tile !== '树木') return
      const dx = (i % 16) * 18 + 9 - view.x,
        dy = Math.floor(i / 16) * 18 + 59 - view.y
      const power = 1 / (1 + ((Math.hypot(dx, dy) * view.zoom) / 48) ** 2)
      if (wet(tile)) {
        water += power
        balance += power * Math.max(-1, Math.min(1, (dx * view.zoom) / 80))
      } else forest += power
    })
    const side = balance / Math.max(water, 0.1)
    const night = g.Tick % ticksPerDay >= ticksPerDay / 2
    const storm = g.Weather === '风暴'
    mix.gain.setTargetAtTime(volume * 0.7, t, 0.08)
    const breeze = 1 + 0.14 * Math.sin(t * 1.13) + 0.22 * Math.sin(t * 0.39)
    leaves((0.07 + Math.min(0.12, forest * 0.026)) * breeze, -0.18)
    stream(
      Math.min(0.105, water * 0.022) * (0.92 + 0.12 * Math.cos(3 * t)),
      side,
    )
    rain(storm ? 0.17 : g.Weather === '雨' ? 0.095 : 0)
    gust((storm ? 0.33 : g.Weather === '雪' ? 0.18 : 0.077) * breeze)
    if (water > 0.55 && Math.random() < 0.3)
      call(t, 440 + Math.random() * 250, 1100, 0.09, 0.024, side)
    if (t < nextCall) return
    nextCall = t + 1.5 + Math.random() * 4
    const direction = Math.random() * 1.6 - 0.8
    if (night) {
      if (
        g.Season !== '冬' &&
        g.Animals.some((a) => a.Kind === '青蛙') &&
        Math.random() < 0.45
      ) {
        for (let i = 0; i < 7; i++)
          call(t + i * 0.035, 460 - i * 14, 190, 0.054, 0.065, side)
      } else if (g.Season !== '冬') {
        const frequency = 3800 + Math.random() * 850
        for (let i = 0; i < 5; i++)
          call(
            t + i * 0.067,
            frequency,
            frequency * 0.96,
            0.049,
            0.018,
            direction,
          )
      }
    } else if (
      !storm &&
      (forest > 0.5 || g.Animals.some((a) => a.Kind === '小鸟'))
    ) {
      const frequency = 1600 + Math.random() * 1300
      call(t, frequency, frequency * 1.5, 0.14, 0.057, direction)
      call(t + 0.13, frequency * 1.4, frequency * 0.8, 0.18, 0.046, direction)
    }
  }

  function action(tool: string, volume: number) {
    if (!volume) return
    const now = ctx.currentTime
    if (tool === '池塘') call(now, 340, 1050, 0.16, 0.13)
    else if (tool === '喂养') call(now, 840, 460, 0.12, 0.105)
    else if (tool !== '性格') call(now, 275, 76, 0.09, 0.13)
  }
  return { ctx, update, action }
}
