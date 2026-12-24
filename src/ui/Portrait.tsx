/** Profile portraits in the manner of Mewar court painting: large eye, flat colour, halo behind the head. */

export interface Face {
  skin: string
  cloth: string
  trim: string
  /** Backdrop colour. */
  ground: string
  hair?: string
  head: 'pagri' | 'odhni' | 'crop' | 'bun' | 'cap' | 'braid'
  /** Headwear colour. */
  wrap?: string
  moustache?: boolean
  beard?: boolean
  shades?: boolean
  jewel?: boolean
}

export const FACES = {
  veer: {
    skin: '#b9713f',
    cloth: '#2d56b0',
    trim: '#ffb91f',
    ground: '#0f8f86',
    hair: '#1d1226',
    head: 'crop',
    moustache: true
  },
  meera: {
    skin: '#c98250',
    cloth: '#e8372a',
    trim: '#ffd23f',
    ground: '#24357f',
    hair: '#1d1226',
    head: 'braid',
    jewel: true
  }
} satisfies Record<string, Face>

/** A small cast for contacts, messages, and the social feed. */
export const CAST: Face[] = [
  {
    skin: '#a9653a',
    cloth: '#fff3dc',
    trim: '#ea3a24',
    ground: '#e88a1c',
    head: 'pagri',
    wrap: '#ff2f7d',
    moustache: true
  },
  {
    skin: '#c4824f',
    cloth: '#14b8aa',
    trim: '#ffb91f',
    ground: '#c62a4c',
    hair: '#1d1226',
    head: 'crop',
    shades: true
  },
  {
    skin: '#8f5230',
    cloth: '#fff3dc',
    trim: '#26388c',
    ground: '#14907f',
    head: 'pagri',
    wrap: '#ffb91f',
    moustache: true,
    beard: true
  },
  {
    skin: '#cf9058',
    cloth: '#ff2f7d',
    trim: '#ffd23f',
    ground: '#1f3b96',
    hair: '#1d1226',
    head: 'odhni',
    wrap: '#ffa31a',
    jewel: true
  },
  {
    skin: '#a9653a',
    cloth: '#a8773c',
    trim: '#6e4318',
    ground: '#3f5fc0',
    hair: '#1d1226',
    head: 'cap',
    wrap: '#8a5a24',
    moustache: true
  },
  {
    skin: '#d39a63',
    cloth: '#7d1f45',
    trim: '#ffb91f',
    ground: '#ffb91f',
    head: 'pagri',
    wrap: '#ea3a24',
    beard: true
  },
  {
    skin: '#bd7a48',
    cloth: '#ffb91f',
    trim: '#ea3a24',
    ground: '#7d1f45',
    hair: '#1d1226',
    head: 'bun',
    jewel: true
  },
  {
    skin: '#b57442',
    cloth: '#ea3a24',
    trim: '#fff3dc',
    ground: '#e0b04a',
    hair: '#1d1226',
    head: 'crop'
  },
  {
    skin: '#c88a55',
    cloth: '#7fa552',
    trim: '#ffd23f',
    ground: '#5b2a6e',
    hair: '#1d1226',
    head: 'crop',
    beard: true
  }
]

/** Fixed faces for story characters. Anyone else gets a stable pick from the cast. */
const NAMED: Record<string, Face> = {
  Veer: FACES.veer,
  Meera: FACES.meera,
  'Kaka Bhanwar': CAST[2],
  'Station Master Joshi': CAST[0],
  kaka: CAST[2],
  meera: FACES.meera,
  veer: FACES.veer,
  pappu: CAST[1],
  doctor: CAST[3],
  Pappu: CAST[1],
  Chhotu: CAST[8],
  'Ustad Rahim': CAST[5],
  'Raftaar Rani': CAST[6],
  Bhima: CAST[0],
  Munna: CAST[7],
  Bhuaji: CAST[3],
  'Inspector Rathore': CAST[4]
}

