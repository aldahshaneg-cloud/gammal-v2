/**
 * برنامج الإرسال — بيشتغل على كمبيوتر الشركة اللي فيه توكن التوقيع.
 * بيسمع على السحابة: أي فاتورة حالتها «queued» (المستخدم داس «أرسل للضرائب» في التطبيق)
 * بيحوّلها لمستند ETA، يوقّعها بالتوكن، يبعتها، وبعدين يتابع قبولها ويكتب النتيجة في السحابة.
 * بيانات الدخول للضرائب (client id / secret) بتفضل في config.json على الكمبيوتر ده بس.
 *
 * التشغيل:   node agent.ts                (شغّال دايماً)
 * فحص:      node agent.ts --check        (يسجّل دخول بس ويتأكد إن بيانات الحساب سليمة)
 * تجربة:     node agent.ts --dry 240      (يبني ويوقّع فاتورة رقم 240 ويكتب الملفات في dry/ من غير إرسال)
 */
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initializeApp } from 'firebase/app'
import { getDatabase, onValue, ref, update } from 'firebase/database'
import type { DB, Invoice } from '../app/src/lib/types.ts'
import { buildDoc, problems } from '../app/src/eta/build.ts'
import { serialize } from '../app/src/eta/serialize.ts'
import { createClient, type EtaConfig } from './client.ts'
import { pollSent, processQueued, type Deps } from './core.ts'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const dryNo = args.includes('--dry') ? Number(args[args.indexOf('--dry') + 1]) : null

interface Config {
  root: string
  eta: EtaConfig
  signer: { thumbprint: string; pfx?: string; pfxPassword?: string }
  pollSeconds?: number
}
const cfg: Config = JSON.parse(await readFile(join(here, 'config.json'), 'utf8'))

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCTDpF4MD_2b-uI0-lhmkj-MTJeUPLEoc0',
  authDomain: 'elsayde-41902.firebaseapp.com',
  databaseURL: 'https://elsayde-41902-default-rtdb.firebaseio.com',
  projectId: 'elsayde-41902',
}
const fb = getDatabase(initializeApp(FIREBASE_CONFIG))
const ROOT = cfg.root

// ===== التوقيع بالتوكن (PowerShell + شهادة ويندوز) =====
async function sign(canonical: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'eta-'))
  try {
    const inp = join(dir, 'canon.txt')
    const out = join(dir, 'sig.b64')
    await writeFile(inp, canonical, 'utf8')
    const a = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'sign.ps1'), '-InputFile', inp, '-OutFile', out]
    if (cfg.signer.pfx) a.push('-Pfx', cfg.signer.pfx, '-PfxPassword', cfg.signer.pfxPassword ?? '')
    else a.push('-Thumbprint', cfg.signer.thumbprint)
    await new Promise<void>((ok, no) => execFile('powershell.exe', a, { timeout: 120_000 }, (e, _o, se) => (e ? no(new Error(('تعذّر التوقيع: ' + (se || e.message)).trim())) : ok())))
    return (await readFile(out, 'utf8')).trim()
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// ===== قراءة وكتابة السحابة (نفس بروتوكول التطبيق: { t, v }) =====
type Rec = { t: number; v: any }
let snap: any = {}
const toDB = (): DB => {
  const col = (c: string): any[] => Object.values<Rec>(snap[c] ?? {}).map((r) => r.v).filter(Boolean)
  return { v: 2, items: col('items'), customers: col('customers'), invoices: col('invoices'), settings: snap.settings?.v }
}
async function save(inv: Invoice) {
  const t = Math.max(Date.now(), (snap.invoices?.[inv.id]?.t ?? 0) + 1)
  const clean = JSON.parse(JSON.stringify(inv))
  await update(ref(fb, ROOT), { ['invoices/' + inv.id]: { t, v: clean } })
  console.log(`فاتورة ${inv.no} ← ${inv.eta.status}${inv.eta.error ? ' — ' + inv.eta.error : ''}`)
}

const client = createClient(cfg.eta)
const deps: Deps = { sign, client, save, now: () => new Date() }

// ===== فحص الاتصال: تسجيل دخول بس، من غير إرسال أي مستند =====
if (args.includes('--check')) {
  await client.login()
  console.log('✔ تسجيل الدخول للضرائب نجح (العناوين والـ client id والـ secret سليمين).')
  process.exit(0)
}

// ===== تجربة من غير إرسال =====
if (dryNo != null) {
  await new Promise<void>((ok) => onValue(ref(fb, ROOT), (s) => { snap = s.val() ?? {}; ok() }, { onlyOnce: true }))
  const db = toDB()
  const inv = db.invoices.find((i) => i.no === dryNo)
  if (!inv) throw new Error('الفاتورة رقم ' + dryNo + ' مش موجودة')
  const probs = problems(inv, db)
  if (probs.length) {
    console.log('مشاكل بتمنع الإرسال:\n- ' + probs.join('\n- '))
    process.exit(1)
  }
  const doc = buildDoc(inv, db)
  const canonical = serialize(doc)
  doc.signatures = [{ signatureType: 'I', value: await sign(canonical) }]
  await mkdir(join(here, 'dry'), { recursive: true })
  await writeFile(join(here, 'dry', `${dryNo}.json`), JSON.stringify({ documents: [doc] }, null, 2))
  await writeFile(join(here, 'dry', `${dryNo}.canonical.txt`), canonical)
  console.log(`اتكتب agent/dry/${dryNo}.json — مراجعة بس، ماتبعتش حاجة للضرائب.`)
  process.exit(0)
}

// ===== التشغيل الدائم =====
const busy = new Set<string>()
async function tick() {
  const db = toDB()
  if (!db.settings) return
  for (const inv of db.invoices) {
    if (busy.has(inv.id)) continue
    if (inv.eta.status === 'queued') {
      busy.add(inv.id)
      processQueued(inv, db, deps).finally(() => busy.delete(inv.id))
    }
  }
}
onValue(
  ref(fb, ROOT),
  (s) => {
    snap = s.val() ?? {}
    void tick()
  },
  (e) => console.error('السحابة رفضت القراءة:', e.message),
)
setInterval(async () => {
  const db = toDB()
  for (const inv of db.invoices) if (inv.eta.status === 'sent' && !busy.has(inv.id)) await pollSent(inv, deps)
}, (cfg.pollSeconds ?? 60) * 1000)
const beat = () => update(ref(fb, ROOT), { agent: { t: Date.now() } }).catch(() => {})
setInterval(beat, 30_000)
beat()
console.log('برنامج الإرسال شغّال… (سيبه مفتوح والتوكن موصّل)')
