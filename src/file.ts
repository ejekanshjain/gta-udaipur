/** The full address of a file in public/, wherever the game is hosted. Workers need it in full, because they resolve short ones against their own script. */
export const file = (path: string) =>
  new URL(import.meta.env.BASE_URL + path, document.baseURI).href

/** The bytes of a download. Our packed files arrive as gzip, unless the host has already unpacked them. */
export async function bytes(r: Response) {
  const raw = await r.arrayBuffer()
  const [a, b] = new Uint8Array(raw, 0, 2)
  if (a !== 0x1f || b !== 0x8b) return raw
  return new Response(
    new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  ).arrayBuffer()
}
