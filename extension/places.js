// Build the search index from the current game. No addresses or real-world location service.
globalThis.NycPlaces = (() => {
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const normalize = (s) =>
    s
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[\u0300-\u036f'’]/g, '')
      .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
      .replace(
        /\b(street|avenue|square|place|east|west|north|south|parkway|boulevard|road)\b/g,
        (word) =>
          ({
            street: 'st',
            avenue: 'ave',
            square: 'sq',
            place: 'pl',
            east: 'e',
            west: 'w',
            north: 'n',
            south: 's',
            parkway: 'pkwy',
            boulevard: 'blvd',
            road: 'rd',
          })[word],
      )
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const favorites = [
    'Times Square',
    'Central Park',
    'Brooklyn Bridge',
    'Grand Central',
    'The High Line',
    'Wall Street',
    'Union Square',
    'SoHo',
    'World Trade Center',
    'Bryant Park',
  ]
  function center(points) {
    // Use the area centroid instead of averaging vertices along a detailed shoreline.
    let total = 0,
      x = 0,
      z = 0
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[j],
        b = points[i],
        w = a.x * b.z - b.x * a.z
      total += w
      x += w * (a.x + b.x)
      z += w * (a.z + b.z)
    }
    return Math.abs(total) > 1 ? { x: x / (3 * total), z: z / (3 * total) } : points[0]
  }
  function contains(points, p) {
    let inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[j],
        b = points[i]
      if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x)
        inside = !inside
    }
    return inside
  }
  function index(map, stations) {
    const entries = [],
      seen = new Set()
    function add(name, kind, point, more = {}) {
      const key = normalize(name)
      if (!key || seen.has(key)) return
      entries.push({ ...point, name, kind, key, ...more })
      seen.add(key)
    }
    for (const place of map.places) add(place.name, 'Landmark', place)
    for (const { name, points } of map.districts)
      if (points.length >= 3) add(name, 'Neighborhood', center(points))
    // Use a nearby station entrance for some large landmarks whose centers are not on a street.
    for (const [name, access] of [
      ['Empire State Building', '6 Ave & W 33 St'],
      ['Central Park South', '7 Ave & Central Park S'],
      ['Penn Station', '8 Ave & W 33 St'],
      ['City Hall', 'Centre St & Chambers St'],
      ['Washington Square Park', '6 Ave & W 9 St'],
      ['Battery Park', 'Broadway & Battery Pl'],
    ]) {
      const stop = stations.find((s) => s.name === access)
      if (stop) add(name, 'Near ' + stop.name, stop)
    }
    for (const s of stations) add(s.name, 'Bike station', s)
    const roads = new Map()
    for (const edge of map.edges) {
      if (!edge.name || (!edge.forward && !edge.backward)) continue
      if (!roads.has(edge.name)) roads.set(edge.name, [])
      roads.get(edge.name).push(edge.points)
    }
    for (const [name, lines] of roads) add(name, 'Nearest block', lines[0][0], { lines })
    return entries
  }
  function search(entries, query, point) {
    const key = normalize(query)
    if (!key)
      return favorites
        .map((n) => entries.find((e) => e.name === n))
        .filter(Boolean)
        .concat(
          entries
            .filter((e) => e.kind === 'Bike station')
            .sort((a, b) => distance(a, point) - distance(b, point))
            .slice(0, 6),
        )
    const terms = key.split(' ')
    const ranked = []
    for (const e of entries) {
      if (!terms.every((t) => e.key.includes(t))) continue
      const rank =
        e.key === key
          ? 0
          : e.key.startsWith(key)
            ? 1
            : terms.every((t) => e.key.split(' ').includes(t))
              ? 2
              : 3
      let place = e
      if (e.lines) {
        let near = Infinity
        for (const line of e.lines) {
          for (let i = 1; i < line.length; i++) {
            const a = line[i - 1],
              b = line[i]
            const dx = b.x - a.x,
              dz = b.z - a.z
            const t = Math.max(
              0,
              Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1)),
            )
            const spot = { x: a.x + dx * t, z: a.z + dz * t }
            const d = distance(spot, point)
            if (d < near) {
              near = d
              if (Number.isFinite(a.y) && Number.isFinite(b.y)) spot.y = a.y + (b.y - a.y) * t
              place = { ...e, ...spot }
            }
          }
        }
      }
      ranked.push({ place, rank, d: distance(place, point) })
    }
    return ranked
      .sort((a, b) => a.rank - b.rank || a.d - b.d)
      .slice(0, 24)
      .map((v) => v.place)
  }
  return { index, search, contains, distance, center }
})()
