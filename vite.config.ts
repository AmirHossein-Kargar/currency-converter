import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'

const ALLOWED_PATHS = new Set(['/v1/currencies', '/v1/rates', '/v1/convert'])

function sendJson(res: ServerResponse, status: number, code: string, message: string) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify({ error: { code, message, status } }))
}

function isAllowedPath(path: string) {
  return ALLOWED_PATHS.has(path) || /^\/v1\/rates\/[A-Za-z]{3}$/.test(path)
}

/**
 * Dev/preview proxy. The browser only talks to this local server.
 * NETARZ_FX_KEY is read here and never injected into client code.
 */
function netarzProxy(key: string | undefined): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'GET') {
      sendJson(res, 405, 'invalid_request', 'فقط درخواست GET مجاز است.')
      return
    }

    const rawUrl = req.url ?? '/'
    const path = rawUrl.split('?')[0] ?? '/'
    if (!isAllowedPath(path)) {
      sendJson(res, 404, 'invalid_request', 'این مسیر API مجاز نیست.')
      return
    }

    if (!key) {
      sendJson(
        res,
        401,
        'missing_api_key',
        'کلید NETARZ_FX_KEY در فایل .env.local تنظیم نشده است.',
      )
      return
    }

    const originHeader = req.headers.origin
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader
    const appOrigin = origin || 'http://localhost:5173'

    try {
      const upstream = await fetch(`https://netarz.ir/api/fx${rawUrl}`, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${key}`,
          Origin: appOrigin,
          Referer: `${appOrigin}/`,
        },
        signal: AbortSignal.timeout(8_000),
      })
      const body = await upstream.text()
      const contentType = upstream.headers.get('content-type') ?? ''
      const isJson =
        contentType.toLowerCase().includes('json') ||
        body.trimStart().startsWith('{') ||
        body.trimStart().startsWith('[')
      if (!isJson) {
        sendJson(
          res,
          502,
          'invalid_upstream_response',
          'پاسخ نامعتبر از سرویس نرخ ارز دریافت شد.',
        )
        return
      }
      res.statusCode = upstream.status
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      const retryAfter = upstream.headers.get('retry-after')
      if (retryAfter) res.setHeader('Retry-After', retryAfter)
      res.end(body)
    } catch (error) {
      const timedOut =
        error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
      sendJson(
        res,
        timedOut ? 504 : 502,
        timedOut ? 'upstream_timeout' : 'upstream_unreachable',
        timedOut
          ? 'پاسخ سرویس نرخ ارز بیش از حد طول کشید. دوباره تلاش کنید.'
          : 'ارتباط با نت‌ارز برقرار نشد. اتصال را بررسی کنید و دوباره تلاش کنید.',
      )
    }
  }

  const attach = (middlewares: {
    use: (path: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void
  }) => {
    middlewares.use('/api/fx', (req, res) => {
      void handle(req, res)
    })
  }

  return {
    name: 'netarz-dev-proxy',
    configureServer(server) {
      attach(server.middlewares)
    },
    configurePreviewServer(server) {
      attach(server.middlewares)
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), tailwindcss(), netarzProxy(env.NETARZ_FX_KEY)],
    server: {
      port: 5173,
    },
  }
})
