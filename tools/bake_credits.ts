/**
 * Copies every credit from assets-src/README.md into the game's Credits page.
 *
 * Usage: bun tools/bake_credits.ts
 * Run it after you add a third-party asset to the README tables.
 */
const text = await Bun.file('assets-src/README.md').text()
const plain = (s: string) =>
  s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`/g, '')
    .trim()

const rows = [
  ['OpenStreetMap contributors', 'Roads, lakes, places, and buildings', 'ODbL'],
  ['Google Open Buildings', 'Building outlines and heights', 'CC BY 4.0'],
  [
    'EOX Sentinel-2 cloudless 2016, contains modified Copernicus Sentinel data 2016',
    'Ground colour',
    'CC BY 4.0'
  ],
  ['AWS Terrain Tiles, SRTM', 'Hills and elevation', 'Public domain'],
  ['Poly Haven', 'Ground, walls, trees, and skies', 'CC0'],
  ['Microsoft Rocketbox', 'Character models and motion', 'MIT'],
  ['Ian Mason, Sebastian Starke, and Taku Komura, 100STYLE', 'Walks with character', 'CC BY 4.0'],
  ['Quaternius', 'Combat, jumping, throwing, getting up, driving, and swimming motion', 'CC0'],
  [
    'Carnegie Mellon University Graphics Lab, mocap.cs.cmu.edu',
    'Motion capture',
    'Free for all uses'
  ],
  ['Freesound, Versilian Studios, and Karoryfer Samples', 'Instruments and recordings', 'CC0'],
  ['ElevenLabs', 'Generated voices', 'ElevenLabs terms'],
  ['Ek Type', 'Anek Devanagari typeface', 'SIL OFL'],
  ['Jonny Pinhorn', 'Shrikhand typeface', 'SIL OFL'],
  ['Indian Type Foundry', 'Rozha One typeface', 'SIL OFL']
]
// Asset tables end with the author and the licence. The work is the linked column before them.
for (const line of text.split('\n')) {
  const cells = line.split('|').slice(1, -1).map(plain)
  if (cells.length < 4 || !/^(CC|Public|MIT)/.test(cells[cells.length - 1])) continue
  const [work, name, licence] = cells.slice(-3)
  rows.push([name, work, licence])
}
const credits = rows.map(([name, work, licence]) => ({ name, work, licence }))
await Bun.write('src/ui/credits.json', `${JSON.stringify(credits, null, 2)}\n`)
console.log(`Wrote ${credits.length} credits.`)

export {}
