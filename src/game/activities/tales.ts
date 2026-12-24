import * as THREE from 'three'
import type { Animal } from '../../animals'
import type { Vehicle } from '../../vehicles'
import { MissionEnd, type Script } from '../missions/script'
import type { Npc } from '../npc'
import { store } from '../store'
import { corner, HOSPITAL_GATE } from './jobs'
import { live } from './types'

/** One short encounter. who is the person you spoke to or who called out. Resolves when it ends well. */
export type Tale = (m: Script, who: Npc) => Promise<void>

/** A person with a story who waits at a real place until you have heard it. */
export interface Stranger {
  id: string
  name: string
  look: string
  x: number
  z: number
  /** Hours they are there, from and to. */
  hours?: [number, number]
  /** What they do while they wait. */
  waits: 'argue' | 'wave' | 'phone' | 'talk' | 'sit' | 'photo' | 'text'
  pays: number
  tale: Tale
}

const V = new THREE.Vector3()

/** Walks someone after you, a few steps behind. Returns a function that stops it. */
function escort(m: Script, n: Npc) {
  const { g } = m
  let on = true
  m.always(dt => {
    if (!on || n.gone || g.seats.has(n) || n.downFor) return
    const p = g.player
    const v = p.inVehicle ? p.vehicle : null
    const far = Math.hypot(p.pos.x - n.pos.x, p.pos.z - n.pos.z)
    if (v && v.spec.seats.length > 1 && far < 6 && Math.abs(v.speed) < 1.5) {
      m.seat(n, v, 1)
      g.sound.play('doorClose', { at: v.position })
      return
    }
    if (far > 2.4) n.moveTo(p.pos.x, p.pos.z, far > 6 ? 5.6 : 2.6, dt)
    else {
      n.halt(dt)
      n.face(p.pos.x, p.pos.z, dt)
    }
    if (far > 120) m.lose('You left them behind.')
  })
  return () => {
    on = false
    m.unseat(n)
  }
}

/** People walk to a vehicle that waits for them and take the seats behind the driver's. */
async function climbIn(m: Script, v: Vehicle, people: Npc[]) {
  const { g } = m
  const late = m.clock + 9
  let on = true
  m.always(dt => {
    if (!on) return
    for (const [i, n] of people.entries()) {
      if (g.seats.has(n)) continue
      if (v.gap(n.pos) > 0.9 && m.clock < late)
        n.moveTo(v.position.x, v.position.z, 2.4 - i * 0.4, dt)
      else {
        m.seat(n, v, i + 1)
        g.sound.play('doorClose', { at: v.position })
      }
    }
  })
  await m.until(() => people.every(n => g.seats.has(n)))
  on = false
}

/** Presses E beside something. */
async function touch(m: Script, at: THREE.Vector3, label: string, range = 1.9) {
  const { g } = m
  const all = g.activities
  try {
    await m.until(() => {
      const near = g.player.state === 'foot' && g.player.pos.distanceTo(at) < range
      all.act = near ? label : ''
      return near && g.input.hit('use')
    })
  } finally {
    all.act = ''
  }
}

const lost: Tale = async (m, who) => {
  await m.say('Oskar', 'Excuse me! My map says I am standing in the lake.', who, 'worried')
  await m.say(
    'Oskar',
    'I look for the clock tower. My wife waits there since one hour. She has the money.',
    who
  )
  const stop = escort(m, who)
  await m.goTo(212, -588, { radius: 9, text: 'Lead Oskar to Ghanta Ghar', label: 'Ghanta Ghar' })
  stop()
  await m.wait(0.3)
  await m.say('Oskar', 'There she is! Oh. She has bought a carpet.', who, 'happy')
}

/** Sends you back to a horse that threw you off on the way. */
async function back(m: Script, b: Animal) {
  const stop = m.track(b, 'objective', 'Horse')
  m.objective('Go back for the horse')
  await m.until(() => m.g.riding.beast === b)
  stop()
  return true
}

