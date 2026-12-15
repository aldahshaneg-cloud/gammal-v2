/** عميل بسيط لواجهة الفاتورة الإلكترونية (ETA). العناوين (identityUrl / apiUrl) بتتاخد من config.json — من بوابة ETA. */
export interface EtaConfig {
  identityUrl: string
  apiUrl: string
  clientId: string
  clientSecret: string
}

export interface SubmitResult {
  submissionUUID?: string
  accepted?: { uuid: string; longId: string; internalId: string }
  rejected?: { internalId: string; error: string }
}

export interface DocInfo {
  status: 'valid' | 'invalid' | 'rejected' | 'cancelled' | 'submitted' | string
  errors: string[]
}

const trim = (u: string) => u.replace(/\/+$/, '')

export function errText(e: any): string {
  if (!e) return ''
  if (typeof e === 'string') return e
  const parts = [e.code, e.message ?? e.error_description ?? e.error, e.target ? `(${e.target})` : ''].filter(Boolean).join(' ')
  const det = Array.isArray(e.details) ? e.details.map(errText).filter(Boolean) : []
  return [parts, ...det].join(' | ')
}

export function createClient(cfg: EtaConfig, fetchFn: typeof fetch = fetch) {
  let token = ''
  let expires = 0

  async function login(): Promise<string> {
    if (token && Date.now() < expires - 60_000) return token
    const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64')
    const r = await fetchFn(trim(cfg.identityUrl) + '/connect/token', {
      method: 'POST',
      headers: { Authorization: 'Basic ' + basic, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'InvoicingAPI' }),
    })
    const j: any = await r.json().catch(() => ({}))
    if (!r.ok || !j.access_token) throw new Error('فشل تسجيل الدخول للضرائب: ' + (errText(j) || r.status))
    token = j.access_token
    expires = Date.now() + (Number(j.expires_in) || 3600) * 1000
    return token
  }

  async function api(path: string, init: RequestInit = {}) {
    const t = await login()
    return fetchFn(trim(cfg.apiUrl) + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', Accept: 'application/json', 'Accept-Language': 'ar', ...(init.headers as object) },
    })
  }

  return {
    login,
    async submit(doc: unknown): Promise<SubmitResult> {
      const r = await api('/api/v1.0/documentsubmissions/', { method: 'POST', body: JSON.stringify({ documents: [doc] }) })
      const j: any = await r.json().catch(() => ({}))
      if (r.status === 202 || r.ok) {
        return { submissionUUID: j.submissionUUID, accepted: j.acceptedDocuments?.[0], rejected: j.rejectedDocuments?.[0] && { internalId: j.rejectedDocuments[0].internalId, error: errText(j.rejectedDocuments[0].error) } }
      }
      const retry = r.headers.get('Retry-After')
      throw new Error(`الضرائب رفضت الإرسال (${r.status}): ${errText(j.error ?? j)}${retry ? ` — جرّب بعد ${retry} ثانية` : ''}`)
    },
    async getDocument(uuid: string): Promise<DocInfo> {
      const r = await api(`/api/v1.0/documents/${encodeURIComponent(uuid)}/raw`)
      const j: any = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(`تعذّر قراءة حالة المستند (${r.status}): ${errText(j.error ?? j)}`)
      const steps: any[] = j.validationResults?.validationSteps ?? []
      const errors = steps.filter((s) => String(s.status).toLowerCase() === 'invalid').map((s) => `${s.name}: ${errText(s.error)}`)
      return { status: String(j.status ?? '').toLowerCase(), errors }
    },
  }
}
export type EtaClient = ReturnType<typeof createClient>
