/**
 * Plays the game with real key and mouse events and names the cause of every long frame.
 *
 * Usage: bun tools/stutter.mjs --label before [--quality medium] [beat ...]
 *
 * A CPU profile runs all the time, so each long frame lists the functions that filled it. A long frame with an idle
 * main thread waited for the graphics card or for another program. "busy" counts only the frames that the game itself
 * made long, so it holds even when something else runs on the computer. Results go to claude-scratchpad/bench/stutter-<label>.json.
 * BASE sets the dev server address.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const args = process.argv.slice(2)
const flag = name => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? null : args.splice(i, 2)[1]
}
const label = flag('label') ?? 'run'
const quality = flag('quality') ?? 'medium'
const LONG = Number(flag('long') ?? 22)
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Runs before the page. Records every frame and the graphics calls that upload, compile, or wait. */
function recorder() {
  const rec = { frames: [], mark: '', marks: [], gl: {} }
  window.rec = rec
  const P = WebGL2RenderingContext.prototype
  for (const f of [
    'linkProgram',
    'getProgramParameter',
    'getProgramInfoLog',
    'texImage2D',
    'texStorage2D',
    'texSubImage2D',
    'texSubImage3D',
    'bufferData',
    'bufferSubData',
    'generateMipmap',
    'readPixels',
    'getQueryParameter',
    'drawElements',
    'drawElementsInstanced',
    'multiDrawElementsWEBGL'
  ]) {
    const old = P[f]
    if (!old) continue
    P[f] = function (...a) {
      const t = performance.now()
      const r = old.apply(this, a)
      const d = performance.now() - t
      let e = rec.gl[f]
      if (!e) e = rec.gl[f] = [0, 0, 0]
      e[0]++
      e[1] += d
      if (f === 'bufferData') e[2] += a[1]?.byteLength ?? 0
      return r
    }
  }
  let last = 0
  let programs = 0
  const tick = () => {
    requestAnimationFrame(tick)
    const now = performance.now()
    const list = window.game?.view.renderer.info.programs ?? []
    // Each new shader with its material's own key, and how it differs from an older one of the same material.
    // Ids only grow, so a new shader shows even when another one goes in the same frame.
    const fresh = list
      .filter(p => p.id > programs)
      .map(p => {
        const k = p.cacheKey.split(',')
        const twin = list
          .filter(o => o.id < p.id)
          .findLast(o => o.cacheKey.split(',').at(-1) === k.at(-1) && o.type === p.type)
        const was = twin?.cacheKey.split(',')
        const diff = was
          ? k.flatMap((v, j) => (v === was[j] ? [] : [`${j}:${was[j]}>${v}`]))
          : ['new']
        return `${p.type} ${k.at(-1).slice(0, 40)} ${diff.slice(0, 8).join(' ')}`
      })
    for (const p of list) programs = Math.max(programs, p.id)
    if (last) {
      const gl = fresh.length ? { shaders: fresh } : {}
      if (now - last > 20)
        for (const k in rec.gl) {
          const [n, ms, bytes] = rec.gl[k]
          if (ms > 0.8 || bytes > 2e5 || (k === 'linkProgram' && n))
            gl[k] = [n, +ms.toFixed(1), Math.round(bytes / 1024)]
        }
      rec.frames.push([last, now, rec.mark, gl])
    }
    for (const k in rec.gl) rec.gl[k][0] = rec.gl[k][1] = rec.gl[k][2] = 0
    last = now
  }
  requestAnimationFrame(tick)
  // Lines the profile's clock up with the page's.
  window.stutterSync = () => {
    const t = performance.now()
    while (performance.now() - t < 40);
    return t
  }
}

const drive = (page, x, z, tx, tz, kind = 'hatch') =>
  page.evaluate(
    async (x, z, tx, tz, kind) => {
      const g = window.game
      const r = g.world.nearestRoad(x, z, 200, e => g.world.edgeClass[e] <= 5)
      await g.travel(r.x, r.z, 0)
      const line = g.nav.line(r.x, r.z, tx, tz)
      const h = Math.atan2(line[2] - line[0], line[3] - line[1])
      const v = g.fleet.spawn(kind, r.x, g.surface(r.x, r.z), r.z, h, { mode: 'rail' })
      g.player.sit(v, 1)
      g.camera.yaw = h
      const d = { seg: 0, along: 0, y: g.surface(r.x, r.z), h, x: r.x, z: r.z }
      const step = g.fleet.step.bind(g.fleet)
      window.railSpeed = 22
      g.fleet.step = dt => {
        d.along += window.railSpeed * dt
        while (d.seg + 3 < line.length) {
          const dx = line[d.seg + 2] - line[d.seg]
          const dz = line[d.seg + 3] - line[d.seg + 1]
          const l = Math.hypot(dx, dz)
          if (d.along <= l) {
            const want = Math.atan2(dx, dz)
            d.h += Math.atan2(Math.sin(want - d.h), Math.cos(want - d.h)) * 0.12
            d.x = line[d.seg] + (dx * d.along) / (l || 1) + (dz / (l || 1)) * 1.7
            d.z = line[d.seg + 1] + (dz * d.along) / (l || 1) - (dx / (l || 1)) * 1.7
            break
          }
          d.along -= l
          d.seg += 2
        }
        d.y += (g.surface(d.x, d.z) + 0.012 - d.y) * Math.min(1, dt * 14)
        v.moveTo(d.x, d.y, d.z, d.h, window.railSpeed)
        step(dt)
      }
      window.railOff = () => {
        g.fleet.step = step
        g.player.exit?.(true)
        g.fleet.remove(v)
      }
    },
    x,
    z,
    tx,
    tz,
    kind
  )
