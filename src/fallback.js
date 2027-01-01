import * as T from 'three'
import { createRig } from './rig.js'
import { dressRig } from './sculpt.js'

// The fallback shares the editor's actual joint meshes and camera. A small CPU
// depth buffer keeps crossed limbs, two actors and foreshortened views correct.
const geometryCache = new WeakMap()
const spareRigs = new Map()
let surface

function subject({ actor, rig }) {
  if (rig.bones.pelvis.children.some(child => child.isMesh)) return rig
  // A thumbnail may supply the pose before any WebGL objects are attached.
  if (!spareRigs.has(actor.id)) {
    const spare = createRig()
    spare.refresh = dressRig(spare, actor.id)
    spareRigs.set(actor.id, spare)
  }
  const spare = spareRigs.get(actor.id)
  spare.update(actor)
  spare.refresh?.(actor)
  return spare
}

function geometryData(geometry) {
  let data = geometryCache.get(geometry)
  if (data) return data
  const { position, normal, color } = geometry.attributes
  // The sculpt uses linear vertex colours, while ImageData expects sRGB.
  const tint = new Float32Array(position.count * 3)
  for (let i = 0; i < tint.length; ++i) {
    const c = color?.array[i] ?? .82
    tint[i] = 255 * (c < .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)
  }
  data = {
    p: position.array, n: normal.array, tint, index: geometry.index.array,
    vertices: new Float32Array(position.count * 9),
    flags: new Uint8Array(position.count)
  }
  geometryCache.set(geometry, data)
  return data
}

// Reuse one tightly cropped layer across the viewport and all thumbnails.
// Canvas can composite this transparent layer without reading pixels back.
function layer(width, height) {
  const w = Math.ceil(width / 128) * 128, h = Math.ceil(height / 128) * 128
  if (!surface || surface.stride < w || surface.height < h) {
    const canvas = document.createElement('canvas')
    const stride = canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    const image = ctx.createImageData(stride, h)
    surface = { canvas, ctx, image, stride, height: h, depth: new Float32Array(stride * h) }
  }
  surface.depth.fill(0, 0, surface.stride * height)
  surface.image.data.fill(0, 0, 4 * surface.stride * height)
  return { width, height, stride: surface.stride, pixels: surface.image.data, depth: surface.depth }
}

function triangle(target, v, a, b, c) {
  const ax = v[a], ay = v[a + 1], bx = v[b], by = v[b + 1], cx = v[c], cy = v[c + 1]
  const ux = bx - ax, uy = by - ay, vx = cx - ax, vy = cy - ay
  const area = ux * vy - uy * vx
  if (area >= -1e-8) return // Canvas Y points down. Positive areas face away.
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx)))
  const x1 = Math.min(target.width - 1, Math.floor(Math.max(ax, bx, cx)))
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy)))
  const y1 = Math.min(target.height - 1, Math.floor(Math.max(ay, by, cy)))
  if (x0 > x1 || y0 > y1) return
  const { depth, pixels, stride } = target
  const du = vy / area, dv = -uy / area
  const z = v[a + 2], zu = v[b + 2] - z, zv = v[c + 2] - z
  const red = v[a + 3], ru = v[b + 3] - red, rv = v[c + 3] - red
  const green = v[a + 4], gu = v[b + 4] - green, gv = v[c + 4] - green
  const blue = v[a + 5], bu = v[b + 5] - blue, bv = v[c + 5] - blue
  // Walk the long edge opposite the two short edges. A bent limb can
  // contain many long, narrow triangles, so avoid testing empty pixels.
  let top = a, middle = b, bottom = c, tmp
  if (ay > by) { tmp = middle; middle = top; top = tmp }
  if (v[middle + 1] > cy) { tmp = middle; middle = bottom; bottom = tmp }
  if (v[top + 1] > v[middle + 1]) { tmp = middle; middle = top; top = tmp }
  const tx = v[top], ty = v[top + 1], mx = v[middle], my = v[middle + 1]
  const ex = v[bottom], ey = v[bottom + 1]
  const longSlope = (ex - tx) / (ey - ty)
  const upperSlope = ty === my ? 0 : (mx - tx) / (my - ty)
  const lowerSlope = my === ey ? 0 : (ex - mx) / (ey - my)
  for (let y = y0; y <= y1; ++y) {
    const left = tx + (y - ty) * longSlope
    const right = y < my || my === ey ? tx + (y - ty) * upperSlope : mx + (y - my) * lowerSlope
    const start = Math.max(x0, Math.ceil(Math.min(left, right) - 1e-6))
    const end = Math.min(x1, Math.floor(Math.max(left, right) + 1e-6))
    let u = ((start - ax) * vy - (y - ay) * vx) / area
    let t = ((y - ay) * ux - (start - ax) * uy) / area
    let k = y * stride + start
    for (let x = start; x <= end; ++x, ++k, u += du, t += dv) {
      const q = z + u * zu + t * zv
      if (q <= depth[k]) continue
      depth[k] = q
      const j = k * 4
      pixels[j] = red + ru * u + rv * t
      pixels[j + 1] = green + gu * u + gv * t
      pixels[j + 2] = blue + bu * u + bv * t
      pixels[j + 3] = 255
    }
  }
}

