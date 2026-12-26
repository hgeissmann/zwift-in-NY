// Read only the fields needed for grade and challenges. Keep engine objects in the game.
;(() => {
  const publish = (name, data) =>
    window.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(data) }))
  let requested = false,
    stations = false,
    last = -1
  window.addEventListener('ziny-trip', (e) => {
    requested = e.detail === true
    stations = false
    last = -1
  })
  setInterval(() => {
    if (!requested) return
    const ctx = window.__fw?.ctx
    if (!ctx) return
    if (!stations && Array.isArray(ctx.world?.stations) && ctx.world.stations.length) {
      const list = ctx.world.stations
        .slice(0, 1500)
        .flatMap((s) =>
          typeof s?.name === 'string' && Number.isFinite(s.x) && Number.isFinite(s.z)
            ? [{ name: s.name.slice(0, 80), x: s.x, z: s.z }]
            : [],
        )
      if (list.length) {
        publish('ziny-stops', list)
        stations = true
      }
    }
    const r = ctx.rider,
      c = ctx.clock
    if (!r?.at || !c || (!c.paused && last === c.now)) return
    last = c.now
    const f = r.footing
    publish('ziny-state', {
      x: r.at.x,
      y: r.at.y,
      z: r.at.z,
      yaw: r.yaw,
      speed: r.speed,
      time: c.now,
      riding: r.state === 'riding',
      paused: c.paused !== false || c.rate !== 1,
      braking: r.braking,
      airborne: !!r.airborne || !!r.grind || Math.abs(r.wheelie) > 0.1,
      nx: f?.nx,
      ny: f?.ny,
      nz: f?.nz,
      ground: f?.y,
    })
  }, 125)
})()
