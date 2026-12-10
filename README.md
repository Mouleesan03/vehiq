# Vehiq

A mobile-only Progressive Web App for vehicle repair shops. The shop owner finds a customer by number plate or phone, calls or WhatsApps them, prints a QR sticker for the vehicle and scans it next time.

One deployment = one shop = one owner. No accounts, no sign-up. All shop branding comes from environment variables, so the same code serves a bike shop, a car garage or a lorry workshop.

First client: **Master Engineering Works** (motorbikes, Sri Lanka).

---

## Stack

- Next.js 15 (App Router, TypeScript, Server Actions) on Vercel
- Prisma + PostgreSQL (Supabase)
- Tailwind CSS v4, shadcn-style components (vaul bottom sheets, sonner toasts), lucide-react, framer-motion
- PWA with `@serwist/next` (manifest, service worker, offline fallback)
- zod validation, bcrypt PIN, HMAC-signed session cookie (Web Crypto)
- QR: `qrcode` (generate), native `BarcodeDetector` or `@zxing/browser` (scan)
- Plate reading: `tesseract.js` (runs on the phone)

## Screens

| Route | What it does |
|---|---|
| `/login` | Dial-pad PIN screen. 5 wrong tries → 5-minute lockout (per IP). Shows "Locked after 30 min without use" after an auto-lock. |
| `/` Search | Auto-focused search by partial plate, phone or name. "Recently viewed" when empty. |
| `/v/[number]` | Plate badge, customer, **Call** / **WhatsApp**, QR code, Print sticker, Edit, Delete (bottom-sheet confirm). |
| `/v/[number]/edit` | Edit form. Changing the number is allowed (duplicates are rejected). |
| `/add` | Number, name, phone (+ type picker only when the shop has more than one type). `?number=` prefills. |
| `/scan` | Full-screen camera. QR mode (default) or **Read plate** (OCR → confirm/edit → look up). Not found → "Register this vehicle". Manual entry if the camera is blocked. |
| `/sticker/[number]` | 62 × 40 mm label: shop name, number, QR. Prints with the phone's print dialog. |
| `/~offline` | Offline fallback. Shows the recently viewed customers saved on the phone, with Call buttons. |

---

## Environment variables

| Variable | Required | Example | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | `postgresql://postgres.REF:PW@aws-0-REGION.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1` | Supabase **Transaction pooler** (port 6543), used by the app. Keep the `?pgbouncer=true&connection_limit=1`. |
| `DIRECT_URL` | yes | `postgresql://postgres.REF:PW@aws-0-REGION.pooler.supabase.com:5432/postgres` | Supabase **Session pooler** (port 5432), used only for migrations. |
| `ADMIN_PIN_HASH` | yes | `$2b$12$…` | bcrypt hash of the owner's PIN (4–12 digits). Generate with `npm run hash-pin`. |
| `SESSION_SECRET` | yes | 43 random chars | At least 32 characters. `npm run hash-pin` prints a fresh one. Changing it signs everyone out. |
| `APP_NAME` | no | `Vehiq` | Product name on login, splash, install prompt and PWA manifest. |
| `SHOP_NAME` | no | `Master Engineering Works` | Header, QR stickers, page footers. |
| `DEFAULT_VEHICLE_TYPE` | no | `BIKE` | One of `BIKE`, `THREE_WHEELER`, `CAR`, `VAN`, `LORRY`, `OTHER`. |
| `ENABLED_VEHICLE_TYPES` | no | `BIKE,THREE_WHEELER` | Types this shop handles. With one type (the default) the form has only 3 fields and labels say e.g. "Bike number". |
| `LOCK_MODE` | no | `daily` | `daily`: the PIN is asked once a day; the app stays open until the date changes (in `APP_TIMEZONE`, default `Asia/Colombo`). `idle`: lock after `AUTO_LOCK_MINUTES` without use. |
| `AUTO_LOCK_MINUTES` | no | `30` | Only with `LOCK_MODE=idle`: lock after this many minutes without use. `0` turns it off. |
| `ICON_STYLE` | no | `gear` | App icon: `gear` (a gear with a letter, default) or `vehiq` (the V with scanner corners). |
| `ICON_TEXT` | no | `V` | 1–2 characters inside the gear. Default: first letter of `APP_NAME`. |
| `ACCENT_COLOR` | no | `#5B5EF4` | Hex colour. Used across the UI and baked into the app icons at build time. |
| `ANTHROPIC_API_KEY` | no | — | Turns on AI plate reading (Claude vision). Scan then reads plates far more accurately; without it the phone's built-in OCR is used. Each read is one small API call (about 15 at most per scan visit). |

