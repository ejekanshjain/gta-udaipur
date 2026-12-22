import * as THREE from 'three'
import { store } from '../store'
import type { MissionDef, Script } from './script'

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z)

/** Drives through a list of gates in order. */
async function gates(
  m: Script,
  list: [number, number][],
  text: string,
  radius = 9,
  onGate?: (i: number) => void
) {
  for (let i = 0; i < list.length; i++) {
    m.counter('Checkpoint', i, list.length)
    await m.goTo(list[i][0], list[i][1], {
      radius,
      text,
      label: `Checkpoint ${i + 1}`,
      kind: 'race'
    })
    m.g.sound.play('pickup')
    onGate?.(i)
  }
  m.counter('', 0, 0)
}

/** Loses the police before going on. */
async function shake(m: Script, stars: number, text: string) {
  m.g.police.set(stars)
  m.g.sound.tension(2)
  m.objective(text)
  await m.until(() => m.g.police.stars === 0)
  m.g.sound.tension(0)
  m.objective('')
}

/** Ten chapters: a stolen heirloom, a land grab on the ghats, and a runway at Dabok. */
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
    run: async m => {
      const { g } = m
      const kaka = m.actor('retainer', -110.2, -404.6, -2.2)
      kaka.person.play('namaste')
      await m.say(
        'Kaka Bhanwar',
        'Khamma ghani, Veer. Your father drove this ghat for thirty years. Never once on time.',
        kaka
      )
      await m.say('Veer', 'He said the lake was never in a hurry either.')
      await m.say(
        'Kaka Bhanwar',
        'Take my auto. A girl is waiting at Jagdish Chowk. She pays well and asks little. Do the same.',
        kaka
      )
      const auto = m.vehicle('auto', -103, -421, 1.55)
      m.failIf(() => auto.wrecked, 'You wrecked Kaka’s auto.')
      await m.board(auto, 'Get in Kaka’s auto')
      const meera = m.actor('meera', 70, -354, -1.8)
      m.failIf(() => !meera.alive, 'Meera was hurt.')
      await m.goTo(72, -350, {
        radius: 9,
        stop: true,
        vehicle: auto,
        text: 'Drive to Jagdish Chowk',
        label: 'Meera',
        kind: 'friend'
      })
      meera.person.play('wave')
      await m.wait(1)
      m.seat(meera, auto, 1)
      g.sound.play('doorClose', { at: auto.position })
      await m.say('Meera', 'You are late.')
      await m.say('Veer', 'You are early. Where to?')
      await m.say('Meera', 'Hathi Pol. And if a white Fortuner shows up behind us, drive faster.')
      const drive = m.goTo(407, -1166, {
        radius: 11,
        stop: true,
        vehicle: auto,
        text: 'Take Meera to Hathi Pol',
        label: 'Hathi Pol'
      })
      const goons = m.vehicle('fortuner', 146, -300, 0)
      await m.wait(9)
      const d = m.chase(
        goons,
        () => auto.position,
        () => 8
      )
      d.nerve = 0.36
      const lost = m.track(goons, 'enemy', 'Fortuner')
      g.sound.tension(2)
      await m.say('Meera', 'White Fortuner. What did I say?')
      await m.say('Veer', 'You said faster. Hold the bar.')
      await drive
      lost()
      g.sound.tension(0)
      goons.input.throttle = 0
      m.drivers.length = 0
      m.unseat(meera)
      await m.say(
        'Meera',
        'Not bad for three wheels. Those men work for Rocky Singhal. He wants every haveli on this lake.',
        meera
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
    x: 222,
    z: -578,
    hour: 9.5,
    after: ['khamma'],
    run: async m => {
      const { g } = m
      const cook = m.actor('shopkeeper', 221, -581.5, 2.6)
      await m.say(
        'Halwai',
        'Forty kachori, four customers. If they go cold, my name goes with them.',
        cook
      )
      const scooter = m.vehicle('scooter', 228, -583, 0.6)
      m.failIf(() => scooter.wrecked, 'The scooter is finished, and so are the kachori.')
      await m.board(scooter, 'Get on the delivery scooter')
      m.timer(95)
      const stops: [string, number, number, string][] = [
        ['Delhi Gate', 1137, -965, 'Garma garam! Bless you, beta.'],
        ['Surajpole', 1315, -330, 'Extra chutney? No? Next time, then.'],
        ['Gulab Bagh', 700, 185, 'You flew here. I saw it.'],
        ['Jagdish Chowk', 76, -349, 'Still steaming. Tell the halwai he owes you a raise.']
      ]
      let n = 0
      for (const [name, x, z, thanks] of stops) {
        m.counter('Delivered', n, stops.length)
        await m.goTo(x, z, { radius: 7, stop: true, text: `Deliver to ${name}`, label: name })
        n++
        g.sound.play('cash')
        if (n < stops.length) m.timer(m.left + 62)
        void m.say('Customer', thanks).catch(() => {})
        await m.wait(0.5)
      }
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
    run: async m => {
      const { g } = m
      const kaka = m.actor('retainer', -111, -288.6, -1.5)
      await m.say(
        'Kaka Bhanwar',
        'Five men, one old woman, and a paper she did not read. Take this lathi. Swing it like you mean it.',
        kaka
      )
      g.combat.give('lathi', 0)
      g.combat.select('lathi')
      const aunty = m.actor('saree_1', -97.5, -262, -1.6)
      m.failIf(() => !aunty.alive, 'The widow was hurt.')
      const looks = ['enforcer', 'shirt_2', 'tshirt', 'shirt_2', 'tshirt'] as const
      const men = looks.map((l, i) =>
        m.enemy(
          l,
          -107 + (i % 3) * 2.6,
          -261 - Math.floor(i / 3) * 2.6,
          0.2 + i,
          i > 2 ? 'lathi' : 'fists',
          i === 0 ? 130 : 65
        )
      )
      men[0].person.play('argue', { loop: true })
      await m.goTo(-108, -266, { radius: 9, text: 'Go to the haveli on Lal Ghat', label: 'Haveli' })
      await m.say('Enforcer', 'Sign it, or the lake can have you.', men[0])
      await m.say('Veer', 'She said no. I heard it from the street.')
      g.sound.tension(3)
      await m.defeat(men, 'Teach Rocky’s men some manners')
      g.sound.tension(0)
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
        aunty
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
    x: -44,
    z: 134,
    hour: 21.5,
    after: ['lathi'],
    run: async m => {
      const { g } = m
      const veer = m.actor('veer', -46, 136, 1)
      await m.say('Veer', 'You want to rob a party. On an island. By boat.', veer)
      await m.say(
        'Meera',
        'It isn’t a robbery if he stole it first. Keep the engine warm on this side.'
      )
      const boat = m.vehicle('speedBoat', -96, 128, -2.6)
      m.failIf(() => boat.wrecked, 'Your boat sank.')
      await m.board(boat, 'Take the speedboat')
      await m.goTo(-438, 902, {
        radius: 16,
        stop: true,
        text: 'Cross Lake Pichola to Jag Mandir',
        label: 'Jag Mandir'
      })
      const guard = [
        m.enemy('enforcer', -470, 938, 0.6, 'pistol', 80),
        m.enemy('shirt_2', -492, 955, 1.2, 'lathi'),
        m.enemy('tshirt', -480, 968, 2.4, 'lathi')
      ]
      if (!g.combat.ammo.pistol.owned) g.combat.give('pistol', 60)
      g.combat.select('pistol')
      const book = m.prop(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.08, 0.26),
          new THREE.MeshStandardMaterial({ color: '#8c1f1f', emissive: '#40100a' })
        )
      )
      const at = { x: -500, z: 962 }
      book.position.set(at.x, g.surface(at.x, at.z) + 0.9, at.z)
      await m.goTo(at.x, at.z, { radius: 2.4, text: 'Find the red ledger', label: 'Ledger' })
      g.view.scene.remove(book)
      g.sound.play('pickup')
      for (const n of guard) g.gang.wake(n)
      g.sound.tension(3)
      await m.say('Meera', 'Forty-one havelis. He has been buying the whole shore.')
      const back = m.goTo(-440, 900, { radius: 18, text: 'Get back to your boat', label: 'Boat' })
      const b1 = m.vehicle('speedBoat', -700, 760, 1.4)
      const b2 = m.vehicle('speedBoat', -330, 1250, -2)
      await back
      await m.board(boat, 'Get back to your boat')
      const stops = [b1, b2].map(b => {
        const d = m.chase(
          b,
          () => boat.position,
          () => 12
        )
        d.nerve = 0.82
        return m.track(b, 'enemy', 'Rocky’s boat')
      })
      await m.goTo(-70, 118, {
        radius: 16,
        text: 'Lose the boats and reach Bansi Ghat',
        label: 'Bansi Ghat'
      })
      for (const s of stops) s()
      m.drivers.length = 0
      g.sound.tension(0)
      await m.say('Veer', 'You are soaked.', veer)
      await m.say('Meera', 'The ledger isn’t.')
    }
  },
  {
    id: 'tail',
    title: 'The White Fortuner',
    giver: 'Meera',
    brief:
      'Follow Rocky from Celebration Mall and learn who he meets. Stay close, but not too close.',
    hero: 'veer',
    reward: 900,
    x: 1868,
    z: -3925,
    hour: 16.6,
    after: ['pichola'],
    run: async m => {
      const { g } = m
      const car = m.vehicle('hatch', 1856, -3932, 0.3)
      await m.say(
        'Meera',
        'That’s his car. If he sees you twice, he will know. If you lose him, we start again.'
      )
      await m.board(car, 'Get in the hatchback')
      const from = g.nav.nodeNear(1900, -3900)
      const rocky = m.vehicle(
        'fortuner',
        g.world.nodes[from * 2] + 2,
        g.world.nodes[from * 2 + 1],
        0.2,
        { color: 0xf4f4f2 }
      )
      const boss = m.actor('villain', 1900, -3890, 0)
      m.seat(boss, rocky, 0)
      const end = { x: -3125, z: -1650 }
      const d = m.chase(
        rocky,
        () => end,
        () => 9
      )
      d.ram = false
      d.nerve = 0.33
      const mark = m.track(rocky, 'enemy', 'Rocky')
      let near = 0
      let far = 0
      m.failIf(() => rocky.wrecked, 'Rocky’s car is wrecked. He won’t be meeting anyone.')
      m.always(dt => {
        if (d.arrived || !g.player.inVehicle) return
        const k = dist(rocky.position, g.player.pos)
        near = Math.max(0, near + (k < 13 ? dt : -dt * 0.6))
        far = Math.max(0, far + (k > 165 ? dt : -dt * 2))
        m.objective(
          near > 1.5
            ? 'You’re too close. Drop back.'
            : far > 1.5
              ? 'You’re losing him. Speed up.'
              : 'Follow Rocky without being seen'
        )
      })
      m.failIf(() => near > 5.5, 'Rocky spotted you.')
      m.failIf(() => far > 11, 'You lost Rocky.')
      await m.wait(8)
      await m.say(
        'Meera',
        'He is heading west. There’s nothing out there but the wildlife park and the Monsoon Palace.'
      )
      await m.until(() => dist(rocky.position, end) < 24)
      mark()
      m.drivers.length = 0
      rocky.input.throttle = 0
      rocky.input.handbrake = true
      m.objective('')
      await m.say(
        'Veer',
        'He stopped at the Sajjangarh gate. He is talking to a man with a museum badge.'
      )
      await m.goTo(-3165, -1672, {
        radius: 12,
        text: 'Get close enough for a photo',
        label: 'Photo'
      })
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
      'Every Sunday, bikes race from Fateh Sagar to the Monsoon Palace. Win, and the riders will owe you a favour.',
    hero: 'veer',
    reward: 1200,
    x: -712,
    z: -1640,
    hour: 6.9,
    after: ['kachori'],
    run: async m => {
      const { g } = m
      const start = g.nav.nodeNear(-720, -1640)
      const sx = g.world.nodes[start * 2]
      const sz = g.world.nodes[start * 2 + 1]
      const bike = m.vehicle('bullet', sx + 2, sz + 1, -1.7)
      m.failIf(() => bike.wrecked, 'Your Bullet is wrecked.')
      await m.board(bike, 'Get on the Bullet')
      const top = g.nav.nodeNear(-4420, -1892)
      const path = g.nav.path(start, top, false)
      if (!path) return m.fail('The road to Sajjangarh is closed.')
      // Checkpoints every few hundred metres along the real road.
      const list: [number, number][] = []
      let n = start
      let run = 0
      for (const e of path) {
        n = g.world.edgeA[e] === n ? g.world.edgeB[e] : g.world.edgeA[e]
        run += g.world.edgeLen[e]
        if (run > 420) {
          run = 0
          list.push([g.world.nodes[n * 2], g.world.nodes[n * 2 + 1]])
        }
      }
      const finish: [number, number] = [g.world.nodes[top * 2], g.world.nodes[top * 2 + 1]]
      list.push(finish)
      const rivals = (['bullet', 'commuter', 'bullet'] as const).map((k, i) => {
        const v = m.vehicle(k, sx - 2 - i * 1.8, sz - 2 + i * 1.5, -1.7)
        const r = m.actor((['student_m', 'shirt_1', 'student_m'] as const)[i], sx, sz, 0)
        m.seat(r, v, 0)
        return v
      })
      g.player.frozen = true
      for (const c of ['3', '2', '1']) {
        g.notify(c, 'Get ready.', 'info')
        g.sound.play('uiMove')
        await m.wait(1)
      }
      g.player.frozen = false
      g.sound.play('uiSelect')
      g.sound.tension(2)
      rivals.forEach((v, i) => {
        const d = m.chase(
          v,
          () => ({ x: finish[0], z: finish[1] }),
          () => 20
        )
        d.ram = false
        d.nerve = 0.5 + i * 0.045
      })
      m.failIf(
        () => rivals.some(v => dist(v.position, { x: finish[0], z: finish[1] }) < 14),
        'Another rider reached the top first.'
      )
      await gates(m, list, 'Race to the Monsoon Palace', 11)
      g.sound.tension(0)
      m.drivers.length = 0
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
    x: 36,
    z: -196,
    hour: 19.6,
    after: ['tail', 'climb'],
    run: async m => {
      const { g } = m
      const curator = m.actor('curator', 34, -193, 2)
      await m.say(
        'Curator',
        'The guards walk the courtyard in circles. Stay behind them. If they see you, I never met you.',
        curator
      )
      const gold = new THREE.MeshStandardMaterial({
        color: '#ffc542',
        metalness: 1,
        roughness: 0.25,
        emissive: '#5a3300'
      })
      const sun = new THREE.Group()
      sun.add(
        new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32).rotateX(Math.PI / 2), gold)
      )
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
      const guards = (
        [
          [22, -120, 30],
          [30, -60, 26],
          [14, -20, 24],
          [26, 16, 18]
        ] as const
      ).map(([x, z, r], i) => {
        const n = m.enemy('inspector', x, z, 0, 'pistol', 80)
        let to = 1
        m.always(dt => {
          if (g.gang.isAwake(n) || !n.alive || n.downFor) return
          const k = z + to * r * 0.5
          if (n.moveTo(x + Math.sin(k * 0.2 + i) * 4, k, 1.25, dt) < 1) to = -to
        })
        return n
      })
      let seen = 0
      const watch = m.failIf(() => seen > 1, 'The guards saw you.')
      m.always(dt => {
        let worst = 0
        for (const n of guards) {
          if (!n.alive || n.downFor) continue
          const d = dist(n.pos, g.player.pos)
          const a = Math.atan2(g.player.pos.x - n.pos.x, g.player.pos.z - n.pos.z) - n.heading
          const front = Math.cos(a)
          const quiet = g.player.speed < 2 ? 0.6 : 1
          if (d < 17 * quiet && front > 0.55 && g.clearView(n.pos, g.player.pos))
            worst = Math.max(worst, 1.5 - d / 17)
          else if (d < 3.2 && g.player.speed > 3) worst = 1
        }
        seen = Math.max(0, seen + (worst ? worst * dt * 1.3 : -dt * 0.35))
        m.counter('Suspicion', Math.round(Math.min(1, seen) * 10), 10)
      })
      g.sound.tension(1)
      await m.goTo(at.x, at.z, {
        radius: 2.2,
        text: 'Sneak through Manek Chowk to the golden sun',
        label: 'Sun of Mewar'
      })
      watch()
      g.view.scene.remove(sun)
      g.sound.play('pickup')
      await m.say('Meera', 'Hello, beautiful. You weigh more than my rent.')
      g.sound.play('bell')
      for (const n of guards) g.gang.wake(n)
      const ride = m.vehicle('thar', 62, -205, 0)
      m.objective('Escape in the jeep')
      g.police.set(3)
      g.police.floor = 2
      g.sound.tension(3)
      const mark = m.track(ride, 'objective', 'Jeep')
      await m.until(() => g.player.inVehicle)
      mark()
      g.police.floor = 0
      await shake(m, 3, 'Lose the police')
      await m.goTo(-348, -469, {
        radius: 10,
        text: 'Take the sun to the Hanuman Ghat safehouse',
        label: 'Safehouse',
        kind: 'home'
      })
      await m.say(
        'Kaka Bhanwar',
        'I have not held this since I was a boy. We will give it back when the thief is behind bars.'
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
    x: 5142,
    z: -645,
    hour: 18.3,
    after: ['sun'],
    run: async m => {
      const { g } = m
      const kaka = m.actor('retainer', 5144, -647, -0.8)
      await m.say(
        'Kaka Bhanwar',
        'Three trucks. Every one is full of papers that turn homes into hotels. I brought you something loud.',
        kaka
      )
      g.combat.give('shotgun', 36)
      g.combat.give('pistol', 60)
      g.player.armour = 100
      g.combat.select('shotgun')
      m.vehicle('bolero', 5154, -624, 1.6)
      const yard = g.nav.nodeNear(6450, 260)
      const yx = g.world.nodes[yard * 2]
      const yz = g.world.nodes[yard * 2 + 1]
      const spots: [number, number][] = []
      for (const [dx, dz] of [
        [18, 8],
        [-22, 14],
        [6, -30]
      ]) {
        const r = g.world.nearestRoad(yx + dx, yz + dz, 60, e => g.world.edgeClass[e] <= 5)
        spots.push(r ? [r.x + r.dz * 2, r.z - r.dx * 2] : [yx + dx, yz + dz])
      }
      const trucks = spots.map(([x, z], i) => m.vehicle('truck', x, z, i * 1.4))
      await m.goTo(yx, yz, { radius: 75, text: 'Drive to the Madri yard', label: 'Yard' })
      const men = spots.flatMap(([x, z], i) =>
        [0, 1, 2].map(k =>
          m.enemy(
            k ? 'shirt_2' : 'tshirt',
            x + 3 + k * 2.2,
            z + (k - 1) * 3.4,
            k,
            i === 2 && k === 0 ? 'smg' : k === 2 ? 'lathi' : 'pistol',
            75
          )
        )
      )
      g.police.enabled = false
      g.sound.tension(3)
      for (const n of men) g.gang.wake(n)
      m.objective('Destroy the three trucks')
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
      m.counter('', 0, 0)
      g.police.enabled = true
      await m.say('Veer', 'That’s the paperwork done.')
      await shake(m, 2, 'Get away from the fire')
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
    x: 15820,
    z: -4610,
    hour: 17.2,
    after: ['madri'],
    run: async m => {
      const { g } = m
      const car = m.vehicle('sports', 15832, -4618, 1.4)
      const meera = m.actor('meera', 15824, -4606, 0)
      await m.say('Meera', 'I borrowed something fast. Don’t ask from whom.', meera)
      m.seat(meera, car, 1)
      m.failIf(() => car.wrecked, 'You wrecked the car.')
      await m.board(car, 'Get in the sports car')
      if (!g.combat.ammo.smg.owned) g.combat.give('smg', 180)
      const rw = g.world.h.airport.runway
      const a = rw[0]
      const b = rw[rw.length - 1]
      const h = Math.atan2(b[0] - a[0], b[1] - a[1])
      const plane = m.vehicle('plane', a[0], a[1], h, { color: 0xffffff })
      const boss = m.actor('villain', a[0], a[1] + 4, 0)
      m.seat(boss, plane, 0)
      m.timer(230)
      g.sound.tension(2)
      const tails = [0, 1].map(i => m.vehicle('fortuner', 16100 + i * 12, -4660, 1.4))
      await m.goTo(18600, -5080, {
        radius: 40,
        text: 'Race down the highway to Dabok',
        label: 'Airport road'
      })
      const stop = tails.map(t => {
        const d = m.chase(
          t,
          () => car.position,
          () => 20
        )
        d.nerve = 0.8
        return m.track(t, 'enemy', 'Rocky’s men')
      })
      const r0 = { x: a[0] + (b[0] - a[0]) * 0.16, z: a[1] + (b[1] - a[1]) * 0.16 }
      await m.goTo(r0.x, r0.z, { radius: 45, text: 'Break through to the runway', label: 'Runway' })
      m.timer(null)
      for (const s of stop) s()
      await m.say('Meera', 'There! He is rolling!')
      const mark = m.track(plane, 'enemy', 'Rocky’s plane')
      plane.mode = 'driven'
      plane.engineOn = true
      let roll = 0
      m.always(dt => {
        if (plane.wrecked || plane.health < 0.45) {
          plane.input.throttle = 0
          return
        }
        roll += dt
        // He taxis slowly at first, then opens the throttle.
        plane.input.throttle = roll < 9 ? 0.25 : 1
        plane.input.pitch = roll > 26 ? 0.6 : 0
        const want = Math.atan2(b[0] - plane.position.x, b[1] - plane.position.z)
        plane.input.yaw = THREE.MathUtils.clamp(
          -Math.atan2(Math.sin(want - plane.heading), Math.cos(want - plane.heading)) * 3,
          -1,
          1
        )
      })
      m.failIf(
        () => plane.position.y > g.ground.at(plane.position.x, plane.position.z) + 45,
        'Rocky got away.'
      )
      m.objective('Ram or shoot the plane before it takes off')
      await m.until(() => plane.wrecked || plane.health < 0.45)
      mark()
      m.objective('')
      g.sound.tension(0)
      m.unseat(boss)
      boss.person.play('handsUp', { loop: true })
      await m.goTo(boss.pos.x, boss.pos.z, {
        radius: 6,
        text: 'Get Rocky',
        label: 'Rocky',
        kind: 'enemy'
      })
      await m.say('Rocky Singhal', 'Do you know what this shore is worth?', boss)
      await m.say('Veer', 'Yes. That’s why it isn’t for sale.')
      g.sound.play('cheer', { at: boss.pos })
    }
  },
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
    after: ['dabok'],
    run: async m => {
      const { g } = m
      const rw = g.world.h.airport.runway
      const a = rw[0]
      const b = rw[rw.length - 1]
      const h = Math.atan2(b[0] - a[0], b[1] - a[1])
      const plane = m.vehicle('plane', a[0] + (b[0] - a[0]) * 0.05, a[1] + (b[1] - a[1]) * 0.05, h)
      const veer = m.actor('veer', 20908, -4562, -1)
      m.failIf(() => plane.wrecked, 'The plane went down.')
      await m.say('Veer', 'You have flown before?', veer)
      await m.say('Meera', 'I have watched a lot of videos.')
      m.seat(veer, plane, 1)
      await m.board(plane, 'Get in the trainer')
      m.objective('Hold {W} to speed up, then {Shift} to climb')
      await m.until(() => plane.position.y > g.ground.at(plane.position.x, plane.position.z) + 60)
      const over: [string, number, number, string][] = [
        ['Udai Sagar', 11600, 1700, 'Udai Sagar. My grandfather swore it had crocodiles.'],
        ['the railway bend', 3000, 500, 'From here the whole city looks like spilled sugar.'],
        ['City Palace', -120, 60, 'There it is. Every window of it.'],
        ['Fateh Sagar', -1130, -2440, 'I sold corn on that wall when I was nine.'],
        ['the Monsoon Palace', -4461, -1866, 'And the last light always lands here first.']
      ]
      let i = 0
      for (const [name, x, z, line] of over) {
        m.counter('Landmarks', i++, over.length)
        await m.goTo(x, z, { radius: 260, text: `Fly over ${name}`, label: name })
        g.sound.play('pickup')
        void m.say(i % 2 ? 'Veer' : 'Meera', line).catch(() => {})
      }
      m.counter('', 0, 0)
      m.objective('Land anywhere you like, or keep flying')
      await m.wait(8)
      await m.say('Meera', 'Where to now?')
      await m.say('Veer', 'Wherever the lake is. So, home.')
      m.keepVehicle(plane)
    }
  }
]
