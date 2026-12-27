/**
 * Measures frame rate, GPU time, and main thread time in fixed scenarios, in headless Chromium on the real GPU.
 * The window is 1920x960, and frames run as fast as they can. A screen's refresh cap hides the true cost, because the
 * graphics card slows its clock whenever it has time to spare. --capped draws at 60 Hz as a monitor would.
 *
 * Usage:
 *   bun tools/bench.mjs --label before [--quality medium] [--capped] [scenario ...]
 *   bun tools/bench.mjs --table before after
 *   bun tools/bench.mjs --check [scenario ...]
 *
 * --check fails when a scenario goes over its budget, and names what draws the most there. Run it before you land
 * anything visible. It takes under two minutes. A scene over its budget runs up to three times, and the best run counts.
 *
 * Results go to claude-scratchpad/bench/<label>-<quality>.json. Scenarios merge into that file, so run them in groups.
 * Run alone on the GPU, because a second browser halves every number. BASE sets the dev server address.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

/**
 * A place and how to stress it. hour is local time. to makes it a drive from at to to at speed metres a second.
 * weather is a state name from src/game/weather.ts, and stars is the wanted level. yaw keeps the hero off the roads,
 * such as in the lake, and turns the camera that way.
 */
const SCENARIOS = {
  chowk: { at: [62, -350], hour: 10 },
  bazaar: { at: [330, -470], hour: 17 },
  delhi: { at: [1170, -1000], hour: 11 },
  suraj: { at: [1280, -340], hour: 11 },
  fateh: { at: [-540, -2330], hour: 17.6 },
  lake: { at: [-235, -400], yaw: Math.PI / 2, hour: 16.5 },
  sukhadia: { at: [808, -2700], hour: 13 },
  airport: { at: [21400, -4700], hour: 8 },
  rainNight: { at: [230, -570], hour: 21, weather: 'monsoon' },
  drive: { at: [420, -1190], to: [1500, 900], speed: 25, hour: 16.5 },
  highway: { at: [3300, -5600], to: [5200, 4200], speed: 33, hour: 12 },
  chase: { at: [660, -1540], to: [1280, -340], speed: 20, hour: 18.6, stars: 3 }
}

/**
 * The most a frame may hold on medium at 1920x960: thousands of triangles, draw calls, and graphics card ms.
 * A 75 Hz screen leaves 13.3 ms a frame, so the aim for every scene is 10 ms. These only ever go down.
 */
const BUDGETS = {
  chowk: [1000, 250, 14],
  bazaar: [600, 250, 11.6],
  fateh: [1050, 400, 13.2],
  lake: [650, 220, 11],
  delhi: [550, 300, 11],
  suraj: [550, 250, 11],
  rainNight: [800, 250, 14.8],
  drive: [850, 400, 12.5]
}

const args = process.argv.slice(2)
const flag = name => {
  const i = args.indexOf(`--${name}`)
  if (i < 0) return null
  return args.splice(i, 2)[1]
}
const dir = path.resolve(import.meta.dirname, '../claude-scratchpad/bench')
const fileOf = (label, quality) => path.join(dir, `${label}-${quality}.json`)
const quality = flag('quality') ?? 'medium'

if (args[0] === '--table') {
  table(args.slice(1))
  process.exit(0)
}
const check = args.includes('--check')
if (check && quality !== 'medium') throw new Error('Budgets exist for medium only.')
if (check) args.splice(args.indexOf('--check'), 1)
const capped = args.includes('--capped')
if (capped) args.splice(args.indexOf('--capped'), 1)
const label = flag('label') ?? (check ? 'check' : 'run')
const names = args.length ? args : Object.keys(check ? BUDGETS : SCENARIOS)
const known = check ? BUDGETS : SCENARIOS
for (const n of names)
  if (!known[n]) throw new Error(`No ${check ? 'budget' : 'scenario'} is called ${n}.`)

