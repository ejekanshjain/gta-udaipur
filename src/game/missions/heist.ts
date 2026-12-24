import type { LookId } from '../../people'
import type { Vehicle } from '../../vehicles'
import type { Npc } from '../npc'
import { Companion } from './companion'
import { Watch } from './guards'
import { type Hand, handOf, share } from './plan'
import type { MissionDef, Script } from './script'
import { GATE, SAFE, SITE } from './site'

const LOOKS: Record<string, LookId> = {
  chhotu: 'student_m',
  ustad: 'ustad',
  pappu: 'pappu',
  rani: 'rani',
  bhima: 'enforcer',
  munna: 'munna'
}
/** Where the crew meets: the lakeside kerb on Rani Road. */
const DEN = { x: -1288, z: -1755 }
/** Rounds of the guards inside the yard, as offsets from its middle. */
const ROUNDS = [
  [
    [15, -4],
    [15, 12],
    [7, 11],
    [7, -5]
  ],
  [
    [-1, 6],
    [-1, -14],
    [6, -14],
    [6, 1]
  ],
  [
    [-7, 4],
    [-17, 4],
    [-17, 0],
    [-7, 0]
  ]
].map(l => l.map(([x, z]) => [SITE.x + x, SITE.z + z] as const))

const first = (h: Hand) => h.name.split(' ').at(-1) ?? h.name

/** The locksmith works until the safe opens. busy says when he has to stop. */
async function crack(m: Script, man: Npc, h: Hand, busy: () => boolean) {
  const { g } = m
  const need = 30 - h.skill * 20
  let done = 0
  let tick = 0
  m.always(dt => {
    if (done >= need) return
    if (man.pos.distanceTo(g.player.pos) > 60) return
    if (!busy()) done += dt
    man.face(SITE.x - 14.7, SITE.z + 11, dt)
    m.counter('Safe', Math.min(99, Math.round((done / need) * 100)), 100)
    if (m.clock > tick) {
      tick = m.clock + 1.4
      g.sound.play('dryFire', { at: man.pos, gain: 0.5 })
    }
  })
  await m.until(() => done >= need)
  m.counter('', 0, 0)
  g.sound.play('doorOpen', { at: man.pos })
  g.sound.play('cash')
}

/** Sends someone through a list of points at a run. */
function errand(m: Script, n: Npc, way: [number, number][]) {
  let i = 0
  m.always(dt => {
    if (!n.alive || n.downFor > 0 || i >= way.length) return
    if (n.moveTo(way[i][0], way[i][1], 4.2, dt) < 0.9) i++
    if (i >= way.length) n.halt(dt)
  })
  return () => i >= way.length
}

/** Someone on your side who shoots at whoever attacks you. */
function backup(m: Script, n: Npc, skill: number) {
  const { g } = m
  g.combat.arm(n.person, `crew${n.person.seed}`, 'pistol')
  let next = 0
  m.always(dt => {
    if (!n.alive || n.downFor > 0 || g.seats.has(n)) return
    let foe: Npc | null = null
    let near = 34
    for (const q of g.crowd.all) {
      if (!q.alive || q.team !== 'gang' || !g.gang.isAwake(q)) continue
      const d = q.pos.distanceTo(n.pos)
      if (d < near && g.clearView(n.pos, q.pos)) {
        near = d
        foe = q
      }
    }
    if (!foe) return
    n.face(foe.pos.x, foe.pos.z, dt * 2)
    if (m.clock < next) return
    next = m.clock + 1.1 + Math.random() * 0.9
    n.person.play('shoot', { upper: true })
    g.sound.play('pistol', { at: n.pos })
    if (Math.random() < skill * 0.6) foe.hurt(24, 'other')
  })
}

