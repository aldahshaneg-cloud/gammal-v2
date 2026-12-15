import { useSyncExternalStore } from 'react'
import { initializeApp } from 'firebase/app'
import { getDatabase, onValue, ref, update, get } from 'firebase/database'
import type { Customer, DB, Invoice, Item, Settings } from './types'
import { seed } from './seed'
import { num, todayISO } from './calc'

/*
 * التخزين: السحابة (Firebase Realtime Database) هي الأساس والمشتركة بين تليفونك وتليفون عم جمال.
 * نسخة على الجهاز (localStorage) بتخلي البرنامج يفتح فوراً ويشتغل من غير نت، وأول ما النت يرجع بيتزامن.
 * كل سجل (فاتورة / صنف / عميل) بيتخزن لوحده: { t: وقت آخر تعديل, v: البيانات } والأحدث يكسب.
 */
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCTDpF4MD_2b-uI0-lhmkj-MTJeUPLEoc0',
  authDomain: 'elsayde-41902.firebaseapp.com',
  databaseURL: 'https://elsayde-41902-default-rtdb.firebaseio.com',
  projectId: 'elsayde-41902',
  storageBucket: 'elsayde-41902.firebasestorage.app',
  messagingSenderId: '693376514392',
  appId: '1:693376514392:web:239878315914b1365d0d2d',
}
// وقت التطوير بيكتب في مكان منفصل عشان بيانات عم جمال الحقيقية متتلخبطش
const ROOT = import.meta.env.DEV ? 'fatora_v2_dev' : 'fatora_v2'
const LS_DB = ROOT + ':db'
const LS_META = ROOT + ':meta'

type Coll = 'items' | 'customers' | 'invoices'
const COLLS: Coll[] = ['items', 'customers', 'invoices']

function jget<T>(k: string, d: T): T {
  try {
    const r = localStorage.getItem(k)
    return r ? (JSON.parse(r) as T) : d
  } catch {
    return d
  }
}
const jset = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v))
  } catch {
    /* التخزين ممتلئ */
  }
}

/** إعدادات قديمة ما فيهاش بيانات الفاتورة الإلكترونية — بنكمّلها بالافتراضي */
const fixSettings = (st: Settings): Settings => ({ ...seed().settings, ...st, eta: { ...seed().settings.eta, ...(st?.eta ?? {}) } })
let db: DB = jget<DB | null>(LS_DB, null) ?? seed()
db = { ...db, settings: fixSettings(db.settings) }
/** مفتاح السجل ← وقت آخر تعديل. البيانات الأولية (seed) وقتها 1 فأي حاجة في السحابة بتكسبها */
let meta: Record<string, number> = jget(LS_META, {})
if (!localStorage.getItem(LS_DB)) {
  for (const c of COLLS) for (const o of db[c]) meta[`${c}/${o.id}`] = 1
  meta['settings'] = 1
}
const dirty = new Set<string>()
const subs = new Set<() => void>()
const notify = () => subs.forEach((f) => f())

function persist() {
  jset(LS_DB, db)
  jset(LS_META, meta)
}

// ===== حالة المزامنة =====
export type SyncState = { text: string; tone: 'ok' | 'wait' | 'off' | 'err' }
let sync: SyncState = { text: 'بيتوصل…', tone: 'wait' }
const setSync = (text: string, tone: SyncState['tone']) => {
  sync = { text, tone }
  notify()
}
let online = false
let busy = false
let pushTimer = 0
const refresh = () => {
  if (!fbDb) return
  if (!online) setSync('مفيش نت — محفوظ على الجهاز', 'off')
  else if (busy || dirty.size) setSync('بيرفع…', 'wait')
  else setSync('متزامن', 'ok')
}

let fbDb: ReturnType<typeof getDatabase> | null = null
let agentBeat = 0

function valueOf(key: string): unknown {
  if (key === 'settings') return db.settings
  const [c, id] = key.split('/') as [Coll, string]
  return db[c].find((o) => o.id === id) ?? null
}

function touch(key: string) {
  meta[key] = Math.max(Date.now(), (meta[key] ?? 0) + 1)
  dirty.add(key)
  persist()
  notify()
  clearTimeout(pushTimer)
  pushTimer = window.setTimeout(push, 700)
  refresh()
}