/** Prints one row per scenario, with each label's figures side by side. */
function table(labels) {
  const runs = labels.map(l => JSON.parse(readFileSync(fileOf(l, quality), 'utf8')))
  const cols = ['fps', 'low1', 'long', 'gpuMs', 'cpuMs', 'calls', 'tris']
  console.log(
    `| Scenario (${quality}) | ${cols.map(c => `${c} ${labels.join(' / ')}`).join(' | ')} |`
  )
  console.log(`| --- | ${cols.map(() => '---').join(' | ')} |`)
  for (const n of Object.keys(SCENARIOS)) {
    if (!runs.some(r => r[n])) continue
    const cell = c =>
      runs
        .map(r => {
          const v = r[n]?.[c]
          return v === undefined ? '-' : c === 'tris' ? `${(v / 1e6).toFixed(2)}M` : v
        })
        .join(' / ')
    console.log(`| ${n} | ${cols.map(cell).join(' | ')} |`)
  }
}

/** Lists the budgets that a result breaks. */
function excess(name, r) {
  const [tris, calls, gpu] = BUDGETS[name]
  const bad = []
  if (r.tris > tris * 1000) bad.push(`${Math.round(r.tris / 1000 - tris)}k triangles too many`)
  if (r.calls > calls) bad.push(`${r.calls - calls} draw calls too many`)
  if (r.calmMs > gpu) bad.push(`${(r.calmMs - gpu).toFixed(1)} ms too long on the graphics card`)
  return bad
}

