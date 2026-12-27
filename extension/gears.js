import './terrain.js'

// Sequential resistance steps, not a multiplier on power or speed.
// A selected gear takes effect only on the next valid terrain sample.
export class VirtualGears {
  value = null
  lastChange = -Infinity

  reset(enabled = false) {
    this.value = enabled ? 12 : null
    this.lastChange = -Infinity
  }

  shift(delta, now) {
    if (
      this.value === null ||
      (delta !== 1 && delta !== -1) ||
      !Number.isFinite(now) ||
      now - this.lastChange < 180
    )
      return false
    const next = this.value + delta
    if (next < 1 || next > 24) return false
    this.value = next
    this.lastChange = now
    return true
  }

  grade(raw, strength) {
    // Even in gears-only mode, never apply resistance without validated telemetry.
    const flat = strength === 0 && this.value !== null
    const base = globalThis.NycTerrain.trainerGrade(raw, flat ? 1 : strength)
    if (base === null || this.value === null) return base
    // Each step is 0.125 percentage points. Round half steps away from zero.
    const hundredths = (flat ? 0 : Math.round(base * 100)) + (this.value - 12) * 12.5
    const rounded = (Math.sign(hundredths) * Math.round(Math.abs(hundredths))) / 100
    return Math.max(-2, Math.min(3, rounded))
  }
}
