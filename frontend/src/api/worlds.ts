export interface Animal {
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
async function request<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch(
    '/api/worlds' + path,
    data
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        }
      : {},
  )
  const result = await r.json()
  if (!r.ok) throw new Error(result.error)
  return result
}
export const create = (name: string) => request<World>('', { name })
export const load = (id: number) => request<World>('/' + id)
export const game = (
  id: number,
  Revision?: number,
  Tool?: string,
  Cell?: number,
  Trait?: string,
) =>
  request<Game>('/' + id + '/game', Tool ? { Revision, Tool, Cell, Trait } : undefined)
