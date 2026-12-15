import { useState } from 'react'
import { Header, Icon, Modal } from '../ui'
import { actions, useAgentBeat, useDB } from '../lib/store'
import { money, totals } from '../lib/calc'
import { problems } from '../eta/build.ts'
import { Badge } from './common'
import { go } from '../App'
import type { Invoice } from '../lib/types'

export default function Eta() {
  const db = useDB()
  const beat = useAgentBeat()
  const [probs, setProbs] = useState<{ no: number; list: string[] } | null>(null)
  const agentOn = beat > 0 && Date.now() - beat < 120_000
  const e = db.settings.eta
  const noCode = db.items.filter((i) => !i.etaCode).length
  const settingsOk = !!(e.activityCode && e.governate && e.regionCity && e.street && e.buildingNumber && e.taxSubType)
  const custBad = db.customers.filter((c) => !c.taxId || !c.governate || !c.street).length
  const checks = [
    { ok: agentOn, t: 'برنامج الإرسال على كمبيوتر الشركة', d: agentOn ? 'شغّال' : beat ? 'واقف — شغّله وسيب التوكن موصّل' : 'لسه ماتركبش (agent/README.md)' },
    { ok: settingsOk, t: 'بيانات الشركة للفاتورة الإلكترونية', d: settingsOk ? 'كاملة' : 'ناقصة — من الإعدادات' },
    { ok: noCode === 0, t: 'أكواد الأصناف GS1 / EGS', d: noCode ? `${noCode} صنف من غير كود` : 'كل الأصناف ليها كود' },
    { ok: custBad === 0, t: 'بيانات العملاء (رقم ضريبي وعنوان)', d: custBad ? `${custBad} عميل ناقص` : 'كاملة' },
  ]
  const list = [...db.invoices].sort((a, b) => b.no - a.no)

  const send = (i: Invoice) => {
    const p = problems(i, db)
    if (p.length) return setProbs({ no: i.no, list: p })
    actions.saveInvoice({ ...i, eta: { status: 'queued' } })
  }

  return (
    <>
      <Header title="الفاتورة الإلكترونية" sub="الربط مع مصلحة الضرائب المصرية" />
      <div className={'agent' + (agentOn ? ' on' : '')}>
        <Icon n={agentOn ? 'check' : 'alert'} s={18} />
        {agentOn ? 'برنامج الإرسال شغّال — الفواتير هتتبعت أول ما تدوس «أرسل».' : 'برنامج الإرسال مش شغّال — الفواتير هتستنى لحد ما يشتغل.'}
      </div>
      <section className="card">
        <h2 className="h2">جاهزية الربط</h2>
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.t} className={c.ok ? 'ok' : ''}>
              <span className="ck">{c.ok ? <Icon n="check" s={16} /> : <Icon n="alert" s={16} />}</span>
              <span>
                <b>{c.t}</b>
                <small>{c.d}</small>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="sect">
        <h2>حالة الفواتير</h2>
      </div>
      <div className="stack">
        {list.map((i) => {
          const c = db.customers.find((x) => x.id === i.customerId)
          const st = i.eta.status
          return (
            <div key={i.id} className="row-card static">
              <span className="inv-no">{i.no}</span>
              <span className="rc-main">
                <b>{c?.name}</b>
                <small className="num">{money(totals(i).total)} ج</small>
              </span>
              <Badge s={st} />
              {(st === 'none' || st === 'draft' || st === 'invalid') && (
                <button className="btn sm gold" onClick={() => send(i)}>
                  <Icon n="send" s={16} /> {st === 'invalid' ? 'أعد الإرسال' : 'أرسل'}
                </button>
              )}
              <button className="btn sm ghost" onClick={() => go('/preview/' + i.id)}>
                فتح
              </button>
              {i.eta.error && <p className="err">{i.eta.error}</p>}
              {i.eta.uuid && <span className="uuid">UUID: {i.eta.uuid}</span>}
            </div>
          )
        })}
        {!list.length && <p className="empty">لسه مفيش فواتير.</p>}
      </div>

      {probs && (
        <Modal title={`فاتورة ${probs.no} مش جاهزة للإرسال`} onClose={() => setProbs(null)}>
          <ul className="probs">
            {probs.list.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </Modal>
      )}
    </>
  )
}
