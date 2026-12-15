import { useState } from 'react'
import { Header, Icon, Modal } from '../ui'
import { actions, uid, useDB } from '../lib/store'
import type { Customer } from '../lib/types'

export default function Customers() {
  const db = useDB()
  const [edit, setEdit] = useState<Customer | null>(null)
  const count = (id: string) => db.invoices.filter((i) => i.customerId === id).length

  return (
    <>
      <Header title="العملاء" sub={`${db.customers.length} عميل`}>
        <button className="btn gold sm" onClick={() => setEdit({ id: uid('c'), name: '' })}>
          <Icon n="plus" s={18} /> عميل
        </button>
      </Header>
      <div className="stack">
        {db.customers.map((c) => (
          <button key={c.id} className="row-card" onClick={() => setEdit(c)}>
            <span className="avatar">{c.name.trim()[0] ?? '؟'}</span>
            <span className="rc-main">
              <b>{c.name}</b>
              <small>{count(c.id)} فاتورة</small>
            </span>
            <span className={'code' + (c.taxId ? ' ok' : '')}>{c.taxId ?? 'بدون رقم ضريبي'}</span>
          </button>
        ))}
      </div>
      {edit && (
        <Modal title={db.customers.some((x) => x.id === edit.id) ? 'تعديل عميل' : 'عميل جديد'} onClose={() => setEdit(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (!edit.name.trim()) return
              actions.saveCustomer({ ...edit, name: edit.name.trim() })
              setEdit(null)
            }}
          >
            <label>
              اسم العميل
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} autoFocus />
            </label>
            <label>
              الرقم الضريبي (للفاتورة الإلكترونية)
              <input dir="ltr" inputMode="numeric" value={edit.taxId ?? ''} onChange={(e) => setEdit({ ...edit, taxId: e.target.value })} />
            </label>
            <label>
              العنوان
              <input value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value })} />
            </label>
            <h3 className="sub-h">عنوان العميل (مطلوب للفاتورة الإلكترونية — بالإنجليزي)</h3>
            <div className="two">
              <label>
                المحافظة
                <input dir="ltr" value={edit.governate ?? ''} onChange={(e) => setEdit({ ...edit, governate: e.target.value })} placeholder="Cairo" />
              </label>
              <label>
                المدينة / الحي
                <input dir="ltr" value={edit.regionCity ?? ''} onChange={(e) => setEdit({ ...edit, regionCity: e.target.value })} placeholder="Nasr City" />
              </label>
              <label>
                الشارع
                <input dir="ltr" value={edit.street ?? ''} onChange={(e) => setEdit({ ...edit, street: e.target.value })} />
              </label>
              <label>
                رقم المبنى
                <input dir="ltr" value={edit.buildingNumber ?? ''} onChange={(e) => setEdit({ ...edit, buildingNumber: e.target.value })} />
              </label>
            </div>
            <label>
              التليفون
              <input dir="ltr" inputMode="tel" value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} />
            </label>
            <div className="form-act">
              <button className="btn gold" type="submit">
                حفظ
              </button>
              {db.customers.some((x) => x.id === edit.id) && count(edit.id) === 0 && (
                <button
                  className="btn danger"
                  type="button"
                  onClick={() => {
                    actions.deleteCustomer(edit.id)
                    setEdit(null)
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
