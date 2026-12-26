import './terrain.js'

// Only a user action in this extension page can enable trainer control.
// Treat game coordinates as untrusted input. Never forward them as commands.
export function setupTrip(port, send) {
  const $ = (id) => document.getElementById(id)
  const button = $('gradeToggle'),
    strength = $('strength'),
    status = $('slopeStatus')
  const from = $('from'),
    to = $('to'),
    minutes = $('minutes'),
    plan = $('startRace'),
    notice = $('raceNotice')
  let available = false,
    state = 'off',
    current = null,
    trouble = '',
    pendingClose = null,
    deadline,
    closed = false
  let stations = [],
    race = false,
    lastPower = -Infinity,
    lastSlope = -Infinity,
    powerExpiry
  const freshPower = () => performance.now() - lastPower < 2100
  function power() {
    const stale = !freshPower()
    lastPower = performance.now()
    if (stale && available) show()
    clearTimeout(powerExpiry)
    powerExpiry = setTimeout(() => {
      if (!closed && available && !active()) show()
    }, 2150)
  }
  const active = () => ['starting', 'on', 'stopping'].includes(state)
  const relay = (data) => {
    if (!closed) port.postMessage(data)
  }
  function show() {
    const warn = !!trouble
    const signed = current == null ? '…' : (current > 0 ? '+' : '') + current.toFixed(2) + '%'
    const label = warn
      ? 'Check trainer'
      : state === 'on'
        ? 'KICKR ' + signed
        : state === 'starting'
          ? 'Starting…'
          : state === 'stopping'
            ? 'Resetting…'
            : 'Grade off'
    button.disabled =
      closed ||
      (!active() && (!available || !freshPower())) ||
      state === 'stopping' ||
      !!pendingClose
    button.textContent = active() ? 'Stop grade' : 'Enable grade'
    strength.disabled = active() || closed
    $('slopeSummary').textContent = state === 'off' && !warn ? 'Off' : label
    status.dataset.warning = String(warn)
    status.textContent =
      trouble ||
      (active()
        ? label + ' · Grade changes as you pedal in the game.'
        : available
          ? freshPower()
            ? 'Grade off · Your KICKR supports grade simulation.'
            : 'Grade off · Waiting for power. Pedal for a moment.'
          : 'Connect your KICKR using the Mac bridge.')
    if (warn) $('gradeSettings').open = true
    relay({ kind: 'resistance', label, armed: active(), warning: trouble })
  }
  function finish(stateMessage, failed = false) {
    clearTimeout(deadline)
    state = 'off'
    current = null
    trouble = stateMessage
    if (failed) available = false
    const cb = pendingClose
    pendingClose = null
    show()
    cb?.()
  }
  function stop() {
    if (!active() || state === 'stopping') return
    clearTimeout(deadline)
    state = 'stopping'
    show()
    deadline = setTimeout(
      () => finish('Flat grade not confirmed. Stop pedaling and check the KICKR.', true),
      5100,
    )
    send({ op: 'stop' })
  }
  button.onclick = (e) => {
    if (!e.isTrusted || closed) return
    if (active()) return stop()
    if (!available || !freshPower()) return
    trouble = ''
    state = 'starting'
    current = null
    show()
    deadline = setTimeout(() => {
      if (state === 'starting') stop()
    }, 3000)
    send({ op: 'enable' })
  }
  function event(type, data) {
    switch (type) {
      case 'ftmsReady':
        available = true
        if (!active()) trouble = ''
        show()
        break
      case 'ftmsActive':
        if (state === 'starting') {
          clearTimeout(deadline)
          state = 'on'
          show()
        }
        break
      case 'ftmsGrade':
        if (active() && data.length >= 2) {
          current = new DataView(Uint8Array.from(data).buffer).getInt16(0, true) / 100
          show()
        }
        break
      case 'ftmsIdle':
        finish('')
        break
      case 'ftmsMissing':
        available = false
        if (active()) finish('Flat grade not confirmed. Stop pedaling and check the KICKR.', true)
        else {
          trouble = trouble || 'Grade control unavailable. Reconnect the KICKR.'
          show()
        }
        break
      case 'ftmsError':
        finish(
          data[0] === 1
            ? 'Flat grade not confirmed. Stop pedaling and check the KICKR.'
            : data[0] === 2
              ? 'Flat grade confirmed. Trainer reset failed. Disconnect the KICKR.'
              : 'Trainer control stopped or was refused. Close other cycling apps and reconnect the KICKR.',
          true,
        )
        break
    }
  }
  function lost() {
    available = false
    lastPower = -Infinity
    clearTimeout(powerExpiry)
    if (active())
      finish('Connection lost. Flat grade not confirmed. Stop pedaling and check the KICKR.', true)
    else show()
  }
  function close(cb) {
    closed = true
    clearInterval(timer)
    clearTimeout(powerExpiry)
    plan.disabled = true
    disconnect(cb)
  }
  function disconnect(cb) {
    if (!active()) return cb()
    pendingClose = cb
    stop()
  }
  function selectStations(list) {
    if (stations.length || !Array.isArray(list)) return
    stations = list
      .slice(0, 1500)
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
    for (const [id, s] of stations.entries()) {
      from.add(new Option(s.name, String(id)))
      to.add(new Option(s.name, String(id)))
    }
    const suggested = stations.findIndex((s) =>
      /Broadway.*(4[0-9]|5[0-2]) St|W 4[0-9] St.*(Broadway|7 Ave)/i.test(s.name),
    )
    if (suggested >= 0) to.value = String(suggested)
    describe()
  }
  function describe() {
    const a = stations[Number(from.value)],
      b = stations[Number(to.value)]
    const distance = from.value === '' ? null : Math.hypot(a.x - b.x, a.z - b.z)
    const valid =
      minutes.checkValidity() && minutes.value !== '' && (distance === null || distance >= 80)
    plan.disabled = closed || !stations.length || (!race && !valid)
    if (race) return
    notice.textContent = !stations.length
      ? 'Waiting for stations from the game…'
      : !valid
        ? 'Choose 1 to 120 minutes and stations at least 80 m apart.'
        : distance === null
          ? 'The timer starts when you return to your bike in the game.'
          : (distance / 1000).toFixed(2) + ' km in a straight line. Ride to A to start.'
  }
  for (const field of [from, to, minutes])
    field.oninput = () => {
      if (stations.length) describe()
    }
  plan.onclick = () => {
    if (closed || plan.disabled) return
    race = !race
    relay({
      kind: 'race',
      value: race
        ? {
            from: from.value === '' ? null : stations[Number(from.value)],
            to: stations[Number(to.value)],
            minutes: minutes.valueAsNumber,
          }
        : null,
    })
    for (const f of [from, to, minutes]) f.disabled = race
    plan.textContent = race ? 'Clear challenge' : 'Set challenge'
    $('raceSummary').textContent = race ? 'Goal · ' + minutes.value + ' min' : 'Set a goal'
    if (race) notice.textContent = 'Return to the game and follow the arrow.'
    else describe()
  }
  // Chrome can throttle data from the background game tab.
  // Request flat terrain while the rider is setting up.
  function keepFlat() {
    if (
      !closed &&
      (state === 'starting' || state === 'on') &&
      document.hasFocus() &&
      performance.now() - lastSlope > 550
    )
      send({ op: 'flat' })
  }
  const timer = setInterval(keepFlat, 550)
  window.addEventListener('focus', () => {
    if (!closed && (state === 'starting' || state === 'on')) send({ op: 'flat' })
  })
  port.onMessage.addListener((msg) => {
    if (closed) return
    if (msg.kind === 'stations') selectStations(msg.list)
    if (msg.kind === 'stopSlope') stop()
    if (msg.kind === 'slope' && (state === 'on' || state === 'starting')) {
      lastSlope = performance.now()
      const age = Date.now() - msg.at
      const value = globalThis.NycTerrain.trainerGrade(msg.value, Number(strength.value))
      send(
        value !== null && freshPower() && age >= 0 && age < 850
          ? { op: 'grade', value }
          : { op: 'flat' },
      )
    }
  })
  return { event, lost, close, disconnect, power }
}
