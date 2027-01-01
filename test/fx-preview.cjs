// Run node test/fx-preview.cjs from the project directory. No server needed.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { buildSync } = require('esbuild')
const { open, base } = require('./env.cjs')

const tags = ['purple fringing', 'soft lighting', 'bloom', 'rim light', 'lens flare',
  'light leak', 'bokeh', 'god rays', 'atmospheric haze', 'dust motes', 'glowing particles',
  'snowing', 'heavy rain', 'film grain', 'vignette', 'warm lighting', 'cool color palette',
  'teal and orange', 'retro (style)', 'sepia', 'monochrome', 'high saturation', 'muted colors',
  'pastel colors', 'high contrast', 'low contrast', 'high-key lighting', 'low-key lighting',
  'starburst', 'white vignette', 'overlighting', 'underlighting', 'front lighting', 'light from the left',
  'light from the right', 'spotlight', 'hue shifting', 'inverted colors', 'purple theme',
  'heart-shaped bokeh', 'star-shaped bokeh', 'polygonal bokeh', 'cat-eye bokeh', 'anamorphic bokeh']

async function labels() {
  const { resolveFx } = await import(pathToFileURL(path.join(base, 'src/fx-preview.js')))
  const list = (...terms) => resolveFx(terms.map(term => ({ term, group: 'X' }))).names
  for (const tag of tags) assert.ok(list(tag).length, tag)
  assert.deepEqual(list('1.2::purple_fringing::', 'purple fringing', 'soft_light'), ['色散', '柔光'])
  assert.deepEqual(list('warm light', 'cool lighting', 'soft bloom'), ['冷调', '辉光'])
  assert.deepEqual(list('desaturated', 'vivid colors', 'grayscale'), ['黑白'])
  assert.deepEqual(list('blue theme', 'light from the left', 'light from the right'), ['蓝色调', '右侧光'])
  assert.deepEqual(list('vignette', 'white vignette'), ['亮角'])
  assert.deepEqual(list('red-cyan edge fringing', 'film halation', 'sun glare'), ['色散', '辉光', '镜头眩光'])
  assert.deepEqual(list('glowing eyes', 'saturated blue iris', 'warm eye color', 'rainbow pupils',
    'snow leopard', 'cherry blossoms in bloom', 'hair color', 'warm smile', 'iris glow', 'fish-eye lens',
    'no film grain', '-0.6::vignette::'), [])
  assert.deepEqual(resolveFx([
    { group: 'E', name: '蓝色虹膜', term: 'cool colors' },
    { group: 'X', name: '发光眼睛', term: 'glowing' },
    { group: 'L', sub: '虹膜颜色', term: 'warm colors' },
    { group: 'R', term: 'vignette' }, { group: 'K', raw: '1.1::lens_flare::' },
    { group: 'M', name: '胶片颗粒' }, { group: 'S', name: '暗角' }
  ]).names, ['镜头眩光', '胶片颗粒', '暗角'])
  const large = Array.from({ length: 3000 }, (_, i) => ({ group: 'X', term: tags[i % tags.length] }))
  const fx = resolveFx(large)
  assert.equal(fx.names.length, new Set(fx.names).size)
  assert.ok(fx.names.length < tags.length)
  {
    const data = require('./packed.cjs')()
    const { rows } = data
    const iris = rows.filter(row => /虹膜|发光双眼|瞳孔|瞳色|美瞳/.test(row.name))
    assert.deepEqual(resolveFx(iris).names, [])
    const actual = resolveFx(rows)
    assert.ok(actual.names.length > 12 && actual.names.length < 30)
    const library = await import(pathToFileURL(path.join(base, 'src/deck.js')))
    library.registerLibrary(data)
    const deck = library.emptyDeck()
    const chosen = rows.filter(row => row.group === 'X' && ['高光紫边', '亮部乳白雾化', '心形散景', '飘雪'].includes(row.name))
    if (chosen.length) {
      library.addRows(deck, chosen, 'base')
      const picked = resolveFx(library.makeSelection(deck).fxRows)
      assert.ok(picked.split && picked.bloom && picked.snow && picked.shape === 'heart')
      for (const item of deck.items) item[3] = -.4
      assert.equal(resolveFx(library.makeSelection(deck).fxRows).names.length, 0)
    }
    console.log('catalog rows', rows.length, 'resolved to', actual.names.length, 'effects')
  }
}

