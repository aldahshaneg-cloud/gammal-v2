import { useMemo, useState } from 'react'
import { Header, Icon } from '../ui'
import { actions, useDB } from '../lib/store'
import { fmt, lineQty, lineTotal, money, num, totals } from '../lib/calc'
import { go } from '../App'
import type { Invoice } from '../lib/types'

type Flt = 'all' | 'has' | 'fruit' | 'veg'

export default function Editor({ id }: { id: string }) {
  const db = useDB()
  const inv = db.invoices.find((i) => i.id === id)
  const [q, setQ] = useState('')
  const [flt, setFlt] = useState<Flt>('all')
  const groupOf = useMemo(() => new Map(db.items.map((i) => [i.id, i.group])), [db.items])

  if (!inv) return <p className="empty">الفاتورة دي مش موجودة. <a href="#/list">رجوع للفواتير</a></p>

  const save = (patch: Partial<Invoice>) => actions.saveInvoice({ ...inv, ...patch, eta: inv.eta.status === 'none' ? inv.eta : inv.eta })
  const setQty = (li: number, k: number, v: string) => {
    const lines = inv.lines.map((l, i) => (i === li ? { ...l, q: l.q.map((x, j) => (j === k ? num(v) : x)) as [number, number, number] } : l))
    save({ lines })
  }
  const t = totals(inv)
  const br = db.settings.branches

  const rows = inv.lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => {
      if (q.trim() && !l.name.includes(q.trim())) return false
      if (flt === 'has') return lineQty(l) > 0
      if (flt === 'fruit' || flt === 'veg') return groupOf.get(l.itemId) === flt
      return true
    })

  const focusNext = (e: React.KeyboardEvent<HTMLInputElement>, li: number, k: number) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const el = document.querySelector<HTMLInputElement>(`[data-q="${li + 1}-${k}"]`) ?? document.querySelector<HTMLInputElement>(`[data-q="${li + 1}-0"]`)
    el?.focus()
    el?.select()
  }

  return (
    <>
      <Header title={`فاتورة ${inv.no}`} sub={db.customers.find((c) => c.id === inv.customerId)?.name} back={() => go('/list')}>
        <button
          className="icon-btn danger"
          aria-label="حذف الفاتورة"
          onClick={() => {
            if (confirm(`تحذف فاتورة ${inv.no}؟`)) {
              actions.deleteInvoice(inv.id)
              go('/list')
            }
          }}
        >
          <Icon n="trash" />
        </button>
      </Header>

      <section className="card meta">
        <label>
          رقم الفاتورة
          <input className="num" inputMode="numeric" value={inv.no} onChange={(e) => save({ no: num(e.target.value) })} />
        </label>
        <label>
          التاريخ
          <input type="date" value={inv.date} onChange={(e) => save({ date: e.target.value })} />
        </label>
        <label className="wide">
          العميل
          <select value={inv.customerId} onChange={(e) => save({ customerId: e.target.value })}>
            {db.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </section>

      <div className="tools">
        <label className="search">
          <Icon n="search" s={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن صنف..." />
        </label>
        <div className="chips">
          {(
            [
              ['all', 'الكل'],
              ['has', 'المكتوب بس'],
              ['fruit', 'فاكهة'],
              ['veg', 'خضار'],
            ] as [Flt, string][]
          ).map(([k, l]) => (
            <button key={k} className={'chip' + (flt === k ? ' on' : '')} onClick={() => setFlt(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="q-head">
        <span />
        {br.map((b) => (
          <span key={b}>{b}</span>
        ))}
      </div>
      <div className="stack tight">
        {rows.map(({ l, i }) => (
          <div key={i} className={'q-row' + (lineQty(l) > 0 ? ' has' : '')}>
            <div className="q-name">
              <b>{l.name}</b>
              <small>
                {l.unit} · {money(l.price)}
                {lineQty(l) > 0 && (
                  <>
                    {' '}
                    · <em className="num">{fmt(lineQty(l))} = {money(lineTotal(l))}</em>
                  </>
                )}
              </small>
            </div>
            {[0, 1, 2].map((k) => (
              <input
                key={k}
                data-q={`${i}-${k}`}
                className="q-in num"
                inputMode="decimal"
                placeholder="0"
                aria-label={`${l.name} ${br[k]}`}
                defaultValue={l.q[k] || ''}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setQty(i, k, e.target.value)}
                onKeyDown={(e) => focusNext(e, i, k)}
              />
            ))}
          </div>
        ))}
        {!rows.length && <p className="empty">مفيش أصناف مطابقة.</p>}
      </div>

      <div className="total-bar">
        <div>
          <small>{t.count} صنف</small>
          <b className="num">{money(t.total)} ج</b>
        </div>
        <button className="btn gold" onClick={() => go('/preview/' + inv.id)}>
          شوف الفاتورة
        </button>
      </div>
    </>
  )
}
