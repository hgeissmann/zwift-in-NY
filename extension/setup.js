// Keep all five panels mounted. Switching tabs must never affect a BLE session.
export function setupMenu() {
  const list = document.querySelector('[role=tablist]')
  const tabs = [...list.querySelectorAll('[role=tab]')]
  const narrow = matchMedia('(max-width: 850px)')
  const orient = () =>
    list.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical')
  orient()
  narrow.addEventListener('change', orient)
  function activate(target) {
    for (const tab of tabs) {
      const current = tab === target
      tab.tabIndex = current ? 0 : -1
      tab.setAttribute('aria-selected', String(current))
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !current
    }
    target.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    if (target.getBoundingClientRect().bottom > window.innerHeight)
      target.scrollIntoView({ block: 'nearest' })
  }
  for (const tab of tabs) tab.onclick = () => activate(tab)
  list.onkeydown = (event) => {
    const index = tabs.indexOf(event.target)
    if (index < 0 || event.altKey || event.ctrlKey || event.metaKey) return
    const [prev, next] = narrow.matches ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown']
    const positions = { Home: 0, End: tabs.length - 1, [prev]: index - 1, [next]: index + 1 }
    if (!Object.hasOwn(positions, event.key)) return
    event.preventDefault()
    activate(tabs[(positions[event.key] + tabs.length) % tabs.length])
  }
  document.getElementById('testInputs').onclick = () =>
    activate(document.getElementById('controlsTab'))
  document.getElementById('toGears').onclick = () => activate(document.getElementById('gradeTab'))
  const steering = document.getElementById('thresholdSteer')
  steering.onchange = () => {
    document.getElementById('steerSummary').textContent =
      steering.selectedOptions[0].textContent.split(' · ')[0] + ' steering'
  }
  steering.onchange()
}

export function deviceView() {
  const $ = (id) => document.getElementById(id)
  const set = (id, value) => {
    if ($(id).textContent !== value) $(id).textContent = value
  }
  const descriptions = { trainer: 'Power & resistance', ride: 'Steering, braking & shifting' }
  const initial = [...$('macState').childNodes]
  const devices = { trainer: 'idle', ride: 'idle' }
  let mode = 'idle'
  function render(message) {
    const ready = Object.values(devices).filter((value) => value === 'ready').length
    const active = mode === 'bridge'
    const chrome = mode === 'chrome'
    const pairing = Object.values(devices).includes('pending')
    const native = $('native')
    const done = mode === 'closed'
    const lost = Object.values(devices).some((value) => value === 'lost' || value === 'stale')
    const scanning = active && !ready && !pairing && !lost
    document.body.dataset.ready = String(ready === 2)
    $('testInputs').hidden = devices.ride !== 'ready'
    $('pairHint').hidden = ready === 2 || done || chrome
    native.hidden = chrome || done
    native.className = active ? 'on' : 'primary'
    native.querySelector('span').textContent = active
      ? scanning
        ? 'Cancel scan'
        : 'Disconnect'
      : 'Scan for devices'
    native.querySelector('use').setAttribute('href', active ? '#disconnectIcon' : '#scanIcon')
    set('method', chrome ? 'Chrome Bluetooth' : 'Mac Bluetooth bridge')
    let title = 'Connect your bike'
    let summary = 'Not connected'
    let hint = ''
    if (done) {
      title = summary = 'Session ended'
    } else if (ready === 2) {
      title = 'Bike connected'
      summary = '2 of 2 connected'
      hint = 'Check the watts and test both paddles. Keep this tab open while you ride.'
    } else if (lost) {
      title = 'Check connection'
      summary = devices.trainer === 'stale' ? 'Power signal lost' : 'Connection lost'
      hint = 'Pedal or press Z to wake the device. Reconnect if the signal stays off.'
    } else if (active || chrome) {
      title = pairing ? 'Connecting…' : ready ? 'One device connected' : 'Pair your devices'
      summary = ready ? '1 of 2 connected' : pairing ? 'Connecting…' : 'Scanning…'
      hint = chrome
        ? 'Use the controls below to connect or disconnect each device.'
        : 'Choose your devices below and connect each one. Scanning continues while you pair.'
    }
    set('pairSummary', summary)
    set('deviceTitle', title)
    if (message) hint = message
    if (hint) set('macState', hint)
    else $('macState').replaceChildren(...initial)
  }
  function update(kind, phase, detail = '', reading = '') {
    const changed = devices[kind] !== phase
    devices[kind] = phase
    const row = $(kind + 'Row')
    const state = $(kind + 'State')
    const picker = row.querySelector('.picker')
    const ready = phase === 'ready'
    const pending = phase === 'pending'
    const lost = phase === 'lost' || phase === 'stale'
    const choosing = mode === 'bridge' && !ready && !pending && phase !== 'stale'
    row.dataset.phase = phase
    picker.hidden = !choosing
    state.hidden = choosing
    set(kind + 'Detail', detail || (lost ? 'Connection lost' : descriptions[kind]))
    set(
      kind + 'State',
      reading ||
        (ready ? 'Connected' : pending ? 'Connecting…' : lost ? 'Signal lost' : 'Not connected'),
    )
    if (kind === 'ride') {
      $('controlsStatus').dataset.phase = phase
      set('controlsStatus', ready ? 'Connected' : pending ? 'Connecting…' : 'Not connected')
    }
    if (changed) render()
  }
  function reset(next, message = '') {
    mode = next
    for (const kind of Object.keys(devices)) update(kind, 'idle')
    render(message)
  }
  return { update, reset }
}