const off = page => page.evaluate(() => window.railOff())
const at = (page, x, z, hour) =>
  page.evaluate(
    async (x, z, hour) => {
      const g = window.game
      const r = g.world.nearestRoad(x, z, 120, e => g.world.edgeClass[e] <= 5) ?? { x, z }
      await g.travel(r.x, r.z, 0)
      if (hour) g.view.sky.hour = hour
    },
    x,
    z,
    hour
  )
const look = async (page, dx, ms) => {
  for (let i = 0; i < ms / 16; i++) {
    await page.evaluate(d => {
      window.game.input.lookX += d
    }, dx)
    await sleep(14)
  }
}
const hold = async (page, key, ms) => {
  await page.keyboard.down(key)
  await sleep(ms)
  await page.keyboard.up(key)
}

/** What a player does, in the order they run. mark(name) starts a stretch that the report counts by itself. */
const BEATS = {
  async start(page, mark) {
    mark('new game')
    await page.keyboard.down('KeyW')
    await sleep(6000)
    await look(page, 0.03, 1500)
    await hold(page, 'ShiftLeft', 6000)
    await look(page, -0.05, 1500)
    await sleep(6000)
    await page.keyboard.up('KeyW')
  },
  async menus(page, mark) {
    mark('map')
    await page.keyboard.press('KeyM')
    await sleep(1500)
    await page.evaluate(() => window.game.command({ do: 'resume' }))
    await sleep(1000)
    mark('phone')
    await page.keyboard.press('KeyT')
    await sleep(1200)
    await page.evaluate(() => window.game.command({ do: 'resume' }))
    await sleep(800)
    mark('pause')
    await page.keyboard.press('KeyP')
    await sleep(1000)
    await page.evaluate(() => window.game.command({ do: 'resume' }))
    await sleep(800)
  },
  async crowd(page, mark) {
    await at(page, 62, -350, 11)
    mark('chowk crowd')
    await page.keyboard.down('KeyW')
    await sleep(3000)
    await look(page, 0.06, 2000)
    await sleep(2500)
    await look(page, -0.09, 1500)
    await sleep(2000)
    await page.keyboard.up('KeyW')
  },
  async fight(page, mark) {
    await at(page, 230, -570, 17)
    await page.evaluate(() => {
      const c = window.game.combat
      for (const id of ['pistol', 'rifle', 'launcher', 'sutli', 'molotov'])
        try {
          c.give?.(id, 60)
        } catch {}
    })
    await sleep(1500)
    mark('first punch')
    await page.mouse.down()
    await sleep(100)
    await page.mouse.up()
    await sleep(1200)
    mark('first shot')
    await page.evaluate(() => window.game.command({ do: 'pickWeapon', id: 'pistol' }))
    await sleep(900)
    await page.mouse.down({ button: 'right' })
    await sleep(700)
    for (let i = 0; i < 4; i++) {
      await page.mouse.down()
      await sleep(80)
      await page.mouse.up()
      await sleep(260)
    }
    await page.mouse.up({ button: 'right' })
    await sleep(1500)
    mark('first blast')
    const boom = far =>
      page.evaluate(far => {
        const g = window.game
        const p = g.player.pos.clone()
        const a = g.camera.yaw
        p.x += Math.sin(a) * far
        p.z += Math.cos(a) * far
        p.y = g.surface(p.x, p.z) + 0.4
        g.combat.explode(p, 7)
      }, far)
    await boom(14)
    await sleep(2500)
    mark('second blast')
    await boom(11)
    await sleep(2500)
    mark('car blast')
    await page.evaluate(() => {
      const g = window.game
      const a = g.camera.yaw
      const x = g.player.pos.x + Math.sin(a) * 13
      const z = g.player.pos.z + Math.cos(a) * 13
      const v = g.fleet.spawn('hatch', x, g.surface(x, z) + 0.3, z, 1, { mode: 'rest' })
      window.car = v
    })
    await sleep(800)
    await page.evaluate(() => window.game.fleet.explode(window.car))
    await sleep(3000)
  },
  async wanted(page, mark) {
    mark('three stars')
    await page.evaluate(() => window.game.police.set(3))
    await hold(page, 'KeyW', 7000)
    await page.evaluate(() => window.game.police.set(0))
  },
  async rain(page, mark) {
    mark('first rain')
    await page.evaluate(() => window.game.weather.set('monsoon', 600, true))
    await sleep(5000)
    mark('nightfall')
    await page.evaluate(() => {
      window.game.weather.set('clear', 600, true)
      window.game.view.sky.hour = 19.2
    })
    await sleep(2500)
    await page.evaluate(() => {
      window.game.view.sky.hour = 21
    })
    await hold(page, 'KeyW', 4000)
    await page.evaluate(() => {
      window.game.view.sky.hour = 11
    })
  },
  async old(page, mark) {
    await drive(page, 420, -1190, 1500, 900)
    mark('drive old city')
    await sleep(16000)
    await off(page)
  },
  async suburb(page, mark) {
    await drive(page, 1500, 900, 3300, -2600)
    await page.evaluate(() => {
      window.railSpeed = 30
    })
    mark('drive suburb')
    await sleep(16000)
    await off(page)
  },
  async hero(page, mark) {
    await at(page, 62, -350, 11)
    mark('hero switch')
    await page.evaluate(() => window.game.command({ do: 'switchHero', id: 'meera' }))
    await sleep(7000)
  },
  async again(page, mark) {
    await page.evaluate(() => {
      window.game.save()
      window.game.command({ do: 'quit' })
    })
    await sleep(1500)
    await page.evaluate(() => window.game.command({ do: 'start', fresh: false }))
    await sleep(500)
    await page.waitForFunction(() => window.game.input.active, { timeout: 60_000 })
    mark('continue')
    await hold(page, 'KeyW', 8000)
  }
}