/** Pick up the deeds, lose the police, and bring them to Kaka. */
async function away(m: Script, car: Vehicle, stars: number) {
  const { g } = m
  g.police.enabled = true
  g.police.set(stars)
  g.sound.tension(2)
  m.objective('Lose the police. Get out of their sight and keep moving.')
  await m.until(() => g.police.stars === 0)
  g.police.enabled = false
  g.traffic.share = 0.15
  g.sound.tension(0)
  const kaka = m.actor('retainer', -110.2, -404.6, -2.2)
  await m.goTo(-111, -412, {
    radius: 10,
    text: 'Take the deeds to Kaka at Gangaur Ghat',
    label: 'Kaka',
    kind: 'home'
  })
  await m.say(
    'Kaka Bhanwar',
    'Forty-one names. I know every one of them. Tonight they sleep in their own houses.',
    kaka,
    'happy'
  )
  await m.say('Veer', 'And the cash?')
  await m.say(
    'Kaka Bhanwar',
    'What cash? I am an old man. I saw only paper. Very heavy paper.',
    kaka,
    'happy'
  )
  m.keepVehicle(car)
}

/** Three chapters: look the place over, find the right wheels, and open the safe. */
export const HEIST: MissionDef[] = [
  {
    id: 'recce',
    title: 'Eyes on the Hotel',
    giver: 'Meera',
    brief:
      'Rocky is in a cell, but the deeds he stole are still in his site office. Photograph the yard from three sides.',
    hero: 'meera',
    reward: 800,
    x: -1313.4,
    z: -1744.5,
    hour: 16.4,
    after: ['dabok'],
    goals: [
      { text: 'Finish within 5 minutes', met: m => m.clock < 300 },
      { text: 'Take every photo with little suspicion', met: m => m.slips === 0 },
      { text: 'Lose less than 10% health', met: m => m.harm.you < 10 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      const ride = await m.part(
        async () => {
          // Close together, so that no billboard stands between them and the camera.
          const veer = m.actor('veer', -1313.9, -1747, 0.2)
          await m.say('Veer', 'Rocky is inside. His hotel is outside. What is left to steal?', veer)
          await m.say(
            'Meera',
            'Forty-one deeds, in a safe, in a shed with a tin roof. On Monday his manager moves them.'
          )
          await m.say('Veer', 'So we have until Monday.', veer, 'worried')
          await m.say('Meera', 'It is Sunday.', null, 'happy')
          const v = m.vehicle('scooter', -1300, -1750, -1.8)
          await m.board(v, 'Get on the scooter')
          return v
        },
        async () => {
          const v = m.vehicle('scooter', -1300, -1750, -1.8)
          await m.resume(-1300, -1750, v)
          return v
        }
      )
      m.failIf(() => ride.wrecked, 'The scooter is finished.')
      const watch = new Watch(m)
      const beat = [
        ...ROUNDS,
        [
          [GATE.x + 6, GATE.z - 12],
          [GATE.x + 6, GATE.z + 12]
        ] as const,
        [
          [SITE.x - 25, SITE.z - 10],
          [SITE.x - 25, SITE.z + 14]
        ] as const
      ]
      const men = beat.map((loop, i) => {
        const n = m.enemy(i % 2 ? 'shirt_2' : 'tshirt', loop[0][0], loop[0][1], 0, 'lathi', 70)
        watch.add(n, loop)
        return n
      })
      m.failIf(() => watch.seen >= 1, 'The guards chased you off, and now they are counting faces.')
      m.failIf(
        () => men.some(n => g.gang.isAwake(n)),
        'You started a fight. This was meant to be a quiet look.'
      )
      const shots: [string, number, number, string][] = [
        [
          'the front gate',
          GATE.x + 23,
          GATE.z + 8,
          'A gate, a guard, and a sign with a lie on it.'
        ],
        [
          'the wall on the lake side',
          SITE.x + 4,
          SITE.z - 27,
          'Three men inside. One of them is asleep.'
        ],
        [
          'the gap in the back wall',
          SITE.x - 33,
          SITE.z + 2,
          'Somebody forgot four metres of wall. Good.'
        ]
      ]
      let n = 0
      for (const [name, x, z, line] of shots) {
        m.counter('Photos', n++, shots.length)
        await m.goTo(x, z, {
          radius: 6,
          text: `Walk close to ${name}. Crouch with {Ctrl|L3} so the guards notice you less.`,
          label: 'Viewpoint',
          kind: 'photo'
        })
        m.objective(`Press {E} to photograph ${name}`)
        await m.until(
          () => Math.hypot(g.player.pos.x - x, g.player.pos.z - z) < 12 && g.input.hit('use')
        )
        m.objective('')
        g.sound.play('cameraClick')
        m.flash()
        void m.meanwhile(m.say('Meera', line))
        await m.wait(1.5)
      }
      m.counter('', 0, 0)
      if (watch.peak > 0.5) m.slips++
      watch.end()
      await m.goTo(-1712, -1941, {
        radius: 14,
        text: 'Leave before anyone wonders about you',
        label: 'Rani Road'
      })
      await m.say('Meera', 'Come to the garage, Veer. Bring string and pins. We are making a wall.')
      await m.plan()
      const p = g.missions.plan
      await m.say(
        'Veer',
        p.approach === 'quiet'
          ? 'Caterers. I hope nobody asks me to cook.'
          : 'We are going to knock. Politely. With a truck.'
      )
      m.keepVehicle(ride)
    }
  },
  {
    id: 'tools',
    title: 'Borrowed Wheels',
    giver: 'Kaka Bhanwar',
    brief: 'The plan needs a big vehicle that nobody can trace to you. Go and borrow one.',
    hero: 'veer',
    reward: 1000,
    x: 660,
    z: -1546,
    hour: 11,
    after: ['recce'],
    goals: [
      { text: 'Finish within 9 minutes', met: m => m.clock < 540 },
      { text: 'Deliver it with little damage', met: m => m.harm.ride < 0.25 },
      { text: 'Lose less than 40% health', met: m => m.harm.you < 40 }
    ],
    run: async m => {
      const { g } = m
      const quiet = g.missions.plan.approach === 'quiet'
      g.police.enabled = false
      const spot = quiet ? { x: 631, z: -2760 } : { x: 1367, z: -1748 }
      const place = m.kerb(spot.x, spot.z)
      const van = m.vehicle(quiet ? 'tempo' : 'truck', spot.x, spot.z, place.heading + Math.PI / 2)
      m.failIf(() => van.wrecked, `The ${van.spec.name} is wrecked, and the plan with it.`)
      m.tough(van, 0.5, 0)
      await m.part(
        async () => {
          const kaka = m.actor('retainer', 661.5, -1544, 0)
          await m.say(
            'Kaka Bhanwar',
            quiet
              ? 'My nephew’s wedding has a caterer. My nephew’s wedding is cancelled. The tempo doesn’t know yet.'
              : 'Rocky’s cousin owes me a truck. He doesn’t know it yet. His men know even less.',
            kaka
          )
          // A motorcycle waits outside, for anyone who came on foot.
          const v = m.vehicle('commuter', 652, -1538, 0)
          const stop = m.track(v, 'objective', v.spec.name)
          void m.meanwhile(
            m.until(() => g.player.inVehicle || g.player.state === 'riding').then(stop)
          )
          await m.goTo(spot.x, spot.z, {
            radius: 45,
            text: `Go and find the ${van.spec.name}. Any vehicle will do.`,
            label: van.spec.name
          })
          m.keepVehicle(v)
        },
        () => m.resume(spot.x + 30, spot.z)
      )
      const men = [
        m.enemy('shirt_2', place.x, place.z, 0, 'lathi', 65),
        m.enemy('tshirt', place.x + 2, place.z + 2, 1, quiet ? 'fists' : 'pistol', 65)
      ]
      if (!quiet) men.push(m.enemy('enforcer', place.x - 2, place.z + 1, 2, 'lathi', 100))
      m.always(() => {
        if (men.some(n => n.alive && n.pos.distanceTo(g.player.pos) < (quiet ? 6 : 16)))
          for (const n of men) g.gang.wake(n)
      })
      void m.meanwhile(
        m
          .until(() => men.some(n => g.gang.isAwake(n)))
          .then(() =>
            m.say(
              quiet ? 'Cook' : 'Guard',
              quiet ? 'Oye! That is two hundred gulab jamun!' : 'That truck is not yours!',
              null,
              'angry'
            )
          )
      )
      await m.board(van, `Take the ${van.spec.name}`)
      let on = true
      if (!quiet)
        void m.meanwhile(
          m
            .until(() => Math.hypot(van.position.x - spot.x, van.position.z - spot.z) > 260)
            .then(() => {
              const at = m.behind(van, 90)
              const t = m.vehicle('fortuner', at.x, at.z, at.heading, { color: 0xf4f4f2 })
              m.seat(m.actor('enforcer', at.x, at.z, 0), t, 0)
              const d = m.chase(
                t,
                () => van.position,
                () => Math.abs(van.speed)
              )
              d.nerve = 0.7
              m.always(() => {
                d.gap = m.clock % 15 < 3 ? 2 : 10
                if (!on) m.halt(t)
              })
              g.sound.tension(2)
              m.track(t, 'enemy', 'The cousin')
              return m.say('Veer', 'The cousin found out.')
            })
        )
      await m.goTo(DEN.x, DEN.z, {
        radius: 12,
        stop: true,
        vehicle: van,
        text: quiet
          ? 'Drive the food to Rani Road. Gently: it is stacked badly.'
          : 'Drive the truck to Rani Road',
        label: 'Rani Road',
        kind: 'garage'
      })
      on = false
      g.sound.tension(0)
      await m.say(
        'Meera',
        quiet
          ? 'It smells wonderful. Nobody touch the paneer.'
          : 'It is very big. And very loud. Good.'
      )
    }
  },
  {
    id: 'deeds',
    title: 'The Safe Job',
    giver: 'Meera',
    brief:
      'One yard, one safe, one evening. Bring back forty-one deeds, and whatever else is in there.',
    hero: 'veer',
    reward: 0,
    x: -1296,
    z: -1744,
    hour: 18,
    after: ['tools'],
    goals: [
      { text: 'Finish within 10 minutes', met: m => m.clock < 600 },
      { text: 'Lose less than 60% health', met: m => m.harm.you < 60 },
      { text: 'Bring the whole crew home', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      const { plan, site } = g.missions
      const quiet = plan.approach === 'quiet'
      const lock = handOf(plan, 'lock')
      const drive = handOf(plan, 'drive')
      const cover = handOf(plan, 'cover')
      g.police.enabled = false
      site.setGate(quiet)
      m.after(() => site.setGate(true))
      g.combat.give('pistol', 60)
      const smith = m.actor(LOOKS[lock.id], DEN.x + 2, DEN.z + 4, 0)
      m.failIf(() => !smith.alive, `${lock.name} is dead, and the safe stays shut.`)
      const pal = new Companion(m, smith)
      const van = m.vehicle(quiet ? 'tempo' : 'truck', DEN.x, DEN.z, -1.8)
      m.tough(van, 0.7, 0.2)
      const outside = { x: GATE.x + 24, z: GATE.z }

      await m.part(
        async () => {
          await m.say(
            'Meera',
            lock.id === 'ustad'
              ? 'Same plan. Rahim rides with you.'
              : 'Same plan. Chhotu rides with you.'
          )
          await m.say(
            lock.name,
            lock.id === 'ustad'
              ? 'I built that model in 1988. I will apologise to it first.'
              : 'I watched three videos. Two of them were in Russian.',
            smith,
            'happy'
          )
          await m.board(van, `Get in the ${van.spec.name}`)
          m.objective(`Wait for ${first(lock)}`)
          await m.until(() => pal.riding)
          await m.goTo(outside.x, outside.z, {
            radius: 13,
            stop: quiet,
            vehicle: van,
            text: 'Drive to Rocky’s half-built hotel',
            label: 'Singhal Lake Resort'
          })
        },
        async last => {
          if (!last) return
          await m.resume(outside.x, outside.z, van, -1.57)
          pal.ride(van)
        }
      )

      const muscle = () => {
        const n = m.actor(LOOKS[cover.id], g.player.pos.x + 2, g.player.pos.z + 1, 0)
        backup(m, n, cover.skill)
        const c = new Companion(m, n, 2)
        void m.meanwhile(
          m
            .until(() => !n.alive)
            .then(() => {
              m.slips++
              return m.say('Meera', 'We lost a man. Keep going.', null, 'worried')
            })
        )
        return c
      }

      await m.part(
        () =>
          quiet ? sneak(m, van, pal, smith, lock, muscle) : siege(m, van, pal, smith, lock, muscle),
        async () => {
          site.setGate(true)
          await m.resume(outside.x + 4, outside.z)
          smith.pos.set(outside.x + 5, g.surface(outside.x + 5, outside.z + 2), outside.z + 2)
        }
      )

      // The driver waits where the plan said, with a car that depends on who you hired.
      const fast = drive.skill > 0.6
      const wait = m.kerb(outside.x, outside.z + 26)
      const car = m.vehicle(fast ? 'sports' : 'hatch', wait.x, wait.z, wait.heading - Math.PI / 2)
      m.tough(car, 0.6, 0.2)
      m.failIf(() => car.wrecked, 'The getaway car is wrecked.')
      pal.following = true
      void m.meanwhile(
        m.say(
          drive.name,
          fast
            ? 'Engine is warm. You drive, I complain.'
            : 'I brought the hatchback. The handbrake is a suggestion.'
        )
      )
      await m.board(car, `Run to ${first(drive)}’s car outside the gate`)
      await m.until(() => pal.riding || car.position.distanceTo(smith.pos) > 60)
      m.bonus = share(plan, quiet ? 1 : 0.85)
      await away(m, car, quiet ? 2 : 3)
    }
  }
]

/** The caterers: past the guard at the gate, across the yard behind their backs, and out with the deeds. */
async function sneak(
  m: Script,
  van: Vehicle,
  pal: Companion,
  smith: Npc,
  lock: Hand,
  muscle: () => Companion
) {
  const { g } = m
  const guard = m.actor('shirt_2', GATE.x + 2.5, GATE.z + 5.4, 1.57)
  guard.person.play('argue')
  await m.say('Guard', 'Food? Nobody told me about food.')
  await m.say('Veer', 'The paneer did not call ahead.')
  await m.say('Guard', 'Park inside. Touch nothing. Is there kheer?')
  await m.goTo(SITE.x + 11, SITE.z + 1, {
    radius: 4,
    stop: true,
    vehicle: van,
    text: 'Park in the yard',
    label: 'Yard'
  })
  m.objective('Get out')
  await m.until(() => g.player.state === 'foot')
  const watch = new Watch(m)
  const men = ROUNDS.map((loop, i) => {
    const n = m.enemy(
      (['tshirt', 'shirt_2', 'enforcer'] as const)[i],
      loop[2][0],
      loop[2][1],
      0,
      i ? 'lathi' : 'pistol',
      70
    )
    watch.add(n, loop)
    return n
  })
  let loud = false
  const alarm = () => {
    if (loud) return
    loud = true
    watch.end()
    for (const n of men) g.gang.wake(n)
    g.sound.tension(3)
    muscle()
    void m.meanwhile(m.say('Guard', 'Those are not caterers! There is no kheer!', null, 'angry'))
  }
  m.always(() => {
    if (!loud && (watch.seen >= 1 || men.some(n => g.gang.isAwake(n)))) alarm()
  })
  g.sound.tension(1)
  await m.goTo(SAFE.x, SAFE.z, {
    radius: 3,
    text: `Walk ${first(lock)} to the site office, behind the guards’ backs`,
    label: 'Site office'
  })
  // He may have caught on something. Out of your sight he takes a better way.
  const late = m.clock + 14
  m.objective(`Wait for ${first(lock)}`)
  await m.until(() => {
    if (m.clock > late && !pal.riding && !g.traffic.inView(smith.pos)) {
      const [x, z] = [SAFE.x + 2, SAFE.z - 2]
      smith.pos.set(x, g.surface(x, z), z)
    }
    return !pal.riding && smith.pos.distanceTo(g.player.pos) < 6
  })
  pal.following = false
  const there = errand(m, smith, [
    [SITE.x - 9, SITE.z + 11],
    [SAFE.x, SAFE.z]
  ])
  await m.until(there)
  m.objective(`Keep the guards away while ${first(lock)} opens the safe`)
  await crack(m, smith, lock, () =>
    men.some(n => n.alive && g.gang.isAwake(n) && n.pos.distanceTo(smith.pos) < 6)
  )
  await loot(m, lock, smith)
  if (!loud) {
    // The guard at the gate wants his kheer, so the alarm goes once you are nearly out.
    void m.meanwhile(m.until(() => g.player.pos.x > SITE.x + 14).then(alarm))
  }
}

/** The demolition: through the gate, then hold the yard until the safe opens. */
async function siege(
  m: Script,
  van: Vehicle,
  pal: Companion,
  smith: Npc,
  lock: Hand,
  muscle: () => Companion
) {
  const { g } = m
  const { site } = g.missions
  m.objective('Drive through the gate')
  const mark = g.markers.beacon(GATE.x + 2, GATE.z, 4)
  g.setGoal({ x: GATE.x + 2, z: GATE.z, label: 'Gate', kind: 'objective' })
  await m.until(
    () =>
      Math.abs(van.position.x - GATE.x) < van.spec.size.z / 2 + 1.4 &&
      Math.abs(van.position.z - GATE.z) < 5
  )
  mark()
  g.setGoal(null)
  site.smash()
  const men = [
    m.enemy('tshirt', SITE.x - 2, SITE.z - 4, 1.57, 'pistol', 65),
    m.enemy('shirt_2', SITE.x + 4, SITE.z + 12, 1.57, 'lathi', 65),
    m.enemy('enforcer', SITE.x - 12, SITE.z + 3, 1.57, 'lathi', 100),
    m.enemy('tshirt', SITE.x + 2, SITE.z - 11, 1.57, 'pistol', 65)
  ]
  for (const n of men) g.gang.wake(n)
  g.sound.tension(3)
  void m.meanwhile(m.say('Veer', 'Knock knock.', null, 'happy'))
  m.objective('Get out and hold the yard')
  await m.until(() => g.player.state === 'foot')
  muscle()
  pal.following = false
  await m.defeat(men, 'Clear the yard')
  const there = errand(m, smith, [
    [SITE.x + 6, SITE.z + 1],
    [SITE.x - 5, SITE.z + 8],
    [SITE.x - 7, SITE.z + 11],
    [SAFE.x, SAFE.z]
  ])
  m.objective(`Cover ${first(lock)} on the way to the office`)
  await m.until(there)
  const wave: Npc[] = []
  const send = (list: [LookId, number, number, 'pistol' | 'lathi' | 'smg'][]) => {
    for (const [look, dx, dz, arm] of list) {
      const n = m.enemy(look, SITE.x + dx, SITE.z + dz, 0, arm, 65)
      g.gang.wake(n)
      m.track(n, 'enemy', 'Rocky’s man')
      wave.push(n)
    }
  }
  const from = m.clock
  let sent = 0
  m.always(() => {
    if (sent === 0 && m.clock > from + 3) {
      sent = 1
      send([
        ['shirt_2', -24, 1, 'lathi'],
        ['tshirt', -26, 3, 'pistol']
      ])
      void m.meanwhile(m.say('Meera', 'Two more, through the gap at the back!'))
    } else if (sent === 1 && m.clock > from + 13) {
      sent = 2
      send([
        ['enforcer', 27, -2, 'smg'],
        ['shirt_2', 28, 2, 'lathi']
      ])
      void m.meanwhile(m.say('Meera', 'And two at the front gate!'))
    }
  })
  m.objective(`Keep them off ${first(lock)} until the safe opens`)
  await crack(m, smith, lock, () => wave.some(n => n.alive && n.pos.distanceTo(smith.pos) < 6))
  await loot(m, lock, smith)
}

async function loot(m: Script, lock: Hand, smith: Npc) {
  m.objective('')
  await m.say(
    lock.name,
    'Open! Forty-one deeds, a lot of cash, and a photo of Rocky hugging a swan.',
    smith,
    'happy'
  )
}
