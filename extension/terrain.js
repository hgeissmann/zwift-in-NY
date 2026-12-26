// Game coordinates are in meters, with Y pointing up. No local map is needed.
globalThis.NycTerrain = (() => {
  function extract(json) {
    if (typeof json !== 'string' || json.length > 900) return null
    let p
    try {
      p = JSON.parse(json)
    } catch {
      return null
    }
    if (
      !p ||
      ![p.x, p.y, p.z, p.yaw, p.time, p.speed].every(Number.isFinite) ||
      [p.x, p.z].some((n) => Math.abs(n) > 100000) ||
      Math.abs(p.y) > 2000 ||
      Math.abs(p.speed) > 35 ||
      typeof p.paused !== 'boolean' ||
      typeof p.airborne !== 'boolean' ||
      typeof p.riding !== 'boolean'
    )
      return null
    return p
  }
  class Slope {
    reset() {
      this.before = null
      this.path = []
      this.grade = null
    }
    constructor() {
      this.reset()
    }
    update(p, now) {
      const old = this.before
      if (
        !p ||
        !p.riding ||
        p.paused ||
        p.airborne ||
        p.speed < 1.2 ||
        p.braking > 0.05 ||
        ![p.nx, p.ny, p.nz, p.ground].every(Number.isFinite) ||
        p.ny < 0.93 ||
        p.ny > 1.001 ||
        Math.abs(p.y - p.ground) > 0.55
      ) {
        this.reset()
        return null
      }
      this.before = { ...p, at: now }
      if (!old) return null
      const dt = p.time - old.time,
        dx = p.x - old.x,
        dz = p.z - old.z,
        d = Math.hypot(dx, dz)
      if (
        dt <= 0 ||
        dt > 0.85 ||
        now - old.at > 900 ||
        d < 0.02 ||
        d > dt * Math.max(p.speed, old.speed) * 1.6 + 0.45 ||
        Math.abs(p.ground - old.ground) > 0.26 * d + 0.08 ||
        Math.abs(p.y - old.y) > 0.26 * d + 0.18
      ) {
        this.reset()
        return null
      }
      // Project the ground normal onto the direction of travel.
      const local = (-100 * (p.nx * dx + p.nz * dz)) / (d * p.ny)
      if (!Number.isFinite(local) || Math.abs(local) > 22) {
        this.reset()
        return null
      }
      this.path.push({ d, dy: p.ground - old.ground, local })
      let length = this.path.reduce((sum, s) => sum + s.d, 0)
      while (length - this.path[0].d >= 6 || this.path.length > 45) length -= this.path.shift().d
      if (length < 2) return null
      const elevation = (this.path.reduce((sum, s) => sum + s.dy, 0) * 100) / length
      const normal = this.path.reduce((sum, s) => sum + s.d * s.local, 0) / length
      if (Math.abs(elevation - normal) > 4 || Math.abs(elevation) > 18) {
        this.reset()
        return null
      }
      const raw = (normal + elevation) / 2
      this.grade =
        this.grade === null ? raw : this.grade + (raw - this.grade) * (1 - Math.exp(-dt / 0.48))
      return Math.abs(this.grade) < 0.18 ? 0 : this.grade
    }
  }
  function trainerGrade(grade, scale) {
    if (!Number.isFinite(grade) || Math.abs(grade) > 18 || ![0.25, 0.5, 1].includes(scale))
      return null
    return Math.max(-2, Math.min(3, Math.round(100 * grade * scale) / 100))
  }
  function stations(json) {
    if (typeof json !== 'string' || json.length > 250000) return []
    let rows
    try {
      rows = JSON.parse(json)
    } catch {
      return []
    }
    if (!Array.isArray(rows)) return []
    return rows
      .slice(0, 1500)
      .filter(
        (s) =>
          typeof s?.name === 'string' &&
          s.name.length <= 80 &&
          [s.x, s.z].every((n) => Number.isFinite(n) && Math.abs(n) < 100000),
      )
      .map(({ name, x, z }) => ({ name, x, z }))
  }
  return { extract, Slope, trainerGrade, stations }
})()