let gap = 0
const names = args.length ? args : Object.keys(BEATS)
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
    // A disk cache of compiled shaders would hide what a first visit feels like.
    '--disable-gpu-shader-disk-cache'
  ],
  defaultViewport: { width: Number(process.env.W ?? 1600), height: Number(process.env.H ?? 900) },
  protocolTimeout: 300_000
})
const out = path.resolve(import.meta.dirname, '../claude-scratchpad/bench')
mkdirSync(out, { recursive: true })
try {
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('[pageerror]', String(e.stack ?? e).slice(0, 600)))
  page.on('console', m => m.type() === 'error' && console.log('[error]', m.text().slice(0, 400)))
  await page.evaluateOnNewDocument(recorder)
  await page.evaluateOnNewDocument(q => {
    if (!localStorage.getItem('gta-udaipur-settings'))
      localStorage.setItem('gta-udaipur-settings', JSON.stringify({ quality: q }))
  }, quality)
  const t0 = Date.now()
  await page.goto(`${process.env.BASE ?? 'http://localhost:5199'}/`)
  await page.waitForFunction('window.game', { timeout: 90_000 })
  const loaded = Date.now() - t0
  await sleep(2000)
  await page.evaluate(() => {
    window.game.command({ do: 'start', fresh: true })
    // Nobody dies halfway through a measurement.
    setInterval(() => {
      window.game.player.health = 100
    }, 200)
  })
  await page.waitForFunction(() => window.game.input.active, { timeout: 90_000 })
  console.log('loaded in', loaded, 'ms, playing after', Date.now() - t0, 'ms')
  const cdp = await page.createCDPSession()
  const report = {}
  for (const n of names) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 400 })
    await cdp.send('Profiler.start')
    await sleep(400)
    const sync = await page.evaluate(() => {
      window.rec.frames.length = 0
      window.rec.mark = ''
      return window.stutterSync()
    })
    const mark = m =>
      page.evaluate(m => {
        window.rec.mark = m
      }, m)
    try {
      // Marks are awaited inside, one step late at most.
      await BEATS[n](page, m => void mark(m))
    } catch (e) {
      console.log(n, 'failed', String(e).slice(0, 300))
    }
    const frames = await page.evaluate(() => window.rec.frames)
    const { profile } = await cdp.send('Profiler.stop')
    explain(frames, profile, sync, report)
  }
  const m = await page.evaluate(() => {
    const { memory, programs } = window.game.view.renderer.info
    return {
      ...memory,
      programs: programs.length,
      heapMB: Math.round(performance.memory.usedJSHeapSize / 1e6)
    }
  })
  console.log(
    'memory',
    JSON.stringify(m),
    'page MB',
    Math.round((await page.metrics()).JSHeapTotalSize / 1e6)
  )
  writeFileSync(path.join(out, `stutter-${label}.json`), `${JSON.stringify(report, null, 1)}\n`)
} finally {
  await browser.close()
}

