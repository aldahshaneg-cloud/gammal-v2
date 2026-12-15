import { useState } from 'react'
import { Header, Icon } from '../ui'
import { useDB } from '../lib/store'
import { showDate } from '../lib/calc'
import { InvoiceCard } from './common'

export default function InvoiceList() {
  const db = useDB()
  const [q, setQ] = useState('')
  const list = [...db.invoices]
    .sort((a, b) => b.no - a.no)
    .filter((i) => {
      if (!q.trim()) return true
      const c = db.customers.find((x) => x.id === i.customerId)?.name ?? ''
      return String(i.no).includes(q.trim()) || showDate(i.date).includes(q.trim()) || c.includes(q.trim())
    })
  return (
    <>
      <Header title="الفواتير" sub={`${db.invoices.length} فاتورة`} />
      <label className="search">
        <Icon n="search" s={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوّر برقم الفاتورة أو التاريخ أو العميل" />
      </label>
      <div className="stack">
        {list.map((i) => (
          <InvoiceCard key={i.id} inv={i} db={db} />
        ))}
        {!list.length && <p className="empty">مفيش فواتير مطابقة.</p>}
      </div>
    </>
  )
}
