import * as THREE from 'three'
import type { Vehicle } from '../../vehicles'
import { Plane } from '../../vehicles/air'
import { sweep } from '../activities/races'
import { Route } from '../driver'
import type { Npc } from '../npc'
import { store } from '../store'
import { CITY } from './city'
import { ENCORE } from './encore'
import { Watch } from './guards'
import { HEIST } from './heist'
import type { MissionDef, MissionGoal, Script } from './script'

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z)

/** Drives through some of a list of gates in order. */
async function gates(
  m: Script,
  list: [number, number][],
  from: number,
  to: number,
  text: () => string,
  radius: number,
  vehicle: Vehicle
) {
  for (let i = from; i < to; i++) {
    m.counter('Checkpoint', i, list.length)
    await m.goTo(list[i][0], list[i][1], {
      radius,
      text: text(),
      vehicle,
      label: `Checkpoint ${i + 1}`,
      kind: 'race'
    })
    m.g.sound.play('pickup')
    // Each checkpoint patches up some of the harm, so an early fall does not decide the race.
    vehicle.health = Math.min(1, vehicle.health + 0.2)
    m.g.player.health = Math.min(100, m.g.player.health + 12)
  }
  if (to === list.length) m.counter('', 0, 0)
}

const minutes = (n: number): MissionGoal => ({
  text: `Finish within ${n} minutes`,
  met: m => m.clock < n * 60
})
const gentle = (name: string, most = 0.15): MissionGoal => ({
  text: `Keep ${name} in good shape`,
  met: m => m.harm.ride < most
})
const unhurt = (most: number): MissionGoal => ({
  text: `Lose less than ${most}% health`,
  met: m => m.harm.you < most
})

const raceText = (place: number) =>
  `Race to the Monsoon Palace. You are ${['1st', '2nd', '3rd', '4th'][place - 1]} of 4.`

/** Loses the police before going on. On foot, the arrow leads to ride first. */
async function shake(m: Script, stars: number, text: string, ride: Vehicle) {
  const { g } = m
  g.police.set(stars)
  g.sound.tension(2)
  let arrow: (() => void) | null = null
  let told = ''
  await m.until(() => {
    const walk = !g.player.inVehicle && !ride.wrecked
    if (walk !== !!arrow) {
      arrow?.()
      arrow = walk ? m.track(ride, 'objective', ride.spec.name) : null
    }
    const now = walk ? `Get back in the ${ride.spec.name}` : text
    if (now !== told) m.objective(now)
    told = now
    return g.police.stars === 0
  })
  ;(arrow as (() => void) | null)?.()
  g.sound.tension(0)
  m.objective('')
}

/** Jag Mandir: past the guards, to the ledger, and back to the boat. */
async function steal(m: Script, boat: Vehicle) {
  const { g } = m
  // Everyone stands on the island’s terrace, which is higher than the boat.
  const floor = g.surface(-470, 945, boat.position.y + 9) + 0.5
  const watch = new Watch(m)
  const guard = (
    [
      [
        [-452, 938],
        [-496, 940]
      ],
      [
        [-498, 955],
        [-456, 960]
      ],
      [
        [-506, 945],
        [-508, 957]
      ]
    ] as const
  ).map((loop, i) => {
    const n = m.enemy(
      (['shirt_2', 'enforcer', 'tshirt'] as const)[i],
      loop[0][0],
      loop[0][1],
      0,
      i === 1 ? 'pistol' : 'lathi',
      70,
      floor
    )
    watch.add(n, loop)
    return n
  })
  if (!g.combat.ammo.pistol.owned) g.combat.give('pistol', 48)
  g.combat.select('pistol')
  g.police.enabled = false
  const book = m.prop(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.34, 0.08, 0.26),
      new THREE.MeshStandardMaterial({ color: '#8c1f1f', emissive: '#40100a' })
    )
  )
  const at = { x: -520, z: 948 }
  book.position.set(at.x, g.surface(at.x, at.z, floor) + 0.9, at.z)
  let taken = false
  const raise = () => {
    watch.end()
    for (const n of guard) g.gang.wake(n)
    g.sound.tension(3)
  }
  void m.meanwhile(
    m
      .until(() => watch.seen >= 1 || guard.some(n => g.gang.isAwake(n)))
      .then(() => {
        if (!taken) m.slips++
        raise()
        return m.say('Guard', 'You! This is a private party!')
      })
  )
  await m.goTo(at.x, at.z, {
    radius: 2.4,
    text: 'Leave the boat, slip past the guards, and take the red ledger',
    label: 'Ledger'
  })
  taken = true
  g.view.scene.remove(book)
  g.sound.play('pickup')
  raise()
  await m.say('Meera', 'Forty-one havelis. He has been buying the whole shore.')
  await m.board(boat, 'Get back to your boat')
  g.police.enabled = true
}

/** The four guards of Manek Chowk and their rounds. */
function patrol(m: Script) {
  const watch = new Watch(m)
  // Three loops fill Manek Chowk from gate to gate, and the last one circles the sun.
  const loops = [
    [
      [24, -138],
      [52, -138],
      [52, -114],
      [24, -114]
    ],
    [
      [22, -98],
      [22, -66],
      [50, -66],
      [50, -98]
    ],
    [
      [52, -50],
      [52, -14],
      [24, -14],
      [24, -50]
    ],
    [
      [40, 16],
      [40, 58],
      [15, 58],
      [15, 16]
    ]
  ] as const
  const guards = loops.map(loop => {
    const n = m.enemy('inspector', loop[0][0], loop[0][1], Math.PI, 'pistol', 80)
    watch.add(n, loop)
    m.track(n, 'enemy', 'Guard')
    return n
  })
  return { watch, guards }
}

/** The palace: from the curator at the gate to the golden sun, unseen. */
async function lift(m: Script) {
  const { g } = m
  const curator = m.actor('curator', 46, -183.4, -1)
  await m.say(
    'Curator',
    'Three guards circle the courtyard, and one keeps the sun. Or take the service lane behind the east arcade. I never met you.',
    curator,
    'worried'
  )
  const gold = new THREE.MeshStandardMaterial({
    color: '#ffc542',
    metalness: 1,
    roughness: 0.25,
    emissive: '#5a3300'
  })
  const sun = new THREE.Group()
  sun.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32).rotateX(Math.PI / 2), gold))
  for (let i = 0; i < 16; i++) {
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.16, 6), gold)
    const a = (i / 16) * Math.PI * 2
    ray.position.set(Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0)
    ray.rotation.z = a - Math.PI / 2
    sun.add(ray)
  }
  const at = { x: 18, z: 38 }
  sun.position.set(at.x, g.surface(at.x, at.z) + 1.3, at.z)
  m.prop(sun)
  m.always(dt => {
    sun.rotation.y += dt
  })
  const { watch, guards } = patrol(m)
  const calm = m.failIf(() => watch.seen >= 1, 'The guards saw you.')
  const quiet = m.failIf(() => guards.some(n => g.gang.isAwake(n)), 'You woke the whole palace.')
  let hinted = 0
  m.always(() => {
    if (watch.seen > 0.4 && watch.by && m.clock > hinted) {
      hinted = m.clock + 9
      void m.meanwhile(m.say('Guard', 'Who is there?'))
    }
  })
  g.sound.tension(1)
  await m.goTo(at.x, at.z, {
    radius: 2.2,
    text: 'Sneak through Manek Chowk to the golden sun. Press {Ctrl|L3} to keep low.',
    label: 'Sun of Mewar'
  })
  calm()
  quiet()
  watch.end()
  g.view.scene.remove(sun)
  g.sound.play('pickup')
  await m.say('Meera', 'Hello, beautiful. You weigh more than my rent.')
  if (watch.peak > 0.5) m.slips++
  return guards
}