const horse: Tale = async (m, who) => {
  const { g } = m
  await m.say(
    'Sharma Ji',
    'Beta, a catastrophe. The band is here, the groom is here, the horse has resigned.',
    who,
    'worried'
  )
  await m.say(
    'Sharma Ji',
    'My son will not enter his wedding on a scooter. Find any horse. Any!',
    who
  )
  const at = corner(g, who.pos.x, who.pos.z, 60, 130, 3) ?? { x: who.pos.x + 60, z: who.pos.z }
  const k = m.kerb(at.x, at.z)
  const b = g.fauna.adopt('horse', k.x, k.z, k.heading)
  const stop = g.markers.follow(b.position, 'objective', 'Horse')
  m.objective('Find a horse and ride it back')
  m.failIf(() => b.dead, 'The horse is hurt. There will be no wedding ride.')
  await m.until(() => g.riding.beast === b)
  stop()
  // It has to be the horse that arrives, not only you.
  do
    await m.goTo(who.pos.x, who.pos.z, {
      radius: 7,
      text: 'Ride the horse to the wedding',
      label: 'Wedding'
    })
  while (b.position.distanceTo(who.pos) > 11 && (await back(m, b)))
  m.objective('Get down from the horse')
  await m.until(() => g.player.state === 'foot')
  m.objective('')
  who.person.play('dance', { loop: true })
  g.sound.play('cheer', { at: who.pos })
  await m.say(
    'Sharma Ji',
    'Look at that mane! Better looking than the groom. Eat before you go!',
    who,
    'happy'
  )
}

const goat: Tale = async (m, who) => {
  const { g } = m
  await m.say(
    'Kamla Bai',
    'Rani has run away again! Brown goat, evil eyes. Answers to nobody.',
    who,
    'worried'
  )
  const at = corner(g, who.pos.x, who.pos.z, 50, 120, 3) ?? { x: who.pos.x + 40, z: who.pos.z }
  const k = m.kerb(at.x, at.z)
  const b = g.fauna.adopt('goat', k.x, k.z, 0)
  const stop = g.markers.follow(b.position, 'objective', 'Rani the Goat')
  m.objective('Catch Rani the goat')
  m.failIf(() => b.dead, 'Rani is no more. Kamla Bai will curse your family.')
  // She bolts whenever you come close, and tires a little each time.
  let breath = 5
  let boltAt = 0
  m.always(() => {
    if (breath <= 0 || m.clock < boltAt || b.position.distanceTo(g.player.pos) > 5.5) return
    boltAt = m.clock + 2.2
    breath--
    b.alarm(g.player.pos.x, g.player.pos.z, 1.6)
    b.cry('scared')
  })
  await touch(m, b.position, 'grab Rani', 2)
  breath = 0
  m.always(dt => {
    const p = g.player
    const far = b.position.distanceTo(p.pos)
    if (far > 1.6 && far < 30)
      b.lead(
        p.pos.x - Math.sin(p.heading) * 1.3,
        p.pos.z - Math.cos(p.heading) * 1.3,
        p.heading,
        dt
      )
  })
  b.cry('angry')
  await m.goTo(who.pos.x, who.pos.z, {
    radius: 4,
    text: 'Lead Rani home',
    label: 'Kamla Bai'
  })
  stop()
  await m.say(
    'Kamla Bai',
    'You ate my sandals, you ate my ration card, and still I missed you.',
    who,
    'happy'
  )
}

