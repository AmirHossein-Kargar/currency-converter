import type { ApiFailure, ConvertResult, Currency, RateMeta, RateSide } from './types'

export class EzRateError extends Error {
  readonly code: string
  readonly status: number

  constructor(failure: ApiFailure) {
    super(failure.message)
    this.name = 'EzRateError'
    this.code = failure.code
    this.status = failure.status
  }
}

type Envelope = {
  data?: unknown
  meta?: unknown
  error?: {
    code?: string
    message?: string
    status?: number
  }
}

async function request(path: string, signal?: AbortSignal): Promise<Envelope> {
  let response: Response
  try {
    response = await fetch(`/api/fx/v1${path}`, {
      signal,
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new EzRateError({
      code: 'network_error',
      message: 'ارتباط با سرویس نرخ برقرار نشد.',
      status: 0,
    })
  }

  const body = (await response.json().catch(() => null)) as Envelope | null
  if (!response.ok) {
    throw new EzRateError({
      code: body?.error?.code ?? 'request_failed',
      message: body?.error?.message ?? fallbackMessage(response.status),
      status: body?.error?.status ?? response.status,
    })
  }
  if (!body) {
    throw new EzRateError({
      code: 'invalid_response',
      message: 'پاسخ نامعتبر از سرویس EZRate دریافت شد.',
      status: response.status,
    })
  }

  return body
}

export async function fetchCurrencies(signal?: AbortSignal): Promise<Currency[]> {
  const body = await request('/currencies', signal)
  const rows = rowsOf(body.data)
  const currencies = rows.flatMap((row) => {
    const currency = toCurrency(row)
    return currency ? [currency] : []
  })
  if (currencies.length === 0) {
    throw new EzRateError({
      code: 'invalid_response',
      message: 'فهرست ارزها از سرویس EZRate دریافت نشد.',
      status: 502,
    })
  }
  return currencies
}

export async function convertCurrency(
  input: { from: string; to: string; amount: number; side?: RateSide },
  signal?: AbortSignal,
): Promise<{ result: ConvertResult; meta: RateMeta }> {
  const params = new URLSearchParams({
    from: input.from,
    to: input.to,
    amount: String(input.amount),
    side: input.side ?? 'mid',
  })
  const body = await request(`/convert?${params.toString()}`, signal)
  const result = toConvertResult(body.data)
  if (!result) {
    throw new EzRateError({
      code: 'invalid_response',
      message: 'پاسخ تبدیل ارز ناقص بود.',
      status: 502,
    })
  }
  return { result, meta: toMeta(body.meta) }
}

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

function fallbackMessage(status: number) {
  if (status === 429) return 'محدودیت درخواست سرویس نرخ ارز. لطفاً کمی بعد دوباره تلاش کنید.'
  if (status === 401 || status === 403) return 'دسترسی به سرویس نرخ ارز مجاز نیست.'
  if (status >= 500) return 'سرویس نرخ ارز موقتاً در دسترس نیست.'
  return 'دریافت نرخ از EZRate ناموفق بود.'
}

function toCurrency(value: unknown): Currency | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  if (typeof row.code !== 'string' || row.code.length === 0) return null
  const nameEn =
    typeof row.nameEn === 'string'
      ? row.nameEn
      : typeof row.name_en === 'string'
        ? row.name_en
        : undefined
  return {
    code: row.code.toUpperCase(),
    name: typeof row.name === 'string' && row.name.length > 0 ? row.name : row.code.toUpperCase(),
    nameEn,
    symbol: typeof row.symbol === 'string' ? row.symbol : undefined,
    flag: typeof row.flag === 'string' ? row.flag : undefined,
    unit: typeof row.unit === 'number' ? row.unit : undefined,
    proOnly: row.proOnly === true || row.pro_only === true,
  }
}

function toConvertResult(value: unknown): ConvertResult | null {
  if (!value || typeof value !== 'object') return null
  const row = value as Record<string, unknown>
  const amount = asNumber(row.amount)
  const rate = asNumber(row.rate)
  const result = asNumber(row.result)
  if (typeof row.from !== 'string' || typeof row.to !== 'string') return null
  if (amount == null || rate == null || result == null) return null
  const side = row.side === 'buy' || row.side === 'sell' || row.side === 'mid' ? row.side : 'mid'
  return {
    from: row.from,
    to: row.to,
    amount,
    side,
    rate,
    result,
  }
}

function asNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return null
}

function rowsOf(data: unknown) {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>
    if (Array.isArray(record.currencies)) return record.currencies
    if (Array.isArray(record.items)) return record.items
  }
  return []
}

function toMeta(value: unknown): RateMeta {
  if (!value || typeof value !== 'object') return {}
  const row = value as Record<string, unknown>
  return {
    asOf:
      typeof row.asOf === 'string'
        ? row.asOf
        : typeof row.as_of === 'string'
          ? row.as_of
          : undefined,
    delayedMinutes:
      typeof row.delayedMinutes === 'number'
        ? row.delayedMinutes
        : typeof row.delayed_minutes === 'number'
          ? row.delayed_minutes
          : undefined,
    isDelayed:
      typeof row.isDelayed === 'boolean'
        ? row.isDelayed
        : typeof row.is_delayed === 'boolean'
          ? row.is_delayed
          : undefined,
    plan: typeof row.plan === 'string' ? row.plan : undefined,
    refreshIntervalMinutes:
      typeof row.refreshIntervalMinutes === 'number'
        ? row.refreshIntervalMinutes
        : typeof row.refresh_interval_minutes === 'number'
          ? row.refresh_interval_minutes
          : undefined,
    usdIrt:
      typeof row.usdIrt === 'number'
        ? row.usdIrt
        : typeof row.usd_irt === 'number'
          ? row.usd_irt
          : undefined,
    source: typeof row.source === 'string' ? row.source : undefined,
  }
}
