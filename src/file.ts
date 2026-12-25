/** The full address of a file in public/, wherever the game is hosted. Workers need it in full, because they resolve short ones against their own script. */
export const file = (path: string) =>
  new URL(import.meta.env.BASE_URL + path, document.baseURI).href
