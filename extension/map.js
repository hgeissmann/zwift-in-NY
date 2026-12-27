// A heading-up view of the game world. All coordinates here are virtual meters.
;(() => {
  function line(points, path = new Path2D()) {
    path.moveTo(points[0].x, points[0].z)
    for (let i = 1; i < points.length; i++) path.lineTo(points[i].x, points[i].z)
    return path
  }
  function frame(p, w, h, zoom, north, overview, path, target) {
    if (!overview || !target)
      return { x: p.x, z: p.z, cx: w / 2, cy: h * 0.61, scale: zoom, angle: north ? 0 : p.yaw }
    let left = p.x,
      right = p.x,
      top = p.z,
      bottom = p.z
    for (const v of [...path, target]) {
      left = Math.min(left, v.x)
      right = Math.max(right, v.x)
      top = Math.min(top, v.z)
      bottom = Math.max(bottom, v.z)
    }
    return {
      x: (left + right) / 2,
      z: (top + bottom) / 2,
      cx: w / 2,
      cy: h / 2 + 4,
      scale: Math.min(
        zoom,
        (w - 88) / Math.max(right - left, 1),
        (h - 68) / Math.max(bottom - top, 1),
      ),
      angle: 0,
    }
  }
  function project(v, f) {
    const dx = (v.x - f.x) * f.scale,
      dz = (v.z - f.z) * f.scale
    return {
      x: f.cx + dx * Math.cos(f.angle) + dz * Math.sin(f.angle),
      y: f.cy - dx * Math.sin(f.angle) + dz * Math.cos(f.angle),
    }
  }

  function labels(ctx, w, h, roads, view, marker, pin) {
    const placed = [
      { ...marker, r: 19 },
      { x: w - 21, y: h / 2, r: 22 },
    ]
    if (pin) placed.push({ ...pin, r: 15 })
    const used = new Set()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '600 11px system-ui'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = '#182d30'
    ctx.fillStyle = '#e1ecea'
    const choices = []
    for (const { name, points, cls } of roads) {
      if (!name || cls === 0) continue
      const a = project(points[0], view),
        b = project(points.at(-1), view)
      const length = Math.hypot(a.x - b.x, a.y - b.y)
      if (length < 40) continue
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2
      if (x < 0 || x > w || y < 0 || y > h) continue
      let angle = Math.atan2(b.y - a.y, b.x - a.x)
      if (Math.abs(Math.cos(angle)) < 0.19) {
        if (Math.sin(angle) > 0) angle += Math.PI
      } else if (Math.abs(angle) > Math.PI / 2) angle += Math.PI
      choices.push({
        x,
        y,
        name,
        angle,
        length,
        priority: cls + Math.hypot(x - marker.x, y - marker.y) / 38,
      })
    }
    choices.sort((a, b) => a.priority - b.priority)
    for (const { x, y, name, angle, length } of choices) {
      if (used.size >= 5) break
      if (used.has(name)) continue
      const short = name.replace(
        /\b(Street|Avenue|Boulevard|Place|Square|West|East|South|North)\b/g,
        (word) =>
          ({
            Street: 'St',
            Avenue: 'Ave',
            Boulevard: 'Blvd',
            Place: 'Pl',
            Square: 'Sq',
            West: 'W',
            East: 'E',
            South: 'S',
            North: 'N',
          })[word],
      )
      const r = ctx.measureText(short).width / 2 + 4
      if (r > length * 0.86 || r > 72) continue
      const dx = Math.abs(Math.cos(angle)) * r + 6,
        dy = Math.abs(Math.sin(angle)) * r + 6
      if (
        x - dx < 5 ||
        x + dx > w - 5 ||
        y - dy < 6 ||
        y + dy > h - 15 ||
        x + dx > w - 40 ||
        (x - dx < 40 && y - dy < 42)
      )
        continue
      if (
        placed.some(
          (q) => Math.abs(q.x - x) < (q.dx ?? q.r) + dx && Math.abs(q.y - y) < (q.dy ?? q.r) + dy,
        )
      )
        continue
      placed.push({ x, y, dx, dy })
      used.add(name)
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.strokeText(short, 0, 0)
      ctx.fillText(short, 0, 0)
      ctx.restore()
    }
  }

  function neighborhoods(ctx, w, h, areas, view, marker, pin) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '650 10px system-ui'
    ctx.strokeStyle = '#182d30'
    ctx.lineWidth = 3
    ctx.fillStyle = '#cee2db'
    const used = [marker]
    if (pin) used.push({ ...pin, y: pin.y - 12 })
    const names = new Set()
    for (const area of areas) {
      const p = project(area, view)
      if (p.y < 17 || p.y > h - 29 || p.x < 42 || p.x > w - 58 || names.has(area.name)) continue
      const r = ctx.measureText(area.name).width / 2
      if (
        p.x < r + 6 ||
        p.x > w - r - 42 ||
        used.some((q) => Math.abs(p.x - q.x) < (q.r || 22) + r + 10 && Math.abs(p.y - q.y) < 27)
      )
        continue
      used.push({ ...p, r })
      names.add(area.name)
      ctx.strokeText(area.name, p.x, p.y)
      ctx.fillText(area.name, p.x, p.y)
    }
  }

  function arrow(ctx, at, yaw) {
    ctx.save()
    ctx.translate(at.x, at.y)
    ctx.beginPath()
    ctx.arc(0, 0, 19, 0, 2 * Math.PI)
    ctx.fillStyle = '#baf88b33'
    ctx.fill()
    ctx.rotate(yaw)
    ctx.lineJoin = 'round'
    ctx.shadowColor = '#081211'
    ctx.shadowBlur = 5
    const pointer = new Path2D('M0 -14 L11 11 L0 6 L-11 11 Z')
    ctx.lineWidth = 5
    ctx.strokeStyle = '#102625'
    ctx.stroke(pointer)
    ctx.shadowBlur = 0
    ctx.lineWidth = 1.6
    ctx.strokeStyle = 'white'
    ctx.stroke(pointer)
    ctx.fillStyle = '#c0fa86'
    ctx.fill(pointer)
    ctx.restore()
  }

  globalThis.NycMap = class {
    constructor(canvas, map, nav) {
      this.canvas = canvas
      this.ctx = canvas.getContext('2d', { alpha: false })
      this.map = map
      this.nav = nav
      this.land = map.land.map((points) => line(points))
      this.areas = map.districts.map(({ name, points }) => ({
        name,
        ...globalThis.NycPlaces.center(points),
      }))
      this.parks = map.districts.filter((d) => d.name === 'Central Park').map((d) => line(d.points))
    }
    draw(p, target, info, options) {
      const { canvas, ctx } = this
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (w < 100 || h < 80) return 0
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio)
        canvas.height = Math.round(h * ratio)
      }
      const view = frame(p, w, h, options.zoom, options.north, options.overview, info.path, target)
      const { x, z, cx, cy, angle, scale } = view
      const radius = Math.hypot(w * 0.5, h * 0.65) / scale
      const roads = radius < 2500 ? this.nav.nearby(x, z, radius) : this.map.edges
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.fillStyle = this.land.length ? '#134257' : '#213635'
      ctx.fillRect(0, 0, w, h)
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(-angle)
      ctx.scale(scale, scale)
      ctx.translate(-x, -z)
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.fillStyle = '#233736'
      for (const path of this.land) ctx.fill(path)
      ctx.fillStyle = '#315941'
      for (const path of this.parks) ctx.fill(path)
      const paths = [new Path2D(), new Path2D(), new Path2D()]
      for (const edge of roads) {
        if (scale < 0.09 && edge.cls > 3) continue
        const tier = (!edge.forward && !edge.backward) || edge.cls >= 7 ? 0 : edge.cls <= 3 ? 2 : 1
        line(edge.points, paths[tier])
      }
      const stroke = (path, color, width) => {
        ctx.lineWidth = width / scale
        ctx.strokeStyle = color
        ctx.stroke(path)
      }
      const factor = Math.max(0.16, Math.min(1.45, scale * 1.65))
      stroke(paths[0], '#405955', 2.5 * factor)
      stroke(paths[1], '#526a68', 4.5 * factor)
      stroke(paths[2], '#708885', 7 * factor)
      if (target && !info.arrived && (info.path.length || info.turn === 'direct')) {
        // A dotted line is a bearing, never a claim that a street connects the two points.
        ctx.setLineDash([3 / scale, 6 / scale])
        stroke(line([info.path.at(-1) || p, target]), '#ffb678', 2)
        ctx.setLineDash([])
      }
      if (info.path.length > 1) {
        const route = line(info.path)
        stroke(route, '#102b21', 9)
        stroke(route, '#b9fa7e', 5.5)
      }
      ctx.restore()
      const marker = project(p, view),
        pin = target && project(target, view)
      if (scale >= 0.29) labels(ctx, w, h, roads, view, marker, pin)
      else neighborhoods(ctx, w, h, this.areas, view, marker, pin)
      if (pin) {
        ctx.save()
        ctx.translate(pin.x, pin.y)
        const icon = new Path2D('M0 0 Q-10 -10 -10 -16 A10 10 0 1 1 10 -16 Q10 -10 0 0')
        ctx.lineWidth = 2
        ctx.strokeStyle = '#102625'
        ctx.stroke(icon)
        ctx.fillStyle = '#ffb678'
        ctx.fill(icon)
        ctx.fillStyle = '#452a1e'
        ctx.beginPath()
        ctx.arc(0, -16, 3.8, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      arrow(ctx, marker, p.yaw - angle)
      const unit = [25, 50, 100, 200, 500, 1000, 2000, 5000].find((m) => m * scale >= 23)
      if (unit) {
        ctx.fillStyle = '#102225d9'
        ctx.fillRect(5, h - 21, unit * scale + 8, 18)
        ctx.fillStyle = '#e6efee'
        ctx.fillRect(9, h - 7, unit * scale, 1.5)
        ctx.font = '600 9px system-ui'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.fillText(
          unit >= 1000 ? unit / 1000 + ' km' : unit + ' m',
          9 + (unit * scale) / 2,
          h - 8,
        )
      }
      return angle
    }
  }
})()
