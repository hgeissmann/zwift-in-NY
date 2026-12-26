;(() => {
  const RADIUS = 25
  const MIN_TRIP = 80
  const positioned = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)
  const meters = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const distance = (m) => (m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1) + ' km')
  const pad = (n) => String(n).padStart(2, '0')
  function clock(seconds) {
    return pad(Math.floor(seconds / 60)) + ':' + pad(seconds % 60)
  }

  function bearing(p, target) {
    if (!Number.isFinite(p?.yaw) || meters(p, target) === 0) return null
    const a = Math.atan2(target.x - p.x, p.z - target.z) - p.yaw
    return (Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI
  }

  globalThis.NycChallenge = class {
    clear() {
      this.route = null
      this.result = null
    }

    plan({ from = null, to, minutes = 20 }) {
      this.clear()
      if (!positioned(to) || (from !== null && !positioned(from)))
        return this.finish('invalid', 'Unknown station')
      if (!Number.isFinite(minutes) || minutes <= 0)
        return this.finish('invalid', 'Invalid time limit')
      if (from && meters(from, to) < MIN_TRIP) return this.finish('invalid', 'Route too short')
      this.route = { from, to, limit: minutes * 60000, start: null, last: null }
    }

    finish(state, label, elapsed = 0, remaining = null) {
      this.route = null
      this.result = {
        state,
        label,
        angle: null,
        timer: clock(Math.floor(elapsed / 1000)),
        distance: remaining === null ? '—' : distance(remaining),
      }
      return this.result
    }

    update(point, nowMs) {
      const r = this.route
      if (!r) return this.result ?? null
      const p = positioned(point) ? point : null
      const tracking = p?.riding && !p.paused && Number.isFinite(p.speed)
      const onBike = tracking && !p.airborne
      const moving = onBike && p.speed > 0.1
      if (r.start === null && onBike) {
        if (!r.from && meters(p, r.to) < MIN_TRIP) return this.finish('invalid', 'Route too short')
        if (!r.from || (moving && meters(p, r.from) < RADIUS)) r.start = nowMs
      }

      const waiting = r.start === null
      const target = waiting && r.from ? r.from : r.to
      const remaining = p ? meters(p, target) : null
      const elapsed = waiting ? 0 : Math.max(0, nowMs - r.start)
      if (!waiting) {
        if (elapsed >= r.limit) return this.finish('lost', 'Time’s up', r.limit, remaining)
        if (!tracking) {
          // Ignore the map camera. When the ride resumes, measure displacement
          // from the last known bike position.
          r.interrupted = true
        } else {
          if (r.last) {
            // The game tops out around 11 m/s on flat roads. Allow for frame drops
            // but cap the distance a rider can cover between samples.
            const dt = Math.max(0, (nowMs - r.last.at) / 1000)
            const maxStep = 12 + 25 * Math.min(dt, r.interrupted ? 0.5 : 2)
            if (meters(p, r.last) > maxStep)
              return this.finish('invalid', 'Position jump detected', elapsed)
          }
          r.last = { x: p.x, z: p.z, at: nowMs }
          r.interrupted = false
          if (moving && remaining < RADIUS)
            return this.finish('won', 'Challenge complete', elapsed, remaining)
        }
      }

      return {
        label: (waiting && r.from ? 'A · ' : 'B · ') + target.name,
        timer: clock(Math.ceil((r.limit - elapsed) / 1000)),
        distance: remaining === null ? '—' : distance(remaining),
        angle: bearing(p, target),
        state: waiting ? 'waiting' : 'riding',
      }
    }
  }
})()
