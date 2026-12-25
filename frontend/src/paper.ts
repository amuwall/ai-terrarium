export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
) {
  const node = document.createElement(tag)
  node.textContent = text
  return node
}
export function action(label: string, run: () => void) {
  const button = element('button', label)
  button.type = 'button'
  button.onclick = run
  return button
}
export function titled(label: string, style: string) {
  const panel = element('div')
  panel.className = style
  panel.append(element('h2', label))
  return panel
}
