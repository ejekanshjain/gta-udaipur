import { bytes } from '../file'
import { readLook } from './lookFile'

/** Fetches and prepares looks away from the thread that draws. */
self.onmessage = async (e: MessageEvent<{ id: number; url: string }>) => {
  const { id, url } = e.data
  try {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`Loading ${url} failed with status ${r.status}.`)
    const data = readLook(await bytes(r))
    const parts: ArrayBufferView[] = [data.body, data.smooth, data.hair ?? {}].flatMap(p =>
      Object.values(p)
    )
    const move = new Set([...parts, ...data.lods].map(a => a.buffer))
    self.postMessage({ id, data }, { transfer: [...move] as ArrayBuffer[] })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
