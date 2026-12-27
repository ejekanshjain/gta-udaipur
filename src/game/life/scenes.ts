import * as THREE from 'three'
import type { Rein } from '../../animals'
import type { LookId } from '../../people'
import type { Npc } from '../npc'
import type { VoiceId } from '../talk/script'
import { CREWS, crewAt } from './gangs'
import { type PropKind, prop } from './props'
import type { SceneKind } from './schedule'
import { Procession, type Stage } from './stage'

const V = new THREE.Vector3()
const ROAD_AT = { x: 0, z: 0, dx: 0, dz: 0 }
const some = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
const between = (a: number, b: number) => a + Math.random() * (b - a)

const MEN: LookId[] = ['shirt_1', 'shirt_2', 'tshirt', 'kurta_1', 'student_m', 'nehru']
const WOMEN: LookId[] = ['saree_1', 'salwar_1', 'salwar_2', 'ghagra_1', 'kurti_1']
const ELDERS: LookId[] = ['turban_1', 'turban_2']
const GUESTS: LookId[] = [
  'nehru',
  'kurta_1',
  'saree_1',
  'ghagra_1',
  'salwar_1',
  'turban_1',
  'kurta_2'
]
const VISITORS: LookId[] = [
  'tourist_m',
  'tourist_f2',
  'tourist_m4',
  'tourist_f',
  'tourist_m3',
  'tourist_f3',
  'tourist_m2'
]

/** Someone sits on a seat of the given height. */
function sit(n: Npc) {
  n.person.play('sit', { loop: true, fade: 0.01 })
}

/** Turns someone towards a point while they stand. */
const watch = (s: Stage, n: Npc, x: () => number, z: () => number) =>
  s.acts.set(n, dt => {
    n.halt(dt)
    n.face(x(), z(), dt)
  })

/** People who stop to look on from a loose half circle. */
function onlookers(s: Stage, count: number, radius: number, along = 0, out = 0) {
  const list: Npc[] = []
  for (let i = 0; i < count; i++) {
    const a = -0.9 + (i / Math.max(1, count - 1)) * 1.8 + between(-0.15, 0.15)
    const n = s.person(
      some([...MEN, ...WOMEN]),
      along + Math.sin(a) * radius,
      out + Math.cos(a) * radius
    )
    watch(
      s,
      n,
      () => s.x,
      () => s.z
    )
    list.push(n)
  }
  return list
}

/** Says something now and then, from someone who is free to talk. */
function chatter(s: Stage, every: number, say: () => [Npc | undefined, string]) {
  let at = 1.5
  return () => {
    if (s.t < at) return
    at = s.t + every * between(0.7, 1.5)
    const [n, words] = say()
    if (n && s.free(n) && n.pos.distanceTo(s.g.player.pos) < 20)
      s.g.talk.react(n, words, { loud: 1.2 })
  }
}

/** A line of people behind a leader. Each entry is a look, metres back, and metres to the left. */
function march(
  s: Stage,
  o: { off: number; pace: number; widest?: number },
  line: { look: LookId; back: number; side: number; voice?: VoiceId; act?: (n: Npc) => void }[]
) {
  const p = new Procession(s.g, s.spot, o.off, o.pace, o.widest)
  const list = line.map(q => {
    const at = p.point(q.back, q.side)
    const n = s.g.crowd.spawnNpc(q.look, at.x, at.z, Math.atan2(at.dx, at.dz))
    if (q.voice) s.g.talk.cast(n, q.voice)
    q.act?.(n)
    s.people.push(n)
    s.acts.set(n, dt => p.follow(n, q.back, q.side, dt))
    return n
  })
  return { p, list }
}

/** Moves the middle of the scene with a procession. */
const lead = (s: Stage, p: Procession, back: number, dt: number) => {
  p.advance(dt)
  const m = p.point(back)
  s.x = m.x
  s.z = m.z
}

