/**
 * Plays the game by hand: one browser stays open, each call sends real keys and mouse moves for a moment and
 * hands back a contact sheet of what the screen showed meanwhile. Look at the sheet, then decide the next call.
 *
 * Open the game, for at most T seconds of graphics card time:
 *   T=600 BASE=http://localhost:PORT bash $M/claude-scratchpad/team/gpu.sh bun tools/hand.mjs open
 * Play, from a second shell:
 *   bun tools/hand.mjs "down w; mouse 300 0; wait 900; up w; press e"
 *
 * Steps run one after another, split by `;`:
 *   hold w+shift 900   keys down, wait, keys up        press f [ms]     a tap
 *   down w / up w      keys that stay down             wait 500
 *   mouse 300 -40      turns the camera, in pixels     click [right] [ms]   mouse button in play
 *   at 200 480         clicks a menu at that point     wheel 1
 * Keys left down are released at the end. Time stands still between two calls, as it would not for a person who
 * thinks this slowly. The save lives in the browser's profile, so **Continue** carries on after the browser closes.
 * ASK='game.camera.yaw' prints a value after the steps, for finding the cause of something you saw.
 * Sheets go to claude-scratchpad/shots/hand/NNN.jpg: seven small frames and the last one large. NAME=x names the sheet.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import puppeteer from 'puppeteer-core'

const root = path.resolve(import.meta.dirname, '..')
const dir = path.join(root, 'claude-scratchpad/hand')
const out = path.join(root, 'claude-scratchpad/shots/hand')
const W = 1600
const H = 900
const sleep = ms => new Promise(r => setTimeout(r, ms))

/** Runs in the page before the game. Stops time between two calls and stands in for the mouse lock headless browsers refuse. */
const shim = () => {
  const raf = window.requestAnimationFrame.bind(window)
  const real = performance.now.bind(performance)
  let skew = 0
  let since = 0
  const waiting = []
  window.hand = {
    stop() {
      since ||= real()
    },
    go() {
      if (!since) return
      skew -= real() - since
      since = 0
      for (const f of waiting.splice(0)) raf(t => f(t + skew))
    }
  }
  performance.now = () => (since || real()) + skew
  window.requestAnimationFrame = f => (since ? waiting.push(f) : raf(t => f(t + skew)))
  // The longest gaps between two pictures since the last call, so a game that stutters shows in numbers too.
  let last = 0
  const gaps = []
  window.hand.gaps = gaps
  const watch = t => {
    if (last && !since && t - last > 45) gaps.push(Math.round(t - last))
    last = since ? 0 : t
    raf(watch)
  }
  raf(watch)
  let locked = null
  Object.defineProperty(document, 'pointerLockElement', { get: () => locked })
  const lock = e => {
    if (locked === e) return
    locked = e
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  Element.prototype.requestPointerLock = function () {
    lock(this)
    return Promise.resolve()
  }
  document.exitPointerLock = () => lock(null)
}

const KEY = { shift: 'ShiftLeft', ctrl: 'ControlLeft', space: 'Space', esc: 'Escape', tab: 'Tab' }
const code = k =>
  KEY[k] ?? (/^[a-z]$/.test(k) ? `Key${k.toUpperCase()}` : /^\d$/.test(k) ? `Digit${k}` : k)

async function open() {
  mkdirSync(dir, { recursive: true })
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME ?? '/usr/bin/chromium',
    headless: 'new',
    userDataDir: path.join(dir, 'profile'),
    args: [
      '--no-sandbox',
      '--use-angle=gl-egl',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
      '--mute-audio'
    ],
    defaultViewport: { width: W, height: H }
  })
  const page = (await browser.pages())[0]
  await page.evaluateOnNewDocument(shim)
  await page.goto(`${process.env.BASE ?? 'http://localhost:5199'}/`)
  writeFileSync(path.join(dir, 'ws'), browser.wsEndpoint())
  console.log('open')
  const close = async () => {
    rmSync(path.join(dir, 'ws'), { force: true })
    await browser.close()
    process.exit(0)
  }
  process.on('SIGTERM', close)
  process.on('SIGINT', close)
  await new Promise(() => {})
}