// This block is bundled as an ES module for the browser. The test reads back
// a separate snapshot, so its readbacks never change the source renderer.
function run({ mode, tags }) {
  const { makeStudio, frameRect, fit, fresh, addB, resolveFx, paintFx } = window.fxAPI
  const canvas = () => document.createElement('canvas')
  const source = canvas(), dest = canvas()
  const studio = makeStudio(source, mode === 'canvas')
  if (!!studio.renderer !== (mode === 'webgl')) throw Error('Unexpected renderer ' + mode)
  const scene = fresh()
  const cam = scene.cam
  cam.az = 21
  cam.el = 8
  const effects = terms => resolveFx(terms.map(term => ({ group: 'X', term })))
  const stack = effects(tags.filter(tag => !['monochrome', 'low-key lighting', 'low contrast', 'muted colors', 'pastel colors'].includes(tag)))
  const read = image => {
    const tmp = canvas()
    tmp.width = image.width
    tmp.height = image.height
    const c = tmp.getContext('2d', { willReadFrequently: true })
    c.drawImage(image, 0, 0)
    return c.getImageData(0, 0, tmp.width, tmp.height).data
  }
  const verify = (original, frame, fx, amount = 1) => {
    const before = read(original)
    paintFx(dest, original, frame, fx, amount)
    const after = read(dest), check = read(original)
    const w = original.width, h = original.height
    if (dest.width !== w || dest.height !== h) throw Error('Mismatched DPR')
    const x0 = Math.ceil(frame.x * w / frame.width - 1e-6), y0 = Math.ceil(frame.y * h / frame.height - 1e-6)
    const x1 = Math.floor((frame.x + frame.w) * w / frame.width + 1e-6)
    const y1 = Math.floor((frame.y + frame.h) * h / frame.height + 1e-6)
    let changed = 0, total = 0, alphaErrors = 0, semis = 0, maxDelta = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      for (let c = i; c < i + 4; c++) if (before[c] !== check[c]) throw Error('Source modified')
      if (x < x0 || y < y0 || x >= x1 || y >= y1) {
        if (after[i + 3]) throw Error('Leak outside crop at ' + [x, y])
        continue
      }
      const delta = Math.abs(before[i + 3] - after[i + 3])
      if (delta) { alphaErrors++; maxDelta = Math.max(maxDelta, delta) }
      if (before[i + 3] > 0 && before[i + 3] < 255) semis++
      if (before[i + 3] && (before[i] !== after[i] || before[i + 1] !== after[i + 1] || before[i + 2] !== after[i + 2])) changed++
      total++
    }
    if (alphaErrors) throw Error('Alpha mismatch ' + JSON.stringify({ alphaErrors, semis, maxDelta, total }))
    if (amount && fx.names.length ? !changed : changed) throw Error('Wrong pixel delta ' + [fx.names, changed])
    return { semis, changed, total }
  }
  const rect = frameRect(491, 361, 3 / 4)
  fit(cam, studio.sync(scene.actors))
  studio.draw(cam, rect, { pixelRatio: 1.5, grid: true })
  const opaque = verify(source, rect, stack)
  verify(source, rect, stack, 0)
  verify(source, rect, effects([]))
  for (const term of tags) verify(source, rect, effects([term]))
  studio.draw(cam, rect, { pixelRatio: 1.25, transparent: true })
  const transparent = verify(source, rect, stack)
  const test = canvas()
  test.width = 256
  test.height = 256
  const t = test.getContext('2d')
  for (let i = 0; i < 256; i++) {
    t.fillStyle = 'rgba(100,190,255,' + i / 255 + ')'
    t.fillRect(i, 0, 1, 256)
  }
  const alpha = verify(test, frameRect(256, 256, 1, true), stack)
  verify(test, frameRect(256, 256, 1, true), stack, 2)
  for (const term of ['monochrome', 'warm colors', 'lens flare', 'bloom', 'vignette']) {
    verify(test, frameRect(256, 256, .75), effects([term]))
  }
  const scenarios = [[], ['purple fringing'], ['bloom', 'soft lighting', 'warm colors'],
    ['lens flare', 'light particles'], ['film grain', 'sepia', 'vignette'], ['monochrome', 'high contrast'],
    ['snowing', 'cool light'], ['bokeh', 'glowing particles', 'floating dust'], ['volumetric lighting', 'dust motes'],
    ['light from the right', 'starburst', 'purple theme'], ['backlighting', 'light leak', 'heart-shaped bokeh'],
    ['purple fringing', 'flare lens', 'glowing particles', 'soft glow', 'film grain', 'vignette', 'blue hour']]
  const sheet = canvas(), sw = 315, sh = 420, full = frameRect(sw, sh, sw / sh, true)
  sheet.width = sw * 4
  sheet.height = sh * 3
  const sheetCtx = sheet.getContext('2d')
  studio.draw(cam, full, { grid: true })
  scenarios.forEach((terms, i) => {
    paintFx(dest, source, full, effects(terms))
    sheetCtx.drawImage(dest, (i % 4) * sw, Math.floor(i / 4) * sh)
  })
  addB(scene)
  fit(cam, studio.sync(scene.actors))
  const performanceRect = frameRect(1280, 800, 3 / 4)
  studio.draw(cam, performanceRect, { grid: true, pixelRatio: 1.25 })
  const timings = []
  // Force the deferred Canvas 2D commands to finish with a single-pixel read.
  const probe = canvas().getContext('2d', { willReadFrequently: true })
  for (const selection of [effects([]), effects(['film grain', 'vignette', 'bokeh']), stack]) {
    const samples = []
    for (let i = 0; i < 25; i++) {
      const start = performance.now()
      paintFx(dest, source, performanceRect, selection)
      probe.drawImage(dest, 800, 500, 1, 1, 0, 0, 1, 1)
      probe.getImageData(0, 0, 1, 1)
      if (i > 4) samples.push(performance.now() - start)
    }
    samples.sort((a, b) => a - b)
    timings.push({ effects: selection.names.length, median: +samples[10].toFixed(2), p90: +samples[18].toFixed(2) })
  }
  studio.clean()
  return { mode, opaque, transparent, alpha, timings, image: sheet.toDataURL() }
}