/** How every happening is set up. Each one places its people and says what they do. */
export const SCENES: Partial<Record<SceneKind, (s: Stage) => void>> = {
  sweeper: s => {
    const n = s.person('ghagra_1', 0, 0.3, Math.PI / 2, 'villageWoman')
    const way = Math.random() < 0.5 ? 1 : -1
    let x = 0
    s.acts.set(n, dt => {
      // Bends to a patch of ground, then moves on to the next.
      const go = s.t % 6.5 > 5
      if (go) x += dt * 0.7 * way
      const p = s.at(x, 0.35 + Math.sin(x * 1.7) * 0.3)
      if (go) n.moveTo(p.x, p.z, 0.8, dt)
      else n.halt(dt)
      if (go && n.person.playing('sweep')) n.person.stop('sweep', 0.35)
      else if (!go && !n.person.playing('sweep')) n.person.play('sweep', { loop: true })
    })
  },

  milkman: s => {
    const man = s.person(some(['turban_2', 'shirt_2'] as LookId[]), 0, 0, 0.4, 'villageMan')
    const wife = s.person('saree_1', 0.9, -0.5, -1.2, 'housewife')
    s.put('can', -0.6, 0.2)
    s.put('can', -0.95, 0.05)
    man.person.play('pour', { loop: true })
    const say = chatter(s, 6, () => (Math.random() < 0.5 ? [wife, 'haggle'] : [man, 'haggle']))
    s.tick = () => {
      say()
      return s.t > 90
    }
  },

  school: s => {
    const kids: LookId[] = ['school_b', 'school_g', 'school_b', 'school_g', 'school_g']
    const { p, list } = march(
      s,
      { off: 0, pace: 1.35 },
      kids.map((look, i) => ({ look, back: i * 1.05, side: 2.6 + (i % 2) * 0.55 }))
    )
    const say = chatter(s, 7, () => [some(list), some(['smalltalk', 'laugh', 'joke'])])
    s.tick = dt => {
      lead(s, p, 2, dt)
      say()
      return false
    }
  },

  chai: s => {
    const cook = s.person('kurta_2', 0, -0.55, 0)
    s.g.talk.cast(cook, 'chaiwala', { goods: { name: 'chai', price: 10, heal: 12 } })
    s.put('crate', 0, 0.15)
    cook.person.play('pour', { loop: true })
    const cast = s.g.talk.casting('old')
    const looks = cast && cast.looks.length < 4 ? cast.looks : [some(MEN), some(ELDERS)]
    const guests = looks.map((l, i) => {
      const a = -0.8 + i * 1.1
      const n = s.person(l, 1.5 + Math.sin(a) * 0.75, 0.4 + Math.cos(a) * 0.75, a)
      s.give(n, 'glass')
      return n
    })
    if (cast && looks === cast.looks) s.g.talk.chat(guests, cast)
    const mid = s.at(1.5, 0.4)
    for (const n of guests)
      watch(
        s,
        n,
        () => mid.x,
        () => mid.z
      )
    if (!cast || looks !== cast.looks)
      for (const n of guests) {
        n.person.hold(null)
        n.person.play('chai', { loop: true, upper: true })
      }
    let clink = 3
    // The cook pours, then stirs the pan, by turns.
    let stirs = false
    const flame = s.at(0, 0.15)
    const pot = new THREE.Vector3(flame.x, s.g.ground.at(flame.x, flame.z) + 0.8, flame.z)
    const who = `chai ${flame.x}`
    s.ends.push(() => s.g.sound.loop('stove', who, 0, pot))
    s.tick = () => {
      s.g.sound.loop('stove', who, 0.7, pot)
      const stir = s.t % 14 > 7
      if (stir !== stirs && s.free(cook)) {
        stirs = stir
        cook.person.stop(stir ? 'pour' : 'fry', 0.4)
        cook.person.play(stir ? 'fry' : 'pour', { loop: true })
      }
      if (s.t > clink) {
        clink = s.t + between(4, 11)
        s.g.sound.play(Math.random() < 0.3 ? 'chaiPour' : 'chaiGlass', { at: guests[0].pos })
      }
      return s.t > 240
    }
  },

  cards: s => {
    s.put('crate', 0, 0)
    const list = [0, 1, 2, 3].map(i => {
      const a = (i / 4) * Math.PI * 2 + 0.4
      const [x, z] = [Math.sin(a) * 0.72, Math.cos(a) * 0.72]
      s.put('stool', x, z, a)
      const p = s.at(x, z)
      const n = s.person(i % 2 ? some(ELDERS) : some(MEN), x, z)
      n.heading = Math.atan2(s.x - p.x, s.z - p.z)
      sit(n)
      s.acts.set(n, () => {})
      return n
    })
    const say = chatter(s, 6, () => [some(list), some(['laugh', 'joke', 'smalltalk', 'insult'])])
    s.tick = () => {
      say()
      return s.t > 200
    }
  },

  cricket: s => {
    const { g } = s
    const bats = s.person(some(['tshirt', 'student_m', 'shirt_1'] as LookId[]), -5, 1.6)
    s.give(bats, 'bat')
    s.put('stumps', -5.9, 1.6)
    const bowls = s.person('student_m', 5, 1.6)
    const field = (
      [
        ['school_b', 1, 3.4],
        ['school_b', -2, -0.2],
        ['tshirt', 8, 2.8]
      ] as [LookId, number, number][]
    ).map(([l, a, o]) => s.person(l, a, o))
    const ball = s.put('ball', 5, 1.6)
    const wicket = s.at(-5, 1.6)
    const mark = s.at(5, 1.6)
    watch(
      s,
      bats,
      () => mark.x,
      () => mark.z
    )
    for (const n of [bowls, ...field])
      watch(
        s,
        n,
        () => wicket.x,
        () => wicket.z
      )
    const floor = ball.position.y
    // One ball: 0 to 0.75 s in the air to the bat, then it flies off, then someone throws it back.
    let t = -2
    let hit = { x: 0, z: 0, up: 0 }
    s.tick = dt => {
      const was = t
      t += dt
      if (was < -0.45 && t >= -0.45) bowls.person.play('swing', { upper: true })
      if (was < 0.55 && t >= 0.55) bats.person.play('swing')
      if (was < 0.75 && t >= 0.75) {
        const a = between(-1.1, 1.1)
        const k = between(4, 13)
        hit = { x: Math.cos(a) * k, z: Math.sin(a) * k * 0.5, up: between(1, 5) }
        g.sound.play('lathi', { at: bats.pos, gain: 0.6, rate: 1.5 })
        if (k > 10)
          for (const n of field) {
            n.person.play('cheer', { loop: false })
            if (n === field[0]) g.talk.react(n, 'cricket')
          }
      }
      const { spot } = s
      if (t < 0) ball.position.set(bowls.pos.x, floor + 1.3, bowls.pos.z)
      else if (t < 0.75) {
        const k = t / 0.75
        const y =
          k < 0.65 ? 1.9 - (k / 0.65) ** 2 * 1.85 : 0.05 + Math.sin(((k - 0.65) / 0.35) * 1.6) * 0.7
        ball.position.set(
          mark.x + (wicket.x - mark.x) * k,
          floor + y,
          mark.z + (wicket.z - mark.z) * k
        )
      } else if (t < 3) {
        const k = 1 - Math.exp(-(t - 0.75) * 1.5)
        const u = t - 0.75
        const along = hit.x * k
        const out = hit.z * k
        ball.position.set(
          wicket.x + spot.dx * along + spot.dz * spot.side * out,
          floor + Math.max(0.04, 0.7 + hit.up * u - 4.9 * u * u),
          wicket.z + spot.dz * along - spot.dx * spot.side * out
        )
        if (Math.random() < dt * 0.1) g.talk.react(some(field), 'cricket')
      } else if (t > 5.5) t = -1.5
      return s.t > 200
    }
  },

  elder: s => {
    const holy = Math.random() < 0.5
    s.put('stool', 0, -0.3)
    const n = s.person(holy ? 'sadhu' : 'turban_2', 0, -0.3, 0, holy ? 'sadhu' : 'oldMan')
    if (!holy) s.g.talk.cast(n, 'oldMan', { kind: 'holy' })
    sit(n)
    s.acts.set(n, () => {})
    s.tick = () => s.t > 260
  },

  argument: s => {
    const a = s.person(some(MEN), -0.6, 0.2, -Math.PI / 2)
    const b = s.person(some(MEN), 0.6, 0.2, Math.PI / 2)
    watch(
      s,
      a,
      () => b.pos.x,
      () => b.pos.z
    )
    watch(
      s,
      b,
      () => a.pos.x,
      () => a.pos.z
    )
    for (const n of [a, b]) n.person.play('argue', { loop: true })
    const crowd = onlookers(s, 3, 2.4)
    const fights = Math.random() < 0.35
    const say = chatter(s, 4, () => [
      some([a, b, some(crowd)]),
      some(['insult', 'insult', 'brawl'])
    ])
    s.tick = () => {
      say()
      if (fights && s.t > 14 && s.t < 24 && s.free(a) && s.free(b) && Math.random() < 0.02) {
        a.person.play(some(['punchL', 'punchR'] as const))
        b.person.play('hit')
        s.g.sound.play('punch', { at: b.pos, gain: 0.6 })
      }
      if (s.t < 30) return false
      // They cool down and shake it off.
      for (const n of [a, b]) n.person.stop('argue')
      s.g.talk.react(a, 'calm')
      return true
    }
  },

  thief: s => {
    const { g } = s
    const thief = s.person(some(['tshirt', 'shirt_3'] as LookId[]), 0, 0.5)
    const victim = s.person(some(['saree_1', 'salwar_2', 'tourist_f'] as LookId[]), -1.4, 0.3)
    const helper = s.person('shirt_1', -3, 0.6)
    s.give(thief, 'purse')
    const run = new Procession(g, s.spot, 2.4, 5.1)
    let paid = false
    const go = (n: Npc, back: number) => s.acts.set(n, dt => run.follow(n, back, 0, dt))
    go(thief, 0)
    go(victim, 4)
    go(helper, 6)
    g.later(0.4, () => g.talk.react(victim, 'thief', { main: true, loud: 1.6 }))
    s.tick = dt => {
      run.advance(dt)
      s.x = thief.pos.x
      s.z = thief.pos.z
      const p = g.player
      // Knock him down, or catch him by hand, and the purse goes back.
      const caught =
        thief.downFor > 0 ||
        !thief.alive ||
        (p.state === 'foot' && thief.pos.distanceTo(p.pos) < 1.2 && p.speed > 3.5)
      if (caught && !paid) {
        paid = true
        thief.person.hold(null)
        if (thief.downFor === 0 && thief.alive) thief.fall(V.set(0, 60, 0))
        g.later(1.2, () => {
          if (!s.free(victim)) return
          g.talk.react(victim, 'thanks', { main: true })
          g.pay(150)
          g.notify('Thief Caught', 'The owner gave you ₹150.', 'good')
        })
        s.t = 40
      }
      return s.t > 46
    }
  },

  accident: s => {
    const { g } = s
    const hurt = s.person(some(MEN), 0, 1.6)
    hurt.person.play('die', { fade: 0.01 })
    s.acts.set(hurt, () => {})
    const kinds = ['scooter', 'commuter'] as const
    const p = s.at(1.6, 1.9)
    const v = g.fleet.spawn(some(kinds), p.x, g.surface(p.x, p.z), p.z, s.facing(1.1))
    const crowd = onlookers(s, 5, 2.2, 0, 1.2)
    const kneel = s.person('shirt_1', -0.7, 1.2)
    kneel.person.play('fix', { loop: true })
    watch(
      s,
      kneel,
      () => hurt.pos.x,
      () => hurt.pos.z
    )
    // The crew walks in with their van already standing by.
    const w = g.world
    const { edge } = s.spot
    const back = s.spot.s > 9 ? s.spot.s - 8 : s.spot.s + 8
    const room = w.edgeWidth[edge] > 5 && w.edgeLen[edge] > back
    if (room) w.along(edge, back, ROAD_AT)
    const { x, z, dx, dz } = ROAD_AT
    const ambulance =
      room &&
      !g.solidAt(x + dx * 2, z + dz * 2, g.surface(x, z)) &&
      !g.solidAt(x - dx * 2, z - dz * 2, g.surface(x, z))
        ? g.fleet.spawn(
            'ambulance',
            x,
            g.surface(x, z),
            z,
            Math.atan2(dx, dz) + (back < s.spot.s ? 0 : Math.PI)
          )
        : null
    if (ambulance) ambulance.engineOn = true
    const crew = [s.person('shirt_2', -5, 1.2), s.person('student_m', -5.4, 2)]
    crew.forEach((n, i) => {
      s.acts.set(n, dt => {
        const to = s.at(-0.9 + i * 0.4, 2.3 - i * 0.2)
        if (n.moveTo(to.x, to.z, 2.4, dt) < 0.4 && !n.person.playing('work'))
          n.person.play('work', { loop: true, rate: 0.8 })
      })
    })
    const say = chatter(s, 5, () => [some(crowd), 'accident'])
    s.tick = () => {
      say()
      return s.t > 45
    }
    s.ends.push(() => {
      for (const c of [v, ambulance]) if (c && g.player.vehicle !== c) g.traffic.loose.add(c)
    })
  },

  fire: s => {
    const { g } = s
    const bin = s.put('bin', 0, -0.2)
    const { x, y, z } = bin.position
    const crew = [0, 1, 2].map(i => {
      const n = s.person(some(MEN), 2.4 + i * 1.3, 0.7 + (i % 2) * 0.5)
      s.give(n, 'bucket')
      let t = i * 1.7
      s.acts.set(n, dt => {
        // Run up, throw the water, run back for more.
        t += dt
        const near = t % 5 < 2.4
        const to = s.at(near ? 1.3 : 4.5 + i, 0.4 + i * 0.25)
        if (n.moveTo(to.x, to.z, 3.4, dt) < 0.4 && near) {
          n.face(x, z, dt)
          if (!n.person.playing('swing')) {
            n.person.play('swing')
            g.fleet.effects.puff('smoke', x, y + 0.8, z, 0.8, 0, 1, 0, 0.6)
          }
        }
      })
      return n
    })
    const crowd = onlookers(s, 4, 4.6)
    const say = chatter(s, 4, () => [some([...crowd, ...crew]), 'fire'])
    let puff = 0
    s.tick = dt => {
      say()
      const left = Math.max(0, 1 - s.t / 42)
      puff -= dt
      if (puff < 0 && left > 0 && g.player.pos.distanceTo(bin.position) < 90) {
        puff = 0.05
        for (let i = 0; i < 2; i++)
          g.fleet.effects.puff(
            'fire',
            x + between(-0.35, 0.35),
            y + 0.75,
            z + between(-0.2, 0.2),
            0.55 * left + 0.2,
            0,
            1 + left,
            0,
            0.3
          )
        g.fleet.effects.puff('smoke', x, y + 1.6 + left, z, 0.9, 0, 1.6, 0, 0.3)
      }
      return s.t > 50
    }
  },

  guard: s => {
    s.put('chair', 0, -0.35)
    const n = s.person('turban_2', 0, -0.35, 0, 'oldMan')
    s.give(n, 'lathi')
    sit(n)
    s.acts.set(n, () => {})
    s.tick = () => s.t > 300
  },

  gang: s => {
    const crew = crewAt(s.x, s.z) ?? CREWS[0]
    const looks: LookId[] = ['enforcer', 'tshirt', 'shirt_3']
    const list = looks.map((l, i) => {
      const a = -0.9 + i * 0.95
      const n = s.person(l, Math.sin(a) * 1.0, Math.cos(a) * 0.9 - 0.4, a + Math.PI, 'thug')
      if (i) s.give(n, crew.cloth, 'head')
      n.person.play(i ? 'talk' : 'laugh', { loop: true })
      return n
    })
    s.tick = dt => {
      s.g.life.gangs.watch(s, crew, list, dt)
      return s.t > 220
    }
  },

  tour: s => {
    const count = 5
    // Families from other states and pilgrims take tours too.
    const home = Math.random() < 0.3
    const first = Math.floor(Math.random() * VISITORS.length)
    const { p, list } = march(s, { off: 0, pace: 1 }, [
      { look: 'guide', back: 0, side: 2.3, voice: 'guide', act: n => s.give(n, 'guideFlag') },
      ...Array.from({ length: count }, (_, i) => ({
        look: home ? GUESTS[i % GUESTS.length] : VISITORS[(i + first) % VISITORS.length],
        back: 2 + Math.floor(i / 2) * 1.1,
        side: 2 + (i % 2) * 0.75,
        act: (n: Npc) => {
          if (i % 2 && !home) s.give(n, 'camera', 'spine')
        }
      }))
    ])
    const [guide, ...guests] = list
    let stop = 9
    const say = chatter(s, 7, () =>
      Math.random() < 0.7 ? [guide, 'tour'] : [some(guests), some(['smalltalk', 'joke', 'heat'])]
    )
    s.tick = dt => {
      say()
      // Walk a while, then stand and look up while the guide talks.
      if (s.t < stop) lead(s, p, 2, dt)
      else if (s.t > stop + 9) stop = s.t + between(9, 16)
      else
        for (const n of guests)
          if (Math.random() < dt * 0.15 && !n.person.playing('photo')) {
            n.person.play('photo')
            if (n.pos.distanceTo(s.g.player.pos) < 9)
              s.g.sound.play('cameraClick', { at: n.pos, gain: 0.4 })
          }
      return s.t > 260
    }
  },

  lost: s => {
    const { g } = s
    const n = s.person(some(VISITORS), 0, 0.2)
    const friend = Math.random() < 0.6 ? s.person(some(VISITORS), 0.7, 0) : null
    for (const m of [n, friend]) m?.person.play('text', { loop: true, upper: true })
    let asked = false
    s.tick = () => {
      const { player, talk } = g
      const d = n.pos.distanceTo(player.pos)
      if (
        !asked &&
        s.free(n) &&
        player.state === 'foot' &&
        d < 9 &&
        !talk.talking &&
        !g.police.stars
      ) {
        // Walk up to you with the phone still in hand.
        s.acts.set(n, step => {
          if (n.moveTo(player.pos.x, player.pos.z, 1.5, step) < 1.7) n.halt(step)
        })
        if (d < 2.1 && player.speed < 2) {
          n.person.stop('text')
          asked = talk.ask(n, some(['wayPalace', 'wayTemple', 'wayGhat', 'wayTower']))
          if (asked) s.acts.delete(n)
        }
      }
      return s.t > (asked ? 30 : 150)
    }
  },

  photo: s => {
    const sitter = s.person(some(VISITORS), -1.2, 0.1, Math.PI / 2)
    const shoots = s.person(
      some([...VISITORS, 'student_f', 'student_m'] as LookId[]),
      1.4,
      0.1,
      -Math.PI / 2
    )
    watch(
      s,
      sitter,
      () => shoots.pos.x,
      () => shoots.pos.z
    )
    watch(
      s,
      shoots,
      () => sitter.pos.x,
      () => sitter.pos.z
    )
    let next = 1
    s.tick = () => {
      if (s.t > next) {
        next = s.t + between(3, 6)
        shoots.person.play('photo')
        sitter.person.play(some(['wave', 'namaste', 'cheer'] as const), { loop: false })
        if (shoots.pos.distanceTo(s.g.player.pos) < 10)
          s.g.sound.play('cameraClick', { at: shoots.pos, gain: 0.4 })
      }
      return s.t > 80
    }
  },

  baraat: s => {
    const { g } = s
    const hang = (k: PropKind, where: 'r' | 'l' | 'head' | 'spine') => (n: Npc) => {
      s.give(n, k, where)
      n.person.play('clap', { loop: true, upper: true, rate: 1.3 })
    }
    const dance = (n: Npc) => n.person.play('dance', { loop: true, upper: true })
    const { p, list } = march(s, { off: 0, pace: 0.55, widest: 6 }, [
      { look: 'student_m', back: 0, side: -0.7, act: dance },
      { look: 'saree_1', back: 0.4, side: 0.7, act: dance },
      { look: 'nehru', back: 1.6, side: 0, act: dance },
      { look: 'ghagra_1', back: 1.9, side: 1.2, act: dance },
      { look: 'bandsman', back: 3.2, side: -0.6, act: hang('dhol', 'spine') },
      { look: 'bandsman', back: 3.2, side: 0.6, act: hang('dhol', 'spine') },
      { look: 'bandsman', back: 4.5, side: -0.8, act: hang('trumpet', 'head') },
      { look: 'bandsman', back: 4.5, side: 0.8, act: hang('trumpet', 'head') },
      { look: 'tshirt', back: 2.4, side: -2, act: n => s.give(n, 'lights', 'head') },
      { look: 'tshirt', back: 2.4, side: 2, act: n => s.give(n, 'lights', 'head') },
      { look: 'tshirt', back: 6, side: -2, act: n => s.give(n, 'lights', 'head') },
      { look: 'tshirt', back: 6, side: 2, act: n => s.give(n, 'lights', 'head') },
      ...GUESTS.map((look, i) => ({
        look,
        back: 9.4 + Math.floor(i / 2) * 1.1,
        side: (i % 2 ? 0.6 : -0.6) as number
      }))
    ])
    // The groom rides behind the band.
    const at = p.point(7.4)
    const horse = g.fauna.adopt('horse', at.x, at.z, Math.atan2(at.dx, at.dz))
    const groom = g.people.create('groom', 0.31)
    groom.pose('bike')
    groom.bone('spine').add(prop('parasol'))
    const band = g.sound.band('baraat')
    s.ends.push(() => {
      band?.stop()
      groom.dispose()
      horse.rein = null
      g.fauna.release(horse)
    })
    let rides = 0
    const rein: Rein = {
      x: at.x,
      z: at.z,
      heading: 0,
      speed: 0,
      turning: 0,
      front: 0,
      rear: 0,
      air: null,
      swim: false,
      kneel: false,
      buck: 0,
      floor: (x, z) => g.surface(x, z)
    }
    horse.rein = rein
    const say = chatter(s, 6, () => [some(list), some(['wedding', 'laugh', 'wedding'])])
    s.tick = dt => {
      lead(s, p, 4, dt)
      const h = p.point(7.4)
      const y = g.surface(h.x, h.z)
      const heading = Math.atan2(h.dx, h.dz)
      rides +=
        (Math.hypot(h.x - horse.position.x, h.z - horse.position.z) / Math.max(dt, 1e-3) - rides) *
        0.1
      const front = g.surface(h.x + h.dx * 0.6, h.z + h.dz * 0.6)
      const rear = g.surface(h.x - h.dx * 0.6, h.z - h.dz * 0.6)
      Object.assign(rein, { x: h.x, z: h.z, heading, speed: Math.min(1, rides), front, rear })
      groom.root.position.set(
        h.x - h.dx * 0.12,
        y + 1.34 + Math.sin(s.t * 5) * 0.015,
        h.z - h.dz * 0.12
      )
      groom.root.rotation.y = heading
      band?.update({ x: s.x, y: y + 1.5, z: s.z })
      say()
      return s.t > 240
    }
  },

  rally: s => {
    const { g } = s
    const flag = (n: Npc) => {
      s.give(n, 'flag')
      n.person.play('cheer', { loop: true, upper: true, rate: 0.7 })
    }
    const looks: LookId[] = [
      'kurta_1',
      'shirt_2',
      'turban_1',
      'saree_2',
      'shirt_1',
      'kurta_2',
      'ghagra_1',
      'tshirt',
      'nehru',
      'saree_1'
    ]
    const { p, list } = march(s, { off: 0, pace: 0.8, widest: 6 }, [
      {
        look: 'nehru',
        back: 0,
        side: 0,
        voice: 'shopkeeper',
        act: n => {
          s.give(n, 'mic')
          n.person.play('talk', { loop: true, upper: true })
        }
      },
      {
        look: 'shirt_1',
        back: 1.4,
        side: 1,
        act: n => {
          s.give(n, 'dhol', 'spine')
          n.person.play('clap', { loop: true, upper: true, rate: 1.2 })
        }
      },
      ...looks.map((look, i) => ({
        look,
        back: 2.8 + Math.floor(i / 2) * 1.2,
        side: i % 2 ? 0.8 : -0.8,
        act: i % 3 ? flag : undefined
      }))
    ])
    const band = g.sound.band('drums')
    s.ends.push(() => band?.stop())
    s.tick = dt => {
      lead(s, p, 3, dt)
      band?.update({ x: s.x, y: list[0].pos.y + 1.5, z: s.z })
      if (Math.random() < dt * 0.12)
        g.sound.play(Math.random() < 0.5 ? 'clap' : 'cheer', { at: list[4].pos, gain: 0.6 })
      return s.t > 200
    }
  },

  gangaur: s => {
    const { g } = s
    const women: LookId[] = [
      'ghagra_1',
      'saree_1',
      'ghagra_1',
      'ghagra_2',
      'saree_2',
      'ghagra_1',
      'saree_1',
      'ghagra_1'
    ]
    const { p, list } = march(
      s,
      { off: 0, pace: 0.7, widest: 7 },
      women.map((look, i) => ({
        look,
        back: Math.floor(i / 2) * 1.5,
        side: i % 2 ? 0.65 : -0.65,
        act: n => {
          if (i < 6) s.give(n, 'idol', 'head').scale.setScalar(0.72)
        }
      }))
    )
    const band = g.sound.band('drums')
    s.ends.push(() => band?.stop())
    const say = chatter(s, 7, () => [some(list), some(['wedding', 'laugh', 'greet'])])
    s.tick = dt => {
      lead(s, p, 3, dt)
      band?.update({ x: s.x, y: list[0].pos.y + 1.5, z: s.z })
      say()
      return s.t > 240
    }
  },

  holi: s => {
    const list = [0, 1, 2, 3, 4, 5].map(i => {
      const a = (i / 6) * Math.PI * 2
      const n = s.person(
        some([...MEN, ...WOMEN, 'school_b', 'school_g'] as LookId[]),
        Math.sin(a) * 1.7,
        0.6 + Math.cos(a) * 1.3,
        a
      )
      n.person.play('dance', { loop: true })
      return n
    })
    const band = s.g.sound.band('drums')
    s.ends.push(() => band?.stop())
    let next = 0
    const say = chatter(s, 5, () => [some(list), 'laugh'])
    s.tick = () => {
      say()
      band?.update({ x: s.x, y: list[0].pos.y + 1, z: s.z })
      if (s.t > next) {
        next = s.t + between(0.5, 1.4)
        const n = some(list)
        s.g.life.colour(n.pos)
        if (n.person.playing('dance')) n.person.play('cheer', { upper: true, loop: false })
      }
      return s.t > 160
    }
  }
}