const film: Tale = async (m, who) => {
  const { g } = m
  await m.say('Director Bobby', 'You! Shoulders like that, and you walk around for free?', who)
  await m.say(
    'Director Bobby',
    'My hero is afraid of dust. Run to the mark before I shout cut. Three takes. Give me pain!',
    who
  )
  const marks = [0, 1, 2].map(
    i =>
      corner(g, who.pos.x, who.pos.z, 55 + i * 14, 80 + i * 22, 3) ?? {
        x: who.pos.x + 50,
        z: who.pos.z
      }
  )
  const camera = m.actor('student_m', who.pos.x + 1.6, who.pos.z + 0.6, who.heading)
  camera.person.play('photo', { loop: true })
  for (let i = 0; i < 3; i++) {
    const to = marks[i]
    const way = m.road(to.x, to.z)
    m.timer(5 + way / (4.7 + i * 0.2))
    g.activities.banner('Action!', `Take ${i + 1}`, 'good')
    await m.goTo(to.x, to.z, { radius: 3.4, text: 'Run to the mark', label: 'Mark' })
    m.timer(null)
    g.activities.banner(
      'Cut!',
      ['Again, with feeling.', 'My mother runs faster.', 'That was cinema.'][i]
    )
    if (i < 2) await m.wait(1.8)
  }
  await m.goTo(who.pos.x, who.pos.z, {
    radius: 4,
    text: 'Go back to the director',
    label: 'Director'
  })
  await m.say(
    'Director Bobby',
    'They will cut your face and keep your legs. Welcome to the industry.',
    who,
    'happy'
  )
}

const labour: Tale = async (m, who) => {
  const { g } = m
  const friend = m.actor('saree_2', who.pos.x + 0.9, who.pos.z + 0.3, who.heading)
  friend.person.feel('worried')
  friend.person.play('sit', { loop: true })
  await m.say(
    'Ramesh',
    'Bhaiya, my wife, the baby, the scooter will not start, I cannot feel my hands.',
    who,
    'worried'
  )
  await m.say('Gita', 'He is the one crying. Please get any vehicle with four seats.', friend)
  m.objective('Get a vehicle with room for two')
  await m.until(() => {
    const v = g.player.inVehicle ? g.player.vehicle : null
    return (
      !!v &&
      v.spec.seats.length > 2 &&
      Math.abs(v.speed) < 1.5 &&
      v.position.distanceTo(friend.pos) < 16
    )
  })
  const v = g.player.vehicle as Vehicle
  friend.person.stop('sit')
  m.objective('Wait for them to get in')
  await climbIn(m, v, [friend, who])
  m.objective('')
  m.tough(v, 0.4, 0.3)
  g.sound.play('doorClose', { at: v.position })
  m.timer(40 + m.road(HOSPITAL_GATE.x, HOSPITAL_GATE.z) / 9)
  await m.goTo(HOSPITAL_GATE.x, HOSPITAL_GATE.z, {
    radius: 13,
    stop: true,
    vehicle: v,
    text: 'Rush Gita to the hospital',
    label: 'Hospital',
    kind: 'hospital'
  })
  m.timer(null)
  m.unseat(friend)
  m.unseat(who)
  await m.wait(0.5)
  await m.say(
    'Gita',
    'If it is a boy, we name him after you. If it is a girl, after your brakes.',
    friend,
    'happy'
  )
}

const couple: Tale = async (m, who) => {
  const { g } = m
  const her = m.actor('kurti_1', who.pos.x + 0.62, who.pos.z, who.heading)
  await m.say('Aman', 'Bhaiya, one photo? Palace behind us, and please get my shoes in.', who)
  who.person.play('namaste')
  let good = 0
  for (const line of [
    'Now one where I look away, like I do not know.',
    'And one candid. We are very candid.',
    ''
  ]) {
    m.objective('Stand back, face them, and press {E}')
    await m.until(() => {
      const p = g.player
      const d = p.pos.distanceTo(who.pos)
      const face = Math.atan2(who.pos.x - p.pos.x, who.pos.z - p.pos.z)
      const ok = d > 3 && d < 8 && Math.cos(face - g.camera.yaw) > 0.9 && p.state === 'foot'
      g.activities.act = ok ? 'take the photo' : ''
      return ok && g.input.hit('use')
    })
    g.activities.act = ''
    g.player.person.play('photo')
    g.sound.play('cameraClick')
    g.view.output.hurt = 0
    good++
    her.person.play(good % 2 ? 'laugh' : 'wave')
    who.person.play(good % 2 ? 'wave' : 'laugh')
    m.objective('')
    if (line) await m.say('Aman', line, who)
    await m.wait(0.4)
  }
  await m.say('Neha', 'He blinked in all three. Perfect, it is exactly him.', her, 'happy')
}

