import { useEffect, useRef, useState } from 'react'
import { Header, Icon } from '../ui'
import { actions, useDB } from '../lib/store'
import { money, showDate, totals } from '../lib/calc'
import { sampleInvoice } from '../lib/seed'
import { go } from '../App'
import Sheet from './Sheet'
import { Badge } from './common'

export default function Preview({ id }: { id: string }) {
  const db = useDB()
  const inv = id === 'sample' ? sampleInvoice() : db.invoices.find((i) => i.id === id)
  const wrap = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  // الورقة 210mm — بنصغّرها لعرض الشاشة
  useEffect(() => {
    const f = () => setScale(Math.min(1, ((wrap.current?.clientWidth ?? 800) - 4) / 794))
    f()
    addEventListener('resize', f)
    return () => removeEventListener('resize', f)
  }, [])

  if (!inv) return <p className="empty">الفاتورة دي مش موجودة. <a href="#/list">رجوع</a></p>
  const cust = db.customers.find((c) => c.id === inv.customerId)
  const t = totals(inv)

  const text = `فاتورة رقم ${inv.no}\n${cust?.name ?? ''}\nالتاريخ: ${showDate(inv.date)}\nالإجمالي: ${money(t.total)} ج`
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'فاتورة ' + inv.no, text })
        return
      } catch {
        /* اتلغت */
      }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank')
  }
  const print = () => {
    const old = document.title
    document.title = 'فاتورة ' + inv.no
    window.print()
    setTimeout(() => (document.title = old), 1000)
  }

  return (
    <>
      <Header title={`فاتورة ${inv.no}`} sub={`${cust?.name ?? ''} · ${money(t.total)} ج`} back={() => go('/list')}>
        <Badge s={inv.eta.status} />
      </Header>
      <div className="actions">
        <button className="btn" onClick={() => go('/invoice/' + inv.id)} disabled={inv.id === 'sample'}>
          تعديل
        </button>
        <button className="btn" onClick={print}>
          <Icon n="print" s={18} /> طباعة / PDF
        </button>
        <button className="btn wa" onClick={share}>
          <Icon n="share" s={18} /> مشاركة
        </button>
        <button
          className="btn gold"
          onClick={() => {
            if (inv.id !== 'sample' && inv.eta.status === 'none') actions.saveInvoice({ ...inv, eta: { status: 'draft' } })
            go('/eta')
          }}
        >
          <Icon n="tax" s={18} /> للفاتورة الإلكترونية
        </button>
      </div>
      <div className="paper-wrap" ref={wrap}>
        <div className="paper-scale" style={{ zoom: scale }}>
          <Sheet inv={inv} cust={cust} s={db.settings} />
        </div>
      </div>
    </>
  )
}