function push() {
  if (!fbDb || !dirty.size) return refresh()
  const keys = [...dirty]
  dirty.clear()
  const u: Record<string, unknown> = {}
  // JSON بيشيل undefined اللي Firebase مبيقبلوش
  for (const k of keys) u[k] = { t: meta[k], v: JSON.parse(JSON.stringify(valueOf(k) ?? null)) }
  busy = true
  refresh()
  update(ref(fbDb, ROOT), u).then(
    () => {
      busy = false
      refresh()
    },
    (e) => {
      busy = false
      keys.forEach((k) => dirty.add(k))
      setSync('ماتحفظش على السحابة: ' + (e as Error).message, 'err')
    },
  )
}

type Snap = Partial<Record<Coll | 'settings', any>>
function onSnap(d: Snap) {
  let changed = false
  const seen = new Set<string>()
  const apply = (key: string, rec: { t: number; v: any } | undefined) => {
    if (!rec) return
    seen.add(key)
    const lt = meta[key] ?? 0
    if (rec.t > lt) {
      meta[key] = rec.t
      changed = true
      if (key === 'settings') {
        if (rec.v) db = { ...db, settings: fixSettings(rec.v) }
      } else {
        const [c, id] = key.split('/') as [Coll, string]
        const rest = (db[c] as { id: string }[]).filter((o) => o.id !== id)
        db = { ...db, [c]: rec.v ? [...rest, rec.v] : rest } as DB
      }
    } else if (rec.t < lt) dirty.add(key)
  }
  for (const c of COLLS) for (const id of Object.keys(d?.[c] ?? {})) apply(`${c}/${id}`, d[c][id])
  apply('settings', d?.settings)
  // اللي على الجهاز وناقص من السحابة (أول مرة، أو اتعمل والنت قاطع)
  for (const c of COLLS) for (const o of db[c]) if (!seen.has(`${c}/${o.id}`) && (meta[`${c}/${o.id}`] ?? 0) > 1) dirty.add(`${c}/${o.id}`)
  if (!seen.has('settings') && (meta['settings'] ?? 0) > 1) dirty.add('settings')
  if (changed) {
    db = { ...db }
    persist()
    notify()
  }
  push()
  refresh()
}

function startSync() {
  try {
    const app = initializeApp(FIREBASE_CONFIG)
    fbDb = getDatabase(app)
    onValue(ref(fbDb, '.info/connected'), (s) => {
      online = !!s.val()
      refresh()
    })
    onValue(ref(fbDb, ROOT + '/agent'), (s) => {
      agentBeat = s.val()?.t ?? 0
      notify()
    })
    onValue(
      ref(fbDb, ROOT),
      (s) => onSnap(s.val() ?? {}),
      (e) => setSync('السحابة رفضت القراءة: ' + e.message, 'err'),
    )
  } catch (e) {
    setSync('مشكلة في الاتصال: ' + (e as Error).message, 'err')
  }
}
startSync()

// ===== الواجهة للشاشات =====
export const useDB = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => db,
  )
export const useSync = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => sync,
  )

/** وقت آخر نبضة من برنامج الإرسال على كمبيوتر الشركة (0 = عمره ما اشتغل) */
export const useAgentBeat = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => agentBeat,
  )

export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

function put<T extends { id: string }>(c: Coll, o: T) {
  const list = db[c] as unknown as T[]
  const next = list.some((x) => x.id === o.id) ? list.map((x) => (x.id === o.id ? o : x)) : [...list, o]
  db = { ...db, [c]: next } as DB
  touch(`${c}/${o.id}`)
}
function del(c: Coll, id: string) {
  db = { ...db, [c]: (db[c] as { id: string }[]).filter((x) => x.id !== id) } as DB
  touch(`${c}/${id}`) // valueOf بترجع null = حذف في السحابة
}

