import * as THREE from 'three'
import type { Script } from '../../missions/script'
import { store } from '../../store'
import type { Activity, CardMove, CardPlayer } from '../types'
import { HANDS, kindOf, shuffled, strength, worth } from './cards'
import { canLeave, fence, film, solid } from './stage'

const START = 1000
const BOOT = 20
const DEALS = 7
/** Height of the drum they play on. */
const TABLE = 0.56
/** The most one bet can be. */
const LIMIT = 320

interface Seat {
  name: string
  chips: number
  cards: number[]
  seen: boolean
  packed: boolean
  /** How readily they stay in with nothing. */
  nerve: number
  said: string
  put: number
}

const FOLD = ['Bas, I am out.', 'My wife will ask. Pack.', 'These cards insult me.']
const RAISE = ['Double. Look at my face.', 'More! It is only money.', 'Chaal. A big one.']
const CALL = ['Chaal.', 'I am still here.', 'Continue, continue.']

/** Seven hands on a mat with three people who all claim to be losing. */
export const play: Activity['run'] = async (m, a) => {
  const { g } = m
  const p = g.player
  canLeave(m)
  fence(m, a.x, a.z, 5)
  const y = g.surface(a.x, a.z)
  const h = p.heading
  const [sx, sz] = [Math.sin(h), Math.cos(h)]
  const mid = new THREE.Vector3(a.x + sx * 1.15, y, a.z + sz * 1.15)
  const mat = m.prop(
    new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 0.02, 48), solid('#8d1f3a', 0.95))
  )
  mat.position.copy(mid).setY(y + 0.012)
  mat.receiveShadow = true
  // A brass drum for a table, and cane stools round it.
  const cloth = m.prop(
    new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.03, 40), solid('#1f7a5a', 0.95))
  )
  cloth.position.copy(mid).setY(y + TABLE)
  const drum = m.prop(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.36, TABLE, 24),
      new THREE.MeshStandardMaterial({ color: '#b98a3a', metalness: 0.5, roughness: 0.45 })
    )
  )
  drum.position.copy(mid).setY(y + TABLE / 2)
  drum.castShadow = true
  const cane = solid('#c99a5b', 0.85)
  const cover = solid('#c2305a', 0.9)
  const stool = (x: number, z: number) => {
    const o = m.prop(new THREE.Group())
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.42, 18), cane)
    body.position.y = 0.21
    body.castShadow = true
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.04, 18), cover)
    pad.position.y = 0.43
    o.add(body, pad)
    o.position.set(x, y, z)
  }
  cloth.receiveShadow = true
  const lamp = m.prop(
    new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.07, 0.2, 14),
      new THREE.MeshStandardMaterial({
        color: '#ffd88a',
        emissive: '#ffb347',
        emissiveIntensity: 2
      })
    )
  )
  lamp.position.set(mid.x - sz * 0.42, y + TABLE + 0.11, mid.z + sx * 0.42)
  const chips = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.026, 0.026, 0.009, 16),
    solid('#ffffff', 0.5),
    80
  )
  const M = new THREE.Matrix4()
  const TONES = ['#ffb91f', '#e8452c', '#fff3dc', '#26388c'].map(c => new THREE.Color(c))
  for (let i = 0; i < 80; i++) {
    const t = i * 2.4
    const r = 0.03 + Math.sqrt(i) * 0.024
    M.makeTranslation(
      mid.x + Math.cos(t) * r,
      y + TABLE + 0.02 + (i % 3) * 0.009,
      mid.z + Math.sin(t) * r
    )
    chips.setMatrixAt(i, M)
    chips.setColorAt(i, TONES[i % 4])
  }
  chips.count = 0
  chips.frustumCulled = false
  m.prop(chips)

  p.place(a.x, a.z, h)
  stool(a.x - sx * 0.12, a.z - sz * 0.12)
  p.frozen = true
  p.person.play('sit', { loop: true })
  const looks = ['turban_1', 'shopkeeper', 'kurta_2']
  const men = looks.map((look, i) => {
    const t = h + (i - 1) * 1.25
    const [x, z] = [mid.x + Math.sin(t) * 1.2, mid.z + Math.cos(t) * 1.2]
    stool(x + Math.sin(t) * 0.12, z + Math.cos(t) * 0.12)
    const n = m.actor(look, x, z, t + Math.PI)
    n.person.play('sit', { loop: true })
    n.person.lookAt(mid)
    return n
  })
  const shot = film(g, 44)
  shot.eye.set(a.x - sx * 1.5 - sz * 0.5, y + 1.95, a.z - sz * 1.5 + sx * 0.5)
  shot.look.set(mid.x + sx * 0.3, y + 0.62, mid.z + sz * 0.3)

  const seats: Seat[] = [
    ['You', 0.5],
    ['Thakur Sa', 0.35],
    ['Mohan Lal', 0.55],
    ['Bauji', 0.75]
  ].map(([name, nerve]) => ({
    name: name as string,
    chips: START,
    cards: [],
    seen: false,
    packed: false,
    nerve: nerve as number,
    said: '',
    put: 0
  }))
  const me = seats[0]
  let pot = 0
  let stake = BOOT
  let turn = 0
  let deal = 0
  let moves: CardMove[] = []
  let pick = 0
  let open = false
  const publish = () => {
    chips.count = Math.min(80, Math.ceil(pot / 14))
    store.set({
      play: {
        cards: {
          pot,
          deal: `${deal} of ${DEALS}`,
          players: seats.map(
            (s, i): CardPlayer => ({
              name: s.name,
              chips: s.chips,
              seen: s.seen,
              packed: s.packed,
              turn: i === turn,
              said: s.said,
              cards: (i === 0 && s.seen) || (open && !s.packed) ? s.cards : null
            })
          ),
          hand: me.seen && me.cards.length ? HANDS[kindOf(me.cards)] : '',
          moves,
          pick
        }
      }
    })
  }
  const live = () => seats.filter(s => !s.packed)
  const bet = (s: Seat, n: number) => {
    const v = Math.min(n, s.chips)
    s.chips -= v
    s.put += v
    pot += v
    g.sound.play('uiMove', { gain: 0.9, rate: 1.5 })
  }
  /** What it costs a seat to stay in. Someone who has looked pays double. */
  const price = (s: Seat) => stake * (s.seen ? 2 : 1)
  const say = (i: number, text: string) => {
    for (const s of seats) s.said = ''
    seats[i].said = text
    if (i) men[i - 1].person.play('talk', { upper: true, loop: true })
  }

  for (deal = 1; deal <= DEALS && me.chips >= BOOT; deal++) {
    const deck = shuffled(Math.random)
    pot = 0
    stake = BOOT
    open = false
    for (const s of seats) {
      // The house keeps a bankrupt neighbour in the game. It is play money.
      if (s !== me && s.chips < BOOT * 4) s.chips = 400
      s.cards = deck.splice(0, 3)
      s.seen = s.packed = false
      s.put = 0
      s.said = ''
      bet(s, BOOT)
    }
    turn = (deal - 1) % 4
    g.sound.play('whoosh', { gain: 0.35, rate: 2 })
    publish()
    await m.wait(0.9)
    let round = 0
    let shown = false
    while (live().length > 1 && !shown) {
      const s = seats[turn]
      if (!s.packed) {
        const two = live().length === 2
        if (s === me) {
          const move = await choose(two)
          if (move === 'see') {
            me.seen = true
            g.sound.play('whoosh', { gain: 0.4, rate: 2.2 })
            publish()
            continue
          }
          if (move === 'pack') {
            me.packed = true
            g.sound.play('uiBack')
          } else if (move === 'show') {
            bet(me, price(me))
            shown = true
          } else {
            if (move === 'raise') stake = Math.min(LIMIT, stake * 2)
            bet(me, price(me))
          }
        } else {
          publish()
          // Nobody waits for you once you packed.
          await m.wait((0.8 + Math.random() * 0.9) * (me.packed ? 0.3 : 1))
          if (!s.seen && (round > 1 || Math.random() < 0.4 - s.nerve * 0.3)) s.seen = true
          const k = s.seen ? strength(s.cards) : 0.5 + s.nerve * 0.1
          const heat = Math.min(0.4, stake / 700 + round * 0.02)
          const bluff = Math.random() < s.nerve * 0.12
          const i = seats.indexOf(s)
          if (s.seen && k < 0.34 + heat - s.nerve * 0.22 && !bluff) {
            s.packed = true
            say(i, FOLD[Math.floor(Math.random() * 3)])
          } else if (two && (k > 0.9 || round > 5) && Math.random() < 0.5 + round * 0.06) {
            bet(s, price(s))
            say(i, 'Show!')
            shown = true
          } else {
            const up = stake < LIMIT && Math.random() < (k > 0.75 ? 0.5 : bluff ? 0.6 : 0.08)
            if (up) stake = Math.min(LIMIT, stake * 2)
            bet(s, price(s))
            say(i, (up ? RAISE : CALL)[Math.floor(Math.random() * 3)])
          }
          publish()
          await m.wait(me.packed ? 0.15 : 0.5)
          for (const n of men) n.person.stop('talk')
        }
      }
      if (me.packed && live().length > 1 && round > 6) shown = true
      if (seats.every(q => q.packed || q.chips <= 0)) shown = true
      turn = (turn + 1) % 4
      if (turn === (deal - 1) % 4) round++
      if (round > 14) shown = true
    }
    const left = live()
    open = left.length > 1
    left.sort((q, r) => worth(r.cards) - worth(q.cards))
    const best = left[0]
    best.chips += pot
    moves = []
    turn = seats.indexOf(best)
    if (best === me) {
      g.activities.banner('You Take the Pot', `${pot} chips`, 'good')
      g.sound.play('cash')
      p.person.play('clap', { upper: true, loop: true })
    } else {
      say(seats.indexOf(best), 'Ha! Come to uncle.')
      men[seats.indexOf(best) - 1].person.play('laugh', { upper: true, loop: true })
      g.activities.banner(
        '',
        `${best.name} takes ${pot} with ${open ? HANDS[kindOf(best.cards)] : 'a straight face'}`
      )
    }
    publish()
    await m.wait(me.packed ? 1.8 : 3.2)
    p.person.stop('clap')
    for (const n of men) {
      n.person.stop('talk')
      n.person.stop('laugh')
    }
  }
  p.person.stop('sit')
  return {
    score: me.chips,
    lines: [['Won or lost', `${me.chips >= START ? '+' : '−'}${Math.abs(me.chips - START)}`]]
  }

  /** Lets you walk along the choices and take one. */
  async function choose(two: boolean) {
    const cost = price(me)
    moves = [
      ...(me.seen ? [] : [{ id: 'see', label: 'Look', cost: 0 }]),
      { id: 'call', label: me.seen ? 'Chaal' : 'Play Blind', cost: Math.min(cost, me.chips) },
      ...(stake < LIMIT && me.chips > cost * 2
        ? [{ id: 'raise', label: 'Raise', cost: cost * 2 }]
        : []),
      ...(two ? [{ id: 'show', label: 'Show', cost: Math.min(cost, me.chips) }] : []),
      { id: 'pack', label: 'Pack', cost: 0 }
    ]
    pick = me.seen ? 0 : 1
    publish()
    await step(m, () => {
      const { input } = g
      return input.moveX > 0.5 ? 1 : input.moveX < -0.5 ? -1 : 0
    })
    const move = moves[pick].id
    moves = []
    g.sound.play('uiSelect')
    publish()
    return move
  }

  async function step(s: Script, side: () => number) {
    let was = side()
    await s.until(() => {
      const now = side()
      if (now && now !== was) {
        pick = (pick + now + moves.length) % moves.length
        g.sound.play('uiMove')
        publish()
      }
      was = now
      return g.input.hit('jump') || g.input.hit('fire')
    })
  }
}
