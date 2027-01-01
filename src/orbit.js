// 功能参考：灰暗x 的 ComfyUI-bsk_UI 相机控制节点。这里的投影、拾取和绘制独立实现。
// World +X is the subject's left. The observer of the dial sits a little above
// and right of the subject, so even the default front view has visible depth.
const rad = Math.PI / 180, tau = 2 * Math.PI
const { sin, cos, hypot, atan2, max, min, abs, sqrt } = Math
const bearing = -29, pitch = 27 * rad
const cp = cos(pitch), sp = sin(pitch)
const clamp = (v, lo, hi) => max(lo, min(hi, v))
const wrap = a => a - 360 * Math.floor((a + 180) / 360)

// Coordinates in the observer's frame: right, down, towards observer.
function view(x, y, z) {
  return [x, sp * z - cp * y, cp * z + sp * y]
}
function unit(az, el) {
  const a = (az - bearing) * rad, e = el * rad
  return view(sin(a) * cos(e), sin(e), cos(a) * cos(e))
}
function layout(canvas, cam) {
  const w = canvas.clientWidth, h = canvas.clientHeight
  const scale = min(w / 290, h / 190) || 1
  const rx = min(126, w / (2 * scale) - 35), ry = min(80, h / (2 * scale) - 26)
  // Compress distance so the camera stays on the dial from close-up to wide.
  const d = Math.log2(max(0.01, cam.distance || 3.4) / 3.4)
  const radius = 1 + (d < 0 ? 0.34 : 0.13) * Math.tanh(d * 0.8)
  const project = ([x, y], r = 1) => [x * rx * r, y * ry * r]
  const directions = ['前', '左', '后', '右'].map((text, i) => {
    const az = i * 90, v = unit(az, 0)
    const edge = 1 / hypot(v[0], v[1])
    return { text, az, p: project(v), label: project(v, edge * 1.245) }
  })
  return { w, h, scale, rx, ry, radius, project, directions }
}

// Intersect the pointer ray with the orbit ellipsoid. Two points share most
// pixels. Prefer the current hemisphere during a drag. The equator, direction
// marks and overtravel past the rim also provide paths onto the far side.
export function orbitPick(canvas, x, y, cam) {
  const { w, h, scale, rx, ry, radius, directions } = layout(canvas, cam)
  x = (x - w / 2) / scale
  y = (y - h / 2) / scale
  const u = x / (rx * radius), v = y / (ry * radius)
  const cur = unit(cam.az, cam.el)
  const dx = abs(u - cur[0]) * rx, dy = abs(v - cur[1]) * ry
  // An integer-pixel click on the body must leave the exact angles intact,
  // even at a pole or at the boundary where the inverse is ill-conditioned.
  if (max(dx, dy) * scale * radius <= 0.501) return { az: cam.az, el: cam.el }
  const travel = hypot(dx, dy) * radius
  for (const { label, p, az } of directions) {
    if (hypot(x - label[0], y - label[1]) < 10 || (travel > 8 && hypot(x - p[0], y - p[1]) < 5)) {
      return { az: az > 180 ? az - 360 : az, el: 0 }
    }
  }
  const pole = v > 0 ? -90 : 90
  if (travel > 8 && hypot(x, abs(y) - ry * cp) < 5) return { az: cam.az, el: pole }
  // Keep an exact meridian or a latitude intersecting the pointer pixel.
  // This avoids ambiguous hemisphere flips at the rim on integer mouse input.
  if (abs(cam.el) < 82 && travel < 20) {
    const along = (cam.az - bearing) * rad
    if (abs(sin(along)) > 0.001) {
      const ce = u / sin(along), se = (sp * cos(along) * ce - v) / cp
      const el = atan2(se, ce) / rad
      if (ce >= 0 && abs(hypot(ce, se) - 1) < 1e-5 && abs(el - cam.el) < 20) return { az: cam.az, el }
    }
    const e = cam.el * rad, c = cos(e), shift = cp * sin(e)
    let a = atan2(u, (v + shift) / sp)
    const tx = rx * cos(a), ty = -ry * sp * sin(a)
    a += (tx * rx * (u - c * sin(a)) + ty * ry * (v + shift - sp * c * cos(a))) / (c * (tx * tx + ty * ty))
    const error = hypot(rx * (u - c * sin(a)), ry * (v + shift - sp * c * cos(a)))
    const az = wrap(bearing + a / rad)
    if (error * radius * scale < 0.74 && abs(wrap(az - cam.az)) < 25) return { az, el: cam.el }
  }
  const rho = hypot(u, v)
  const horizontal = clamp((abs(u) / (rho || 1) - 0.48) / 0.46, 0, 1)
  const q = rho > 1 ? -horizontal * sin(min(1, rho - 1) * Math.PI / 2) : sqrt(max(0, 1 - rho * rho))
  const stretch = rho > 1 ? sqrt(max(0, 1 - q * q)) / rho : 1
  const solve = z => {
    const dx = u * stretch, dz = v * stretch * sp + z * cp
    const dy = z * sp - v * stretch * cp
    const az = hypot(dx, dz) < 1e-5 ? cam.az : wrap(bearing + atan2(dx, dz) / rad)
    return { az, el: atan2(dy, hypot(dx, dz)) / rad }
  }
  if (abs(u) < 0.05 && abs(v) >= cp - 0.02 && (abs(cam.el) > 77 || rho > 1 || hypot(dx, dy) > 22)) {
    return { az: cam.az, el: pole }
  }
  if (rho > 1) {
    const hit = solve(q)
    hit.el += (pole - hit.el) * (1 - horizontal) * min(1, (rho - 1) * 1.65)
    return hit
  }
  const near = solve(q), far = solve(-q)
  const same = cur[2] >= 0 ? near : far, other = cur[2] >= 0 ? far : near
  // On the central meridian both solutions share an azimuth. Passing back
  // through the one-pixel rim band continues the orbit toward the other side.
  const rim = sqrt(2 / (ry * radius * scale))
  if (abs(x) < 1 && abs(cur[0]) < 0.01 && abs(cur[2]) < rim && q >= rim && abs(v) > 0.92) return other
  // Crossing the rim along a meridian or a latitude should preserve the angle
  // that is not being changed. A large jump is likelier a click on the grid.
  if (q < 0.25) {
    const drift = p => min(abs(wrap(p.az - cam.az)), abs(p.el - cam.el))
    if (drift(other) + 1e-5 < min(2, drift(same))) return other
  }
  if (dx > max(18, dy * 0.56) && abs(other.el) + 8 < abs(same.el)) return other
  return same
}

