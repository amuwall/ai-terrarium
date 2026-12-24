import './style.css'
import { createWorld } from './api/worlds'

const form = document.querySelector('form')!
const input = form.querySelector('input')!
const button = form.querySelector('button')!
const result = document.querySelector('output')!

form.onsubmit = async (event) => {
  event.preventDefault()
  if (button.disabled) return
  const name = input.value.trim()
  result.className = 'error'
  if (!name || [...name].length > 64) {
    result.value = '请输入 1 至 64 个字符的世界名称。'
    return
  }
  button.disabled = input.disabled = true
  result.value = ''
  try {
    const world = await createWorld(name)
    result.className = ''
    result.value = '已保存世界 #' + world.id + ' · ' + world.name
    form.reset()
  } catch (error) {
    result.value = error instanceof Error ? error.message : '无法确认保存结果。'
  } finally {
    button.disabled = input.disabled = false
  }
}

import('./game/preview')
  .then(({ startPreview }) => startPreview())
  .catch((error) => {
    console.error(error)
    document.querySelector('#landscape')!.textContent = '场景加载失败，请刷新页面重试。'
  })
