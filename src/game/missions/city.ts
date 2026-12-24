import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import { sweep } from '../activities/races'
import { live } from '../activities/types'
import { spot } from '../driver'
import { prop } from '../life/props'
import type { Npc } from '../npc'
import { store } from '../store'
import { Mounted, remount, saddle } from './mounted'
import type { MissionDef, Script } from './script'
import { course, procession } from './wedding'

const A = spot()
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z)

/** Shows a share from 0 to 1 as a bar at the foot of the screen, with the good part marked. */
function bar(m: Script, label: string, from: number) {
  store.set({ play: { meter: { label, band: [from, 1] } } })
  live.mark = 0
  m.after(() => store.set({ play: null }))
  return (v: number) => {
    live.meter = v
  }
}

/** How hard a vehicle throws its load about in corners and under braking, in m/s². Its engine shaking does not count. */
function jolts(m: Script, v: Vehicle) {
  const out = { now: 0 }
  // The speed over the ground a quarter of a second ago, smoothed.
  let [x, z] = [0, 0]
  m.always(dt => {
    const l = v.body.linvel()
    if (Math.hypot(l.x, l.z) < 1.5 || m.g.player.vehicle !== v) {
      ;[x, z] = [l.x, l.z]
      out.now = 0
      return
    }
    const k = Math.min(1, dt * 4)
    const [ax, az] = [(l.x - x) * 4, (l.z - z) * 4]
    x += (l.x - x) * k
    z += (l.z - z) * k
    out.now += (Math.hypot(ax, az) - out.now) * Math.min(1, dt * 5)
  })
  return out
}

/** Where the tanker stops, and who waits there. */
const DRY: [name: string, x: number, z: number][] = [
  ['Delhi Gate', 1137, -965],
  ['Surajpole', 1315, -330],
  ['Udaipole', 1600, 60]
]

/** Lamps on the lake, in front of Gangaur Ghat. */
const LAMPS = [
  [-178, -330],
  [-196, -372],
  [-205, -415],
  [-190, -455],
  [-172, -290],
  [-170, -245]
] as const
/** The way of the procession boat: from Bansi Ghat up to Gangaur Ghat. */
const SAIL = [
  [-112, 86],
  [-140, 20],
  [-160, -60],
  [-168, -150],
  [-178, -240],
  [-186, -330],
  [-182, -388]
] as const

