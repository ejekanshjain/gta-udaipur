/**
 * Plays missions by itself, through real key and mouse events, several times faster than a person.
 *
 * Usage: MISSION=lathi,pichola bun tools/shoot.mjs tools/play.mjs
 * MISSION   ids of the missions, played one after another.
 * REAL      seconds to play in all, 70 by default. EACH is the most for one mission.
 * RETRY=n   after a failure, tries again from the checkpoint this many times.
 * FROM=1    carries on from the checkpoint that the last run kept in claude-scratchpad/runs/.
 * HACK      a script file that runs in the page before each mission, to break things on purpose.
 * KEYS=1    drives with the keyboard. Otherwise vehicles are driven with a controller.
 * TRACE=n   logs where the driver is every n seconds.
 * SHOTS=n   takes a picture every n seconds. BUDGET is milliseconds of game steps for each picture drawn, 0 for real time.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { env } = process
const ids = (env.MISSION ?? 'khamma').split(',')
const dir = 'claude-scratchpad/runs'
const OVER = ['passed', 'failed', 'wasted', 'busted']

export default async ({ page, shot, sleep, base }) => {
  mkdirSync(dir, { recursive: true })
  await page.setViewport({ width: Number(env.W ?? 800), height: Number(env.H ?? 450) })
  await page.evaluateOnNewDocument(readFileSync('tools/play/clock.js', 'utf8'))
  await page.goto(`${base}/`)
  await page.waitForFunction('window.game', { timeout: 60000 })
  await page.evaluate(
    async (trace, keys) => {
      const P = await import('/tools/play/pilot.ts')
      window.P = P
      await import('/tools/play/missions.ts')
      const { store } = P
      const g = window.game
      g.command({ do: 'settings', settings: { ...g.settings, quality: 'low' } })
      g.command({ do: 'start', fresh: true })
      while (store.state.screen !== 'play') await new Promise(r => setTimeout(r, 50))
      P.trace.every = trace
      P.pad.analog = !keys
    },
    Number(env.TRACE ?? 0),
    !!env.KEYS
  )
  const end = Date.now() + Number(env.REAL ?? 70) * 1000
  for (const id of ids) {
    const until = Math.min(end, Date.now() + Number(env.EACH ?? 90) * 1000)
    if (Date.now() + 5000 > end) break
    const kept = `${dir}/${id}.json`
    const from = env.FROM && existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : null
    const hack = env.HACK ? readFileSync(env.HACK, 'utf8') : ''
    await page.evaluate((...a) => window.P.begin(...a), id, from, hack, Number(env.BUDGET ?? 90))
    let n = 0
    let next = 0
    let tries = Number(env.RETRY ?? 0)
    let s
    for (;;) {
      await sleep(400)
      s = await page.evaluate(() => window.P.state())
      for (const l of s.log) console.log(l)
      if (env.SHOTS ? Date.now() > next : s.snap) {
        next = Date.now() + Number(env.SHOTS) * 1000
        await shot(
          `${env.LABEL ?? id}-${env.SHOTS ? '' : 'stuck'}${String(n++ % 40).padStart(2, '0')}`
        )
      }
      if (s.mark?.parts) writeFileSync(kept, JSON.stringify({ mark: s.mark, choices: s.choices }))
      const over = OVER.includes(s.screen)
      if (over && s.screen !== 'passed' && tries-- > 0) {
        console.log(`     ${s.screen.toUpperCase()}: ${s.mission?.result ?? ''} Trying again.`)
        await page.evaluate(() => window.P.again())
      } else if (over || s.still > 70 || Date.now() > until) break
    }
    if (env.LAST) await shot(`${env.LABEL ?? id}-end`)
    const line = `END ${id}: ${s.screen === 'play' ? 'NOT FINISHED' : s.screen.toUpperCase()} after ${s.time.toFixed(0)} s of play, ${s.falls} falls. ${JSON.stringify(s.mission)}`
    console.log(line)
    appendFileSync(`${dir}/results.log`, `${new Date().toISOString()} ${line}\n`)
  }
}
