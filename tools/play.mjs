/**
 * Plays missions by itself, through real key and mouse events, several times faster than a person.
 *
 * Usage: MISSION=lathi bun tools/shoot.mjs tools/play.mjs
 * MISSION   id of the mission. AFTER lists finished ones, and defaults to all others.
 * REAL      seconds to play before it stops, 60 by default. The checkpoint is kept in claude-scratchpad/runs/.
 * FROM=1    carries on from the kept checkpoint. HACK runs a script file in the page first, to break things on purpose.
 * TRACE=n   logs where the driver is every n seconds.
 * SHOTS=n   takes a picture every n seconds. BUDGET is milliseconds of game steps for each picture drawn, 0 for real time.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const id = process.env.MISSION ?? 'khamma'
const dir = 'claude-scratchpad/runs'
const kept = `${dir}/${id}.json`

export default async ({ page, shot, sleep, base }) => {
  mkdirSync(dir, { recursive: true })
  await page.setViewport({
    width: Number(process.env.W ?? 800),
    height: Number(process.env.H ?? 450)
  })
  await page.evaluateOnNewDocument(readFileSync('tools/play/clock.js', 'utf8'))
  await page.goto(`${base}/`)
  await page.waitForFunction('window.game', { timeout: 60000 })
  const from = process.env.FROM && existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : null
  const extra = process.env.HACK ? readFileSync(process.env.HACK, 'utf8') : ''
  await page.evaluate(
    async (id, after, from, extra, budget, trace) => {
      const P = (window.P = await import('/tools/play/pilot.ts'))
      await import('/tools/play/missions.ts')
      const { STORY } = await import('/src/game/missions/story.ts')
      const { game: g, store } = P
      g.command({ do: 'settings', settings: { ...g.settings, quality: 'low' } })
      g.command({ do: 'start', fresh: true })
      while (store.state.screen !== 'play') await new Promise(r => setTimeout(r, 50))
      const def = STORY.find(m => m.id === id)
      const done = after ? after.split(',') : STORY.map(m => m.id).filter(m => m !== id)
      g.missions.restore(done, [])
      if (from?.choices) for (const [k, v] of from.choices) g.missions.choices.set(k, v)
      if (extra)
        await new (Object.getPrototypeOf(async () => {}).constructor)('P', 'g', 'store', extra)(
          P,
          g,
          store
        )
      g.combat.give('pistol', 60)
      if (from?.mark?.parts) void g.missions.start(def, from.mark)
      else {
        await g.travel(def.x + 1, def.z + 1, 0)
        g.resume()
        void g.missions.start(def)
      }
      P.trace.every = trace
      P.start(budget)
    },
    id,
    process.env.AFTER ?? '',
    from,
    extra,
    Number(process.env.BUDGET ?? 90),
    Number(process.env.TRACE ?? 0)
  )
  const end = Date.now() + Number(process.env.REAL ?? 60) * 1000
  const every = Number(process.env.SHOTS ?? 0)
  let next = 0
  let n = 0
  let s
  for (;;) {
    await sleep(400)
    s = await page.evaluate(() => P.state())
    for (const l of s.log) console.log(l)
    if (s.snap && !every) {
      await page.evaluate(() => {
        P.report.snap = false
      })
      await shot(`${process.env.LABEL ?? id}-stuck${n++ % 6}`)
    }
    if (every && Date.now() > next) {
      next = Date.now() + every * 1000
      await shot(`${process.env.LABEL ?? id}-${String(n++).padStart(2, '0')}`)
    }
    if (s.mark?.parts)
      writeFileSync(
        kept,
        JSON.stringify({
          mark: s.mark,
          choices: await page.evaluate(() => [...game.missions.choices])
        })
      )
    if (['passed', 'failed', 'wasted', 'busted'].includes(s.screen) || Date.now() > end) break
  }
  console.log(
    `END ${id}: ${s.screen} after ${s.time.toFixed(0)} s of play. ${JSON.stringify(s.mission)}`
  )
  if (process.env.LAST) await shot(`${process.env.LABEL ?? id}-end`)
}
