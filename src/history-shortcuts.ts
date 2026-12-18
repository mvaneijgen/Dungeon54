document.addEventListener('keydown', event => {
  if (event.defaultPrevented || event.isComposing || event.altKey || !(event.metaKey || event.ctrlKey)) return
  if (document.querySelector('dialog[open]') || (event.target instanceof HTMLElement &&
    (event.target.isContentEditable || event.target.closest('input, textarea, select, maker-credit')))) return

  const key = event.key.toLowerCase()
  const redo = key === 'z' && event.shiftKey || key === 'y' && event.ctrlKey && !event.shiftKey
  if (key !== 'z' && !redo) return
  const button = document.querySelector<HTMLButtonElement>(redo ? '[data-history="redo"]' : '[data-history="undo"]')
  if (!button || button.disabled) return
  event.preventDefault()
  if (!event.repeat) button.click()
})
