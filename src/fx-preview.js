// The prompt remains untouched. Resolve visual hints once per selection, then
// reuse the small set of switches for every camera move and PNG export.
const names = {
  split: '色散', bloom: '辉光', soft: '柔光', rim: '轮廓光', flare: '镜头眩光',
  leak: '漏光', star: '星芒', bokeh: '散景光斑', rays: '光束', haze: '薄雾', dust: '浮尘',
  sparks: '发光粒子', snow: '飘雪', rain: '雨丝', grain: '胶片颗粒', vignette: '暗角',
  whiteEdge: '亮角', arch: '顶光', base: '底光', front: '顺光', left: '左侧光', right: '右侧光',
  spot: '聚光', hue: '色相偏移', invert: '负片', tint: '偏色',
  warm: '暖调', cool: '冷调', splitTone: '冷暖对照', vintage: '复古', sepia: '棕褐调',
  mono: '黑白', vivid: '高饱和', muted: '低饱和', pastel: '粉彩', hard: '高反差',
  flat: '低反差', bright: '高调', dark: '低调'
}

const tintColors = {
  red: ['红', '#ff5450'], orange: ['橙', '#ff9d42'], yellow: ['黄', '#ffdc50'], gold: ['金', '#ffc150'],
  'yellow green': ['黄绿', '#cddf56'], green: ['绿', '#48de86'], aqua: ['水', '#59e4d3'],
  cyan: ['青', '#43e0f2'], blue: ['蓝', '#559bff'], purple: ['紫', '#a57dfa'],
  violet: ['紫罗兰', '#c480ff'], pink: ['粉', '#ff85bc'], brown: ['棕', '#bb7453']
}

// An optical effect can occur in several catalog groups.
// Look at the actual label and prompt, not the title of the whole category.
const group = new Set(['B', 'C', 'H', 'K', 'L', 'M', 'S', 'X'])
const character = /虹膜|瞳孔|眼睛|眼眸|眼色|发色|美瞳|瞳色|眼部|眼妆|双眼|瞳中|眼中|\b(?:irises|iris|pupils?|eyes?|eyelashes|eyeshadow|eyeliner|hair colou?r)\b/
const normalize = text => String(text || '').slice(0, 1600).toLowerCase()
  .replace(/\d+(?:\.\d+)?::|::|[{}\[\]]/g, ' ').replace(/[_‐‑–—-]/g, ' ').replace(/\s+/g, ' ').trim()