/** The story: a stolen heirloom, a land grab on the ghats, a runway at Dabok, a safe by the lake, and what came of it. */
export const STORY: MissionDef[] = [
  {
    id: 'khamma',
    title: 'Khamma Ghani',
    giver: 'Kaka Bhanwar',
    brief:
      'Kaka needs a driver he can trust. Take his auto to Jagdish Chowk and collect a passenger.',
    hero: 'veer',
    reward: 400,
    x: -112,
    z: -406,
    hour: 8.2,
    after: [],
    waits: ['retainer', -110.2, -404.6],
    goals: [minutes(5), gentle('Kaka’s auto'), unhurt(10)],
    run: async m => {
      const { g } = m
      // The first job teaches driving. An arrest for a bumped shoulder would only frustrate.
      g.police.enabled = false
      // The lane up from the ghat has room for one auto, so nobody comes down it on your first drive.
      g.traffic.enabled = false
      g.traffic.clear()
      for (const [x, z] of [
        [-106, -420],
        [-94, -423],
        [-71, -427]
      ])
        sweep(g, x, z, 9)
      const lend = () => {
        const v = m.vehicle('auto', -99, -421.8, 1.76)
        m.failIf(() => v.wrecked, 'You wrecked Kaka’s auto.')
        m.tough(v)
        return v
      }
      const auto = await m.part(
        async () => {
          const kaka = m.actor('retainer', -110.2, -404.6, -2.2)
          kaka.person.play('namaste')
          await m.say(
            'Kaka Bhanwar',
            'Khamma ghani, Veer. Your father drove this ghat for thirty years. Never once on time.',
            kaka
          )
          await m.say('Veer', 'He said the lake was never in a hurry either.', null, 'happy')
          await m.say(
            'Kaka Bhanwar',
            'Take my auto. A girl is waiting at Jagdish Chowk. She pays well and asks little. Do the same.',
            kaka,
            'happy'
          )
          const v = lend()
          // The talk ends with the auto behind you, so the view comes back facing it.
          g.camera.yaw = Math.atan2(v.position.x - g.player.pos.x, v.position.z - g.player.pos.z)
          await m.board(v, 'Get in Kaka’s auto')
          return v
        },
        async last => {
          const v = lend()
          if (last) await m.resume(-99, -421.8, v, 1.76)
          return v
        }
      )
      const meera = await m.part(
        async () => {
          const spot = m.kerb(75, -352)
          const girl = m.actor('meera', spot.x, spot.z, spot.heading)
          m.failIf(() => !girl.alive, 'Meera was hurt.')
          await m.goTo(75, -352, {
            radius: 9,
            stop: true,
            vehicle: auto,
            text: 'Drive to Jagdish Chowk',
            label: 'Meera',
            kind: 'friend'
          })
          girl.person.play('wave')
          m.objective('Wait for Meera to sit down')
          await m.wait(1)
          m.seat(girl, auto, 1)
          g.sound.play('doorClose', { at: auto.position })
          return girl
        },
        async () => {
          await m.resume(75, -352, auto)
          const girl = m.actor('meera', 75, -352, 0)
          m.failIf(() => !girl.alive, 'Meera was hurt.')
          m.seat(girl, auto, 1)
          return girl
        }
      )
      g.traffic.enabled = true
      const from = { x: auto.position.x, z: auto.position.z }
      // The goal shows as she sits down. They talk while you drive.
      const drive = m.meanwhile(
        m.goTo(407, -1166, {
          radius: 11,
          stop: true,
          vehicle: auto,
          text: 'Take Meera to Hathi Pol',
          label: 'Hathi Pol'
        })
      )
      await m.say('Meera', 'You are late.')
      await m.say('Veer', 'You are early. Where to?')
      await m.say('Meera', 'Hathi Pol. And if a white Durbar shows up behind us, drive faster.')
      await m.until(() => dist(auto.position, from) > 110)
      const back = m.behind(auto, 75)
      const goons = m.vehicle('fortuner', back.x, back.z, back.heading, { color: 0xf4f4f2 })
      m.seat(m.actor('enforcer', back.x, back.z, 0), goons, 0)
      const d = m.chase(
        goons,
        () => auto.position,
        () => Math.abs(auto.speed)
      )
      d.nerve = 0.5
      // They sit on your bumper and close in for a shove now and then.
      m.always(() => {
        d.gap = Math.abs(auto.speed) < 2 ? 12 : m.clock % 14 < 3 ? 2 : 8
      })
      const lost = m.track(goons, 'enemy', 'Durbar')
      g.notify('White Durbar', 'It rams you from behind. Hold {C} to look back.', 'bad')
      g.sound.tension(2)
      await m.say('Meera', 'White Durbar. What did I say?')
      await m.say('Veer', 'You said faster. Hold the bar.')
      await drive
      lost()
      g.sound.tension(0)
      m.halt(goons)
      m.unseat(meera)
      await m.say(
        'Meera',
        'Not bad for three wheels. Those men work for Rocky Singhal. He wants every haveli on this lake.',
        meera,
        'happy'
      )
      await m.say('Meera', 'Keep your phone on, Veer.', meera)
      m.keepVehicle(auto)
    }
  },
  {
    id: 'kachori',
    title: 'Kachori Express',
    giver: 'Kaka Bhanwar',
    brief:
      'Hot kachori, four corners of the city, and very little time. The delivery scooter is waiting by the clock tower.',
    hero: 'veer',
    reward: 500,
    x: 223.5,
    z: -582.5,
    hour: 11,
    after: ['khamma'],
    goals: [minutes(7), gentle('the scooter'), unhurt(15)],
    run: async m => {
      const { g } = m
      // The whole city wants its kachori on time, the police included.
      g.police.enabled = false
      g.traffic.share = 0.35
      const lend = () => {
        const v = m.vehicle('scooter', 230.5, -583.4, -1.98)
        m.failIf(() => v.wrecked, 'The scooter is finished, and so are the kachori.')
        m.tough(v, 0.5, 0.25)
        return v
      }
      const scooter = await m.part(
        async () => {
          const cook = m.actor('shopkeeper', 222.5, -580.2, 2.8)
          await m.say(
            'Halwai',
            'Forty kachori, four customers. If they go cold, my name goes with them.',
            cook
          )
          const v = lend()
          await m.board(v, 'Get on the delivery scooter')
          return v
        },
        async last => {
          const v = lend()
          if (last) await m.resume(230.5, -583.4, v, -1.98)
          return v
        }
      )
      const stops: [string, number, number, string][] = [
        ['Delhi Gate', 1137, -965, 'Extra chutney? No? Next time, then.'],
        ['Surajpole', 1315, -330, 'Garma garam! Bless you, beta.'],
        ['Gulab Bagh', 679, 170, 'You flew here. I saw it.'],
        ['Jagdish Chowk', 76, -349, 'Still steaming. Tell the halwai he owes you a raise.']
      ]
      let n = 0
      const looks = ['student_m', 'saree_1', 'shirt_1', 'retainer'] as const
      const deliver = async ([name, x, z, thanks]: (typeof stops)[number]) => {
        m.counter('Delivered', n, stops.length)
        // Fair for someone who averages 34 km/h. Time you save carries over to the next customer.
        m.timer(m.left + 12 + m.road(x, z) / 9.5)
        // The customer waits at the kerb and waves once the street has loaded.
        const guest = m.meanwhile(
          m
            .until(() => dist(g.player.pos, { x, z }) < 90)
            .then(() => {
              const k = m.kerb(x, z)
              const c = m.actor(looks[n], k.x, k.z, k.heading)
              c.person.play('wave', { loop: true })
              return c
            })
        )
        await m.goTo(x, z, {
          radius: 8,
          stop: true,
          vehicle: scooter,
          text: `Deliver to ${name}`,
          label: name
        })
        const c = await guest
        c.person.stop('wave')
        c.person.play('namaste')
        n++
        g.sound.play('cash')
        void m.meanwhile(m.say('Customer', thanks))
        await m.wait(0.5)
      }
      for (const s of stops)
        await m.part(
          () => deliver(s),
          async last => {
            n++
            if (last) await m.resume(s[1], s[2], scooter)
          }
        )
      m.counter('Delivered', n, stops.length)
      m.timer(null)
      m.keepVehicle(scooter)
      await m.wait(2)
    }
  },
  {
    id: 'lathi',
    title: 'Trouble at Lal Ghat',
    giver: 'Kaka Bhanwar',
    brief: 'Rocky’s men are leaning on a widow who won’t sell her haveli. Lean back.',
    hero: 'veer',
    reward: 700,
    x: -113,
    z: -288,
    hour: 17.6,
    after: ['khamma'],
    goals: [
      minutes(3),
      unhurt(35),
      { text: 'Fight without firing a gun', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      await m.part(
        async () => {
          const kaka = m.actor('retainer', -111, -288.6, -1.5)
          await m.say(
            'Kaka Bhanwar',
            'Five men, one old woman, and a paper she did not read. Take this lathi. Swing it like you mean it.',
            kaka
          )
        },
        () => m.resume(-113, -288)
      )
      m.always(() => {
        if (!['fists', 'lathi'].includes(store.state.weapon) && g.input.held('fire')) m.slips++
      })
      g.combat.give('lathi', 0)
      g.combat.select('lathi')
      g.police.enabled = false
      const aunty = m.actor('widow', -98, -262.5, -1.4)
      m.failIf(() => !aunty.alive, 'The widow was hurt.')
      const spots: [number, number, number][] = [
        [-100.4, -262, 1.4],
        [-102.6, -263.9, 1.5],
        [-103.4, -262.2, 1.2],
        [-106.5, -264, -2.6],
        [-114.5, -262, 2.4]
      ]
      const looks = ['enforcer', 'shirt_2', 'tshirt', 'shirt_2', 'tshirt'] as const
      const men = spots.map(([x, z, h], i) =>
        m.enemy(looks[i], x, z, h, i > 2 ? 'lathi' : 'fists', i === 0 ? 170 : 95)
      )
      men[0].person.play('argue', { loop: true })
      await m.goTo(-108, -264, { radius: 9, text: 'Go to the haveli on Lal Ghat', label: 'Haveli' })
      await m.say('Enforcer', 'Sign it, or the lake can have you.', men[0], 'angry')
      await m.say('Veer', 'She said no. I heard it from the street.')
      g.sound.tension(3)
      const first = m.meanwhile(m.defeat(men, 'Teach Rocky’s men some manners'))
      await m.until(() => men.filter(n => n.alive).length < 2)
      // Two more come down the lane from the road.
      const late = [
        m.enemy('enforcer', -104, -288, 0, 'lathi', 130),
        m.enemy('shirt_2', -102.4, -290, 0, 'fists', 95)
      ]
      void m.meanwhile(m.say('Enforcer', 'What is taking so long? Oh. Oh, no.', null, 'worried'))
      await first
      await m.defeat(late, 'Stop the two who came to help')
      g.sound.tension(0)
      const munna = m.actor('munna', -115.5, -266, 0.6)
      await m.goTo(munna.pos.x, munna.pos.z, {
        radius: 3.2,
        text: 'One of them is hiding. Talk to him',
        label: 'Munna',
        kind: 'enemy'
      })
      munna.person.play('handsUp', { loop: true })
      await m.say(
        'Munna',
        'Not the stick, bhaiya! I only hold the papers. My first day!',
        munna,
        'worried'
      )
      await m.say('Veer', 'Rocky pays you to frighten widows?')
      await m.say(
        'Munna',
        'Four hundred a day. My mother thinks I sell phone covers.',
        munna,
        'worried'
      )
      const pick = await m.choose('munna', 'What happens to Munna?', [
        'Send him home',
        'Hand him to the police'
      ])
      munna.person.stop('handsUp')
      if (pick) {
        await m.say('Veer', 'Tell it to the inspector. Slowly. He writes slowly.', null, 'angry')
        await m.say('Munna', 'You will see me again. I remember faces!', munna, 'angry')
      } else {
        await m.say('Veer', 'Go home. Sell phone covers.', null, 'happy')
        await m.say('Munna', 'I owe you one, bhaiya. A big one.', munna, 'happy')
      }
      munna.setMood('flee')
      g.police.enabled = true
      aunty.setMood('scripted')
      await m.goTo(aunty.pos.x, aunty.pos.z, {
        radius: 3.5,
        text: 'Check on the widow',
        label: 'Widow',
        kind: 'friend'
      })
      aunty.person.play('namaste')
      await m.say(
        'Widow',
        'My husband painted every wall in this house. They want to paint them beige.',
        aunty,
        'worried'
      )
      await m.say('Veer', 'Nobody is painting anything, Maasa.')
    }
  },
  {
    id: 'pichola',
    title: 'Midnight on Pichola',
    giver: 'Meera',
    brief: 'Rocky’s ledger is on Jag Mandir tonight. Cross the lake, take it, and come back dry.',
    hero: 'meera',
    reward: 1000,
    x: -46,
    z: 122.5,
    hour: 21.5,
    after: ['lathi'],
    goals: [
      minutes(6),
      { text: 'Take the ledger before any guard wakes', met: m => m.slips === 0 },
      unhurt(50)
    ],
    run: async m => {
      const { g } = m
      const launch = () => {
        const v = m.vehicle('speedBoat', -66, 123, -2.1)
        m.failIf(() => v.wrecked, 'Your boat sank.')
        m.moor(v)
        return v
      }
      let veer: Npc | null = null
      const boat = await m.part(
        async () => {
          veer = m.actor('veer', -47.6, 123.9, 2.3)
          await m.say('Veer', 'You want to rob a party. On an island. By boat.', veer, 'worried')
          await m.say(
            'Meera',
            'It isn’t a robbery if he stole it first. Keep the engine warm on this side.'
          )
          const v = launch()
          await m.board(v, 'Take the speedboat')
          // The lake is wide, and Veer cannot sit still.
          void m.meanwhile(
            (async () => {
              await m.wait(14)
              await m.say('Veer', 'Do you know how to swim?')
              await m.say('Meera', 'I know how to drive.')
              await m.wait(14)
              await m.say('Veer', 'And if they catch you?')
              await m.say(
                'Meera',
                'Then I restore paintings in prison. The light is good there, I hear.'
              )
            })()
          )
          // Close enough to step onto the stairs. Beside them the walls are too high to climb.
          await m.goTo(-425, 930, {
            radius: 7,
            stop: true,
            vehicle: v,
            text: 'Cross Lake Pichola to the steps at Jag Mandir',
            label: 'Jag Mandir'
          })
          return v
        },
        async last => {
          const v = launch()
          if (last) await m.resume(-425, 930, v, 2.6)
          return v
        }
      )
      await m.part(
        () => steal(m, boat),
        () => m.resume(-425, 930, boat, 2.6)
      )
      const boats = [
        // One comes at you from the open lake, and one from round the island.
        m.vehicle('speedBoat', -290, 660, -2.7),
        m.vehicle('speedBoat', -330, 1010, -2.4)
      ]
      const stops = boats.map((b, i) => {
        m.seat(m.actor('tshirt', b.position.x, b.position.z, 0), b, 0)
        m.gunner('shirt_2', b, 1)
        const d = m.chase(b, m.quarter(boat, i ? 1 : -1), () => Math.abs(boat.speed))
        d.nerve = 1
        d.gap = 2
        return m.track(b, 'enemy', 'Rocky’s boat')
      })
      g.sound.tension(3)
      void m.meanwhile(
        m
          .wait(16)
          .then(() => m.say('Veer', 'I can hear shooting. Is that for you?'))
          .then(() => m.say('Meera', 'No, Veer. It is a wedding.'))
      )
      await m.goTo(-80, 122, {
        radius: 15,
        vehicle: boat,
        text: 'Outrun the boats to Bansi Ghat',
        label: 'Bansi Ghat'
      })
      for (const s of stops) s()
      for (const b of boats) m.halt(b)
      g.sound.tension(0)
      veer ??= m.actor('veer', -47.6, 123.9, 2.3)
      if (g.player.inVehicle)
        await m.goTo(-47.6, 123.9, {
          radius: 6,
          text: 'Step ashore and meet Veer',
          label: 'Veer',
          kind: 'friend'
        })
      await m.say('Veer', 'You are soaked.', veer)
      await m.say('Meera', 'The ledger isn’t.', null, 'happy')
    }
  },
  {
    id: 'tail',
    title: 'The White Durbar',
    giver: 'Meera',
    brief:
      'Rocky takes his evening ice cream at Sukhadia Circle. Follow him and learn who he meets.',
    hero: 'veer',
    reward: 900,
    x: 786,
    z: -2664,
    hour: 16.6,
    after: ['pichola'],
    goals: [
      unhurt(25),
      { text: 'Never let his suspicion pass half', met: m => m.slips === 0 },
      gentle('the hatchback')
    ],
    run: async m => {
      const { g } = m
      // Rocky is trouble enough. One bumped scooter must not bring the police into a quiet tail.
      g.police.enabled = false
      const lend = () => {
        const v = m.vehicle('hatch', 791, -2673, -1)
        m.tough(v, 0.75, 0.3)
        return v
      }
      const stop = { x: -540, z: -2340 }
      const end = { x: -505, z: -1700 }
      let halfway = false
      const car = await m.part(
        async () => {
          const v = lend()
          await m.say(
            'Meera',
            'That’s his car. If he sees you twice, he will know. If you lose him, we start again.'
          )
          await m.board(v, 'Get in the hatchback')
          return v
        },
        async last => {
          const v = lend()
          if (last) await m.resume(791, -2673, v, -1)
          return v
        }
      )
      const rocky = m.vehicle('fortuner', 746, -2726, -2.87, { color: 0xf4f4f2 })
      const boss = m.actor('villain', 746, -2722, 0)
      m.seat(boss, rocky, 0)
      let to = stop
      const d = m.chase(rocky, () => to)
      d.ram = false
      d.rails = true
      d.nerve = 0.85
      // Brisk, or the way to the lake is three silent minutes.
      d.pace = 2.2
      const mark = m.track(rocky, 'enemy', 'Rocky')
      let near = 0
      let far = 0
      let bumped = 0
      let resting = false
      m.failIf(() => rocky.wrecked, 'Rocky’s car is wrecked. He won’t be meeting anyone.')
      const tail = (dt: number) => {
        const k = dist(rocky.position, g.player.pos)
        // He looks in his mirrors when he stands still, so keep further back then.
        const close = resting ? 26 : 13
        near = THREE.MathUtils.clamp(near + (k < close ? dt : -dt * 0.6), 0, 6)
        far = Math.max(0, far + (k > 190 ? dt : -dt * 2))
        if (near > 3) m.slips++
        if (rocky.health < 0.97 - bumped * 0.03 && k < 12) {
          bumped++
          near += 2.5
        }
        // He waits a little for traffic, so one bad junction does not lose him.
        d.cap = k > 150 ? 1.5 : k > 120 ? 6 : k > 95 ? 11 : k > 70 ? 17 : 24
        const doubt = Math.round((near / 6) * 10)
        m.counter('Suspicion', doubt, doubt ? 10 : 0)
        m.objective(
          near > 1.5
            ? 'You’re too close. Drop back.'
            : far > 1.5
              ? 'You’re losing him. Speed up.'
              : resting
                ? 'Rocky has pulled over. Stop and keep your distance.'
                : 'Follow Rocky without being seen'
        )
      }
      let on = true
      m.always(dt => {
        if (on) tail(dt)
      })
      m.failIf(() => near >= 6, 'Rocky spotted you.')
      m.failIf(() => far > 30, 'You lost Rocky.')
      await m.part(
        async () => {
          await m.wait(8)
          await m.say('Meera', 'He is heading for the lake. Two cars behind him is about right.')
          await m.wait(45)
          await m.say('Veer', 'He drives like he owns the road.')
          await m.say('Meera', 'He has tried to buy it. Twice.')
          await m.until(() => dist(rocky.position, stop) < 14 || d.arrived)
          resting = true
          await m.say('Meera', 'He pulled over for roasted corn. He is on the phone. Hang back.')
          await m.wait(7)
          resting = false
        },
        async () => {
          const at = m.ahead(stop, end, 60)
          rocky.place(at.x, g.surface(at.x, at.z) + 0.4, at.z, at.heading)
          await m.resume(stop.x, stop.z, car, at.heading)
          halfway = true
        }
      )
      to = end
      await m.wait(halfway ? 2 : 6)
      await m.say(
        'Meera',
        'He is going round the south end of the lake. There is nothing there to buy. Stay with him.'
      )
      const turned = m.clock
      await m.until(() => dist(rocky.position, end) < 24 || (d.arrived && m.clock > turned + 20))
      on = false
      near = far = 0
      mark()
      m.counter('', 0, 0)
      m.halt(rocky)
      m.objective('')
      // The two men talk beside the car, facing each other.
      m.unseat(boss)
      const k = m.kerb(rocky.position.x, rocky.position.z)
      boss.pos.set(k.x, g.surface(k.x, k.z), k.z)
      boss.heading = k.heading + 1.57
      const mate = m.actor(
        'inspector',
        k.x + Math.sin(boss.heading) * 1.3,
        k.z + Math.cos(boss.heading) * 1.3,
        boss.heading + Math.PI
      )
      boss.person.play('talk', { loop: true })
      mate.person.play('argue', { loop: true })
      await m.say('Veer', 'He stopped by the water. He is talking to a man with a museum badge.')
      m.failIf(() => dist(g.player.pos, boss.pos) < 7, 'Rocky spotted you.')
      m.objective('Get close enough for a photo, but stay out of their sight')
      const face = m.track(boss, 'objective', 'Rocky')
      await m.until(
        () => dist(g.player.pos, boss.pos) < 26 && (g.player.speed < 1 || !g.player.inVehicle)
      )
      face()
      m.objective('')
      g.sound.play('cameraClick')
      store.set({ hit: { id: performance.now(), kill: false } })
      await m.say('Veer', 'Got them both. Why would a museum guard meet a builder?')
      await m.say(
        'Meera',
        'Because the Sun of Mewar goes on display on Friday. And Rocky collects suns.'
      )
      m.keepVehicle(car)
    }
  },
  {
    id: 'climb',
    title: 'Monsoon Climb',
    giver: 'Kaka Bhanwar',
    brief:
      'Every Sunday, bikes race up the hairpins to the Monsoon Palace. Win, and the riders will owe you a favour.',
    hero: 'veer',
    reward: 1200,
    x: -2486,
    z: -1588,
    hour: 6.9,
    after: ['kachori'],
    goals: [minutes(7), gentle('the Thump', 0.2), unhurt(30)],
    run: async m => {
      const { g } = m
      // The road is closed to traffic for the race, and the police look the other way.
      g.player.spared = true
      g.traffic.enabled = false
      g.traffic.clear()
      g.police.enabled = false
      const start = g.nav.nodeNear(-2493, -1596)
      const sx = g.world.nodes[start * 2]
      const sz = g.world.nodes[start * 2 + 1]
      // The grid lines up along the first stretch of road.
      const first = g.nav.path(start, g.nav.nodeNear(-4420, -1892), false)?.[0] ?? 0
      const way = g.world.edgeA[first] === start ? 1 : -1
      const line = g.world.along(first, way > 0 ? 1 : g.world.edgeLen[first] - 1, {
        x: 0,
        z: 0,
        dx: 0,
        dz: 0
      })
      const [ux, uz] = [line.dx * way, line.dz * way]
      const grid = (side: number, back: number) =>
        [sx + uz * side - ux * back, sz - ux * side - uz * back, Math.atan2(ux, uz)] as const
      const bike = m.vehicle('bullet', ...grid(-1.2, 0))
      m.failIf(() => bike.wrecked, 'Your Thump is wrecked.')
      m.tough(bike, 0.5, 0.25)
      await m.part(
        () => m.board(bike, 'Get on the Thump'),
        () => {
          const [x, z, heading] = grid(-1.2, 0)
          return m.resume(x, z, bike, heading)
        }
      )
      const top = g.nav.nodeNear(-4420, -1892)
      const finish: [number, number] = [g.world.nodes[top * 2], g.world.nodes[top * 2 + 1]]
      const road = new Route()
      if (
        !road.plan(g.world, g.nav, { x: sx, z: sz }, Math.atan2(ux, uz), {
          x: finish[0],
          z: finish[1]
        })
      )
        return m.fail('The road to Sajjangarh is closed.')
      // Checkpoints at even distances along the real road, hairpins included.
      const list: [number, number][] = []
      const n = Math.round(road.length / 480)
      for (let i = 1; i < n; i++) {
        const at = road.at((road.length * i) / n, { x: 0, z: 0, dx: 0, dz: 1, half: 3, pace: 0 })
        list.push([at.x, at.z])
      }
      list.push(finish)
      const rivals = (['bullet', 'commuter', 'bullet'] as const).map((k, i) => {
        // You start last, so there is somebody to catch from the first second.
        const v = m.vehicle(k, ...grid(i === 1 ? -1.2 : 1.2, -4.5 - i * 3.5))
        const r = m.actor((['student_m', 'shirt_1', 'student_m'] as const)[i], sx, sz, 0)
        m.seat(r, v, 0)
        return v
      })
      let gone = 0
      const count = async () => {
        g.player.frozen = true
        for (const c of ['3', '2', '1']) {
          g.activities.banner(c)
          g.sound.play('uiMove')
          await m.wait(1)
        }
        g.player.frozen = false
        g.sound.play('uiSelect')
        g.sound.tension(2)
      }
      const goal = { x: finish[0], z: finish[1] }
      const riders = rivals.map(v => {
        const d = m.chase(v, () => goal)
        d.ram = false
        d.rails = true
        d.nerve = 0.85
        d.pace = 4
        // They know this road, and lean into its bends.
        d.grip = 9
        return d
      })
      // Distances run along the road, because hairpins put rivals close by who are far ahead.
      let pace = 14
      const left = () => road.length - gone
      const place = () => 1 + riders.filter(d => d.left < left() - 2).length
      let shown = 0
      let racing = false
      m.always(dt => {
        // After a fall the bike may lie down the slope, so somebody hands it back to you.
        const p = g.player
        if (p.state === 'foot' && racing && bike.position.distanceTo(p.pos) > 22) {
          const at = road.at(gone, { x: 0, z: 0, dx: 0, dz: 1, half: 3, pace: 0 })
          bike.place(at.x, g.surface(at.x, at.z) + 0.3, at.z, Math.atan2(at.dx, at.dz))
        }
        // Nobody moves before the flag.
        if (!racing) for (const d of riders) d.cap = 0
        if (!g.player.inVehicle || !racing) return
        gone = road.find(bike.position.x, bike.position.z, gone - 60, gone + 160).s
        pace += (Math.abs(bike.speed) - pace) * Math.min(1, dt / 5)
        riders.forEach((d, i) => {
          // They ride about as fast as you do: a little ahead early on, and within reach near the top.
          const want = 40 - (gone / road.length) * 100 + i * 9
          d.cap = THREE.MathUtils.clamp(pace - (left() - d.left - want) * 0.15, 6.5, 25)
          // Nobody rides into your back wheel. They wait until there is room beside you.
          const gap = d.left - left()
          const { position: at } = rivals[i]
          const [dx, dz] = [at.x - bike.position.x, at.z - bike.position.z]
          const beside = Math.abs(dx * Math.cos(bike.heading) - dz * Math.sin(bike.heading))
          if (gap > -1 && gap < 10 && beside < 1.7)
            d.cap = Math.min(d.cap, Math.max(3, bike.speed - 1.5))
        })
        const now = place()
        if (now === shown) return
        shown = now
        m.objective(raceText(now))
      })
      // Once you are over the line, the others may follow.
      let won = false
      m.failIf(
        () => !won && rivals.some(v => dist(v.position, goal) < 11),
        'Another rider reached the top first.'
      )
      // Every gate is a checkpoint. A retry puts the pack back around you.
      for (let k = 0; k < list.length; k++)
        await m.part(
          async () => {
            if (!k) await count()
            racing = true
            await gates(m, list, k, k + 1, () => raceText(place()), 11, bike)
            won = k === list.length - 1
          },
          async last => {
            if (!last) return
            won = k === list.length - 1
            const [x, z] = list[k]
            gone = (road.length * (k + 1)) / n
            const on = { x: 0, z: 0, dx: 0, dz: 1, half: 3, pace: 0 }
            rivals.forEach((v, i) => {
              const at = road.at(gone + [12, 24, -10][i], on)
              v.place(at.x, g.surface(at.x, at.z) + 0.4, at.z, Math.atan2(at.dx, at.dz))
            })
            road.at(gone, on)
            await m.resume(x, z, bike, Math.atan2(on.dx, on.dz))
            g.sound.tension(2)
            racing = true
          }
        )
      g.sound.tension(0)
      for (const v of rivals) m.halt(v)
      g.sound.play('cheer', { at: bike.position })
      await m.say('Rider', 'On that old thumper? Respect, bhai. Call us when you need engines.')
      m.keepVehicle(bike)
    }
  },
  {
    id: 'sun',
    title: 'The Sun of Mewar',
    giver: 'Meera',
    brief:
      'Rocky’s guard will swap the golden sun tonight. Swap it first, and get out of the palace.',
    hero: 'meera',
    reward: 2000,
    x: 44,
    z: -182,
    hour: 19.6,
    after: ['tail', 'climb'],
    goals: [
      minutes(8),
      { text: 'Reach the sun with little suspicion', met: m => m.slips === 0 },
      unhurt(40)
    ],
    run: async m => {
      const { g } = m
      // The palace is shut at this hour. Nobody sneaks past a crowd of visitors, so only the guards are about.
      g.crowd.enabled = false
      m.after(() => {
        g.crowd.enabled = true
      })
      for (const n of [...g.crowd.all]) if (!n.keep && !g.seats.has(n)) g.crowd.drop(n)
      const guards = await m.part(
        () => lift(m),
        async () => {
          const list = patrol(m).guards
          await m.resume(18, 38, undefined, Math.PI)
          return list
        }
      )
      g.sound.play('bell')
      for (const n of guards) g.gang.wake(n)
      // One gate, one car: nobody drives in while you drive out.
      g.traffic.enabled = false
      const ride = m.vehicle('thar', 31, -177, -2.3)
      m.tough(ride, 0.6, 0.25)
      m.objective('Run back through the arches to the jeep in the forecourt')
      m.failIf(() => ride.wrecked, 'The jeep is wrecked, and so is the plan.')
      // Only the guards chase on foot. Jeeps in that narrow gate would run you down.
      g.police.enabled = false
      g.sound.tension(3)
      await m.part(
        async () => {
          const mark = m.track(ride, 'objective', 'Jeep')
          await m.until(() => g.player.inVehicle)
          mark()
        },
        () => m.resume(31, -177, ride, -2.3)
      )
      g.crowd.enabled = true
      // The alarm reaches the police once you are out on the street, so nobody blocks the only gate.
      await m.goTo(75, -345, {
        radius: 40,
        vehicle: ride,
        text: 'Drive out through the palace gate',
        label: 'Palace gate'
      })
      // The guards keep the palace, not the city.
      for (const n of guards) {
        g.gang.remove(n)
        n.person.stop('aim')
        n.setMood('calm')
        n.keep = false
      }
      g.traffic.enabled = true
      g.police.enabled = true
      await shake(m, 1, 'Lose the police. Get out of their sight and keep moving.', ride)
      // The hard part is over, so the ride home is calm.
      g.police.enabled = false
      g.traffic.share = 0.15
      g.player.health = Math.max(g.player.health, 80)
      const kaka = m.actor('retainer', -110.2, -404.6, -2.2)
      await m.goTo(-111, -412, {
        radius: 10,
        text: 'Take the sun to Kaka at Gangaur Ghat',
        label: 'Kaka',
        kind: 'home'
      })
      g.police.set(0)
      await m.say(
        'Kaka Bhanwar',
        'I have not held this since I was a boy. We will give it back when the thief is behind bars.',
        kaka,
        'happy'
      )
      m.keepVehicle(ride)
    }
  },
  {
    id: 'madri',
    title: 'Madri Fire',
    giver: 'Kaka Bhanwar',
    brief: 'Rocky keeps his cement, his guns, and his secrets in a yard at Madri. Burn the trucks.',
    hero: 'veer',
    reward: 2500,
    x: 5964.7,
    z: -234.6,
    hour: 16.6,
    after: ['sun'],
    goals: [
      minutes(6),
      unhurt(60),
      { text: 'Burn all three trucks within 3 minutes', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      // Nobody calls the police about this yard until it burns.
      g.police.enabled = false
      const lend = () => {
        const v = m.vehicle('bolero', 5973, -226.8, 1.19)
        m.tough(v, 0.6, 0.25)
        return v
      }
      const arm = () => {
        g.combat.give('shotgun', 36)
        g.combat.give('pistol', 60)
        g.combat.give('sutli', 8)
        g.player.armour = 100
        g.combat.select('shotgun')
      }
      const jeep = await m.part(
        async () => {
          const kaka = m.actor('retainer', 5966.6, -236, -0.9)
          await m.say(
            'Kaka Bhanwar',
            'Three trucks. Every one is full of papers that turn homes into hotels. I brought you something loud, and eight sutli bombs left from Diwali.',
            kaka
          )
          arm()
          const v = lend()
          await m.board(v, 'Get in Kaka’s jeep')
          await m.goTo(6432, 231, {
            radius: 130,
            text: 'Drive to the Madri yard',
            label: 'Yard'
          })
          return v
        },
        async last => {
          const v = lend()
          if (!last) return v
          const at = m.ahead({ x: 6432, z: 231 }, { x: 5973, z: -226.8 }, 120)
          await m.resume(at.x, at.z, v, at.heading + Math.PI)
          arm()
          return v
        }
      )
      await m.part(
        async () => {
          const start = m.clock
          // The trucks stand in the open yard south of the road, clear of traffic.
          const spots = [
            [6436, 252],
            [6464, 262],
            [6492, 273]
          ] as const
          const trucks = spots.map(([x, z], i) => m.vehicle('truck', x, z, 1.3 + (i - 1) * 0.5))
          // Each truck has its own crew. They join in as you get close, so you never face all nine at once.
          const spared = g.missions.choices.get('munna') === 0
          if (spared)
            void m.meanwhile(
              m.say(
                'Munna',
                'Bhaiya, it’s Munna! I sent the back crew for chai. You have ten minutes.'
              )
            )
          const grudge = spared ? [] : [m.enemy('student_m', 6448, 244, 0, 'smg', 90)]
          if (!spared)
            void m.meanwhile(
              m.say('Munna', 'It’s him! I told you I remember faces!', null, 'angry')
            )
          // Munna's thanks, or his grudge, decides how many men guard the yard.
          const crews: Npc[][] = spots.slice(0, spared ? 2 : 3).map(([x, z], i) =>
            (
              [
                ['tshirt', -4, 5, i === 1 ? 'smg' : 'pistol'],
                ['shirt_2', 3, 5.5, i === 2 ? 'pistol' : 'lathi'],
                ['enforcer', 0.5, -4.5, 'lathi']
              ] as const
            ).map(([look, dx, dz, arm], k) => m.enemy(look, x + dx, z + dz, k * 2, arm, 70))
          )
          crews.push(grudge)
          g.sound.tension(3)
          m.always(() => {
            for (const c of crews)
              if (c.some(n => n.alive && dist(n.pos, g.player.pos) < 34))
                for (const n of c) g.gang.wake(n)
          })
          m.objective('Blow up the three trucks with your sutli bombs. Hold {Tab|LB} to pick them.')
          const marks = trucks.map(t => m.track(t, 'objective', 'Truck'))
          const down = trucks.map(() => false)
          await m.until(() => {
            trucks.forEach((t, i) => {
              if (t.wrecked && !down[i]) {
                down[i] = true
                marks[i]()
              }
            })
            const n = down.filter(Boolean).length
            m.counter('Trucks destroyed', n, 3)
            return n === 3
          })
          if (m.clock > start + 180) m.slips++
          m.counter('', 0, 0)
        },
        async last => {
          if (!last) return
          const at = m.ahead({ x: 6432, z: 231 }, { x: 5973, z: -226.8 }, 60)
          await m.resume(at.x, at.z, jeep, at.heading)
          arm()
        }
      )
      g.police.enabled = true
      // Two stars on a sliver of health would be a coin toss, so patch the player up first.
      g.player.health = Math.max(g.player.health, 75)
      g.notify('First Aid', 'You used the bandages Kaka packed.', 'good')
      await m.say('Veer', 'That’s the paperwork done.', null, 'happy')
      await shake(m, 1, 'Get away from the fire. Stay out of sight until the stars clear.', jeep)
      await m.say(
        'Meera',
        'Rocky just booked a charter from Dabok. One passenger, one way. Drive, Veer.'
      )
    }
  },
  {
    id: 'dabok',
    title: 'Dabok Dash',
    giver: 'Meera',
    brief: 'Rocky’s plane leaves from Dabok. Stop it before the wheels leave the ground.',
    hero: 'veer',
    reward: 4000,
    x: 17392,
    z: -5090,
    hour: 17.2,
    after: ['madri'],
    goals: [minutes(7), gentle('the sports car', 0.5), unhurt(50)],
    run: async m => {
      const { g } = m
      // Rocky’s men are the chase here, so the police stay out of it.
      g.police.enabled = false
      const car = m.vehicle('sports', 17399, -5091, 2.24)
      const meera = m.actor('meera', 17390.6, -5088.6, 2.4)
      m.failIf(() => car.wrecked, 'You wrecked the car.')
      m.tough(car, 0.75, 0.25)
      await m.part(
        async () => {
          await m.say('Meera', 'I borrowed something fast. Don’t ask from whom.', meera, 'happy')
          m.seat(meera, car, 1)
          await m.board(car, 'Get in the sports car')
        },
        async last => {
          m.seat(meera, car, 1)
          if (last) await m.resume(17399, -5091, car, 2.24)
        }
      )
      if (!g.combat.ammo.smg.owned) g.combat.give('smg', 180)
      const rw = g.world.h.airport.runway
      const a = rw[0]
      const b = rw[rw.length - 1]
      const h = Math.atan2(b[0] - a[0], b[1] - a[1])
      const along = (t: number) => ({ x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t })
      // The taxiway from the terminal meets the runway here. Rocky waits a little further on.
      const gate = along(0.37)
      const hold = along(0.425)
      const plane = m.vehicle('plane', hold.x, hold.z, h, { color: 0xffffff })
      const boss = m.actor('villain', hold.x, hold.z + 4, 0)
      m.seat(boss, plane, 0)
      m.timer(30 + m.road(gate.x, gate.z) / 10.5)
      g.sound.tension(2)
      const tails: Vehicle[] = []
      const stops: (() => void)[] = []
      // Two cars of Rocky’s men come up from behind, one after the other.
      for (const far of [450, 1700])
        void m.meanwhile(
          m
            .until(() => dist(car.position, { x: 17401, z: -5082 }) > far)
            .then(() => {
              const at = m.behind(car, 95)
              const t = m.vehicle('fortuner', at.x, at.z, at.heading, { color: 0x1c1c1e })
              m.seat(m.actor('enforcer', at.x, at.z, 0), t, 0)
              m.gunner('tshirt', t, 1, 0.08)
              const d = m.chase(
                t,
                () => car.position,
                () => Math.abs(car.speed)
              )
              d.nerve = 0.8
              // They keep a car length back and close in for a shove now and then.
              m.always(() => {
                d.gap = m.clock % 16 < 3 ? 2 : 11
              })
              tails.push(t)
              stops.push(m.track(t, 'enemy', 'Rocky’s men'))
              return m.say(
                'Meera',
                far < 1000 ? 'Company, behind us. Keep left and keep moving.' : 'Another one!'
              )
            })
        )
      await m.part(
        () =>
          m.goTo(18553, -5396, {
            radius: 24,
            vehicle: car,
            text: 'Race down the highway to Dabok',
            label: 'Airport road'
          }),
        async () => {
          await m.resume(18553, -5396, car, m.ahead({ x: 18553, z: -5396 }, gate, 5).heading)
          m.timer(20 + m.road(gate.x, gate.z) / 10.5)
        }
      )
      await m.goTo(gate.x, gate.z, {
        radius: 34,
        vehicle: car,
        text: 'Drive past the terminal and out to the runway',
        label: 'Runway'
      })
      m.timer(null)
      for (const f of stops) f()
      for (const t of tails) m.halt(t)
      const mark = m.track(plane, 'enemy', 'Rocky’s plane')
      plane.mode = 'driven'
      plane.engineOn = true
      const lost = () => plane.wrecked || plane.health < 0.45
      let roll = 0
      let next = 0
      m.always(dt => {
        const i = plane.input
        roll += dt
        // Every hit costs him power, so a second ram is easier than the first.
        const hurt = THREE.MathUtils.clamp((plane.health - 0.3) / 0.6, 0.3, 1)
        // He taxis first, then opens the throttle bit by bit, and pulls up once he is fast enough.
        const lever = lost()
          ? 0
          : roll < 10
            ? 0.16
            : Math.min(0.8, 0.16 + (roll - 10) * 0.024) * hurt
        const now = plane.sim instanceof Plane ? plane.sim.lever : 0
        i.throttle = lost() ? -1 : THREE.MathUtils.clamp((lever - now) * 5, -1, 1)
        i.pitch = !lost() && plane.speed > 33 && roll > 40 ? 0.5 : 0
        // Any solid shove from the car counts, wherever it lands.
        const shove = Math.abs(car.speed - plane.speed)
        if (m.clock > next && shove > 3 && car.position.distanceTo(plane.position) < 5.4) {
          next = m.clock + 1
          plane.damage(0.16)
        }
        const want = Math.atan2(b[0] - plane.position.x, b[1] - plane.position.z)
        const off = Math.atan2(Math.sin(want - plane.heading), Math.cos(want - plane.heading))
        i.yaw = THREE.MathUtils.clamp(-off * 3, -1, 1)
      })
      void m.meanwhile(m.say('Meera', 'There! He is rolling! Hit the tail before he lifts!'))
      m.failIf(
        () => plane.position.y > g.ground.at(plane.position.x, plane.position.z) + 45,
        'Rocky got away.'
      )
      m.objective('Ram or shoot the plane before it takes off')
      const hull = plane.health
      await m.until(() => {
        m.counter('Damage', Math.round(((hull - plane.health) / (hull - 0.45)) * 10), 10)
        return lost()
      })
      m.counter('', 0, 0)
      mark()
      m.objective('')
      g.sound.tension(0)
      await m.until(() => plane.wrecked || Math.abs(plane.speed) < 5)
      // He has to live to face the police, whatever happens to the plane.
      boss.health = 1e6
      m.unseat(boss)
      boss.person.play('handsUp', { loop: true })
      await m.goTo(boss.pos.x, boss.pos.z, {
        radius: 6,
        text: 'Get Rocky',
        label: 'Rocky',
        kind: 'enemy'
      })
      await m.say('Rocky Singhal', 'Do you know what this shore is worth?', boss, 'angry')
      await m.say('Veer', 'Yes. That’s why it isn’t for sale.', null, 'angry')
      g.talk.cry(g.player, 'cheer')
    }
  },
  ...HEIST,
  {
    id: 'udaan',
    title: 'Udaan',
    giver: 'Kaka Bhanwar',
    brief:
      'The sun is back in the palace. A pilot at Dabok owes you a favour. See your city from above.',
    hero: 'meera',
    reward: 3000,
    x: 20905,
    z: -4560,
    hour: 16.8,
    after: ['deeds'],
    goals: [
      minutes(14),
      { text: 'Keep the plane in one piece', met: m => m.harm.ride < 0.05 },
      { text: 'Land at the end', met: m => m.slips === 0 }
    ],
    run: async m => {
      const { g } = m
      const rw = g.world.h.airport.runway
      const a = rw[0]
      const b = rw[rw.length - 1]
      const h = Math.atan2(b[0] - a[0], b[1] - a[1])
      const plane = m.vehicle('plane', a[0] + (b[0] - a[0]) * 0.22, a[1] + (b[1] - a[1]) * 0.22, h)
      const veer = m.actor('veer', 20908, -4562, -1)
      m.failIf(() => plane.wrecked, 'The plane went down.')
      await m.part(
        async () => {
          await m.say('Veer', 'You have flown before?', veer, 'worried')
          await m.say('Meera', 'I have watched a lot of videos.', null, 'happy')
          m.seat(veer, plane, 1)
          await m.board(plane, 'Get in the trainer')
        },
        async last => {
          m.seat(veer, plane, 1)
          if (last) await m.resume(plane.position.x, plane.position.z, plane, h)
        }
      )
      /** Back in the air after a retry, over a place and on the way to the next. */
      const aloft = async (x: number, z: number, to: { x: number; z: number }) => {
        const heading = Math.atan2(to.x - x, to.z - z)
        await m.resume(x, z, undefined, heading)
        plane.engineOn = true
        plane.put(x, g.ground.at(x, z) + 300, z, heading, 55)
        if (plane.sim instanceof Plane) plane.sim.lever = 0.8
        g.player.sit(plane)
        g.camera.snap({ ...g.player.focus, heading })
      }
      await m.part(
        async () => {
          m.objective('Hold {W|LS} to speed up along the runway, then hold {Shift|RT} to climb')
          await m.until(
            () => plane.position.y > g.ground.at(plane.position.x, plane.position.z) + 60
          )
        },
        async last => {
          if (last) await aloft(a[0], a[1], { x: 18300, z: -4000 })
        }
      )
      const over: [string, number, number, string][] = [
        ['Dabok village', 18300, -4000, 'Every roof has someone waving. Did you tell them?'],
        ['Udai Sagar', 13000, 700, 'Udai Sagar. My grandfather swore it had crocodiles.'],
        ['the railway bend', 3000, 500, 'From here the whole city looks like spilled sugar.'],
        ['City Palace', -120, 60, 'There it is. Every window of it.'],
        ['Fateh Sagar', -1130, -2440, 'I sold corn on that wall when I was nine.'],
        ['the Monsoon Palace', -4461, -1866, 'And the last light always lands here first.']
      ]
      // Talk for the two long stretches, one line each time the clock comes round.
      const talk: [string, string][] = [
        ['Meera', 'What did Kaka say when you gave the haveli papers back?'],
        ['Veer', 'He cried. Then he said the ink was smudged.'],
        ['Meera', 'The museum wants the sun behind thicker glass now.'],
        ['Veer', 'Tell them to hire better guards.'],
        ['Meera', 'Rocky’s hotel sign came down this morning. Twelve people clapped.']
      ]
      let next = m.clock + 45
      m.always(() => {
        if (m.clock < next || !talk.length || store.state.subtitle) return
        const [who, line] = talk.shift() ?? ['', '']
        next = m.clock + (talk.length % 2 ? 48 : 5)
        void m.meanwhile(m.say(who, line))
      })
      let i = 0
      for (const [name, x, z, line] of over) {
        m.counter('Landmarks', i++, over.length)
        const speaker = i % 2 ? 'Veer' : 'Meera'
        await m.part(
          async () => {
            // Wide enough to reach without a tight turn, so nobody flies rings round a lake.
            await m.goTo(x, z, { radius: 430, text: `Fly over ${name}`, label: name })
            g.sound.play('pickup')
            void m.meanwhile(m.say(speaker, line))
          },
          async last => {
            if (!last) return
            const [, nx, nz] = over[i] ?? ['', x + 1000, z]
            await aloft(x, z, { x: nx, z: nz })
          }
        )
      }
      m.counter('', 0, 0)
      m.objective(
        'Land on any flat ground. Hold {S|LS} to slow down, or press {Space} to end the flight'
      )
      const down = () =>
        g.player.vehicle === plane &&
        Math.abs(plane.speed) < 3 &&
        plane.position.y - g.surface(plane.position.x, plane.position.z) < 4
      await m.wait(1)
      // Not E, which also turns the nose.
      await m.until(() => down() || g.input.hit('jump'))
      if (!down()) m.slips++
      m.objective('')
      await m.say('Meera', 'Where to now?')
      await m.say('Veer', 'Wherever the lake is. So, home.')
      m.keepVehicle(plane)
    }
  },
  ...CITY,
  ...ENCORE
]
