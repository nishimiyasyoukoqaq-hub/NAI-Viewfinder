import * as THREE from 'three'

// Measurements below are millimetres, local to each joint. Every part has a
// single indexed mesh. Inlays and socket shading share its vertex colours.
const ivory = 0xe8e9e3
const porcelain = 0xf1f1ea
const satin = 0xd8e0df
const trim = 0xafbec1
const socket = 0x85989f
const graphite = 0x34444e
const charcoal = 0x53636b
const tau = Math.PI * 2
const sq = x => x * x
const signedPower = (x, e) => Math.sign(x) * Math.abs(x) ** e

// A monotone Hermite interpolant keeps the small bevels and finger tips from
// bulging at changes of radius. The section coordinates are interpolated too.
function slope(a, b) {
  return a * b > 0 ? 2 * a * b / (a + b) : 0
}

function section(a, b, c, d, t) {
  const u = 1 - t
  return b.map((v, i) => {
    const delta = c[i] - v
    const l = a ? slope(v - a[i], delta) : delta
    const r = d ? slope(delta, d[i] - c[i]) : delta
    return v + delta * t * t * (3 - 2 * t) + u * t * (l * u - r * t)
  })
}

class Part {
  constructor(sign = 1) {
    this.sign = sign
    this.p = []
    this.rgb = []
    this.tri = []
  }

  // Rows are [height, half width, half depth, centre x, centre z, brightness].
  // 'map' optionally reorients a loft or carves local features into its surface.
  loft(rows, colour, { n = 24, steps = 2, round = 1, map, tone, enamel } = {}) {
    const rings = rows.map(([y, w, h, x = 0, z = 0, ao = 1]) => [y, w, h, x, z, ao])
    const count = (rings.length - 1) * steps
    const paint = new THREE.Color(colour)
    const forward = this.sign * (rings.at(-1)[0] - rings[0][0]) > 0
    const start = this.p.length / 3
    const triangle = (a, b, c) => {
      if (forward) this.tri.push(a, b, c)
      else this.tri.push(a, c, b)
    }
    for (let j = 0; j <= count; j++) {
      const k = Math.floor(j / steps)
      const [y, w, h, cx, cz, ao] = j % steps === 0
        ? rings[k]
        : section(rings[k - 1], rings[k], rings[k + 1], rings[k + 2], (j % steps) / steps)
      const first = start + j * n
      if (enamel) paint.setHex(enamel(y) ?? colour)
      for (let i = 0; i < n; i++) {
        const a = i * tau / n
        const s = Math.sin(a), c = Math.cos(a)
        const x = cx + w * signedPower(s, round)
        const z = cz + h * signedPower(c, round)
        const v = map ? map(x, y, z, s, c) : [x, y, z]
        const f = tone ? ao * tone(x, y, z, s, c) : ao
        this.p.push(v[0] * .001 * this.sign, v[1] * .001, v[2] * .001)
        this.rgb.push(paint.r * f, paint.g * f, paint.b * f)
        if (!j) continue
        const p = first + i
        const q = first + (i + 1) % n
        triangle(p - n, q - n, p)
        triangle(q - n, q, p)
      }
    }
    // End caps. Small, nonzero final rings give smooth domed ends without
    // duplicate poles or texture seams.
    const last = start + count * n
    for (let i = 1; i < n - 1; ++i) {
      triangle(start, start + i + 1, start + i)
      triangle(last, last + i, last + i + 1)
    }
  }

  oval(x, y, z, w, h, d, colour, n = 20, levels = 10) {
    const rows = []
    for (let i = 0; i <= levels; ++i) {
      const a = (i / levels - .5) * (Math.PI - .02)
      const r = Math.cos(a)
      rows.push([y + h * Math.sin(a), r * w, r * d, x, z])
    }
    this.loft(rows, colour, { n, steps: 1 })
  }

  // A recessed circular bearing with a narrow coloured enamel ring.
  dial(x, y, z, r, colour, sign = 1) {
    const map = (a, b, c) => [sign * (x + b * r), y - sign * a * r, z + c * r]
    this.loft([[-.48, .86, .86], [-.18, 1, 1], [-.04, 1, 1], [.03, .94, .94],
      [.055, .65, .65], [.06, .04, .04]], charcoal, { map, steps: 1 })
    this.loft([[.02, .9, .9], [.075, .86, .86], [.09, .70, .70], [.09, .08, .08]],
      colour, { map, steps: 1 })
    this.loft([[.08, .68, .68], [.11, .63, .63], [.14, .49, .49], [.16, .08, .08]],
      ivory, { map, steps: 1 })
  }

