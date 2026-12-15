import { useEffect, useState } from 'react'
import { Icon } from './ui'
import { actions } from './lib/store'
import Home from './screens/Home'
import InvoiceList from './screens/InvoiceList'
import Editor from './screens/Editor'
import Preview from './screens/Preview'
import Items from './screens/Items'
import Customers from './screens/Customers'
import Eta from './screens/Eta'
import SettingsScreen from './screens/Settings'

export const go = (path: string) => {
  location.hash = path
}

function useRoute() {
  const [h, setH] = useState(location.hash.slice(1) || '/')
  useEffect(() => {
    const f = () => {
      setH(location.hash.slice(1) || '/')
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return h.split('/').filter(Boolean)
}

const TABS = [
  { p: '', l: 'الرئيسية', i: 'home' },
  { p: 'list', l: 'الفواتير', i: 'doc' },
  { p: 'eta', l: 'الضرائب', i: 'tax' },
  { p: 'items', l: 'الأصناف', i: 'box' },
  { p: 'customers', l: 'العملاء', i: 'users' },
]

export default function App() {
  const [r0 = '', r1] = useRoute()
  const full = r0 === 'invoice' || r0 === 'preview'

  let screen
  if (r0 === 'invoice' && r1) screen = <Editor id={r1} />
  else if (r0 === 'preview' && r1) screen = <Preview id={r1} />
  else if (r0 === 'list') screen = <InvoiceList />
  else if (r0 === 'eta') screen = <Eta />
  else if (r0 === 'items') screen = <Items />
  else if (r0 === 'customers') screen = <Customers />
  else if (r0 === 'settings') screen = <SettingsScreen />
  else screen = <Home />

  const newInvoice = () => {
    const inv = actions.newInvoice()
    go('/invoice/' + inv.id)
  }

  return (
    <div className={'app' + (full ? ' full' : '')}>
      <nav className="rail" aria-label="التنقل">
        <div className="brand">
          <span className="bn">الصعيدي</span>
          <span className="bs">للخضار والفاكهة</span>
        </div>
        <button className="new-btn" onClick={newInvoice}>
          <Icon n="plus" /> فاتورة جديدة
        </button>
        {TABS.map((t) => (
          <a key={t.p} href={'#/' + t.p} className={'tab' + (r0 === t.p ? ' on' : '')}>
            <Icon n={t.i} />
            <span>{t.l}</span>
          </a>
        ))}
        <span className="grow" />
        <a href="#/settings" className={'tab' + (r0 === 'settings' ? ' on' : '')}>
          <Icon n="gear" />
          <span>الإعدادات</span>
        </a>
      </nav>
      <main className="main">{screen}</main>
      {!full && (
        <>
          <button className="fab" onClick={newInvoice} aria-label="فاتورة جديدة">
            <Icon n="plus" s={26} />
          </button>
          <nav className="bottom" aria-label="التنقل">
            {TABS.map((t) => (
              <a key={t.p} href={'#/' + t.p} className={'tab' + (r0 === t.p ? ' on' : '')}>
                <Icon n={t.i} s={21} />
                <span>{t.l}</span>
              </a>
            ))}
          </nav>
        </>
      )}
    </div>
  )
}
