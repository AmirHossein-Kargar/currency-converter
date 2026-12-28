# مبدل ارز

Persian currency converter. Rates come from the [NetArz FX API](https://netarz.ir/docs/fx/convert).

## Run

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## API key

1. Create an app in the NetArz panel under API نرخ ارز.
2. `localhost` is verified automatically.
3. Put the key in `.env.local`:

```
NETARZ_FX_KEY=fx-ntz-v1-...
```

4. Restart `npm run dev`.

The browser calls `/api/fx/...` on the Vite server. That server adds `Authorization` and does not ship the key in the frontend bundle.

## Deploy on Vercel

1. Add `NETARZ_FX_KEY` in Vercel → Project Settings → Environment Variables for Production, Preview, and Development. Do not prefix it with `VITE_` or `NEXT_PUBLIC_`; it is only read by the serverless functions.
2. In the NetArz panel, verify the app's main domain and add the Vercel production domain (for example `currency-converter-ten-henna-92.vercel.app`) to the allowed domains. NetArz checks the `Origin`/`Referer` host on every request; a missing domain returns `403 origin_not_allowed` or `domain_not_verified`.
3. Deploy. The serverless functions live in `api/fx/v1/` and are routed by Vercel's filesystem routing:
   - `/api/fx/v1/currencies`
   - `/api/fx/v1/rates`
   - `/api/fx/v1/rates/{code}`
   - `/api/fx/v1/convert`

Flags are bundled in `public/flags/` and served from the same deployment, so they do not depend on an external CDN. Flag images come from [flag-icons](https://github.com/lipis/flag-icons) (MIT); see `public/flags/LICENSE.txt`.