const optical = Object.entries({
  split: /色散|色差|色偏|彩边|紫边|焦前焦后异色|红青轮廓分离|光斑边缘分色|黑白边线虹彩|色彩错位|通道(?:分离|错位|偏移)|\b(?:chromatic (?:dispersion|(?:bokeh )?fringing)|(?:rgb|colou?r|channel) (?:shift|offset|split|separation|fringing)|optical dispersion|purple fringing|red cyan edge fringing|spectral edge fringes|anaglyph)\b|dispersion \(optics\)/,
  bloom: /辉光|泛光|光晕|晕光|高光溢出|朦胧梦幻叠光|乳白雾化|雾晕|橙红光渗|柔和发光|\b(?:halation|(?:soft|diffused|radiant|white|warm|light|outer|inner|filter) glow|glowing light|light halo|glow effect|(?:soft|light|strong|highlight) bloom|bloom effect|orton effect)\b/,
  soft: /柔光|柔焦|柔和光|漫射光|\b(?:soft (?:focus|(?:\w+ ){0,2}light(?:ing)?)|diffused? (?:natural |overcast )?light(?:ing)?)\b/,
  rim: /边缘光|轮廓光|逆光|背光|\b(?:rim light(?:ing)?s?|edge light(?:ing)?|backlit|backlight(?:ing)?|glowing outline)\b/,
  flare: /眩光|耀斑|镜头炫光|镜头鬼影|镜头光晕|镜头光斑|六边形鬼影|串珠光斑|阳光刺眩|画外强光漏入|\b(?:lens flares?|sun flares?|flare lens|anamorphic flare|lens ghost(?:ing)?|lens glare|sun glare|veiling glare|flare ghosts)\b/,
  star: /星芒|\b(?:diffraction spikes?|sunstar|sunburst|starburst|star filter)\b/,
  leak: /漏光|光泄漏|\blight leaks?\b/,
  rays: /体积光|光束|耶稣光|丁达尔|上帝之光|\b(?:volumetric light(?:ing)?|sun ?beams?|god ?rays?|crepuscular rays?|light (?:rays?|beams?|shafts?)|shafts? of light)\b/,
  haze: /薄雾|雾霭|雾气|雾蒙蒙|朦胧雾|薄霾|烟霾|\b(?:haze|mist|misty|fog|foggy|smog)\b/,
  dust: /浮尘|微尘|尘埃|飘尘|尘粒|尘点|扬尘|悬浮灰尘|亮尘|\b(?:dust motes?|dust particles?|airborne dust|floating dust|glowing dust|dust specks?|swirling dust|dust cloud)\b/,
  sparks: /发光粒子|发光颗粒|光粒|光屑|光尘|星屑|火花|火星|余烬|闪光粒子|光点向外消散|漂浮光点|星尘带|逆光金粉|冷光微粒|萤火虫|闪粉|\b(?:sparkles?|sparks?|embers?|fireflies|light specks?|floating lights|glowing dots|(?:light|glowing|luminous|sparkling|floating) (?:(?!dust)\w+ )?particles?)\b/,
  snow: /飘雪|飞雪|落雪|下雪|降雪|雪花飘|暴风雪|细雪粉尘|逆光雪点|前景虚雪|斜飞风雪|\b(?:snowfall|snowing|falling snow|blizzard|snowflakes?|windblown snow|backlit snow)\b/,
  rain: /雨丝|下雨|降雨|飘雨|暴雨|细雨|\b(?:rainfall|raining|rain streaks?|drizzle|heavy rain|falling rain)\b/,
  grain: /胶片颗粒|胶卷颗粒|胶片噪点|颗粒感|颗粒噪点|银盐颗粒|染料颗粒|亮度噪声|高感光度噪点|\b(?:film grain|film noise|silver grain|(?:fine|gentle|subtle|photographic) grain)\b/,
  invert: /胶片负像|反转颜色|\binverted colou?rs?\b/,
  hue: /色相偏移|\bhue shift(?:ing)?\b/
})

