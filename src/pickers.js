// The select remains the form value and the source of change events.
const enhanced = new WeakMap()
let serial = 0
let closeCurrent

function enhance(select) {
  const wrapper = select.parentElement
  const trigger = document.createElement('span')
  const text = document.createElement('span')
  const id = 'picker-' + ++serial
  trigger.className = 'picker-trigger'
  trigger.setAttribute('role', 'combobox')
  trigger.setAttribute('aria-haspopup', 'listbox')
  trigger.setAttribute('aria-expanded', 'false')
  trigger.append(text)
  select.after(trigger)
  select.tabIndex = -1
  select.setAttribute('aria-hidden', 'true')
  wrapper.classList.add('picker')

  let menu, choices, active, listeners
  function refresh() {
    const disabled = select.matches(':disabled')
    text.textContent = select.selectedOptions[0]?.label || '请选择'
    trigger.setAttribute('aria-label', select.getAttribute('aria-label') || select.name || '选择')
    trigger.setAttribute('aria-disabled', String(disabled))
    trigger.tabIndex = disabled ? -1 : 0
    if (menu) close()
  }
  function close() {
    if (!menu) return
    listeners.abort()
    menu.remove()
    menu = closeCurrent = null
    trigger.setAttribute('aria-expanded', 'false')
    trigger.removeAttribute('aria-activedescendant')
    trigger.removeAttribute('aria-controls')
  }
  function commit(option) {
    close()
    if (option.selected) return
    select.selectedIndex = option.index
    select.dispatchEvent(new Event('input', {bubbles:true}))
    select.dispatchEvent(new Event('change', {bubbles:true}))
  }
  function highlight(index) {
    active = Math.max(0, Math.min(index, choices.length - 1))
    const current = menu.children[active]
    for (const row of menu.children) row.classList.toggle('current', row === current)
    trigger.setAttribute('aria-activedescendant', current.id)
    current.scrollIntoView({block:'nearest', behavior:'instant'})
  }
  function open() {
    closeCurrent?.()
    choices = [...select.options].filter(o => !o.hidden && !o.matches(':disabled'))
    if (select.matches(':disabled') || !choices.length) return
    closeCurrent = close
    menu = document.createElement('div')
    menu.className = 'picker-list'
    menu.id = id
    menu.setAttribute('role', 'listbox')
    menu.setAttribute('aria-label', trigger.getAttribute('aria-label'))
    choices.forEach((option, i) => {
      const row = document.createElement('div')
      row.id = id + '-' + i
      row.setAttribute('role', 'option')
      row.setAttribute('aria-selected', String(option.selected))
      row.textContent = option.label
      row.onpointermove = event => { if (event.pointerType === 'mouse' && i !== active) highlight(i) }
      row.onclick = () => commit(option)
      menu.append(row)
    })
    // A top-layer list stays above a modal's scrollable content.
    const dialog = trigger.closest('dialog')
    menu.setAttribute('popover','manual')
    menu.onmousedown = event => event.preventDefault()
    const host = dialog || document.body
    host.append(menu)
    menu.showPopover?.()
    trigger.setAttribute('aria-expanded','true')
    trigger.setAttribute('aria-controls',id)
    const rect = trigger.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    const height = window.visualViewport?.height || window.innerHeight
    const below = height - rect.bottom - 16
    const above = rect.top - 16
    const up = menu.offsetHeight > below && above > below
    menu.style.maxHeight = Math.max(0, up ? above : below) + 'px'
    menu.style.minWidth = Math.min(rect.width, width - 20) + 'px'
    menu.style.left = Math.max(10, Math.min(rect.right - menu.offsetWidth, width - menu.offsetWidth - 10)) + 'px'
    menu.style.top = (up ? rect.top - menu.offsetHeight - 6 : rect.bottom + 6) + 'px'
    highlight(choices.findIndex(o => o.selected))

    listeners = new AbortController()
    const opts = {capture:true, signal:listeners.signal}
    const outside = e => {
      if (!wrapper.contains(e.target) && !menu.contains(e.target)) close()
    }
    document.addEventListener('pointerdown',outside,opts)
    document.addEventListener('focusin',outside,opts)
    document.addEventListener('scroll',outside,opts)
    window.addEventListener('resize',close,opts)
    window.addEventListener('blur',close,{signal:listeners.signal})
    dialog?.addEventListener('close',close,opts)
  }
  trigger.onclick = event => {
    event.preventDefault() // Don't forward label clicks to the native select.
    trigger.focus({preventScroll:true})
    if (menu) close()
    else open()
  }
  trigger.onkeydown = event => {
    const key = event.key
    if (key === 'Tab') return close()
    if (key === 'Escape' && !menu) return
    if (!['ArrowDown','ArrowUp','Home','End','Enter',' ','Escape'].includes(key)) return
    event.preventDefault()
    event.stopPropagation()
    if (key === 'Escape') return close()
    if (key === 'Enter' || key === ' ') return menu ? commit(choices[active]) : open()
    if (!menu) open()
    if (!menu) return
    if (key === 'Home' || key === 'End') highlight(key === 'Home' ? 0 : choices.length - 1)
    else highlight(active + (key === 'ArrowDown' ? 1 : -1))
  }
  select.addEventListener('change',refresh)
  return refresh
}

export function setupPickers(root = document) {
  const controls = [...root.querySelectorAll('.format > select')].map(select => {
    if (!enhanced.has(select)) enhanced.set(select,enhance(select))
    return enhanced.get(select)
  })
  const refresh = () => controls.forEach(update => update())
  refresh()
  return refresh
}
