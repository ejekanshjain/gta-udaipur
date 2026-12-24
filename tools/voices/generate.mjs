/**
 * Voices missing lines in the ElevenLabs web app, one file per line id. Needs a signed-in browser and a Playwright driver that calls the default export.
 * VO is a comma list of voice types. MS is the time limit in milliseconds.
 */
import fs from 'fs'

const R = new URL('../../', import.meta.url).pathname,
  S = R + 'assets-src/voices/',
  OUT = R + 'claude-scratchpad/voices/raw/'
export default async function ({ context }) {
  const end = Date.now() + Number(process.env.MS ?? 540000)
  const read = f => JSON.parse(fs.readFileSync(S + f))
  const lines = [...read('lines.json').lines, ...read('story.json').lines],
    cast = read('casting.json')
  const page = await context.newPage(),
    bad = [],
    took = []
  await page.addInitScript(() => {
    const p = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      this.muted = true
      return p.call(this)
    }
  })
  let n = 0
  for (const v of process.env.VO.split(',')) {
    const todo = lines.filter(l => l.voice === v && !fs.existsSync(OUT + l.id + '.mp3'))
    if (!todo.length || Date.now() > end) continue
    const c = cast[v]
    let ready = false
    for (let k = 0; k < 2 && !ready; k++) {
      await page.goto(
        'https://elevenlabs.io/app/voice-library?search=' +
          encodeURIComponent(c.name.replace(/ - |[,&]/g, ' ')),
        { waitUntil: 'domcontentloaded' }
      )
      const row = page.locator(`main :text("${c.name.trim()}")`).first()
      if (
        !(await row
          .waitFor({ timeout: 15000 })
          .then(() => 1)
          .catch(() => 0))
      )
        continue
      const use = page.getByRole('button', { name: 'Use voice' })
      // The row that carries the name also carries its button.
      const cnt = await use.count()
      let i = 0
      for (; i < cnt; i++) {
        const y = (await use.nth(i).boundingBox())?.y,
          ry = (await row.boundingBox())?.y
        if (Math.abs(y - ry) < 40) break
      }
      if (i === cnt) continue
      await use.nth(i).click()
      await page.waitForURL('**/text-to-speech**', { timeout: 15000 })
      ready = true
    }
    if (!ready) {
      bad.push('no voice ' + v)
      continue
    }
    const ed = page.locator('textarea, [contenteditable=true]').first()
    await ed.waitFor({ timeout: 20000 })
    await page.waitForTimeout(2500)
    for (const l of todo) {
      if (Date.now() > end) break
      const t0 = Date.now(),
        text = l.spoken ?? l.text
      try {
        await ed.click({ timeout: 5000 })
        await page.keyboard.press('Control+A')
        await page.keyboard.insertText(text)
        const w = page.waitForResponse(
          r =>
            r.request().method() === 'POST' &&
            r.url().includes('text-to-dialogue/stream') &&
            (r.request().postData() ?? '').length > 5,
          { timeout: 25000 }
        )
        await page
          .getByRole('button', { name: /generate speech/i })
          .first()
          .click({ timeout: 8000 })
        const r = await w,
          sent = JSON.parse(r.request().postData()).inputs[0]
        if (r.status() !== 200)
          throw new Error('status ' + r.status() + ' ' + (await r.text()).slice(0, 200))
        if (sent.voice_id !== c.id) {
          bad.push(`${v} sent ${sent.voice_id}`)
          break
        }
        if (sent.text.trim() !== text.trim()) throw new Error('text differs')
        const b = await r.body()
        if (b.length < 5000) throw new Error('short ' + b.length)
        fs.writeFileSync(OUT + l.id + '.mp3', b)
        n++
        took.push(Date.now() - t0)
      } catch (e) {
        bad.push(l.id + ': ' + e.message.slice(0, 120))
        if (bad.length > 12) {
          await page.close()
          return { n, bad }
        }
      }
    }
  }
  await page.close()
  return { n, bad, avg: took.reduce((a, b) => a + b, 0) / took.length }
}
