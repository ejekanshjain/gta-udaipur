/**
 * Photographs well-known places from the viewpoints in assets-src/places.json, to compare with real photos.
 *
 * Usage: bun tools/shoot.mjs tools/shoot_places.mjs
 * PLACES picks some by name, separated by commas. PREFIX names the files, and QUALITY sets the graphics preset.
 */
import { readFileSync } from 'node:fs'

const all = JSON.parse(readFileSync(new URL('../assets-src/places.json', import.meta.url), 'utf8'))
const only = process.env.PLACES?.split(',')
const prefix = process.env.PREFIX ?? 'place'

export default async ({ page, shot, sleep, base }) => {
  await page.evaluateOnNewDocument(
    q => localStorage.setItem('gta-udaipur-settings', JSON.stringify({ quality: q })),
    process.env.QUALITY ?? 'high'
  )
  await page.goto(`${base}/`)
  await page.waitForFunction('window.game', { timeout: 200_000 })
  await sleep(1500)
  await page.evaluate(() => window.game.command({ do: 'start', fresh: true }))
  await sleep(1500)
  await page.evaluate(() => {
    const g = window.game
    g.measure = () => {}
    const follow = g.camera.update.bind(g.camera)
    /** Heights count from the lake surface over water and from the ground elsewhere. */
    const top = (x, z) =>
      g.world.shoreAt(x, z) < 1
        ? Math.max(g.ground.at(x, z), g.world.waterLevel(x, z))
        : g.ground.at(x, z)
    g.camera.update = (...a) => {
      follow(...a)
      const v = window.placeView
      if (!v) return
      const c = g.view.camera
      c.position.set(v.from[0], top(v.from[0], v.from[1]) + v.from[2], v.from[1])
      c.lookAt(v.to[0], top(v.to[0], v.to[1]) + v.to[2], v.to[1])
      const fov = v.fov ?? 60
      if (c.fov !== fov) {
        c.fov = fov
        c.updateProjectionMatrix()
      }
      c.updateMatrixWorld()
    }
    document.querySelector('#root').style.opacity = 0
  })
  for (const [name, v] of Object.entries(all)) {
    if (only && !only.includes(name)) continue
    await page.evaluate(async v => {
      const g = window.game
      window.placeView = null
      // The hero waits behind the camera, out of the picture.
      const d = Math.hypot(v.to[0] - v.from[0], v.to[1] - v.from[1])
      const back = k => v.from[k] - ((v.to[k] - v.from[k]) / d) * 9
      await g.travel(back(0), back(1), 0)
      g.view.sky.hour = v.hour
      window.placeView = v
    }, v)
    await sleep(2500)
    await shot(`${prefix}_${name}`)
  }
}
