/** Lists every file of the build in dist/offline.json, for src/offline.ts to download. `bun run build` runs it last. */
import path from 'node:path'
import { Glob } from 'bun'

const dist = path.resolve(import.meta.dirname, '../dist')
const files: Record<string, [string, number]> = {}
for (const name of [...new Glob('**/*').scanSync(dist)].sort()) {
  if (name === 'sw.js' || name === 'offline.json') continue
  const bytes = await Bun.file(path.join(dist, name)).bytes()
  files[name.replaceAll('\\', '/')] = [Bun.hash(bytes).toString(36), bytes.length]
}
const version = Bun.hash(JSON.stringify(files)).toString(36)
await Bun.write(path.join(dist, 'offline.json'), JSON.stringify({ version, files }))
const size = Object.values(files).reduce((n, [, s]) => n + s, 0)
console.log(
  `Offline game ${version}: ${Object.keys(files).length} files, ${(size / 1e6).toFixed(0)} MB.`
)
