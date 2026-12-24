/**
 * One play session at normal speed, through real key and mouse events, with the save carried from one session to the next.
 *
 * Usage: PLAN=path/to/plan.mjs S=name bun tools/shoot.mjs tools/play/session.mjs
 * A plan default-exports async ({ page, run, snap, log, sleep, tap, say }) => {}. run(f, ...args) calls f in the page, where
 * P is the test driver from pilot.ts, g the game, and store what the screen shows.
 * SAVE=file   the save to continue, claude-scratchpad/play/save.json by default. FRESH=1 starts a new game. KEEP=0 leaves it as it was.
 * EVERY=ms    time between two pictures, 2500 by default. 0 takes only those the plan asks for.
 * Pictures go to claude-scratchpad/play/<S>/ and are laid out on sheets by tools/play/sheet.py.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const { env } = process
const root = path.resolve('claude-scratchpad/play')

export default async ({ page, sleep, base }) => {
  const dir = `${root}/${env.S ?? 'session'}`
  // Only this tool writes here. Pictures of the last run by this name would mix with the new ones.
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  const file = env.SAVE ?? `${root}/save.json`
  const kept = env.FRESH || !existsSync(file) ? {} : JSON.parse(readFileSync(file, 'utf8'))
  await page.evaluateOnNewDocument(readFileSync('tools/play/clock.js', 'utf8'))
  await page.evaluateOnNewDocument(s => {
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v)
  }, kept)
  const t0 = Date.now()
  const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}]`, ...a)
  let n = 0
  let busy = false
  const snap = async (tag = '') => {
    if (busy) return
    busy = true
    const name = `${String(n++).padStart(3, '0')}_${((Date.now() - t0) / 1000).toFixed(1)}${tag && `_${tag}`}`
    try {
      await page.screenshot({ path: `${dir}/${name}.jpg`, type: 'jpeg', quality: 74 })
    } finally {
      busy = false
    }
  }
  await page.goto(`${base}/`)
  await page.waitForFunction('window.game', { timeout: 90000 })
  await page.evaluate(async fresh => {
    window.P = await import('/tools/play/pilot.ts')
    await import('/tools/play/missions.ts')
    window.g = window.game
    window.store = window.P.store
    window.P.auto.on = false
    window.g.command({ do: 'start', fresh })
    while (window.store.state.screen !== 'play') await new Promise(r => setTimeout(r, 50))
    window.P.start(0)
  }, !kept['gta-udaipur-save'])
  log('in game')
  let on = true
  const every = Number(env.EVERY ?? 2500)
  const film = (async () => {
    while (on && every) {
      await snap()
      await sleep(every)
    }
  })()
  let last = ''
  const read = (async () => {
    while (on) {
      const s = await page
        .evaluate(() => ({ text: document.body.innerText, log: window.P.report.log.splice(0) }))
        .catch(() => null)
      for (const l of s?.log ?? []) log(l)
      const text = s?.text.replace(/\n+/g, ' | ').slice(0, 700) ?? last
      // The clock and the speed change all the time.
      const still = text.replace(/\d+/g, '#')
      if (still !== last) log('SCREEN', text)
      last = still
      await sleep(400)
    }
  })()
  const run = (f, ...a) => page.evaluate(f, ...a)
  try {
    const plan = await import(pathToFileURL(path.resolve(env.PLAN)))
    await plan.default({
      page,
      run,
      snap,
      log,
      sleep,
      tap: (code, hold = 80) =>
        run(
          async (c, h) => {
            window.P.key(c, true)
            await new Promise(r => setTimeout(r, h))
            window.P.key(c, false)
          },
          code,
          hold
        )
    })
  } catch (e) {
    log('The plan failed.', e)
  }
  await snap('end').catch(() => {})
  on = false
  await Promise.all([film, read])
  if (env.KEEP !== '0') {
    const save = await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'))
      return Object.fromEntries(Object.entries(localStorage))
    })
    writeFileSync(file, JSON.stringify(save))
  }
  log('pictures', n)
}
