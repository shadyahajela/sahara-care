# Sahara Care

<p align="center"><img src="public/logo-lockup.svg" alt="Sahara Care logo" width="420"></p>

Backup home care for families who live far away, starting in Faridabad,
Haryana. When a regular at-home nurse or caregiver does not come, Sahara
Care aims to alert a small pre-selected bench of verified local nurses and
trained attendants, with a Senior Mode for elderly patients that starts with a Hindi/English language choice and
proof-of-care updates for family elsewhere.

Live prototype: https://sahara-care.pages.dev

## Current status

- Clickable prototype with sample caregiver profiles (demo data only)
- Senior Mode: two huge language buttons (Hindi/English) first, then one huge help button, voice prompts in the chosen language, 3-tap flow
- Interest registration for families, caregivers, and institutes, saved to
  a Cloudflare D1 database via `functions/api/interest.js`
- Login flow for every user type (`functions/api/auth/`): family,
  caregiver (registered nurse or trained attendant), and institute
  accounts can sign up publicly; coordinator accounts are invite-only.
  Each role lands on its own home screen. Senior Mode has no login.
  Passwords are PBKDF2-hashed; sessions are HttpOnly cookies backed by D1
- Backup requests and care passports are demo flows and do not save data
- This is not an emergency service. For a medical emergency, call 112.

## Project structure

- `public/index.html` — the site
- `functions/api/interest.js` — interest registration API
- `schema.sql` — D1 database schema
- `wrangler.toml` — Cloudflare Pages and D1 binding configuration

## Deploying

A GitHub Actions workflow (`.github/workflows/deploy.yml`) deploys every
commit to `main` to the Cloudflare Pages project `sahara-care`, using
repository secrets for the Cloudflare API token and account ID. The D1
binding is named `DB`.