/** Runs in the page. Sets a scenario up, measures it, and returns the figures. */
async function measure(s, seconds) {
  const g = window.game
  const wait = ms => new Promise(r => setTimeout(r, ms))
  // Every run draws at the full drawing size, so runs compare like for like.
  g.view.pace.fraction = 1
  // A scenario with a yaw stays where it is, such as on the water, and looks that way.
  const road =
    s.yaw === undefined &&
    g.world.nearestRoad(s.at[0], s.at[1], 200, e => g.world.edgeClass[e] <= 5)
  const x = road ? road.x : s.at[0]
  const z = road ? road.z : s.at[1]
  await g.travel(x, z, 0)
  g.view.sky.hour = s.hour
  const w = g.weather
  if (typeof w.state === 'string') w.set(s.weather ?? 'clear', 600, true)
  else w.snap(s.weather ? 1 : 0, 600)
  g.police.set(0)
  if (road) g.camera.yaw = Math.atan2(road.dx, road.dz)
  else if (s.yaw !== undefined) g.camera.yaw = s.yaw

  // A drive puts the hero in a car that follows the route at a fixed speed, like traffic does.
  let drive = null
  if (s.to) {
    const line = g.nav.line(x, z, s.to[0], s.to[1])
    const h = Math.atan2(line[2] - line[0], line[3] - line[1])
    const v = g.fleet.spawn('hatch', x, g.surface(x, z), z, h, { mode: 'rail' })
    g.player.sit(v, 1)
    g.camera.yaw = h
    drive = { line, v, seg: 0, along: 0, x, z, y: g.surface(x, z), heading: h, gone: 0 }
    const step = g.fleet.step.bind(g.fleet)
    g.fleet.step = dt => {
      const d = drive
      d.along += s.speed * dt
      d.gone += s.speed * dt
      while (d.seg + 3 < line.length) {
        const dx = line[d.seg + 2] - line[d.seg]
        const dz = line[d.seg + 3] - line[d.seg + 1]
        const l = Math.hypot(dx, dz)
        if (d.along <= l) {
          const want = Math.atan2(dx, dz)
          d.heading += Math.atan2(Math.sin(want - d.heading), Math.cos(want - d.heading)) * 0.12
          // Keep left of the centre line.
          d.x = line[d.seg] + (dx * d.along) / (l || 1) + (dz / (l || 1)) * 1.7
          d.z = line[d.seg + 1] + (dz * d.along) / (l || 1) - (dx / (l || 1)) * 1.7
          break
        }
        d.along -= l
        d.seg += 2
      }
      d.y += (g.surface(d.x, d.z) + 0.012 - d.y) * Math.min(1, dt * 14)
      v.moveTo(d.x, d.y, d.z, d.heading, s.speed)
      step(dt)
    }
    window.benchUndo = () => {
      g.fleet.step = step
    }
  }
  await wait(s.to ? 1500 : 2500)
  if (s.stars) g.police.set(s.stars)

  // Main thread time by system.
  const cpu = {}
  const undo = []
  const time = (k, o, f) => {
    if (typeof o?.[f] !== 'function') return
    const own = Object.hasOwn(o, f)
    const old = o[f]
    cpu[k] = 0
    o[f] = function (...a) {
      const t = performance.now()
      const r = old.apply(this, a)
      cpu[k] += performance.now() - t
      return r
    }
    undo.push(() => {
      if (own) o[f] = old
      else delete o[f]
    })
  }
  const v = g.view
  for (const [k, o, f] of [
    ['frame', g, 'frame'],
    ['physics', g.physics.world, 'step'],
    ['solids', g, 'solids'],
    ['player', g.player, 'update'],
    ['trafficStep', g.traffic, 'step'],
    ['traffic', g.traffic, 'update'],
    ['fleetStep', g.fleet, 'step'],
    ['fleet', g.fleet, 'update'],
    ['crowd', g.crowd, 'update'],
    ['people', g.people, 'update'],
    ['fauna', g.fauna, 'update'],
    ['police', g.police, 'update'],
    ['combat', g.combat, 'update'],
    ['debris', g.debris, 'update'],
    ['weather', g.weather, 'update'],
    ['hearing', g, 'hearing'],
    ['publish', g, 'publish'],
    ['render', v, 'render'],
    ['stream', v.streamer, 'update'],
    ['trees', v.trees, 'update'],
    ['clutter', v.clutter, 'update'],
    ['mirror', v.water, 'reflect'],
    ['draw', v.output, 'render']
  ])
    time(k, o, f)
  // Tile data arrives from the workers between frames.
  for (const k of v.streamer.workers) time('tileIn', k, 'onmessage')

  // GPU time by pass, where the driver reports it.
  const gl = v.renderer.getContext()
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2')
  const gpu = { mirror: 0, shadow: 0, scene: 0, post: 0 }
  const waiting = []
  /** Graphics card ms of each frame, by its number. */
  const each = []
  let open = null
  let gpuFrames = 0
  const mark = pass => {
    if (!ext) return
    if (open) {
      gl.endQuery(ext.TIME_ELAPSED_EXT)
      waiting.push(open)
      open = null
    }
    if (!pass) return
    const q = gl.createQuery()
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q)
    open = { q, pass, frame: gpuFrames }
  }
  const collect = () => {
    while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const p = waiting.shift()
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
        const ms = gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6
        gpu[p.pass] += ms
        each[p.frame] = (each[p.frame] ?? 0) + ms
      }
      gl.deleteQuery(p.q)
    }
  }
  const hook = (o, f, before, after) => {
    const own = Object.hasOwn(o, f)
    const old = o[f]
    o[f] = function (...a) {
      before?.()
      const r = old.apply(this, a)
      after?.()
      return r
    }
    undo.push(() => {
      if (own) o[f] = old
      else delete o[f]
    })
  }
  const sm = v.renderer.shadowMap
  let posted = false
  hook(
    v.water,
    'reflect',
    () => mark('mirror'),
    () => mark(null)
  )
  hook(
    sm,
    'render',
    // Post-processing passes also go through here, with nothing to draw.
    () => !posted && open?.pass === 'scene' && (sm.autoUpdate || sm.needsUpdate) && mark('shadow'),
    () => open?.pass === 'shadow' && mark('scene')
  )
  hook(v.output, 'draw', () => {
    if (!posted) mark('post')
    posted = true
  })
  hook(
    v.output,
    'render',
    () => {
      posted = false
      mark('scene')
    },
    () => {
      mark(null)
      gpuFrames++
    }
  )

  // Frame times, draw calls, and triangles of every pass, and whose they are.
  const info = v.renderer.info
  const groups = new Map([
    [v.streamer.group, 'city'],
    [v.trees.group, 'trees'],
    [v.clutter.group, 'clutter'],
    [v.water.group, 'water'],
    [g.fleet.group, 'vehicles'],
    [g.people.group, 'people'],
    [g.animals.group, 'animals'],
    [g.life.group, 'street life'],
    [g.debris.group, 'debris']
  ])
  const owners = {}
  const buffer = v.renderer.renderBufferDirect
  v.renderer.renderBufferDirect = function (cam, scene, geo, mat, o, part) {
    const c = info.render.calls
    const t = info.render.triangles
    buffer.call(this, cam, scene, geo, mat, o, part)
    let top = o
    while (top && !groups.has(top)) top = top.parent
    const who = groups.get(top) ?? 'other'
    let e = owners[who]
    if (!e) e = owners[who] = [0, 0]
    e[0] += info.render.triangles - t
    e[1] += info.render.calls - c
  }
  undo.push(() => {
    v.renderer.renderBufferDirect = buffer
  })
  info.autoReset = false
  info.reset()
  const frames = []
  const hitches = []
  // New shader programs, textures, and meshes that reached the graphics card since the last frame.
  const loaded = () => [info.programs.length, info.memory.textures, info.memory.geometries]
  let had = loaded()
  let before = { ...cpu }
  let calls = 0
  let tris = 0
  let last = performance.now()
  const end = last + seconds * 1000
  await new Promise(done => {
    const tick = () => {
      const now = performance.now()
      frames.push(now - last)
      if (now - last > 25) {
        // Name the systems that took the time in a long frame.
        const top = Object.keys(cpu)
          .map(k => [k, +(cpu[k] - before[k]).toFixed(1)])
          .filter(e => e[1] >= 1)
          .sort((a, b) => b[1] - a[1])
        const have = loaded()
        hitches.push({
          ms: Math.round(now - last),
          at: Math.round(now - end + seconds * 1000),
          new: have.map((n, i) => n - had[i]).join('/'),
          ...Object.fromEntries(top)
        })
      }
      had = loaded()
      before = { ...cpu }
      last = now
      calls += info.render.calls
      tris += info.render.triangles
      info.reset()
      if (ext) collect()
      g.player.health = 100
      if (now < end) requestAnimationFrame(tick)
      else done()
    }
    requestAnimationFrame(tick)
  })
  for (const u of undo.reverse()) u()
  if (open) mark(null)
  info.autoReset = true
  await wait(120)
  if (ext) collect()
  window.benchUndo?.()
  window.benchUndo = null
  if (drive) {
    g.player.exit?.(true)
    g.fleet.remove(drive.v)
  }
  g.police.set(0)

  const n = frames.length
  const total = frames.reduce((a, b) => a + b, 0)
  const sorted = [...frames].sort((a, b) => b - a)
  const worst = sorted.slice(0, Math.max(1, Math.round(n / 100)))
  const r1 = v => +v.toFixed(1)
  const here = g.view.camera.position
  const out = {
    // Everyone within 60 m, riders and drivers included.
    people: g.people.live.filter(
      p => p.root.getWorldPosition(p.root.position.clone()).distanceTo(here) < 60
    ).length,
    fps: r1((1000 * n) / total),
    low1: r1(1000 / (worst.reduce((a, b) => a + b, 0) / worst.length)),
    long: frames.filter(f => f > 25).length,
    worstMs: Math.round(sorted[0]),
    gpuMs: ext && gpuFrames ? r1(Object.values(gpu).reduce((a, b) => a + b, 0) / gpuFrames) : null,
    // The faster frames. Other programs slow the rest, so this figure compares best between runs.
    calmMs: r1(each.filter(v => v > 0).sort((a, b) => a - b)[Math.floor(each.length / 4)] ?? 0),
    cpuMs: r1(cpu.frame / n),
    calls: Math.round(calls / n),
    tris: Math.round(tris / n),
    scale: +(v.output.scale * v.pace.fraction).toFixed(2),
    owners: Object.fromEntries(
      Object.entries(owners)
        .map(([k, [t, c]]) => [k, [Math.round(t / n / 1000), Math.round(c / n)]])
        .sort((a, b) => b[1][0] - a[1][0])
    ),
    gpu: Object.fromEntries(Object.entries(gpu).map(([k, t]) => [k, r1(t / (gpuFrames || 1))])),
    cpu: Object.fromEntries(
      Object.entries(cpu)
        .map(([k, t]) => [k, +(t / n).toFixed(2)])
        .filter(([k, t]) => k !== 'frame' && t >= 0.05)
        .sort((a, b) => b[1] - a[1])
    )
  }
  if (drive) out.metres = Math.round(drive.gone)
  out.hitches = hitches.sort((a, b) => b.ms - a.ms).slice(0, 8)
  return out
}

