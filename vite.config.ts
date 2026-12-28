import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import { proxyEzRate } from './server/ezrate.ts'

/**
 * Dev/preview proxy. The browser only talks to this local server.
 * EZRATE_API_KEY is read here and never injected into client code.
 */
function ezrateProxy(): Plugin {
  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const host = req.headers.host ?? 'localhost:5173'
    const headers = new Headers()
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value)
      else if (Array.isArray(value)) headers.set(key, value.join(', '))
    }

    const request = new Request(`http://${host}/api/fx${req.url ?? ''}`, {
      method: req.method ?? 'GET',
      headers,
    })

    try {
      const response = await proxyEzRate(request)
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.end(await response.text())
    } catch {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(
        JSON.stringify({
          error: {
            code: 'proxy_error',
            message: 'خطای غیرمنتظره در پروکسی رخ داد.',
            status: 500,
          },
        }),
      )
    }
  }

  return {
    name: 'ezrate-dev-proxy',
    configureServer(server) {
      server.middlewares.use('/api/fx', (req, res) => {
        void handle(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/fx', (req, res) => {
        void handle(req, res)
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  if (env.EZRATE_API_KEY) process.env.EZRATE_API_KEY = env.EZRATE_API_KEY

  return {
    plugins: [react(), tailwindcss(), ezrateProxy()],
    server: {
      port: 5173,
    },
  }
})