// Only triangles crossing the near/far plane take this path. Clip before the
// perspective divide so a close-up cannot project a behind-camera point.
function splitTriangle(target, v, a, b, c) {
  let polygon = [a, b, c].map(i => v.slice(i + 3, i + 9))
  for (const limit of [target.near, target.far]) {
    const keep = p => limit === target.near ? p[5] >= limit : p[5] <= limit
    const next = []
    let start = polygon.at(-1)
    for (const end of polygon) {
      if (keep(start) !== keep(end)) {
        const f = (limit - start[5]) / (end[5] - start[5])
        next.push(start.map((x, i) => x + (end[i] - x) * f))
      }
      if (keep(end)) next.push(end)
      start = end
    }
    if (next.length < 3) return
    polygon = next
  }
  const projected = new Float32Array(polygon.length * 6)
  polygon.forEach(([r, g, b, x, y, d], i) => projected.set([x / d, y / d, 1 / d, r, g, b], i * 6))
  for (let i = 2; i < polygon.length; ++i) triangle(target, projected, 0, (i - 1) * 6, i * 6)
}

function drawPart(target, { matrix, geometry }) {
  const { p, n, tint, index, vertices: v, flags } = geometryData(geometry)
  const { near, far, fx, fy, ox, oy, width, height } = target
  const e = matrix.elements
  const scale = 1 / Math.hypot(e[0], e[1], e[2]) // uniform actor scale
  for (let i = 0, j = 0, k = 0; i < p.length; i += 3, j += 9, ++k) {
    const x = p[i], y = p[i + 1], z = p[i + 2]
    const d = -(e[2] * x + e[6] * y + e[10] * z + e[14])
    const u = fx * (e[0] * x + e[4] * y + e[8] * z + e[12]) + d * ox
    const t = fy * (e[1] * x + e[5] * y + e[9] * z + e[13]) + d * oy
    const q = d ? 1 / d : 0
    v[j] = u * q
    v[j + 1] = t * q
    v[j + 2] = q
    v[j + 6] = u
    v[j + 7] = t
    v[j + 8] = d
    flags[k] = (d < near ? 1 : d > far ? 2 : 0) |
      (u < -d ? 4 : u > width * d ? 8 : 0) | (t < -d ? 16 : t > height * d ? 32 : 0)

    // Camera-space studio key, cool edge light and a soft porcelain highlight.
    const a = n[i], b = n[i + 1], c = n[i + 2]
    const nx = (e[0] * a + e[4] * b + e[8] * c) * scale
    const ny = (e[1] * a + e[5] * b + e[9] * c) * scale
    const nz = (e[2] * a + e[6] * b + e[10] * c) * scale
    const key = Math.max(0, -.52 * nx + .64 * ny + .57 * nz)
    const rim = Math.max(0, .78 * nx + .39 * ny - .49 * nz)
    const light = .55 + .44 * key + .08 * ny + .23 * rim
    let gloss = Math.max(0, -.293 * nx + .361 * ny + .886 * nz)
    gloss *= gloss
    gloss *= gloss
    gloss *= gloss
    gloss *= gloss
    const shine = 16 * gloss * gloss
    v[j + 3] = tint[i] * light + shine
    v[j + 4] = tint[i + 1] * (light + .038 * (1 - key + rim)) + shine
    v[j + 5] = tint[i + 2] * (light + .085 * (1 - key + rim)) + shine
  }
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i], b = index[i + 1], c = index[i + 2]
    if (flags[a] & flags[b] & flags[c]) continue
    if ((flags[a] | flags[b] | flags[c]) & 3) splitTriangle(target, v, a * 9, b * 9, c * 9)
    else triangle(target, v, a * 9, b * 9, c * 9)
  }
}