async function main() {
  await labels()
  const bundle = buildSync({
    stdin: { resolveDir: path.join(base, 'src'), contents: [
      'import { makeStudio } from "./studio.js"',
      'import { frameRect, fit } from "./camera.js"',
      'import { fresh, addB } from "./state.js"',
      'import { resolveFx, paintFx } from "./fx-preview.js"',
      'window.fxAPI = { makeStudio, frameRect, fit, fresh, addB, resolveFx, paintFx }'
    ].join('\n') },
    write: false, bundle: true, format: 'iife', target: 'es2020'
  }).outputFiles[0].text
  for (const mode of ['canvas', 'webgl', 'software']) {
    const browser = await open(mode === 'software' ? 'sw' : mode === 'webgl')
    try {
      const page = await browser.newPage()
      await page.route('**/*', route => route.abort())
      await page.addScriptTag({ content: bundle })
      if (mode === 'webgl' && !await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
        console.log('Default WebGL unavailable. Checking with SwiftShader.')
        continue
      }
      const { image, ...result } = await page.evaluate(run, { mode: mode === 'software' ? 'webgl' : mode, tags })
      fs.writeFileSync(path.join(base, '_temp', 'fx-preview-' + mode + '.png'), Buffer.from(image.split(',')[1], 'base64'))
      console.log({ ...result, mode })
    } finally { await browser.close() }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
