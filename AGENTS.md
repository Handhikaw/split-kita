# AGENTS.md — SplitKita Frontend

> Baca file ini dulu sebelum kerja. Ini repo **frontend**; backend Go ada di repo
> terpisah `split-bill-go`.

## 1. Gambaran Umum

- SplitKita: app untuk **Split Bill** (sekali bayar), **Group Bill** (multi-expense),
  dan **Patungan** (goal/patungan dana).
- Mobile-first. Mayoritas user buka dari HP lewat link share WhatsApp.
- Produksi: `https://split-kita.handhikaw.web.id` (Cloudflare Tunnel → Coolify).
- API produksi: `https://api-split-kita.handhikaw.web.id`.

## 2. Tech Stack

- SvelteKit 2 + Svelte 5 (runes: `$state`, `$derived`, `$effect`, `$props`).
- TypeScript strict, Vite 8 (rolldown), Tailwind CSS v4 (theme di `src/app.css`,
  bukan `tailwind.config.js`).
- `@sveltejs/adapter-node` → build Node server di `build/`, listen port 3000.
- PWA: `static/manifest.webmanifest`, `src/service-worker.ts`, `static/offline.html`.

## 3. Commands

```bash
npm run dev        # dev server (Vite)
npm run build      # production build → build/
npm run check      # svelte-check pakai tsconfig.check.json
npm run format     # prettier
```

Penting soal tsconfig:

- `tsconfig.json` **sengaja flat** (tanpa `extends`, `include`, atau `files`).
  Menambahkan salah satunya membuat `vite dev`/dependency optimizer crash di
  Windows: `Tsconfig not found D:/.svelte-kit\tsconfig.json`.
- Editor dan `svelte-check` memakai `tsconfig.check.json` (boleh `extends` + `include`).
- Warning `Your tsconfig.json should extend...` saat sync/build itu **expected**;
  jangan "diperbaiki" dengan menambah `extends`.
- File `.svelte` yang diubah wajib dicek dengan `svelte-autofixer` (Svelte MCP).

## 4. Struktur

```
src/routes/            /, /login, /dashboard, /create, /settings,
                       /split/[id], /group (redirect), /group/[id],
                       /goal/[id], /upgrade, /health
src/lib/api/           client.ts (fetch + X-API-Key), config.ts (BASE URL),
                       split.ts, group.ts, goal.ts, bills.ts, settlement.ts,
                       activity.ts, export.ts
src/lib/money.ts       semua konversi & format uang
src/lib/identity.ts    anonymous auth, Google login, profil, claim peserta
src/lib/stores.svelte.ts  theme + toast
src/lib/actions.ts     action drag-scroll / fade horizontal
src/lib/ocr.ts         OCR struk on-device (tesseract.js, dynamic import)
src/lib/components/    layout, ui, split, group, goal, analytics
src/service-worker.ts  PWA caching
static/                manifest, icons, offline.html, robots.txt
```

## 5. API & Auth

- Base URL dari `PUBLIC_API_BASE_URL` via `$env/dynamic/public` (runtime, bukan build).
- Anonymous: `POST /api/auth/anonymous` + header `X-Anonymous-Id` (UUID) → JWT.
- Semua request: `X-API-Key: <jwt>`.
- Mutasi bill: `X-Participant-ID` (participant hasil claim).
- Google: GSI button → `POST /api/auth/google { id_token }` → JWT + profil.
- localStorage: `sk-anon-id`, `sk-access-token`, `sk-user-id`, `sk-user-profile`,
  `sk-claim-<publicId>`.
- Premium dihitung backend dari `users.role = 'PREMIUM'` (bukan dari isi token).
- CORS backend harus allow origin frontend **persis** + header `X-Anonymous-Id`.
- Settings akun: `GET/PUT /api/me/settings` (currency default & favorit = premium).
  Spesifikasi lengkap di `docs/SETTINGS.md`.

## 6. Aturan Uang

- Kontrak: **string di tepi API, integer minor-unit di dalam**. Jangan pakai float.
- Helper di `src/lib/money.ts`: `currencyMeta`, `parseBackendAmount`,
  `parseUserInput`, `formatMoney`, `toBackendMajor`, `toMinor`, `formatInputLive`.
- Input nominal **wajib** pakai `MoneyInput.svelte` (live grouping ribuan + caret
  tidak lompat). Jangan pakai `<input type="number">`.
- IDR/JPY/KRW 0 desimal; USD/EUR/SGD/dll 2 desimal dengan locale masing-masing.

