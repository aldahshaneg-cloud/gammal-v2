import type { DB, EtaStatus, Invoice } from '../lib/types'
import { money, showDate, totals } from '../lib/calc'
import { go } from '../App'

export const ETA_LABEL: Record<EtaStatus, string> = {
  none: 'لم تُجهَّز',
  draft: 'جاهزة للإرسال',
  queued: 'مستنية برنامج الإرسال',
  sent: 'قيد المراجعة',
  valid: 'مقبولة',
  invalid: 'مرفوضة',
  cancelled: 'ملغاة',
}

export const Badge = ({ s }: { s: EtaStatus }) => <span className={'badge b-' + s}>{ETA_LABEL[s]}</span>

export function InvoiceCard({ inv, db }: { inv: Invoice; db: DB }) {
  const c = db.customers.find((x) => x.id === inv.customerId)
  const t = totals(inv)
  return (
    <button className="inv-card" onClick={() => go('/preview/' + inv.id)}>
      <span className="inv-no">{inv.no}</span>
      <span className="inv-mid">
        <b>{c?.name ?? 'بدون عميل'}</b>
        <small>
          {showDate(inv.date)} · {t.count} صنف
        </small>
      </span>
      <span className="inv-end">
        <b className="num">{money(t.total)}</b>
        <Badge s={inv.eta.status} />
      </span>
    </button>
  )
}
