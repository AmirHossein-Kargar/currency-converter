const UPSTREAM_BASE = 'https://netarz.ir/api/fx'
const ALLOWED_PATHS = new Set(['/v1/currencies', '/v1/rates', '/v1/convert'])
const RATE_PATH = /^\/v1\/rates\/[A-Za-z]{3}$/
const UPSTREAM_TIMEOUT_MS = 8_000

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
  extra?: Record<string, unknown>,
) {
  return jsonResponse(status, { error: { code, message, status, ...extra } })
}

function resolveAppOrigin(request: Request): string {
  const origin = request.headers.get('origin')
  if (origin) {
    try {
      const parsed = new URL(origin)
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.origin
    } catch {
      // Ignore malformed Origin headers and fall back to the request host.
    }
  }

  const requestUrl = new URL(request.url)
  const protocol =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    requestUrl.protocol.replace(':', '')
  const host =
    request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    request.headers.get('host') ||
    requestUrl.host

  return `${protocol}://${host}`
}

function isJsonResponse(contentType: string, body: string) {
  if (contentType.toLowerCase().includes('json')) return true
  const trimmed = body.trimStart()
  return trimmed.startsWith('{') || trimmed.startsWith('[')
}

export async function proxyNetArz(request: Request, forcedPath?: string): Promise<Response> {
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
  let rawPath = forcedPath ?? url.pathname
  if (!forcedPath && rawPath.startsWith('/api/fx')) {
    rawPath = rawPath.slice('/api/fx'.length)
  }

  if (!ALLOWED_PATHS.has(rawPath) && !RATE_PATH.test(rawPath)) {
    return errorResponse(404, 'invalid_request', 'این مسیر API مجاز نیست.')
  }

  const key = process.env.NETARZ_FX_KEY
  if (!key) {
    return errorResponse(
      401,
      'missing_api_key',
      'کلید NETARZ_FX_KEY در تنظیمات سرور تعیین نشده است.',
    )
  }

  const appOrigin = resolveAppOrigin(request)
  const upstreamUrl = `${UPSTREAM_BASE}${rawPath}${url.search}`

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${key}`,
        Origin: appOrigin,
        Referer: `${appOrigin}/`,
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })

    const body = await upstream.text()
    const contentType = upstream.headers.get('content-type') ?? ''

    if (!isJsonResponse(contentType, body)) {
      return errorResponse(
        502,
        'invalid_upstream_response',
        'پاسخ نامعتبر از سرویس نرخ ارز دریافت شد.',
      )
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }
    const retryAfter = upstream.headers.get('retry-after')
    if (retryAfter) headers['Retry-After'] = retryAfter

    return new Response(body, { status: upstream.status, headers })
  } catch (error) {
    const timedOut =
      error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    return errorResponse(
      timedOut ? 504 : 502,
      timedOut ? 'upstream_timeout' : 'upstream_unreachable',
      timedOut
        ? 'پاسخ سرویس نرخ ارز بیش از حد طول کشید. دوباره تلاش کنید.'
        : 'ارتباط با نت‌ارز برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.',
    )
  }
}
