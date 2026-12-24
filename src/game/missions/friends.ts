import type { LookId } from '../../people'
import type { Game } from '../game'
import { Companion } from './companion'
import type { MissionDef } from './script'

export type FriendId = 'kaka' | 'meera' | 'veer' | 'pappu'

interface Outing {
  place: string
  x: number
  z: number
  objective: string
  cost: number
  /** Spoken by the friend, or by the hero when it starts with a dash. */
  talk: string[]
  /** A question, two answers, what each one is worth, and the friend's reply. */
  ask: { text: string; answers: [string, string]; worth: [number, number]; reply: [string, string] }
}

const FRIENDS: Record<FriendId, { name: string; look: LookId; hello: string; outings: Outing[] }> =
  {
    kaka: {
      name: 'Kaka Bhanwar',
      look: 'retainer',
      hello: 'Ah, you remembered this old man. Come, before the good chai is gone.',
      outings: [
        {
          place: 'Dudh Talai',
          x: 165,
          z: 761,
          objective: 'Take Kaka to Dudh Talai for chai',
          cost: 40,
          talk: [
            'Your father and I sank a boat here. We told everyone it was a scientific experiment.',
            '-What did you learn?',
            'That buffaloes swim better than taxi drivers.'
          ],
          ask: {
            text: 'Kaka asks if you would ever leave Udaipur',
            answers: ['Never. Who would drive the auto?', 'For the right price'],
            worth: [22, 12],
            reply: [
              'Good. The city would be quieter, and nobody wants that.',
              'Hm. Your father said that too. He got as far as Nathdwara.'
            ]
          }
        },
        {
          place: 'Ambrai Ghat',
          x: -372,
          z: -172,
          objective: 'Take Kaka to Ambrai Ghat for the evening lamps',
          cost: 60,
          talk: [
            'Look at that palace. Four hundred years of kings, and one working toilet.',
            '-You used to work there.',
            'I carried the umbrella. When the Rana was dry, I was drenched. That is history.'
          ],
          ask: {
            text: 'Kaka offers you his old umbrella',
            answers: ['Take it, and touch his feet', 'Tell him to keep it for the monsoon'],
            worth: [24, 16],
            reply: ['Bless you. It leaks. That is also history.', 'Practical. Like your mother.']
          }
        },
        {
          place: 'Gulab Bagh',
          x: 684,
          z: 165,
          objective: 'Take Kaka for a walk in Gulab Bagh',
          cost: 30,
          talk: [
            'There were lions here once. In cages. Now there are only joggers, and they look sadder.',
            '-You could try jogging.',
            'I am seventy-one. I jog when the bill comes.'
          ],
          ask: {
            text: 'Kaka asks what you do with the money you earn',
            answers: ['Save it for the garage', 'Spend it on kachori'],
            worth: [20, 22],
            reply: ['A garage! With a roof? Big dreams.', 'An honest answer. Buy me one also.']
          }
        }
      ]
    },
    meera: {
      name: 'Meera',
      look: 'meera',
      hello: 'You are on time. Who are you, and what did you do with Veer?',
      outings: [
        {
          place: 'Fateh Sagar Pal',
          x: -531,
          z: -2341,
          objective: 'Take Meera to Fateh Sagar for roasted corn',
          cost: 60,
          talk: [
            'I restored a painting of this lake. The painter put in twice as many ducks as there were.',
            '-Maybe the ducks left.',
            'Maybe he was paid by the duck.'
          ],
          ask: {
            text: 'Meera asks what you would steal from the palace',
            answers: ['The lift. I am tired of stairs', 'Nothing. It belongs to the city'],
            worth: [18, 24],
            reply: ['We would need a bigger auto.', 'Careful, Veer. I might start to like you.']
          }
        },
        {
          place: 'Saheliyon Ki Bari',
          x: 218,
          z: -2773,
          objective: 'Take Meera to Saheliyon Ki Bari',
          cost: 40,
          talk: [
            'The fountains run on nothing but the height of the lake. No pump. Three hundred years.',
            '-My auto runs on hope. Fourteen years.',
            'And smells like it.'
          ],
          ask: {
            text: 'Meera asks you to keep a secret',
            answers: ['Not even Kaka will hear it', 'Only if it is a small one'],
            worth: [24, 14],
            reply: ['I signed my first forgery. In very small letters.', 'Then it can wait.']
          }
        },
        {
          place: 'Sukhadia Circle',
          x: 760,
          z: -2700,
          objective: 'Take Meera to Sukhadia Circle for ice cream',
          cost: 80,
          talk: [
            'Two scoops. If the police come, we finish the ice cream first.',
            '-That is how my uncle was arrested.',
            'What flavour?'
          ],
          ask: {
            text: 'Meera asks which flavour',
            answers: ['Kesar pista', 'Whatever she has'],
            worth: [22, 16],
            reply: ['A man of taste. Finally.', 'Then you get the bill as well.']
          }
        }
      ]
    },
    veer: {
      name: 'Veer',
      look: 'veer',
      hello: 'You called. Is something on fire?',
      outings: [
        {
          place: 'Gangaur Ghat',
          x: -128,
          z: -414,
          objective: 'Take Veer to Gangaur Ghat to feed the pigeons',
          cost: 20,
          talk: [
            'That pigeon has followed me since Tuesday.',
            '-Maybe it wants its fare back.',
            'It never sits in the back. It has seen me drive.'
          ],
          ask: {
            text: 'Veer asks if his driving scares you',
            answers: ['Only the turns', 'I close my eyes. It helps'],
            worth: [18, 22],
            reply: ['There are only four or five hundred turns.', 'So do I, at the crossings.']
          }
        },
        {
          place: 'Dudh Talai',
          x: 165,
          z: 761,
          objective: 'Take Veer to Dudh Talai for chai',
          cost: 40,
          talk: [
            'My father taught me gears on this slope. We ended in the pond. Twice.',
            '-And now you have a licence.',
            'I have a photo of a licence.'
          ],
          ask: {
            text: 'Veer asks what you will do when this is over',
            answers: ['Paint something of my own', 'Buy a faster boat'],
            worth: [24, 18],
            reply: ['Put an auto in it. For scale.', 'I will paint flames on it. Free.']
          }
        },
        {
          place: 'Fateh Sagar Pal',
          x: -531,
          z: -2341,
          objective: 'Take Veer to Fateh Sagar for mirchi bada',
          cost: 50,
          talk: [
            'Three mirchi bada. If I cry, it is the wind.',
            '-There is no wind.',
            'Then it is my childhood.'
          ],
          ask: {
            text: 'Veer dares you to eat a whole one',
            answers: ['Eat it and say nothing', 'Give it to the nearest cow'],
            worth: [24, 14],
            reply: ['Respect. Your ears are red.', 'Even the cow said no.']
          }
        }
      ]
    },
    pappu: {
      name: 'Pappu Mechanic',
      look: 'shirt_1',
      hello: 'Boss! I closed the garage. Well, the shutter fell down. Same thing.',
      outings: [
        {
          place: 'Celebration Mall',
          x: 1871,
          z: -3878,
          objective: 'Take Pappu to look at cars outside the mall',
          cost: 60,
          talk: [
            'See that one? Zero to a hundred in six seconds. Zero to my garage in one speed breaker.',
            '-Would you buy it?',
            'I would buy the speed breaker.'
          ],
          ask: {
            text: 'Pappu asks you to name his new tow truck',
            answers: ['Hathi', 'Last Hope'],
            worth: [22, 24],
            reply: ['Strong. Grey. Eats a lot. Perfect.', 'I will paint it on the back in pink.']
          }
        },
        {
          place: 'Udaipur City Station',
          x: 1594,
          z: 987,
          objective: 'Take Pappu to the station to watch the trains',
          cost: 40,
          talk: [
            'Four thousand horsepower, boss. And still late.',
            '-Could you fix one?',
            'Of course. Do you have a very big hammer?'
          ],
          ask: {
            text: 'Pappu asks for a job on your next adventure',
            answers: ['You are hired', 'You are safer in the garage'],
            worth: [26, 12],
            reply: ['I will bring the hammer.', 'My wife says the same. Louder.']
          }
        }
      ]
    }
  }