async function play(text) {
  const ws = path.join(dir, 'ws')
  if (!existsSync(ws)) throw new Error('No browser is open. Run `bun tools/hand.mjs open` first.')
  const browser = await puppeteer.connect({
    browserWSEndpoint: readFileSync(ws, 'utf8'),
    defaultViewport: null
  })
  const page = (await browser.pages())[0]
  const errors = []
  page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 600)))
  page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  const steps = text
    .split(';')
    .map(s => s.trim().split(/\s+/))
    .filter(s => s[0])
  const ms = ([c, a, b]) =>
    c === 'hold' ? +b : c === 'wait' ? +a : c === 'mouse' ? 160 : c === 'press' ? +(b ?? 90) : 120
  const total = steps.reduce((t, s) => t + ms(s), 0) + 250
  const frames = []
  // Asked of the browser directly. Puppeteer's own screenshot resizes the page for a moment, and the game stutters.
  const cdp = await page.createCDPSession()
  await page.setViewport({ width: W, height: H })
  const grab = async scale => {
    const { data } = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 80,
      clip: { x: 0, y: 0, width: W, height: H, scale },
      captureBeyondViewport: false,
      optimizeForSpeed: true
    })
    frames.push(Buffer.from(data, 'base64'))
  }
  const t0 = Date.now()
  const times = []
  let on = true
  const film = (async () => {
    for (let i = 0; i < 7 && on; i++) {
      const due = (total * i) / 7
      await sleep(Math.max(0, due - (Date.now() - t0)))
      if (!on) break
      times.push(Date.now() - t0)
      await grab(0.25)
    }
  })()
  const held = new Set()
  await page.evaluate(() => {
    window.hand.gaps.length = 0
    window.hand.go()
  })
  const went = Date.now() - t0
  for (const [c, a, b] of steps) {
    const keys = (a ?? '').split('+').map(code)
    if (c === 'hold' || c === 'down')
      for (const k of keys) held.add(k) && (await page.keyboard.down(k))
    if (c === 'hold') await sleep(+b)
    if (c === 'hold' || c === 'up')
      for (const k of keys) held.delete(k) && (await page.keyboard.up(k))
    if (c === 'press') await page.keyboard.press(keys[0], { delay: +(b ?? 90) })
    if (c === 'wait') await sleep(+a)
    if (c === 'wheel') await page.mouse.wheel({ deltaY: +a * 100 })
    if (c === 'at') await page.mouse.click(+a, +b, { delay: 60 })
    if (c === 'click') {
      const right = a === 'right'
      await page.mouse.move(W / 2, H / 2)
      await page.mouse.click(W / 2, H / 2, {
        button: right ? 'right' : 'left',
        delay: +((right ? b : a) ?? 80)
      })
    }
    if (c === 'mouse')
      for (let i = 0; i < 8; i++) {
        await page.evaluate(
          (x, y) =>
            window.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y })),
          +a / 8,
          +(b ?? 0) / 8
        )
        await sleep(20)
      }
  }
  for (const k of held) await page.keyboard.up(k)
  // A game that stood still for a moment shows here: the steps took longer than they ask for.
  console.log(`started after ${went} ms, steps took ${Date.now() - t0 - went} of ${total - 250} ms`)
  await sleep(250)
  on = false
  await film
  times.push(Date.now() - t0)
  await grab(0.75)
  const gaps = await page.evaluate(() => {
    window.hand.stop()
    return window.hand.gaps
  })
  // For finding a cause after you saw a fault. Never for deciding what to press.
  if (process.env.ASK) console.log(await page.evaluate(process.env.ASK))
  if (gaps.length) console.log(`pictures that took over 45 ms: ${gaps.join(' ')}`)
  mkdirSync(out, { recursive: true })
  const n = readdirSync(out).filter(f => /^\d{3}/.test(f)).length
  const name = `${String(n).padStart(3, '0')}${process.env.NAME ? `_${process.env.NAME}` : ''}`
  const tmp = path.join(dir, 'frames')
  mkdirSync(tmp, { recursive: true })
  for (const [i, f] of frames.entries()) writeFileSync(`${tmp}/${i}.jpg`, f)
  // Seven small frames run down the right and along the bottom. The last frame is large, so its text is readable.
  const py = `
import sys
from PIL import Image, ImageDraw
tmp, dest, text = sys.argv[1:4]
times = sys.argv[4:]
n = len(times)
sheet = Image.new('RGB', (1600, 900))
draw = ImageDraw.Draw(sheet)
cells = [(1200, 0), (1200, 225), (1200, 450), (0, 675), (400, 675), (800, 675), (1200, 675)]
for i in range(n):
    im = Image.open(f'{tmp}/{i}.jpg')
    x, y = (0, 0) if i == n - 1 else cells[i]
    sheet.paste(im if i == n - 1 else im.resize((400, 225)), (x, y))
    label = times[i] + ' ms'
    draw.rectangle((x, y, x + 7 * len(label) + 4, y + 13), fill='black')
    draw.text((x + 2, y + 1), label, fill='yellow')
draw.rectangle((0, 661, 7 * len(text) + 4, 674), fill='black')
draw.text((2, 662), text, fill='white')
sheet.save(dest, quality=82)
`
  const dest = `${out}/${name}.jpg`
  const r = spawnSync('python3', ['-c', py, tmp, dest, text.slice(0, 160), ...times.map(String)], {
    encoding: 'utf8'
  })
  if (r.status) console.log(r.stderr)
  for (const e of new Set(errors)) console.log('[error]', e)
  console.log(dest)
  await browser.disconnect()
}

if (process.argv[2] === 'open') await open()
else await play(process.argv.slice(2).join(' '))
