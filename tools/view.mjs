/**
 * Walks and drives the worst lanes with real keys and counts how often the camera fails the player.
 *
 * Usage: bun tools/view.mjs --label before [route ...]      routes: start dhaba ghat bazaar fence scooter auto
 *        bun tools/view.mjs --table before after
 *
 * Counted per minute of play, as frames at 60 a second:
 *   hidden  over half of the hero, or of the vehicle you drive, is covered, opened up, or outside the picture
 *   gone    neither the hero's head nor their chest shows, or nothing of the vehicle
 *   near    something closer than 0.8 m to the lens, other than the hero, fills over a fifth of the picture
 * and as events per minute:
 *   jumps   the lens moves towards or away from the hero faster than 12 m/s, the hero crosses the picture faster
 *           than 1.2 screen heights a second, or the view turns faster than 150 degrees a second with the mouse at rest
 * It reads the depth of every picture the game draws, so it sees what a player sees, dissolved things included.
 * Results go to claude-scratchpad/view/<label>.json, and a sheet of each route to claude-scratchpad/shots/camera/.
 * Numbers alone have fooled us before: play the same lanes with tools/hand.mjs afterwards. BASE sets the server address.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const root = path.resolve(import.meta.dirname, '..')
const args = process.argv.slice(2)
const flag = name => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? null : args.splice(i, 2)[1]
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
const file = label => path.join(root, 'claude-scratchpad/view', `${label}.json`)
const read = label => (existsSync(file(label)) ? JSON.parse(readFileSync(file(label), 'utf8')) : {})

/** Where each route starts and ends, as x and z. A ride names the vehicle to take. */
const ROUTES = {
  start: { from: [-122, -416], to: [-20, -372] },
  dhaba: { from: [-104, -420], to: [-128, -405], loiter: true },
  ghat: { from: [-136, -402], to: [-175, -392] },
  bazaar: { from: [335, -403], to: [262, -500] },
  fence: { from: [340, -1146], to: [395, -1140], loiter: true },
  scooter: { from: [-104, -420], to: [205, -560], ride: 'scooter' },
  auto: { from: [300, -450], to: [349, -1146], ride: 'auto' }
}
const SECONDS = Number(process.env.SECONDS ?? 32)

if (args[0] === '--table') {
  const [a, b] = [read(args[1]), read(args[2])]
  const row = (n, r) =>
    r
      ? `${n.padEnd(9)} ${String(r.minutes.toFixed(2)).padStart(5)} ${String(Math.round(r.hidden)).padStart(7)} ${String(r.gone === undefined ? '-' : Math.round(r.gone)).padStart(6)} ${String(Math.round(r.near)).padStart(6)} ${String(r.jumps.toFixed(1)).padStart(6)} ${String(r.rescued).padStart(6)}`
      : `${n.padEnd(9)} not run`
  for (const [label, set] of [
    [args[1], a],
    [args[2], b]
  ]) {
    if (!label) continue
    console.log(`\n${label}\nroute       min  hidden   gone   near  jumps  stuck`)
    for (const n of Object.keys(ROUTES)) if (set[n]) console.log(row(n, set[n]))
    const all = Object.values(set)
    const min = all.reduce((s, r) => s + r.minutes, 0)
    const sum = k => all.reduce((s, r) => s + r[k] * r.minutes, 0) / (min || 1)
    console.log(
      row('all', {
        minutes: min,
        hidden: sum('hidden'),
        gone: all.every(r => r.gone !== undefined) ? sum('gone') : undefined,
        near: sum('near'),
        jumps: sum('jumps'),
        rescued: all.reduce((s, r) => s + r.rescued, 0)
      })
    )
  }
  process.exit(0)
}

