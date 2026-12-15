/** none: لم تُجهَّز · queued: مستنية برنامج الإرسال · sent: اتبعتت وقيد المراجعة · valid/invalid: رد الضرائب */
export type EtaStatus = 'none' | 'draft' | 'queued' | 'sent' | 'valid' | 'invalid' | 'cancelled'

export interface Item {
  id: string
  name: string
  unit: string
  price: number
  group: 'fruit' | 'veg'
  /** كود الصنف عند مصلحة الضرائب (GS1 / EGS) */
  etaCode?: string
  /** GS1 أو EGS (الافتراضي GS1 إلا لو الكود بيبدأ بـ EG-) */
  etaType?: 'GS1' | 'EGS'
  /** كود الوحدة عند الضرائب، مثلاً KGM — لو فاضي بيتحدد من اسم الوحدة */
  etaUnit?: string
}

export interface Customer {
  id: string
  name: string
  taxId?: string
  address?: string
  phone?: string
  governate?: string
  regionCity?: string
  street?: string
  buildingNumber?: string
}

export interface Line {
  itemId: string
  name: string
  unit: string
  price: number
  /** كميات الفروع بالترتيب */
  q: [number, number, number]
}

export interface Invoice {
  id: string
  no: number
  /** yyyy-mm-dd */
  date: string
  customerId: string
  lines: Line[]
  eta: { status: EtaStatus; uuid?: string; longId?: string; submissionUUID?: string; error?: string; sentAt?: number }
}

export interface Settings {
  company: string
  tagline: string
  address: string
  taxFile: string
  commercialReg: string
  phones: string[]
  branches: [string, string, string]
  whatsapp: string
  /** بيانات الفاتورة الإلكترونية */
  eta: EtaSettings
}

export interface EtaSettings {
  governate: string
  regionCity: string
  street: string
  buildingNumber: string
  branchId: string
  /** كود النشاط (4 أرقام) */
  activityCode: string
  taxType: string
  /** مثلاً V003 للمعفى — لازم المحاسب يأكده */
  taxSubType: string
  taxRate: number
}

export interface DB {
  v: 2
  items: Item[]
  customers: Customer[]
  invoices: Invoice[]
  settings: Settings
}
