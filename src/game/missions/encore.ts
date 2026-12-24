import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import { spot } from '../driver'
import { store } from '../store'
import { Watch } from './guards'
import { Mounted, remount, saddle } from './mounted'
import type { MissionDef, Script } from './script'
import { course } from './wedding'

const A = spot()
/** Where Pappu loads his lorry, on the highway to Dabok. */
const HAUL = { x: 15516, z: -4529 }
/** Height of the load on the lorry, in metres above its wheels. */
const BED = 2.35

/** Fails once someone gets too far ahead, with a warning first. */
function chasing(m: Script, who: Mounted, name: string, most: number) {
  let far = 0
  let told = false
  m.always(dt => {
    const d = who.position.distanceTo(m.g.player.pos)
    // A fall must not lose the race before you are back in the saddle.
    far = d > most && m.g.riding.riding ? far + dt : Math.max(0, far - dt * 2)
    if (far > 2 && !told) m.g.notify(name, 'They are getting away.', 'bad')
    told = far > 2
  })
  return m.failIf(() => far > 14, `${name} got away.`)
}

/** Side stories for later: a forgery, a race that a camel decides, and a lorry with a gun on top. */
export const ENCORE: MissionDef[] = [
  {
    id: 'letters',
    title: 'Very Small Letters',
    giver: 'Meera',
    brief:
      'Meera’s first forgery is about to be sold as real, at Ambrai Ghat, tonight. Cross the lake in the dark and take it back.',
    hero: 'meera',
    reward: 2600,
    x: -46,
    z: 122.5,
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
        const v = m.vehicle('speedBoat', -66, 123, -2.1)
        m.failIf(() => v.wrecked, 'Your boat sank.')
        m.moor(v)
        return v
      }
      // Beside the steps, where the bank is low enough to walk up out of the water.
      const dock = { x: -414, z: -222, heading: 0.1 }
      const boat = await m.part(
        async () => {
          const veer = m.actor('veer', -47.6, 123.9, 2.3)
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
      await m.goTo(-80, 122, {
        radius: 15,
        vehicle: boat,
        text: 'Lose the boats and get to Bansi Ghat',
        label: 'Bansi Ghat'
      })
      for (const s of stops) s()
      for (const b of boats) m.halt(b)
      g.sound.tension(0)
      const veer = m.actor('veer', -47.6, 123.9, 2.3)
      await m.goTo(-47.6, 123.9, {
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
      // The course winds through side roads, so a marker and the line on the map lead the way.
      const flag = new THREE.Vector3()
      const lead = () => {
        road.at(Math.min(road.length, gone + 45), A)
        flag.set(A.x, g.surface(A.x, A.z), A.z)
      }
      lead()
      const unflag = m.track({ position: flag }, 'race', 'Course')
      m.after(() => store.set({ route: null }))
      const off = (n: number) => riders.filter(r => r.s > n + 1).length + 1
      let place = 0
      m.always(() => {
        gone = road.find(g.player.pos.x, g.player.pos.z, gone - 40, gone + 80).s
        if (!racing) return
        lead()
        if (!store.state.route) store.set({ route: road.line() })
        riders.forEach((r, i) => {
          // They pull ahead of a slow rider and wait for a lost one.
          const lead = r.s - gone
          r.want = THREE.MathUtils.clamp(9.2 - (lead - 14 + i * 9) * 0.09, 5, 9.7)
        })
        const now = off(gone)
        if (g.player.state === 'foot') {
          // Thrown off: say what to do, and give the place again once you ride.
          if (place >= 0) m.objective('Get back on Raju with {F|Y}')
          place = -1
        } else if (g.riding.riding && now !== place) {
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
      unflag()
      riders[1].want = riders[2].want = 0
      // Somebody's cousin brought firecrackers.
      g.sound.play('explosion', { at: toofan.position, gain: 0.5 })
      toofan.lose()
      const wild = toofan
      // He is startled at first, and only bolts once everyone has had their say.
      wild.want = 4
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
        wild.want = !g.riding.riding
          ? 2.5
          : m.clock < nextAt
            ? 10.6
            : d < 12
              ? 8.2
              : d < 45
                ? 8.8
                : 5.4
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
      g.talk.cry(g.player, 'cheer')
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
    after: ['letters'],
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
        [17392, -5090]
      ])
      // The lorry waits where Pappu stands, wherever the nearest junction is.
      const start = road.find(HAUL.x, HAUL.z, 0, road.length).s + 8
      road.at(start, A)
      const truck = m.vehicle('truck', A.x, A.z, Math.atan2(A.dx, A.dz))
      m.tough(truck, 0.88, 0)
      m.failIf(
        () => truck.wrecked || truck.health < 0.05,
        'The lorry is finished, and the Sun is gone.'
      )
      const pappu = m.actor('pappu', A.x, A.z, 0)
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
        // Nobody packs one belt for a film gun. A dry gun would leave you to be shot at with nothing to do.
        if (p.carried) g.combat.ammo.minigun.spare = Math.max(g.combat.ammo.minigun.spare, 300)
      })
      const drive = () => {
        const d = m.chase(truck, () => ({ x: 17392, z: -5090 }))
        d.ram = false
        d.pace = 1.2
        d.cap = 15.5
        return d
      }
      let driver!: ReturnType<typeof drive>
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
          await m.say('Pappu', 'A Durbar! It is always a Durbar!')
          await wave([['fortuner', 14]])
        },
        async last => {
          if (!last) return
          const k = Math.min(road.length - 900, start + 900)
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
      // Quick shots would leave a long, quiet road, so more of them come until the first houses of Dabok.
      const town = 620
      for (let n = 0; driver.left > town + 260 && !driver.arrived; n++)
        await wave(
          n % 2
            ? [['fortuner', 14]]
            : [
                ['bullet', 13],
                ['bullet', 19]
              ]
        )
      g.sound.tension(1)
      m.objective('Hold on. Dabok is close.')
      await m.until(() => driver.arrived || driver.left < town)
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
