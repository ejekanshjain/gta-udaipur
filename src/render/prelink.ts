import { file } from '../file'
import type { Quality } from './view'

/** What tools/bake_shaders.mjs writes: sources as lists of line numbers, and programs as two sources, attribute places, and qualities. */
interface Shaders {
  lines: string[]
  sources: number[][]
  programs: [vertex: number, fragment: number, places: [number, string][], qualities: string][]
}

/** How many shaders the graphics card has waiting. More would hold up the textures of the city behind them. */
const AHEAD = 10

/**
 * Has the graphics card build the game's shaders while the city still downloads. A first visit needs about 3 seconds for
 * them, one after another. The browser keeps each result, and hands it over when three.js asks for the same shader.
 * Returns a function that stops the work. Only Chromium is known to keep results this way.
 */
export function prelink(gl: WebGL2RenderingContext, quality: Quality) {
  let stopped = false
  const done = gl.getExtension('KHR_parallel_shader_compile')
  const run = async () => {
    const { lines, sources, programs }: Shaders = await fetch(file('shaders.json')).then(r =>
      r.json()
    )
    const queue = programs.filter(p => p[3].includes(quality[0]))
    const open: WebGLProgram[] = []
    const shader = (type: number, source: number) => {
      const s = gl.createShader(type) as WebGLShader
      gl.shaderSource(s, sources[source].map(l => lines[l]).join('\n'))
      gl.compileShader(s)
      return s
    }
    while (!stopped && (queue.length || open.length)) {
      while (open.length < AHEAD && queue.length) {
        const [vertex, fragment, places] = queue.shift() as Shaders['programs'][number]
        const p = gl.createProgram()
        const parts = [shader(gl.VERTEX_SHADER, vertex), shader(gl.FRAGMENT_SHADER, fragment)]
        for (const s of parts) gl.attachShader(p, s)
        for (const [i, name] of places) gl.bindAttribLocation(p, i, name)
        gl.linkProgram(p)
        for (const s of parts) gl.deleteShader(s)
        open.push(p)
      }
      await new Promise(r => setTimeout(r, 4))
      while (open.length && gl.getProgramParameter(open[0], done?.COMPLETION_STATUS_KHR as number))
        gl.deleteProgram(open.shift() as WebGLProgram)
    }
  }
  if (done && 'userAgentData' in navigator)
    run().catch(e => console.warn('Shaders could not be built ahead, so loading takes longer.', e))
  return () => {
    stopped = true
  }
}
