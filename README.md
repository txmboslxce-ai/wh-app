# WH

Contact knowledge base, sales follow-ups and job orders for Wessex House and Pembroke Search.

## Run locally

```
npm install
cp .env.example .env   # fill in the Supabase URL and publishable key
npm run dev
```

## Database

`supabase/migrations/` holds the schema. Apply it to the Supabase project before first use.

## Deploy

Cloudflare Worker `wh-app` (static assets, see `wrangler.jsonc`): build command `npm run build`, deploy command `npx wrangler deploy`, and the two `VITE_SUPABASE_*` build variables. See `CLAUDE.md` for the full working notes.
