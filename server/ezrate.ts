import { getCache } from '@vercel/functions'
import type { Currency, RateSide } from '../src/api/types.ts'

const EZRATE_BASE = 'https://api.ezrate.me/v1'
const UPSTREAM_TIMEOUT_MS = 8_000
const RATES_TTL_SECONDS = 30 * 60
const ASSETS_TTL_SECONDS = 24 * 60 * 60
const STALE_TTL_SECONDS = 7 * 24 * 60 * 60
const COOLDOWN_KEY = 'ezrate:v1:cooldown'
const DEFAULT_COOLDOWN_SECONDS = 60
const MAX_COOLDOWN_SECONDS = 24 * 60 * 60
const ASSETS_KEY = 'ezrate:v1:assets:fiat'
const ASSETS_STALE_KEY = 'ezrate:v1:assets:fiat:last'
const RATES_KEY_PREFIX = 'ezrate:v1:rates'
const RATE_KEY_PREFIX = 'ezrate:v1:rate'
const CONVERT_KEY_PREFIX = 'ezrate:v1:convert'

const cache = getCache({ namespace: 'currency-converter' })

type CacheSource = 'cache' | 'upstream' | 'stale'

type CachedValue<T> = {
  value: T
  expiresAt: number
}

type CacheResult<T> = {
  value: T
  source: CacheSource
}

type EzRateErrorBody = {
  error?: {
    code?: unknown
    message?: unknown
  }
  meta?: {
    reset_at?: unknown
  }
}

type EzAsset = {
  symbol?: unknown
  code?: unknown
  name?: unknown
  name_fa?: unknown
  name_en?: unknown
  category?: unknown
  unit?: unknown
}

type EzConvertRate = {
  from: string
  to: string
  side: RateSide
  rate: number
  inverseRate: number | null
  asOf?: string
}

class EzRateUpstreamError extends Error {
  readonly status: number
  readonly code: string
  readonly retryAfterSeconds?: number
  readonly serveStale: boolean

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { retryAfterSeconds?: number; serveStale?: boolean },
  ) {
    super(message)
    this.name = 'EzRateUpstreamError'
    this.status = status
    this.code = code
    this.retryAfterSeconds = options?.retryAfterSeconds
    this.serveStale = options?.serveStale ?? true
  }
}

async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const entry = (await cache.get(key)) as CachedValue<T> | null
    if (!entry || typeof entry !== 'object') return null
    if (typeof entry.expiresAt !== 'number' || entry.expiresAt <= Date.now()) return null
    return entry.value
  } catch {
    return null
  }
}

async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const entry: CachedValue<T> = { value, expiresAt: Date.now() + ttlSeconds * 1000 }
  try {
    await cache.set(key, entry, { ttl: ttlSeconds, name: key })
  } catch {
    // Cache failures must not break the request.
  }
}

function shouldServeStale(error: unknown) {
  if (error instanceof EzRateUpstreamError) return error.serveStale
  return true
}

const inflight = new Map<string, Promise<CacheResult<unknown>>>()

async function withCache<T>(
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>,
  options?: {
    staleKey?: string
    staleTtlSeconds?: number
    validate?: (value: T) => boolean
  },
): Promise<CacheResult<T>> {
  const fresh = await cacheGet<T>(key)
  if (fresh !== null) return { value: fresh, source: 'cache' }

  const existing = inflight.get(key) as Promise<CacheResult<T>> | undefined
  if (existing) return existing

  const promise = (async (): Promise<CacheResult<T>> => {
    try {
      const value = await loader()
      if (options?.validate && !options.validate(value)) {
        throw new EzRateUpstreamError(502, 'invalid_response', 'پاسخ نامعتبر از EZRate دریافت شد.')
      }
      await cacheSet(key, value, ttlSeconds)
      if (options?.staleKey) {
        await cacheSet(options.staleKey, value, options.staleTtlSeconds ?? STALE_TTL_SECONDS)
      }
      return { value, source: 'upstream' }
    } catch (error) {
      if (options?.staleKey && shouldServeStale(error)) {
        const stale = await cacheGet<T>(options.staleKey)
        if (stale !== null) return { value: stale, source: 'stale' }
      }
      throw error
    } finally {
      inflight.delete(key)
    }
  })()

  inflight.set(key, promise)
  return promise
}

