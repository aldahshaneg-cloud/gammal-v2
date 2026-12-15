import { useRef, useState } from 'react'
import { Header, Icon } from '../ui'
import { actions, useDB } from '../lib/store'
import { go } from '../App'
import type { Settings } from '../lib/types'

export default function SettingsScreen() {
  const db = useDB()
  const [s, setS] = useState<Settings>(db.settings)
  const [msg, setMsg] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const set = (p: Partial<Settings>) => setS({ ...s, ...p })
  const setE = (p: Partial<Settings['eta']>) => setS({ ...s, eta: { ...s.eta, ...p } })

  const run = async (f: () => Promise<string> | string) => {
    setMsg('…')
    try {
      setMsg(await f())
    } catch (e) {
      setMsg('⚠ ' + (e as Error).message)
    }
  }
  const backup = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([actions.exportJSON()], { type: 'application/json' }))
    a.download = 'نسخة-الصعيدي-' + new Date().toISOString().slice(0, 10) + '.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1500)
  }

  return (
    <>
      <Header title="الإعدادات" back={() => go('/')} />
      <form
        className="card form"
        onSubmit={(e) => {
          e.preventDefault()
          actions.saveSettings({ ...s, phones: s.phones.filter(Boolean) })
          setMsg('اتحفظت')
        }}
      >
        <h2 className="h2">بيانات الشركة</h2>
        <label>
          اسم صاحب الشركة
          <input value={s.company} onChange={(e) => set({ company: e.target.value })} />
        </label>
        <label>
          النشاط
          <input value={s.tagline} onChange={(e) => set({ tagline: e.target.value })} />
        </label>
        <label>
          العنوان
          <input value={s.address} onChange={(e) => set({ address: e.target.value })} />
        </label>
        <div className="two">
          <label>
            الرقم الضريبي (ب.ض)
            <input dir="ltr" value={s.taxFile} onChange={(e) => set({ taxFile: e.target.value })} />
          </label>
          <label>
            السجل التجاري (س.ت)
            <input dir="ltr" value={s.commercialReg} onChange={(e) => set({ commercialReg: e.target.value })} />
          </label>
        </div>
        <label>
          التليفونات (واحد في كل سطر)
          <textarea dir="ltr" rows={2} value={s.phones.join('\n')} onChange={(e) => set({ phones: e.target.value.split('\n') })} />
        </label>
        <label>
          أسماء الفروع
          <div className="three">
            {[0, 1, 2].map((k) => (
              <input key={k} value={s.branches[k]} onChange={(e) => set({ branches: s.branches.map((b, j) => (j === k ? e.target.value : b)) as Settings['branches'] })} />
            ))}
          </div>
        </label>
        <h2 className="h2">الفاتورة الإلكترونية</h2>
        <p className="note">البيانات دي بتتبعت للضرائب زي ما هي، فاكتبها بالإنجليزي زي ما هي مسجلة على بوابة الضرائب، وراجعها مع المحاسب.</p>
        <div className="two">
          <label>
            المحافظة
            <input dir="ltr" value={s.eta.governate} onChange={(e) => setE({ governate: e.target.value })} />
          </label>
          <label>
            المدينة
            <input dir="ltr" value={s.eta.regionCity} onChange={(e) => setE({ regionCity: e.target.value })} />
          </label>
          <label>
            الشارع
            <input dir="ltr" value={s.eta.street} onChange={(e) => setE({ street: e.target.value })} />
          </label>
          <label>
            رقم المبنى
            <input dir="ltr" value={s.eta.buildingNumber} onChange={(e) => setE({ buildingNumber: e.target.value })} />
          </label>
          <label>
            رقم الفرع (branchId)
            <input dir="ltr" value={s.eta.branchId} onChange={(e) => setE({ branchId: e.target.value })} />
          </label>
          <label>
            كود النشاط (4 أرقام)
            <input dir="ltr" inputMode="numeric" value={s.eta.activityCode} onChange={(e) => setE({ activityCode: e.target.value })} />
          </label>
          <label>
            نوع الضريبة
            <input dir="ltr" value={s.eta.taxType} onChange={(e) => setE({ taxType: e.target.value })} />
          </label>
          <label>
            النوع الفرعي (مثلاً V003)
            <input dir="ltr" value={s.eta.taxSubType} onChange={(e) => setE({ taxSubType: e.target.value })} />
          </label>
          <label>
            نسبة الضريبة %
            <input dir="ltr" inputMode="decimal" value={s.eta.taxRate} onChange={(e) => setE({ taxRate: Number(e.target.value.replace(',', '.')) || 0 })} />
          </label>
        </div>
        <div className="form-act">
          <button className="btn gold" type="submit">
            حفظ
          </button>
        </div>
      </form>

      <section className="card">
        <h2 className="h2">البيانات</h2>
        <p className="note">البيانات بتتحفظ على السحابة وبتظهر على كل التليفونات تلقائياً.</p>
        <div className="actions wrap">
          <button className="btn" onClick={() => run(() => actions.importLegacyCloud())}>
            <Icon n="download" s={18} /> هات الفواتير القديمة من السحابة
          </button>
          <button className="btn" onClick={backup}>
            <Icon n="download" s={18} /> نسخة احتياطية
          </button>
          <button className="btn" onClick={() => file.current?.click()}>
            <Icon n="upload" s={18} /> استرجاع نسخة
          </button>
          <button className="btn ghost" onClick={() => go('/preview/sample')}>
            شكل الفاتورة التجريبية
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            f.text().then((t) => run(() => actions.importJSON(t)))
            e.target.value = ''
          }}
        />
        {msg && <p className="msg">{msg}</p>}
      </section>
    </>
  )
}
