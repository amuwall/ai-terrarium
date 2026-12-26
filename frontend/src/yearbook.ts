import type { Archive, Game } from './api/worlds'
import { formatTime, ticksPerDay } from './game/time'
import { recording } from './game/recording'
import { action, element, titled } from './paper'

export function yearbook(g: Game, archive: Archive, signal: AbortSignal) {
  const root = titled('世界变迁', 'yearbook')
  const years = (archive.Years ?? []).map((y) => ({ ...y, Days: [...y.Days] }))
  const current = Math.floor(g.Tick / (8 * ticksPerDay)) + 1
  if (years[0]?.Number !== current) years.unshift({ Number: current, Days: [] })
  years[0].Days.push({ Note: g.Almanac[0], Scene: archive.Frames.at(-1)! })
  const select = element('select')
  select.setAttribute('aria-label', '选择年份')
  years.forEach((y) =>
    select.append(
      element(
        'option',
        '第 ' +
          y.Number +
          ' 年 · ' +
          (y.Number === current ? '至今' : y.Days.length + ' 天'),
      ),
    ),
  )
  const canvas = element('canvas'),
    draw = recording(canvas)
  const day = element('strong'),
    summary = element('p'),
    events = element('div')
  const slider = element('input')
  slider.type = 'range'
  slider.min = '0'
  slider.setAttribute('aria-label', '选择记录日期')
  const controls = element('div')
  controls.className = 'pager'
  let timer: number | undefined
  const play = action('播放变迁', () => {
    if (timer !== undefined) {
      stop()
      return
    }
    if (slider.value === slider.max) show(0)
    play.textContent = '暂停'
    timer = window.setInterval(() => show(slider.valueAsNumber + 1), 1450)
  })
  function stop() {
    clearInterval(timer)
    timer = undefined
    play.textContent = '播放变迁'
  }
  function show(i: number) {
    const days = years[select.selectedIndex].Days
    if (i >= days.length - 1) stop()
    slider.value = String(i)
    const { Note: n, Scene: f } = days[i]
    draw([f], 0, '')
    day.textContent = formatTime(f.Tick) + '　' + f.Season + '季 · ' + f.Weather
    events.replaceChildren(
      element(
        'p',
        n.Residents + ' 只动物 · ' + n.Trees + ' 棵树 · ' + n.Water + ' 格水域',
      ),
      ...(n.Highlights ?? []).map((line) => element('p', line)),
    )
  }
  function refresh() {
    stop()
    const days = years[select.selectedIndex].Days
    const sum = (
      key: 'Births' | 'Deaths' | 'Dams' | 'Seeds' | 'Pollinations',
    ) => days.reduce((v, d) => v + d.Note[key], 0)
    summary.textContent =
      '从' +
      formatTime(days[0].Note.Start) +
      '起，迎来 ' +
      sum('Births') +
      ' 只幼崽，告别 ' +
      sum('Deaths') +
      ' 位伙伴。授粉 ' +
      sum('Pollinations') +
      ' 次，种子发芽 ' +
      sum('Seeds') +
      ' 次，筑坝 ' +
      sum('Dams') +
      ' 次。'
    slider.max = String(days.length - 1)
    slider.disabled = play.disabled = days.length < 2
    show(days.length - 1)
  }
  signal.addEventListener('abort', stop, { once: true })
  select.onchange = refresh
  slider.oninput = () => {
    stop()
    show(slider.valueAsNumber)
  }
  controls.append(select, play)
  root.append(
    controls,
    summary,
    canvas,
    slider,
    day,
    events,
    element(
      'small',
      '每个清晨前留下一幅全景，保留最近 10 个有记录的年份。当天显示当前画面。',
    ),
  )
  refresh()
  return root
}
