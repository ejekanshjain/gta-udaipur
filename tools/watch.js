/**
 * Watches the running game for faults that a person would see, and lists them in window.watch.log.
 *
 * Usage: from a tools/shoot.mjs script, after the game starts: await page.addScriptTag({ url: '/tools/watch.js' })
 * Each entry holds the page time in ms, the kind of fault, and what it happened to. The same fault on the same thing
 * shows once in five seconds. Nothing is checked behind a loading screen, and one second is skipped after it.
 */
;(() => {
  const g = window.game
  const log = []
  const said = new Map()
  const since = new Map()
  const was = new Map()
  const cam = g.view.camera.position.clone()
  const hero = g.player.pos.clone()
  const P = cam.clone()
  const names = new WeakMap()
  let n = 0
  let quiet = 0
  let state = ''
  let last = performance.now()
  window.watch = { log }

  const id = (o, kind) => {
    if (!names.has(o)) names.set(o, `${kind}#${++n}`)
    return names.get(o)
  }
  const at = p => `${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}`
  const say = (kind, who, text) => {
    const k = `${kind} ${who}`
    const now = performance.now()
    if (now - (said.get(k) ?? -1e9) < 5000) return
    said.set(k, now)
    log.push({ t: Math.round(now), kind, text: `${who} ${text}` })
  }
  /** Reports a state once it has lasted some seconds. */
  const lasting = (on, seconds, kind, who, text) => {
    const k = `${kind} ${who}`
    if (!on) return since.delete(k)
    const now = performance.now()
    if (!since.has(k)) since.set(k, now)
    if (now - since.get(k) > seconds * 1000) say(kind, who, text())
  }
  const core = new g.ball.constructor(0.08)
  /** Whether the middle of a body is inside something solid. Leaning on a wall is fine. */
  const buried = p =>
    !!g.physics.world.intersectionWithShape(
      { x: p.x, y: p.y + 1.05, z: p.z },
      { x: 0, y: 0, z: 0, w: 1 },
      core,
      undefined,
      0xffff0001
    )
  const seen = p => {
    const f = g.camera.forward
    P.copy(p).sub(g.view.camera.position)
    if (P.dot(f) < 0) return false
    P.copy(p)
      .setY(p.y + 1)
      .project(g.view.camera)
    return Math.abs(P.x) < 0.95 && Math.abs(P.y) < 0.95 && g.clearView(g.view.camera.position, p)
  }
  /** Where a person's feet should be, and whether anything else holds them up. */
  const walks = q =>
    !q.person.carried && !q.person.ragdolling && !g.seats.has(q) && q.alive && !q.gone

  const check = () => {
    const now = performance.now()
    const dt = (now - last) / 1000
    last = now
    const { player: p, fleet, crowd, physics } = g
    const eye = g.view.camera.position
    const playing = !g.loading && g.input.active
    if (!playing) quiet = now + 1000
    if (now < quiet || dt > 0.12) {
      was.clear()
      cam.copy(eye)
      hero.copy(p.person.position)
      return
    }
    const root = p.person.position
    if (![root.x, root.y, root.z, eye.x, eye.y, eye.z, p.heading].every(Number.isFinite))
      say('nan', 'hero', at(root))
    const pace =
      p.vehicle && p.inVehicle ? Math.abs(p.vehicle.speed) * 1.5 + 6 : 14 + Math.abs(p.vy ?? 0)
    const hop = root.distanceTo(hero)
    // A seat counts from another point of the body than the street does.
    if (hop > 0.25 + pace * dt && state === p.state)
      say(
        'jump',
        'hero',
        `moved ${hop.toFixed(2)} m in ${(dt * 1000).toFixed(0)} ms, ${p.state}, at ${at(root)}`
      )
    const swing = Math.hypot(
      eye.x - cam.x - (root.x - hero.x),
      eye.y - cam.y - (root.y - hero.y),
      eye.z - cam.z - (root.z - hero.z)
    )
    if (swing > 1.3 && !g.camera.shot && !g.camera.cinema)
      say('camera jump', 'view', `${swing.toFixed(2)} m, ${p.state}, at ${at(eye)}`)
    state = p.state
    cam.copy(eye)
    hero.copy(root)
    const floor = g.surface(root.x, root.z, p.pos.y)
    if (p.state === 'foot') {
      lasting(buried(p.pos), 0.5, 'in a wall', 'hero', () => at(p.pos))
      lasting(p.pos.y < floor - 0.3, 0.3, 'under the ground', 'hero', () => at(p.pos))
      lasting(!p.standing, 2.5, 'in the air', 'hero', () => at(p.pos))
      lasting(p.wantSpeed > 1 && p.speed < 0.2, 1.5, 'stuck', 'hero', () => at(p.pos))
    }
    if (!g.camera.first) {
      const near = physics.world.intersectionWithShape(
        eye,
        { x: 0, y: 0, z: 0, w: 1 },
        g.ball,
        undefined,
        0xffff0021
      )
      lasting(!!near, 0.1, 'camera in a wall', 'view', () => at(eye))
      for (const q of g.people.live) {
        const d = Math.hypot(eye.x - q.position.x, eye.z - q.position.z)
        const up = eye.y - q.position.y
        lasting(
          d < 0.32 && up > 0 && up < 1.9,
          0.1,
          'camera in a body',
          id(q, 'person'),
          () => `${q === p.person ? 'the hero' : ''} ${p.state} at ${at(eye)}`
        )
      }
    }
    const wet = g.world.shoreAt(eye.x, eye.z) < 0 && eye.y < g.world.waterLevel(eye.x, eye.z)
    lasting(
      wet && p.state !== 'swim',
      0.2,
      'camera under water',
      'view',
      () => `${p.state} at ${at(eye)}`
    )
    lasting(
      !wet && eye.y < g.ground.at(eye.x, eye.z) - 0.1,
      0.1,
      'camera under the ground',
      'view',
      () => at(eye)
    )

    const fresh = new Set()
    const known = was.size > 0
    const list = (o, kind, pos, name) => {
      fresh.add(o)
      const d = pos.distanceTo(eye)
      const old = was.get(o)
      if (!old && known && d < 25 && seen(pos))
        say('popped in', id(o, kind), `${name} at ${d.toFixed(0)} m, ${at(pos)}`)
      if (old && d < 40) {
        const step = pos.distanceTo(old.pos)
        const room = 0.5 + (Math.abs(o.speed ?? 0) * 1.6 + 12) * dt
        if (step > room && seen(pos))
          say('jump', id(o, kind), `${name} moved ${step.toFixed(2)} m, ${at(pos)}`)
      }
      if (old) {
        old.pos.copy(pos)
        old.d = d
        old.seen = d < 25 && seen(pos)
      } else was.set(o, { pos: pos.clone(), d, seen: false, kind, name })
    }
    for (const q of crowd.all) {
      list(q, 'person', q.person.position, q.look)
      if (q.pos.distanceTo(eye) > 35 || !walks(q) || !q.person.root.visible) continue
      const who = `${id(q, 'person')} ${q.look}`
      const y = q.person.position.y - g.surface(q.pos.x, q.pos.z, q.pos.y)
      lasting(
        Math.abs(y) > 0.3,
        0.7,
        'off the ground',
        who,
        () => `by ${y.toFixed(2)} m, ${at(q.pos)}`
      )
      lasting(buried(q.pos), 0.7, 'in a wall', who, () => at(q.pos))
      for (const o of crowd.all)
        if (o !== q && walks(o) && o.pos.distanceToSquared(q.pos) < 0.05)
          lasting(true, 0.7, 'in a person', who, () => at(q.pos))
      for (const v of fleet.all)
        if (v.position.distanceToSquared(q.pos) < 40)
          lasting(v.gap(q.pos) < -0.15, 0.7, 'in a vehicle', `${who} ${v.kind}`, () => at(q.pos))
    }
    for (const v of fleet.all) {
      list(v, 'vehicle', v.position, v.kind)
      const d = v.position.distanceTo(eye)
      if (d > 45 || v.spec.class === 'boat' || v.spec.class === 'air') continue
      const who = `${id(v, 'vehicle')} ${v.kind}`
      const y = v.position.y - g.surface(v.position.x, v.position.z, v.position.y)
      lasting(y < -0.35, 0.5, 'under the ground', who, () => `${y.toFixed(2)} m, ${at(v.position)}`)
      lasting(
        y > 1.2 && Math.abs(v.speed) < 0.5,
        1.5,
        'hangs',
        who,
        () => `${y.toFixed(2)} m, ${at(v.position)}`
      )
      const o = was.get(v)
      const still = Math.abs(v.speed) < 0.4 && v !== p.vehicle && v.mode === 'rest'
      if (o && still) {
        o.path = (o.path ?? 0) * Math.exp(-dt) + (o.was ? o.was.distanceTo(v.position) : 0)
        if (o.path > 0.12)
          say('shakes at rest', who, `${o.path.toFixed(2)} m, ${v.mode}, ${at(v.position)}`)
      }
      if (o) o.was = (o.was ?? P.clone()).copy(v.position)
      for (const w of fleet.all)
        if (
          w !== v &&
          names.get(w) > names.get(v) &&
          w.position.distanceToSquared(v.position) < 9
        ) {
          const r = (v.spec.size.x + w.spec.size.x) * 0.36
          lasting(
            w.position.distanceTo(v.position) < r,
            0.5,
            'in a vehicle',
            `${who} ${w.kind}`,
            () => at(v.position)
          )
        }
    }
    for (const a of g.animals.all) {
      list(a, 'animal', a.position, a.kind)
      if (a.position.distanceTo(eye) > 35) continue
      const y = a.position.y - g.surface(a.position.x, a.position.z, a.position.y)
      lasting(
        Math.abs(y) > 0.35 && a.kind !== 'langur' && a !== g.riding.beast,
        1,
        'off the ground',
        `${id(a, 'animal')} ${a.kind}`,
        () => `by ${y.toFixed(2)} m, ${at(a.position)}`
      )
    }
    for (const [o, w] of was)
      if (!fresh.has(o)) {
        was.delete(o)
        if (w.seen) say('vanished', id(o, w.kind), `${w.name} at ${w.d.toFixed(0)} m, ${at(w.pos)}`)
      }
  }
  const measure = g.measure.bind(g)
  g.measure = now => {
    measure(now)
    check()
  }
})()