/** Runs before the page: stands in for the mouse lock that a headless browser refuses. */
const shim = () => {
  let locked = null
  Object.defineProperty(document, 'pointerLockElement', { get: () => locked })
  const lock = e => {
    if (locked === e) return
    locked = e
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  Element.prototype.requestPointerLock = function () {
    lock(this)
    return Promise.resolve()
  }
  document.exitPointerLock = () => lock(null)
}

/** Runs in the page once the game plays: reads the depth of each picture and keeps the counts in window.probe. */
const probe = () => {
  const g = window.game
  const { renderer, output, camera } = g.view
  const gl = renderer.getContext()
  const [W, H] = [128, 72]
  const compile = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const prog = gl.createProgram()
  gl.attachShader(
    prog,
    compile(
      gl.VERTEX_SHADER,
      `#version 300 es
      out vec2 uv;
      void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`
    )
  )
  gl.attachShader(
    prog,
    compile(
      gl.FRAGMENT_SHADER,
      `#version 300 es
      precision highp float;
      uniform highp sampler2D d; uniform vec2 use; uniform vec2 nf;
      in vec2 uv; out vec4 o;
      void main() {
        // The game keeps depth reversed: 1 at the lens and 0 far away.
        float z = texture(d, uv * use).r;
        // Metres from the lens, kept to a millimetre over 64 m in two bytes.
        float m = min(nf.x * nf.y / (nf.x + z * (nf.y - nf.x)), 63.99) / 64.0 * 65535.0;
        o = vec4(floor(m / 256.0) / 255.0, mod(floor(m), 256.0) / 255.0, 0.0, 1.0);
      }`
    )
  )
  gl.linkProgram(prog)
  // three.js remembers what it bound, and its own reset also switches the reversed depth off. So put everything back by hand.
  const CAPS = [gl.DEPTH_TEST, gl.BLEND, gl.SCISSOR_TEST, gl.CULL_FACE]
  const program = gl.useProgram.bind(gl)
  const keep = () => {
    gl.activeTexture(gl.TEXTURE0)
    return {
      fbo: gl.getParameter(gl.FRAMEBUFFER_BINDING),
      read: gl.getParameter(gl.READ_FRAMEBUFFER_BINDING),
      view: gl.getParameter(gl.VIEWPORT),
      prog: gl.getParameter(gl.CURRENT_PROGRAM),
      tex: gl.getParameter(gl.TEXTURE_BINDING_2D),
      unit: gl.getParameter(gl.ACTIVE_TEXTURE),
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING),
      mask: gl.getParameter(gl.COLOR_WRITEMASK),
      caps: CAPS.map(c => gl.isEnabled(c))
    }
  }
  const restore = k => {
    gl.bindTexture(gl.TEXTURE_2D, k.tex)
    gl.activeTexture(k.unit)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, k.fbo)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, k.read)
    gl.viewport(...k.view)
    program(k.prog)
    gl.bindVertexArray(k.vao)
    gl.colorMask(...k.mask)
    for (const [i, c] of CAPS.entries()) k.caps[i] ? gl.enable(c) : gl.disable(c)
  }
  const unit = gl.getParameter(gl.ACTIVE_TEXTURE)
  let was = keep()
  const tex = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H)
  const fbo = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
  const vao = gl.createVertexArray()
  const px = new Uint8Array(W * H * 4)
  const at = ['d', 'use', 'nf'].map(n => gl.getUniformLocation(prog, n))
  was.unit = unit
  restore(was)

  /** Metres from the lens to whatever shows in each cell of the picture. */
  const depths = new Float32Array(W * H)
  const readDepth = () => {
    const handle = renderer.properties.get(output.target.depthTexture).__webglTexture
    if (!handle) return false
    const unit = gl.getParameter(gl.ACTIVE_TEXTURE)
    was = keep()
    was.unit = unit
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.viewport(0, 0, W, H)
    for (const c of CAPS) gl.disable(c)
    gl.colorMask(true, true, true, true)
    program(prog)
    gl.bindTexture(gl.TEXTURE_2D, handle)
    gl.uniform1i(at[0], 0)
    gl.uniform2f(at[1], output.dw / output.w, output.dh / output.h)
    gl.uniform2f(at[2], camera.near, camera.far)
    gl.bindVertexArray(vao)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
    restore(was)
    for (let i = 0; i < W * H; i++) depths[i] = ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * 64
    return true
  }

  const V3 = camera.position.constructor
  const [P, Q, F, HERO, LAST_F] = Array.from({ length: 5 }, () => new V3())
  const p = {
    on: false,
    seconds: 0,
    hidden: 0,
    gone: 0,
    near: 0,
    jumps: 0,
    events: [],
    state: { hidden: 0, gone: 0, near: 0 },
    mouse: -1e9,
    away: 0,
    slow: 0,
    steady: 0
  }
  window.probe = p
  window.addEventListener('mousemove', () => {
    p.mouse = performance.now()
  })
  let last = 0
  let lastJump = -1e9
  let reach = 0
  let across = 0
  let fresh = true
  let odd = false

  /** Points on the hero or the vehicle, and how far in front of each something must stand to count as cover. */
  const points = []
  const body = () => {
    points.length = 0
    const pl = g.player
    const person = pl.person
    const v = pl.state === 'driving' ? pl.vehicle : null
    const root = person.root.position
    if (v) {
      const s = v.spec
      const long = (s.length ?? s.size?.[2] ?? 2.4) / 2
      const wide = (s.width ?? s.size?.[0] ?? 1.2) / 2
      const h = v.heading
      const [fx, fz] = [Math.sin(h), Math.cos(h)]
      const c = v.position
      const slack = Math.max(long, 1) + 0.4
      for (const [a, b, y] of [
        [0, 0, 0.7],
        [long, 0, 0.6],
        [-long, 0, 0.6],
        [0, wide, 0.6],
        [0, -wide, 0.6],
        [0, 0, 1.3]
      ])
        points.push([c.x + fx * a + fz * b, c.y + y, c.z + fz * a - fx * b, slack])
      HERO.set(c.x, c.y + 0.7, c.z)
      return slack
    }
    for (const b of ['head', 'spine', 'hips', 'handR', 'handL']) {
      person.bone(b).getWorldPosition(P)
      points.push([P.x, P.y, P.z, 0.4])
    }
    points.push([root.x, root.y + 0.5, root.z, 0.4], [root.x, root.y + 0.12, root.z, 0.4])
    HERO.set(root.x, root.y + 1.1, root.z)
    return 0
  }

  const frame = () => {
    const now = performance.now()
    const dt = (now - last) / 1000
    last = now
    if (!p.on || !g.input.active || g.camera.shot) {
      fresh = true
      if (p.on) p.away += dt
      return
    }
    // A long frame still shows what it shows, but no speed can be read from it.
    const steady = dt > 0.008 && dt < 0.08
    if (!steady) p.slow += dt
    camera.updateMatrixWorld()
    const slack = body()
    camera.getWorldDirection(F)
    const eye = camera.position
    const d = eye.distanceTo(HERO)
    // Where the hero stands in the picture, as an angle off the middle of the view.
    P.copy(HERO).sub(eye).normalize()
    const off = Math.acos(Math.min(1, Math.max(-1, P.dot(F))))
    if (!fresh && !p.skip && dt < 0.5) {
      p.seconds += dt
      if (steady) p.steady += dt
      const tall = (camera.fov * Math.PI) / 180
      const still = now - p.mouse > 200
      const turn = Math.acos(Math.min(1, Math.max(-1, F.dot(LAST_F)))) / dt
      let why = ''
      if (Math.abs(d - reach) / dt > 12) why = `lens ${reach.toFixed(2)} to ${d.toFixed(2)} m`
      else if (Math.abs(off - across) / dt / tall > 1.2)
        why = `hero crossed ${(Math.abs(off - across) / tall).toFixed(2)} of the picture`
      else if (still && turn > (150 * Math.PI) / 180)
        why = `view turned ${Math.round((turn * 180) / Math.PI)} deg/s`
      if (!steady) why = ''
      if (why && now - lastJump > 300) {
        p.jumps++
        p.events.push({
          t: +p.seconds.toFixed(2),
          kind: 'jump',
          why,
          x: +HERO.x.toFixed(1),
          z: +HERO.z.toFixed(1)
        })
      }
      if (why) lastJump = now
      // Reading the picture back waits for the graphics card, so every second frame will do.
      odd = !odd
      if (odd && readDepth()) {
        let covered = 0
        let core = 0
        // The head and the chest come first on foot. A vehicle has no such part, so all of it counts.
        const most = slack ? points.length : 2
        for (const [n, [x, y, z, need]] of points.entries()) {
          P.set(x, y, z)
          const far = Q.copy(P).sub(eye).dot(F)
          P.project(camera)
          let lost = far < 0.05 || Math.abs(P.x) > 1 || Math.abs(P.y) > 1
          if (!lost) {
            const i = Math.min(W - 1, Math.floor((P.x * 0.5 + 0.5) * W))
            const j = Math.min(H - 1, Math.floor((P.y * 0.5 + 0.5) * H))
            const z = depths[j * W + i]
            // Covered by something nearer, or not drawn at all: the picture opens the hero up right at the lens.
            lost = z < far - need || (!slack && n < 3 && z > far + 0.6)
          }
          if (!lost) continue
          covered++
          if (n < most) core++
        }
        // What fills the picture right at the lens, the hero and the vehicle aside.
        const ty = Math.tan((camera.fov * Math.PI) / 360)
        const tx = ty * camera.aspect
        const pl = g.player.person.root.position
        let close = 0
        for (let j = 0; j < H; j++)
          for (let i = 0; i < W; i++) {
            const z = depths[j * W + i]
            if (z >= 0.8) continue
            P.set((((i + 0.5) / W) * 2 - 1) * tx * z, (((j + 0.5) / H) * 2 - 1) * ty * z, -z)
            P.applyMatrix4(camera.matrixWorld)
            if (slack) {
              if (P.distanceTo(HERO) < slack + 0.5) continue
            } else if (
              Math.hypot(P.x - pl.x, P.z - pl.z) < 0.5 &&
              P.y > pl.y - 0.2 &&
              P.y < pl.y + 2
            )
              continue
            close++
          }
        const hidden = covered > points.length / 2
        const gone = core === most
        const near = close > (W * H) / 5
        if (hidden) p.hidden += dt * 2
        if (gone) p.gone += dt * 2
        if (near) p.near += dt * 2
        for (const [k, on] of [
          ['hidden', hidden],
          ['gone', gone],
          ['near', near]
        ]) {
          if (on && !p.state[k])
            p.events.push({
              t: +p.seconds.toFixed(2),
              kind: k,
              x: +HERO.x.toFixed(1),
              z: +HERO.z.toFixed(1)
            })
          p.state[k] = on ? 1 : 0
        }
        p.mid = depths[(H / 2) * W + W / 2]
        p.share = close / (W * H)
        p.covered = covered / points.length
      }
    }
    fresh = false
    p.skip = false
    reach = d
    across = off
    LAST_F.copy(F)
  }
  const draw = g.view.render.bind(g.view)
  g.view.render = dt => {
    draw(dt)
    frame()
  }

  /** The heading of the nearest house wall within 8 m of the hero, or null in the open. */
  p.wall = () => {
    const R = g.physics.world
    const at = g.player.pos
    let best = null
    let least = 8
    for (let a = 0; a < 6.28; a += 0.3927) {
      const ray = new g.camera.ray.constructor(
        { x: at.x, y: at.y + 1.2, z: at.z },
        { x: Math.sin(a), y: 0, z: Math.cos(a) }
      )
      const hit = R.castRay(ray, least, true, undefined, 0xffff0001)
      if (hit && hit.timeOfImpact < least) {
        least = hit.timeOfImpact
        best = a
      }
    }
    return best
  }
  /** What the bot steers by. */
  p.read = () => {
    const pl = g.player
    const v = pl.state === 'driving' ? pl.vehicle : null
    return {
      x: v ? v.position.x : pl.pos.x,
      z: v ? v.position.z : pl.pos.z,
      yaw: g.camera.yaw,
      heading: v ? v.heading : pl.heading,
      speed: v ? v.speed : pl.speed,
      state: pl.state,
      k: 0.0023 * (0.35 + g.settings.sensitivity * 1.3),
      share: p.share,
      mid: p.mid,
      covered: p.covered,
      hidden: p.state.hidden,
      gone: p.state.gone,
      near: p.state.near
    }
  }
}

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))

