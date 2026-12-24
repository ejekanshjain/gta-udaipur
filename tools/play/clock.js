/**
 * Runs before the game loads. Lets the game take several steps for each drawn frame, and gives the test driver a
 * mouse lock, which headless browsers refuse. window.T.budget is milliseconds of work for each drawn frame, 0 for real time.
 */
;(() => {
  const real = performance.now.bind(performance)
  const raf = window.requestAnimationFrame.bind(window)
  const T = { budget: 0, step: 1000 / 30, before: null, draw: true, steps: 0, skew: 0 }
  window.T = T
  let queue = []
  let id = 0
  let last = real()
  performance.now = () => real() + T.skew
  window.requestAnimationFrame = f => {
    queue.push([++id, f])
    return id
  }
  window.cancelAnimationFrame = k => {
    queue = queue.filter(q => q[0] !== k)
  }
  const once = now => {
    last = now
    T.before?.()
    const q = queue
    queue = []
    for (const [, f] of q)
      try {
        f(now)
      } catch (e) {
        // Shown as a page error, without stopping the clock.
        reportError(e)
      }
    T.steps++
  }
  /** Lets the story react between two steps, as it does between two real frames. */
  const settle = async () => {
    for (let i = 0; i < 16; i++) await null
  }
  const tick = async () => {
    const from = real()
    // Streets that still load would let a fast vehicle fall through, so time almost stops until they are solid.
    if (T.budget && T.live?.() && T.hold?.()) {
      T.draw = true
      T.skew += last + 0.5 - performance.now()
      once(last + 0.5)
      raf(tick)
      return
    }
    if (!T.budget || !T.live?.()) {
      T.draw = true
      once(performance.now())
      raf(tick)
      return
    }
    do {
      // The clock jumps so that each step is exactly one step long.
      T.skew += last + T.step - performance.now()
      T.draw = real() - from > T.budget
      once(last + T.step)
      await settle()
    } while (!T.draw && T.budget && T.live() && !T.hold?.())
    raf(tick)
  }
  raf(tick)

  let locked = null
  Object.defineProperty(document, 'pointerLockElement', { get: () => locked })
  const lock = e => {
    if (locked === e) return
    locked = e
    document.dispatchEvent(new Event('pointerlockchange'))
  }
  Element.prototype.requestPointerLock = function () {
    lock(this)
    return Promise.resolve()
  }
  document.exitPointerLock = () => lock(null)
})()
