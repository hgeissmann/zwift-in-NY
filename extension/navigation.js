// Local routing on the game's directed street graph. Coordinates and distances are meters.
;(() => {
  const CELL = 160
  const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
  const heading = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
  const valid = (p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)

  // Small binary min-heap. Outdated entries are discarded when popped.
  function push(queue, item) {
    let i = queue.length
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (queue[parent].cost <= item.cost) break
      queue[i] = queue[parent]
      i = parent
    }
    queue[i] = item
  }
  function pop(queue) {
    const first = queue[0],
      last = queue.pop()
    if (!queue.length) return first
    let i = 0
    while (i * 2 + 1 < queue.length) {
      let child = i * 2 + 1
      if (queue[child + 1]?.cost < queue[child].cost) child++
      if (last.cost <= queue[child].cost) break
      queue[i] = queue[child]
      i = child
    }
    queue[i] = last
    return first
  }

  function cells(x0, z0, x1, z1, visit) {
    for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++)
      for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) visit(x * 4096 + z)
  }

  function project(p, road) {
    const { points, offsets } = road
    let best = null
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const length = offsets[i] - offsets[i - 1]
      if (!length) continue
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (length * length)))
      const point = { x: a.x + t * dx, z: a.z + t * dz }
      if (Number.isFinite(a.y) && Number.isFinite(b.y)) point.y = a.y + t * (b.y - a.y)
      const distance = gap(p, point)
      const height = Math.abs(p.y - point.y) || 0
      const yaw = heading(a, b)
      const misalignment = Number.isFinite(p.yaw) ? 1 - Math.abs(Math.cos(yaw - p.yaw)) : 0
      const score = distance + 2 * height + 5 * misalignment
      if (!best || score < best.score)
        best = { road, point, distance, score, yaw, at: offsets[i - 1] + t * length }
    }
    return best
  }

  // Point a few meters along the shape to ignore tiny bends at a junction.
  function direction(path, i, step) {
    let j = i
    while (path[j + step] && gap(path[i], path[j]) < 12) j += step
    return step > 0 ? heading(path[i], path[j]) : heading(path[j], path[i])
  }

  function instructions(path, turns, p, street, remaining, firstStreet) {
    // At a junction the first leg can shrink to zero. Keep the turn visible
    // until the rider actually faces the outgoing street.
    const delta = wrap(heading(path[0], path[1]) - p.yaw)
    if (Math.abs(delta) > 2.45) return { turn: 'uturn', distance: 0, nextStreet: firstStreet }
    if (Math.abs(delta) > 0.94)
      return { turn: delta > 0 ? 'right' : 'left', distance: 0, nextStreet: firstStreet }
    for (const { i, distance, name, same } of turns) {
      if (!i || !path[i + 1]) continue
      const angle = wrap(direction(path, i, 1) - direction(path, i, -1))
      if (Math.abs(angle) < (same ? 1.04 : 0.6)) continue
      const turn = Math.abs(angle) > 2.62 ? 'uturn' : angle > 0 ? 'right' : 'left'
      return { turn, distance, nextStreet: name }
    }
    return { turn: 'straight', distance: remaining, nextStreet: street }
  }

  globalThis.NycNavigator = class {
    constructor(nodes, edges) {
      this.incoming = nodes.map(() => [])
      this.grid = new Map()
      this.all = []
      this.long = []
      for (const edge of edges) {
        const { from, to, points } = edge
        const offsets = [0]
        let x0 = Infinity,
          z0 = Infinity,
          x1 = -Infinity,
          z1 = -Infinity
        for (const [i, p] of points.entries()) {
          if (i) offsets.push(offsets[i - 1] + gap(points[i - 1], p))
          x0 = Math.min(x0, p.x)
          z0 = Math.min(z0, p.z)
          x1 = Math.max(x1, p.x)
          z1 = Math.max(z1, p.z)
        }
        const length = offsets.at(-1)
        if (!(length > 0)) continue
        const road = { edge, points, offsets, length, x0, z0, x1, z1, weight: edge.bike ? 1 : 1.08 }
        this.all.push(road)
        if (edge.forward) this.incoming[to].push({ node: from, road, forward: true })
        if (edge.backward) this.incoming[from].push({ node: to, road, forward: false })
        // Avoid allocating an unbounded rectangle for a malformed or unusually long road.
        if (x1 - x0 > 8 * CELL || z1 - z0 > 8 * CELL) this.long.push(road)
        else
          cells(x0, z0, x1, z1, (k) => {
            if (!this.grid.has(k)) this.grid.set(k, [])
            this.grid.get(k).push(road)
          })
      }
    }

    roads(x, z, radius) {
      const found = new Set()
      const add = (road) => {
        if (
          road.x0 <= x + radius &&
          road.x1 >= x - radius &&
          road.z0 <= z + radius &&
          road.z1 >= z - radius
        )
          found.add(road)
      }
      if (![x, z, radius].every(Number.isFinite) || radius < 0) return found
      // City-wide views are cheaper to scan than to query cell by cell.
      if (radius > 4000 || Math.abs(x) > 100000 || Math.abs(z) > 100000) this.all.forEach(add)
      else {
        this.long.forEach(add)
        cells(x - radius, z - radius, x + radius, z + radius, (k) => this.grid.get(k)?.forEach(add))
      }
      return found
    }

    nearby(x, z, radius) {
      return Array.from(this.roads(x, z, radius), (road) => road.edge)
    }

    snap(p, radius, previous) {
      let best = null
      for (const road of this.roads(p.x, p.z, radius)) {
        if (!road.edge.forward && !road.edge.backward) continue
        const hit = project(p, road)
        if (!hit || hit.distance > radius) continue
        // Avoid oscillating between intersecting streets near the curb.
        if (road === previous) hit.score -= 3
        if (!best || hit.score < best.score) best = hit
      }
      return best
    }

    closest(point, radius = 350) {
      return this.snap(point, radius)?.point ?? null
    }

    // One reverse Dijkstra pass per destination. Every reachable intersection now
    // knows where to go, even if the rider misses a turn or leaves the route.
    plan(target) {
      this.target = { ...target }
      const end = this.snap(target, target.area ? 350 : 70)
      this.end = end
      const best = []
      this.best = best
      if (!end) return
      const queue = []
      const relax = (node, cost, leg) => {
        if (best[node] && cost >= best[node].cost) return
        const entry = { node, cost, leg }
        best[node] = entry
        push(queue, entry)
      }
      const { road, at } = end
      const { edge, length, weight } = road
      if (edge.forward || at < 0.1) relax(edge.from, at * weight, { road, start: 0, finish: at })
      if (edge.backward || length - at < 0.1)
        relax(edge.to, (length - at) * weight, { road, start: length, finish: at })
      while (queue.length) {
        const here = pop(queue)
        if (here !== best[here.node]) continue
        for (const { node, road, forward } of this.incoming[here.node]) {
          const { length, weight } = road
          relax(node, here.cost + length * weight, {
            road,
            start: forward ? 0 : length,
            finish: forward ? length : 0,
            next: here.leg,
          })
        }
      }
    }

    startLeg(start, p) {
      const { road, at, yaw } = start,
        { edge, length } = road
      let min = Infinity,
        leg = null
      const candidate = (finish, tail) => {
        const delta = finish - at
        // Avoid a trip to the next intersection just to immediately reverse
        // down the same street. A shorter direct leg is available instead.
        if (tail?.leg.road === road && delta * (tail.leg.finish - tail.leg.start) < 0) return
        const against = Math.cos(p.yaw - yaw) * Math.sign(delta) < -0.5
        const cost = Math.abs(delta) * road.weight + (tail?.cost || 0) + (against ? 30 : 0)
        if (cost < min) {
          min = cost
          leg = { road, start: at, finish, next: tail?.leg }
        }
      }
      if ((edge.forward || length - at < 0.1) && this.best[edge.to])
        candidate(length, this.best[edge.to])
      if ((edge.backward || at < 0.1) && this.best[edge.from]) candidate(0, this.best[edge.from])
      if (this.end.road === road && (this.end.at >= at ? edge.forward : edge.backward))
        candidate(this.end.at)
      return leg
    }

    guide(p, target) {
      const start = valid(p) ? this.snap(p, 70, this.previous) : null
      this.previous = start?.road
      const street = start && start.distance < 35 ? start.road.edge.name : ''
      const base = {
        street,
        path: [],
        remaining: 0,
        turn: null,
        nextStreet: '',
        distance: 0,
        arrived: false,
      }
      if (!valid(target)) {
        this.target = null
        this.end = null
        this.best = null
        return base
      }
      if (!valid(p)) return base
      const direct = gap(p, target)
      const sameLevel =
        !Number.isFinite(p.y) || !Number.isFinite(target.y) || Math.abs(p.y - target.y) < 6
      if (direct < 25 && sameLevel) return { ...base, turn: 'arrive', arrived: true }
      if (
        !this.target ||
        gap(target, this.target) ||
        this.target.y !== target.y ||
        this.target.area !== target.area
      )
        this.plan(target)
      // A landmark or dock may be off the street. Once alongside it, point
      // at the actual destination rather than asking the rider to turn back.
      if (
        this.end &&
        this.end.distance >= 25 &&
        (gap(p, this.end.point) < 18 || direct <= this.end.distance + 4)
      )
        return { ...base, turn: 'direct', distance: direct, remaining: direct }
      let leg = start && this.end && this.startLeg(start, p)
      if (!leg) return { ...base, turn: 'direct', distance: direct, remaining: direct }
      const path = [start.point],
        turns = []
      let distance = 0,
        previous,
        firstStreet
      const add = (point) => {
        const d = gap(path.at(-1), point)
        if (d > 0.01) {
          distance += d
          path.push(point)
        }
      }
      for (; leg; leg = leg.next) {
        const { road, start: a, finish: b } = leg
        const { points, offsets, edge } = road
        if (previous && Math.abs(b - a) > 0.1)
          turns.push({
            i: path.length - 1,
            distance,
            name: edge.name,
            same: edge.name === previous.name,
          })
        const dir = b > a ? 1 : -1
        for (let i = dir > 0 ? 0 : points.length - 1; points[i]; i += dir)
          if ((offsets[i] - a) * dir > 0 && (b - offsets[i]) * dir >= 0) add(points[i])
        if (Math.abs(b - a) > 0.1) {
          firstStreet ??= edge.name
          previous = edge
        }
      }
      add(this.end.point)
      if (path.length < 2) return { ...base, turn: 'direct', distance: direct, remaining: direct }
      const remaining = distance + this.end.distance
      return {
        ...base,
        path,
        remaining,
        ...instructions(path, turns, p, street, remaining, firstStreet ?? street),
      }
    }
  }
})()
