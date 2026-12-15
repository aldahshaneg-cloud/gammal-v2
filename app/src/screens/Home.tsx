import { Header, Icon } from '../ui'
import { actions, useDB } from '../lib/store'
import { money, totals } from '../lib/calc'
import { go } from '../App'
import { InvoiceCard } from './common'

export default function Home() {
  const db = useDB()
  const sorted = [...db.invoices].sort((a, b) => b.no - a.no)
  const month = new Date().toISOString().slice(0, 7)
  const thisMonth = db.invoices.filter((i) => i.date.startsWith(month))
  const monthTotal = thisMonth.reduce((s, i) => s + totals(i).total, 0)
  const pending = db.invoices.filter((i) => i.eta.status === 'none' || i.eta.status === 'draft').length
  const rejected = db.invoices.filter((i) => i.eta.status === 'invalid').length
  const last = sorted[0]

  return (
    <>
      <Header title="أهلاً يا حاج جمال" sub={db.settings.company}>
        <a className="icon-btn" href="#/settings" aria-label="الإعدادات">
          <Icon n="gear" />
        </a>
      </Header>

      <section className="hero">
        <div>
          <small>إجمالي هذا الشهر</small>
          <div className="hero-n num">
            {money(monthTotal)} <em>ج.م</em>
          </div>
          <small>{thisMonth.length} فاتورة</small>
        </div>
        <div className="hero-actions">
          <button
            className="btn gold"
            onClick={() => {
              const inv = actions.newInvoice()
              go('/invoice/' + inv.id)
            }}
          >
            <Icon n="plus" /> فاتورة جديدة
          </button>
          {last && (
            <button
              className="btn ghost-light"
              onClick={() => {
                const inv = actions.newInvoice(last)
                go('/invoice/' + inv.id)
              }}
            >
              <Icon n="copy" /> زي فاتورة {last.no}
            </button>
          )}
        </div>
      </section>

      <section className="stats">
        <a className="stat" href="#/eta">
          <b className="num">{pending}</b>
          <span>مستنية الإرسال للضرائب</span>
        </a>
        <a className={'stat' + (rejected ? ' warn' : '')} href="#/eta">
          <b className="num">{rejected}</b>
          <span>مرفوضة من الضرائب</span>
        </a>
        <a className="stat" href="#/list">
          <b className="num">{db.invoices.length}</b>
          <span>كل الفواتير</span>
        </a>
      </section>

      <div className="sect">
        <h2>آخر الفواتير</h2>
        <a href="#/list">عرض الكل</a>
      </div>
      <div className="stack">
        {sorted.slice(0, 5).map((i) => (
          <InvoiceCard key={i.id} inv={i} db={db} />
        ))}
        {!sorted.length && <p className="empty">لسه مفيش فواتير. اضغط «فاتورة جديدة».</p>}
      </div>
    </>
  )
}
