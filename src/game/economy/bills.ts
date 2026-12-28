/** What trouble costs. Prices scale with your cash, so money in the bank is safer than money in your pocket. */

/** The hospital keeps a small share of the cash you carried. */
export const hospitalBill = (cash: number) =>
  Math.min(cash, Math.round((250 + Math.min(4000, cash * 0.06)) / 10) * 10)
/** Bail grows with how wanted you were. */
export const bailBill = (cash: number, stars: number) =>
  Math.min(
    // Petty trouble leaves you something to start again with.
    stars > 2 ? cash : Math.ceil(cash / 2),
    Math.round((300 * Math.max(1, stars) + Math.min(6000, cash * 0.05 * Math.max(1, stars))) / 10) *
      10
  )
/** Petty trouble ends with a fine and a lecture. Above two stars the police keep your weapons. */
export const keepsWeapons = (stars: number) => stars <= 2
/** What an officer expects to look the other way. Above two stars nobody takes it. */
export const bribePrice = (stars: number, cash: number) =>
  stars > 2 ? 0 : Math.round((250 * stars + Math.min(1500, cash * 0.03 * stars)) / 10) * 10
/** Cash in a till, which fills again a day after a robbery. */
export const tillCash = (kind: string, r: number) =>
  Math.round(
    ((kind === 'jeweller' ? 1400 : kind === 'clothes' ? 700 : kind === 'barber' ? 380 : 260) *
      (0.7 + r * 0.6)) /
      10
  ) * 10
/** Cash in a stranger's wallet. */
export const walletCash = (tourist: boolean, r: number) =>
  Math.round(((tourist ? 220 : 60) * (0.4 + r * 1.4)) / 5) * 5