  geometry() {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.rgb, 3))
    geo.setIndex(this.tri)
    geo.computeVertexNormals()
    geo.computeBoundingBox()
    geo.computeBoundingSphere()
    return geo
  }

  attach(rig, name, id, material) {
    const mesh = new THREE.Mesh(this.geometry(), material)
    mesh.name = id + ' · ' + name
    mesh.userData = { actorId: id, joint: name }
    mesh.castShadow = mesh.receiveShadow = true
    rig.bones[name].add(mesh)
    return mesh
  }
}

// The gentle bridge and cheek planes identify the front even in silhouette.
function faceDepth(x, y) {
  const cheek = Math.exp(-sq((Math.abs(x) - 41) / 25) - sq((y - 96) / 24))
  const bridge = Math.exp(-sq(x / (9 + .037 * Math.abs(y - 108))) - sq((y - 102) / 27))
  const tip = Math.exp(-sq(x / 12) - sq((y - 88) / 9))
  return 1.3 * cheek + 7 * bridge + 5.5 * tip
}

function head(p, accent) {
  const profile = [
    [-9, 2, 54, 50], [-6, 20, 74, 21], [0, 33, 81, -5], [11, 43, 84, -29],
    [25, 53, 86, -47], [44, 62, 88, -63], [63, 69, 89.5, -76],
    [83, 74, 91, -83], [103, 78, 93, -87], [123, 80, 95, -89],
    [140, 80.5, 96, -89], [158, 79.5, 95, -86.5], [178, 74.8, 90.5, -81.5],
    [195, 65, 77, -73], [210, 50, 60, -56], [222, 33, 39, -37],
    [228, 17, 20, -17], [230, 1, 1, -1]
  ]
  p.loft(profile.map(([y, w, f, b]) => [y, w, (f - b) / 2, 0, (f + b) / 2]), porcelain, {
    n: 64, steps: 4, round: .88,
    map: (x, y, z, s, c) => [x, y, z + (c > 0 ? faceDepth(x, y) : 0)],
    tone: (x, y, z, s, c) => 1 + .09 * Math.min(0, c)
  })
  // The eye-line and sagittal guide hug the same surface as the porcelain.
  // Their intersection is at the rig's face marker, just above the bridge.
  function surface(x, y) {
    const i = profile.findIndex(r => r[0] >= y)
    const a = profile[i - 1], b = profile[i], t = (y - a[0]) / (b[0] - a[0])
    const mix = j => a[j] + t * (b[j] - a[j])
    const q = (1 - (Math.abs(x) / mix(1)) ** (2 / .88)) ** (.88 / 2)
    return .5 * (mix(2) + mix(3) + (mix(2) - mix(3)) * q) + faceDepth(x, y)
  }
  const arc = Array.from({ length: 43 }, (_, i) => {
    const x = (i - 21) * 3.6
    return [x, 2.2 - 1.9 * (x / 76) ** 8, 1]
  })
  p.loft(arc, 0x697f87, {
    n: 8, steps: 1, map: (a, x, z) => {
      const y = 123 - a - .0007 * x * x
      return [x, y, surface(x, y) + z + .15]
    }
  })
  const meridian = Array.from({ length: 37 }, (_, i) => [68 + i * 3, 1.45 - 1.3 * ((i - 18) / 18) ** 8, 1.2])
  p.loft(meridian, 0x83999f, {
    n: 8, steps: 1, map: (x, y, z) => [x, y, surface(x, y) + z + .2]
  })
  p.oval(0, 123, surface(0, 123) + .5, 5.5, 5.5, 2.1, graphite)
  p.oval(0, 123, surface(0, 123) + 1.5, 3.6, 3.6, 2.1, accent)
  for (const side of [-1, 1]) {
    p.oval(78 * side, 98, -2, 10.5, 22, 14.5, satin)
    p.dial(88.7, 100, 0, 10.5, accent, side)
  }
  // Nape and a small registration stripe on the back of the head.
  p.loft([[73, 1, 1, 0, -80], [79, 3.4, 2, 0, -82], [104, 3.4, 2, 0, -87.7],
    [112, 1, 1, 0, -89]], accent, { n: 12 })
}