mkdirSync(dir, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  headless: 'new',
  args: [
    '--no-sandbox',
    '--use-angle=gl-egl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    ...(capped ? [] : ['--disable-frame-rate-limit', '--disable-gpu-vsync'])
  ],
  defaultViewport: { width: Number(process.env.W ?? 1920), height: Number(process.env.H ?? 960) },
  protocolTimeout: 300_000
})
try {
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('[pageerror]', String(e.stack ?? e).slice(0, 600)))
  page.on('console', m => m.type() === 'error' && console.log('[error]', m.text().slice(0, 600)))
  await page.evaluateOnNewDocument(
    q => localStorage.setItem('gta-udaipur-settings', JSON.stringify({ quality: q })),
    quality
  )
  // The same dice on every run keep traffic and crowds alike, so runs compare.
  await page.evaluateOnNewDocument(() => {
    let a = 27
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  })
  await page.goto(`${process.env.BASE ?? 'http://localhost:5199'}/`)
  await page.waitForFunction('window.game', { timeout: 90_000 })
  await page.evaluate(() => {
    window.game.command({ do: 'start', fresh: true })
    // The pacer's own timer would clash with the one here.
    window.game.view.pace.fixed = true
  })
  await page.waitForFunction(() => window.game.input.active, { timeout: 90_000 })
  const file = fileOf(label + (capped ? '-capped' : ''), quality)
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const over = []
  for (const n of names) {
    const s = SCENARIOS[n]
    const seconds = check ? (s.to ? 8 : 3) : s.to ? 12 : 6
    let r = await page.evaluate(measure, s, seconds)
    if (check) {
      let bad = excess(n, r)
      // The crowd differs from run to run, and another program may hold the graphics card. So the best of three runs
      // counts. A real regression fails all three.
      for (let i = 0; i < 2 && bad.length; i++) {
        const again = await page.evaluate(measure, s, seconds)
        const worse = excess(n, again)
        if (worse.length < bad.length || again.calmMs < r.calmMs) {
          r = again
          bad = worse
        }
      }
      const [tris, calls, gpu] = BUDGETS[n]
      console.log(
        `${bad.length ? 'OVER' : 'ok  '} ${n.padEnd(10)} ${Math.round(r.tris / 1000)}k of ${tris}k triangles, ${r.calls} of ${calls} draw calls, ${r.calmMs} of ${gpu} ms, ${r.fps} fps, ${r.people} people`
      )
      if (bad.length) {
        over.push(`${n}: ${bad.join(', ')}`)
        const list = Object.entries(r.owners).map(([k, [t, c]]) => `${k} ${t}k in ${c} draws`)
        console.log(`     drawn: ${list.join(', ')}`)
      }
    }
    all[n] = r
    writeFileSync(file, `${JSON.stringify(all, null, 1)}\n`)
    if (check) continue
    const { gpu, cpu, hitches, owners, ...top } = r
    console.log(n, JSON.stringify(top))
    console.log('  gpu', JSON.stringify(gpu), 'cpu', JSON.stringify(cpu))
    console.log('  owners', JSON.stringify(owners))
    for (const h of hitches) console.log('  long', JSON.stringify(h))
  }
  if (over.length) {
    console.log(
      `\nFAILED. Over budget in ${over.length} of ${names.length} scenarios:\n  ${over.join('\n  ')}`
    )
    console.log(
      'Find out what your change added there, and make it cheaper. Do not raise the budget.'
    )
    process.exitCode = 1
  } else if (check) console.log('\nPASSED. Every scenario is inside its budget.')
} finally {
  await browser.close()
}