export const isFriend = (id: string): id is FriendId => Object.hasOwn(FRIENDS, id)

/** Time with a friend: meet them, take them somewhere, talk, and grow closer. count picks the outing. */
export function hangout(
  g: Game,
  id: FriendId,
  count: number,
  done: (worth: number) => void
): MissionDef {
  const f = FRIENDS[id]
  const o = f.outings[count % f.outings.length]
  return {
    id: `friend-${id}`,
    title: `Time With ${f.name.split(' ')[0]}`,
    giver: '',
    brief: '',
    hero: g.player.hero,
    reward: 0,
    x: g.player.pos.x,
    z: g.player.pos.z,
    after: [],
    run: async m => {
      // A quiet drive with a friend. Nobody writes tickets for a bumped mirror today.
      g.police.enabled = false
      g.traffic.share = 0.5
      const { pos } = g.player
      let at = m.kerb(pos.x + 45, pos.z + 30)
      for (const [dx, dz] of [
        [60, 0],
        [-60, 0],
        [0, 60],
        [0, -60]
      ]) {
        const k = m.kerb(pos.x + dx, pos.z + dz)
        const d = Math.hypot(k.x - pos.x, k.z - pos.z)
        if (d > 18 && d < 110) at = k
      }
      const n = m.actor(f.look, at.x, at.z, at.heading)
      m.failIf(() => !n.alive, `${f.name} was hurt. The day is over.`)
      n.person.play('wave', { loop: true })
      const pal = new Companion(m, n)
      pal.following = false
      const stop = m.track(n, 'friend', f.name)
      m.objective(`Meet ${f.name} up the street`)
      await m.until(() => {
        const d = n.pos.distanceTo(g.player.pos)
        if (d > 400) m.lose(`${f.name} got tired of waiting.`)
        return d < (g.player.inVehicle ? 9 : 3) && g.player.speed < 2.5
      })
      stop()
      n.person.stop('wave')
      m.objective('')
      await m.say(f.name, f.hello, n, 'happy')
      pal.following = true
      const apart = m.failIf(
        () => n.pos.distanceTo(g.player.pos) > 220,
        `You left ${f.name} behind.`
      )
      let told = 0
      m.always(() => {
        if (n.pos.distanceTo(g.player.pos) < 45 || m.clock < told) return
        told = m.clock + 12
        g.notify(f.name, 'Wait for me!', 'info')
      })
      const v = g.player.inVehicle ? g.player.vehicle : null
      if (v && v.spec.seats.length > 1) {
        m.objective(`Wait for ${f.name.split(' ')[0]} to get in`)
        const late = m.clock + 14
        await m.until(() => {
          // Someone who cannot reach the door gets in anyway, as long as you wait for them.
          if (m.clock > late && Math.abs(v.speed) < 1 && n.pos.distanceTo(v.position) < 12)
            pal.ride(v)
          return pal.riding || !g.player.inVehicle
        })
      }
      await m.goTo(o.x, o.z, {
        radius: 10,
        stop: true,
        text: o.objective,
        label: o.place,
        kind: 'friend'
      })
      apart()
      if (g.player.inVehicle) {
        m.objective('Get out and stretch your legs')
        await m.until(() => g.player.state === 'foot')
        m.objective('')
      }
      await m.until(() => !pal.riding && n.pos.distanceTo(g.player.pos) < 3.4)
      pal.following = false
      if (o.cost && g.money >= o.cost) g.pay(-o.cost)
      const hero = g.player.hero === 'veer' ? 'Veer' : 'Meera'
      for (const line of o.talk)
        if (line.startsWith('-')) await m.say(hero, line.slice(1), null, 'happy')
        else await m.say(f.name, line, n, 'happy')
      const pick = await m.choose('', o.ask.text, o.ask.answers)
      await m.say(f.name, o.ask.reply[pick], n, 'happy')
      n.person.play('namaste')
      g.player.health = 100
      done(o.ask.worth[pick])
      await m.wait(1.2)
    }
  }
}
