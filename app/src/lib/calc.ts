import type { Invoice, Line } from './types'

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

const AR = '٠١٢٣٤٥٦٧٨٩'
export const num = (v: unknown): number => {
  const s = String(v ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).replace(/[٫,]/g, '.')
  const x = parseFloat(s)
  return Number.isFinite(x) ? x : 0
}

export const fmt = (n: number) =>
  r2(n).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const money = (n: number) =>
  r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const lineQty = (l: Line) => l.q[0] + l.q[1] + l.q[2]
export const lineTotal = (l: Line) => r2(lineQty(l) * l.price)

export function totals(inv: Pick<Invoice, 'lines'>) {
  const branch: [number, number, number] = [0, 0, 0]
  let total = 0
  let count = 0
  for (const l of inv.lines) {
    for (let k = 0; k < 3; k++) branch[k] += l.q[k] * l.price
    total += lineTotal(l)
    if (lineQty(l) > 0) count++
  }
  return { branch: branch.map(r2) as [number, number, number], total: r2(total), count }
}

/** 2026-09-29 → 29/09/2026 */
export const showDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return y ? `${d}/${m}/${y}` : ''
}

export const todayISO = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
