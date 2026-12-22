/** Path builders for Mewar architecture, shared by the loading art and the map landmarks. */

export const n = (v: number) => v.toFixed(1)

export const rect = (x: number, y: number, w: number, h: number) =>
  `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`

/** An onion dome with a finial, w wide, standing on y. */
export const dome = (x: number, y: number, w: number) => {
  const r = w / 2
  return `M${n(x - r)} ${n(y)}C${n(x - r * 1.16)} ${n(y - r * 0.85)} ${n(x - r * 0.5)} ${n(y - r * 1.2)} ${n(x)} ${n(y - r * 1.55)}C${n(x + r * 0.5)} ${n(y - r * 1.2)} ${n(x + r * 1.16)} ${n(y - r * 0.85)} ${n(x + r)} ${n(y)}ZM${n(x - r * 0.05)} ${n(y - r * 1.5)}h${n(r * 0.1)}v${n(-r * 0.62)}h${n(-r * 0.1)}z`
}

/** A chhatri: slender pillars, a wide eave, and a dome. Gaps between the pillars show the sky. */
export const chhatri = (x: number, y: number, w: number) => {
  const h = w * 0.62
  let d = rect(x - w * 0.52, y - w * 0.1, w * 1.04, w * 0.1)
  for (let i = 0; i < 4; i++) d += rect(x - w * 0.44 + (i * w * 0.82) / 3, y - h, w * 0.06, h)
  d += `M${n(x - w * 0.64)} ${n(y - h)}L${n(x - w * 0.46)} ${n(y - h - w * 0.13)}H${n(x + w * 0.46)}L${n(x + w * 0.64)} ${n(y - h)}Z`
  return d + dome(x, y - h - w * 0.12, w * 0.8)
}

export const arch = (x: number, y: number, w: number, h: number) =>
  `M${n(x - w / 2)} ${n(y)}V${n(y - h * 0.6)}Q${n(x - w / 2)} ${n(y - h * 0.86)} ${n(x)} ${n(y - h)}Q${n(x + w / 2)} ${n(y - h * 0.86)} ${n(x + w / 2)} ${n(y - h * 0.6)}V${n(y)}z`
