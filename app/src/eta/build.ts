import type { Customer, DB, Invoice, Item } from '../lib/types.ts'

/** تقريب لخمس خانات عشرية (حد ETA) */
export const r5 = (n: number) => Number((Math.round((n + Number.EPSILON) * 1e5) / 1e5).toFixed(5))

export interface EtaDoc {
  issuer: { type: 'B'; id: string; name: string; address: Record<string, string> }
  receiver: { type: 'B'; id: string; name: string; address: Record<string, string> }
  documentType: 'i'
  documentTypeVersion: '1.0'
  dateTimeIssued: string
  taxpayerActivityCode: string
  internalId: string
  invoiceLines: EtaLine[]
  totalDiscountAmount: number
  totalSalesAmount: number
  netAmount: number
  taxTotals: { taxType: string; amount: number }[]
  totalAmount: number
  extraDiscountAmount: number
  totalItemsDiscountAmount: number
  signatures?: { signatureType: 'I'; value: string }[]
}

interface EtaLine {
  description: string
  itemType: string
  itemCode: string
  unitType: string
  quantity: number
  internalCode: string
  salesTotal: number
  total: number
  valueDifference: number
  totalTaxableFees: number
  netTotal: number
  itemsDiscount: number
  unitValue: { currencySold: 'EGP'; amountEGP: number }
  taxableItems: { taxType: string; amount: number; subType: string; rate: number }[]
}

/** أكواد الوحدات (https://sdk.invoicing.eta.gov.eg/codes/unit-types/) — الرابطة مفيش ليها كود مطابق، BE (Bundle) أقرب واحد */
const UNITS: Record<string, string> = { 'كيلو': 'KGM', 'الواحدة': 'EA', 'الرابطة': 'BE' }
export const unitCode = (it: Pick<Item, 'unit' | 'etaUnit'> | { unit: string }) =>
  ('etaUnit' in it && it.etaUnit) || UNITS[it.unit.trim()] || ''

export const itemKind = (it: Pick<Item, 'etaCode' | 'etaType'>) => it.etaType ?? (it.etaCode?.toUpperCase().startsWith('EG-') ? 'EGS' : 'GS1')

const digits = (s: string) => s.replace(/\D/g, '')

/** مشاكل بتمنع الإرسال — بالعربي عشان تتعرض للمستخدم */
export function problems(inv: Invoice, db: DB): string[] {
  const p: string[] = []
  const s = db.settings
  const e = s.eta
  const c = db.customers.find((x) => x.id === inv.customerId)
  if (digits(s.taxFile).length !== 9) p.push('الرقم الضريبي للشركة لازم يكون 9 أرقام (الإعدادات)')
  if (!e.activityCode) p.push('كود النشاط ناقص (الإعدادات ← الفاتورة الإلكترونية)')
  if (!e.governate || !e.regionCity || !e.street || !e.buildingNumber) p.push('عنوان الشركة ناقص (محافظة / مدينة / شارع / رقم مبنى)')
  if (e.branchId === '' || e.branchId == null) p.push('رقم الفرع (branchId) ناقص')
  if (!e.taxSubType) p.push('نوع الضريبة الفرعي (مثلاً V003 للمعفى) ناقص — اسأل المحاسب')
  if (!c) p.push('العميل مش متحدد')
  else {
    if (digits(c.taxId ?? '').length < 9) p.push(`الرقم الضريبي للعميل «${c.name}» ناقص`)
    if (!c.governate || !c.regionCity || !c.street || !c.buildingNumber) p.push(`عنوان العميل «${c.name}» ناقص`)
  }
  const used = inv.lines.filter((l) => l.q[0] + l.q[1] + l.q[2] > 0)
  if (!used.length) p.push('مفيش أي كميات في الفاتورة')
  const noCode: string[] = []
  const noUnit: string[] = []
  for (const l of used) {
    const it = db.items.find((x) => x.id === l.itemId)
    if (!it?.etaCode) noCode.push(l.name)
    if (!unitCode(it ?? l)) noUnit.push(`${l.name} (${l.unit})`)
  }
  if (noCode.length) p.push(`${noCode.length} صنف من غير كود ضريبي: ${noCode.join('، ')}`)
  if (noUnit.length) p.push(`${noUnit.length} صنف من غير كود وحدة: ${noUnit.join('، ')}`)
  return p
}

/** بيحوّل فاتورة التطبيق لمستند ETA v1.0 (من غير توقيع) */
export function buildDoc(inv: Invoice, db: DB, now = new Date()): EtaDoc {
  const s = db.settings
  const e = s.eta
  const c = db.customers.find((x) => x.id === inv.customerId) as Customer
  const lines: EtaLine[] = []
  for (const l of inv.lines) {
    const qty = l.q[0] + l.q[1] + l.q[2]
    if (qty <= 0) continue
    const it = db.items.find((x) => x.id === l.itemId)
    const salesTotal = r5(qty * l.price)
    const taxAmount = r5((salesTotal * e.taxRate) / 100)
    lines.push({
      description: l.name,
      itemType: it ? itemKind(it) : 'GS1',
      itemCode: it?.etaCode ?? '',
      unitType: unitCode(it ?? l),
      quantity: r5(qty),
      internalCode: l.itemId,
      salesTotal,
      total: r5(salesTotal + taxAmount),
      valueDifference: 0,
      totalTaxableFees: 0,
      netTotal: salesTotal,
      itemsDiscount: 0,
      unitValue: { currencySold: 'EGP', amountEGP: r5(l.price) },
      taxableItems: [{ taxType: e.taxType, amount: taxAmount, subType: e.taxSubType, rate: e.taxRate }],
    })
  }
  const totalSales = r5(lines.reduce((a, l) => a + l.salesTotal, 0))
  const taxTotal = r5(lines.reduce((a, l) => a + l.taxableItems[0].amount, 0))
  return {
    issuer: {
      type: 'B',
      id: digits(s.taxFile),
      name: s.company,
      address: { branchId: e.branchId, country: 'EG', governate: e.governate, regionCity: e.regionCity, street: e.street, buildingNumber: e.buildingNumber },
    },
    receiver: {
      type: 'B',
      id: digits(c.taxId ?? ''),
      name: c.name,
      address: { country: 'EG', governate: c.governate ?? '', regionCity: c.regionCity ?? '', street: c.street ?? '', buildingNumber: c.buildingNumber ?? '' },
    },
    documentType: 'i',
    documentTypeVersion: '1.0',
    dateTimeIssued: issuedAt(inv.date, now),
    taxpayerActivityCode: e.activityCode,
    internalId: String(inv.no),
    invoiceLines: lines,
    totalDiscountAmount: 0,
    totalSalesAmount: totalSales,
    netAmount: totalSales,
    taxTotals: [{ taxType: e.taxType, amount: taxTotal }],
    totalAmount: r5(totalSales + taxTotal),
    extraDiscountAmount: 0,
    totalItemsDiscountAmount: 0,
  }
}

/** UTC، ومينفعش يكون في المستقبل: لو تاريخ الفاتورة النهارده بنستخدم الوقت الحالي ناقص دقيقة */
export function issuedAt(dateISO: string, now: Date): string {
  const today = now.toISOString().slice(0, 10)
  const t = dateISO >= today ? new Date(now.getTime() - 60_000) : new Date(dateISO + 'T12:00:00Z')
  return t.toISOString().replace(/\.\d{3}Z$/, 'Z')
}
