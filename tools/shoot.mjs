/**
 * Drives the game in headless Chromium on the real GPU.
 *
 * Usage: bun tools/shoot.mjs path/to/script.mjs
 * The script default-exports async ({ page, shot, sleep, base }) => {}. shot('name') saves claude-scratchpad/shots/name.jpg.
 * Set W and H for the window size, and BASE for the dev server address.
 */
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import puppeteer from 'puppeteer-core'

const root = path.resolve(import.meta.dirname, '..')
const out = path.join(root, 'claude-scratchpad/shots')
mkdirSync(out, { recursive: true })
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/chromium',
  headless: 'new',
  args: [
    '--no-sandbox',
    '--use-angle=gl-egl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio'
  ],
  defaultViewport: { width: Number(process.env.W ?? 1600), height: Number(process.env.H ?? 900) },
  protocolTimeout: 300_000
})
const page = await browser.newPage()
const seen = new Set()
page.on('console', m => {
  const t = `[${m.type()}] ${m.text()}`.slice(0, 1500)
  if (seen.has(t) || (!process.env.LOG && !['error', 'warn'].includes(m.type()))) return
  seen.add(t)
  console.log(t)
})
page.on('pageerror', e => {
  const t = `[pageerror] ${String(e.stack ?? e).slice(0, 1500)}`
  if (!seen.has(t)) console.log(t)
  seen.add(t)
})
const sleep = ms => new Promise(r => setTimeout(r, ms))
const shot = async name => {
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88 })
  console.log('saved', `claude-scratchpad/shots/${name}.jpg`)
}
try {
  const script = await import(pathToFileURL(path.resolve(process.argv[2])))
  await script.default({
    page,
    shot,
    sleep,
    base: process.env.BASE ?? 'http://localhost:5199',
    browser
  })
} catch (e) {
  console.error('The script failed.', e)
  process.exitCode = 1
} finally {
  await browser.close()
}