> **`.env` files and the `$` sign.** Next.js expands `$VAR` inside `.env` files, and bcrypt hashes are full of `$`. In `.env` / `.env.local` write each `$` as `\$`. In the Vercel dashboard paste the hash as it is. `npm run hash-pin` prints both forms.

---

## Local setup

Requirements: Node 20+ and a Postgres database (a free Supabase project, or a local one).

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run hash-pin
```

Paste the printed `ADMIN_PIN_HASH` (escaped form) and `SESSION_SECRET` into `.env`, set `DATABASE_URL` and `DIRECT_URL`, then:

```bash
npm run db:migrate
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Open http://localhost:3000 and sign in with your PIN. The seed adds 10 sample bikes (`WP BAB-1234`, …).

**No Postgres at hand?** `npx prisma dev -d` starts a local Prisma Postgres and prints a URL. Use it as `DIRECT_URL`, and the same URL plus `&pgbouncer=true&connection_limit=1` as `DATABASE_URL`.

**Testing on a real phone.** The camera only works over HTTPS (or on `localhost`). Deploy a preview to Vercel, or tunnel your dev server (for example `npx localtunnel --port 3000`). The service worker is disabled in `npm run dev`; use `npm run build && npm start` to test offline mode and install prompts.

### Scripts

| Script | Does |
|---|---|
| `npm run dev` | Dev server (no service worker). |
| `npm run build` | Generates icons from `ACCENT_COLOR`, then `next build` (includes the service worker). |
| `npm start` | Runs the production build. |
| `npm run hash-pin` | Prompts for a PIN (hidden) and prints `ADMIN_PIN_HASH` + a fresh `SESSION_SECRET`. |
| `npm run icons` | Regenerates PWA icons only. |
| `npm run db:migrate` | Create/apply migrations in development. |
| `npm run db:deploy` | Apply migrations in production. |
| `npm run db:seed` | Insert 10 sample bikes (safe to re-run). |
| `npm run db:studio` | Browse the data. |

---

## Deploying a new shop: Supabase + Vercel

Each shop gets its own Supabase project (database) and its own Vercel project (hosting). Same Git repository.

### 1. Database on Supabase

1. Go to supabase.com → **New project**. Name it after the shop (e.g. `vehiq-mani-garage`), set a strong **database password** (save it), region **Southeast Asia (Singapore)** for Sri Lanka. Free plan is enough.
2. When it is ready, click **Connect** (top bar) → **ORMs** tab → **Prisma**. It shows two lines:
   - `DATABASE_URL` → the **Transaction pooler** (port **6543**). Make sure it ends with `?pgbouncer=true&connection_limit=1`.
   - `DIRECT_URL` → the **Session pooler** (port **5432**).
   Replace `[YOUR-PASSWORD]` with the database password in both. If the password has symbols like `@ # / ?`, URL-encode them (e.g. `@` → `%40`).
3. You don't need to create tables by hand — the first Vercel build runs the migrations.

> Use the **pooler** URLs (`…pooler.supabase.com`), not `db.xxxx.supabase.co`: the direct host is IPv6-only and Vercel builds can't reach it.
>
> Free Supabase projects pause after 7 days without any traffic. A shop that opens the app daily never hits this; if it happens, open the project in Supabase and click **Restore**.

### 2. PIN

On your computer run `npm run hash-pin`, enter the owner's PIN (4–12 digits) and keep the output.

### 3. Hosting on Vercel

1. vercel.com → **Add New → Project** → import the GitHub repository. Name it after the shop.
2. Framework preset: **Next.js** (auto-detected). Leave Build Command as default — Vercel runs the `vercel-build` script from `package.json`, which does `prisma generate` → `prisma migrate deploy` (creates/updates tables) → `next build`.
3. **Environment Variables** (before the first deploy):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Supabase Transaction pooler URL (6543, with `?pgbouncer=true&connection_limit=1`) |
   | `DIRECT_URL` | Supabase Session pooler URL (5432) |
   | `ADMIN_PIN_HASH` | from `npm run hash-pin` (paste as-is, no backslashes) |
   | `SESSION_SECRET` | from `npm run hash-pin` |
   | `SHOP_NAME` | e.g. `Master Engineering Works` |
   | `DEFAULT_VEHICLE_TYPE` | e.g. `BIKE` |
   | optional | `APP_NAME`, `ENABLED_VEHICLE_TYPES`, `ACCENT_COLOR`, `AUTO_LOCK_MINUTES`, `ANTHROPIC_API_KEY` |