async function getCooldownRemaining(): Promise<number> {
  const until = await cacheGet<number>(COOLDOWN_KEY)
  if (typeof until !== 'number') return 0
  const remaining = Math.ceil((until - Date.now()) / 1000)
  return remaining > 0 ? remaining : 0
}

async function setCooldown(seconds: number): Promise<void> {
  const ttl = Math.max(1, Math.min(seconds, MAX_COOLDOWN_SECONDS))
  await cacheSet(COOLDOWN_KEY, Date.now() + ttl * 1000, ttl)
}

function parseRetryAfter(response: Response, body: EzRateErrorBody): number {
  const header = response.headers.get('retry-after')
  if (header) {
    const seconds = Number(header)
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(Math.ceil(seconds), MAX_COOLDOWN_SECONDS)
    }
    const date = Date.parse(header)
    if (Number.isFinite(date)) {
      const secondsUntil = Math.ceil((date - Date.now()) / 1000)
      if (secondsUntil > 0) return Math.min(secondsUntil, MAX_COOLDOWN_SECONDS)
    }
  }
  const resetAt = body.meta?.reset_at
  if (typeof resetAt === 'string') {
    const date = Date.parse(resetAt)
    if (Number.isFinite(date)) {
      const secondsUntil = Math.ceil((date - Date.now()) / 1000)
      if (secondsUntil > 0) return Math.min(secondsUntil, MAX_COOLDOWN_SECONDS)
    }
  }
  return DEFAULT_COOLDOWN_SECONDS
}

function fallbackUpstreamMessage(status: number) {
  if (status === 401) return 'کلید EZRate نامعتبر است یا ارسال نشده است.'
  if (status === 403) return 'دسترسی به EZRate از این دامنه یا IP مجاز نیست.'
  if (status === 404) return 'ارز یا دارایی مورد نظر در EZRate پیدا نشد.'
  if (status === 429) return 'سهمیهٔ درخواست EZRate تمام شده است. لطفاً بعداً دوباره تلاش کنید.'
  if (status >= 500) return 'سرویس EZRate موقتاً در دسترس نیست.'
  return 'دریافت داده از EZRate ناموفق بود.'
}

async function ezrateFetch(path: string, params?: URLSearchParams): Promise<unknown> {
  const key = process.env.EZRATE_API_KEY
  if (!key) {
    throw new EzRateUpstreamError(
      401,
      'missing_api_key',
      'کلید EZRATE_API_KEY در تنظیمات سرور تعیین نشده است.',
      { serveStale: false },
    )
  }

  const cooldown = await getCooldownRemaining()
  if (cooldown > 0) {
    throw new EzRateUpstreamError(
      429,
      'rate_limited',
      'سهمیهٔ درخواست EZRate تمام شده است. لطفاً بعداً دوباره تلاش کنید.',
      { retryAfterSeconds: cooldown, serveStale: true },
    )
  }

  const url = new URL(`${EZRATE_BASE}${path}`)
  if (params) {
    for (const [name, value] of params) url.searchParams.set(name, value)
  }

  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', 'X-API-Key': key },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    throw new EzRateUpstreamError(
      timedOut ? 504 : 502,
      timedOut ? 'upstream_timeout' : 'upstream_unreachable',
      timedOut
        ? 'پاسخ EZRate بیش از حد طول کشید. دوباره تلاش کنید.'
        : 'ارتباط با EZRate برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.',
      { serveStale: true },
    )
  }

  const text = await response.text()
  let body: unknown = null
  try {
    body = JSON.parse(text)
  } catch {
    body = null
  }

  if (!response.ok) {
    const errorBody = (body && typeof body === 'object' ? body : {}) as EzRateErrorBody
    const code =
      typeof errorBody.error?.code === 'string' ? errorBody.error.code : `http_${response.status}`
    const message =
      typeof errorBody.error?.message === 'string' && errorBody.error.message.trim()
        ? errorBody.error.message
        : fallbackUpstreamMessage(response.status)
    if (response.status === 429) {
      const retryAfter = parseRetryAfter(response, errorBody)
      await setCooldown(retryAfter)
      throw new EzRateUpstreamError(429, code, message, {
        retryAfterSeconds: retryAfter,
        serveStale: true,
      })
    }
    throw new EzRateUpstreamError(response.status, code, message, {
      serveStale: response.status >= 500,
    })
  }

  if (body === null || typeof body !== 'object') {
    throw new EzRateUpstreamError(502, 'invalid_response', 'پاسخ نامعتبر از EZRate دریافت شد.', {
      serveStale: true,
    })
  }

  return body
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return null
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  })
}

