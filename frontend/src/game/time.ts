// Keep the display clock in sync with world.Day.
export const ticksPerDay = 120
const ticksPerHour = ticksPerDay / 24

export function lifeStage(age: number) {
  if (age < ticksPerDay) return '幼年'
  return age < 9 * ticksPerDay ? '成年' : '老年'
}

export function formatTime(tick: number) {
  const t = tick % ticksPerDay
  const icon = t < ticksPerDay / 2 ? '☀' : '☾'
  const day = 1 + Math.floor(tick / ticksPerDay)
  const hour = (6 + Math.floor(t / ticksPerHour)) % 24
  const minute = (t % ticksPerHour) * (60 / ticksPerHour)
  return `${icon}　第 ${day} 天　${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}
