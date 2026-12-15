import { buildDoc, problems } from '../app/src/eta/build.ts'
import { serialize } from '../app/src/eta/serialize.ts'
import type { DB, Invoice } from '../app/src/lib/types.ts'
import type { EtaClient } from './client.ts'

export interface Deps {
  /** بيوقّع النص المتسلسل ويرجّع التوقيع Base64 */
  sign(canonical: string): Promise<string>
  client: Pick<EtaClient, 'submit' | 'getDocument'>
  /** بيكتب الفاتورة المحدّثة في السحابة */
  save(inv: Invoice): Promise<void>
  now(): Date
}

const withEta = (inv: Invoice, eta: Invoice['eta']): Invoice => ({ ...inv, eta })

/** فاتورة حالتها queued: تتراجع، تتحوّل، تتوقّع، تتبعت */
export async function processQueued(inv: Invoice, db: DB, d: Deps): Promise<void> {
  const probs = problems(inv, db)
  if (probs.length) return d.save(withEta(inv, { status: 'invalid', error: 'بيانات ناقصة: ' + probs.join(' — ') }))
  try {
    const doc = buildDoc(inv, db, d.now())
    const value = await d.sign(serialize(doc))
    doc.signatures = [{ signatureType: 'I', value }]
    const res = await d.client.submit(doc)
    if (res.accepted) {
      return d.save(withEta(inv, { status: 'sent', uuid: res.accepted.uuid, longId: res.accepted.longId, submissionUUID: res.submissionUUID, sentAt: d.now().getTime() }))
    }
    return d.save(withEta(inv, { status: 'invalid', error: res.rejected?.error || 'الضرائب رفضت المستند من غير سبب واضح' }))
  } catch (e) {
    // خطأ مؤقت (نت / توكن) — بنرجّعها draft عشان المستخدم يدوس إرسال تاني، ومنكررش الإرسال لوحدنا
    return d.save(withEta(inv, { status: 'draft', error: (e as Error).message }))
  }
}

/** فاتورة اتبعتت: نسأل الضرائب لو اتقبلت */
export async function pollSent(inv: Invoice, d: Deps): Promise<void> {
  if (!inv.eta.uuid) return
  try {
    const info = await d.client.getDocument(inv.eta.uuid)
    if (info.status === 'valid') return d.save(withEta(inv, { ...inv.eta, status: 'valid', error: undefined }))
    if (info.status === 'invalid' || info.status === 'rejected')
      return d.save(withEta(inv, { ...inv.eta, status: 'invalid', error: info.errors.join(' | ') || 'الضرائب رفضت المستند' }))
    if (info.status === 'cancelled') return d.save(withEta(inv, { ...inv.eta, status: 'cancelled' }))
  } catch {
    /* هنجرب في الدورة الجاية */
  }
}
