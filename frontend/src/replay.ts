import type { Archive, Clip, Frame } from './api/worlds'
import { recording } from './game/recording'
import { formatTime } from './game/time'
import { element, action, titled } from './paper'

// Replays draw recorded positions. No pathfinding, game commands or animation
// frames from the live scene are allowed to advance this clock.
export function replay(
  archive: Archive,
  signal: AbortSignal,
  initial?: Clip,
  focus?: string,
) {
  const root = titled('足迹回放', 'reel')
  const canvas = element('canvas')
  const draw = recording(canvas)
  canvas.setAttribute('aria-label', '回放地图，黄色轨迹显示选中动物走过的路线')
  const activity = element('small')
  activity.className = 'activity'
  const time = element('strong')
  const counter = element('small')
  const caption = element('div')
  caption.className = 'captions'
  const scrub = element('input')
  scrub.type = 'range'
  scrub.min = '0'
  scrub.setAttribute('aria-label', '选择回放帧')
  const subject = element('select')
  subject.setAttribute('aria-label', '观察谁的足迹')
  const header = element('div')
  header.className = 'reelHeader'
  header.append(time, subject)
  const controls = element('div')
  controls.className = 'pager'
  const list = element('div')
  list.className = 'clips'
  let frames: Frame[] = [],
    index = 0,
    timer: number | undefined
  const play = action('播放', () => {
    if (timer !== undefined) {
      stop()
      return
    }
    if (index === frames.length - 1) show(0)
    if (signal.aborted) return
    play.textContent = '暂停回放'
    let start = performance.now()
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    function animate(now: number) {
      const progress = Math.max(0, (now - start) / 480)
      if (progress >= 1) {
        show(index + 1)
        if (index === frames.length - 1) {
          stop()
          return
        }
        start = now
      } else if (!reduced) draw(frames, index, subject.value, progress)
      timer = requestAnimationFrame(animate)
    }
    timer = requestAnimationFrame(animate)
  })
  const prev = action('‹ 上一帧', () => {
    stop()
    show(index - 1)
  })
  const next = action('下一帧 ›', () => {
    stop()
    show(index + 1)
  })
  controls.append(prev, play, counter, next)
  signal.addEventListener('abort', stop, { once: true })
  scrub.oninput = () => {
    stop()
    show(Number(scrub.value))
  }
  subject.onchange = () => show(index)
  function stop() {
    if (timer !== undefined) {
      cancelAnimationFrame(timer)
      if (!signal.aborted) draw(frames, index, subject.value)
    }
    timer = undefined
    play.textContent = index === frames.length - 1 ? '重播' : '播放'
  }
  function show(position: number) {
    index = Math.max(0, Math.min(position, frames.length - 1))
    const frame = frames[index]
    draw(frames, index, subject.value)
    time.textContent =
      formatTime(frame.Tick) + ' · ' + frame.Season + '季 · ' + frame.Weather
    const animal = frame.Subjects.find((a) => a.Name === subject.value)
    activity.textContent = [
      frame.Wonder,
      animal
        ? animal.Name + ' · ' + animal.Action
        : subject.value
          ? '这一帧中没有' + subject.value
          : '',
    ]
      .filter(Boolean)
      .join('　')
    activity.hidden = !activity.textContent
    counter.textContent = index + 1 + ' / ' + frames.length
    scrub.value = String(index)
    prev.disabled = index === 0
    next.disabled = index === frames.length - 1
    play.disabled = scrub.disabled = frames.length < 2
    if (timer === undefined)
      play.textContent = frames.length > 1 && next.disabled ? '重播' : '播放'
  }
  function select(clip?: Clip) {
    stop()
    frames = clip?.Frames ?? archive.Frames
    const names = [
      ...new Set(frames.flatMap((f) => f.Subjects.map((a) => a.Name))),
    ]
    subject.replaceChildren(...names.map((n) => element('option', n)))
    const target =
      clip === initial && focus && names.includes(focus)
        ? focus
        : clip?.Moments[0]?.Name
    if (target && names.includes(target)) subject.value = target
    subject.hidden = !names.length
    caption.replaceChildren(
      ...(clip
        ? clip.Moments.map((m) => element('p', m.Name + m.Line))
        : [
            element(
              'p',
              frames.length === 1
                ? '时间还没有推进。回到草地走几步，就能看到足迹。'
                : '最近 ' +
                    (frames.length - 1) +
                    ' 步 · 亮线标出了走过的路线。',
            ),
          ]),
    )
    scrub.max = String(frames.length - 1)
    const item = clip ? archive.Clips!.indexOf(clip) + 1 : 0
    Array.from(list.children).forEach((b, i) =>
      b.classList.toggle('active', i === item),
    )
    show(0)
  }
  function tile(label: string, clip?: Clip) {
    const b = action(label, () => select(clip))
    list.append(b)
  }
  tile('最近的足迹')
  for (const clip of archive.Clips ?? []) {
    const first = clip.Moments.find((m) => !m.Name) ?? clip.Moments[0]
    tile(
      formatTime(clip.Tick) +
        '　' +
        first.Name +
        first.Line +
        (clip.Moments.length > 1
          ? '　共 ' + clip.Moments.length + ' 件事'
          : ''),
      clip,
    )
  }
  root.append(
    header,
    canvas,
    activity,
    scrub,
    controls,
    caption,
    element('h3', '重要时刻'),
    list,
  )
  select(initial)
  return root
}