export function errorResponse(
  status: number,
  code: string,
  message: string,
  headers?: Record<string, string>,
) {
  return jsonResponse(status, { error: { code, message, status } }, headers)
}

function cacheHeader(source: CacheSource) {
  if (source === 'cache') return 'HIT'
  if (source === 'stale') return 'STALE'
  return 'MISS'
}

const QUOTE_CURRENCIES: Currency[] = [
  { code: 'IRT', name: 'تومان', nameEn: 'Iranian Toman', flag: 'ir' },
  { code: 'IRR', name: 'ریال', nameEn: 'Iranian Rial', flag: 'ir' },
]

function mapAsset(asset: EzAsset): Currency | null {
  const rawCode = asNonEmptyString(asset.code) ?? asNonEmptyString(asset.symbol)
  if (!rawCode) return null
  const code = rawCode.toUpperCase()
  if (!/^[A-Z0-9]{2,10}$/.test(code)) return null
  const name =
    asNonEmptyString(asset.name_fa) ??
    asNonEmptyString(asset.name) ??
    asNonEmptyString(asset.name_en) ??
    code
  const nameEn = asNonEmptyString(asset.name_en) ?? undefined
  return { code, name, nameEn }
}

async function loadAssets(): Promise<EzAsset[]> {
  const body = await ezrateFetch('/assets', new URLSearchParams({ category: 'fiat' }))
  const data = (body as { data?: unknown }).data
  if (!Array.isArray(data)) {
    throw new EzRateUpstreamError(502, 'invalid_response', 'پاسخ نامعتبر از EZRate دریافت شد.')
  }
  return data.filter((item): item is EzAsset => Boolean(item && typeof item === 'object'))
}

async function handleCurrencies(): Promise<Response> {
  const result = await withCache(ASSETS_KEY, ASSETS_TTL_SECONDS, loadAssets, {
    staleKey: ASSETS_STALE_KEY,
    staleTtlSeconds: STALE_TTL_SECONDS,
    validate: (assets) => assets.length > 0 && assets.some((asset) => mapAsset(asset) !== null),
  })

  const byCode = new Map<string, Currency>()
  for (const asset of result.value) {
    const currency = mapAsset(asset)
    if (currency && !byCode.has(currency.code)) byCode.set(currency.code, currency)
  }
  for (const quote of QUOTE_CURRENCIES) {
    if (!byCode.has(quote.code)) byCode.set(quote.code, quote)
  }

  return jsonResponse(200, { data: [...byCode.values()] }, { 'X-Cache': cacheHeader(result.source) })
}

function normalizeRateParams(searchParams: URLSearchParams): URLSearchParams {
  const params = new URLSearchParams()

  const symbols = searchParams.get('symbols')
  if (symbols) {
    const normalized = symbols
      .split(',')
      .map((symbol) => symbol.trim().toLowerCase())
      .filter(Boolean)
    if (normalized.length === 0 || normalized.some((symbol) => !/^[a-z0-9]{2,10}$/.test(symbol))) {
      throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر symbols نامعتبر است.', {
        serveStale: false,
      })
    }
    params.set('symbols', normalized.join(','))
  }

  const category = searchParams.get('category')
  if (category) {
    const normalized = category.trim().toLowerCase()
    if (!['fiat', 'gold', 'coin', 'crypto'].includes(normalized)) {
      throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر category نامعتبر است.', {
        serveStale: false,
      })
    }
    params.set('category', normalized)
  }

  const market = searchParams.get('market')
  if (market) {
    const normalized = market.trim().toLowerCase()
    if (!/^[a-z]{2,20}$/.test(normalized)) {
      throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر market نامعتبر است.', {
        serveStale: false,
      })
    }
    params.set('market', normalized)
  }

  const quote = (searchParams.get('quote') ?? 'irt').trim().toLowerCase()
  if (!/^[a-z0-9]{2,10}$/.test(quote)) {
    throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر quote نامعتبر است.', {
      serveStale: false,
    })
  }
  params.set('quote', quote)

  const lang = (searchParams.get('lang') ?? 'fa').trim().toLowerCase()
  if (lang !== 'fa' && lang !== 'en') {
    throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر lang نامعتبر است.', {
      serveStale: false,
    })
  }
  params.set('lang', lang)

  return params
}