/** The same id always gets the same face. */
export const faceOf = (id: string): Face => {
  if (NAMED[id]) return NAMED[id]
  let h = 7
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return CAST[h % CAST.length]
}

const INK = '#1a0f2b'

export function Portrait({
  face,
  className,
  flip
}: {
  face: Face
  className?: string
  flip?: boolean
}) {
  const { skin, cloth, trim, hair = INK, wrap = trim } = face
  return (
    <svg
      viewBox="0 0 200 200"
      preserveAspectRatio="xMidYMin slice"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <rect width="200" height="260" fill={face.ground} />
      <circle cx="98" cy="86" r="76" fill={trim} />
      <circle cx="98" cy="86" r="69" fill={face.ground} />
      <circle
        cx="98"
        cy="86"
        r="65"
        fill="none"
        stroke={trim}
        strokeWidth="2"
        strokeDasharray="1 6"
        strokeLinecap="round"
      />
      <g strokeLinejoin="round" strokeLinecap="round" stroke={INK} strokeWidth="2.6">
        {face.head === 'braid' && (
          <path d="M62 84C40 104 44 140 40 210H70C74 170 66 140 82 118Z" fill={hair} />
        )}
        {face.head === 'odhni' && (
          <path d="M112 26C64 14 34 52 36 112C37 150 24 176 14 262H120L92 150Z" fill={wrap} />
        )}
        {/* Shoulders, collar, and neck. */}
        <path d="M8 262C10 204 34 182 72 172L112 168C150 176 172 196 178 262Z" fill={cloth} />
        <path
          d="M76 132C78 152 76 164 68 174C84 194 106 192 116 172C110 166 110 158 112 150Z"
          fill={skin}
        />
        <path d="M66 173C82 198 108 196 118 171" fill="none" stroke={trim} strokeWidth="7" />
        <path
          d="M66 173C82 198 108 196 118 171"
          fill="none"
          strokeWidth="1.4"
          strokeDasharray="1 5"
        />
        {/* The face looks right. */}
        <path
          d="M66 72C66 46 88 32 112 36C126 39 132 50 133 62C133.500 68 135 72 138 78L152 101C154.500 105 152 109 147 109.500C143 110 142 112 143 115C147 118 147 122 143 124C146 128 144 132 139 133C138 138 140 141 139 146C137 156 126 160 114 157C98 153 84 144 76 130C68 116 66 96 66 72Z"
          fill={skin}
        />
        {face.beard && (
          <path
            d="M82 112C88 124 104 128 118 124C126 121 134 122 142 126C146 132 142 134 140 136C146 150 138 172 122 176C98 172 80 146 76 122Z"
            fill={hair}
          />
        )}
        {/* Hair. */}
        {(face.head === 'crop' || face.head === 'braid' || face.head === 'bun') && (
          <path
            d={
              face.head === 'crop'
                ? 'M130 56C136 40 128 20 104 20C70 16 52 44 56 80C58 98 64 108 74 116C74 106 78 100 84 98C82 84 92 76 98 64C108 68 122 66 130 56Z'
                : 'M130 54C130 34 112 24 92 27C62 30 50 58 54 90C56 112 64 124 78 128C82 116 82 108 84 100C88 82 104 70 130 54Z'
            }
            fill={hair}
          />
        )}
        {face.head === 'bun' && <circle cx="48" cy="82" r="21" fill={hair} />}
        {face.head === 'odhni' && (
          <path
            d="M130 50C126 30 104 22 84 30C54 42 52 88 64 122C70 142 76 156 74 176C92 160 92 138 86 116C80 88 96 62 130 50Z"
            fill={wrap}
          />
        )}
        {face.head === 'odhni' && (
          <path
            d="M129 53C97 65 83 90 89 116C94 138 92 158 77 174"
            fill="none"
            stroke={trim === wrap ? '#fff3dc' : trim}
            strokeWidth="5"
          />
        )}
        {face.head === 'pagri' && (
          <>
            <path d="M46 104C40 126 44 150 34 172C48 170 58 156 58 138L62 106Z" fill={wrap} />
            <path
              d="M136 60C146 38 128 12 96 12C58 10 36 40 44 78C48 96 58 104 68 104C80 84 104 70 136 60Z"
              fill={wrap}
            />
            <path
              d="M52 92C62 64 90 48 137 50M46 72C58 44 92 30 132 34M52 46C68 26 98 18 118 20"
              fill="none"
              stroke={trim === wrap ? INK : trim}
              strokeWidth="3.600"
            />
            <path d="M118 34C120 18 128 8 140 2C142 16 136 28 126 38Z" fill={trim} />
            <circle cx="121" cy="40" r="5.500" fill="#fff3dc" />
          </>
        )}
        {face.head === 'cap' && (
          <>
            <path d="M66 82C60 90 62 108 74 116L82 98L86 78Z" fill={hair} />
            <path
              d="M54 66C50 42 72 24 100 26C124 26 136 34 136 50L134 60C108 58 82 62 62 78Z"
              fill={wrap}
            />
            <path d="M132 50C146 50 156 56 160 64C148 66 138 64 130 60Z" fill={INK} />
            <path d="M57 72C82 54 110 50 135 54" fill="none" stroke={trim} strokeWidth="4" />
            <circle cx="116" cy="42" r="5" fill="#ffb91f" />
          </>
        )}
        {/* Ear. */}
        {face.head !== 'odhni' && (
          <path
            d="M80 92C70 88 66 98 70 106C72 114 78 118 82 114C86 110 86 96 80 92Z"
            fill={skin}
          />
        )}
        {face.jewel && face.head !== 'odhni' && (
          <path d="M78 117L70 132H86Z" fill="#ffd23f" strokeWidth="2" />
        )}
        {/* The long lotus eye. */}
        {face.shades ? (
          <>
            <path d="M104 78H137C139 92 132 101 121 101C109 101 103 92 104 78Z" fill={INK} />
            <path d="M104 81L78 92" fill="none" strokeWidth="4" />
            <path d="M112 83L120 95" stroke="#fff3dc" strokeWidth="2.500" fill="none" />
          </>
        ) : (
          <>
            <path
              d="M98 91C106 78 122 76 134 86C126 98 110 99 98 91Z"
              fill="#fff6e6"
              strokeWidth="2.800"
            />
            <circle cx="119" cy="86.500" r="6.600" fill={INK} stroke="none" />
            <circle cx="121.500" cy="84" r="1.800" fill="#fff" stroke="none" />
            <path d="M98 91C95 92 92 92 89 90" fill="none" strokeWidth="2.800" />
          </>
        )}
        <path d="M98 74C108 64 122 64 134 72" fill="none" strokeWidth="4.400" />
        <path d="M140 108C137 105 136 102 138 99" fill="none" strokeWidth="1.800" />
        {face.moustache ? (
          <path
            d="M146 113C138 108 126 112 118 118C110 124 102 122 100 112C96 124 104 134 116 131C128 128 136 122 147 120Z"
            fill={hair}
            strokeWidth="1.200"
          />
        ) : (
          <path
            d="M143.500 116C147 119 147 122 143 124C146 128 143 131 139 131.500C133 129 129 127 125 126C132 122 138 119 143.500 116Z"
            fill={face.jewel ? '#b3262f' : '#8a4a3a'}
            strokeWidth="1.400"
          />
        )}
        {face.jewel && (
          <circle cx="139" cy="112" r="6" fill="none" stroke="#ffd23f" strokeWidth="2.400" />
        )}
        {face.jewel && (
          <path d="M126 50L131 58L126 66L121 58Z" fill="#ffd23f" strokeWidth="1.800" />
        )}
      </g>
    </svg>
  )
}