function path(ctx, points, stroke, width, fill, dash = []) {
  if (!points.length) return
  ctx.beginPath()
  ctx.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i])
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill() }
  if (stroke) {
    ctx.lineWidth = width
    ctx.strokeStyle = stroke
    ctx.setLineDash(dash)
    ctx.stroke()
  }
}
function oval(ctx, [x, y], rx, ry, fill, stroke, width = 1) {
  ctx.beginPath()
  ctx.ellipse(x, y, rx, ry, 0, 0, tau)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    ctx.setLineDash([])
    ctx.stroke()
  }
}
function gradient(ctx, a, b, c1, c2) {
  const g = ctx.createLinearGradient(...a, ...b)
  g.addColorStop(0, c1)
  g.addColorStop(1, c2)
  return g
}
function series(n, fn) {
  return Array.from({ length: n + 1 }, (_, i) => fn(i / n))
}

// Pre-split lines at the silhouette so the hidden half can use a different
// stroke without drawing hundreds of short, individually dashed segments.
const net = []
function split(points, equator = false) {
  let line = [points[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    if ((a[2] < 0) !== (b[2] < 0)) {
      const edge = a.map((v, j) => v + (b[j] - v) * a[2] / (a[2] - b[2]))
      net.push({ points: [...line, edge], front: a[2] >= 0, equator })
      line = [edge]
    }
    line.push(b)
  }
  net.push({ points: line, front: points.at(-1)[2] >= 0, equator })
}
for (let a = 0; a < 360; a += 30) split(series(48, t => unit(a, t * 180 - 90)))
for (let e = -60; e <= 60; e += 30) split(series(96, t => unit(t * 360, e)), e === 0)

function globe(ctx, { rx, ry, project, directions }, cam) {
  const haze = gradient(ctx, [0, -ry], [0, ry], '#44879715', '#2649540d')
  oval(ctx, [0, 0], rx, ry, haze, '#60859b89', 0.9)
  for (const visible of [false, true]) {
    for (const { points, front, equator } of net) {
      if (front !== visible) continue
      const color = equator ? (front ? '#68caba' : '#589c9a') : (front ? '#5681939c' : '#45637585')
      path(ctx, points.map(p => project(p)), color, equator ? 1.15 : 0.8, null, front ? [] : [2, 3])
    }
  }
  for (let i = 0; i < 360; i += 10) {
    const p = unit(i, 0)
    const size = i % 30 ? 1.7 : 3
    const [x, y] = project(p)
    path(ctx, [[x, y - size], [x, y + size]], p[2] > 0 ? '#8ae2d2' : '#69a8a5', 0.9)
  }
  for (const e of [-90, 90]) oval(ctx, project(unit(0, e)), 2.1, 2.1, '#88bac6', '#203847', 1)
  ctx.font = '600 12px "Microsoft YaHei UI", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const { az, p, label, text } of directions) {
    const active = abs(wrap(cam.az - az)) <= 45 && abs(cam.el) < 86
    const color = active ? '#ffb080' : '#9ab8c9'
    oval(ctx, p, 2.8, 2.8, active ? color : '#7bd5ca', '#192a36', 1.2)
    path(ctx, [label.map(n => n * 0.81), label.map(n => n * 0.89)], color, 1.2)
    ctx.fillStyle = color
    ctx.fillText(text, label[0], label[1])
  }
}

