/**
 * Serves the downloaded game from this computer, so it plays without internet. src/offline.ts downloads it and starts
 * this worker. A cache holds a whole version once it has offline.json, which arrives last.
 */
const PREFIX = 'udaipur-'
let current

/** The newest cache with a whole game in it. */
async function find() {
  const names = (await caches.keys()).filter(n => n.startsWith(PREFIX)).reverse()
  for (const n of names) {
    const cache = await caches.open(n)
    if (await cache.match('offline.json')) return cache
  }
}

/** Cuts out the part of a song that the player asks for. Without this, songs could not repeat or start halfway. */
async function part(hit, range) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(range)
  if (!m) return hit
  const blob = await hit.blob()
  const from = Number(m[1])
  const to = Math.min(m[2] ? Number(m[2]) : blob.size - 1, blob.size - 1)
  if (from > to)
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${blob.size}` } })
  return new Response(blob.slice(from, to + 1), {
    status: 206,
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Length': String(to + 1 - from),
      'Content-Range': `bytes ${from}-${to}/${blob.size}`,
      'Content-Type': hit.headers.get('Content-Type') ?? ''
    }
  })
}

async function answer(request) {
  const page = request.mode === 'navigate'
  // Each page load takes the newest version and keeps to it.
  if (page || !current) current = find()
  const cache = await current
  if (!cache) {
    current = undefined
    return fetch(request)
  }
  const root = page && request.url.split(/[?#]/)[0] === registration.scope
  const hit = await cache.match(root ? 'index.html' : request, {
    ignoreSearch: true,
    ignoreVary: true
  })
  if (!hit) return fetch(request)
  const range = request.headers.get('Range')
  return range ? part(hit, range) : hit
}

addEventListener('install', () => skipWaiting())
addEventListener('activate', e => e.waitUntil(clients.claim()))
addEventListener('fetch', e => {
  const { request } = e
  // The download itself asks for 'reload', because it wants the newest files.
  if (request.method !== 'GET' || request.cache === 'reload') return
  if (request.url.startsWith(registration.scope)) e.respondWith(answer(request))
})
