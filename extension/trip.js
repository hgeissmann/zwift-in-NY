import { VirtualGears } from './gears.js'

// Only a user action in this extension page can enable trainer control.
// Treat game coordinates as untrusted input. Never forward them as commands.
export function setupTrip(port, send) {
  const $ = (id) => document.getElementById(id)
  const button = $('gradeToggle'),
    strength = $('strength'),
    status = $('slopeStatus')
  const virtual = $('virtualGears'),
    gearUp = $('gearUp'),
    gearDown = $('gearDown'),
    gears = new VirtualGears()
  virtual.checked = false
  let requested = false,
    pedaling = false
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
  function power(watts) {
    if (closed) return
    if (!Number.isFinite(watts) || watts < 0) {
      pedaling = false
      lastPower = -Infinity
      if (state === 'on') send({ op: 'flat' })
      show()
      return
    }
    pedaling = watts >= 10
    const stale = !freshPower()
    lastPower = performance.now()
    if (stale && available) show()
    clearTimeout(powerExpiry)
    powerExpiry = setTimeout(() => {
      if (!closed && available) show()
    }, 2150)
  }
  const active = () => ['starting', 'on', 'stopping'].includes(state)
  const relay = (data) => {
    if (!closed) port.postMessage(data)
  }
  function showGear() {
    const value = gears.value
    const disabled = closed || state !== 'on' || value === null || !freshPower()
    gearUp.disabled = disabled || value === 24
    gearDown.disabled = disabled || value === 1
    $('shiftControls').hidden = value === null
    $('gearValue').textContent = value === null ? 'Off' : 'Gear ' + value + ' / 24'
    if (value !== null)
      $('gradeSummary').textContent =
        'Gear ' + value + ' · ' + Number(strength.value) * 100 + '% share'
  }
  function publishGear() {
    showGear()
    relay({ kind: 'gear', value: gears.value })
  }
  function shift(delta) {
    if (closed || state !== 'on' || !freshPower()) return
    if (gears.shift(delta, performance.now())) publishGear()
  }
  gearDown.onclick = (e) => {
    if (e.isTrusted) shift(-1)
  }
  gearUp.onclick = (e) => {
    if (e.isTrusted) shift(1)
  }
  function resetGears() {
    requested = false
    virtual.checked = false
    if (strength.value === '0') strength.value = '0.5'
    if (gears.value === null) return
    gears.reset()
    publishGear()
  }
  function validMode() {
    return (
      ['1', '0.5', '0.25'].includes(strength.value) || (strength.value === '0' && virtual.checked)
    )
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
    button.hidden = active()
    button.disabled =
      closed || active() || !available || !freshPower() || !validMode() || !!pendingClose
    strength.disabled = virtual.disabled = active() || closed
    if (active() || warn) $('gradeOff').hidden = true
    $('activeGrade').hidden = !active()
    const setupLabel = state === 'on' && current === null ? 'Grade on' : label
    $('activeLabel').textContent = setupLabel
    $('stopGrade').disabled = !active() || state === 'stopping' || closed
    $('stopGrade').textContent = state === 'stopping' ? 'Resetting…' : 'Stop grade'
    const alert = $('safetyNotice')
    alert.hidden = !warn
    if (alert.textContent !== trouble) alert.textContent = trouble
    $('gradeSummary').dataset.armed = String(active() || warn)
    $('gradeSummary').textContent =
      state === 'on'
        ? Number(strength.value) * 100 + '% grade share'
        : state === 'off' && !warn
          ? 'Off'
          : label
    showGear()
    $('slopeSummary').textContent = setupLabel
    $('hillExample').textContent =
      strength.value === '0'
        ? 'Only gear changes affect resistance.'
        : 'A 2% hill adds ' + Number(strength.value) * 2 + '% on the trainer.'
    status.dataset.warning = String(warn)
    let guidance = 'Connect your KICKR using the Mac bridge.'
    if (trouble) guidance = trouble
    else if (closed) guidance = 'Reconnect from the game to start a new session.'
    else if (state === 'on')
      guidance = freshPower()
        ? 'Return to the game to feel the resistance. Stop grade before changing settings.'
        : 'Waiting for fresh power. Check the KICKR.'
    else if (active()) guidance = 'Waiting for the KICKR to confirm.'
    else if (!validMode()) guidance = 'Select virtual gears to use 0% road grade.'
    else if (available)
      guidance = freshPower() ? 'Your KICKR is ready.' : 'Waiting for power. Pedal for a moment.'
    if (status.textContent !== guidance) status.textContent = guidance
    relay({ kind: 'resistance', label, armed: active(), warning: trouble })
  }
  virtual.onchange = strength.onchange = show
  showGear()
  function finish(stateMessage, failed = false) {
    clearTimeout(deadline)
    state = 'off'
    resetGears()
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
    resetGears()
    show()
    deadline = setTimeout(
      () => finish('Flat grade not confirmed. Stop pedaling and check the KICKR.', true),
      5100,
    )
    send({ op: 'stop' })
  }
  // A persistent stop control is available outside the resistance panel.
  // Never reuse the toggle here. A late click must not start resistance.
  $('stopGrade').onclick = (event) => {
    if (event.isTrusted && !closed) stop()
  }
  button.onclick = (e) => {
    if (!e.isTrusted || closed || active()) return
    if (!available || !freshPower() || !validMode()) return
    requested = virtual.checked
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
          gears.reset(requested)
          publishGear()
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
        if (active()) $('gradeOff').hidden = false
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
    $('raceSummary').textContent = 'Session ended'
    notice.textContent = 'Reconnect from the game to set a challenge.'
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
    $('raceSummary').textContent = race ? 'Goal · ' + minutes.value + ' min' : 'Free ride'
    if (race) notice.textContent = 'Return to the game and follow the GPS.'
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
    if (msg.kind === 'shift') shift(msg.delta)
    if (msg.kind === 'slope' && (state === 'on' || state === 'starting')) {
      lastSlope = performance.now()
      const age = Number.isFinite(msg.at) ? Date.now() - msg.at : Infinity
      const value = validMode() ? gears.grade(msg.value, Number(strength.value)) : null
      send(
        state === 'on' &&
          !document.hasFocus() &&
          pedaling &&
          value !== null &&
          freshPower() &&
          age >= 0 &&
          age < 850
          ? { op: 'grade', value }
          : { op: 'flat' },
      )
    }
  })
  return { event, lost, close, disconnect, power, shift }
}