/** Turns the view by an angle with mouse moves spread over some time. */
async function turn(page, s, rad, ms = 120) {
  const n = Math.max(2, Math.round(ms / 16))
  for (let i = 0; i < n; i++) {
    await page.evaluate(
      x => window.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: 0 })),
      -rad / s.k / n
    )
    await sleep(14)
  }
}

/** The point some metres further along a line of x, z pairs from the point on it nearest to the hero, shifted to its left. */
function ahead(line, x, z, reach, left) {
  let best = 0
  let least = 1e9
  let at = 0
  for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, bx, bz] = [line[i], line[i + 1], line[i + 2], line[i + 3]]
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2 || 1
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2))
    const d = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)
    if (d < least) {
      least = d
      best = i
      at = t
    }
  }
  let left_ = reach
  let i = best
  let t = at
  for (;;) {
    const [ax, az, bx, bz] = [line[i], line[i + 1], line[i + 2], line[i + 3]]
    const l = Math.hypot(bx - ax, bz - az) || 1e-3
    const room = l * (1 - t)
    if (left_ <= room || i + 5 >= line.length) {
      const u = Math.min(1, t + left_ / l)
      const [dx, dz] = [(bx - ax) / l, (bz - az) / l]
      return {
        x: ax + (bx - ax) * u + dz * left,
        z: az + (bz - az) * u - dx * left,
        end: i + 5 >= line.length && u >= 1,
        seg: i
      }
    }
    left_ -= room
    i += 2
    t = 0
  }
}