function neck(p) {
  p.loft([[-30, 56, 49, 0, -7, .56], [-3, 52, 47, 0, -8, .72],
    [27, 46, 44, 0, -8], [56, 43, 43, 0, -5], [72, 44, 44, 0, -2, .91],
    [79, 42, 42, 0, -1, .8], [84, 34, 35, 0, -1, .65]], satin, { n: 32 })
  p.oval(0, 91, 0, 43, 44, 45, socket, 28, 14)
  p.loft([[60, 42.6, 42, 0, -4], [62, 44.6, 45, 0, -4], [68, 45, 45.7, 0, -3],
    [70, 43, 43, 0, -3]], charcoal, { steps: 1, n: 32 })
}

function torso(p, accent) {
  // The deep waist bearing stays covered when bending forward or twisting.
  p.oval(0, 0, 0, 95, 83, 74, socket, 32, 16)
  p.loft([[-21, 87, 66, 0, 0, .56], [-13, 97, 72, 0, 0, .85],
    [-6, 99, 76, 0, 0, .88], [28, 102, 78, 0, 1], [70, 112, 82, 0, 1],
    [90, 115, 83, 0, 0, .85], [112, 110, 81, 0, 0, .72], [138, 92, 64]], satin,
    { n: 36, round: .9 })
  p.loft([[87, 105, 79], [91, 115, 86], [99, 118, 88], [114, 116, 86]],
    charcoal, { n: 36, round: .9, map: (x, y, z, s, c) => [x, y + 16 * Math.max(0, c) ** 4, z] })
  p.loft([
    [91, 109, 80, 0, 0, .63], [96, 118, 88, 0, 0, .9],
    [109, 123, 91], [143, 134, 96, 0, -1], [196, 148, 103, 0, -3],
    [245, 154, 108, 0, -2], [274, 156, 108, 0, -2], [303, 161, 103, 0, -4],
    [327, 177, 94, 0, -7], [343, 178, 85, 0, -9], [360, 159, 73, 0, -11],
    [379, 122, 65, 0, -12], [396, 92, 59, 0, -11], [414, 69, 55, 0, -9],
    [427, 59, 52, 0, -8], [430, 55, 50, 0, -8, .86],
    [431, 47, 44, 0, -8, .6], [429, 35, 31, 0, -8, .4]
  ], ivory, {
    n: 48, round: .88,
    map: (x, y, z, s, c) => {
      const a = Math.abs(s)
      const yoke = 11 * a ** 3 * Math.exp(-sq((y - 358) / 37))
      const edge = 16 * Math.max(0, c) ** 4 * Math.max(0, (185 - y) / 94)
      const ridge = 4 * Math.exp(-sq((y - 331 - Math.abs(x) * .16) / 9)) * Math.max(0, c)
      const groove = 3.5 * Math.exp(-sq(x / 14) - sq((y - 274) / 101)) * Math.min(0, c)
      return [x, y + edge + yoke, z + ridge - groove]
    },
    tone: (x, y, z, s) => 1 - .25 * Math.abs(s) ** 9 * Math.exp(-sq((y - 275) / 67))
  })
  // The front has a small drop-shaped enamel marker over the sternum.
  const marker = (x, y, z) => [x, y, z + 104 - .28 * (y - 296) - .002 * sq(y - 296)]
  p.loft([[283, 1.3, 1.4], [288, 6, 2], [306, 11, 2.8], [312, 9, 2], [314, 4, 1.5]],
    graphite, { n: 16, map: marker })
  p.loft([[290, 1, 1, 0, 2], [296, 4, 1.4, 0, 2], [306, 6, 1.5, 0, 2],
    [309, 3, 1.1, 0, 2]], accent, { n: 16, map: marker })
  // Back of the collar and upper spine.
  p.loft([[272, 1, 1, 0, -106], [281, 4, 2, 0, -106], [305, 4, 2, 0, -103],
    [325, 4, 2, 0, -99], [336, 1, 1, 0, -94]], trim, { n: 12 })
}

