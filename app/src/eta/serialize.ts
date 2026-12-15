/*
 * التسلسل القياسي (canonical serialization) لمستند ETA قبل التوقيع.
 * المصدر: https://sdk.invoicing.eta.gov.eg/document-serialization-approach
 *  - بيمشي من جذر المستند (مش من مصفوفة documents)
 *  - أسماء الخصائص كلها UPPERCASE
 *  - الأسماء والقيم البسيطة بين "" والقيم زي ما هي من غير تنسيق
 *  - المصفوفة: اسمها مرة قبلها، وبعدين اسمها قبل كل عنصر
 *  - من غير مسافات ولا فواصل، وترتيب الخصائص هو ترتيب المستند
 * ملاحظة: الأرقام بتتحول بـ JSON.stringify، ولازم نفس الأرقام تتبعت في الـ JSON بالظبط.
 */
export function serialize(value: unknown): string {
  if (Array.isArray(value)) throw new Error('المصفوفة لازم تتسلسل من خلال خاصية أبوها')
  if (value !== null && typeof value === 'object') {
    let out = ''
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue
      const name = JSON.stringify(k.toUpperCase())
      out += name
      if (Array.isArray(v)) {
        for (const el of v) out += name + serialize(el)
      } else {
        out += serialize(v)
      }
    }
    return out
  }
  if (typeof value === 'number') return '"' + JSON.stringify(value) + '"'
  return '"' + String(value) + '"'
}