async function run(label, names) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME ?? '/usr/bin/chromium',
    headless: 'new',
    args: [
      '--no-sandbox',
      '--use-angle=gl-egl',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--mute-audio'
    ],
    defaultViewport: { width: 1600, height: 900 },
    protocolTimeout: 300_000
  })
  const page = await browser.newPage()
  page.on('pageerror', e => console.log('[pageerror]', String(e.stack ?? e).slice(0, 600)))
  await page.evaluateOnNewDocument(shim)
  await page.goto(`${process.env.BASE ?? 'http://localhost:5199'}/`)
  await page.waitForFunction('window.game', { timeout: 90000 })
  await page.mouse.click(700, 400)
  await page.evaluate(() => window.game.command({ do: 'start', fresh: true }))
  await page.waitForFunction(() => window.game.input.active, { timeout: 90000 })
  await sleep(1200)
  await page.evaluate(() => {
    window.game.view.sky.hour = 11
  })
  await page.evaluate(probe)
  const cdp = await page.createCDPSession()
  const k = page.keyboard
  const state = () => page.evaluate(() => window.probe.read())
  const results = read(label)
  const shots = path.join(root, 'claude-scratchpad/shots/camera')
  const tmp = path.join(root, 'claude-scratchpad/view/frames')
  mkdirSync(shots, { recursive: true })
  mkdirSync(tmp, { recursive: true })

  for (const name of names) {
    const r = ROUTES[name]
    if (!r) throw new Error(`No route is called ${name}.`)
    const line = await page.evaluate(async r => {
      const g = window.game
      window.probe.on = false
      if (g.player.state !== 'foot') g.player.exit?.(true)
      await g.travel(r.from[0], r.from[1], 0)
      g.input.active = true
      const line = Array.from(
        g.nav.line(r.from[0], r.from[1], r.to[0], r.to[1]) ?? [...r.from, ...r.to]
      )
      const h = Math.atan2(line[2] - line[0], line[3] - line[1])
      g.player.place(r.from[0], r.from[1], h)
      g.camera.snap({ ...g.player.focus, heading: h })
      g.camera.yaw = h
      if (r.ride) {
        const x = r.from[0] + Math.sin(h) * 2.2
        const z = r.from[1] + Math.cos(h) * 2.2
        g.fleet.spawn(r.ride, x, g.surface(x, z) + 0.3, z, h)
      }
      Object.assign(window.probe, {
        seconds: 0,
        hidden: 0,
        near: 0,
        jumps: 0,
        events: [],
        away: 0,
        slow: 0,
        steady: 0
      })
      return line
    }, r)
    await sleep(1500)
    await page.evaluate(() => {
      window.probe.on = true
    })
    const frames = []
    const marks = []
    let filming = true
    const film = (async () => {
      while (filming) {
        const s = await state()
        const { data } = await cdp.send('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 70,
          clip: { x: 0, y: 0, width: 1600, height: 900, scale: 0.25 },
          captureBeyondViewport: false,
          optimizeForSpeed: true
        })
        frames.push(Buffer.from(data, 'base64'))
        marks.push(`${s.gone ? 'GONE ' : s.hidden ? 'HIDDEN ' : ''}${s.near ? 'NEAR' : ''}`)
        if (process.env.DEBUG) console.log(JSON.stringify(s))
        await sleep((SECONDS * 1000) / 24 - 60)
      }
    })()
    const t0 = Date.now()
    const t = () => (Date.now() - t0) / 1000
    let rescued = 0
    let side = 1
    let stuck = { x: 0, z: 0, t: 0 }
    const held = new Set()
    const key = async (c, on) => {
      if (on === held.has(c)) return
      on ? held.add(c) : held.delete(c)
      await (on ? k.down(c) : k.up(c))
    }
    /** Rescues a bot that made no way for a while, so one snag does not end the count. */
    const free = async s => {
      if (Math.hypot(s.x - stuck.x, s.z - stuck.z) > 0.7) stuck = { x: s.x, z: s.z, t: t() }
      if (t() - stuck.t < 4) return
      rescued++
      stuck.t = t()
      const to = ahead(line, s.x, s.z, 5, 0)
      await page.evaluate(
        (x, z) => {
          const g = window.game
          const pl = g.player
          window.probe.skip = true
          if (pl.state === 'driving')
            pl.vehicle.moveTo?.(x, g.surface(x, z) + 0.3, z, pl.vehicle.heading, 0)
          else pl.place(x, z, pl.heading)
        },
        to.x,
        to.z
      )
    }
    /** Walks or runs along the route, near the shop fronts, for some seconds. */
    const walk = async (seconds, fast) => {
      const till = t() + seconds
      stuck.t = t()
      await key('KeyW', true)
      await key('ShiftLeft', fast)
      while (t() < till && t() < SECONDS) {
        const s = await state()
        const to = ahead(line, s.x, s.z, 3.5, side * 1.5)
        if (to.end && !r.loiter) break
        if (to.end) line.reverse()
        const err = wrap(Math.atan2(to.x - s.x, to.z - s.z) - s.yaw)
        if (Math.abs(err) > 0.22) await turn(page, s, err, 100)
        await free(s)
        await sleep(60)
      }
      await key('ShiftLeft', false)
    }
    if (!r.ride) {
      while (t() < SECONDS) {
        await walk(4, false)
        // Stand and look round, as someone who has lost their way does.
        await key('KeyW', false)
        let s = await state()
        await turn(page, s, 2.6, 800)
        await sleep(500)
        await turn(page, s, -2.6, 800)
        await walk(3.5, true)
        await k.press('Space', { delay: 80 })
        await walk(1.5, true)
        // Walk into the nearest shop front, turn the back to it, then go along it.
        const wall = await page.evaluate(() => window.probe.wall())
        if (wall !== null && t() < SECONDS - 5) {
          s = await state()
          await turn(page, s, wrap(wall - s.yaw), 200)
          await key('KeyW', true)
          await sleep(1500)
          await key('KeyW', false)
          await turn(page, s, Math.PI, 500)
          await sleep(1000)
          await turn(page, s, 1.4 * side, 300)
          await key('KeyW', true)
          await sleep(1300)
        }
        side = -side
      }
    } else {
      // Get on with the key a player uses, then drive with the keyboard alone.
      await k.press('KeyF', { delay: 90 })
      await page
        .waitForFunction(() => window.game.player.state === 'driving', { timeout: 9000 })
        .catch(() => console.log(`${name}: the hero did not get on`))
      let beat = 0
      while (t() < SECONDS - 5) {
        const s = await state()
        const to = ahead(line, s.x, s.z, 7, 0.8)
        if (to.end) break
        const err = wrap(Math.atan2(to.x - s.x, to.z - s.z) - s.heading)
        const kmh = s.speed * 3.6
        await key('KeyA', err > 0.07)
        await key('KeyD', err < -0.07)
        await key('KeyW', kmh < (Math.abs(err) > 0.4 ? 14 : 26))
        await key('KeyS', kmh > 36)
        await free(s)
        // Every few seconds something a real driver does: stop and reverse, then brush the side of the lane.
        if (t() > 9 + beat * 9) {
          beat++
          for (const c of ['KeyW', 'KeyA', 'KeyD']) await key(c, false)
          if (beat % 2) {
            await key('KeyS', true)
            await sleep(2600)
            await key('KeyS', false)
          } else {
            await key('KeyW', true)
            await key('KeyD', true)
            await sleep(900)
            await key('KeyD', false)
          }
          stuck.t = t()
        }
        await sleep(50)
      }
      for (const c of [...held]) await key(c, false)
      await k.down('Space')
      await sleep(900)
      await k.up('Space')
      await k.press('KeyF', { delay: 90 })
      await sleep(2600)
      await key('KeyW', true)
      await sleep(1500)
    }
    for (const c of [...held]) await key(c, false)
    filming = false
    await film
    const p = await page.evaluate(() => {
      const p = window.probe
      p.on = false
      return {
        seconds: p.seconds,
        hidden: p.hidden,
        gone: p.gone,
        near: p.near,
        jumps: p.jumps,
        events: p.events,
        away: p.away,
        slow: p.slow,
        steady: p.steady
      }
    })
    const minutes = p.seconds / 60
    results[name] = {
      minutes,
      hidden: (p.hidden * 60) / (minutes || 1),
      gone: (p.gone * 60) / (minutes || 1),
      near: (p.near * 60) / (minutes || 1),
      jumps: (p.jumps * 60) / (p.steady || 1),
      rescued,
      events: p.events.slice(0, 80)
    }
    console.log(
      `${name}: ${p.seconds.toFixed(0)} s, hidden ${results[name].hidden.toFixed(0)}, gone ${results[name].gone.toFixed(0)}, near ${results[name].near.toFixed(0)}, jumps ${results[name].jumps.toFixed(1)} a minute, rescued ${rescued}`
    )
    console.log(
      `${name}: ${p.away.toFixed(0)} s in scenes or menus, ${p.slow.toFixed(0)} s in frames over 80 ms, which count no jumps`
    )
    for (const e of p.events.slice(0, 14))
      console.log(`  ${e.t}s ${e.kind} at ${e.x}, ${e.z} ${e.why ?? ''}`)
    for (const [i, f] of frames.entries()) writeFileSync(`${tmp}/${i}.jpg`, f)
    const py = `
import sys
from PIL import Image, ImageDraw
tmp, dest, title = sys.argv[1:4]
marks = sys.argv[4:]
n = len(marks)
cols = 6
sheet = Image.new('RGB', (400 * cols, 225 * ((n + cols - 1) // cols)))
draw = ImageDraw.Draw(sheet)
for i in range(n):
    x, y = 400 * (i % cols), 225 * (i // cols)
    sheet.paste(Image.open(f'{tmp}/{i}.jpg').resize((400, 225)), (x, y))
    if marks[i].strip():
        draw.rectangle((x, y, x + 399, y + 224), outline='red', width=3)
        draw.rectangle((x, y, x + 7 * len(marks[i]) + 4, y + 13), fill='red')
        draw.text((x + 2, y + 1), marks[i], fill='white')
draw.rectangle((0, sheet.height - 14, 7 * len(title) + 4, sheet.height), fill='black')
draw.text((2, sheet.height - 13), title, fill='yellow')
sheet.save(dest, quality=82)
`
    const title = `${label} ${name}: hidden ${results[name].hidden.toFixed(0)}, gone ${results[name].gone.toFixed(0)}, near ${results[name].near.toFixed(0)}, jumps ${results[name].jumps.toFixed(1)} a minute`
    const made = spawnSync(
      'python3',
      ['-c', py, tmp, `${shots}/${label}-${name}.jpg`, title, ...marks.map(m => m || ' ')],
      { encoding: 'utf8' }
    )
    if (made.status) console.log(made.stderr)
  }
  mkdirSync(path.dirname(file(label)), { recursive: true })
  writeFileSync(file(label), JSON.stringify(results, null, 1))
  await browser.close()
}

const label = flag('label') ?? 'run'
await run(label, args.length ? args : Object.keys(ROUTES))
