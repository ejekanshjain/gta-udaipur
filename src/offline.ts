/**
 * Keeps the whole game on this computer, so it starts and plays without internet. tools/offline.ts lists every file of a
 * build, this downloads them into the browser's cache, and public/sw.js serves them from there.
 */
import { file } from './file'

/** Every file of a build with a fingerprint and its size in bytes. */
interface List {
  version: string
  files: Record<string, [hash: string, size: number]>
}

export interface Offline {
  /** off: this browser or address can't keep the game. none: not downloaded. old: a newer version is out. */
  at: 'off' | 'none' | 'busy' | 'ready' | 'old'
  done: number
  total: number
  failed?: string
  /** The browser offers to put the game on the desktop. */
  install?: boolean
  /** The player has put it there, just now or before. */
  installed?: boolean
}

const PREFIX = 'udaipur-'
const LIST = 'offline.json'
/** Downloads that run at once. */
const LANES = 6

let state: Offline = {
  at: 'off',
  done: 0,
  total: 0,
  // True in the game's own window.
  installed: matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
}
let latest: List | null = null
const listeners = new Set<() => void>()
const set = (s: Partial<Offline>) => {
  state = { ...state, ...s }
  for (const l of listeners) l()
}
export const offline = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l)
    return () => void listeners.delete(l)
  }
}

/** The list of the newest build on the server, or null without internet. */
const fetchList = () =>
  fetch(file(LIST), { cache: 'reload' })
    .then(r => (r.ok ? (r.json() as Promise<List>) : null))
    .catch(() => null)

/** The version on this computer, if a whole one is there. */
async function kept() {
  for (const name of (await caches.keys()).filter(n => n.startsWith(PREFIX)).reverse()) {
    const cache = await caches.open(name)
    const list = await cache.match(file(LIST))
    if (list) return { cache, list: (await list.json()) as List }
  }
  return null
}

const sum = (l: List) => Object.values(l.files).reduce((n, [, size]) => n + size, 0)

/** Looks for a downloaded game and for a newer version of it. */
export async function checkOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) return
  const here = await kept()
  if (here) set({ at: 'ready', total: sum(here.list) })
  latest = await fetchList()
  if (!latest) return
  if (!here) set({ at: 'none', total: sum(latest) })
  else if (latest.version !== here.list.version) set({ at: 'old', total: sum(latest) })
}

/** Downloads what is missing. A download that stopped goes on where it was, and an update fetches only what changed. */
export async function download() {
  if (state.at === 'busy') return
  const before = state.at
  set({ at: 'busy', done: 0, failed: undefined })
  try {
    latest = await fetchList()
    if (!latest) throw new Error('The game server does not answer. Check your connection.')
    const list = latest
    set({ total: sum(list) })
    // Without this, a browser short of space may throw the game away.
    await navigator.storage.persist?.()
    const old = await kept()
    const cache = await caches.open(PREFIX + list.version)
    const there = new Set((await cache.keys()).map(r => r.url))
    const queue = Object.entries(list.files)
    const lane = async () => {
      for (let next = queue.pop(); next; next = queue.pop()) {
        const [path, [hash, size]] = next
        const url = file(path)
        if (!there.has(url)) {
          const same = old?.list.files[path]?.[0] === hash && (await old.cache.match(url))
          await cache.put(url, same || (await get(path, size)))
        }
        set({ done: state.done + size })
      }
    }
    try {
      await Promise.all(Array.from({ length: LANES }, lane))
    } finally {
      // One failure stops the other lanes too.
      queue.length = 0
    }
    await navigator.serviceWorker.register(file('sw.js'))
    await navigator.serviceWorker.ready
    await cache.put(file(LIST), Response.json(list))
    for (const n of await caches.keys())
      if (n.startsWith(PREFIX) && n !== PREFIX + list.version) await caches.delete(n)
    set({ at: 'ready' })
    // The page on screen still belongs to the version that is gone now.
    if (old && document.querySelector('[data-title]')) location.reload()
  } catch (e) {
    console.error('Downloading the game failed, so it is not ready to play offline.', e)
    const full = e instanceof DOMException && e.name === 'QuotaExceededError'
    set({
      at: before,
      failed: full
        ? 'This computer has too little free space. Free some up and try again.'
        : 'The download stopped. Try again, and it goes on from where it was.'
    })
  }
}

async function get(path: string, size: number) {
  // Some hosts send index.html to the folder's own address, and browsers refuse a redirected page offline.
  const r = await fetch(file(path === 'index.html' ? '' : path), { cache: 'reload' })
  if (!r.ok) throw new Error(`Downloading ${path} failed with status ${r.status}.`)
  const body = await r.arrayBuffer()
  // A page that says "not found", or a file of another version, has another length.
  if (body.byteLength !== size && !r.headers.has('Content-Encoding'))
    throw new Error(`Downloading ${path} gave ${body.byteLength} bytes instead of ${size}.`)
  return new Response(body, { headers: { 'Content-Type': r.headers.get('Content-Type') ?? '' } })
}

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}
let prompt: InstallPrompt | null = null
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  prompt = e as InstallPrompt
  set({ install: true })
})
window.addEventListener('appinstalled', () => set({ install: false, installed: true }))

/** Asks the browser to put the game on the desktop with a window of its own. */
export async function install() {
  const p = prompt
  prompt = null
  set({ install: false })
  await p?.prompt()
}

/** How to put the game on the desktop by hand, in the browser that shows this page. **Bold** marks what to press. */
export function installSteps(agent = navigator.userAgent, brave = 'brave' in navigator) {
  if (/Edg\//.test(agent))
    return [
      'Open the **⋯** menu at the top right of Edge.',
      'Choose **More Tools**, then **Apps**, then **Install This Site as an App**.',
      'Press **Install**, and tick **Create Desktop Shortcut** when Edge asks.'
    ]
  if (/Chrome\//.test(agent))
    return [
      `Open the **⋮** menu at the top right of ${brave ? 'Brave' : 'your browser'}.`,
      `Choose **${brave ? 'Save and Share' : 'Cast, Save, and Share'}**, then **Install**.`,
      'Press **Install** again. The icon appears on your desktop or in your app menu.'
    ]
  if (/Firefox\//.test(agent))
    return [
      'Make the Firefox window smaller, so you can see your desktop.',
      'Drag the **padlock** beside the address onto the desktop.',
      'Open that shortcut in Firefox. Other browsers do not have your download.'
    ]
  if (/Safari\//.test(agent))
    return [
      'Open the **File** menu and choose **Add to Dock**.',
      'Press **Add**, then open the game from the Dock.',
      'Download the game once more there. Safari keeps that window and its saves apart.'
    ]
  return ['Bookmark this page, and open the bookmark whenever you want to play.']
}