export function resolveFx(rows = []) {
  const selected = new Map(), levels = {}
  let gain = 1, side = -1, shape = '', tint = null
  function add(key, slot = key) {
    selected.set(slot, key)
    levels[key] = gain
  }
  for (const row of rows || []) {
    if (!row || row.group && !group.has(row.group) || row.negative || row.target === 'uc') continue
    const raw = row.raw || row.original || ''
    if (/^\s*-\d*\.?\d+::/.test(raw) || /^\s*-\d*\.?\d+::/.test(row.term)) continue
    // Prefer a curated short term to its prose expansion. E.g. "blue hour"
    // may mention a warm lamp as a secondary detail of the scene.
    const term = normalize(row.plain || row.clean || row.term || raw)
    const name = normalize(row.name)
    const text = name + ' ' + term + (!row.plain && raw && raw !== term ? ' ' + normalize(raw) : '')
    if (character.test(name + ' ' + normalize(row.sub)) ||
      (character.test(term) && !/\b(?:lens flare|film grain|rim light(?:ing)?|cat eye bokeh)\b/.test(term))) continue
    if (/^(?:no |without |avoid |negative )/.test(term) || /^(?:无|去除|禁止|关闭|负向)/.test(name)) continue
    if (/深度图|雪花底纹|电视雪花|积尘|脸上灰尘|键盘背光|泛光灯|门缝漏光|门底漏光|舞台侧幕漏光|色度串扰|色块清晰分离/.test(name)) continue
    if (/heat haze|mist (?:blue|pink|grey)|雾蓝|雾灰|雪花图案|樱花吹雪|雪后静谧|snowflake (?:background|pattern)|cherry blossom blizzard|after snowfall/.test(text)) continue
    gain = /轻微|微弱|细颗粒|细微|\b(?:subtle|fine|faint)\b/.test(text) ? .62
      : /重度|强烈|粗颗粒|重胶片|\b(?:strong|heavy|intense)\b/.test(text) ? 1.48 : 1

    for (const [key, pattern] of optical) if (pattern.test(text)) add(key)
    if (/^(?:bloom|glow|glowing|luminous)$/.test(term)) add('bloom')
    if (term === 'dust') add('dust')
    if (/^(?:particles?|glitter)$/.test(term) || name === '粒子') add('sparks')
    if (term === 'snow') add('snow')
    if (term === 'rain') add('rain')
    if (/^(?:grain|grainy)$/.test(term)) add('grain')
    if (/亮色边缘渐隐|\bwhite vignette\b/.test(text)) add('whiteEdge', 'vignette')
    else if (/暗角|边角压暗|边缘压暗|\bvignett(?:e|ing)\b/.test(text)) add('vignette', 'vignette')
    if (/散景|焦外光斑|虚化光斑|光斑虚化|光斑背景|前景大光斑|远处灯海|焦外碎光|\bbokeh\b/.test(text) || name === '光斑') {
      add('bokeh')
      shape = /心形|heart/.test(text) ? 'heart' : /星形|star/.test(text) ? 'star'
        : /多边形|polygon/.test(text) ? 'hex' : /甜甜圈|donut|bubble/.test(text) ? 'ring'
        : /椭圆|anamorphic/.test(text) ? 'oval' : ''
    }

    if (/光从右|右(?:前|后|上|下|偏)?(?:侧|斜|逆|顺|轮廓|侧逆)?光|右侧来光|\b(?:from (?:the )?(?:upper |lower |frame )?right|right (?:side )?light(?:ing)?)\b/.test(text)) side = 1
    if (/光从左|左(?:前|后|上|下|偏)?(?:侧|斜|逆|顺|轮廓|侧逆)?光|左侧来光|\b(?:from (?:the )?(?:upper |lower |frame )?left|left (?:side )?light(?:ing)?)\b/.test(text)) side = -1
    if (/顶光|高位顶照|\b(?:overlighting|overhead light(?:ing)?|light from above)\b/.test(text)) add('arch', 'direction')
    else if (/底光(?!束)|下方打光|\b(?:underlighting|light from below)\b/.test(text)) add('base', 'direction')
    else if (/聚光灯|定点光|圆形追光|\bspotlight\b/.test(text)) add('spot', 'direction')
    else if (/侧光|[左右][上下]斜光|偏顺光|\b(?:side ?light(?:ing)?|(?:key light|light) from (?:the )?(?:upper |lower |frame )?(?:left|right))\b/.test(text)) add(side > 0 ? 'right' : 'left', 'direction')
    else if (/顺光|\b(?:front|frontal) lighting\b/.test(text)) add('front', 'direction')

    const warm = /暖调|暖色|暖光|金色光|金色时刻|琥珀光|\b(?:warm (?:\w+ ){0,3}(?:tone|light|lighting|sunlight|palette|colou?r|glow|temperature)s?|golden (?:hour|sunlight|light(?:ing)?))\b/.test(text)
    const cool = /冷调|冷色|冷光|蓝调|\b(?:blue hour|(?:cool|cold) (?:\w+ ){0,3}(?:tone|lighting|light|palette|colou?r|temperature)s?)\b/.test(text)
    const tone = term.match(/^([a-z]+|yellow green) (?:theme|tone|light(?:ing)?|monochrome|colou?r cast)$/)
    if (tone && Object.hasOwn(tintColors, tone[1])) {
      tint = tintColors[tone[1]]
      add('tint', 'palette')
    }
    else if (/黑白(?:照片|摄影|画面|色调|滤镜|灰度|灰阶|银盐)|灰度|\b(?:black (?:and|&) white|gr[ea]yscale)\b/.test(text)
      || /^(?:near )?monochrom(?:e|atic)$/.test(term) || name === '黑白') add('mono', 'palette')
    else if (/棕褐调|褐色调|怀旧褐|茶褐色|\bsepia\b/.test(text)) add('sepia', 'palette')
    else if (/复古(?:色|调|画风|胶片|相片|照片|滤镜)|怀旧(?:色|胶片)|褪色老照片|\b(?:retro|vintage) (?:colou?rs?|artstyle|film|photograph|photo|filter|tones?|palette)|\bfaded (?:postcard|film) colou?rs?\b/.test(text) || /^(?:retro|vintage)(?: \(?style\)?)?$/.test(term) || name === '复古') add('vintage', 'palette')
    else if (warm && cool || /冷暖|冷.{1,3}暖|暖.{1,3}冷|双色光|青橙分级|蓝金分级|\b(?:dual colou?r lighting|cold warm contrast|blend of cool and warm|teal and orange)\b/.test(text)) add('splitTone', 'palette')
    else if (warm) add('warm', 'palette')
    else if (cool) add('cool', 'palette')
    if (/低饱和|去饱和|降饱和|\b(?:low saturation|desaturated|desaturation|muted (?:\w+ )?(?:colou?rs?|tones?|palette)|restrained colou?rs?)\b/.test(text)) add('muted', 'chroma')
    else if (/高饱和|浓艳|鲜艳色|\b(?:high saturation|saturated colou?rs?|vivid (?:colou?rs?|palette)|vibrant colou?rs?)\b/.test(text) || /^(?:vibrant|saturated|colou?rful)$/.test(term)) add('vivid', 'chroma')
    else if (/粉彩色|粉彩调|马卡龙色|\bpastel (?:colou?rs?|tones?|palette)\b/.test(text)) add('pastel', 'chroma')
    if (/高反差|高对比|强对比|明暗对照|\b(?:(?:strong|high|dramatic|stark) contrast|chiaroscuro)\b/.test(text)) add('hard', 'contrast')
    if (/低反差|低明暗反差|低对比|弱对比|\b(?:low|gentle|restrained|subdued) contrast\b/.test(text)) add('flat', 'contrast')
    if (/高调光|高调照明|过曝|曝光过度|\b(?:high key|overexposed|overexposure)\b/.test(text)) add('bright', 'exposure')
    if (/低调光|低调照明|欠曝|曝光不足|\b(?:low key|underexposed|underexposure|dim light(?:ing)?)\b/.test(text)) add('dark', 'exposure')
  }
  if (selected.get('palette') === 'mono') {
    selected.delete('chroma')
    selected.delete('split')
    selected.delete('hue')
  }
  const keys = [...selected.values()]
  const labels = keys.map(k => k === 'tint' ? tint[0] + '色调' : names[k])
  const staticLayer = keys.some(k => !/^(?:split|bloom|soft|rim|hue|invert|mono|vivid|muted|hard|flat|bright|dark|sepia)$/.test(k))
  return { names: labels, levels, side, shape, staticLayer, tintColor: tint?.[1], ...Object.fromEntries(keys.map(k => [k, true])) }
}

