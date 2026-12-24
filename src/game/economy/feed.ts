import type { Game } from '../game'
import { areaAt } from '../roads'
import { fields, num } from '../save'
import { type FeedPost, store } from '../store'

export type Event =
  | 'buy'
  | 'home'
  | 'raid'
  | 'saved'
  | 'chase'
  | 'escape'
  | 'arrest'
  | 'death'
  | 'robbery'
  | 'wallet'
  | 'mission'
  | 'crash'
  | 'outfit'
  | 'fast'
  | 'swim'

/** Handles are made up. {x} is what it happened to, and {area} is where you were. */
const LINES: Record<Event, readonly (readonly [who: string, face: number, text: string])[]> = {
  buy: [
    ['bada_bazar_uncle', 0, 'So {x} has a new owner. I remember when that place sold only gossip.'],
    ['mewar_money', 1, '{x} changed hands today. Price unknown, jealousy confirmed.'],
    ['bhuaji_official', 3, 'Congratulations to the new malik of {x}. When is the free tasting?']
  ],
  home: [
    ['rent_kab_doge', 1, 'Someone bought {x} in cash. Meanwhile I share a fan with four cousins.'],
    [
      'society_secretary',
      5,
      'Welcome to the new resident of {x}. Garbage on Tuesdays. No drums after ten.'
    ]
  ],
  raid: [
    ['udaipur_tonight', 6, 'BREAKING: goondas seen near {x}. Our reporter is hiding very bravely.'],
    ['chai_pe_charcha', 2, 'Loud noises at {x}. Either a fight or a wedding. Hard to tell.']
  ],
  saved: [
    ['chai_pe_charcha', 2, 'Whoever threw those men out of {x}, your next chai is on me.'],
    ['udaipur_tonight', 6, 'Peace returns to {x}. Broken: two chairs, one ego.']
  ],
  chase: [
    ['traffic_tau', 4, 'Three sirens in {area} and not one of them stuck in traffic. New record.'],
    ['pigeon_wala', 0, 'Police in {area} again. My pigeons have filed a complaint.'],
    [
      'udaipur_tonight',
      6,
      'Police chase in {area}. Residents advised to enjoy it from the balcony.'
    ]
  ],
  escape: [
    ['traffic_tau', 4, 'They lost the culprit in {area}. The lanes of this city work for no one.'],
    ['crime_chacha', 2, 'Gone like the last jalebi. Police still circling {area}.']
  ],
  arrest: [
    ['crime_chacha', 2, 'Caught in {area}! He asked if the station serves tea. It does.'],
    ['bhuaji_official', 3, 'I know that face from somewhere. Beta, does your mother know?']
  ],
  death: [
    ['hospital_ka_mama', 5, 'Same bed, same person, same story. We should print a loyalty card.'],
    [
      'dr_no_nonsense',
      6,
      'Reminder: you are not made of marble. That is the other thing we have here.'
    ]
  ],
  robbery: [
    ['bada_bazar_uncle', 0, '{x} was robbed. In MY time thieves at least said namaste first.'],
    ['udaipur_tonight', 6, 'Till emptied at {x}. The owner is fine. The calculator is missing.']
  ],
  wallet: [
    [
      'kho_gaya_yaar',
      1,
      'Lost my wallet in {area}. It has ₹40 and a photo of my scooter. Please return the photo.'
    ],
    [
      'pocket_check',
      2,
      'Hold your wallets in {area}, friends. The pigeons are not the ones taking them.'
    ]
  ],
  mission: [
    [
      'lake_side_rumours',
      6,
      'Something happened in {area} today and nobody will say what. So it was good.'
    ],
    ['chai_pe_charcha', 2, 'My cousin saw it all in {area}. My cousin also sees ghosts. Still.']
  ],
  crash: [
    ['traffic_tau', 4, 'Who parks a {x} like THAT? Upside down is not a parking style.'],
    ['mechanic_memes', 1, 'Saw that {x} in {area}. Pappu will cry, then he will send a bill.']
  ],
  outfit: [
    ['safa_and_style', 3, 'Spotted in {area}: {x}. Ten out of ten. The goat behind also approved.'],
    [
      'baraat_ready',
      6,
      'Someone is walking around {area} in {x} like it is their own wedding. Respect.'
    ]
  ],
  fast: [
    ['traffic_tau', 4, 'A {x} crossed {area} faster than my internet. Please, there are cows.'],
    ['cow_community', 0, 'We were standing there FIRST. Signed, the cows of {area}.']
  ],
  swim: [
    [
      'pichola_paddler',
      6,
      'Someone swam past my boat fully dressed and said good evening. This city.'
    ],
    ['fish_facts', 5, 'The lake is for looking, not for commuting.']
  ]
}

/** News lines when nothing is going on. */
const IDLE = [
  'Lake Pichola is full to the brim. Fish report no complaints.',
  'Municipal cow count rises to 412. One cow refused to take part.',
  'Weather today: hot. Weather tomorrow: ask again tomorrow.',
  'Longest moustache contest ends in a tie, and a small tangle.'
]
const KEEP = 24

/** The city talks about what you do: posts on the phone and the news line on television. */
export class Feed {
  posts: FeedPost[] = []
  /** The news line on television. */
  headline = IDLE[0]
  private next = 1
  private readonly last = new Map<Event, number>()
  private lastText = ''

  constructor(private readonly g: Game) {}

  /** Reports something. The same kind of event stays quiet for a while, so the city never repeats itself in a row. */
  post(event: Event, what = '') {
    const { g } = this
    const { time } = g
    if (time - (this.last.get(event) ?? -1e9) < 150) return
    this.last.set(event, time)
    const area = areaAt(g.player.pos.x, g.player.pos.z)
    const list = LINES[event].filter(l => l[2] !== this.lastText)
    const [who, face, line] = list[Math.floor(Math.random() * list.length)] ?? LINES[event][0]
    this.lastText = line
    const text = line.replaceAll('{x}', what || 'someone').replaceAll('{area}', area)
    this.headline = text
    this.posts = [
      {
        id: this.next++,
        who,
        face,
        text,
        at: Math.floor(g.view.sky.hour * 60),
        likes: 40 + Math.floor(Math.random() ** 3 * 9000),
        day: g.economy?.day ?? 0
      },
      ...this.posts.slice(0, KEEP - 1)
    ]
    store.set({ feed: this.posts })
  }

  /** A quiet day still has news. */
  newDay(day: number) {
    this.headline = IDLE[day % IDLE.length]
  }

  write() {
    return this.posts
  }

  read(data: unknown) {
    this.posts = (Array.isArray(data) ? data.slice(0, KEEP) : []).flatMap(p => {
      const { who, text, at, likes, face, day } = fields(p)
      return typeof who === 'string' && typeof text === 'string'
        ? [
            {
              id: this.next++,
              who,
              text,
              face: Math.min(6, Math.max(0, Math.floor(num(face, 0)))),
              at: num(at, 0),
              likes: num(likes, 0),
              day: num(day, 0)
            }
          ]
        : []
    })
    this.headline = this.posts[0]?.text ?? IDLE[0]
    store.set({ feed: this.posts })
  }
}
