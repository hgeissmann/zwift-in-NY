import { setupTrip } from './trip.js'
import { choose, watchRide, watchPower, watts, RideInput } from './sensors.js'
import { setupMenu, deviceView } from './setup.js'
setupMenu()
const view = deviceView()
document.getElementById('version').textContent =
  'Zwift in NY · v' + chrome.runtime.getManifest().version
document.getElementById('install').textContent = './scripts/bridge.sh install ' + chrome.runtime.id
const tabId = Number(location.hash.slice(1))
const port = chrome.tabs.connect(tabId, { name: 'kickr' })
const slider = document.querySelector('#max')
const mass = document.querySelector('#mass')
const info = document.querySelector('#info')
const buttons = [...document.querySelectorAll('#manual button')]
const slots = buttons.map(() => ({}))
let closed = false
let nativePort, stale
const nativeButton = document.querySelector('#native')
const manual = document.querySelector('#manual')
const trip = setupTrip(port, (message) => nativePort?.postMessage(message))
slider.value = localStorage.maxWatts || 250
mass.value = localStorage.riderKg || 75
const direct = document.querySelector('[value=direct]')
const instant = document.querySelector('[value=instant]')
direct.checked = localStorage.drive === 'direct'
instant.checked = localStorage.power === 'instant'
function preferences() {
  return {
    mode: direct.checked ? 'direct' : 'road',
    mass: Number(mass.value),
    max: Number(slider.value),
    smooth: !instant.checked,
  }
}
function updateSettings(save = true) {
  const options = preferences()
  document.getElementById('resetNote').textContent = ''
  document.getElementById('rideSummary').textContent = direct.checked
    ? 'Direct · ' + slider.value + ' W'
    : 'Road · ' + mass.value + ' kg'
  if (save) {
    localStorage.maxWatts = slider.value
    localStorage.riderKg = mass.value
    localStorage.drive = options.mode
    localStorage.power = options.smooth ? 'smooth' : 'instant'
  }
  document.querySelector('output[for=max]').value = slider.value + ' W'
  document.querySelector('output[for=mass]').value = mass.value + ' kg'
  document.querySelector('#rider').hidden = direct.checked
  document.querySelector('#threshold').hidden = !direct.checked
  document.querySelector('#explain').textContent = direct.checked
    ? 'Power maps directly to throttle.'
    : 'Weight, rolling resistance and air drag shape acceleration.'
}
document.getElementById('reset').onclick = () => {
  for (const key of ['maxWatts', 'riderKg', 'drive', 'power']) localStorage.removeItem(key)
  slider.value = 250
  mass.value = 75
  document.querySelector('[value=road]').checked = true
  document.querySelector('[value=smooth]').checked = true
  updateSettings(false)
  document.getElementById('resetNote').textContent = 'Defaults restored.'
}
for (const input of document.querySelectorAll('#preferences input'))
  input.addEventListener('input', updateSettings)
updateSettings(false)
const threshold = () => Number(document.getElementById('thresholdSteer').value)
const lastControl = document.getElementById('lastControl')
const readings = new Map()
function renderTravel() {
  const draw = (side) => {
    let n = null
    for (const values of readings.values()) {
      const raw = values[side]
      if (raw !== null && (n === null || Math.abs(raw) > Math.abs(n))) n = raw
    }
    const id = side === 0 ? 'left' : 'right'
    const brake = side === 0 ? n > 0 : n < 0
    const text = n === null ? '—' : !n ? '0%' : Math.abs(n) + (brake ? '% in' : '% out')
    const label = document.getElementById(id + 'Reading')
    if (label.textContent === text) return
    label.textContent = text
    const bar = document.getElementById(id + 'Travel')
    bar.style.left = 50 + Math.min(n, 0) / 2 + '%'
    bar.style.width = Math.abs(n) / 2 + '%'
    bar.classList.toggle('brake', brake)
  }
  draw(0)
  draw(1)
}
function resetInputs(slot) {
  if (slot === undefined) readings.clear()
  else readings.delete(slot)
  renderTravel()
  if (readings.size) return
  lastControl.textContent = 'Move a paddle or press a handlebar button.'
}
function showInput(frame, slot = 1) {
  readings.set(slot, frame.travel)
  renderTravel()
  const { value, pressed } = frame
  const label = value.brake
    ? 'Braking'
    : value.left
      ? '← Left'
      : value.right
        ? 'Right →'
        : 'Centered'
  const action = pressed ? (pressed > 0 ? 'Right shifter +' : 'Left shifter −') : label
  if (action !== 'Centered') lastControl.textContent = 'Last input · ' + action
  return action
}
function forward(index, value, split) {
  port.postMessage({ index, value, ...(index === 0 ? preferences() : { split }) })
}