const buffers = new Map()
function buffer(id, width, height) {
  if (!buffers.has(id)) buffers.set(id, document.createElement('canvas').getContext('2d'))
  const ctx = buffers.get(id)
  if (ctx.canvas.width !== width) ctx.canvas.width = width
  if (ctx.canvas.height !== height) ctx.canvas.height = height
  return ctx
}

function grading(fx, s) {
  const filters = []
  if (fx.invert) filters.push('invert(' + Math.min(1, s) + ')')
  if (fx.hue) filters.push('hue-rotate(' + Math.round(38 * s) + 'deg)')
  if (fx.mono) filters.push('grayscale(' + Math.min(1, s) + ')')
  if (fx.sepia) filters.push('sepia(' + Math.min(1, .82 * s) + ')')
  if (fx.vintage) filters.push('sepia(' + .36 * s + ')')
  const sat = fx.vivid ? .84 : fx.muted ? -.60 : fx.pastel ? -.30 : fx.vintage ? -.12 : 0
  const contrast = fx.hard ? .29 : fx.flat ? -.25 : fx.vintage ? -.13 : fx.pastel ? -.10 : 0
  const light = fx.bright ? .29 : fx.dark ? -.29 : fx.pastel ? .11 : 0
  if (sat) filters.push('saturate(' + Math.max(0, 1 + sat * s) + ')')
  if (contrast) filters.push('contrast(' + (1 + contrast * s) + ')')
  if (light) filters.push('brightness(' + (1 + light * s) + ')')
  return filters.join(' ') || 'none'
}