const rickshaw: Tale = async (m, who) => {
  const { g } = m
  await m.say('Salim', 'She sleeps like this each Thursday. One push, bhai, and she wakes up.', who)
  const r = g.world.nearestRoad(who.pos.x, who.pos.z, 40, e => g.world.edgeClass[e] <= 5)
  const at = r ?? { x: who.pos.x, z: who.pos.z, dx: 0, dz: 1, edge: 0 }
  const side = r ? g.world.edgeWidth[r.edge] / 2 - 1.1 : 0
  const v = m.vehicle('auto', at.x + at.dz * side, at.z - at.dx * side, Math.atan2(at.dx, at.dz))
  m.seat(who, v, 0)
  const stop = m.track(v, 'objective', 'Auto')
  m.objective('Push the auto from behind')
  let moved = 0
  let puff = 0
  live.meter = 0
  store.set({ play: { meter: { label: 'Keep pushing' } } })
  m.after(() => store.set({ play: null }))
  await pushAlong(m, v, d => {
    moved += d
    puff += d
    live.meter = moved / 26
    if (puff > 5) {
      puff = 0
      g.sound.play('starter', { at: v.position })
    }
    return moved > 26
  })
  stop()
  store.set({ play: null })
  m.objective('')
  v.engineOn = true
  g.sound.play('starter', { at: v.position })
  g.player.person.play('clap')
  await m.say('Salim', 'Zindabad! If you see me next Thursday, bring a friend.', null)
  const d = m.chase(v, () => V.set(g.player.pos.x + 400, 0, g.player.pos.z))
  d.pace = 1
}

/** Rolls a dead vehicle along while you walk into its back. step gets the metres and says when it is enough. */
export async function pushAlong(m: Script, v: Vehicle, step: (metres: number) => boolean) {
  const { g } = m
  const from = new THREE.Vector3().copy(v.position)
  let last = 0
  v.mode = 'driven'
  v.engineOn = false
  if ('free' in v.sim) v.sim.free = true
  try {
    await m.until(() => {
      const p = g.player
      const [s, c] = [Math.sin(v.heading), Math.cos(v.heading)]
      const dx = p.pos.x - v.position.x
      const dz = p.pos.z - v.position.z
      const along = dx * s + dz * c
      const side = Math.abs(dx * c - dz * s)
      const back = v.spec.size.z / 2
      const at =
        p.state === 'foot' &&
        along < -back + 0.25 &&
        along > -back - 1.15 &&
        side < v.spec.size.x / 2 + 0.2
      const pushing = at && g.input.moveY > 0.3 && Math.cos(p.heading - v.heading) > 0.5
      v.input.throttle = 0
      v.input.handbrake = !pushing
      if (pushing) {
        const y = v.body.linvel().y
        v.body.setLinvel({ x: s * 1.75, y, z: c * 1.75 }, true)
        if (!p.person.playing('work')) p.person.play('work', { loop: true, upper: true })
      } else p.person.stop('work')
      const now = Math.hypot(v.position.x - from.x, v.position.z - from.z)
      const more = Math.max(0, now - last)
      last = Math.max(last, now)
      return step(more)
    })
  } finally {
    g.player.person.stop('work')
    if ('free' in v.sim) v.sim.free = false
  }
}

const painter: Tale = async (m, who) => {
  const { g } = m
  await m.say(
    'Ustad Chitarkar',
    'You have the eyes of a man who looks at walls. Good. Listen.',
    who
  )
  await m.say(
    'Ustad Chitarkar',
    'My grandfather hid twenty miniatures in this city, from palace to station. Tax trouble.',
    who
  )
  await m.say(
    'Ustad Chitarkar',
    'Look for a red frame on the ground. Each has a clue to where the next one sleeps.',
    who,
    'happy'
  )
  g.activities.progress.found.add('clues')
  g.notify(
    'Paintings on the Map',
    'You now see a painting when you come within 150 m of it.',
    'good'
  )
}