4. **Deploy.** When it finishes, open the URL and sign in with the PIN.
5. *(Optional)* Load the 10 sample bikes into Supabase from your computer: put the two Supabase URLs in `.env` and run `npm run db:seed`.
6. *(Optional)* Settings → Domains → add a custom domain (e.g. `mani.vehiq.lk`). The QR stickers encode the domain the page was opened on, so pick the final domain **before** printing stickers.
7. **Install on the owner's phone.**
   - Android (Chrome): open the site, sign in, tap **Install** on the Vehiq banner.
   - iPhone (Safari): open the site, tap **Share → Add to Home Screen** (a one-time hint explains this).

Every `git push` to `main` redeploys automatically and applies any new migrations.

Example for a car garage:

```
SHOP_NAME="Silva Auto Care"
DEFAULT_VEHICLE_TYPE="CAR"
ENABLED_VEHICLE_TYPES="CAR,VAN,THREE_WHEELER"
ACCENT_COLOR="#10B981"
```

Changing branding env vars needs a redeploy (Vercel → Deployments → Redeploy), because the manifest, icons and static pages are built with them.

To change the owner's PIN: run `npm run hash-pin`, replace `ADMIN_PIN_HASH` in Vercel, redeploy. To also sign out every device, change `SESSION_SECRET`.

---

## How it works

**Auth.** No user table. `middleware.ts` checks a signed, httpOnly, `Secure`, `SameSite=Lax` cookie on every page and API route except `/login`, the offline page and PWA assets. The session lasts up to 90 days but **auto-locks after `AUTO_LOCK_MINUTES` (default 30) without use**: each request while active pushes the timer back, a light heartbeat keeps it alive while the owner taps around, and an inline check locks even pages the service worker shows from its offline cache. Customer details on the offline page are hidden once locked. API routes answer `401` instead of redirecting. Failed logins are counted per IP in the `LoginAttempt` table, so the lockout works across serverless instances. Log out (⋯ menu) also clears the customer data cached on the phone.

**Data.** `Vehicle.vehicleNumber` is the primary key, normalised (uppercase, no spaces/dashes: `WPBAB1234`); `displayNumber` keeps what the owner typed. Phones are validated as Sri Lankan mobiles (`07XXXXXXXX`, `+947XXXXXXXX`, with or without spaces) and stored as `+947XXXXXXXX`.

**Offline.** Every saved vehicle is kept on the phone (`/api/plates`, refreshed in the background), so Search answers instantly from the first letter and works without signal. With no connection the service worker serves the precached offline page, which renders the requested screen (search, vehicle, add, edit) from that on-phone data. Adds, edits and deletes made offline (or while the server can't be reached) go into an outbox in `localStorage` and are sent in order as soon as the connection is back (on app open, on the `online` event and every 30 s); a banner shows how many changes are waiting. If the same number was registered meanwhile, the phone's newer details win. After one online sign-in the phone keeps a salted PBKDF2 hash of the PIN so it can unlock offline; logout removes it and the on-phone list (queued changes are kept until they sync). Scanning needs a connection.

**Plate reading.** Tesseract runs on the phone. The first use downloads the OCR engine and English model (~4 MB) from a CDN, so it needs internet once; after that the browser caches it. The result is always shown for the owner to confirm or fix before looking it up.

**Stickers.** The QR encodes `https://<your-domain>/v/<NUMBER>`, so the phone's normal camera app opens the record too. The sticker page is sized for 62 × 40 mm labels; on a normal A4 printer it prints in the top-left corner.

## Project layout

```
prisma/              schema, migrations, seed
scripts/             hash-pin, gen-icons
src/middleware.ts    auth gate
src/app/login/       login page + server actions (login/logout, rate limit)
src/app/(app)/       signed-in shell: search, scan, add, vehicle details/edit
src/app/sticker/     printable QR sticker
src/app/~offline/    offline fallback
src/app/sw.ts        service worker (Serwist)
src/app/manifest.ts  PWA manifest from env
src/lib/             config (env), session, db, actions, validation, vehicle helpers, OCR
src/components/      ui primitives, shell (header, tab bar, install prompt), vehicle widgets
```
