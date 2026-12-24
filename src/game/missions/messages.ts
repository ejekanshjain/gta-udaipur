/** What people write to you after each mission: who, the text, and how many seconds later. */
export interface Note {
  from: string
  text: string
  after: number
  /** Only when Munna was sent home (0) or handed to the police (1). */
  munna?: 0 | 1
}

export const NOTES: Record<string, Note[]> = {
  khamma: [
    {
      from: 'kaka',
      text: 'You brought the auto back with all three wheels. I am proud.',
      after: 70
    }
  ],
  kachori: [
    {
      from: 'kaka',
      text: 'The halwai says two kachori are missing. I told him it was the wind.',
      after: 60
    }
  ],
  lathi: [
    {
      from: 'kaka',
      text: 'The widow sent laddoos for you. I am keeping them safe. In my stomach.',
      after: 60
    },
    {
      from: 'pappu',
      text: 'Boss, a boy called Munna opened a phone cover stall next to me. He says you sent him.',
      after: 200,
      munna: 0
    },
    {
      from: 'kaka',
      text: 'That Munna got bail. He asks people what time you eat. Be careful, beta.',
      after: 200,
      munna: 1
    }
  ],
  pichola: [
    {
      from: 'veer',
      text: 'I read the ledger. It smells of fish. On page nine he owns our street.',
      after: 60
    }
  ],
  tail: [
    {
      from: 'meera',
      text: 'I printed your photo. You cut off Rocky’s head. Still, good shoes.',
      after: 60
    }
  ],
  climb: [
    { from: 'pappu', text: 'You WON? On THAT bike? Bring it here. I want to touch it.', after: 50 }
  ],
  sun: [
    {
      from: 'kaka',
      text: 'The sun is under my bed. I have not slept. It is very bright, even in the box.',
      after: 70
    }
  ],
  madri: [
    {
      from: 'pappu',
      text: 'Boss, half of Madri smells of burnt paper. The other half smells of regret.',
      after: 40
    }
  ],
  dabok: [
    {
      from: 'meera',
      text: 'Rocky asked the police for a window seat. They gave him one. With bars.',
      after: 60
    }
  ],
  recce: [
    {
      from: 'veer',
      text: 'I counted the guards again. Five. Six, if the dog is paid.',
      after: 60
    }
  ],
  tools: [
    {
      from: 'pappu',
      text: 'I never saw that vehicle. What vehicle? Nice paint, though.',
      after: 50
    }
  ],
  deeds: [
    {
      from: 'kaka',
      text: 'Forty-one doors, forty-one cups of tea. I need a toilet and a lawyer.',
      after: 80
    }
  ],
  oonth: [
    {
      from: 'kaka',
      text: 'Raju ate the groom’s garland, the menu, and one shoe. He was the best guest.',
      after: 70
    }
  ],
  tanker: [
    {
      from: 'kaka',
      text: 'Three neighbourhoods had a bath today. The buses smell much better.',
      after: 60
    }
  ],
  strike: [
    {
      from: 'pappu',
      text: 'Boss, the baby’s first word will be a horn. I painted her name on an auto. Free.',
      after: 60
    }
  ],
  gangaur: [
    {
      from: 'kaka',
      text: 'Forty years I watched those lamps from the ghat. Tonight I cried. It was the smoke.',
      after: 60
    }
  ],
  letters: [
    {
      from: 'veer',
      text: 'I looked for your initials on the elephant. I needed Kaka’s glasses. And Kaka.',
      after: 60
    }
  ],
  camel: [
    {
      from: 'kaka',
      text: 'Toofan gave back eleven rupees. I will not say how. Wash your hands.',
      after: 80
    }
  ],
  udaan: [
    {
      from: 'kaka',
      text: 'I waved from the roof. Then I waved at the wrong plane. Sorry.',
      after: 40
    }
  ]
}