export const STRANGERS: Stranger[] = [
  {
    id: 'who-lost',
    name: 'Lost Tourist',
    look: 'tourist_m2',
    x: -66,
    z: -430,
    waits: 'text',
    pays: 300,
    tale: lost
  },
  {
    id: 'who-horse',
    name: 'Groom’s Father',
    look: 'nehru',
    x: 336,
    z: -895,
    waits: 'argue',
    pays: 700,
    tale: horse
  },
  {
    id: 'who-goat',
    name: 'Goat Owner',
    look: 'ghagra_2',
    x: -700,
    z: -897,
    hours: [6, 20],
    waits: 'argue',
    pays: 250,
    tale: goat
  },
  {
    id: 'who-film',
    name: 'Film Director',
    look: 'kurta_2',
    x: 577,
    z: -1383,
    hours: [7, 21],
    waits: 'phone',
    pays: 600,
    tale: film
  },
  {
    id: 'who-labour',
    name: 'Man in a Panic',
    look: 'shirt_1',
    x: 2266,
    z: -1459,
    waits: 'wave',
    pays: 800,
    tale: labour
  },
  {
    id: 'who-couple',
    name: 'Couple at Ambrai',
    look: 'student_m',
    x: -382,
    z: -164,
    hours: [7, 21],
    waits: 'text',
    pays: 200,
    tale: couple
  },
  {
    id: 'who-auto',
    name: 'Auto Driver',
    look: 'driver',
    x: 1093,
    z: -913,
    waits: 'wave',
    pays: 200,
    tale: rickshaw
  },
  {
    id: 'who-painter',
    name: 'Old Painter',
    look: 'turban_2',
    x: 44,
    z: -223.4,
    waits: 'talk',
    pays: 100,
    tale: painter
  }
]