function showChromeDevices() {
  if (closed) return
  const active = slots.some((s) => s.device)
  view.reset(active ? 'chrome' : 'idle')
  if (!active) return
  // A second Web Bluetooth controller may still be pairing or have no readings.
  // Never let that hide an already connected side.
  const pad = slots.slice(1).find((s) => s.ready) || slots.slice(1).find((s) => s.device)
  const trainer = slots[0]
  if (trainer.device)
    view.update('trainer', trainer.phase || 'pending', trainer.device.name, trainer.reading)
  if (pad) view.update('ride', pad.ready ? 'ready' : 'pending', pad.device.name, pad.reading)
}
function clear(index, message) {
  if (index) resetInputs(index)
  const old = slots[index]
  slots[index] = {}
  clearTimeout(old.timeout)
  old.device?.gatt.disconnect()
  const b = buttons[index]
  b.textContent = 'Connect'
  b.disabled = closed
  b.className = ''
  b.setAttribute(
    'aria-label',
    'Connect ' + b.previousElementSibling.firstElementChild.textContent + ' with Chrome',
  )
  showChromeDevices()
  b.previousElementSibling.lastElementChild.textContent = message
  nativeButton.disabled = closed || buttons.some((b) => b.disabled) || slots.some((s) => s.device)
  if (!closed) port.postMessage({ index, value: null })
}
function closeAll() {
  if (closed) return
  closed = true
  trip.close(() => stopMac('Reconnect from the game to start a new session.'))
  buttons.forEach((b, i) => clear(i, 'Offline'))
  document.querySelector('#back').disabled = true
  info.hidden = false
  info.textContent = 'Session ended. Close this tab and reconnect from the game.'
}
port.onDisconnect.addListener(closeAll)
window.addEventListener('pagehide', closeAll)
document.querySelector('#back').onclick = () => chrome.tabs.update(tabId, { active: true })
if (!navigator.bluetooth) {
  buttons.forEach((b) => (b.disabled = true))
  manual.hidden = true
}
buttons.forEach((button, index) => {
  const label = button.previousElementSibling.lastElementChild
  button.onclick = async () => {
    if (slots[index].device) return clear(index, 'Disconnected')
    if (nativePort) return
    const slot = slots[index]
    button.disabled = true
    nativeButton.disabled = true
    let selected = false
    try {
      const device = await choose(index === 0)
      selected = true
      if (closed) return
      if (slots.some((other) => other.device?.id === device.id))
        throw Error('Already connected. Choose another device.')
      slot.device = device
      showChromeDevices()
      device.addEventListener(
        'gattserverdisconnected',
        () => {
          if (slots[index] === slot) clear(index, 'Connection lost')
        },
        { once: true },
      )
      label.textContent = 'Connecting…'
      const server = await device.gatt.connect()
      if (slots[index] !== slot) return server.disconnect()
      label.textContent = index ? 'Move a paddle to test it.' : 'Waiting for power…'
      await (index === 0 ? watchPower : watchRide)(
        server,
        (value, frame) => {
          if (slots[index] !== slot || closed) return
          clearTimeout(slot.timeout)
          slot.seen = true
          const action = index === 0 ? value + ' W' : showInput(frame, index)
          label.textContent = (device.name || 'Bluetooth') + ' · ' + action
          slot.reading = action
          slot.phase = 'ready'
          if (index === 0) {
            slot.timeout = setTimeout(() => {
              if (closed || slots[0] !== slot) return
              slot.phase = 'stale'
              slot.reading = ''
              label.textContent = 'Power signal lost. Pedal or reconnect.'
              view.update('trainer', 'stale', device.name)
            }, 3500)
          }
          view.update(index ? 'ride' : 'trainer', 'ready', device.name, action)
          forward(index, value, frame?.split)
        },
        threshold,
      )
      if (slots[index] !== slot) return
      if (!slot.seen)
        slot.timeout = setTimeout(() => {
          if (slots[index] === slot && !slot.seen)
            label.textContent = index
              ? 'No input yet. Try the directional pad, then the other controller.'
              : 'No reading. Pedal or reconnect the KICKR.'
        }, 12000)
      slot.ready = true
      showChromeDevices()
      button.setAttribute(
        'aria-label',
        'Disconnect ' + button.previousElementSibling.firstElementChild.textContent,
      )
      button.textContent = 'Disconnect'
      button.className = 'on'
      button.disabled = false
    } catch (e) {
      if (slots[index] !== slot) return
      let message =
        e.name === 'Error'
          ? e.message
          : 'Bluetooth connection failed. Check your device and try again.'
      if (!selected && e.name === 'NotFoundError') {
        message = index
          ? 'No controller selected. Press Z and try again.'
          : 'No trainer selected. Check Bluetooth permissions or use the Mac bridge.'
      } else if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
        message = 'Allow Google Chrome in System Settings → Privacy & Security → Bluetooth.'
      } else if (selected && e.name === 'NetworkError') {
        message = 'Connection interrupted. Close other cycling apps and try again.'
      }
      clear(index, message)
    }
  }
})

