import { useState } from 'react'
import { Header, Icon, Modal } from '../ui'
import { actions, uid, useDB } from '../lib/store'
import { money, num } from '../lib/calc'
import type { Item } from '../lib/types'

export default function Items() {
  const db = useDB()
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Item | null>(null)
  const list = db.items.filter((i) => !q.trim() || i.name.includes(q.trim()))
  const noCode = db.items.filter((i) => !i.etaCode).length

  return (
    <>
      <Header title="الأصناف" sub={`${db.items.length} صنف · ${noCode} من غير كود ضريبي`}>
        <button className="btn gold sm" onClick={() => setEdit({ id: uid('i'), name: '', unit: 'كيلو', price: 0, group: 'fruit' })}>
          <Icon n="plus" s={18} /> صنف
        </button>
      </Header>
      <label className="search">
        <Icon n="search" s={18} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن صنف" />
      </label>
      <p className="note">تعديل السعر هنا بيطبق على الفواتير الجديدة بس. الفواتير القديمة بتحتفظ بسعرها.</p>
      <div className="stack tight">
        {list.map((it) => (
          <button key={it.id} className="row-card" onClick={() => setEdit(it)}>
            <span className={'dot ' + it.group} />
            <span className="rc-main">
              <b>{it.name}</b>
              <small>{it.unit}</small>
            </span>
            <span className={'code' + (it.etaCode ? ' ok' : '')}>{it.etaCode ?? 'بدون كود'}</span>
            <b className="num">{money(it.price)}</b>
          </button>
        ))}
      </div>
      {edit && (
        <Modal title={db.items.some((x) => x.id === edit.id) ? 'تعديل صنف' : 'صنف جديد'} onClose={() => setEdit(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!edit.name.trim()) return
              actions.saveItem({ ...edit, name: edit.name.trim(), etaCode: edit.etaCode?.trim() || undefined })
              setEdit(null)
            }}
          >
            <label>
              الاسم
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
            </label>
            <div className="two">
              <label>
                الوحدة
                <input value={edit.unit} onChange={(e) => setEdit({ ...edit, unit: e.target.value })} />
              </label>
              <label>
                السعر
                <input className="num" inputMode="decimal" defaultValue={edit.price || ''} onChange={(e) => setEdit({ ...edit, price: num(e.target.value) })} />
              </label>
            </div>
            <label>
              النوع
              <select value={edit.group} onChange={(e) => setEdit({ ...edit, group: e.target.value as Item['group'] })}>
                <option value="fruit">فاكهة</option>
                <option value="veg">خضار</option>
              </select>
            </label>
            <label>
              كود الصنف عند الضرائب (GS1 / EGS)
              <input dir="ltr" value={edit.etaCode ?? ''} onChange={(e) => setEdit({ ...edit, etaCode: e.target.value })} placeholder="EG-582010136-..." />
            </label>
            <div className="two">
              <label>
                نوع الكود
                <select value={edit.etaType ?? ''} onChange={(e) => setEdit({ ...edit, etaType: (e.target.value || undefined) as Item['etaType'] })}>
                  <option value="">تلقائي</option>
                  <option value="GS1">GS1</option>
                  <option value="EGS">EGS</option>
                </select>
              </label>
              <label>
                كود الوحدة (KGM = كيلو)
                <input dir="ltr" value={edit.etaUnit ?? ''} onChange={(e) => setEdit({ ...edit, etaUnit: e.target.value || undefined })} placeholder="تلقائي" />
              </label>
            </div>
            <div className="form-act">
              <button className="btn gold" type="submit">
                حفظ
              </button>
              {db.items.some((x) => x.id === edit.id) && (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => {
                    if (confirm(`تحذف «${edit.name}»؟`)) {
                      actions.deleteItem(edit.id)
                      setEdit(null)
                    }
                  }}
                >
                  حذف
                </button>
              )}
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