// Isolate three channels with multiply, add them back with tiny opposite
// displacements. A shared inset keeps the outermost pixels fully sampled.
function dispersion(ctx, w, h, s, dense) {
  const scale = Math.min(1, Math.sqrt((dense ? 235000 : 1200000) / (w * h)))
  const a = Math.ceil(w * scale), b = Math.ceil(h * scale)
  const single = buffer('channel', a, b), rgb = buffer('rgb', a, b)
  rgb.clearRect(0, 0, a, b)
  const shift = Math.max(1.35, Math.min(a, b) * .0042) * Math.min(2, s)
  for (const [color, d] of [['#f00', 1], ['#0f0', 0], ['#00f', -1]]) {
    single.globalCompositeOperation = 'source-over'
    single.fillStyle = '#000'
    single.fillRect(0, 0, a, b)
    single.drawImage(ctx.canvas, -shift + d * shift, -shift * .25, a + 2 * shift, b + shift * .5)
    single.globalCompositeOperation = 'multiply'
    single.fillStyle = color
    single.fillRect(0, 0, a, b)
    rgb.globalCompositeOperation = 'lighter'
    rgb.drawImage(single.canvas, 0, 0)
  }
  ctx.globalAlpha = Math.min(.88, .68 * s)
  ctx.drawImage(rgb.canvas, 0, 0, w, h)
  ctx.globalAlpha = 1
}

// Work on a small pyramid level for diffusion and edge light. This also
// bounds blur cost when the original comes from a high-DPI WebGL viewport.
function diffusion(ctx, w, h, fx, s, dense) {
  const k = Math.min(1, (dense ? 220 : 360) / Math.max(w, h))
  const a = Math.ceil(w * k), b = Math.ceil(h * k)
  const low = buffer('down', a, b), glow = buffer('diffuse', a, b)
  low.clearRect(0, 0, a, b)
  low.drawImage(ctx.canvas, 0, 0, a, b)
  glow.save()
  glow.fillStyle = '#000'
  glow.fillRect(0, 0, a, b)
  if (fx.rim) {
    const offset = Math.max(1.5, Math.min(a, b) * .0075)
    glow.drawImage(low.canvas, -fx.side * offset, offset * .72)
    glow.globalCompositeOperation = 'difference'
    glow.drawImage(low.canvas, 0, 0)
    glow.globalCompositeOperation = 'screen'
  }
  if (fx.bloom || fx.soft) {
    const radius = Math.max(1, Math.min(a, b) * (fx.soft ? .012 : .025))
    glow.filter = (fx.bloom ? 'contrast(170%) brightness(130%) ' : 'brightness(106%) ') + 'blur(' + radius + 'px)'
    glow.drawImage(low.canvas, 0, 0)
    glow.filter = 'none'
  }
  glow.globalCompositeOperation = 'screen'
  glow.drawImage(low.canvas, 0, 0)
  glow.restore()
  ctx.globalAlpha = Math.min(.75, s * (fx.bloom ? .43 * fx.levels.bloom : fx.soft ? .31 * fx.levels.soft : .57 * fx.levels.rim))
  ctx.drawImage(glow.canvas, 0, 0, w, h)
  ctx.globalAlpha = 1
}

// A fixed field of samples stays still while dragging, resizing or exporting.
function random(seed) {
  return () => {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0
    return (seed >>> 0) / 4294967296
  }
}

function radial(ctx, x, y, rx, ry, color, alpha, stops) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(rx, ry)
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  for (const [r, opacity] of stops) g.addColorStop(r, 'rgba(' + color + ',' + opacity * alpha + ')')
  ctx.fillStyle = g
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

const halo = [[0, 1], [.13, .66], [.48, .18], [1, 0]]
const lens = [[0, .14], [.63, .22], [.8, .72], [.85, .83], [1, 0]]
const disc = [[0, .78], [.54, .72], [.71, .88], [.86, .43], [1, 0]]
const gold = '255,209,143', ice = '156,223,255', ivory = '255,248,225'

