// Treat all game events as untrusted. Keep only the geometry used by the GPS.
globalThis.NycStreets = (() => {
  const name = (s) => typeof s === 'string' && s.length <= 100
  const cm = (n) => Number.isInteger(n) && Math.abs(n) <= 10000000
  const index = (i, length) => Number.isInteger(i) && i >= 0 && i < length

  function vertex(x, y, z) {
    if (!cm(x) || !cm(y) || !cm(z) || Math.abs(y) > 200000) return null
    return { x: x / 100, y: y / 100, z: z / 100 }
  }

  function polygon(row) {
    if (
      !Array.isArray(row) ||
      row.length < 6 ||
      row.length % 2 ||
      row.length > 60000 ||
      !row.every(cm)
    )
      return null
    const points = []
    for (let i = 0; i < row.length; i += 2) points.push({ x: row[i] / 100, z: row[i + 1] / 100 })
    return points
  }

  function parse(json) {
    if (typeof json !== 'string' || json.length > 4500000) return null
    let map
    try {
      map = JSON.parse(json)
    } catch {
      return null
    }
    if (
      !Array.isArray(map?.nodes) ||
      !map.nodes.length ||
      map.nodes.length > 20000 ||
      !Array.isArray(map.edges) ||
      map.edges.length > 30000
    )
      return null
    const nodes = []
    for (const row of map.nodes) {
      if (!Array.isArray(row) || row.length !== 3) return null
      const point = vertex(...row)
      if (!point) return null
      nodes.push(point)
    }

    const edges = []
    let coordinates = 0
    for (const row of map.edges) {
      if (!Array.isArray(row) || row.length !== 6) continue
      const [from, to, street, cls, flags, values] = row
      if (
        !index(from, nodes.length) ||
        !index(to, nodes.length) ||
        !name(street) ||
        !index(cls, 10) ||
        !index(flags, 8) ||
        !Array.isArray(values) ||
        values.length < 6 ||
        values.length > 1500 ||
        values.length % 3
      )
        continue
      coordinates += values.length
      if (coordinates > 450000) return null
      const points = []
      for (let i = 0; i < values.length; i += 3) {
        const p = vertex(values[i], values[i + 1], values[i + 2])
        if (!p) break
        points.push(p)
      }
      if (points.length !== values.length / 3) continue
      edges.push({
        from,
        to,
        name: street,
        cls,
        points,
        forward: !!(flags & 1),
        backward: !!(flags & 2),
        bike: !!(flags & 4),
      })
    }
    if (!edges.length) return null

    const land = []
    const districts = []
    const places = []
    const rows = (items, max) => {
      if (!Array.isArray(items) || items.length > max) return []
      return items
    }
    let outlineSize = 0
    function outline(row) {
      if (!Array.isArray(row)) return null
      outlineSize += row.length
      return outlineSize <= 120000 ? polygon(row) : null
    }
    for (const row of rows(map.land, 512)) {
      const points = outline(row)
      if (points) land.push(points)
    }
    for (const row of rows(map.districts, 512)) {
      if (!Array.isArray(row) || !name(row[0]) || !row[0]) continue
      const points = outline(row[1])
      if (points) districts.push({ name: row[0], points })
    }
    for (const row of rows(map.places, 1024)) {
      if (Array.isArray(row) && name(row[0]) && row[0] && cm(row[1]) && cm(row[2]))
        places.push({ name: row[0], x: row[1] / 100, z: row[2] / 100 })
    }
    return { nodes, edges, land, districts, places }
  }
  return { parse }
})()