function pelvis(p, accent) {
  p.loft([[91, 96, 74], [96, 102, 78], [108, 102, 78], [112, 99, 75]],
    charcoal, { n: 36, round: .9 })
  p.loft([
    [-109, 9, 20, 0, -18, .63], [-106, 26, 41, 0, -18, .77],
    [-94, 48, 67, 0, -15, .93], [-68, 87, 89, 0, -12],
    [-30, 126, 107, 0, -9], [1, 145, 110, 0, -8], [24, 148, 105, 0, -7],
    [47, 139, 96, 0, -4], [72, 125, 87, 0, -1], [92, 112, 81],
    [100, 106, 79], [103, 101, 76, 0, 0, .72], [104, 93, 70, 0, 0, .7]
  ], ivory, {
    n: 44, round: .91,
    map: (x, y, z, s, c) => [x, y + 6 * s * s * Math.exp(-sq((y + 37) / 69)), z],
    tone: (x, y, z, s) => 1 - .27 * Math.abs(s) ** 4 * Math.exp(-sq((y + 23) / 44))
  })
  p.loft([[81, 2, 1, 0, 84], [86, 10, 2, 0, 83], [93, 13, 2, 0, 81],
    [96, 11, 1.5, 0, 80]], accent, { n: 16 })
}

function upperArm(p, accent) {
  p.oval(-21, 2, 0, 42, 49, 48, socket, 32, 18)
  p.loft([
    [52, 2, 2, -4, -2, .75], [48, 21, 24, -3, -2, .85],
    [36, 36, 42, 1, -1], [16, 48, 51, 5], [-11, 53, 57, 6],
    [-38, 52, 57, 7], [-49, 50.5, 56, 7], [-50, 51.2, 56.7, 7],
    [-60, 49.7, 55.3, 7, .6], [-61, 48.7, 54.2, 7, .6], [-68, 47, 53, 7, 1],
    [-106, 43, 49, 4, 2],
    [-145, 44, 51, 2, 3], [-176, 43, 50, 1, 4], [-215, 38, 43, 0, 3],
    [-250, 35, 37, 0, 0], [-269, 36, 34, 0, -1], [-278, 32, 29, 0, -1, .86],
    [-283, 23, 22, 0, -2, .63]
  ], ivory, {
    n: 28,
    map: (x, y, z, s, c) => [x, y + 8 * c * Math.exp(-sq((y + 278) / 34))
      + 5 * c * Math.exp(-sq((y + 55) / 40)), z],
    enamel: y => y <= -50 && y >= -60 ? accent : null,
    tone: (x, y, z, s) => 1 - .32 * Math.exp(-sq((y + 16) / 66)) * Math.max(0, -s)
  })
  p.dial(59, -17, 0, 18, accent)
}

function forearm(p, accent) {
  p.oval(0, 0, -1, 35.5, 36, 34, socket)
  p.dial(35, 0, -2, 10.5, trim)
  p.loft([
    [-4, 25, 26, 0, -1, .69], [-11, 33, 33, 0, 0, .9],
    [-28, 38, 39, 2, 2], [-52, 40.5, 43, 4, 4],
    [-75, 39.5, 43, 4, 5], [-110, 34, 39, 3, 4], [-147, 28, 34, 2, 2],
    [-183, 23, 30, 1, 0], [-212, 20.5, 28], [-232, 20, 28],
    [-240, 18, 26, 0, 0, .75], [-243, 12, 21, 0, 0, .63]
  ], ivory, {
    map: (x, y, z, s, c) => [x, y + 8 * c * Math.exp(-sq((y + 8) / 25)), z]
  })
  p.loft([[-220, 20.6, 28.1], [-221, 21.8, 29.5], [-236, 21.3, 29],
    [-238, 18.8, 26.5]], charcoal, { steps: 1 })
  p.loft([[-222, 21.6, 29.3], [-224, 22.1, 30], [-231, 22, 29.8], [-233, 21.3, 28.9]],
    accent, { steps: 1 })
}

// Sweep each bent finger along its own centreline. Parallel transport keeps the
// oval cross sections aligned as fingertips turn back toward the palm.
function finger(p, controls) {
  const path = new THREE.CatmullRomCurve3(controls.map(([x, y, z]) => new THREE.Vector3(x, y, z)))
  const steps = 2, count = (controls.length - 1) * steps
  const frames = []
  let axis = new THREE.Vector3(0, 0, 1)
  for (let i = 0; i <= count; ++i) {
    const t = i / count
    const tangent = path.getTangent(t)
    const across = new THREE.Vector3().crossVectors(tangent, axis).normalize()
    axis = new THREE.Vector3().crossVectors(across, tangent)
    frames.push([path.getPoint(t), across, axis])
  }
  const rows = controls.map(([, , , r, light = 1], i) => [i, r, r * .94, 0, 0, light])
  p.loft(rows, porcelain, {
    n: 16, round: .9, steps,
    map: (x, t, z) => {
      const [c, u, v] = frames[Math.round(t * steps)]
      return [c.x + x * u.x + z * v.x, c.y + x * u.y + z * v.y, c.z + x * u.z + z * v.z]
    }
  })
}

