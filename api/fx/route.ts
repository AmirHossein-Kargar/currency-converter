import type { NextRequest } from 'next/server'

// NetArz API configuration
const NETARZ_FX_KEY = process.env.NETARZ_FX_KEY

// Allowed paths for the NetArz API
const ALLOWED_PATHS = new Set(['/v1/currencies', '/v1/rates', '/v1/convert'])

export const GET = async (req: NextRequest) => {
  const url = req.nextUrl.clone()
  const rawUrl = url.pathname.replace('/api/fx', '')

  // Validate the path
  if (!ALLOWED_PATHS.has(rawUrl) && !/^\/v1\/rates\/[A-Za-z]{3}$/.test(rawUrl)) {
    return new Response(
      JSON.stringify({
        error: {
          code: 'invalid_request',
          message: 'این مسیر API مجاز نیست.',
          status: 404,
        },
      }),
      {
        status: 404,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    )
  }

  // Check for API key
  if (!NETARZ_FX_KEY) {
    return new Response(
      JSON.stringify({
        error: {
          code: 'missing_api_key',
          message: 'کلید NETARZ_FX_KEY تنظیم نشده است.',
          status: 401,
        },
      }),
      {
        status: 401,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    )
  }

  // Construct the upstream URL
  const origin = req.headers.get('origin') || 'http://localhost:5173'

  try {
    const upstreamResponse = await fetch(`https://netarz.ir/api/fx${rawUrl}`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${NETARZ_FX_KEY}`,
        Origin: origin,
        Referer: `${origin}/`,
      },
    })

    const bodyText = await upstreamResponse.text()

    return new Response(bodyText, {
      status: upstreamResponse.status,
      headers: {
        'Content-Type': upstreamResponse.headers.get('content-type') ?? 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return new Response(
      JSON.stringify({
        error: {
          code: 'upstream_unreachable',
          message: 'ارتباط با نت‌ارز برقراری نشد. اتصال را بررسی کنید و دوباره تلاش کنید.',
          status: 502,
        },
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      }
    )
  }
}

// Handle OPTIONS for CORS
export const OPTIONS = async () => {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    },
  })
}