## 7. UI / Styling

- Mobile-first. Shell: `.sk-shell` → 420px, `md` 560px, `lg` 680px.
- Bottom bar fixed wajib pakai `env(safe-area-inset-bottom)`; padding konten ikut.
- Modal/sheet: `.sk-sheet-overlay` + `.sk-sheet` (bottom sheet di HP, dialog tengah
  di `md+`). Jangan bikin overlay manual baru.
- Pakai class `.sk-*` yang ada (`sk-card`, `sk-btn-*`, `sk-input`, `sk-tag`, dll)
  dan CSS vars `--sk-*`. Jangan hardcode warna baru.
- Tap target minimal ~40px; input 16px di mobile (anti auto-zoom iOS).
- Copy UI **bahasa Indonesia**; komentar, nama variabel, dan commit **English**.
- Tema default dark; kelas `.light` untuk terang via `ThemeToggle`.
- Cek responsive minimal di 360, 390, dan 1280px:
  `document.documentElement.scrollWidth > window.innerWidth` harus `false`.

## 8. PWA

- Service worker: precache aset `build` + `files`; cache-first untuk
  `/_app/immutable/*`, `/icons/*`, manifest; network-first untuk navigasi dengan
  fallback `/offline.html`.
- **Jangan pernah cache** `/api/*` dan `/_app/env.js` (env harus selalu fresh).
- Registrasi SW hanya di production (`!dev`) di `src/routes/+layout.svelte`.
- Cloudflare **wajib** punya Cache Rule bypass untuk:
  `/service-worker.js`, `/manifest.webmanifest`, `/offline.html`, `/_app/env.js`.
  Tanpa itu update bisa tertahan sampai 4 jam (Browser Cache TTL).

## 9. Deploy (Coolify + Cloudflare Tunnel)

Frontend env:

```env
PUBLIC_API_BASE_URL=https://api-split-kita.handhikaw.web.id
PUBLIC_GOOGLE_CLIENT_ID=<client id>
```

Backend env yang harus sinkron:

```env
CORS_ALLOWED_ORIGINS=https://split-kita.handhikaw.web.id
GOOGLE_CLIENT_ID=<client id yang sama>
```

- `PUBLIC_*` dibaca saat runtime (`$env/dynamic/public`), tapi Coolify bisa
  menandainya build-time → lakukan **redeploy**, bukan cuma restart.
- Google Cloud Console → OAuth Client (Web) → Authorized JavaScript origins:
  `https://split-kita.handhikaw.web.id`.
- Healthcheck: `/health`.
- Detail lengkap: `DEPLOY_COOLIFY.md`.

## 10. Gotcha yang Sering Kejadian

- `Google Identity Services tidak tersedia`: tombol harus dirender **setelah**
  `loading = false` + `await tick()` (lihat `src/routes/login/+page.svelte`).
- GSI error `origin is not allowed`: origin belum didaftarkan di Google Console.
- CORS error di browser: `CORS_ALLOWED_ORIGINS` backend salah/kurang, atau
  `X-Anonymous-Id` belum ada di `Access-Control-Allow-Headers`.
- Env sudah diubah tapi site masih pakai nilai lama: Cloudflare cache
  `/_app/env.js` → purge atau andalkan Cache Rule.
- 502 sesaat setelah deploy = container swap; tunggu ~10–20 detik lalu cek `/health`.
- `curl` ke API dari laptop bisa 200, tapi browser tetap kena CORS kalau origin
  belum di-allow backend (CORS hanya berlaku di browser).

## 11. Definition of Done

- `npm run check` → 0 error (12 warning lama boleh).
- `svelte-autofixer` bersih untuk semua `.svelte` yang diubah.
- `npm run build` sukses.
- Tidak ada horizontal overflow di 390px & 1280px; bottom bar aman dari safe-area.
- Uang: ketik `1500000` → tampil live `1.500.000`, caret tidak lompat.

---

## Svelte MCP

Gunakan Svelte MCP server untuk dokumentasi Svelte 5/SvelteKit:

1. **list-sections** — panggil pertama saat ada pertanyaan Svelte/SvelteKit.
2. **get-documentation** — ambil semua section relevan dari hasil list-sections.
3. **svelte-autofixer** — wajib sebelum menyerahkan kode `.svelte`; ulangi sampai
   tidak ada issue/suggestion.
4. **playground-link** — hanya jika user minta dan kode **tidak** ditulis ke file proyek.
