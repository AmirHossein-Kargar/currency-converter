# مبدل ارز

Persian currency converter. Rates come from the [EZRate API](https://ezrate.me/fa/api).

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## API key

1. Create a free key in the EZRate panel (API keys) at https://ezrate.me/auth/register/fa.
2. Put the key in `.env.local`:

```
EZRATE_API_KEY=ezr_live_...
```

3. Restart `npm run dev`.

The browser calls `/api/fx/...` on the Vite server. That server adds `X-API-Key` and does not ship the key in the frontend bundle.

## Deploy on Vercel

1. Add `EZRATE_API_KEY` in Vercel → Project Settings → Environment Variables for Production, Preview, and Development. Do not prefix it with `VITE_` or `NEXT_PUBLIC_`; it is only read by the serverless functions.
2. Remove the previous provider's environment variable from Vercel and revoke the old API key in its panel.
3. If the EZRate key has domain/IP restrictions, allow the Vercel server IP or disable the restriction for server-side use. EZRate returns `403 forbidden` when the request is not allowed.
4. Deploy. The serverless functions live in `api/fx/v1/` and are routed by Vercel's filesystem routing:
   - `/api/fx/v1/currencies`
   - `/api/fx/v1/rates`
   - `/api/fx/v1/rates/{code}`
   - `/api/fx/v1/convert`

## Caching and rate limits

The EZRate free plan allows 50 requests per day and 1,500 per month, with 30-minute data freshness. The server proxy uses the Vercel Runtime Cache (`@vercel/functions` `getCache`) so all visitors share the same cached responses. `vercel.json` enables Fluid compute (`"fluid": true`) so the Runtime Cache and in-function concurrency are available:

- Assets: 24 hours.
- Rates and conversion rates: 30 minutes.
- Last successful response: kept for 7 days and served if EZRate is temporarily unavailable.
- Concurrent requests for the same key share one upstream request.
- A 429 response sets a cooldown so the proxy does not keep calling EZRate when the quota is exhausted.

Outside Vercel (local dev), `getCache` falls back to an in-memory cache.

Flags are bundled in `public/flags/` and served from the same deployment, so they do not depend on an external CDN. Flag images come from [flag-icons](https://github.com/lipis/flag-icons) (MIT); see `public/flags/LICENSE.txt`.