function drawSubjects(ctx, camera, rigs, frustum) {
  const { width, height } = ctx.canvas
  const p = camera.projectionMatrix.elements
  const ox = width * .5 * (1 - p[8]), oy = height * .5 * (1 + p[9])
  const fx = width * .5 * p[0], fy = -height * .5 * p[5]
  const { near, far } = camera
  const parts = [], box = new T.Box3()
  let x0 = width, x1 = 0, y0 = height, y1 = 0
  for (const rig of rigs) rig.root.traverseVisible(mesh => {
    if (!mesh.isMesh || !mesh.geometry.index || !frustum.intersectsObject(mesh)) return
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const matrix = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, mesh.matrixWorld)
    parts.push({ matrix, geometry })
    box.copy(geometry.boundingBox).applyMatrix4(matrix)
    for (const d of [Math.max(near, -box.max.z), Math.max(near, -box.min.z)]) {
      x0 = Math.min(x0, ox + fx * box.min.x / d)
      x1 = Math.max(x1, ox + fx * box.max.x / d)
      y0 = Math.min(y0, oy + fy * box.max.y / d)
      y1 = Math.max(y1, oy + fy * box.min.y / d)
    }
  })
  x0 = Math.max(0, Math.floor(x0) - 1)
  y0 = Math.max(0, Math.floor(y0) - 1)
  const w = Math.min(width, Math.ceil(x1) + 1) - x0
  const h = Math.min(height, Math.ceil(y1) + 1) - y0
  if (!parts.length || w <= 0 || h <= 0) return
  // Exactly 2:1 downsampling averages a regular four-sample grid on Canvas.
  const s = w * h <= 300000 ? 2 : 1
  const target = layer(w * s, h * s)
  Object.assign(target, { near, far, fx: fx * s, fy: fy * s, ox: (ox - x0) * s - .5, oy: (oy - y0) * s - .5 })
  for (const part of parts) drawPart(target, part)
  surface.ctx.putImageData(surface.image, 0, 0, 0, 0, target.width, target.height)
  ctx.imageSmoothingEnabled = true
  ctx.drawImage(surface.canvas, 0, 0, target.width, target.height, x0, y0, w, h)
}

