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
