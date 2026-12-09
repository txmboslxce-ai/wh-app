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

Cloudflare Pages: build command `npm run build`, output folder `dist`, and the two `VITE_SUPABASE_*` variables set in the Pages project.
