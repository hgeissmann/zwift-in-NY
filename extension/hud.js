;(() => {
  const { Road, PowerWindow, speedReading } = globalThis.NycRide
  const road = new Road()
  const average = new PowerWindow()
  const host = document.createElement('div')
  host.id = 'zwift-in-ny'
  host.lang = 'en'
  host.style.cssText =
    'all:initial;position:fixed;left:0;right:0;margin-inline:auto;width:max-content;top:max(14px,env(safe-area-inset-top));z-index:2147483647'
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
    *{box-sizing:border-box}
    [hidden]{display:none!important}
    section{--lime:#c0fa86;--glass:rgba(9,24,24,.75);color:white;white-space:nowrap;
      font:600 13px/1.3 system-ui;font-variant-numeric:tabular-nums}
    button{font:inherit;cursor:pointer;background:var(--lime);color:#14251e;border:0;border-radius:22px;padding:8px 14px}
    button:hover{filter:brightness(.91)}
    button:focus-visible{outline:2px solid white;outline-offset:2px}
    b{color:var(--lime)}.brand{letter-spacing:.6px;padding-right:4px}
    section:not(.live){display:flex;align-items:center;gap:12px;padding:6px 7px 6px 16px;
      border-radius:28px;background:#0d1d1cf5;box-shadow:0 3px 14px #0003}
    section:not(.live) aside{display:contents}
    section:not(.live) #metrics,section:not(.live) #connect svg{display:none}
    #test{background:#304542;color:white}
    .live .brand,.live:not(.demo) #test,.demo #connect{display:none}
    .live{width:min(450px,calc(100vw - 20px))}
    #metrics,#challenge,.live aside{background:var(--glass);backdrop-filter:blur(7px);
      box-shadow:inset 0 0 0 1px #ffffff30,0 3px 12px #0002;text-shadow:0 1px 3px #0004}
    #metrics{border-radius:17px;padding:11px 0 9px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr))}
    .live.shifting{width:min(514px,calc(100vw - 20px))}
    .live.shifting #metrics{grid-template-columns:repeat(3,minmax(0,1fr)) minmax(0,.82fr)}
    .metric.gear .value{color:var(--lime)}
    #gearLimit{font-size:12px;color:#e3efea;font-weight:580}
    .metric{text-align:center;display:grid;grid-template-rows:16px 45px 17px;align-items:center;
      justify-items:center;position:relative}
    .metric+.metric::before{content:'';position:absolute;left:0;top:3px;bottom:4px;width:1px;background:#ffffff42}
    .metric.power{color:var(--lime)}
    .metric small{display:flex;align-items:center;gap:5px;font-size:10px;font-weight:730;
      letter-spacing:1.35px;text-transform:uppercase;line-height:15px}
    .metric svg{width:15px;height:15px}
    .metric .value{display:flex;align-items:baseline;gap:5px;line-height:1}
    .value output{font:750 clamp(28px,8.5vw,41px)/1 system-ui;letter-spacing:-.045em;font-variant-numeric:tabular-nums}
    .value strong{font-size:15px;letter-spacing:-.25px}
    .secondary-speed,#mode{font-size:13px;font-weight:580;line-height:16px;color:#e3efea}
    .secondary-speed output{font:inherit}
    #slopeUnit{margin-left:-2px}
    #challenge{display:flex;align-items:center;gap:12px;border-radius:12px;margin:6px auto 0;padding:9px 16px;
      color:#eff8f5;font-weight:650;font-size:14px}
    #challenge[data-guided] :is(#range, #compass){display:none}
    #challenge time{font-weight:750;font-size:22px;line-height:1;color:var(--lime)}
    #challenge[data-state="invalid"] time,#challenge[data-state="lost"] time{color:#ffc984}
    #goal{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
    #compass{width:22px;height:22px;flex:none;color:var(--lime)}
    #range{color:#e2eee9;white-space:nowrap}
    .live aside{position:fixed;right:max(15px,env(safe-area-inset-right));top:max(14px,env(safe-area-inset-top));
      border-radius:14px;display:grid;grid-template-columns:1fr auto;align-items:center;gap:5px;padding:5px;width:140px}
    .live aside button{display:grid;place-items:center;color:#fff;background:#ffffff1a;border-radius:9px;
      min-height:32px;padding:5px 8px;font-size:12px}
    .live aside button:hover{background:#ffffff35}
    .live #connect svg{width:17px;height:17px}
    .live #connect span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
    #status{font-size:12px;text-align:center}
    #status::before{content:'';display:inline-block;width:7px;height:7px;border-radius:100%;
      margin-right:6px;background:var(--dot,#c0fa86);vertical-align:1px}
    .live #stopGrade{grid-column:1/-1;color:#ffddaa;background:#452b1bb3}
    .live #stopGrade:hover{background:#734831}
    #warning{margin:6px auto 0;padding:9px 16px;font:650 14px/1.35 system-ui;color:#452507;
      background:#ffd196;border-radius:12px;max-width:min(450px,90vw)}
    @media(max-width:855px){
      .live aside{position:static;display:flex;width:fit-content;margin:6px 0 0 auto;padding-left:14px;gap:12px}
    }
    @media(max-width:500px),(max-height:520px){
      #metrics{padding:7px 0;border-radius:14px}
      .metric{grid-template-rows:14px 36px 15px}
      .value output{font-size:clamp(23px,7vw,32px)}
      .metric small{font-size:9px;letter-spacing:.7px;gap:3px}
      .metric .value{gap:3px}.value strong{font-size:12px}
      .metric svg{width:13px;height:13px}
      .secondary-speed,#mode{font-size:11px}
      #challenge{font-size:12px;gap:6px;padding:8px 10px}
      #challenge time{font-size:18px}
      section:not(.live){font-size:12px;gap:6px}
    }
    @media(prefers-reduced-transparency:reduce){section{--glass:#0d1d1c}}
  </style>
  <section>
    <span class="brand">ZWIFT <b>IN NY</b></span>
    <div id="metrics">
    <div class="metric power" hidden>
      <small><svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M14 1 3 14h7l-1 9L21 9h-8z"/></svg>Power</small>
      <div class="value"><output data-id="power" aria-label="Power in watts">—</output><strong>W</strong></div>
      <span id="mode"></span>
    </div>
    <div class="metric speed" hidden>
      <small><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round"><path d="M3 19a10 10 0 1 1 18 0M12 15l6-8"/><circle cx="12" cy="15" r="1.5"/></svg>Speed</small>
      <div class="value"><output data-id="speed" aria-label="In-game speed in kilometers per hour">—</output><strong>km/h</strong></div>
      <div class="secondary-speed"><output data-id="mph" aria-label="In-game speed in miles per hour">—</output> mph</div>
    </div>
    <div class="metric hill" hidden>
      <small><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M2 19h20V5L2 19Z"/></svg>Grade</small>
      <div class="value"><output id="slope" aria-label="Road grade in percent">—</output><strong id="slopeUnit" hidden>%</strong></div>
    </div>
    <div class="metric gear" hidden title="Virtual gear · + harder, − easier">
      <small><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.5 2.5m11 11L20 20M4 20l2.5-2.5m11-11L20 4"/></svg>Gear</small>
      <div class="value"><output id="gear" aria-label="Virtual gear"></output></div>
      <span id="gearLimit">of 24</span>
    </div>
    </div>
  <div id="challenge" hidden>
    <svg id="compass" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1 22 22 12 17 2 22z"/></svg>
    <span id="goal"></span><span id="range"></span><time></time>
  </div>
  <aside aria-label="Ride controls">
    <span id="status" role="status" hidden></span>
    <button id="connect"><span>Connect</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v10M6.5 5.7a9 9 0 1 0 11 0"/></svg></button>
    <button id="test">Test 6 s</button>
    <button id="stopGrade" hidden title="Turn off grade simulation">Stop grade</button>
  </aside>
  </section>
  <div id="warning" role="alert" hidden></div>`
  document.documentElement.append(host)
  for (const name of ['pointerdown', 'pointerup', 'click'])
    host.addEventListener(name, (e) => e.stopPropagation())
  const $ = (s) => root.querySelector(s)
  const panel = $('section'),
    connect = $('#connect'),
    test = $('#test'),
    status = $('#status')
  const watts = $('.power output'),
    speed = $('[data-id=speed]'),
    imperial = $('[data-id=mph]'),
    mode = $('#mode')
  const text = (node, value) => {
    if (node.textContent !== String(value)) node.textContent = String(value)
  }
  let port,
    demo,
    samples = [],
    settings = {},
    display,
    clock,
    lostPower = false
  const race = new globalThis.NycChallenge()
  let gps
  const terrain = globalThis.NycTerrain
  const slope = new terrain.Slope()
  let latest = null,
    received = -Infinity,
    grade = null,
    lastSent = -Infinity,
    sentStations = false
  const roadSlope = $('#slope'),
    slopeUnit = $('#slopeUnit'),
    emergency = $('#stopGrade')
  const challenge = $('#challenge'),
    goal = $('#goal'),
    range = $('#range'),
    compass = $('#compass'),
    time = $('time')
  const displayGrade = (value) => (value === null ? '—' : (value > 0 ? '+' : '') + value.toFixed(1))
  const warning = $('#warning')
  const gearMetric = $('.gear')
  let gear = null,
    armed = false
  function displayGear(value) {
    gear = Number.isInteger(value) && value >= 1 && value <= 24 ? value : null
    panel.classList.toggle('shifting', gear !== null)
    gearMetric.hidden = gear === null
    text($('#gear'), gear ?? '')
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !e.isTrusted ||
        !port ||
        gear === null ||
        !armed ||
        waiting ||
        e.repeat ||
        e.isComposing ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        !document.hasFocus() ||
        document.hidden ||
        !latest?.riding ||
        latest.paused ||
        performance.now() - received >= 800 ||
        e
          .composedPath()
          .some((node) => node.isContentEditable || node.matches?.('input,textarea,select'))
      )
        return
      const delta =
        e.key === '+' || e.key === '=' || e.code === 'NumpadAdd'
          ? 1
          : e.key === '-' || e.key === '−' || e.code === 'NumpadSubtract'
            ? -1
            : 0
      if (!delta) return
      e.preventDefault()
      e.stopPropagation()
      postToSetup({ kind: 'shift', delta })
    },
    true,
  )
  let waiting = false,
    gradeOffUntil = 0
  function warn(message) {
    warning.hidden = !message
    text(warning, message || '')
  }
  function syncSession(on) {
    waiting = false
    armed = false
    displayGear(null)
    if (on) warn('')
    latest = null
    grade = null
    slope.reset()
    race.clear()
    gps?.follow(null)
    received = -Infinity
    lastSent = -Infinity
    sentStations = false
    challenge.hidden = true
    emergency.hidden = true
    gradeOffUntil = 0
    window.dispatchEvent(new CustomEvent('ziny-trip', { detail: on }))
  }
  window.addEventListener('ziny-stops', (event) => {
    if (!port || sentStations) return
    const list = terrain.stations(event.detail)
    if (list.length) {
      sentStations = true
      postToSetup({ kind: 'stations', list })
    }
  })
  window.addEventListener('ziny-state', (event) => {
    if (!port) return
    const point = terrain.extract(event.detail)
    received = performance.now()
    latest = point
    grade = slope.update(document.hasFocus() && !document.hidden ? point : null, received)
  })
  function updateTrip(now, active, power, brake) {
    const point = now - received < 800 ? latest : null
    const valid = point && point.riding && !point.paused && !point.airborne
    const hill = valid ? grade : null
    text(roadSlope, displayGrade(hill))
    slopeUnit.hidden = hill === null
    if (port && now - lastSent >= 300) {
      lastSent = now
      const canMove = active && valid && brake === 0 && power >= 10 && point.speed >= 1.2
      postToSetup({ kind: 'slope', value: canMove ? hill : null, at: Date.now() })
    }
    const progress = race.update(active ? point : null, now)
    const route = race.route
    gps?.follow(route ? (route.start === null && route.from) || route.to : null)
    challenge.toggleAttribute('data-guided', !!gps?.guiding())
    challenge.hidden = !progress
    if (!progress) return
    challenge.dataset.state = progress.state
    text(goal, progress.label)
    text(range, progress.distance)
    text(time, progress.timer)
    compass.toggleAttribute('hidden', !Number.isFinite(progress.angle))
    if (Number.isFinite(progress.angle))
      compass.style.transform = 'rotate(' + progress.angle + 'deg)'
  }
  emergency.onclick = (event) => {
    if (event.isTrusted) postToSetup({ kind: 'stopSlope' })
  }
  let counter
  // Keep the original speed available for sampling while hiding the duplicate mph display.
  const unitsStyle = document.createElement('style')
  unitsStyle.textContent = '.pace[data-ziny-metric]{visibility:hidden!important}'
  document.head.append(unitsStyle)
  // Mirror the game counter on the same DOM update, independent of the control loop.
  const speedObserver = new MutationObserver(() => {
    if (port || demo) gameSpeed()
  })
  function gameSpeed() {
    if (!counter?.isConnected) {
      speedObserver.disconnect()
      counter = document.querySelector('.pace > b')?.parentElement
      if (counter)
        speedObserver.observe(counter, { childList: true, characterData: true, subtree: true })
    }
    if (!counter) {
      text(speed, '—')
      text(imperial, '—')
      return null
    }
    const unit = counter.querySelector('span')?.textContent
    const value = speedReading(counter.querySelector('b')?.textContent, unit)
    text(speed, value ? Math.round(value.kmh) : '—')
    text(imperial, value?.mph ?? '—')
    counter.toggleAttribute(
      'data-ziny-metric',
      value !== null && unit?.trim().toLowerCase() === 'mph',
    )
    return value?.kmh ?? null
  }
  function emit(gas = 0, steer = 0, brake = 0) {
    window.dispatchEvent(new CustomEvent('ziny-input', { detail: { gas, steer, brake } }))
  }
  function reset() {
    road.reset()
    average.clear()
    samples = []
    emit()
  }
  function connectionLabel(label) {
    text(connect.querySelector('span'), label)
    connect.title = label
  }
  function layout() {
    const live = !!(port || demo)
    panel.classList.toggle('live', live)
    panel.classList.toggle('demo', !!demo)
    for (const node of root.querySelectorAll('.metric:not(.gear)')) node.hidden = !live
    gearMetric.hidden = !live || gear === null
    status.hidden = !live
    connectionLabel(port ? 'Disconnect' : 'Connect')
    text(test, demo ? 'Stop' : 'Test 6 s')
    clearInterval(clock)
    if (!live) {
      counter?.removeAttribute('data-ziny-metric')
      speedObserver.disconnect()
      counter = null
    }
    if (live) {
      tick()
      if (!expired) clock = setInterval(tick, 100)
    }
  }
  function tick() {
    if (!checkContext()) return
    const now = performance.now()
    const active = !waiting && document.hasFocus() && !document.hidden
    if (demo) {
      const t = now - demo.start
      if (!active || t >= 6000) return finishDemo()
      samples[0] = { at: now, value: t < 3000 ? 75 : 200 }
    }
    const kmh = gameSpeed()
    const sample = samples[0]
    const power = active && sample && now - sample.at < 3000 ? sample.value : null
    let steer = 0,
      brake = 0
    if (active)
      for (const pad of samples.slice(1)) {
        if (!pad || now - pad.at >= 1400) continue
        const v = pad.split && now - pad.at >= pad.split.keepMs ? pad.split.fresh : pad.value
        steer += v.right - v.left
        brake = Math.max(brake, v.brake)
      }
    updateTrip(now, active, power, brake)
    if (!port && !demo) return
    const gas = road.drive(now, power, kmh, settings, brake > 0)
    emit(gas, steer, brake)
    const smoothed = settings.smooth && !demo
    text(mode, smoothed ? '3 s avg' : '')
    const shown = power === null ? null : smoothed ? average.read(now) : power
    text(watts, shown ?? '—')
    let label = 'Live'
    if (!active) label = 'Paused'
    else if (demo) label = 'Test'
    else if (power === null) label = sample || lostPower ? 'Signal lost' : 'Waiting'
    else if (now < gradeOffUntil) label = 'Grade off'
    else if (brake) label = 'Braking'
    else if (steer) label = steer < 0 ? '← Left' : 'Right →'
    else if (kmh === null) label = 'No speed'
    else if (power < 10) label = kmh > 0 ? 'Coasting' : 'Stopped'
    if (display !== label) {
      text(status, label)
      status.style.setProperty(
        '--dot',
        !active || power === null || brake || kmh === null ? '#ffc77a' : '#c0fa86',
      )
      display = label
    }
  }
  function finishDemo() {
    demo = null
    reset()
    layout()
  }
  // Chrome can leave an old content script in a tab after an extension update.
  // Stop local input immediately. Only the rider may choose to reload the game.
  let expired = false
  function requireReload() {
    if (expired) return false
    expired = true
    gps?.dispose()
    const uncertain = armed
    const priorWarning = warning.hidden ? '' : warning.textContent
    disconnect(false)
    test.hidden = true
    connectionLabel('Reload game')
    warn(
      uncertain
        ? 'Connection lost. Flat grade not confirmed. Stop pedaling and check the KICKR.'
        : priorWarning || 'Chrome reloaded the extension. Reload the game to reconnect.',
    )
    return false
  }
  function checkContext() {
    if (expired) return false
    try {
      if (chrome.runtime?.id) return true
    } catch {
      // The runtime itself is no longer available.
    }
    return requireReload()
  }
  function postToSetup(message) {
    if (!port || !checkContext()) return
    try {
      port.postMessage(message)
    } catch (error) {
      if (!checkContext()) return
      if (!/disconnected port|port closed/i.test(error.message)) throw error
      lostSetup(port)
    }
  }
  function lostSetup(previous) {
    if (port !== previous || !checkContext()) return
    if (armed) warn('Connection lost. Flat grade not confirmed. Stop pedaling and check the KICKR.')
    disconnect(false)
  }
  async function openSetup() {
    if (!checkContext()) return
    try {
      await chrome.runtime.sendMessage('open')
    } catch (error) {
      if (!checkContext()) return
      if (!/context invalidated|receiving end does not exist/i.test(error.message)) throw error
      requireReload()
    }
  }
  window.addEventListener('focus', checkContext)
  function disconnect(closePort = true) {
    syncSession(false)
    const old = port
    port = null
    if (old && closePort) {
      try {
        old.disconnect()
      } catch (error) {
        if (!checkContext()) return
        if (!/disconnected port|port closed/i.test(error.message)) throw error
      }
    }
    settings = {}
    lostPower = false
    finishDemo()
  }
  connect.onclick = (event) => {
    if (!event.isTrusted || waiting) return
    if (expired) return location.reload()
    if (!checkContext()) return
    if (port && armed) {
      waiting = true
      reset()
      connectionLabel('Stopping…')
      return postToSetup({ kind: 'stopSlope' })
    }
    if (port) {
      warn('')
      return disconnect()
    }
    finishDemo()
    void openSetup()
  }
  test.onclick = (event) => {
    if (!event.isTrusted || port || !checkContext()) return
    if (demo) return finishDemo()
    demo = { start: performance.now() }
    layout()
  }
  chrome.runtime.onConnect.addListener((p) => {
    if (!checkContext() || p.name !== 'kickr' || p.sender.id !== chrome.runtime.id) return
    disconnect()
    port = p
    syncSession(true)
    layout()
    p.onDisconnect.addListener(() => lostSetup(p))
    p.onMessage.addListener(({ index, value, ...options }) => {
      if (port !== p || !checkContext()) return
      if (options.kind === 'race') {
        if (value) race.plan(value)
        else race.clear()
        return
      }
      if (options.kind === 'gear') {
        displayGear(value)
        return
      }
      if (options.kind === 'resistance') {
        warn(options.warning)
        if (armed && !options.armed && !options.warning) gradeOffUntil = performance.now() + 2400
        if (options.armed) gradeOffUntil = 0
        armed = options.armed === true
        emergency.hidden = !armed
        if (!armed) displayGear(null)
        if (waiting && !options.armed) {
          if (!options.warning) return disconnect()
          waiting = false
          connectionLabel('Disconnect')
        }
        return
      }
      if (![0, 1, 2].includes(index)) return
      if (index === 0) lostPower = value === null
      if (!document.hasFocus() || document.hidden) return
      if (index === 0) {
        settings = options
        if (Number.isFinite(value)) average.add(performance.now(), value)
        else average.clear()
      }
      samples[index] =
        value === null ? null : { value, at: performance.now(), split: options.split }
      tick()
    })
  })
  function pause() {
    if (port) {
      postToSetup({ kind: 'slope', value: null, at: Date.now() })
      slope.reset()
      grade = null
      latest = null
    }
    if (demo) return finishDemo()
    reset()
    if (port) tick()
  }
  window.addEventListener('blur', pause)
  document.addEventListener('visibilitychange', pause)
  gps = globalThis.NycGps(root, checkContext)
})()
