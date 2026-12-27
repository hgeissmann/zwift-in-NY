// Read only the fields needed for grade, challenges and navigation. Keep engine objects in the game.
;(() => {
  const publish = (name, data) =>
    window.dispatchEvent(new CustomEvent(name, { detail: JSON.stringify(data) }))
  let requested = false,
    gps = false,
    stations = false,
    mapQueued = false,
    last = -1
  function requestData(on) {
    if (!on) return
    stations = false
    last = -1
  }
  window.addEventListener('ziny-trip', (e) => {
    requested = e.detail === true
    requestData(requested)
  })
  window.addEventListener('ziny-gps', (e) => {
    gps = e.detail === true
    requestData(gps)
  })

  // These optional tables are in centimeters. Offsets count coordinate pairs.
  function scenery(city) {
    const { strings, t } = city
    if (!strings || !t) return {}
    function rings(offsets, coords) {
      if (!offsets || !coords || offsets.length > 513 || coords.length > 60000) return []
      const result = []
      for (let i = 1; i < offsets.length; i++) {
        const start = offsets[i - 1],
          end = offsets[i]
        if (
          !Number.isInteger(start) ||
          !Number.isInteger(end) ||
          start < 0 ||
          start > end ||
          end * 2 > coords.length
        )
          return []
        result.push(Array.from(coords.slice(start * 2, end * 2)))
      }
      return result
    }
    const land = rings(t.coast?.point, t.coastPoints?.xz)
    const borders = rings(t.hoodRings?.point, t.hoodPoints?.xz)
    const districts = []
    const places = []
    const label = (id) => (typeof strings[id] === 'string' ? strings[id].slice(0, 100).trim() : '')
    const hoods = t.hoods
    for (let i = 0; i < Math.min(256, hoods?.name?.length ?? 0); i++) {
      const name = label(hoods.name[i])
      const start = hoods.ring?.[i],
        end = hoods.ring?.[i + 1]
      if (
        !name ||
        !Number.isInteger(start) ||
        !Number.isInteger(end) ||
        start < 0 ||
        end > borders.length ||
        start > end
      )
        continue
      for (let j = start; j < end && districts.length < 512; j++) districts.push([name, borders[j]])
    }
    for (let i = 0; i < Math.min(1024, t.places?.name?.length ?? 0); i++) {
      const name = label(t.places.name[i])
      if (name && t.places.xz) places.push([name, t.places.xz[2 * i], t.places.xz[2 * i + 1]])
    }
    return { land, districts, places }
  }

  // Pack the street graph once, outside the telemetry callback. Use integer
  // centimeters throughout so Float32 road samples stay compact in JSON.
  function publishMap(world) {
    if (!gps) {
      mapQueued = false
      return
    }
    const { nodes, edges } = world?.graph ?? {}
    if (
      !Array.isArray(nodes) ||
      !Array.isArray(edges) ||
      nodes.length > 20000 ||
      edges.length > 30000
    )
      return
    const cm = (n) => (Number.isFinite(n) ? Math.round(n * 100) : null)
    const streets = []
    let coordinates = 0
    for (const e of edges) {
      if (!Number.isInteger(e?.points?.length) || e.points.length < 6 || e.points.length > 1500)
        continue
      coordinates += e.points.length
      if (coordinates > 450000) return
      const path = e.lanesForward === 0 && e.lanesBack === 0
      const forward = e.bikes && (path || e.lanesForward > 0)
      const backward = e.bikes && (path || e.lanesBack > 0)
      const cycleway = !!e.bike && e.bike !== 'none'
      const flags = (forward ? 1 : 0) | (backward ? 2 : 0) | (cycleway ? 4 : 0)
      const name = typeof e.name === 'string' ? e.name.slice(0, 100) : ''
      streets.push([e.from, e.to, name, e.cls, flags, Array.from(e.points, cm)])
    }
    const map = { nodes: nodes.map((p) => [cm(p?.x), cm(p?.y), cm(p?.z)]), edges: streets }
    try {
      if (world.data?.city) Object.assign(map, scenery(world.data.city))
    } catch {
      // Routing is independent of district names and coastlines.
    }
    publish('ziny-map', map)
  }

  setInterval(() => {
    if (!requested && !gps) return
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
    if (
      gps &&
      !mapQueued &&
      r.state === 'riding' &&
      ctx.world?.graph?.edges?.length &&
      ctx.world.graph.nodes?.length
    ) {
      mapQueued = true
      setTimeout(() => publishMap(ctx.world), 0)
    }
  }, 125)
})()