function keyLight(ctx, w, h, fx) {
  if (fx.front || fx.spot) {
    if (fx.spot) radial(ctx, .5 * w, .39 * h, .64 * w, .73 * h, '6,13,27', .66, [[0, 0], [.33, 0], [.7, .7], [1, 1]])
    radial(ctx, .5 * w, .32 * h, .84 * w, .75 * h, ivory, fx.spot ? .39 : .30, halo)
  } else if (fx.left || fx.right || fx.arch || fx.base) {
    const g = fx.left || fx.right ? ctx.createLinearGradient(fx.left ? 0 : w, 0, fx.left ? w : 0, 0)
      : ctx.createLinearGradient(0, fx.base ? h : 0, 0, fx.base ? 0 : h)
    g.addColorStop(0, '#fff6d975')
    g.addColorStop(.41, '#fff7e524')
    g.addColorStop(.5, '#fff5de00')
    g.addColorStop(.63, '#07102449')
    g.addColorStop(1, '#071024a8')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
}

function incident(ctx, w, h, fx) {
  const m = Math.min(w, h), color = fx.cool ? ice : gold
  ctx.save()
  if (fx.side > 0) { ctx.translate(w, 0); ctx.scale(-1, 1) }
  if (fx.leak) {
    radial(ctx, -.05 * w, .48 * h, .48 * w, .95 * h, '255,92,42', .57, halo)
    radial(ctx, .012 * w, .31 * h, .12 * w, .62 * h, gold, .45, halo)
  }
  if (fx.rays) {
    radial(ctx, .11 * w, -.04 * h, .75 * w, .83 * h, color, .45, halo)
    for (const [slope, width, alpha] of [[.1, .035, .08], [.27, .13, .16], [.46, .03, .15], [.61, .09, .12], [.87, .025, .08]]) {
      ctx.save()
      ctx.translate(.09 * w, -.16 * h)
      ctx.transform(1, 0, slope * w / h, 1, 0, 0)
      const g = ctx.createLinearGradient(0, 0, 0, 1.04 * h)
      g.addColorStop(0, 'rgba(' + ivory + ',' + alpha + ')')
      g.addColorStop(1, 'rgba(' + ivory + ',0)')
      ctx.fillStyle = g
      ctx.globalAlpha = .18
      for (let i = 0; i < 7; i++) {
        const taper = .56 + .16 * i
        ctx.beginPath()
        ctx.moveTo(-.012 * w * taper, 0)
        ctx.lineTo(.012 * w * taper, 0)
        ctx.lineTo(width * w * taper, 1.04 * h)
        ctx.lineTo(-width * w * taper, 1.04 * h)
        ctx.fill()
      }
      ctx.restore()
    }
  }
  if (fx.star) {
    ctx.save()
    ctx.translate(.17 * w, .145 * h)
    radial(ctx, 0, 0, .22 * m, .22 * m, ivory, .7, halo)
    for (let i = 0; i < 4; i++) {
      radial(ctx, 0, 0, (i % 2 ? .19 : .31) * m, .007 * m, ivory, .94, halo)
      ctx.rotate(Math.PI / 4)
    }
    ctx.restore()
  }
  if (fx.flare) {
    ctx.globalAlpha = Math.min(1, .82 * fx.levels.flare)
    const x = .17 * w, y = .145 * h
    radial(ctx, x, y, .51 * m, .51 * m, color, .54, halo)
    radial(ctx, x, y, .10 * m, .10 * m, ivory, .92, halo)
    radial(ctx, x, y, .50 * w, .009 * m, ivory, .84, halo)
    radial(ctx, x, y, .024 * m, .024 * m, '255,255,255', .96, disc)
    for (const [d, r, a, rgb] of [[.18, .025, .31, gold], [.51, .074, .16, ice], [1.24, .037, .23, gold], [1.61, .08, .17, ice], [1.95, .162, .13, gold]]) {
      radial(ctx, x + (.5 * w - x) * d, y + (.5 * h - y) * d, r * m, r * m, rgb, a, lens)
    }
  }
  ctx.restore()
}

function lightDisc(ctx, x, y, r, color, alpha, shape) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(shape === 'oval' ? r * .63 : r, r)
  if (shape === 'heart' || shape === 'star' || shape === 'hex') {
    ctx.beginPath()
    if (shape === 'heart') {
      ctx.moveTo(0, .95)
      ctx.bezierCurveTo(-1.94, -.21, -.67, -1.58, 0, -.58)
      ctx.bezierCurveTo(.67, -1.58, 1.94, -.21, 0, .95)
    } else {
      const n = shape === 'hex' ? 6 : 10
      for (let i = 0; i < n; i++) {
        const a = Math.PI * 2 * i / n, d = n === 10 && i % 2 ? .5 : 1
        ctx.lineTo(Math.sin(a) * d, -Math.cos(a) * d)
      }
    }
    ctx.closePath()
    ctx.clip()
  }
  radial(ctx, 0, 0, 1, 1, color, alpha, shape === 'ring' ? lens : disc)
  ctx.restore()
}

