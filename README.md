# Infinity Gym Web Staff Panel

Static staff panel (manager/trainer) for Infinity Gym. Plain HTML/CSS/JS, no build step, no bundler.
It talks directly to the configured Supabase project's REST/RPC endpoints using the public
`sb_publishable_` key; all authorization is enforced server-side by Postgres RLS and the `gym_*`
RPCs, so this client has no secrets to protect.

## Local development

```
INFINITY_GYM_STAGING_PROJECT_REF=... \
INFINITY_GYM_STAGING_SUPABASE_URL=https://<ref>.supabase.co \
INFINITY_GYM_STAGING_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
INFINITY_GYM_ENVIRONMENT=local \
node server.mjs
```

Opens on `http://127.0.0.1:4173` by default (override with `PORT`). The server generates
`/config.json` on every request from these environment variables; nothing is written to disk. `INFINITY_GYM_ENVIRONMENT` (default `local`) decides whether the
"TEST ORTAMI" banner is shown: anything other than `production` shows it. The server also fills the
Supabase origin into the page's Content-Security-Policy meta tag.

## Deployment

GitHub Pages, deployed by `.github/workflows/deploy.yml` on every push to `main`. The workflow
writes a static `config.json` from the repository's `STAGING_SUPABASE_URL` and
`STAGING_SUPABASE_PUBLISHABLE_KEY` secrets (Settings → Secrets and variables → Actions) and
assembles a `_site` folder with only the files the browser needs (no `docs/`, workflows or dev server),
fills the Supabase origin into the CSP meta tag, and publishes it. The workflow writes
`"environment":"staging"`, so the test banner is always shown until a production target exists.
No server process runs in production.

Repository Settings → Pages → Build and deployment → Source must be set to **GitHub Actions**
(one-time setup).
