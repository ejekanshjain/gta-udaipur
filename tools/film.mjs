/**
 * Films the hero close up from the side in true slow motion, on the slope where a new game starts, with real keys.
 *
 * Usage: MOVES=runup,jstand bun tools/shoot.mjs tools/film.mjs
 * Each move becomes one row of claude-scratchpad/shots/film.jpg, one frame per STEP ms of game time (60 by default).
 * VIEW=back films from the player's side instead, and N sets the frames in a row (14 by default). Add a move at the end
 * of this file. Without MOVES it films them all.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'

mkdirSync('claude-scratchpad/shots/film', { recursive: true })

export default async ({ page, sleep, base }) => {
  await page.goto(base + '/')
  await page.waitForFunction('window.game', { timeout: 60000 })
  await page.mouse.click(700, 400)
  await page.evaluate(() => game.command({ do: 'start', fresh: true }))
  await page.waitForFunction(() => game.input.active, { timeout: 60000 })
  await sleep(800)
  await page.evaluate(back => {
    window.BACK = back
    const g = game
    g.crowd.enabled = false
    for (const n of [...g.crowd.all]) if (!n.keep) n.pos.x += 400
    g.traffic.clear()
    window.SLOW = 1
    Object.defineProperty(g, 'slow', { get: () => window.SLOW, set() {} })
    const c = g.camera,
      up = c.update.bind(c)
    window.SIDE = null
    g.animals.group.visible = false
    c.update = (...a) => {
      up(...a)
      if (!SIDE) return
      const p = g.player.person.root.position,
        v = g.view.camera
      v.position.set(p.x + Math.sin(SIDE) * 3.4, p.y + 1.15, p.z + Math.cos(SIDE) * 3.4)
      v.lookAt(p.x, p.y + 0.95, p.z)
      if (v.fov !== 40) {
        v.fov = 40
        v.updateProjectionMatrix()
      }
    }
  }, process.env.VIEW === 'back')
  const up = await page.evaluate(() => {
    const g = game,
      p = g.player.pos
    let b = [0, -9]
    for (let a = 0; a < 6.28; a += 0.1) {
      let ok = true
      for (let d = 1; d < 16; d++)
        if (
          g.solidAt(
            p.x + Math.sin(a) * d,
            p.z + Math.cos(a) * d,
            g.surface(p.x + Math.sin(a) * d, p.z + Math.cos(a) * d)
          )
        )
          ok = false
      const r = g.ground.at(p.x + Math.sin(a) * 15, p.z + Math.cos(a) * 15) - p.y
      if (ok && r > b[1]) b = [a, r]
    }
    return b[0]
  })
  const home = await page.evaluate(() => [game.player.pos.x, game.player.pos.z]),
    top = [home[0] + Math.sin(up) * 13, home[1] + Math.cos(up) * 13],
    k = page.keyboard,
    step = Number(process.env.STEP ?? 60),
    n = Number(process.env.N ?? 14)
  const film = async (name, from, h, keys, lead, jump) => {
    await page.evaluate(
      ({ from, h }) => {
        SLOW = 1
        SIDE = null
        game.player.place(from[0], from[1], h)
        game.camera.yaw = h
        game.player.person.stop()
      },
      { from, h }
    )
    await sleep(350)
    for (const x of keys) await k.down(x)
    await sleep(lead)
    await page.evaluate(h => {
      SIDE = h + (BACK ? Math.PI * 0.86 : Math.PI / 2)
      SLOW = 0.12
    }, h)
    if (jump) await k.press('Space', { delay: 150 })
    let t = await page.evaluate(() => game.time),
      i = 0
    while (i < n) {
      await page.screenshot({
        path: `claude-scratchpad/shots/film/${name}-${String(i).padStart(2, '0')}.jpg`,
        type: 'jpeg',
        quality: 78
      })
      i++
      t += step / 1000
      await page
        .waitForFunction(t => game.time >= t, { polling: 'raf', timeout: 8000 }, t)
        .catch(() => {})
    }
    for (const x of keys) await k.up(x)
    await page.evaluate(() => {
      SLOW = 1
    })
    await sleep(200)
  }
  const all = {
    walkup: [home, up, ['w'], 900],
    walkdn: [top, up + Math.PI, ['w'], 900],
    runup: [home, up, ['Shift', 'w'], 1300],
    rundn: [top, up + Math.PI, ['Shift', 'w'], 1300],
    jstand: [home, up, [], 200, 1],
    jwalk: [home, up, ['w'], 700, 1],
    jrunup: [home, up, ['Shift', 'w'], 1000, 1],
    jrundn: [top, up + Math.PI, ['Shift', 'w'], 1000, 1]
  }
  const names = (process.env.MOVES ?? Object.keys(all).join(',')).split(',')
  for (const m of names) await film(m, ...all[m])
  const dir = 'claude-scratchpad/shots/film'
  const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a])
  for (const m of names)
    ff(
      '-pattern_type',
      'glob',
      '-i',
      `${dir}/${m}-*.jpg`,
      '-vf',
      `crop=ih*0.62:ih,scale=184:-1,drawtext=text='${m}':x=4:y=4:fontcolor=yellow:fontsize=16,tile=${n}x1`,
      '-frames:v',
      '1',
      `${dir}/${m}.png`
    )
  ff(
    ...names.flatMap(m => ['-i', `${dir}/${m}.png`]),
    '-filter_complex',
    names.length > 1 ? `vstack=${names.length}` : 'null',
    'claude-scratchpad/shots/film.jpg'
  )
}