async function handleRates(searchParams: URLSearchParams): Promise<Response> {
  const params = normalizeRateParams(searchParams)
  const key = `${RATES_KEY_PREFIX}:${params.toString()}`
  const staleKey = `${key}:last`

  const result = await withCache(
    key,
    RATES_TTL_SECONDS,
    () => ezrateFetch('/rates', params),
    {
      staleKey,
      staleTtlSeconds: STALE_TTL_SECONDS,
      validate: (body) => {
        const data = (body as { data?: unknown }).data
        return (
          Array.isArray(data) &&
          data.length > 0 &&
          data.some((row) => {
            if (!row || typeof row !== 'object') return false
            const record = row as Record<string, unknown>
            return isFiniteNumber(record.buy) || isFiniteNumber(record.sell)
          })
        )
      },
    },
  )

  return jsonResponse(200, result.value, { 'X-Cache': cacheHeader(result.source) })
}

async function handleRate(rawSymbol: string, searchParams: URLSearchParams): Promise<Response> {
  const symbol = rawSymbol.trim().toLowerCase()
  if (!/^[a-z0-9]{2,10}$/.test(symbol)) {
    throw new EzRateUpstreamError(400, 'invalid_request', 'نماد ارز نامعتبر است.', {
      serveStale: false,
    })
  }

  const params = new URLSearchParams()
  const market = searchParams.get('market')
  if (market) {
    const normalized = market.trim().toLowerCase()
    if (!/^[a-z]{2,20}$/.test(normalized)) {
      throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر market نامعتبر است.', {
        serveStale: false,
      })
    }
    params.set('market', normalized)
  }

  const key = `${RATE_KEY_PREFIX}:${symbol}${params.toString() ? `:${params.toString()}` : ''}`
  const staleKey = `${key}:last`

  const result = await withCache(
    key,
    RATES_TTL_SECONDS,
    () => ezrateFetch(`/rates/${encodeURIComponent(symbol)}`, params),
    {
      staleKey,
      staleTtlSeconds: STALE_TTL_SECONDS,
      validate: (body) => {
        const data = (body as { data?: unknown }).data
        if (!data || typeof data !== 'object') return false
        const record = data as Record<string, unknown>
        return (
          isFiniteNumber(record.buy) ||
          isFiniteNumber(record.sell) ||
          Array.isArray(record.markets)
        )
      },
    },
  )

  return jsonResponse(200, result.value, { 'X-Cache': cacheHeader(result.source) })
}

function parseConvertParams(searchParams: URLSearchParams) {
  const from = (searchParams.get('from') ?? '').trim().toLowerCase()
  const to = (searchParams.get('to') ?? '').trim().toLowerCase()
  if (!/^[a-z0-9]{2,10}$/.test(from) || !/^[a-z0-9]{2,10}$/.test(to)) {
    throw new EzRateUpstreamError(400, 'invalid_request', 'ارز مبدأ یا مقصد نامعتبر است.', {
      serveStale: false,
    })
  }

  const amountRaw = searchParams.get('amount')
  const amount = amountRaw == null || amountRaw.trim() === '' ? 1 : Number(amountRaw)
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000_000_000) {
    throw new EzRateUpstreamError(400, 'invalid_request', 'مبلغ وارد شده نامعتبر است.', {
      serveStale: false,
    })
  }

  const sideRaw = (searchParams.get('side') ?? 'mid').trim().toLowerCase()
  if (sideRaw !== 'mid' && sideRaw !== 'buy' && sideRaw !== 'sell') {
    throw new EzRateUpstreamError(400, 'invalid_request', 'پارامتر side نامعتبر است.', {
      serveStale: false,
    })
  }

  return { from, to, amount, side: sideRaw as RateSide }
}

function computeConvertedAmount(amount: number, rate: number, inverseRate: number | null) {
  if (amount === 0) return 0
  if (rate >= 1 || inverseRate == null || inverseRate <= 0) return amount * rate
  return amount / inverseRate
}

function computeDelayedMinutes(asOf: string | undefined) {
  if (!asOf) return undefined
  const timestamp = Date.parse(asOf)
  if (!Number.isFinite(timestamp)) return undefined
  return Math.max(0, Math.round((Date.now() - timestamp) / 60000))
}

