import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import { Route, spot } from '../driver'
import { prop } from '../life/props'
import type { Npc } from '../npc'
import { store } from '../store'
import { Watch } from './guards'
import { Mounted, remount, saddle } from './mounted'
import type { MissionDef, Script } from './script'

const A = spot()
/** Where Pappu loads his lorry, on the highway to Dabok. */
const HAUL = { x: 15222, z: -4480 }
/** Height of the load on the lorry, in metres above its wheels. */
const BED = 2.35

/** The course through a list of places, by road. */
function course(m: Script, stops: readonly (readonly [number, number])[]) {
  const r = new Route()
  r.course(m.g.world, m.g.nav, stops)
  return r
}

/** Fails once someone gets too far ahead, with a warning first. */
function chasing(m: Script, who: Mounted, name: string, most: number) {
  let far = 0
  let told = false
  m.always(dt => {
    const d = who.position.distanceTo(m.g.player.pos)
    far = d > most ? far + dt : Math.max(0, far - dt * 2)
    if (far > 2 && !told) m.g.notify(name, 'They are getting away.', 'bad')
    told = far > 2
  })
  return m.failIf(() => far > 14, `${name} got away.`)
}

/** Metres the wedding party walks before it meets trouble. */
const WALK = 34

const BAND = [
  ['student_m', 0, -0.8, null],
  ['saree_1', 0.5, 0.8, null],
  ['ghagra_1', 1.8, -0.9, null],
  ['bandsman', 3.2, -0.7, 'dhol'],
  ['bandsman', 3.2, 0.7, 'dhol'],
  ['bandsman', 4.6, -0.8, 'trumpet'],
  ['bandsman', 4.6, 0.8, 'trumpet'],
  ['tshirt', 2.4, -2.1, 'lights'],
  ['tshirt', 2.4, 2.1, 'lights'],
  ['saree_2', 6.4, -0.8, null],
  ['nehru', 6.6, 0.8, null]
] as const

/** The wedding party. While on is true it walks along the route in front of the groom and dances. s is its place. */
function procession(m: Script, route: Route, s: number) {
  const { g } = m
  const people = BAND.map(([look, back, side, what]) => {
    route.at(s - back, A)
    const n = m.actor(look, A.x + A.dz * side, A.z - A.dx * side, Math.atan2(A.dx, A.dz))
    if (what) n.person.bone(what === 'dhol' ? 'spine' : 'head').add(prop(what))
    n.person.play(what === 'dhol' || what === 'trumpet' ? 'clap' : 'dance', {
      loop: true,
      upper: true
    })
    return n
  })
  const band = g.sound.band('baraat')
  m.after(() => band?.stop())
  const p = { on: false, s, people }
  m.always(dt => {
    if (p.on) p.s += 1.05 * dt
    people.forEach((n, i) => {
      if (!n.alive || n.downFor > 0) return
      const [, back, side] = BAND[i]
      route.at(Math.max(0, p.s - back), A)
      const [x, z] = [A.x + A.dz * side, A.z - A.dx * side]
      const d = Math.hypot(x - n.pos.x, z - n.pos.z)
      if (d > 0.3) n.moveTo(x, z, d > 3 ? 3 : 1.25, dt)
      else n.halt(dt)
    })
    route.at(Math.max(0, p.s - 4), A)
    band?.update({ x: A.x, y: g.surface(A.x, A.z) + 1.5, z: A.z })
  })
  return p
}

