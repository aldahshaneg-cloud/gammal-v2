import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { createClient } from '../client.ts'
import { pollSent, processQueued, type Deps } from '../core.ts'
import { seed } from '../../app/src/lib/seed.ts'
import type { DB, Invoice } from '../../app/src/lib/types.ts'

function readyDB(): { db: DB; inv: Invoice } {
  const db = seed()
  db.settings.eta = { governate: 'Dakahlia', regionCity: 'Mansoura', street: 'El Shazly', buildingNumber: '1', branchId: '0', activityCode: '4620', taxType: 'T1', taxSubType: 'V003', taxRate: 0 }
  db.customers[0] = { ...db.customers[0], taxId: '123456789', governate: 'Cairo', regionCity: 'Nasr City', street: 'x', buildingNumber: '2' }
  db.items.forEach((it) => (it.etaCode = 'EG-1-' + it.id))
  const inv: Invoice = {
    id: 'a', no: 240, date: '2026-12-10', customerId: 'c1', eta: { status: 'queued' },
    lines: db.items.slice(0, 2).map((it) => ({ itemId: it.id, name: it.name, unit: it.unit, price: it.price, q: [4, 0, 0] })),
  }
  return { db, inv }
}

/** خادم ETA مزيّف */
async function mockEta(handler: (req: http.IncomingMessage, body: string) => { status: number; json: unknown }) {
  const seen: { url: string; auth: string; body: string }[] = []
  const srv = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      seen.push({ url: req.url ?? '', auth: String(req.headers.authorization ?? ''), body })
      const r = req.url === '/connect/token' ? { status: 200, json: { access_token: 'tok', expires_in: 3600 } } : handler(req, body)
      res.writeHead(r.status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(r.json))
    })
  })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  const url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
  return { url, seen, close: () => srv.close() }
}

test('processQueued: فاتورة سليمة بتتوقّع وتتبعت وتتحوّل sent', async () => {
  const { db, inv } = readyDB()
  const m = await mockEta(() => ({ status: 202, json: { submissionUUID: 'S1', acceptedDocuments: [{ uuid: 'U1', longId: 'L1', internalId: '240' }], rejectedDocuments: [] } }))
  const saved: Invoice[] = []
  const client = createClient({ identityUrl: m.url, apiUrl: m.url, clientId: 'id', clientSecret: 'sec' })
  const deps: Deps = { sign: async () => 'SIG', client, save: async (i) => void saved.push(i), now: () => new Date('2026-12-15T10:00:00Z') }
  await processQueued(inv, db, deps)
  m.close()
  assert.equal(saved[0].eta.status, 'sent')
  assert.equal(saved[0].eta.uuid, 'U1')
  const sub = m.seen.find((s) => s.url.includes('documentsubmissions'))!
  const doc = JSON.parse(sub.body).documents[0]
  assert.equal(doc.signatures[0].value, 'SIG')
  assert.equal(doc.signatures[0].signatureType, 'I')
  assert.equal(sub.auth, 'Bearer tok')
  assert.equal(m.seen[0].auth, 'Basic ' + Buffer.from('id:sec').toString('base64'))
})

test('processQueued: رفض من الضرائب بيتسجل بسببه', async () => {
  const { db, inv } = readyDB()
  const m = await mockEta(() => ({ status: 202, json: { acceptedDocuments: [], rejectedDocuments: [{ internalId: '240', error: { code: 'X', message: 'سبب الرفض', details: [{ message: 'تفصيلة' }] } }] } }))
  const saved: Invoice[] = []
  const client = createClient({ identityUrl: m.url, apiUrl: m.url, clientId: 'a', clientSecret: 'b' })
  await processQueued(inv, db, { sign: async () => 'S', client, save: async (i) => void saved.push(i), now: () => new Date() })
  m.close()
  assert.equal(saved[0].eta.status, 'invalid')
  assert.match(saved[0].eta.error!, /سبب الرفض.*تفصيلة/)
})

test('processQueued: بيانات ناقصة ← invalid من غير ما يبعت حاجة', async () => {
  const { db, inv } = readyDB()
  db.settings.eta.taxSubType = ''
  const saved: Invoice[] = []
  const never = { submit: async () => { throw new Error('ماينفعش') }, getDocument: async () => { throw new Error('ماينفعش') } }
  await processQueued(inv, db, { sign: async () => 'S', client: never, save: async (i) => void saved.push(i), now: () => new Date() })
  assert.equal(saved[0].eta.status, 'invalid')
  assert.match(saved[0].eta.error!, /V003|الفرعي/)
})

test('processQueued: خطأ شبكة مؤقت ← draft (مفيش إرسال تلقائي متكرر)', async () => {
  const { db, inv } = readyDB()
  const saved: Invoice[] = []
  const bad = { submit: async () => { throw new Error('مفيش نت') }, getDocument: async () => ({ status: 'x', errors: [] }) }
  await processQueued(inv, db, { sign: async () => 'S', client: bad, save: async (i) => void saved.push(i), now: () => new Date() })
  assert.equal(saved[0].eta.status, 'draft')
  assert.equal(saved[0].eta.error, 'مفيش نت')
})

test('pollSent: valid / invalid بأسبابه', async () => {
  const { inv } = readyDB()
  const sent: Invoice = { ...inv, eta: { status: 'sent', uuid: 'U1' } }
  const out: Invoice[] = []
  const mk = (status: string, errors: string[] = []): Deps => ({ sign: async () => '', client: { submit: async () => ({}), getDocument: async () => ({ status, errors }) }, save: async (i) => void out.push(i), now: () => new Date() })
  await pollSent(sent, mk('valid'))
  await pollSent(sent, mk('invalid', ['خطأ أ', 'خطأ ب']))
  await pollSent(sent, mk('submitted'))
  assert.equal(out.length, 2)
  assert.equal(out[0].eta.status, 'valid')
  assert.equal(out[1].eta.status, 'invalid')
  assert.equal(out[1].eta.error, 'خطأ أ | خطأ ب')
})

test('client: فشل الدخول برسالة واضحة', async () => {
  const srv = http.createServer((_q, r) => { r.writeHead(400, { 'Content-Type': 'application/json' }); r.end('{"error":"invalid_client"}') })
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok))
  const u = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
  await assert.rejects(createClient({ identityUrl: u, apiUrl: u, clientId: 'a', clientSecret: 'b' }).login(), /invalid_client/)
  srv.close()
})