function particles(ctx, w, h, type, shape) {
  const [count, seed] = { bokeh: [27, 6], dust: [138, 11], sparks: [56, 51], snow: [112, 30], rain: [154, 73] }[type]
  const rand = random(seed), m = Math.min(w, h)
  for (let i = 0; i < count; i++) {
    const u = rand(), v = rand(), z = rand() ** 2
    const x = u * w, y = v * h
    const outer = Math.min(1, .30 + 1.8 * Math.abs(u - .5) + .30 * Math.abs(v - .5))
    if (type === 'bokeh') {
      const r = m * (.012 + .054 * z)
      lightDisc(ctx, x, y, r, rand() > .56 ? ice : gold, outer * (.14 + .37 * rand()), shape)
    } else if (type === 'rain') {
      const length = m * (.013 + z * .064)
      ctx.strokeStyle = 'rgba(205,229,255,' + (.12 + .26 * rand()) * outer + ')'
      ctx.lineWidth = Math.max(.6, m * (.0008 + .0015 * z))
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x - length * .28, y + length)
      ctx.stroke()
    } else {
      const snow = type === 'snow', spark = type === 'sparks'
      const color = snow ? '237,247,255' : spark && rand() > .5 ? ice : gold
      const r = Math.max(.92, m * (.0012 + z * (snow ? .008 : spark ? .0036 : .0033)))
      const opacity = outer * (.4 + .59 * rand())
      if (spark) {
        radial(ctx, x, y, r * 5, r * 5, color, opacity * .65, halo)
        if (i % 6 === 0) {
          radial(ctx, x, y, r * .5, r * 4, ivory, opacity, halo)
          radial(ctx, x, y, r * 3.2, r * .5, ivory, opacity, halo)
        }
      }
      radial(ctx, x, y, r, r, spark ? ivory : color, opacity, z > .78 ? halo : disc)
    }
  }
}

function grain(ctx, w, h, gain) {
  const n = 192
  const tile = buffer('grain', n, n)
  if (!tile.ready) {
    const noise = tile.createImageData(n, n), rand = random(100)
    for (let i = 0; i < noise.data.length; i += 4) {
      const f = rand() + rand() - 1
      noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = f > 0 ? 255 : 0
      noise.data[i + 3] = Math.round(Math.abs(f) * 30)
    }
    tile.putImageData(noise, 0, 0)
    tile.ready = true
  }
  ctx.globalAlpha = Math.min(1, gain * .64)
  ctx.fillStyle = ctx.createPattern(tile.canvas, 'repeat')
  ctx.fillRect(0, 0, w, h)
}