/** After the robbery: a wedding, a forgery, and a race that a camel decides. */
export const ENCORE: MissionDef[] = [
  {
    id: 'baraat',
    title: 'The Runaway Groom',
    giver: 'Kaka Bhanwar',
    brief:
      'The wedding of Kaka’s nephew is back on. The nephew is not. He left on the wedding horse. Bring both back.',
    hero: 'veer',
    reward: 2200,
    x: 62,
    z: -357,
    hour: 18.7,
    after: ['deeds'],
    goals: [
      { text: 'Finish within 7 minutes', met: m => m.clock < 420 },
      { text: 'Lose less than 25% health', met: m => m.harm.you < 25 },
      { text: 'Keep guns out of the wedding', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      m.always(() => {
        if (!['fists', 'lathi'].includes(store.state.weapon) && g.input.held('fire')) m.slips++
      })
      const out = course(m, [
        [69, -359],
        [407, -1166],
        [646, -1531]
      ])
      const groom = new Mounted(m, 'horse', 'groom', out, 34, 0.6)
      m.failIf(() => groom.a.dead, 'The wedding horse was hurt. So was the wedding.')
      const caught = 1010
      let away = true
      m.always(() => {
        // He is already on his way while Kaka explains.
        if (away) groom.want = groom.s < 105 ? 3.6 : 0
      })
      // The wedding party waits past Hathi Pol, on the way to Chetak Circle. It gathers before you can see it.
      const way = course(m, [
        [407, -1166],
        [646, -1531]
      ])
      const goons: Npc[] = []
      const wedding = { party: null as ReturnType<typeof procession> | null }
      void m.meanwhile(
        m
          .until(() => groom.s > 620)
          .then(() => {
            out.at(caught, A)
            const party = procession(m, way, way.find(A.x, A.z, 0, way.length).s + 24)
            m.failIf(() => party.people.some(n => !n.alive), 'A wedding guest was hurt.')
            // Those who came to spoil it stand further up the road.
            way.at(party.s + WALK + 13, A)
            for (const [look, side, arm] of [
              ['enforcer', 0, 'lathi'],
              ['shirt_2', 1.7, 'fists'],
              ['tshirt', -1.7, 'lathi'],
              ['shirt_1', 2.9, 'fists']
            ] as const)
              goons.push(
                m.enemy(
                  look,
                  A.x + A.dz * side,
                  A.z - A.dx * side,
                  Math.atan2(-A.dx, -A.dz),
                  arm,
                  85
                )
              )
            wedding.party = party
          })
      )
      await m.part(
        async () => {
          const kaka = m.actor('retainer', 63.6, -355.4, -2.4)
          await m.say(
            'Kaka Bhanwar',
            'My nephew’s wedding is on again. She forgave him. Then somebody mentioned the first dance.',
            kaka,
            'worried'
          )
          await m.say('Veer', 'And?')
          await m.say(
            'Kaka Bhanwar',
            'And he took the horse. In full costume. He even has the umbrella. Take the spare one, quickly!',
            kaka
          )
          await saddle(m, 'horse', 'Get on the spare horse with {F|Y}')
        },
        async last => {
          if (!last) return
          out.at(caught - 14, A)
          await remount(m, 'horse', A.x, A.z, Math.atan2(A.dx, A.dz))
        }
      )
      await m.part(
        async () => {
          away = false
          const lost = m.track(groom, 'friend', 'Bunty')
          g.sound.tension(1)
          m.objective('Stay with Bunty until his horse tires. Hold {Shift|A} to gallop.')
          const rule = chasing(m, groom, 'Bunty', 130)
          let said = 0
          const LINES: [number, string, string][] = [
            [150, 'Bunty', 'Tell her I am sick! Tell her the horse is sick!'],
            [360, 'Veer', 'It is one dance, Bunty! Two minutes!'],
            [560, 'Bunty', 'There is choreography! There are twelve cousins!'],
            [780, 'Veer', 'You are riding a white horse in a turban. Everyone can see you!']
          ]
          let near = 0
          m.always(dt => {
            if (groom.s >= caught) return
            const d = groom.position.distanceTo(g.player.pos)
            // He looks round and spurs the horse when you come close, and tires near Hathi Pol.
            groom.want = d < 9 ? 10.4 : d < 30 ? 9.2 : d < 60 ? 7.4 : 4.6
            if (groom.s > 720) groom.want = Math.min(groom.want, 6.4)
            near = groom.s > 760 && d < 5 ? near + dt : 0
            if (said < LINES.length && groom.s > LINES[said][0]) {
              const [, who, text] = LINES[said++]
              void m.meanwhile(m.say(who, text, null, who === 'Bunty' ? 'worried' : 'neutral'))
            }
          })
          await m.until(() => near > 1.6 || groom.s >= caught)
          groom.want = 0
          rule()
          lost()
          g.sound.tension(0)
          await m.goTo(groom.position.x, groom.position.z, {
            radius: 7,
            text: 'Talk to Bunty',
            label: 'Bunty',
            kind: 'friend'
          })
          await m.say('Veer', 'Do you love her?')
          await m.say(
            'Bunty',
            'Yes! But my left foot is on the other side of my right foot.',
            null,
            'worried'
          )
          await m.say('Veer', 'Nobody looks at the groom’s feet. Everybody looks at the food.')
          await m.say('Bunty', 'That is true. That is so true. Is there paneer?', null, 'happy')
        },
        () => {
          away = false
          groom.jump(caught)
        }
      )
      groom.take(way)
      await m.until(() => !!wedding.party)
      const { party } = wedding
      if (!party) return m.fail('The wedding party went home.')
      const mark = m.track(groom, 'friend', 'Bunty')
      await m.part(
        async () => {
          party.on = true
          m.objective('Ride beside Bunty and see him to the hall')
          m.always(() => {
            groom.want = party.on && groom.s < party.s - 9 ? 1.6 : 0
          })
          const from = party.s
          await m.until(() => party.s > from + WALK)
          party.on = false
          await m.say(
            'Rocky’s Cousin',
            'This hall is booked! By my cousin! He is in jail, but he paid the deposit!',
            null,
            'angry'
          )
          await m.say('Veer', 'Then he can send his regrets.')
          if (!g.combat.ammo.lathi.owned) g.combat.give('lathi', 0)
          g.combat.select('lathi')
          g.sound.tension(2)
          await m.defeat(goons, 'Clear the road for the wedding. No guns.')
          g.sound.tension(0)
          await m.say('Kaka Bhanwar', 'Every wedding needs a small fight. Now we are lucky.')
        },
        async last => {
          party.s += WALK
          groom.jump(party.s - 9)
          for (const n of goons) g.crowd.drop(n)
          if (!last) return
          way.at(party.s + 6, A)
          await m.resume(A.x, A.z, undefined, Math.atan2(A.dx, A.dz))
        }
      )
      party.on = true
      const past = party.s
      await m.until(() => party.s > past + 20)
      party.on = false
      mark()
      way.at(party.s - 1, A)
      const [hx, hz] = [A.x + A.dz * 2.4, A.z - A.dx * 2.4]
      const kaka = m.actor('retainer', hx, hz, Math.atan2(-A.dz, A.dx))
      await m.goTo(hx, hz, {
        radius: 6,
        text: 'Join Kaka in front of the band',
        label: 'Kaka',
        kind: 'friend'
      })
      if (g.player.state === 'riding') {
        m.objective('Get off the horse with {F|Y}')
        await m.until(() => g.player.state === 'foot')
      }
      m.objective('Press {E} to dance')
      await m.until(() => g.player.state === 'foot' && g.input.hit('use'))
      m.objective('')
      g.player.frozen = true
      g.player.person.play('dance', { loop: true })
      kaka.person.play('dance', { loop: true })
      g.sound.play('cheer', { at: kaka.pos })
      await m.wait(7)
      g.player.person.stop('dance')
      kaka.person.stop('dance')
      g.player.frozen = false
      await m.say(
        'Kaka Bhanwar',
        'You dance like your father. He was also asked to stop.',
        kaka,
        'happy'
      )
    }
  },
  {
    id: 'letters',
    title: 'Very Small Letters',
    giver: 'Meera',
    brief:
      'Meera’s first forgery is about to be sold as real, at Ambrai Ghat, tonight. Cross the lake in the dark and take it back.',
    hero: 'meera',
    reward: 2600,
    x: -50,
    z: 110,
    hour: 22.4,
    after: ['deeds'],
    goals: [
      { text: 'Finish within 8 minutes', met: m => m.clock < 480 },
      { text: 'Raise no alarm', met: m => m.slips === 0 },
      { text: 'Put four guards to sleep', met: m => m.bonus > 0 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      const launch = () => {
        const v = m.vehicle('speedBoat', -67.9, 107.3, -2.64)
        m.failIf(() => v.wrecked, 'Your boat sank.')
        m.moor(v)
        return v
      }
      const dock = { x: -407, z: -178, heading: 0.1 }
      const boat = await m.part(
        async () => {
          const veer = m.actor('veer', -51.6, 111.4, 2.3)
          await m.say('Veer', 'So the painting is fake.', veer, 'worried')
          await m.say('Meera', 'The painting is excellent. The signature is fake. I was nineteen.')
          await m.say('Veer', 'And who bought it?', veer)
          await m.say(
            'Meera',
            'Rocky. Now his cousin sells it as three hundred years old. It is eleven.'
          )
          const v = launch()
          await m.board(v, 'Take the speedboat')
          await m.goTo(dock.x, dock.z, {
            radius: 11,
            stop: true,
            vehicle: v,
            text: 'Cross the lake to the dark side of Ambrai Ghat',
            label: 'Ambrai Ghat'
          })
          return v
        },
        async last => {
          const v = launch()
          if (last) await m.resume(dock.x, dock.z, v, dock.heading)
          return v
        }
      )
      const at = { x: -372, z: -212 }
      const canvas = m.prop(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.7, 0.05),
          new THREE.MeshStandardMaterial({ color: '#c8862e', emissive: '#5a2f08' })
        )
      )
      canvas.position.set(at.x, g.surface(at.x, at.z) + 0.85, at.z)
      const loops = [
        [
          [-396, -192],
          [-380, -190]
        ],
        [
          [-392, -206],
          [-376, -203],
          [-376, -196]
        ],
        [
          [-384, -216],
          [-364, -216]
        ],
        [
          [-360, -206],
          [-354, -194],
          [-366, -192]
        ],
        [[-370, -208]]
      ] as const
      const watch = new Watch(m)
      const guards = loops.map((loop, i) => {
        const n = m.enemy(
          (['shirt_2', 'tshirt', 'enforcer', 'shirt_1', 'nehru'] as const)[i],
          loop[0][0],
          loop[0][1],
          i * 1.3,
          i === 2 ? 'pistol' : 'lathi',
          70
        )
        watch.add(n, loop)
        return n
      })
      let loud = false
      const alarm = () => {
        if (loud) return
        loud = true
        m.slips++
        watch.end()
        for (const n of guards) g.gang.wake(n)
        g.sound.tension(3)
        void m.meanwhile(
          m.say('Rocky’s Cousin', 'Thief! That is a priceless antique!', null, 'angry')
        )
      }
      m.always(() => {
        if (!loud && (watch.seen >= 1 || guards.some(n => g.gang.isAwake(n)))) alarm()
      })
      g.sound.tension(1)
      await m.part(
        async () => {
          await m.goTo(at.x, at.z, {
            radius: 2.2,
            text: 'Take the painting. Press {Ctrl|L3} to keep low, and attack from behind to choke a guard.',
            label: 'Painting'
          })
        },
        async last => {
          if (last) await m.resume(at.x, at.z, undefined, Math.PI / 2)
        }
      )
      g.view.scene.remove(canvas)
      g.sound.play('pickup')
      await m.say('Meera', 'There you are. My initials, on the elephant’s toenail. Very small.')
      const pick = await m.choose('forgery', 'What happens to the painting?', [
        'Sink it in the lake',
        'Hang it in Kaka’s kitchen'
      ])
      m.objective('Get back to your boat')
      await m.board(boat, 'Get back to your boat')
      watch.end()
      if (!loud && guards.filter(n => !n.alive).length > 3) m.bonus = 600
      // They have boats too, and tonight nobody has lights.
      const stops: (() => void)[] = []
      const boats = [
        m.vehicle('speedBoat', -290, -260, 2.6),
        ...(loud ? [m.vehicle('speedBoat', -470, -60, 1.6)] : [])
      ]
      for (const b of boats) {
        m.seat(m.actor('tshirt', b.position.x, b.position.z, 0), b, 0)
        m.gunner('shirt_2', b, 1, 0.08)
        const d = m.chase(
          b,
          () => boat.position,
          () => Math.abs(boat.speed)
        )
        d.nerve = 0.9
        d.gap = 6
        stops.push(m.track(b, 'enemy', 'Cousin’s boat'))
      }
      g.sound.tension(3)
      if (!pick) {
        await m.goTo(-250, -40, {
          radius: 26,
          vehicle: boat,
          text: 'Head for the deep water in the middle of the lake',
          label: 'Deep water'
        })
        g.sound.play('splash', { at: boat.position })
        void m.meanwhile(
          m.say('Meera', 'Goodbye, elephant. You were my best work.', null, 'worried')
        )
      }
      await m.goTo(-80, 104, {
        radius: 15,
        vehicle: boat,
        text: 'Lose the boats and get to Bansi Ghat',
        label: 'Bansi Ghat'
      })
      for (const s of stops) s()
      for (const b of boats) m.halt(b)
      g.sound.tension(0)
      const veer = m.actor('veer', -51.6, 111.4, 2.3)
      await m.goTo(-51.6, 111.4, {
        radius: 6,
        text: 'Step ashore and meet Veer',
        label: 'Veer',
        kind: 'friend'
      })
      if (pick) {
        await m.say(
          'Veer',
          'Is it for Kaka? He will ask why the elephant is smiling.',
          veer,
          'happy'
        )
        await m.say('Meera', 'Because it knows.', null, 'happy')
      } else {
        await m.say('Veer', 'You drowned it? What was it worth?', veer, 'worried')
        await m.say('Meera', 'To them, forty lakh. To me, eleven years of sleep.')
      }
    }
  },
  {
    id: 'camel',
    title: 'The Camel Decides',
    giver: 'Kaka Bhanwar',
    brief:
      'Kaka entered you in the camel race to Rani Road. He also bet on you. He did not ask the camel.',
    hero: 'veer',
    reward: 1800,
    x: -2486,
    z: -1588,
    hour: 7.4,
    after: ['climb', 'lathi'],
    goals: [
      { text: 'Finish within 8 minutes', met: m => m.clock < 480 },
      { text: 'Lose less than 30% health', met: m => m.harm.you < 30 },
      { text: 'Catch Toofan before he reaches the lake road', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      g.traffic.enabled = false
      g.traffic.clear()
      const road = course(m, [
        [-2486, -1588],
        [-1312, -1752],
        [-1017, -1567],
        [-504, -1456]
      ])
      const start = 26
      const riders = (['turban_1', 'turban_2', 'kurta_1'] as const).map(
        (look, i) => new Mounted(m, 'camel', look, road, start + [3, 0, 3][i], [-1.6, 1.8, 0.3][i])
      )
      const [toofan] = riders
      m.failIf(() => riders.some(r => r.a.dead), 'A camel was hurt. The race is off.')
      const half = 720
      await m.part(
        async () => {
          const kaka = m.actor('retainer', -2487.6, -1586.6, 0.8)
          await m.say(
            'Kaka Bhanwar',
            'Three camels, one prize, and my pension. The big one is Toofan. He has never lost. He has also never stopped.',
            kaka
          )
          await m.say('Veer', 'And mine?')
          await m.say('Kaka Bhanwar', 'Raju. He is a thinker.', kaka, 'happy')
          await saddle(m, 'camel', 'Get on Raju with {F|Y}')
          road.at(start, A)
          await m.goTo(A.x, A.z, {
            radius: 6,
            text: 'Ride to the starting line',
            label: 'Start',
            kind: 'race'
          })
          for (const c of ['3', '2', '1']) {
            g.activities.banner(c)
            g.sound.play('uiMove')
            await m.wait(1)
          }
          g.sound.play('uiSelect')
        },
        async last => {
          if (!last) return
          road.at(start, A)
          await remount(m, 'camel', A.x, A.z, Math.atan2(A.dx, A.dz))
        }
      )
      let gone = start
      let racing = true
      const off = (n: number) => riders.filter(r => r.s > n + 1).length + 1
      let place = 0
      m.always(() => {
        gone = road.find(g.player.pos.x, g.player.pos.z, gone - 40, gone + 80).s
        if (!racing) return
        riders.forEach((r, i) => {
          // They pull ahead of a slow rider and wait for a lost one.
          const lead = r.s - gone
          r.want = THREE.MathUtils.clamp(9.2 - (lead - 14 + i * 9) * 0.09, 5, 9.7)
        })
        const now = off(gone)
        if (now !== place) {
          place = now
          m.objective(
            `Race to Rani Road. You are ${['1st', '2nd', '3rd', '4th'][now - 1]} of 4. Hold {Shift|A} to gallop.`
          )
        }
      })
      await m.part(
        async () => {
          g.sound.tension(1)
          const lost = m.failIf(
            () => Math.abs(road.find(g.player.pos.x, g.player.pos.z, 0, road.length).side) > 70,
            'You left the course.'
          )
          await m.until(() => toofan.s > half || gone > half)
          lost()
        },
        async last => {
          if (!last) return
          gone = half - 20
          riders.forEach((r, i) => {
            r.jump(half + [30, -26, -34][i])
          })
          road.at(gone, A)
          await remount(m, 'camel', A.x, A.z, Math.atan2(A.dx, A.dz))
        }
      )
      racing = false
      riders[1].want = riders[2].want = 0
      // Somebody's cousin brought firecrackers.
      g.sound.play('explosion', { at: toofan.position, gain: 0.5 })
      toofan.lose()
      const wild = toofan
      g.sound.tension(2)
      await m.say(
        'Rider',
        'Firecrackers! Who brings firecrackers to a camel race? Toofan! My prize bag is on his neck!'
      )
      const stop = m.track(wild, 'objective', 'Toofan')
      const rule = chasing(m, wild, 'Toofan', 140)
      m.objective('Ride up beside Toofan and press {E} to grab his rope')
      let grabs = 0
      let nextAt = 0
      wild.wild = 0.35
      m.always(() => {
        const d = wild.position.distanceTo(g.player.pos)
        wild.want = m.clock < nextAt ? 10.6 : d < 12 ? 8.2 : d < 45 ? 8.8 : 5.4
        if (wild.s > road.length - 60) wild.want = 3
        if (wild.s > 1700) m.slips = 1
      })
      await m.until(() => {
        const d = wild.position.distanceTo(g.player.pos)
        if (d < 4.6 && m.clock > nextAt && g.input.hit('use')) {
          grabs++
          m.counter('Rope', grabs, 3)
          g.sound.play('whoosh', { at: wild.position })
          g.camera.jolt(0.3)
          // He shakes you off twice, and then he is out of ideas.
          nextAt = m.clock + (grabs < 3 ? 3.2 : 0)
          if (grabs === 1) void m.meanwhile(m.say('Veer', 'Got you! No. No, I have not got you.'))
          if (grabs === 2)
            void m.meanwhile(m.say('Veer', 'We can do this all day, Toofan. Please say no.'))
        }
        return grabs >= 3
      })
      rule()
      stop()
      m.counter('', 0, 0)
      wild.want = 0
      wild.wild = 0
      m.always(() => {
        wild.want = 0
      })
      g.sound.tension(0)
      g.sound.play('cheer', { at: wild.position })
      await m.wait(1.5)
      await m.say('Veer', 'Good camel. Good. Now, where is the prize bag?')
      await m.say('Veer', 'Toofan. What are you chewing?', null, 'worried')
      await m.say('Kaka Bhanwar', 'Forty thousand rupees. In small notes. He has expensive taste.')
      await m.say('Veer', 'So who won?')
      await m.say(
        'Kaka Bhanwar',
        'The camel. It is always the camel. I had a small bet on that also.',
        null,
        'happy'
      )
    }
  },
  {
    id: 'lorry',
    title: 'Horn OK Please',
    giver: 'Meera',
    brief:
      'The Sun of Mewar flies to Delhi for safekeeping. Pappu drives it to Dabok in his lorry. You ride on top, with something from a film set.',
    hero: 'veer',
    reward: 5000,
    x: HAUL.x,
    z: HAUL.z,
    hour: 17,
    after: ['baraat', 'letters'],
    goals: [
      { text: 'Keep the lorry above 60%', met: m => !(m.slips & 1) },
      { text: 'Lose less than 40% health', met: m => m.harm.you < 40 },
      { text: 'Stop every vehicle they send', met: m => !(m.slips & 2) }
    ],
    run: async m => {
      const { g } = m
      const p = g.player
      g.police.enabled = false
      g.traffic.enabled = false
      g.traffic.clear()
      const road = course(m, [
        [HAUL.x, HAUL.z],
        [17392, -5090],
        [18553, -5396]
      ])
      const start = 16
      road.at(start, A)
      const truck = m.vehicle('truck', A.x, A.z, Math.atan2(A.dx, A.dz))
      m.tough(truck, 0.88, 0)
      m.failIf(
        () => truck.wrecked || truck.health < 0.05,
        'The lorry is finished, and the Sun is gone.'
      )
      const pappu = m.actor('shirt_1', A.x, A.z, 0)
      const had = g.combat.ammo.minigun.owned
      const up = () => {
        m.seat(pappu, truck, 0)
        const seat = { x: 0, y: 0, z: 0, heading: p.heading, distance: 4.4, height: 2, by: truck }
        const at = new THREE.Vector3()
        const ride = () => {
          at.set(0, BED, -1.5).applyQuaternion(truck.quaternion).add(truck.position)
          seat.x = at.x
          seat.y = at.y
          seat.z = at.z
          seat.heading = g.camera.yaw
        }
        ride()
        p.carried = seat
        m.always(() => {
          if (p.carried === seat) ride()
        })
        g.combat.give('minigun', 1200)
        g.combat.select('minigun')
        g.camera.yaw = truck.heading + Math.PI
      }
      const down = () => {
        p.carried = null
        if (!had) {
          g.combat.ammo.minigun.owned = false
          g.combat.select('fists')
        }
      }
      m.after(down)
      m.always(() => {
        if (truck.health < 0.6) m.slips |= 1
      })
      const drive = () => {
        const d = m.chase(truck, () => ({ x: 18553, z: -5396 }))
        d.ram = false
        d.pace = 1.2
        d.cap = 15.5
        return d
      }
      let driver: ReturnType<typeof drive>
      const foes: Vehicle[] = []
      const send = (kind: 'bullet' | 'fortuner', gap: number) => {
        const at = m.behind(truck, 95)
        const v = m.vehicle(
          kind,
          at.x,
          at.z,
          at.heading,
          kind === 'fortuner' ? { color: 0x1c1c1e } : {}
        )
        m.seat(m.actor('tshirt', at.x, at.z, 0), v, 0)
        m.gunner('shirt_2', v, 1, 0.09)
        const d = m.chase(
          v,
          () => truck.position,
          () => Math.abs(truck.speed)
        )
        d.nerve = 0.95
        d.gap = gap
        foes.push(v)
        const stop = m.track(v, 'enemy', 'Cousin’s men')
        // Now and then one comes close enough to push.
        m.always(() => {
          d.gap = kind === 'fortuner' && (m.clock + gap) % 17 < 4 ? 3 : gap
        })
        void m.meanwhile(m.until(() => v.wrecked).then(stop))
      }
      const alive = () =>
        foes.filter(v => !v.wrecked && v.position.distanceTo(truck.position) < 160).length
      const wave = async (list: ['bullet' | 'fortuner', number][]) => {
        for (const [k, gap] of list) {
          send(k, gap)
          await m.wait(1.6)
        }
        const from = m.clock
        await m.until(() => !alive() || m.clock > from + 32)
      }
      await m.part(
        async () => {
          pappu.person.play('namaste')
          await m.say(
            'Pappu',
            'Boss! Forty bags of cement, one golden sun, and me. What can go wrong?',
            pappu,
            'happy'
          )
          await m.say('Veer', 'What is that thing on the roof?')
          await m.say(
            'Pappu',
            'From a film. My cousin does props. The gun is real. He has not noticed yet.',
            pappu
          )
          await m.goTo(truck.position.x, truck.position.z, {
            radius: 6,
            text: 'Climb on Pappu’s lorry',
            label: 'Lorry'
          })
          g.sound.play('doorClose', { at: truck.position })
          up()
        },
        async last => {
          if (!last) return
          await m.resume(truck.position.x + 4, truck.position.z, undefined, truck.heading)
          up()
        }
      )
      await m.part(
        async () => {
          driver = drive()
          g.sound.play('hornTruck', { at: truck.position })
          m.objective('Hold {Left Mouse|RT} to fire. Let the barrels cool when they glow.')
          await m.wait(4)
          void m.meanwhile(m.say('Pappu', 'Company! Two wheels, bad intentions!'))
          await wave([['bullet', 15]])
          m.objective('Keep Rocky’s cousin off the lorry')
          await wave([
            ['bullet', 13],
            ['bullet', 19]
          ])
          await m.say('Pappu', 'A Fortuner! It is always a Fortuner!')
          await wave([['fortuner', 14]])
        },
        async last => {
          if (!last) return
          const k = Math.min(road.length - 1500, start + 1500)
          road.at(k, A)
          truck.place(A.x, g.surface(A.x, A.z) + 0.4, A.z, Math.atan2(A.dx, A.dz))
          await m.resume(A.x, A.z, undefined, Math.atan2(A.dx, A.dz))
          truck.place(A.x, g.surface(A.x, A.z) + 0.4, A.z, Math.atan2(A.dx, A.dz))
          up()
          driver = drive()
          m.objective('Keep Rocky’s cousin off the lorry')
        }
      )
      g.sound.tension(3)
      await wave([
        ['fortuner', 13],
        ['bullet', 20]
      ])
      await m.say('Pappu', 'Did you hear that? That was my good mirror!', null, 'worried')
      await wave([
        ['fortuner', 12],
        ['fortuner', 21],
        ['bullet', 16]
      ])
      g.sound.tension(1)
      m.objective('Hold on. Dabok is close.')
      await m.until(() => driver.arrived || driver.left < 25)
      if (foes.some(v => !v.wrecked)) m.slips |= 2
      g.sound.tension(0)
      m.halt(truck)
      await m.until(() => Math.abs(truck.speed) < 0.6)
      down()
      const k = m.kerb(truck.position.x, truck.position.z)
      p.place(k.x, k.z, k.heading)
      m.unseat(pappu)
      pappu.pos.set(k.x + 1.4, g.surface(k.x + 1.4, k.z), k.z)
      await m.say(
        'Pappu',
        'We did it! Boss, the props man called. He asks if anyone has seen his gun.',
        pappu,
        'happy'
      )
      await m.say('Veer', 'What did you tell him?')
      await m.say('Pappu', 'I told him: horn OK please. And I hung up.', pappu, 'happy')
      m.keepVehicle(truck)
    }
  }
]
