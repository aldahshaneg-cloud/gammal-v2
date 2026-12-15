import type { Customer, Invoice, Settings } from '../lib/types'
import { fmt, lineQty, lineTotal, showDate, totals } from '../lib/calc'

/** الورقة المطبوعة بنفس شكل الفاتورة الورق (A4، صفحتين) */
export default function Sheet({ inv, cust, s }: { inv: Invoice; cust?: Customer; s: Settings }) {
  const t = totals(inv)
  const L = inv.lines
  const p1 = L.slice(0, 32)
  const rest = L.slice(32)
  const p2a = rest.slice(0, 4)
  const p2b = rest.slice(4)

  const Cols = () => (
    <colgroup>
      <col style={{ width: '7mm' }} />
      <col style={{ width: '30mm' }} />
      <col style={{ width: '15mm' }} />
      <col style={{ width: '15mm' }} />
      <col style={{ width: '15mm' }} />
      <col style={{ width: '15mm' }} />
      <col style={{ width: '15mm' }} />
      <col style={{ width: '25mm' }} />
      <col />
    </colgroup>
  )
  const Row = ({ l, i }: { l: (typeof L)[number]; i: number }) => {
    const has = lineQty(l) > 0
    return (
      <tr>
        <td className="ix">{i + 1}</td>
        <td className="nm">{l.name}</td>
        <td>{l.unit}</td>
        <td>{l.price.toFixed(2)}</td>
        {l.q.map((x, k) => (
          <td key={k}>{x ? fmt(x) : ''}</td>
        ))}
        <td>{has ? fmt(lineQty(l)) : ''}</td>
        <td>{has ? fmt(lineTotal(l)) : ''}</td>
      </tr>
    )
  }

  return (
    <div className="sheets">
      <div className="sheet">
        <div className="s-head">
          <div className="s-r">
            <div className="s-no">{inv.no}</div>
            <div className="s-reg">
              ب.ض:<b>{s.taxFile}</b>
            </div>
            <div className="s-reg">
              س.ت:<b>{s.commercialReg}</b>
            </div>
          </div>
          <div className="s-c">
            <div className="c1">شركة</div>
            <div className="c2">{s.company}</div>
            <div className="c3">{s.tagline}</div>
            <div className="c4">{s.address}</div>
            <div className="oval">تحريرا فى {showDate(inv.date)}</div>
          </div>
          <div className="s-l">
            <div className="s-ph">
              {s.phones.map((p) => (
                <div key={p}>ت:{p}</div>
              ))}
            </div>
          </div>
          <div className="s-who">
            المطلوب من السيد/ <b>{cust?.name}</b>
          </div>
        </div>
        <table className="s-t">
          <Cols />
          <thead>
            <tr>
              <th>م</th>
              <th>الصنف</th>
              <th>الوحدة</th>
              <th>سعر السوق</th>
              {s.branches.map((b) => (
                <th key={b}>{b} (ك)</th>
              ))}
              <th>اجمالى الكمية</th>
              <th className="pr">اجمالى السعر ج.س</th>
            </tr>
          </thead>
          <tbody>
            {p1.map((l, i) => (
              <Row key={i} l={l} i={i} />
            ))}
          </tbody>
        </table>
      </div>

      <div className="sheet">
        <table className="s-t">
          <Cols />
          <tbody>
            {p2a.map((l, i) => (
              <Row key={i} l={l} i={32 + i} />
            ))}
          </tbody>
        </table>
        <div className="s-band">
          <span>تابع فاتورة رقم</span>
          <b>{inv.no}</b>
        </div>
        <table className="s-t">
          <Cols />
          <tbody>
            {p2b.map((l, i) => (
              <Row key={i} l={l} i={36 + i} />
            ))}
            <tr className="tot">
              <td colSpan={4} className="blank" />
              {t.branch.map((b, k) => (
                <td key={k}>{fmt(b)}</td>
              ))}
              <td className="blank" />
              <td className="gt">{fmt(t.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