const deviceNote = document.getElementById('deviceNote')
const bridgeHint = document.getElementById('bridgeHint')
const pickers = new Map()
for (const [kind, id] of [
  ['trainer', 'pairTrainer'],
  ['ride', 'pairRide'],
]) {
  const select = document.getElementById(kind)
  const button = document.getElementById(id)
  const picker = { select, button, tokens: new Set(), pending: false }
  pickers.set(kind, picker)
  select.onchange = () => {
    button.disabled = !select.value || select.disabled
  }
  button.onclick = (event) => {
    if (
      !event.isTrusted ||
      !nativePort ||
      closed ||
      button.disabled ||
      !picker.tokens.has(select.value)
    )
      return
    deviceNote.textContent = ''
    select.disabled = true
    button.disabled = true
    picker.pending = true
    button.textContent = 'Connecting…'
    nativePort.postMessage({ op: 'select', token: select.value })
  }
}
function resetPickers() {
  for (const picker of pickers.values()) {
    const { select, button, tokens } = picker
    picker.pending = false
    tokens.clear()
    select.replaceChildren(new Option('Scanning…', ''))
    select.disabled = true
    button.disabled = true
    button.textContent = 'Connect'
  }
  deviceNote.textContent = ''
}
function addCandidate({ kind, token, label }) {
  const picker = pickers.get(kind)
  if (
    !picker ||
    typeof token !== 'string' ||
    !token ||
    typeof label !== 'string' ||
    !label ||
    picker.tokens.has(token)
  )
    return
  const { select, tokens } = picker
  if (!tokens.size) {
    select.options[0].textContent =
      kind === 'trainer' ? 'Choose your KICKR' : 'Choose your Zwift Ride'
    select.disabled = false
  }
  tokens.add(token)
  select.add(new Option(label, token))
}
function connection(kind, connected) {
  const picker = pickers.get(kind)
  picker.pending = false
  const { select, button, tokens } = picker
  select.disabled = connected || !tokens.size
  button.textContent = connected ? 'Connected' : 'Connect'
  button.disabled = select.disabled || !select.value
}
function stopMac(message) {
  const active = nativePort
  nativePort = null
  active?.disconnect()
  trip.lost()
  resetInputs()
  clearTimeout(stale)
  resetPickers()
  view.reset(closed ? 'closed' : 'idle', message)
  nativeButton.disabled = closed
  manual.hidden = closed || !navigator.bluetooth
  if (active && !closed) {
    for (const index of [0, 1]) port.postMessage({ index, value: null })
  }
}

