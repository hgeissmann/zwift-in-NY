// The extension computes throttle in its isolated world. The game handles movement.
globalThis.NycRide = (() => {
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
  const speedReading = (text, unit) => {
    const raw = String(text).trim().replace(',', '.')
    if (!/^\d{1,3}(?:\.\d+)?$/.test(raw)) return null
    const scale = { mph: 1.609344, 'km/h': 1, kmh: 1 }[String(unit).trim().toLowerCase()]
    const kmh = Number(raw) * scale
    if (!Number.isFinite(kmh) || kmh > 160) return null
    // Keep the native mph value intact, even if the display includes a decimal.
    return { kmh, mph: scale === 1 ? Math.round(kmh / 1.609344) : Number(raw) }
  }

  // Flat-road force model. Speed in m/s, crank power in watts.
  function acceleration(power, velocity, riderKg) {
    const kg = riderKg + 9
    const rolling = 0.0045 * kg * 9.81
    const air = 0.5 * 1.225 * 0.35 * velocity ** 2
    const drive = (0.97 * power) / Math.max(velocity, 1.15)
    return Math.min(1.65, (drive - rolling - air) / kg)
  }

  class Road {
    reset() {
      this.speed = null
      this.last = null
    }
    drive(now, power, measured, settings = {}, braking = false) {
      if (!Number.isFinite(power) || power < 10 || braking) {
        this.reset()
        return 0
      }
      const max = clamp(Number(settings.max) || 250, 100, 600)
      if (settings.mode === 'direct' || !Number.isFinite(measured)) {
        this.reset()
        return clamp(power / max, 0.06, 1)
      }
      const mass = clamp(Number(settings.mass) || 75, 35, 180)
      const actual = measured / 3.6
      if (this.last == null || now - this.last > 650) {
        this.speed = actual
        this.last = now
      }
      const dt = clamp((now - this.last) / 1000, 0, 0.3)
      this.last = now
      // A crash or sharp turn can slow the bike faster than the model predicts.
      // Limit the gap to prevent a speed surge after clearing an obstacle.
      this.speed = Math.min(this.speed, actual + 0.85)
      const accel = acceleration(power, this.speed, mass)
      this.speed = clamp(this.speed + accel * dt, 0, 40 / 3.6)
      const target = 3.6 * this.speed
      const error = target - measured
      // In-game throttle calibration (30% ≈ 21 km/h, 60% ≈ 29 km/h).
      // Allow for the 1 mph increments on the speedometer.
      const correction = Math.sign(error) * Math.max(0, Math.abs(error) - 0.78)
      const cruise = Math.max(0.066, (target - 12) / 28)
      const launch = clamp(accel, 0, 1.65) * 0.126 * clamp((18 - target) / 6, 0, 1)
      const gas = cruise + launch + 0.048 * correction
      // Only the rider applies the brake.
      return gas < 0.055 || error < -3.2 ? 0 : Math.min(1, gas)
    }
  }

  // Weight each power sample by its duration to handle uneven notification intervals.
  class PowerWindow {
    constructor() {
      this.clear()
    }
    clear() {
      this.samples = []
    }
    add(at, w) {
      const points = this.samples
      if (points.length && at - points[points.length - 1].at >= 3000) this.clear()
      this.samples.push({ at, w })
      this.trim(at)
    }
    trim(now) {
      while (this.samples.length > 1 && this.samples[1].at <= now - 3000) this.samples.shift()
    }
    read(now) {
      this.trim(now)
      const points = this.samples
      if (!points.length || now - points[points.length - 1].at >= 3000) return null
      const start = Math.max(points[0].at, now - 3000)
      let total = 0
      for (let i = 0; i < points.length; i++) {
        const end = points[i + 1]?.at ?? now
        total += (end - Math.max(points[i].at, start)) * points[i].w
      }
      return now > start ? Math.round(total / (now - start)) : points[points.length - 1].w
    }
  }
  return { Road, PowerWindow, speedReading, acceleration }
})()