export const actions = {
  saveInvoice: (inv: Invoice) => put('invoices', inv),
  deleteInvoice: (id: string) => del('invoices', id),
  newInvoice(copyFrom?: Invoice): Invoice {
    const no = Math.max(0, ...db.invoices.map((i) => i.no)) + 1
    const base = copyFrom ?? [...db.invoices].sort((a, b) => b.no - a.no)[0]
    const inv: Invoice = {
      id: uid('inv-'),
      no,
      date: todayISO(),
      customerId: base?.customerId ?? db.customers[0]?.id ?? '',
      // الأسعار الحالية من قائمة الأصناف، والكميات صفر
      lines: db.items.map((it) => ({ itemId: it.id, name: it.name, unit: it.unit, price: it.price, q: [0, 0, 0] })),
      eta: { status: 'none' },
    }
    put('invoices', inv)
    return inv
  },
  saveItem: (it: Item) => put('items', it),
  deleteItem: (id: string) => del('items', id),
  saveCustomer: (c: Customer) => put('customers', c),
  deleteCustomer: (id: string) => del('customers', id),
  saveSettings(s: Settings) {
    db = { ...db, settings: s }
    touch('settings')
  },
  exportJSON: () => JSON.stringify(db),

  /** استرجاع نسخة ملف (جديدة v2 أو من البرنامج القديم) */
  importJSON(text: string): string {
    const d = JSON.parse(text)
    if (d?.v === 2) {
      for (const c of COLLS) for (const o of d[c] as { id: string }[]) put(c, o as any)
      actions.saveSettings(d.settings)
      return `اتسترجعت نسخة كاملة: ${d.invoices.length} فاتورة`
    }
    if (d?.inv_archive) return importLegacy(d.inv_archive)
    throw new Error('الملف ده مش نسخة صحيحة')
  },

  /** بيسحب فواتير البرنامج القديم من Firebase (fatora/arch) ويحوّلها للشكل الجديد */
  async importLegacyCloud(): Promise<string> {
    if (!fbDb) throw new Error('مفيش اتصال بالسحابة')
    const snap = await get(ref(fbDb, 'fatora/arch'))
    const raw = (snap.val() ?? {}) as Record<string, { v: string | null }>
    const arch: Record<string, unknown> = {}
    for (const k of Object.keys(raw)) if (raw[k]?.v) arch[decodeURIComponent(k)] = JSON.parse(raw[k].v!)
    if (!Object.keys(arch).length) throw new Error('مفيش فواتير قديمة على السحابة')
    return importLegacy(arch)
  },
}

const clean = (s: string) => s.replace(/[.…]{2,}/g, '').replace(/\s+/g, ' ').trim()

function legacyDate(t: string): string {
  const p = String(t).replace(/\s/g, '').split('/')
  if (p.length !== 3) return todayISO()
  const [y, d, m] = p // الصيغة القديمة: سنة/يوم/شهر
  const pad = (n: string) => n.padStart(2, '0')
  return `${y}-${pad(m)}-${pad(d)}`
}

function importLegacy(arch: Record<string, any>): string {
  let added = 0
  let updated = 0
  for (const key of Object.keys(arch)) {
    const o = arch[key]
    if (!o || o.combined || !Array.isArray(o.rows)) continue
    const no = parseInt(String(o.no), 10)
    if (!Number.isFinite(no)) continue
    const cname = clean(o.cust || '') || 'عميل بدون اسم'
    let c = db.customers.find((x) => x.name === cname)
    if (!c) {
      c = { id: uid('c'), name: cname }
      put('customers', c)
    }
    const lines = o.rows.map((r: any) => {
      let it = db.items.find((x) => x.name === r.name)
      if (!it) {
        it = { id: uid('i'), name: r.name, unit: r.unit || 'كيلو', price: num(r.price), group: 'fruit' as const }
        put('items', it)
      }
      const q = [0, 1, 2].map((k) => num(r.q?.[k]))
      return { itemId: it.id, name: r.name, unit: r.unit || it.unit, price: num(r.price), q: q as [number, number, number] }
    })
    const old = db.invoices.find((x) => x.no === no)
    put('invoices', { id: old?.id ?? 'inv-' + no, no, date: legacyDate(o.date), customerId: c.id, lines, eta: old?.eta ?? { status: 'none' } })
    if (old) updated++
    else added++
  }
  return `استوردت ${added} فاتورة جديدة وحدّثت ${updated}`
}