nativeButton.onclick = (event) => {
  if (!event.isTrusted) return
  if (closed) return
  if (nativePort) {
    nativeButton.disabled = true
    return trip.disconnect(() => stopMac('Bike disconnected'))
  }
  if (slots.some((s) => s.device)) return
  const fail = () => {
    stopMac('Mac bridge unavailable. Check your installation.')
    bridgeHint.hidden = false
  }
  bridgeHint.hidden = true
  try {
    nativePort = chrome.runtime.connectNative('org.zwiftinny.bridge')
  } catch {
    return fail()
  }
  const link = nativePort
  manual.open = false
  manual.hidden = true
  resetPickers()
  view.reset('bridge')
  let rideInput = new RideInput()
  const selected = (kind) => {
    const { select } = pickers.get(kind)
    return select.value ? select.selectedOptions[0].textContent : ''
  }
  link.onDisconnect.addListener(() => {
    const error = chrome.runtime.lastError
    if (nativePort === link) {
      if (error) fail()
      else stopMac('Bridge disconnected')
    }
  })
  link.onMessage.addListener((message) => {
    if (link !== nativePort) return
    const { type, data = [] } = message
    if (type.startsWith('ftms')) return trip.event(type, data)
    if (closed) return
    const packet = new DataView(Uint8Array.from(data).buffer)
    switch (type) {
      case 'scanning':
        return resetPickers()
      case 'candidate':
        return addCandidate(message)
      case 'selectionError':
        deviceNote.textContent = 'Could not select that device. Disconnect and scan again.'
        for (const [kind, { select, pending }] of pickers) {
          if (pending && (!message.token || message.token === select.value)) connection(kind, false)
        }
        return
      case 'unavailable':
        return stopMac(
          data[0] === 3
            ? 'Allow Bluetooth access in System Settings → Privacy & Security.'
            : 'Check Bluetooth on your Mac and try again.',
        )
      case 'powerFound':
        connection('trainer', true)
        view.update('trainer', 'pending', 'Waiting for power…')
        break
      case 'rideFound':
        connection('ride', true)
        view.update('ride', 'pending', 'Waiting for handlebars…')
        break
      case 'rideReady':
        view.update('ride', 'ready', selected('ride'))
        break
      case 'powerLost':
      case 'powerError':
        trip.lost()
        connection('trainer', false)
        view.update('trainer', 'lost')
        forward(0, null)
        clearTimeout(stale)
        break
      case 'rideLost':
      case 'rideError':
        connection('ride', false)
        rideInput = new RideInput()
        resetInputs()
        view.update('ride', 'lost')
        forward(1, null)
        break
      case 'power': {
        const value = watts(packet)
        if (value === null) return
        trip.power(value)
        view.update('trainer', 'ready', selected('trainer'), value + ' W')
        forward(0, value)
        clearTimeout(stale)
        stale = setTimeout(() => {
          view.update('trainer', 'stale', 'Pedal to wake the KICKR.')
        }, 3500)
        break
      }
      case 'ride': {
        const frame = rideInput.read(packet, performance.now(), threshold())
        if (!frame) return
        view.update('ride', 'ready', selected('ride'), showInput(frame))
        forward(1, frame.value, frame.split)
        if (frame.shift) trip.shift(frame.shift)
        break
      }
    }
  })
}
