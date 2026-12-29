# Sahara Care

Backup home care for families who live far away, starting in Faridabad,
Haryana. When a regular at-home nurse or caregiver does not come, Sahara
Care aims to alert a small pre-selected bench of verified local nurses and
trained attendants, with a Hindi-first Senior Mode for elderly patients and
proof-of-care updates for family elsewhere.

Live prototype: https://sahara-care.pages.dev

## Current status

- Clickable prototype with sample caregiver profiles (demo data only)
- Senior Mode: one huge Hindi help button, voice prompts, 3-tap flow
- Interest registration for families, caregivers, and institutes, saved to
  a Cloudflare D1 database via `functions/api/interest.js`
- Backup requests and care passports are demo flows and do not save data
- This is not an emergency service. For a medical emergency, call 112.

## Project structure

- `public/index.html` — the site
- `functions/api/interest.js` — interest registration API
- `schema.sql` — D1 database schema
- `wrangler.toml` — Cloudflare Pages and D1 binding configuration

## Deploying

Cloudflare Pages is connected to this repository, so commits to `main`
deploy automatically. Pages settings: build command `exit 0`, build output
directory `public`. The D1 binding is named `DB`.