/** Evening aarti: a priest with a lamp, bells, and people with folded hands. */
export function aarti(s: Stage) {
  const { g } = s
  const priest = s.person('priest', 0, 1.4, Math.PI, 'sadhu')
  s.give(priest, 'lamp')
  s.acts.set(priest, dt => {
    // The lamp draws slow circles before the goddess of the lake.
    priest.halt(dt)
    if (!priest.person.playing('wave')) priest.person.play('wave', { loop: true, rate: 0.55 })
  })
  const looks = [...WOMEN, ...ELDERS, ...MEN]
  for (let i = 0; i < 11; i++) {
    const n = s.person(
      looks[i % looks.length],
      -2.4 + (i % 4) * 1.6 + between(-0.2, 0.2),
      -0.7 - Math.floor(i / 4) * 1.1
    )
    n.person.play('clap', { loop: true, rate: 0.75 })
    watch(
      s,
      n,
      () => priest.pos.x,
      () => priest.pos.z
    )
  }
  const who = `aarti ${priest.pos.x}`
  let bell = 0
  s.ends.push(() => g.sound.loop('aarti', who, 0, priest.pos))
  s.tick = () => {
    g.sound.loop('aarti', who, 1, priest.pos)
    if (s.t > bell) {
      bell = s.t + between(5, 11)
      g.sound.play(Math.random() < 0.5 ? 'gong' : 'templeBell', { at: priest.pos, gain: 0.7 })
    }
    return g.view.sky.hour > 20.4 || g.view.sky.hour < 18
  }
}
