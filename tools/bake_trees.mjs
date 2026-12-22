/**
 * Bakes scanned trees into assets-src/trees: leaf cards and simplified trunks.
 *
 * First run python3 -I tools/fetch_trees.py, and keep a dev server open on port 5199.
 * Then run bun tools/shoot.mjs tools/bake_trees.mjs, and python3 -I tools/pack_trees.py to publish.
 */
import { mkdirSync, writeFileSync } from 'node:fs'

const TREES = [
  ['tree_small_02', { cards: 52, radius: 0.3, trunk: 900, boughs: 1300 }],
  ['jacaranda_tree', { cards: 78, radius: 0.22, trunk: 900, boughs: 1300 }],
  ['island_tree_01', { cards: 60, radius: 0.28, trunk: 900, boughs: 1300 }],
  ['island_tree_02', { cards: 50, radius: 0.3, trunk: 900, boughs: 1300 }],
  ['searsia_lucida', { cards: 16, radius: 0.42, trunk: 90, boughs: 90, range: [1.2, 9] }]
]

export default async ({ page, base }) => {
  mkdirSync('assets-src/trees', { recursive: true })
  const list = []
  for (const [name, o] of TREES) {
    await page.goto(`${base}/tools/bake_trees.html`)
    await page.waitForFunction('window.ready')
    const r = await page.evaluate((n, q) => window.bake(n, q), name, o)
    for (const [k, v] of [...r.sprites.map((s, i) => [`${name}_s${i}`, s]), [`${name}_k`, r.bark]])
      writeFileSync(`assets-src/trees/${k}.png`, Buffer.from(v.split(',')[1], 'base64'))
    const { sprites, bark, ...rest } = r
    list.push(rest)
    console.log(
      name,
      'height',
      r.height.toFixed(1),
      'cards',
      r.centres.length,
      'wood',
      r.solids.map(s => `${s.kind} ${s.index.length / 3}`).join(', ')
    )
  }
  writeFileSync('assets-src/trees/trees.json', JSON.stringify(list))
}