// Lateral offset of each extended fingertip, in order from the thumb side.
// Any remaining fingers fold under the opposing thumb.
const gestures = new Map([
  ['open', [22, 3, -14, -30]], ['peace', [27, -23]], ['point', [3]], ['fist', []]
])

function gesture(p, style) {
  const spread = gestures.get(style)
  const digits = [
    [25, -80, 9.4, 77], [8, -83, 9.6, 83], [-9, -80, 9.1, 77], [-24.5, -73, 8.1, 65]
  ]
  digits.forEach(([z, y, r, length], i) => {
    const base = -.003 * z * z
    if (i < spread.length) {
      const sweep = [[0, -.3, .88], [.13, .2, 1], [.37, .75, .92], [.49, .7, .97],
        [.64, .4, .85], [.76, -.2, .88], [.9, -.75, .8], [.97, -.95, .58], [1, -1, .12]]
      const dz = spread[i], dy = Math.sqrt(length * length - dz * dz)
      finger(p, sweep.map(([t, x, w]) => [
        base + x * (2.5 + i * .65), y - dy * t, z + dz * t, r * w, .87 + .13 * t
      ]))
    } else {
      // Keep the inner radius positive at the bent knuckle. The centreline
      // rounds the turn on a 14 mm arc before returning to the palm.
      const bend = [[0, 16, .62], [0, 7, .86], [-1, -1, 1], [-6, -7, 1.02],
        [-14, -10, .99], [-21, -11, 1], [-26.4, -9.9, 1.01], [-30.9, -6.9, 1.03],
        [-33.9, -2.4, 1], [-35, 3, .99], [-34, 9, .95], [-31, 14.5, .92],
        [-26, 18.5, .9], [-21, 20, .86], [-15, 20, .77], [-11, 19, .32]]
      const scale = length / 79
      finger(p, bend.map(([x, h, w], j) => [
        base + x * scale, y + h * scale, z - (j / (bend.length - 1)) * i * .35, r * w,
        j < 3 ? .9 : j > 10 ? .76 : .98
      ]))
    }
  })
  if (style === 'open') {
    finger(p, [[-7, -23, 15, 6], [-10, -33, 22, 13], [-13, -42, 30, 14],
      [-16, -50, 42, 11.5], [-18, -56, 52, 10.2], [-18, -63, 63, 9.6],
      [-17, -69, 71, 8], [-16, -72, 74, 5.4], [-15, -74, 76, .9]])
  } else {
    const end = style === 'peace' ? -10 : style === 'point' ? 6 : 1
    finger(p, [[-7, -22, 13, 5], [-12, -34, 18, 14], [-17, -46, 22, 17],
      [-25, -54, 26, 14], [-34, -60, 27, 12], [-42, -66, 24, 11],
      [-46, -72, 16 + end * .4, 10], [-48, -77, end + 6, 9.6],
      [-49, -79, end + 1, 7], [-49.5, -80, end - 2, 4.5], [-49.7, -80.5, end - 4, .9]])
  }
}

function hand(p, style = 'relax') {
  p.oval(0, 1, 0, 18, 22, 24, socket)
  const curled = style !== 'relax' && style !== 'open'
  const knuckles = curled
    ? [[-75, 15.2, 35], [-81, 13.5, 34], [-88, 9.5, 29, 0, 0, .91], [-90, 6, 20, -1, 0, .8]]
    : [[-80, 14, 35], [-90, 11.5, 32, 0, 0, .85], [-95, 7, 26, 0, 0, .74]]
  p.loft([[1, 13, 17, 0, 0, .65], [-8, 17, 23], [-21, 18, 28, 0, 1],
    [-42, 18.5, 33.5, 0, 2], [-63, 16.5, 36, 0, 1], ...knuckles], porcelain,
    { round: .8, map: (x, y, z) => [x - .003 * z * z, y + Math.max(0, -z - 9) * .32, z] })
  if (style !== 'relax') return gesture(p, style)
  // The thumb sits at +Z. In the rest pose the palm faces the pelvis.
  p.loft([[-24, 3, 4, -4, 18], [-32, 12, 13, -7, 21], [-43, 14, 15, -10, 27],
    [-57, 12.5, 13, -13, 34], [-68, 9.5, 10.5, -15, 40],
    [-78, 9.2, 9.5, -17, 46], [-92, 8.5, 8, -20, 49],
    [-98, 6, 6.5, -21, 48], [-101, .6, .6, -22, 47]], porcelain, { n: 14 })
  for (const [z, y, w, length, curl, spread] of [
    [25, -81, 9.1, 71, 18, 6], [8, -84, 9.4, 77, 23, 1],
    [-9, -81, 8.9, 72, 27, -3], [-24, -74, 7.8, 63, 26, -8]
  ]) {
    const base = -.003 * z * z
    const rows = [[0, .8, 0], [.12, 1.03, .01], [.39, .98, .12], [.53, .97, .23],
      [.72, .9, .46], [.87, .88, .73], [.97, .64, .93], [1, .1, 1]]
      .map(([t, radius, bend]) => [y - t * length, w * radius, .92 * w * radius,
        base - curl * bend, z + t * spread, .83 + .17 * t])
    p.loft(rows, porcelain, { n: 12, steps: 2, round: .86 })
  }
}

