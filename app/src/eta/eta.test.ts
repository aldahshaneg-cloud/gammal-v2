import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serialize } from './serialize.ts'
import { buildDoc, issuedAt, problems, r5 } from './build.ts'
import { seed } from '../lib/seed.ts'
import type { DB, Invoice } from '../lib/types.ts'

test('serialize: أسماء كبيرة، قيم بين علامات تنصيص، ومصفوفة باسمها قبل كل عنصر', () => {
  const doc = { issuer: { address: { branchId: '1' } }, rate: 7, items: [{ a: 'x' }, { a: 'y' }], total: 5191.5 }
  assert.equal(serialize(doc), '"ISSUER""ADDRESS""BRANCHID""1""RATE""7""ITEMS""ITEMS""A""x""ITEMS""A""y""TOTAL""5191.5"')
})

test('serialize: بيتجاهل undefined وبيحافظ على ترتيب الخصائص', () => {
  assert.equal(serialize({ b: 1, a: undefined, c: 'z' }), '"B""1""C""z"')
})

test('r5: خمس خانات من غير ذيل عائم', () => {
  assert.equal(r5(0.1 + 0.2), 0.3)
  assert.equal(r5(1.234567), 1.23457)
  assert.equal(JSON.stringify(r5(58.5 * 3)), '175.5')
})

test('issuedAt: النهارده = دلوقتي ناقص دقيقة، وقديم = 12 ظهراً UTC', () => {
  const now = new Date('2026-12-15T10:30:00Z')
  assert.equal(issuedAt('2026-12-15', now), '2026-12-15T10:29:00Z')
  assert.equal(issuedAt('2026-12-10', now), '2026-12-10T12:00:00Z')
})

function ready(): { db: DB; inv: Invoice } {
  const db = seed()
  db.settings.eta = { governate: 'Dakahlia', regionCity: 'Mansoura', street: 'El Shazly', buildingNumber: '1', branchId: '0', activityCode: '4620', taxType: 'T1', taxSubType: 'V003', taxRate: 0 }
  db.customers[0] = { ...db.customers[0], taxId: '123456789', governate: 'Cairo', regionCity: 'Nasr City', street: 'x', buildingNumber: '2' }
  db.items.forEach((it) => (it.etaCode = 'EG-582010136-' + it.id))
  const inv: Invoice = {
    id: 'a', no: 240, date: '2026-12-10', customerId: 'c1', eta: { status: 'none' },
    lines: db.items.slice(0, 3).map((it, i) => ({ itemId: it.id, name: it.name, unit: it.unit, price: it.price, q: [i === 0 ? 10 : 0, i === 0 ? 5.5 : 0, 0] })),
  }
  return { db, inv }
}

test('problems: الفاتورة الكاملة من غير مشاكل، والناقصة بتتعدّ', () => {
  const { db, inv } = ready()
  assert.deepEqual(problems(inv, db), [])
  const empty = seed()
  assert.ok(problems({ ...inv, lines: [] }, empty).length >= 5)
})

test('buildDoc: المجاميع بتتطابق مع قواعد ETA', () => {
  const { db, inv } = ready()
  const d = buildDoc(inv, db, new Date('2026-12-15T10:00:00Z'))
  assert.equal(d.documentType, 'i')
  assert.equal(d.documentTypeVersion, '1.0')
  assert.equal(d.issuer.id, '582010136')
  assert.equal(d.invoiceLines.length, 1)
  const l = d.invoiceLines[0]
  assert.equal(l.quantity, 15.5)
  assert.equal(l.unitType, 'KGM')
  assert.equal(l.salesTotal, r5(15.5 * 31.5))
  assert.equal(d.totalSalesAmount, l.salesTotal)
  assert.equal(d.netAmount, d.totalSalesAmount)
  assert.equal(d.totalAmount, r5(d.netAmount + d.taxTotals[0].amount))
  assert.equal(d.dateTimeIssued, '2026-12-10T12:00:00Z')
})

test('buildDoc + serialize: الناتج ثابت (نفس الفاتورة تدّي نفس النص)', () => {
  const { db, inv } = ready()
  const now = new Date('2026-12-15T10:00:00Z')
  assert.equal(serialize(buildDoc(inv, db, now)), serialize(buildDoc(inv, db, now)))
  assert.ok(serialize(buildDoc(inv, db, now)).startsWith('"ISSUER""TYPE""B""ID""582010136"'))
})
