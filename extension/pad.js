// Expose a page-local virtual gamepad only while receiving rider input.
;(() => {
  const nativePads = navigator.getGamepads.bind(navigator)
  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false }))
  const virtual = {
    id: 'Zwift in NY',
    index: 0,
    mapping: 'standard',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons,
    timestamp: 0,
  }
  let turn = 0,
    brake = 0,
    target = 0,
    current = 0,
    updated = 0,
    last = 0
  const stop = () => {
    target = current = turn = brake = 0
  }
  window.addEventListener('blur', stop)
  document.addEventListener('visibilitychange', stop)
  window.addEventListener('ziny-input', (e) => {
    const d = e.detail
    if (!d || ![d.gas, d.steer, d.brake].every(Number.isFinite) || !document.hasFocus())
      return stop()
    updated = performance.now()
    turn = Math.max(-1, Math.min(1, d.steer))
    brake = Math.max(0, Math.min(1, d.brake))
    if (!target) last = updated
    target = Math.min(1, Math.max(0, d.gas))
    if (!target) current = 0
  })
  navigator.getGamepads = function () {
    const pads = nativePads()
    const now = performance.now()
    if (now - updated > 3000 || document.hidden || !document.hasFocus()) stop()
    if (!target && !turn && !brake) return pads
    virtual.axes[0] = turn
    buttons[6].value = brake
    buttons[6].pressed = buttons[6].touched = brake > 0.05
    // Smooth throttle independently of frame rate. Stop immediately on release.
    current += (target - current) * (1 - Math.exp(-(now - last) / 250))
    last = virtual.timestamp = now
    const trigger = buttons[7]
    trigger.value = current
    trigger.pressed = trigger.touched = current > 0.05
    return [virtual, ...Array.from(pads).filter(Boolean)]
  }
})()