function thigh(p) {
  p.loft([
    [70, 3, 4, -3, -4, .56], [64, 31, 34, -3, -4, .64],
    [43, 56, 62, -2, -5, .8], [19, 68, 75, -2, -5, .94],
    [7, 70, 77, -2, -5], [4, 70, 77, -2, -5, .77],
    [3, 71, 78, -2, -5, .87], [-1, 73, 80, -2, -5, .98],
    [-12, 76, 83, -2, -5],
    [-41, 81, 89, 1, -3], [-77, 83, 91, 1, 1], [-124, 81, 89, 0, 4],
    [-178, 76, 84, 0, 7], [-227, 70, 77, -1, 9], [-273, 63, 70, -2, 8],
    [-321, 55, 61, -3, 6], [-361, 50, 53, -4, 3],
    [-388, 50, 49, -1, 1], [-399, 48, 45, 0, -1, .85],
    [-407, 41, 37, 0, -1, .64]
  ], ivory, {
    n: 32, round: .95, enamel: y => y >= 4 ? socket : null,
    map: (x, y, z, s, c) => {
      const edge = 11 * c * Math.exp(-sq((y + 403) / 42))
      const muscle = 4.5 * Math.exp(-sq((y + 310) / 64)) * Math.max(0, -s)
      return [x - muscle, y + edge + 6 * s * Math.exp(-sq(y / 32)), z]
    },
    tone: (x, y, z, s) => 1 - .25 * Math.max(0, -s) * Math.exp(-sq((y + 12) / 100))
  })
}

function shin(p, accent) {
  p.oval(0, 0, -1, 49, 52, 48, socket, 24, 14)
  p.dial(48, 1, -4, 14.5, trim)
  p.loft([
    [6, 33, 34, 0, 0, .63], [-10, 44, 44, 0, 1, .83],
    [-31, 48, 49, 0, 1], [-61, 51, 54, .5, -4],
    [-104, 55, 60, 1, -11], [-139, 54, 61, 2, -14],
    [-178, 49, 57, 1, -14], [-223, 42, 49, 0, -11],
    [-275, 34, 40, -1, -7], [-325, 28, 34, -1, -4], [-357, 26, 32, 0, -3],
    [-378, 27, 31, 0, -2], [-387, 24, 29, 0, -1, .71], [-391, 18, 22, 0, -1, .6]
  ], ivory, {
    n: 28,
    map: (x, y, z, s, c) => {
      const shin = 3 * Math.max(0, c) ** 12 * Math.exp(-sq((y + 187) / 135))
      return [x, y + 14 * c * Math.exp(-sq((y + 7) / 39)), z + shin]
    }
  })
  // The floating kneecap tilts with the shin and covers the front of the bearing.
  p.loft([[23, 7, 7, 0, 33], [15, 24, 12, 0, 37], [-1, 32, 15, 0, 40],
    [-20, 30, 14, 0, 41], [-40, 20, 9, 0, 44], [-53, 4, 2, 0, 44]],
    satin, { n: 20, round: .86 })
  p.loft([[-355, 26, 32, 0, -3], [-357, 28, 33, 0, -3], [-378, 28.5, 32.8, 0, -2],
    [-380, 26, 31, 0, -2]], charcoal, { steps: 1 })
  p.loft([[-359, 28, 32.7, 0, -3], [-361, 28.6, 33.6, 0, -3],
    [-372, 28.8, 33.4, 0, -2.4], [-374, 28.3, 32.5, 0, -2.4]], accent, { steps: 1 })
}