/** Four days in the life of the city: a dry summer, a strike, a wedding, and a festival on the lake. */
export const CITY: MissionDef[] = [
  {
    id: 'tanker',
    title: 'Every Drop',
    giver: 'Kaka Bhanwar',
    brief:
      'The rain broke the pipeline, and three neighbourhoods have no water. The police need a driver with a gentle foot.',
    hero: 'veer',
    reward: 1500,
    x: 662.9,
    z: -1559,
    hour: 9.2,
    after: ['kachori', 'lathi'],
    goals: [
      { text: 'Bring at least 70% of the water', met: m => m.slips === 0 },
      { text: 'Finish within 8 minutes', met: m => m.clock < 480 },
      { text: 'Lose less than 15% health', met: m => m.harm.you < 15 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      g.traffic.share = 0.35
      // Room to pull out from the kerb.
      sweep(g, 656, -1545, 22)
      const truck = m.vehicle('truck', 656, -1545, -0.32)
      m.tough(truck, 0.6, 0.2)
      m.failIf(() => truck.wrecked, 'The tanker is wrecked, and the street is wet.')
      const tank = m.prop(
        new THREE.Mesh(
          new THREE.CapsuleGeometry(1.02, 3.3, 6, 20).rotateX(Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: '#2f6f9f', roughness: 0.5, metalness: 0.2 })
        )
      )
      const at = new THREE.Vector3()
      let water = 1
      const show = bar(m, 'Water', 0.7)
      const shake = jolts(m, truck)
      m.always(dt => {
        tank.position
          .copy(at.set(0, 2.35, -1.55).applyQuaternion(truck.quaternion))
          .add(truck.position)
        tank.quaternion.copy(truck.quaternion)
        // Up to a gentle bend nothing spills. Then every hard corner costs.
        const over = shake.now - 4.2
        if (over > 0 && g.player.vehicle === truck) water -= Math.min(0.06, over * 0.012) * dt * 4
        water = Math.max(0, water)
        show(water)
      })
      m.failIf(() => water < 0.35, 'The tank is nearly empty. Nobody drinks a wet road.')
      await m.part(
        async () => {
          const kaka = m.actor('retainer', 661.4, -1557.2, 2.4)
          const cop = m.actor('inspector', 664.8, -1556.8, 3.4)
          await m.say(
            'Kaka Bhanwar',
            'The rain broke the pipeline. Three neighbourhoods have no water to drink. The tanker driver is stuck in Nathdwara.',
            kaka,
            'worried'
          )
          await m.say(
            'Veer',
            'The police want me to drive? Which side did the sun come up today?',
            null,
            'happy'
          )
          await m.say(
            'Inspector Rathore',
            'Jokes later. Corner fast and the water spills. Drive gently.',
            cop
          )
          await m.board(truck, 'Get in the water tanker')
        },
        async last => {
          if (last) await m.resume(656, -1545, truck, -0.32)
        }
      )
      const said = [
        ['Resident', 'The tanker is here! Bring the buckets!'],
        ['Resident', 'Stand in line! Pots first, buckets after!'],
        ['Resident', 'The children have been thirsty for two days. Bless you, brother.']
      ] as const
      let n = 0
      for (const [name, x, z] of DRY)
        await m.part(
          async () => {
            m.counter('Neighbourhoods', n, DRY.length)
            const people = m.meanwhile(
              m
                .until(() => dist(g.player.pos, { x, z }) < 110)
                .then(() => {
                  const k = m.kerb(x, z)
                  const [sx, sz] = [Math.cos(k.heading), -Math.sin(k.heading)]
                  return (['saree_1', 'kurta_2', 'ghagra_1', 'saree_2', 'shirt_2'] as const).map(
                    (look, i) => {
                      const o = i * 1.1 - 2.2
                      const c = m.actor(look, k.x + sx * o, k.z + sz * o, k.heading)
                      c.person.hold(prop('bucket'), 'r')
                      return c
                    }
                  )
                })
            )
            await m.goTo(x, z, {
              radius: 9,
              stop: true,
              vehicle: truck,
              text: `Drive the water to ${name}. Brake early, and take the bends slowly.`,
              label: name
            })
            const crowd = await people
            for (const c of crowd) c.person.play('cheer', { loop: true, upper: true })
            g.sound.play('splash', { at: truck.position, gain: 0.5 })
            void m.meanwhile(m.say(said[n][0], said[n][1], null, 'happy'))
            m.objective('Hold still while they fill their buckets')
            const from = truck.position.clone()
            const until = m.clock + 6
            await m.until(() => {
              if (truck.position.distanceTo(from) > 11)
                m.lose('You drove off before they had their water.')
              return m.clock > until
            })
            for (const c of crowd) c.person.stop('cheer')
            crowd[0].person.play('namaste')
            m.objective('')
            n++
          },
          async last => {
            n++
            if (last) await m.resume(x, z, truck)
          }
        )
      m.counter('', 0, 0)
      if (water < 0.7) m.slips++
      await m.say(
        'Veer',
        'Three neighbourhoods. And my shirt is the driest thing in the city.',
        null,
        'happy'
      )
      m.keepVehicle(truck)
    }
  },
  {
    id: 'strike',
    title: 'Not One Auto',
    giver: 'Kaka Bhanwar',
    brief:
      'Every auto in the city is on strike today. Kaka’s stand too. Go and see that nobody does anything silly.',
    hero: 'veer',
    reward: 1300,
    x: 1604,
    z: 60.1,
    hour: 11,
    after: ['tail'],
    goals: [
      { text: 'Reach the hospital with a minute to spare', met: m => m.slips === 0 },
      { text: 'Give them a smooth ride', met: m => m.bonus > 0 },
      gentleAuto()
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      g.traffic.share = 0.3
      sweep(g, 1599, 60, 16)
      const auto = m.vehicle('auto', 1597, 66, -0.03)
      m.failIf(() => auto.wrecked, 'The auto is wrecked.')
      m.tough(auto, 0.5, 0.2)
      const leader = m.actor('turban_1', 1602.6, 62.4, 2.6)
      const men = [
        m.actor('shirt_1', 1605.6, 63.4, 2.8),
        m.actor('shirt_2', 1606.4, 58.2, 0.4),
        m.actor('kurta_1', 1601.4, 57, 0.2)
      ]
      for (const n of men) n.person.play('cheer', { loop: true, upper: true, rate: 0.8 })
      const mother = m.actor('saree_1', 1599.8, 59.4, 1.2)
      const young = m.actor('saree_2', 1599, 58.2, 1)
      m.failIf(() => !mother.alive || !young.alive, 'Your passenger was hurt.')
      await m.part(
        async () => {
          await m.say(
            'Union Leader',
            'Not one auto runs today! The seth wants to remove our stand and build a parking lot here.',
            leader,
            'angry'
          )
          await m.say('Auto Driver', 'Strike! Strike! The stand is ours!', men[0], 'angry')
          await m.say(
            'Mother-in-Law',
            'Brother, my daughter-in-law must get to the hospital. The baby is coming! Someone please drive!',
            mother,
            'worried'
          )
          await m.say('Veer', 'A strike is a strike. But this baby has not joined the union.')
          await m.board(auto, 'Take the auto')
          m.seat(mother, auto, 1)
          m.seat(young, auto, 2)
        },
        async last => {
          m.seat(mother, auto, 1)
          m.seat(young, auto, 2)
          if (last) await m.resume(1597, 66, auto)
        }
      )
      const way = course(m, [
        [1600, 60],
        [905, -1320]
      ])
      const end = way.at(way.length - 4, { ...A })
      const shake = jolts(m, auto)
      let calm = 1
      const show = bar(m, 'Comfort', 0.5)
      let moaned = 0
      m.always(dt => {
        const over = shake.now - 5.5
        if (over > 0 && g.player.vehicle === auto) calm -= Math.min(0.08, over * 0.012) * dt * 4
        calm = Math.max(0, Math.min(1, calm + dt * 0.006))
        show(calm)
        if (over > 5 && m.clock > moaned) {
          moaned = m.clock + 16
          void m.meanwhile(
            m.say('Mother-in-Law', 'Slowly, brother, slowly! There is a pothole!', null, 'worried')
          )
        }
      })
      m.failIf(() => calm <= 0, 'You shook them so hard that they got out and walked.')
      m.timer(75 + way.length / 8.5)
      // Strikers stand across the road at two places. They let a horn through, not a hurry.
      const blocks = [0.3, 0.68].map(share => {
        const s = way.length * share
        way.at(s, A)
        const across = Math.atan2(A.dz, -A.dx)
        const autos = [-1.7, 1.7].map(o =>
          m.vehicle('auto', A.x + A.dz * o, A.z - A.dx * o, across + (o > 0 ? Math.PI : 0))
        )
        const crowd = (['shirt_2', 'tshirt', 'kurta_2'] as const).map((look, i) => {
          const o = i * 1.5 - 1.5
          const n = m.actor(
            look,
            A.x + A.dz * o - A.dx * 2.6,
            A.z - A.dx * o - A.dz * 2.6,
            Math.atan2(-A.dx, -A.dz)
          )
          n.person.play('argue', { loop: true, upper: true })
          return n
        })
        return { x: A.x, z: A.z, dx: A.dx, dz: A.dz, half: A.half, autos, crowd, open: false }
      })
      m.always(dt => {
        for (const b of blocks) {
          if (!b.open) continue
          b.crowd.forEach((n, i) => {
            const o = (i % 2 ? 1 : -1) * (b.half + 1.4)
            if (
              n.moveTo(b.x + b.dz * o - b.dx * (2 + i), b.z - b.dx * o - b.dz * (2 + i), 2.4, dt) <
              0.6
            )
              n.halt(dt)
          })
        }
      })
      for (const [i, b] of blocks.entries())
        await m.part(
          async () => {
            await m.goTo(b.x - b.dx * 11, b.z - b.dz * 11, {
              radius: 8,
              stop: true,
              vehicle: auto,
              text: i
                ? 'Another roadblock. Stop in front of it.'
                : 'Take them to the hospital. Stop at the strikers’ roadblock.',
              label: 'Roadblock'
            })
            m.objective('Press {H|Press LS} and ask them for the road')
            await m.until(() => g.input.hit('horn'))
            m.objective('')
            await m.say('Veer', 'Brothers! There is a baby in here who cannot wait for the seth!')
            b.open = true
            for (const n of b.crowd) n.person.stop('argue')
            await m.say('Auto Driver', 'Move, move! Make way! Get her there!', b.crowd[0], 'happy')
            // The two autos back out to their own sides.
            for (const v of b.autos) {
              v.mode = 'driven'
              v.engineOn = true
              v.input.handbrake = false
              v.input.throttle = -0.7
            }
            await m.wait(1.7)
            for (const v of b.autos) m.halt(v)
          },
          async last => {
            b.open = true
            b.autos.forEach((v, k) => {
              const o = (k ? 1 : -1) * (b.half + 1.8)
              v.place(b.x + b.dz * o, g.surface(b.x, b.z) + 0.4, b.z - b.dx * o, v.heading)
            })
            if (last) {
              await m.resume(b.x + b.dx * 8, b.z + b.dz * 8, auto, Math.atan2(b.dx, b.dz))
              m.timer(45 + (way.length * (i ? 0.32 : 0.7)) / 9)
            }
          }
        )
      await m.goTo(end.x, end.z, {
        radius: 10,
        stop: true,
        vehicle: auto,
        text: 'Hurry to the hospital, but take the bumps gently',
        label: 'Hospital',
        kind: 'hospital'
      })
      if (m.left < 60) m.slips++
      if (calm > 0.5) m.bonus = 300
      m.timer(null)
      store.set({ play: null })
      m.unseat(young)
      m.unseat(mother)
      young.setMood('calm')
      await m.wait(1.2)
      g.sound.play('bell')
      await m.say(
        'Mother-in-Law',
        'It is a girl! Good fortune has come! Shall we name her Auto Rani?',
        mother,
        'happy'
      )
      await m.say('Veer', 'Name her anything. Just do not let her drive like me.', null, 'happy')
      await m.say(
        'Union Leader',
        'You kept our honour today, son. The union stands behind you.',
        null,
        'happy'
      )
      m.keepVehicle(auto)
    }
  },
  {
    id: 'oonth',
    title: 'Raju Hates Tuesdays',
    giver: 'Kaka Bhanwar',
    brief:
      'The groom is at Sukhadia Circle. His camel is at Fateh Sagar. The camel has opinions about traffic.',
    hero: 'veer',
    reward: 1700,
    x: -251.5,
    z: -1924.1,
    hour: 16.4,
    after: ['climb'],
    goals: [
      { text: 'Arrive with 90 seconds to spare', met: m => m.slips === 0 },
      { text: 'Keep Raju from bucking', met: m => m.bonus > 0 },
      { text: 'Lose less than 30% health', met: m => m.harm.you < 30 }
    ],
    run: async m => {
      const { g } = m
      g.police.enabled = false
      g.traffic.share = 0.15
      const way = course(m, [
        // The camel waits beside the first bend.
        [-211, -2111],
        [742, -1874],
        [808, -2690]
      ])
      const party = way.length - 95
      await m.part(
        async () => {
          const uncle = m.actor('nehru', -253.6, -1922.6, 2.2)
          await m.say(
            'Groom’s Uncle',
            'My nephew’s wedding is at Sukhadia Circle, and the groom’s camel is standing here at Fateh Sagar!',
            uncle,
            'worried'
          )
          await m.say('Veer', 'And the groom?')
          await m.say(
            'Groom’s Uncle',
            'He is there, crying. Take Raju. A good camel, he just dislikes horns, dogs and Tuesdays.',
            uncle
          )
          await m.say('Veer', 'What day is it today?', null, 'worried')
          await m.say('Groom’s Uncle', 'And do not let him eat the marigolds!', uncle)
          await saddle(m, 'camel', 'Get on Raju with {F|Y}')
        },
        async last => {
          if (!last) return
          way.at(28, A)
          await remount(m, 'camel', A.x, A.z, Math.atan2(A.dx, A.dz))
        }
      )
      let mood = 1
      let bucked = 0
      let grumble = 0
      let calm = 0
      let on = true
      const show = bar(m, 'Raju’s Mood', 0.4)
      m.always(dt => {
        if (!on || !g.riding.riding) return
        let bother = 0
        const p = g.player.pos
        for (const v of g.fleet.all) {
          const d = v.position.distanceTo(p)
          if (d < 9 && Math.abs(v.speed) > 1) bother = Math.max(bother, 1 - d / 12)
        }
        for (const a of g.animals.all)
          if (a.kind === 'dog' && a.position.distanceTo(p) < 8) bother = Math.max(bother, 0.8)
        // A pat calms him whatever drives past. So does an empty stretch of road.
        if (g.player.speed < 0.6 && g.input.hit('use')) calm = 1.6
        calm = Math.max(0, calm - dt)
        const change = calm ? 0.22 : bother ? bother * -0.07 : 0.035
        mood = THREE.MathUtils.clamp(mood + change * dt, 0, 1)
        show(mood)
        if (bother > 0.4 && m.clock > grumble) {
          grumble = m.clock + 40
          void m.meanwhile(m.say('Raju', '(Raju has an opinion.)'))
        }
        if (mood <= 0) {
          bucked++
          mood = 0.45
          g.riding.provoke(1)
        }
      })
      let lost = 0
      const RIDE = 'Ride Raju to the wedding at Sukhadia Circle. Stop and press {E} to calm him.'
      let arrow: (() => void) | null = null
      m.always(dt => {
        const off = on && !g.riding.riding
        lost = off ? lost + dt : 0
        // A moment's grace, because getting on takes one.
        if (lost > 1.5 === !!arrow) return
        arrow?.()
        const raju = g.riding.friend
        arrow = lost > 1.5 && raju ? m.track(raju, 'objective', 'Raju') : null
        if (on) m.objective(arrow ? 'Get on Raju again with {F|Y}. Press {H} to call him.' : RIDE)
      })
      m.failIf(() => lost > 75, 'Raju went home without you.')
      const wedding = m.meanwhile(
        m
          .until(() => dist(g.player.pos, way.at(party, A)) < 330)
          .then(() => procession(m, way, party + 16))
      )
      await m.part(
        async () => {
          m.timer(330, () => {
            m.slips++
            g.notify('You Are Late', 'The band is on its third song. Keep going.', 'bad')
          })
          way.at(party, A)
          const { x, z } = { ...A }
          void m.meanwhile(
            m
              .wait(20)
              .then(() => m.say('Veer', 'Easy, Raju, easy. It is a bus. It only looks at you.'))
          )
          await m.goTo(x, z, {
            radius: 8,
            text: RIDE,
            label: 'Wedding'
          })
          if (m.left > 90) m.slips = 0
          else m.slips++
          m.timer(null)
          if (!bucked) m.bonus = 300
        },
        async last => {
          if (!last) return
          way.at(party, A)
          await m.resume(A.x, A.z, undefined, Math.atan2(A.dx, A.dz))
        }
      )
      on = false
      store.set({ play: null })
      const dance = await wedding
      void m.meanwhile(m.say('Wedding Guest', 'The camel is here! Beat the drums!', null, 'happy'))
      if (g.player.state === 'riding') {
        m.objective('Get off with {F|Y}, so the groom can get on')
        await m.until(() => g.player.state === 'foot')
        m.objective('')
      }
      const groom = m.actor('groom', g.player.pos.x + 1.6, g.player.pos.z + 0.6, 0)
      await m.say('Bunty the Groom', 'Raju, you are my one true brother.', groom, 'happy')
      await m.say('Bunty the Groom', 'Is my turban straight, brother?', groom, 'worried')
      await m.say('Veer', 'Straighter than the camel. Go!', null, 'happy')
      g.crowd.drop(groom)
      const own = g.riding.beast ?? g.riding.friend
      if (own) g.fauna.drop(own)
      const ride = new Mounted(m, 'camel', 'groom', way, party + 6)
      m.failIf(() => ride.a.dead, 'Raju was hurt. The wedding is off.')
      m.failIf(() => dance.people.some(n => !n.alive), 'A wedding guest was hurt.')
      dance.on = true
      m.always(() => {
        ride.want = dance.on && ride.s < dance.s - 9 ? 1.6 : 0
      })
      const mark = m.track(ride, 'friend', 'Bunty')
      m.objective('Walk in front of the groom')
      const from = dance.s
      await m.until(() => dance.s > from + 14)
      dance.on = false
      way.at(dance.s + 9, A)
      const goons: Npc[] = (
        [
          ['enforcer', 0, 'lathi'],
          ['shirt_2', 1.7, 'fists'],
          ['tshirt', -1.7, 'lathi']
        ] as const
      ).map(([look, side, arm]) =>
        m.enemy(look, A.x + A.dz * side, A.z - A.dx * side, Math.atan2(-A.dx, -A.dz), arm, 85)
      )
      await m.say(
        'Rocky’s Cousin',
        'Turn it round! This road is closed for the Singhal family!',
        null,
        'angry'
      )
      await m.say('Veer', 'Nobody turns a groom round. Not even the groom.')
      if (!g.combat.ammo.lathi.owned) g.combat.give('lathi', 0)
      g.combat.select('lathi')
      g.sound.tension(2)
      await m.defeat(goons, 'Clear the road for the wedding')
      g.sound.tension(0)
      dance.on = true
      void m.meanwhile(m.say('Wedding Guest', 'Dance! Uncle, mind your back!', null, 'happy'))
      m.objective('Press {E} to dance')
      await m.until(() => g.player.state === 'foot' && g.input.hit('use'))
      m.objective('')
      mark()
      g.player.frozen = true
      g.player.person.play('dance', { loop: true })
      g.sound.play('cheer', { at: g.player.pos, gain: 0.8 })
      await m.wait(7)
      g.player.person.stop('dance')
      g.player.frozen = false
      await m.say('Veer', 'The camel dances better. Write that down somewhere.', null, 'happy')
    }
  },
  {
    id: 'gangaur',
    title: 'Lamps on the Lake',
    giver: 'Meera',
    brief:
      'Tonight the Gangaur procession crosses the lake. Set the lamps out, then keep the boats without lights away from it.',
    hero: 'veer',
    reward: 1900,
    x: -50,
    z: 110,
    hour: 18.6,
    after: ['pichola'],
    goals: [
      { text: 'Set every lamp within 2 minutes', met: m => !(m.slips & 1) },
      { text: 'Turn every dark boat before it comes close', met: m => !(m.slips & 2) },
      { text: 'Lose less than 25% health', met: m => m.harm.you < 25 }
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
      const boat = await m.part(
        async () => {
          const sailor = m.actor('turban_2', -51.6, 111.4, 2.3)
          await m.say(
            'Nathu the Boatman',
            'Tonight is the Gangaur procession. All Mewar is at the ghat, and my boat leads!',
            sailor,
            'happy'
          )
          await m.say(
            'Meera',
            'The seth’s men are on the lake in boats without lights. They will make trouble in the crowd.',
            null,
            'worried'
          )
          await m.say(
            'Nathu the Boatman',
            'First set the lamps out on the lake. Then keep alongside the procession.',
            sailor
          )
          const v = launch()
          await m.board(v, 'Take the speedboat')
          return v
        },
        async last => {
          const v = launch()
          if (last) await m.resume(-67.9, 107.3, v, -2.64)
          return v
        }
      )
      const level = g.world.waterLevel(-180, -330)
      const lit = (x: number, z: number) => {
        const o = m.prop(prop('lamp'))
        o.scale.setScalar(2.4)
        o.position.set(x, level, z)
        const glow = m.prop(new THREE.PointLight('#ffb347', 26, 34, 1.6))
        glow.position.set(x, level + 0.9, z)
        m.always(() => {
          o.position.y = level + Math.sin(m.clock * 1.3 + x) * 0.05
        })
      }
      await m.part(
        async () => {
          const began = m.clock
          // The nearest lamp comes next, so the round is short from any side.
          const left = LAMPS.map(l => [...l] as [number, number])
          while (left.length) {
            m.counter('Lamps', LAMPS.length - left.length, LAMPS.length)
            const { pos } = g.player
            left.sort(
              (a, b) =>
                Math.hypot(a[0] - pos.x, a[1] - pos.z) - Math.hypot(b[0] - pos.x, b[1] - pos.z)
            )
            const [x, z] = left[0]
            await m.goTo(x, z, {
              radius: 8,
              vehicle: boat,
              text: 'Set the lamps out in front of Gangaur Ghat',
              label: 'Lamp'
            })
            left.shift()
            lit(x, z)
            g.sound.play('pickup')
          }
          m.counter('', 0, 0)
          if (m.clock - began > 120) m.slips |= 1
        },
        async last => {
          for (const [x, z] of LAMPS) lit(x, z)
          if (last) await m.resume(-150, -90, boat, 0)
        }
      )
      // Nathu's boat, with the idols, a song, and a crowd that trusts you.
      const nauka = m.vehicle('tourBoat', SAIL[0][0], SAIL[0][1], Math.PI)
      const crew = (['turban_2', 'ghagra_1', 'saree_1', 'saree_2', 'ghagra_1'] as const).map(
        (look, i) => {
          const n = m.actor(look, SAIL[0][0], SAIL[0][1], 0)
          m.seat(n, nauka, i * 2)
          return n
        }
      )
      m.failIf(() => crew.some(n => !n.alive), 'Someone on the procession boat was hurt.')
      const shine = m.prop(new THREE.PointLight('#ffcf87', 40, 40, 1.5))
      let leg = 1
      const sail = m.chase(
        nauka,
        () => ({ x: SAIL[leg][0], z: SAIL[leg][1] }),
        () => 3.4
      )
      sail.cap = 4
      sail.ram = false
      const mark = m.track(nauka, 'friend', 'Procession')
      m.always(() => {
        shine.position.set(nauka.position.x, nauka.position.y + 3, nauka.position.z)
        if (
          leg < SAIL.length - 1 &&
          dist(nauka.position, { x: SAIL[leg][0], z: SAIL[leg][1] }) < 16
        )
          leg++
      })
      void m.meanwhile(
        m.say('Women Singing', '(A traditional Gangaur song drifts over the water.)')
      )
      m.objective('Stay with the procession. Drive close to a dark boat to turn it away.')
      const dark: { v: Vehicle; close: number; gone: boolean }[] = []
      const send = (x: number, z: number) => {
        const v = m.vehicle('speedBoat', x, z, 0, { color: 0x16161a })
        m.seat(m.actor('tshirt', x, z, 0), v, 0)
        const b = { v, close: 0, gone: false }
        const away = { x, z }
        const d = m.chase(
          v,
          () => (b.gone ? away : nauka.position),
          () => (b.gone ? 0 : 3)
        )
        d.cap = 7.6
        const stop = m.track(v, 'enemy', 'Dark boat')
        m.always(dt => {
          if (b.gone) return
          const near = v.position.distanceTo(boat.position)
          // Your bow wave and your lamp in their faces: a second of that is enough.
          b.close = near < 14 ? b.close + dt : Math.max(0, b.close - dt)
          const k = v.position.distanceTo(nauka.position)
          if (k < 22) m.slips |= 2
          if (k < 8.5) m.lose('A dark boat rammed the procession.')
          if (b.close < 1) return
          b.gone = true
          d.cap = 16
          stop()
          g.sound.play('splash', { at: v.position })
        })
        dark.push(b)
      }
      // Each starts on open water, a good way off.
      const waves: [number, number, number][][] = [
        [[0.2, -280, -40]],
        [
          [0.45, -290, -190],
          [0.45, -270, 40]
        ],
        [
          [0.7, -300, -390],
          [0.72, -270, -130]
        ]
      ]
      const whole = SAIL.length - 1
      for (const wave of waves) {
        await m.until(() => leg / whole >= wave[0][0])
        // One after the other, so that you can always reach both.
        for (const [i, [, x, z]] of wave.entries())
          void m.meanwhile(m.wait(i * 9).then(() => send(x, z)))
        g.sound.tension(2)
        void m.meanwhile(m.say('Meera', 'There, without lights! Cut them off!', null, 'worried'))
        const sum = dark.length + wave.length
        await m.until(() => dark.length >= sum && dark.every(b => b.gone))
        g.sound.tension(0)
      }
      m.objective('Bring the procession to Gangaur Ghat')
      const last = SAIL[whole]
      await m.until(() => dist(nauka.position, { x: last[0], z: last[1] }) < 14)
      m.halt(nauka)
      mark()
      g.sound.play('cheer', { at: nauka.position })
      await m.say(
        'Nathu the Boatman',
        'Look, lamps upon lamps at the ghat. This Udaipur is not in the seth’s papers.',
        null,
        'happy'
      )
      await m.say('Veer', 'Not one drop on the goddess. Three litres on me.', null, 'happy')
      m.keepVehicle(boat)
    }
  }
]

function gentleAuto() {
  return { text: 'Keep the auto in good shape', met: (m: Script) => m.harm.ride < 0.15 }
}