/** Prints the frame figures of each stretch, and what filled its longest frames. */
function explain(frames, profile, sync, report) {
  const byId = new Map(profile.nodes.map(n => [n.id, n]))
  const parent = new Map()
  for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  // Sample times in page milliseconds.
  const times = []
  let t = profile.startTime
  for (const d of profile.timeDeltas) {
    t += d
    times.push(t / 1000)
  }
  const first = profile.samples.findIndex(s =>
    /stutterSync/.test(byId.get(s).callFrame.functionName)
  )
  // The gap between the two clocks never changes, so an earlier match still holds.
  if (first >= 0) gap = sync - times[first]
  const shift = gap
  const name = n => {
    const { functionName: f, url, lineNumber } = n.callFrame
    const file = url.split('?')[0].split('/').slice(-1)[0]
    return `${f || 'anon'}${file ? `@${file}:${lineNumber + 1}` : ''}`
  }
  const marks = [...new Set(frames.map(f => f[2]).filter(Boolean))]
  let k = 0
  for (const m of marks) {
    const list = frames.filter(f => f[2] === m)
    const ms = list.map(f => f[1] - f[0])
    const total = ms.reduce((a, b) => a + b, 0)
    const row = {
      s: +(total / 1000).toFixed(1),
      fps: +((1000 * ms.length) / total).toFixed(1),
      over22: ms.filter(v => v > 22).length,
      over33: ms.filter(v => v > 34).length,
      worst: Math.round(Math.max(...ms)),
      busy22: 0,
      busy33: 0,
      frames: []
    }
    for (const f of list) {
      const self = new Map()
      const incl = new Map()
      let busy = 0
      const add = (map, key, v) => map.set(key, (map.get(key) ?? 0) + v)
      while (k > 0 && times[k] + shift > f[0]) k--
      while (k < times.length && times[k] + shift < f[0]) k++
      for (let i = k; i < times.length && times[i] + shift < f[1]; i++) {
        // A sample stands for the time until the next one.
        const dt = Math.min(times[i + 1] ?? times[i], f[1] - shift) - times[i]
        let id = profile.samples[i]
        if (byId.get(id).callFrame.functionName !== '(idle)') busy += dt
        add(self, name(byId.get(id)), dt)
        const seen = new Set()
        while (id !== undefined) {
          const key = name(byId.get(id))
          if (!seen.has(key)) add(incl, key, dt)
          seen.add(key)
          id = parent.get(id)
        }
      }
      if (busy > 22) row.busy22++
      if (busy > 33) row.busy33++
      row.busyMost = Math.max(row.busyMost ?? 0, Math.round(busy))
      if (busy < LONG && f[1] - f[0] < 22) continue
      const top = (map, least, n) =>
        [...map]
          .filter(
            e =>
              e[1] >= least &&
              !/^\((root|program|idle)\)|^frame@game|^render(Object|Objects|Scene)@three|^WebGLRenderer|^P\.<comp|^setProgram/.test(
                e[0]
              )
          )
          .sort((a, b) => b[1] - a[1])
          .slice(0, n)
          .map(e => `${e[0]} ${e[1].toFixed(1)}`)
      row.frames.push({
        ms: Math.round(f[1] - f[0]),
        busy: Math.round(busy),
        at: Math.round(f[0] - list[0][0]),
        gl: f[3],
        incl: top(incl, 2.5, 14),
        self: top(self, 1.5, 6)
      })
    }
    console.log(
      `${m}: ${row.s} s, ${row.fps} fps, ${row.over22} over 22, ${row.over33} over 33, worst ${row.worst}; busy ${row.busy22} over 22, ${row.busy33} over 33, worst ${row.busyMost}`
    )
    const waits = row.frames.filter(f => f.busy < LONG)
    if (waits.length)
      console.log(
        `  waited for the graphics card: ${waits.map(f => `${f.ms} ms at ${f.at} ${JSON.stringify(f.gl)}`).join(' | ')}`
      )
    row.frames.sort((a, b) => b.busy - a.busy)
    for (const f of row.frames.slice(0, Number(process.env.SHOW ?? 6))) {
      if (f.busy < LONG) break
      console.log(`  ${f.ms} ms, busy ${f.busy}, at ${f.at}  gl ${JSON.stringify(f.gl)}`)
      console.log(`     in ${f.incl.join(' | ')}`)
      console.log(`     self ${f.self.join(' | ')}`)
    }
    report[m] = row
  }
}