// Feet are lofted from the heel toward +Z, with the ball of the foot on
// its own bone. The curved underside leaves a small arch clear of the floor.
const alongFoot = (x, z, down) => [x, -down, z]

function ankle(p) {
  p.oval(0, 0, -1, 28, 29, 30, socket)
  p.loft([
    [-55, 1, 1, 0, 33], [-51, 15, 16, 0, 34], [-43, 24, 27, 0, 31],
    [-28, 31, 34, 0, 26], [-9, 34, 36, 0, 23], [9, 35, 35, 0, 21],
    [27, 35, 31, 0, 22], [48, 34, 26, 1, 26], [74, 36, 24, 2, 31],
    [96, 40, 23, 2, 35], [112, 43, 22, 2, 38], [119, 39, 19, 1, 40, .76],
    [122, 27, 14, 1, 40, .68]
  ], satin, {
    n: 28, round: .76,
    map: (x, z, down, s, c) => [
      x + 5 * Math.max(0, -s) * Math.exp(-sq((z - 56) / 32)),
      -down + 5 * Math.max(0, -s) * Math.max(0, c) * Math.exp(-sq((z - 55) / 26)),
      z
    ]
  })
  p.loft([[-52, 11, 2, 0, 51], [-45, 22, 4, 0, 55], [-28, 30, 5, 0, 56],
    [-8, 31, 5, 0, 56], [16, 29, 4, 0, 54], [38, 25, 4, 1, 50],
    [61, 27, 4, 2, 49], [79, 31, 4, 2, 52], [99, 36, 4, 2, 56],
    [113, 38, 4, 2, 57], [119, 28, 3, 2, 56]], trim, { n: 20, round: .68, map: alongFoot })
}

function toe(p) {
  p.oval(1, 5, 4, 42, 20, 27, socket)
  p.loft([[-1, 35, 17, 2, -6, .81], [5, 42, 21, 1, -5],
    [17, 45, 21, 0, -5], [35, 46, 20, -1, -4], [52, 43, 18, -5, -4],
    [65, 36, 16, -10, -5], [76, 25, 12, -15, -5], [82, 13, 7, -17, -6],
    [84, 1, 1, -18, -6]], porcelain, { n: 28, round: .75, map: alongFoot })
  p.loft([[5, 35, 3, 1, 11], [12, 40, 4, 0, 12], [32, 43, 4, -1, 12],
    [55, 38, 3.5, -6, 10], [71, 27, 3, -12, 6], [80, 10, 2, -16, 1]],
    trim, { n: 20, round: .72, map: alongFoot })
}

export function dressRig(rig, id) {
  const accent = id === 'B' ? 0xff9266 : 0x51d9c1
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .58, metalness: .035
  })
  function draw(name, sculpt, sign = 1) {
    const part = new Part(sign)
    sculpt(part, accent)
    return part.attach(rig, name, id, material)
  }
  draw('pelvis', pelvis)
  draw('torso', torso)
  draw('neck', neck)
  draw('head', head)
  const wrists = []
  for (const side of ['l', 'r']) {
    const sign = side === 'l' ? 1 : -1
    draw(side + 'Shoulder', upperArm, sign)
    draw(side + 'Elbow', forearm, sign)
    const mesh = draw(side + 'Wrist', p => hand(p), sign)
    wrists.push({ side, sign, mesh, cache: new Map([['relax', mesh.geometry]]) })
    draw(side + 'Hip', thigh, sign)
    draw(side + 'Knee', shin, sign)
    draw(side + 'Ankle', ankle, sign)
    draw(side + 'Toe', toe, sign)
  }
  // Only geometry changes. Both renderers, the raycaster and the joint picker
  // continue to see the same wrist mesh and actor identity.
  return function refresh(actor) {
    for (const { side, sign, mesh, cache } of wrists) {
      const requested = actor?.hands?.[side]
      const style = gestures.has(requested) ? requested : 'relax'
      let geometry = cache.get(style)
      if (!geometry) {
        const part = new Part(sign)
        hand(part, style)
        geometry = part.geometry()
        cache.set(style, geometry)
      }
      if (geometry !== mesh.geometry) mesh.geometry = geometry
    }
  }
}
