/**
 * Writes public/shaders.json, the source of every shader that loading builds, so src/render/prelink.ts can start on them
 * at once. Run it with the dev server up after you change a shader or add a material: bun tools/shoot.mjs tools/bake_shaders.mjs
 * An old file does no harm. The shaders it misses are built later, as they would be without it.
 */
import { writeFileSync } from 'node:fs'

export default async ({ page, base }) => {
  await page.evaluateOnNewDocument(() => {
    const gl = WebGL2RenderingContext.prototype
    const { linkProgram, shaderSource, attachShader, bindAttribLocation } = gl
    window.links = []
    gl.shaderSource = function (s, text) {
      s.text = text
      return shaderSource.call(this, s, text)
    }
    gl.attachShader = function (p, s) {
      p.parts = [...(p.parts ?? []), s]
      return attachShader.call(this, p, s)
    }
    gl.bindAttribLocation = function (p, i, name) {
      p.names = [...(p.names ?? []), [i, name]]
      return bindAttribLocation.call(this, p, i, name)
    }
    gl.linkProgram = function (p) {
      window.links.push([p.parts[0].text, p.parts[1].text, p.names ?? []])
      return linkProgram.call(this, p)
    }
  })
  // The game must build its shaders itself, not from the last file.
  await page.setRequestInterception(true)
  page.on('request', r => (r.url().endsWith('/shaders.json') ? r.abort() : r.continue()))
  // Sources repeat most of their lines, so the file lists each line once.
  const [lines, sources, programs] = [new Map(), new Map(), new Map()]
  const id = (map, key) => map.get(key) ?? map.set(key, map.size).get(key)
  for (const quality of ['medium', 'low', 'high']) {
    await page.goto(`${base}/favicon.txt`)
    await page.evaluate(
      q => localStorage.setItem('gta-udaipur-settings', JSON.stringify({ quality: q })),
      quality
    )
    await page.goto(`${base}/`)
    await page.waitForFunction('window.game', { timeout: 60000 })
    for (const [vertex, fragment, names] of await page.evaluate(() => window.links)) {
      const [v, f] = [vertex, fragment].map(text =>
        id(sources, JSON.stringify(text.split('\n').map(l => id(lines, l))))
      )
      const key = JSON.stringify([v, f, names])
      programs.set(key, [...new Set([...(programs.get(key) ?? []), quality])])
    }
  }
  const file = {
    lines: [...lines.keys()],
    sources: [...sources.keys()].map(s => JSON.parse(s)),
    programs: [...programs].map(([key, on]) => [...JSON.parse(key), on.map(q => q[0]).join('')])
  }
  writeFileSync('public/shaders.json', `${JSON.stringify(file)}\n`)
  console.log(`${file.programs.length} shaders from ${file.lines.length} lines`)
}
