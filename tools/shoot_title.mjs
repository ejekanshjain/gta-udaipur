/** Takes the picture behind the title menu, without the menu: bun tools/shoot.mjs tools/shoot_title.mjs, then turn title.jpg into public/ui/title.webp. */
export default async ({ page, sleep, shot, base }) => {
  await page.goto(`${base}/`)
  await page.waitForFunction('window.game', { timeout: 60000 })
  await page.evaluate(() => game.command({ do: 'start', fresh: true }))
  await page.waitForFunction(() => game.input.active, { timeout: 60000 })
  await page.evaluate(() => {
    game.view.pace.fixed = true
    game.command({ do: 'quit' })
    game.view.sky.hour = 16.9
    // The flight over the palace is a loop. This is its best moment.
    const fly = game.flyover.bind(game)
    game.flyover = () => fly(0)
    document.getElementById('root').style.display = 'none'
  })
  await sleep(9000)
  await shot('title')
}