async function handleConvert(searchParams: URLSearchParams): Promise<Response> {
  const { from, to, amount, side } = parseConvertParams(searchParams)
  const now = new Date().toISOString()

  if (from === to) {
    return jsonResponse(
      200,
      {
        data: {
          from: from.toUpperCase(),
          to: to.toUpperCase(),
          amount,
          side,
          rate: 1,
          result: amount,
        },
        meta: {
          asOf: now,
          source: 'ezrate.me',
          refreshIntervalMinutes: 30,
        },
      },
      { 'X-Cache': 'BYPASS' },
    )
  }

  const key = `${CONVERT_KEY_PREFIX}:${from}:${to}:${side}`
  const staleKey = `${key}:last`

  const result = await withCache<EzConvertRate>(
    key,
    RATES_TTL_SECONDS,
    async () => {
      const params = new URLSearchParams({ from, to, amount: '1', side })
      const body = await ezrateFetch('/convert', params)
      const data = (body as { data?: unknown }).data
      if (!data || typeof data !== 'object') {
        throw new EzRateUpstreamError(502, 'invalid_response', 'پاسخ نامعتبر از EZRate دریافت شد.')
      }
      const record = data as Record<string, unknown>
      const rate = asFiniteNumber(record.rate)
      const inverseRate = asFiniteNumber(record.inverse_rate)
      const unitResult = asFiniteNumber(record.result)
      if (rate == null || rate <= 0 || unitResult == null || unitResult <= 0) {
        throw new EzRateUpstreamError(502, 'invalid_response', 'نرخ تبدیل از EZRate دریافت نشد.')
      }
      return {
        from,
        to,
        side,
        rate,
        inverseRate: inverseRate != null && inverseRate > 0 ? inverseRate : null,
        asOf: asNonEmptyString(record.as_of) ?? undefined,
      }
    },
    {
      staleKey,
      staleTtlSeconds: STALE_TTL_SECONDS,
      validate: (value) => value.rate > 0 && Number.isFinite(value.rate),
    },
  )

  const converted = computeConvertedAmount(amount, result.value.rate, result.value.inverseRate)
  if (!Number.isFinite(converted)) {
    throw new EzRateUpstreamError(502, 'invalid_response', 'نتیجهٔ تبدیل نامعتبر بود.')
  }

  const stale = result.source === 'stale'
  const delayedMinutes = stale ? computeDelayedMinutes(result.value.asOf) : undefined

  return jsonResponse(
    200,
    {
      data: {
        from: from.toUpperCase(),
        to: to.toUpperCase(),
        amount,
        side: result.value.side,
        rate: result.value.rate,
        result: converted,
      },
      meta: {
        asOf: result.value.asOf,
        source: 'ezrate.me',
        refreshIntervalMinutes: 30,
        ...(stale ? { isDelayed: true, delayedMinutes } : {}),
      },
    },
    { 'X-Cache': cacheHeader(result.source) },
  )
}

function toErrorResponse(error: unknown): Response {
  if (error instanceof EzRateUpstreamError) {
    const headers: Record<string, string> = {}
    if (error.retryAfterSeconds && error.retryAfterSeconds > 0) {
      headers['Retry-After'] = String(error.retryAfterSeconds)
    }
    return errorResponse(error.status, error.code, error.message, headers)
  }
  return errorResponse(502, 'upstream_error', 'خطای غیرمنتظره در ارتباط با EZRate رخ داد.')
}

export async function proxyEzRate(request: Request, forcedPath?: string): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { Allow: 'GET, OPTIONS', 'Cache-Control': 'no-store' },
    })
  }

  if (request.method !== 'GET') {
    return errorResponse(405, 'invalid_request', 'فقط درخواست GET مجاز است.')
  }

  const url = new URL(request.url)
  let path = forcedPath ?? url.pathname
  if (!forcedPath && path.startsWith('/api/fx')) {
    path = path.slice('/api/fx'.length)
  }

  try {
    if (path === '/v1/currencies') return await handleCurrencies()
    if (path === '/v1/convert') return await handleConvert(url.searchParams)
    if (path === '/v1/rates') return await handleRates(url.searchParams)
    const rateMatch = path.match(/^\/v1\/rates\/([A-Za-z0-9]{2,10})$/)
    if (rateMatch?.[1]) return await handleRate(rateMatch[1], url.searchParams)
    return errorResponse(404, 'invalid_request', 'این مسیر API مجاز نیست.')
  } catch (error) {
    return toErrorResponse(error)
  }
}