function subject(ctx, yaw, secondary) {
  const a = (yaw - bearing) * rad
  const point = (x, y, z = 0) => [cos(a) * x + sin(a) * z, sp * (cos(a) * z - sin(a) * x) - cp * y]
  const foot = point(0, -25)
  oval(ctx, foot, 15, 15 * sp, '#163436', '#59b9aa', 0.95)
  oval(ctx, foot, 10, 10 * sp, '#0e242bc9')
  const arrow = [[-2, 12], [-2, 24], [-7, 23], [0, 36], [7, 23], [2, 24], [2, 12]]
  path(ctx, arrow.map(([x, z]) => point(x, -25, z)), '#143d40', 0.9, secondary?'#ffb18a':'#61edd1')
  function limb(from, to, width, light, shade) {
    const x = (from[0] + to[0]) * 0.5
    const g = gradient(ctx, [x - width / 2, 0], [x + width / 2, 0], light, shade)
    path(ctx, [from, to], '#10282e', width + 1.4)
    path(ctx, [from, to], g, width)
  }
  function arm(side) {
    limb(point(side * 6.4, 10), point(side * 10, -5), 3.6, secondary?'#ffc5a2':'#96efda', secondary?'#b05b42':'#337e80')
  }
  const side = sin(a) > 0 ? 1 : -1
  for (const s of [side, -side]) limb(point(s * 2.6, -3), point(s * 4, -22.5, 0.7), 4.6, secondary?'#ffb194':'#8ae4d1', secondary?'#a75743':'#347a7d')
  arm(side)
  limb(point(0, 11), point(0, 15), 4, secondary?'#ffb794':'#9ae8d7', secondary?'#ce7645':'#518884')
  const shoulder = 5 + 1.8 * abs(cos(a))
  const body = [[0, -12], [shoulder, -9.5], [4.8, -1], [5, 4], [0, 6], [-5, 4], [-4.8, -1], [-shoulder, -9.5]]
  path(ctx, body, '#183d42', 1, gradient(ctx, [-4, -10], [5, 4], secondary?'#ffdab8':'#adf9e5', secondary?'#b35d46':'#298888'))
  arm(-side)
  const [x, y] = point(0, 19)
  const g = ctx.createRadialGradient(x - 2, y - 3, 0.4, x, y, 7)
  g.addColorStop(0, secondary?'#fff5ed':'#e0fff5')
  g.addColorStop(0.55, secondary?'#ffbc9a':'#8ee6cf')
  g.addColorStop(1, secondary?'#be684a':'#3e9091')
  oval(ctx, [x, y], 5.5, 6.3, g, '#19343b', 1.25)
}