/** Things that happen on the street around you, without an appointment. */
export const EVENTS: {
  id: string
  title: string
  look: string
  tale: Tale
  /** Metres away at which you decided to walk on. A chase needs more than a talk. */
  reach?: number
}[] = [
  {
    id: 'ev-bag',
    title: 'Stop, thief!',
    look: 'saree_1',
    tale: async (m, who) => {
      const { g } = m
      const p = g.player
      who.person.play('wave', { loop: true })
      g.talk.cry(who, 'scream')
      const n = m.actor('tshirt', who.pos.x + 1.4, who.pos.z + 1, 0)
      n.health = 45
      n.team = 'gang'
      const stop = m.track(n, 'enemy', 'Bag Snatcher')
      m.objective('Catch the bag snatcher')
      void m.say('Woman', 'My bag! He took my bag! Pakdo usko!', null, 'angry').catch(() => {})
      let way = Math.atan2(n.pos.x - p.pos.x, n.pos.z - p.pos.z)
      let turnAt = 0
      let breath = 1
      m.always(dt => {
        if (!n.alive || n.downFor || n.reel(dt)) return
        // He runs down whatever street leads away from you, and slows as he tires.
        if (m.clock > turnAt) {
          turnAt = m.clock + 1.1
          const away = Math.atan2(n.pos.x - p.pos.x, n.pos.z - p.pos.z)
          let best = -9
          for (let i = 0; i < 12; i++) {
            const t = (i / 12) * Math.PI * 2
            let room = 0
            for (let d = 2; d <= 14; d += 3) {
              if (g.solidAt(n.pos.x + Math.sin(t) * d, n.pos.z + Math.cos(t) * d, n.pos.y)) break
              room = d
            }
            const score = room / 14 + Math.cos(t - away) * 0.8 + Math.cos(t - way) * 0.25
            if (score > best) {
              best = score
              way = t
            }
          }
        }
        breath = Math.max(0.68, breath - dt * 0.012)
        n.moveTo(n.pos.x + Math.sin(way) * 8, n.pos.z + Math.cos(way) * 8, 6.3 * breath, dt)
        if (n.pos.distanceTo(p.pos) > 130) m.lose('The snatcher got away.')
      })
      await m.until(
        () =>
          !n.alive ||
          n.downFor > 0 ||
          n.stunned > 0 ||
          (p.state === 'foot' && n.pos.distanceTo(p.pos) < 0.85)
      )
      stop()
      if (n.alive && !n.downFor) n.fall(V.set(Math.sin(way) * 120, 40, Math.cos(way) * 120))
      g.sound.play('pickup')
      g.activities.banner('Got the Bag', '', 'good')
      g.later(5, () => {
        if (n.gone || !n.alive) return
        n.keep = false
        n.setMood('flee')
      })
      await m.goTo(who.pos.x, who.pos.z, {
        radius: 3.5,
        text: 'Take the bag back to her',
        label: 'Owner'
      })
      who.person.stop('wave')
      await m.say(
        'Woman',
        'Everything is here. Even the half laddu. Bless you, beta.',
        who,
        'happy'
      )
    }
  },
  {
    id: 'ev-phone',
    title: 'A snatched phone.',
    look: 'tourist_f',
    tale: async (m, who) => {
      const { g } = m
      // Everyone saw who stole the phone, so the police leave you alone while you chase it.
      g.police.enabled = false
      m.after(() => {
        g.police.enabled = true
      })
      const at = corner(g, who.pos.x, who.pos.z, 25, 70, 4)
      if (!at) throw new MissionEnd('')
      const v = m.vehicle('commuter', at.x, at.z, Math.atan2(at.dx, at.dz))
      const n = m.actor('shirt_3', v.position.x, v.position.z, 0)
      m.seat(n, v, 0)
      const goal = new THREE.Vector3()
      const flee = () => {
        const p = g.player.pos
        const a = Math.atan2(v.position.x - p.x, v.position.z - p.z) + (Math.random() - 0.5)
        goal.set(v.position.x + Math.sin(a) * 700, 0, v.position.z + Math.cos(a) * 700)
      }
      flee()
      const d = m.chase(v, () => goal)
      d.ram = false
      d.nerve = 0.5
      d.pace = 1.35
      g.talk.cry(who, 'scream')
      const stop = m.track(v, 'enemy', 'Phone Snatcher')
      m.objective('Stop the bike')
      void m
        .say('Tourist', 'Hey! That bike! He has my phone, all my photos!', null, 'angry')
        .catch(() => {})
      let next = m.clock + 12
      await m.until(() => {
        if (m.clock > next || d.arrived) {
          next = m.clock + 12
          flee()
        }
        const far = v.position.distanceTo(g.player.pos)
        if (far > 260) m.lose('The bike got away.')
        const down = 'fallen' in v.sim && v.sim.fallen === true
        return (
          down || v.dazed || v.health < 0.6 || v.wrecked || (far < 5 && Math.abs(v.speed) < 1.2)
        )
      })
      stop()
      m.halt(v)
      m.unseat(n)
      n.keep = false
      n.team = 'civilian'
      n.setMood('flee')
      g.activities.banner('Got the Phone', '3 percent battery', 'good')
      g.sound.play('pickup')
      await m.goTo(who.pos.x, who.pos.z, {
        radius: 5,
        stop: true,
        text: 'Return the phone',
        label: 'Tourist'
      })
      await m.say(
        'Tourist',
        'You are in my story now. Forty followers will know your name.',
        who,
        'happy'
      )
    }
  },
  {
    id: 'ev-fight',
    reach: 90,
    title: 'A fight over parking.',
    look: 'shirt_2',
    tale: async (m, who) => {
      const { g } = m
      const p = g.player
      const b = m.actor('kurta_1', who.pos.x + 1.1, who.pos.z + 0.4, 0)
      const both = [who, b]
      let heat = 1
      let hitAt = 0
      m.objective('Stand between them and press {E} to calm them down')
      m.always(dt => {
        if (heat <= 0) return
        for (const [i, n] of both.entries()) {
          const o = both[1 - i]
          if (n.reel(dt) || n.downFor) continue
          n.face(o.pos.x, o.pos.z, dt)
          if (n.pos.distanceTo(o.pos) > 1.15) n.moveTo(o.pos.x, o.pos.z, 2, dt)
          else n.halt(dt)
        }
        if (m.clock > hitAt) {
          hitAt = m.clock + 1.1 + Math.random()
          const i = Math.random() < 0.5 ? 0 : 1
          const o = both[1 - i]
          both[i].person.play(Math.random() < 0.5 ? 'punchR' : 'argue', { loop: false })
          V.copy(o.pos).sub(both[i].pos).setY(0).normalize()
          g.later(0.17, () => {
            if (!o.gone && heat > 0) {
              o.stunned = o.person.stagger(V, 0.25)
              g.sound.play('punch', { at: o.pos, gain: 0.6 })
            }
          })
        }
      })
      const lines = [
        'Bas, bas! It is one scooter!',
        'Your mothers can hear you.',
        'Go home. Both of you. Different homes.'
      ]
      for (const line of lines) {
        await touch(m, who.pos, 'calm them down', 2.6)
        p.person.play('argue', { upper: true })
        heat -= 0.34
        void m.say('You', line, null).catch(() => {})
        await m.wait(1.1)
      }
      heat = 0
      m.objective('')
      for (const n of both) n.person.play('shrug')
      await m.say('Man', 'He started it. But he also has my spare helmet. Fine. Chai?', who)
    }
  },
  {
    id: 'ev-push',
    reach: 90,
    title: 'An auto that will not start.',
    look: 'driver',
    tale: rickshaw
  },
  {
    id: 'ev-spill',
    reach: 90,
    title: 'Coins all over the road.',
    look: 'sadhu',
    tale: async (m, who) => {
      const { g } = m
      await m.say(
        'Baba',
        'Arre! My bowl! A whole day of blessings, all over the road.',
        who,
        'worried'
      )
      const gold = new THREE.MeshStandardMaterial({
        color: '#ffcf4a',
        metalness: 0.6,
        roughness: 0.35,
        emissive: '#5a3a00'
      })
      const shape = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 16)
      const coins: THREE.Mesh[] = []
      for (let i = 0; i < 40 && coins.length < 7; i++) {
        const a = Math.random() * 6.28
        const r = 1.6 + Math.random() * 5.5
        const [x, z] = [who.pos.x + Math.sin(a) * r, who.pos.z + Math.cos(a) * r]
        if (g.solidAt(x, z, who.pos.y)) continue
        const c = m.prop(new THREE.Mesh(shape, gold)) as THREE.Mesh
        c.position.set(x, g.surface(x, z, who.pos.y) + 0.12, z)
        c.rotation.z = 1.2
        coins.push(c)
      }
      m.objective('Pick up the coins')
      let left = coins.length
      m.always(dt => {
        for (const c of coins) {
          if (!c.visible) continue
          c.rotation.y += dt * 2.5
          if (g.player.pos.distanceTo(c.position) > 0.95) continue
          c.visible = false
          left--
          g.sound.play('pickup', { at: c.position })
          m.counter('Coins', coins.length - left, coins.length)
        }
      })
      m.timer(45)
      await m.until(() => left === 0)
      m.timer(null)
      m.objective('')
      await m.goTo(who.pos.x, who.pos.z, {
        radius: 2.6,
        text: 'Give the coins back',
        label: 'Baba'
      })
      await m.say(
        'Baba',
        'You kept none. I counted. Tomorrow something good finds you. Or Tuesday.',
        who,
        'happy'
      )
    }
  }
]
