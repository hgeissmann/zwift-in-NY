import { setupTrip } from './trip.js'
import { choose, watchRide, watchPower, watts, controls } from './sensors.js'
document.getElementById('version').textContent =
  'Bluetooth · v' + chrome.runtime.getManifest().version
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
const macState = document.querySelector('#macState')
const reading = document.querySelector('#reading')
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
}
for (const input of document.querySelectorAll('input:not(#minutes)'))
  input.addEventListener('input', updateSettings)
updateSettings(false)
function forward(index, value) {
  port.postMessage({ index, value, ...(index === 0 ? preferences() : {}) })
}

function clear(index, message) {
  const old = slots[index]
  slots[index] = {}
  clearTimeout(old.timeout)
  old.device?.gatt.disconnect()
  const b = buttons[index]
  b.textContent = 'Connect'
  b.disabled = closed
  b.className = ''
  b.previousElementSibling.lastElementChild.textContent = message
  nativeButton.disabled = closed || buttons.some((b) => b.disabled) || slots.some((s) => s.device)
  if (!closed) port.postMessage({ index, value: null })
}
function closeAll() {
  if (closed) return
  closed = true
  trip.close(() => stopMac('Session ended'))
  buttons.forEach((b, i) => clear(i, 'Offline'))
  document.querySelector('#back').disabled = true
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
      await (index === 0 ? watchPower : watchRide)(server, (value) => {
        if (slots[index] !== slot || closed) return
        clearTimeout(slot.timeout)
        slot.seen = true
        const action =
          index === 0
            ? value + ' W'
            : value.brake
              ? 'Braking'
              : value.left
                ? '← Left'
                : value.right
                  ? 'Right →'
                  : 'Centered'
        label.textContent = (device.name || 'Bluetooth') + ' · ' + action
        forward(index, value)
      })
      if (slots[index] !== slot) return
      if (!slot.seen)
        slot.timeout = setTimeout(() => {
          if (slots[index] === slot && !slot.seen)
            label.textContent = index
              ? 'No input yet. Try the directional pad, then the other controller.'
              : 'No reading. Pedal or reconnect the KICKR.'
        }, 12000)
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

const devices = document.getElementById('devices')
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
  clearTimeout(stale)
  resetPickers()
  devices.hidden = true
  nativeButton.textContent = 'Scan for devices'
  nativeButton.className = ''
  nativeButton.disabled = closed
  macState.textContent = message
  reading.hidden = true
  manual.hidden = closed || !navigator.bluetooth
  if (active && !closed) {
    for (const index of [0, 1]) port.postMessage({ index, value: null })
  }
}

nativeButton.onclick = (event) => {
  if (!event.isTrusted) return
  if (nativePort) return trip.disconnect(() => stopMac('Bike disconnected'))
  if (closed || slots.some((s) => s.device)) return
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
  devices.hidden = false
  nativeButton.textContent = 'Disconnect'
  nativeButton.className = 'on'
  let trainer = 'Select your trainer',
    bar = 'select your handlebars',
    w = '',
    direction = ''
  function refresh() {
    macState.textContent = trainer + ' · ' + bar
    reading.textContent = [w, direction].filter(Boolean).join('   ')
    reading.hidden = !reading.textContent
  }

  refresh()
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
    const view = new DataView(Uint8Array.from(data).buffer)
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
        trainer = 'KICKR detected'
        break
      case 'rideFound':
        connection('ride', true)
        bar = 'handlebars detected'
        break
      case 'rideReady':
        bar = 'handlebars connected'
        break
      case 'powerLost':
      case 'powerError':
        trip.lost()
        connection('trainer', false)
        trainer = 'KICKR disconnected'
        w = '— W'
        forward(0, null)
        clearTimeout(stale)
        break
      case 'rideLost':
      case 'rideError':
        connection('ride', false)
        bar = 'handlebars disconnected'
        direction = ''
        forward(1, null)
        break
      case 'power': {
        const value = watts(view)
        if (value === null) return
        trip.power()
        trainer = 'KICKR connected'
        w = value + ' W'
        forward(0, value)
        clearTimeout(stale)
        stale = setTimeout(() => {
          w = '— W'
          trainer = 'Power signal lost'
          refresh()
        }, 3500)
        break
      }
      case 'ride': {
        const value = controls(view)
        if (!value) return
        bar = 'handlebars connected'
        direction = value.brake
          ? 'Braking'
          : value.left
            ? '← Left'
            : value.right
              ? 'Right →'
              : 'Centered'
        forward(1, value)
        break
      }
    }
    refresh()
  })
}
