export interface Animal {
  Guest?: boolean
  FirstPage?: Sketch
  Gift?: string
  Favourite?: string
  Lesson?: Lesson
  RestSpot: number
  Pollen: number
  SeedFrom: number
  Twig: boolean
  Coat: number
  Sketches?: Sketch[]
  Parents: string[] | null
  History: string[] | null
  Visited: string[] | null
  Thought: string
  DangerCell: number
  DangerUntil: number
  GriefUntil: number
  Missed: string
  Forage: number[] | null
  Goal: string
  Rival: string
  Helper: string
  Name: string
  Kind: string
  Trait: string
  Action: string
  Pos: number
  Age: number
  Health: number
  Hunger: number
  Energy: number
  Mood: number
  Affinity: number
  Friends: Record<string, number>
  Diary: string[]
  Memory: string
  Plan: string
}
export interface Game {
  Snowprints?: Record<number, number>
  Mode: string
  Challenge?: Challenge
  Almanac: DayNote[]
  Wonder: string
  Wonders: Record<string, number> | null
  Trails: number[]
  Discoveries: Record<string, string[]>
  Revision: number
  Season: string
  Weather: string
  Memorial: string[] | null
  Tick: number
  PlayerCell: number
  PlayerUntil: number
  Tiles: string[]
  Animals: Animal[]
  Events: string[]
  AI: string
}
export interface World {
  id: number
  name: string
}
async function request<T>(
  path: string,
  data?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch(
    '/api' + path,
    data
      ? {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : { signal },
  )
  const result = await r.json()
  if (!r.ok) throw new Error(result.error)
  return result
}
export const create = (name: string, mode = '') =>
  request<World>('/worlds', { name, mode })
export const load = (id: number) => request<World>('/worlds/' + id)
export const game = (
  id: number,
  Revision?: number,
  Tool?: string,
  Cell?: number,
  Trait?: string,
) =>
  request<Game>(
    '/worlds/' + id + '/game',
    Tool ? { Revision, Tool, Cell, Trait } : undefined,
  )

export interface Sketch {
  Line: string
  Tick: number
  Season: string
  Weather: string
  Tiles: string[]
  Subjects: { Name: string; Kind: string; Cell: number; Coat: number }[]
}

export interface Lesson {
  Cell: number
  Tick: number
  Teacher: string
  Origin: string
  Visited: boolean
}
export interface Mode {
  Name: string
  Goal: string
  Hint: string
}
export interface Challenge {
  Goal: string
  Hint: string
  Status: '准备中' | '进行中' | '已完成' | '未达成'
  Progress: { Label: string; Value: number; Target: number; Maximum?: number }[]
  StartedAt: number
  FinishedAt: number
  Focus: string
  Reason: string
}
export interface DayNote {
  Start: number
  Season: string
  Weather: string
  Births: number
  Deaths: number
  Meals: number
  Pollinations: number
  Seeds: number
  Dams: number
  Lessons: number
  Trees: number
  Water: number
  Residents: number
  Highlights: string[] | null
  Wonders: string[] | null
}
export interface Frame {
  Snowprints?: Record<number, number>
  Wonder: string
  Tick: number
  Season: string
  Weather: string
  Tiles: string[]
  Trails: number[]
  Subjects: (Sketch['Subjects'][number] & { Age: number; Action: string })[]
}
export interface Clip {
  Tick: number
  Conclusion?: boolean
  Moments: { Name: string; Line: string }[]
  Frames: Frame[]
}
export interface Biography extends Pick<
  Animal,
  | 'Name'
  | 'Kind'
  | 'Trait'
  | 'Coat'
  | 'Age'
  | 'FirstPage'
  | 'Sketches'
  | 'Parents'
  | 'History'
  | 'Lesson'
> {
  Tick: number
  Reason: string
}
export interface Archive {
  Years?: { Number: number; Days: { Note: DayNote; Scene: Frame }[] }[]
  Frames: Frame[]
  Clips: Clip[] | null
  Departed: Biography[] | null
}
export const modes = () => request<Mode[]>('/modes')
export const archive = (id: number, revision: number, signal?: AbortSignal) =>
  request<Archive>(
    '/worlds/' + id + '/archive?revision=' + revision,
    undefined,
    signal,
  )
export const ask = (
  id: number,
  Revision: number,
  Name: string,
  Topic: string,
  signal?: AbortSignal,
) =>
  request<{ Text: string; AI: boolean }>(
    '/worlds/' + id + '/ask',
    { Revision, Name, Topic },
    signal,
  )

export interface ChallengeEntry {
  Latest: {
    World: World
    Mode: string
    Status: Challenge['Status']
    Tick: number
  }
  Completed: boolean
}
export const challenges = () =>
  request<Record<string, ChallengeEntry>>('/challenges')