function camera(ctx, where, cam) {
  // Small orthographic camera model. Roll rotates both local image axes about
  // the optical axis. The screen is on +Z, the lens points toward the origin.
  const a = (cam.az - bearing) * rad, e = cam.el * rad, r = (cam.roll || 0) * rad
  const right = view(cos(a), 0, -sin(a))
  const up = view(-sin(a) * sin(e), cos(e), -cos(a) * sin(e))
  const X = right.map((v, i) => v * cos(r) + up[i] * sin(r))
  const Y = up.map((v, i) => v * cos(r) - right[i] * sin(r))
  const Z = unit(cam.az, cam.el)
  const p = (x, y, z) => [x * X[0] + y * Y[0] + z * Z[0], x * X[1] + y * Y[1] + z * Z[1]]
  ctx.save()
  ctx.translate(...where)
  ctx.rotate(atan2(where[1], where[0]) - atan2(Z[1], Z[0]))
  const k = 1 + 0.12 * Z[2]
  ctx.scale(k, k)
  const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 23)
  glow.addColorStop(0, '#ff85354d')
  glow.addColorStop(1, '#ff853500')
  oval(ctx, [0, 0], 23, 23, glow)
  const quad = (ps, color, line = '#512d20', width = 0.75) => path(ctx, ps, line, width, color)
  function box(w, h, d, cy) {
    const sx = X[2] > 0 ? w : -w, sy = Y[2] > 0 ? h : -h, sz = Z[2] > 0 ? d : -d
    const at = (x, y, z) => p(x, y + cy, z)
    quad([at(sx, h, d), at(sx, -h, d), at(sx, -h, -d), at(sx, h, -d)], '#d8673a')
    quad([at(w, sy, d), at(-w, sy, d), at(-w, sy, -d), at(w, sy, -d)], sy > 0 ? '#ffca89' : '#c36034')
    quad([at(w, h, sz), at(-w, h, sz), at(-w, -h, sz), at(w, -h, sz)], '#ff9556')
  }
  function lens() {
    const angle = atan2(Y[2], X[2])
    const band = (radius, depth) => series(14, t => {
      const v = angle + (t - 0.5) * Math.PI
      return p(radius * cos(v), radius * sin(v), depth)
    })
    for (const [start, end, size, color] of [[-4.8, -8, 6.1, '#703e2d'], [-8, -13, 5.4, '#ffac64'], [-13, -15, 5.6, '#ffda9f']]) {
      quad([...band(size, start), ...band(size, end).reverse()], color, '#603724', 0.6)
    }
    if (Z[2] < 0) {
      for (const [size, color] of [[5.6, '#ffb36b'], [4.2, '#253545'], [2.5, '#46858d']]) {
        quad(series(24, t => p(size * cos(tau * t), size * sin(tau * t), -15)), color, '#573221', 0.55)
      }
      oval(ctx, p(-0.8, 1, -15), 0.85, 0.85, '#dafffe')
    }
  }
  if (Z[2] >= 0) lens()
  if (Y[2] < 0) box(4.2, 2.1, 3.4, 8.9)
  box(11.8, 7, 4.8, 0)
  if (Y[2] >= 0) box(4.2, 2.1, 3.4, 8.9)
  if (Z[2] > 0) {
    const screen = (x, y) => p(x, y, 4.85)
    quad([screen(-9.3, 4.8), screen(5, 4.8), screen(5, -4.8), screen(-9.3, -4.8)], '#243a46', '#ffe4a4', 0.8)
    path(ctx, [screen(-6.5, 0), screen(2, 0)], '#8fcec9', 0.8)
    path(ctx, [screen(-2, 2.6), screen(-2, -2.6)], '#8fcec9', 0.8)
    oval(ctx, screen(8, 2.9), 1, 1, '#fff1b6')
    oval(ctx, screen(8, -1.5), 1.1, 1.1, '#914323')
  } else lens()
  ctx.restore()
}

export function drawOrbit(canvas, cam, actorYaw = 0, id = 'A') {
  const frame = layout(canvas, cam)
  const { w, h, scale, project, radius } = frame
  if (!w || !h) return
  const dpr = globalThis.devicePixelRatio || 1
  const px = Math.round(w * dpr), py = Math.round(h * dpr)
  if (canvas.width !== px) canvas.width = px
  if (canvas.height !== py) canvas.height = py
  const ctx = canvas.getContext('2d')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, px, py)
  ctx.setTransform(scale * px / w, 0, 0, scale * py / h, px / 2, py / 2)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  globe(ctx, frame, cam)
  const endpoint = project(unit(cam.az, cam.el), radius)
  const [x, y] = endpoint, d = hypot(x, y)
  if (abs(cam.el) > 1) {
    const arc = series(32, t => project(unit(cam.az, cam.el * t), radius))
    path(ctx, arc, '#ffac708c', 1.3)
    oval(ctx, arc[0], 2.4, 2.4, '#ffb679', '#602f1c', 0.7)
  }
  if (d > 1) {
    const k = clamp(14 * 50 / (cam.lens || 50), 6, 25) / d
    const beam = gradient(ctx, endpoint, [0, 0], '#ff974651', '#ffae6010')
    path(ctx, [endpoint, [-y * k, x * k], [y * k, -x * k]], null, 0, beam)
    path(ctx, [endpoint, [0, 0]], '#ffac70', 1.3, null, [3.5, 3.5])
  }
  subject(ctx, actorYaw, id === 'B')
  camera(ctx, endpoint, cam)
  ctx.restore()
}