// Clip the grid in world space. Its colour fades with inverse depth, which
// changes linearly across a projected plane even at non-zero camera roll.
function grid(ctx, camera, vp, frustum, thumbnail) {
  const { width, height } = ctx.canvas
  const world = camera.matrixWorld.elements, p = camera.projectionMatrix.elements
  const dx = -2 * world[1] / (p[0] * width * world[13])
  const dy = 2 * world[5] / (p[5] * height * world[13])
  const q = (world[9] + (1 - p[8]) * world[1] / p[0] - (1 + p[9]) * world[5] / p[5]) / world[13]
  const len2 = dx * dx + dy * dy
  const low = new T.Vector3(), high = new T.Vector3(), direction = new T.Vector3()
  function line(x, z, alongX) {
    direction.set(alongX ? 1 : 0, 0, alongX ? 0 : 1)
    low.set(x, 0, z)
    let start = -18, end = 18
    for (const plane of frustum.planes) {
      const a = direction.dot(plane.normal), b = plane.distanceToPoint(low)
      if (a > 0) start = Math.max(start, -b / a)
      else if (a < 0) end = Math.min(end, -b / a)
      else if (b < 0) return
      if (start >= end) return
    }
    high.copy(low).addScaledVector(direction, end).applyMatrix4(vp)
    low.addScaledVector(direction, start).applyMatrix4(vp)
    ctx.moveTo((1 + low.x) * width / 2, (1 - low.y) * height / 2)
    ctx.lineTo((1 + high.x) * width / 2, (1 - high.y) * height / 2)
  }
  const x = Math.round(world[12]), z = Math.round(world[14])
  const subdivisions = thumbnail ? 2 : 4
  for (const major of [false, true]) {
    ctx.beginPath()
    for (let i = -18 * subdivisions; i <= 18 * subdivisions; ++i) {
      if ((i % subdivisions === 0) !== major) continue
      line(x + i / subdivisions, z, false)
      line(x, z + i / subdivisions, true)
    }
    ctx.lineWidth = (major ? 1 : .75) * Math.max(1, Math.min(width, height) / 1100)
    const alpha = major ? .21 : .115
    const tint = a => `rgba(148,182,202,${a * alpha})`
    if (len2 > 1e-16) {
      const gradient = ctx.createLinearGradient(-dx * q / len2, -dy * q / len2, dx * (.32 - q) / len2, dy * (.32 - q) / len2)
      gradient.addColorStop(.2, tint(0))
      gradient.addColorStop(.5, tint(.45))
      gradient.addColorStop(1, tint(1))
      ctx.strokeStyle = gradient
    } else ctx.strokeStyle = tint(Math.max(0, Math.min(1, (q - .064) / .256)))
    ctx.stroke()
  }
}

function shadows(ctx, camera, vp, rigs) {
  const { width, height } = ctx.canvas
  const m = vp.elements
  for (const rig of rigs) for (const { center, r } of rig.samples()) {
    const lift = Math.max(0, center.y - r)
    if (lift > .62) continue
    const depth = m[3] * center.x + m[11] * center.z + m[15]
    if (depth <= camera.near || depth >= camera.far) continue
    const x = (m[0] * center.x + m[8] * center.z + m[12]) / depth
    const y = (m[1] * center.x + m[9] * center.z + m[13]) / depth
    const radius = 3.8 * r + .76 * lift
    const sx = radius * width / (2 * depth), sy = -radius * height / (2 * depth)
    // Local derivatives of the perspective transform orient each soft spot
    // in the floor plane. Hands and knees get contact shadows when kneeling.
    ctx.save()
    ctx.setTransform(sx * (m[0] - m[3] * x), sy * (m[1] - m[3] * y),
      sx * (m[8] - m[11] * x), sy * (m[9] - m[11] * y), (1 + x) * width / 2, (1 - y) * height / 2)
    ctx.globalAlpha = .49 * Math.exp(-lift * 8)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    g.addColorStop(0, '#030a11')
    g.addColorStop(.44, '#030a1166')
    g.addColorStop(1, '#030a1100')
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }
}

export function renderFallback(canvas, camera, entries, opts = {}) {
  const { width, height } = canvas
  if (!width || !height) return
  const ctx = canvas.getContext('2d')
  const rigs = entries.map(subject)
  const vp = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  const frustum = new T.Frustum().setFromProjectionMatrix(vp)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  if (!opts.transparent) {
    const x = width / 2, y = height / 2
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.hypot(x, y))
    gradient.addColorStop(0, '#2b3947')
    gradient.addColorStop(1, '#19232d')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, width, height)
    if (!opts.transparentFloor && camera.matrixWorld.elements[13] > .001) {
      if (opts.grid !== false) grid(ctx, camera, vp, frustum, opts.thumbnail)
      shadows(ctx, camera, vp, rigs)
    }
  }
  drawSubjects(ctx, camera, rigs, frustum)
  ctx.restore()
}
