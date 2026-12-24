export interface World {
  id: number
  name: string
}

export async function createWorld(name: string): Promise<World> {
  const response = await fetch('/api/worlds', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  })
  if (response.status === 429) throw new Error('操作过于频繁，请稍后再试。')
  if (!response.ok) throw new Error('未能创建世界，请检查本地服务。')
  return response.json()
}