let overlayKey
function overlay(w, h, fx) {
  const scale = Math.min(1, Math.sqrt(2300000 / (w * h)))
  w = Math.ceil(w * scale)
  h = Math.ceil(h * scale)
  const key = [w, h, fx.side, fx.shape, fx.tintColor, ...fx.names, JSON.stringify(fx.levels)].join('|')
  const ctx = buffer('overlay', w, h)
  if (overlayKey === key) return ctx.canvas
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  if (fx.warm || fx.cool || fx.splitTone || fx.tint || fx.vintage || fx.pastel) {
    const g = ctx.createLinearGradient(0, 0, .6 * w, h)
    if (fx.tint) { g.addColorStop(0, fx.tintColor + '58'); g.addColorStop(1, fx.tintColor + '24') }
    if (fx.warm) { g.addColorStop(0, '#ffcb8059'); g.addColorStop(1, '#ff86480f') }
    if (fx.cool) { g.addColorStop(0, '#74caff48'); g.addColorStop(1, '#3256a324') }
    if (fx.splitTone) { g.addColorStop(0, '#ffbf7075'); g.addColorStop(1, '#38cbd74d') }
    if (fx.vintage) { g.addColorStop(0, '#ffc57738'); g.addColorStop(1, '#90484726') }
    if (fx.pastel) { g.addColorStop(.37, '#ffd7df34'); g.addColorStop(.88, '#e9e0ff32') }
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
  if (fx.haze) radial(ctx, .3 * w, .67 * h, 1.35 * w, .6 * h, '210,227,240', .37, halo)
  keyLight(ctx, w, h, fx)
  incident(ctx, w, h, fx)
  for (const k of ['bokeh', 'dust', 'rain', 'snow', 'sparks']) if (fx[k]) particles(ctx, w, h, k, fx.shape)
  if (fx.vignette || fx.whiteEdge) {
    const strength = .67 * (fx.vignette ? fx.levels.vignette : fx.levels.whiteEdge)
    radial(ctx, .5 * w, .49 * h, .71 * w, .71 * h, fx.vignette ? '4,7,15' : ivory, strength, [[0, 0], [.36, 0], [.67, .34], [1, 1]])
  }
  if (fx.grain) grain(ctx, w, h, fx.levels.grain)
  ctx.restore()
  overlayKey = key
  return ctx.canvas
}

// dest is the separate, pointer-transparent canvas below the editing handles.
// The source is only read once. source-atop preserves the original alpha,
// including translucent edges when a transparent PNG is being exported.
export function paintFx(dest, source, rect, fx, strength = 1) {
  if (!dest || !source || dest === source) return
  const { width, height } = source
  if (dest.width !== width) dest.width = width
  if (dest.height !== height) dest.height = height
  const out = dest.getContext('2d')
  out.save()
  out.setTransform(1, 0, 0, 1, 0, 0)
  out.clearRect(0, 0, width, height)
  out.globalAlpha = 1
  out.globalCompositeOperation = 'source-over'
  out.filter = 'none'
  const dx = width / rect.width, dy = height / rect.height
  const x = Math.max(0, Math.ceil(rect.x * dx - 1e-6)), y = Math.max(0, Math.ceil(rect.y * dy - 1e-6))
  const w = Math.min(width, Math.floor((rect.x + rect.w) * dx + 1e-6)) - x
  const h = Math.min(height, Math.floor((rect.y + rect.h) * dy + 1e-6)) - y
  const s = Number.isFinite(strength) ? Math.max(0, Math.min(2, strength)) : 1
  if (w > 0 && h > 0) {
    if (!fx?.names?.length || !s) out.drawImage(source, x, y, w, h, x, y, w, h)
    else if (!fx.staticLayer && !fx.split && !fx.bloom && !fx.soft && !fx.rim) {
      out.filter = grading(fx, s)
      out.drawImage(source, x, y, w, h, x, y, w, h)
    }
    else {
      // For a dense live stack lower only the optical layers' working size.
      // A frame-filling export always uses the regular, higher-resolution pass.
      const dense = fx.names.length > 7 && (w < width || h < height)
      const frame = buffer('frame', w, h)
      frame.globalCompositeOperation = 'copy'
      frame.drawImage(source, x, y, w, h, 0, 0, w, h)
      frame.globalCompositeOperation = 'source-atop'
      if (fx.bloom || fx.soft || fx.rim) diffusion(frame, w, h, fx, s, dense)
      if (fx.split) dispersion(frame, w, h, s * fx.levels.split, dense)
      if (fx.staticLayer) {
        const field = overlay(w, h, fx)
        const amount = s * (fx.names.length > 7 ? .76 : 1)
        frame.globalAlpha = Math.min(1, amount)
        frame.drawImage(field, 0, 0, w, h)
        if (amount > 1) {
          frame.globalAlpha = amount - 1
          frame.drawImage(field, 0, 0, w, h)
        }
        frame.globalAlpha = 1
      }
      out.filter = grading(fx, s)
      out.drawImage(frame.canvas, x, y)
    }
  }
  out.restore()
}
