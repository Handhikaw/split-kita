# Deploy frontend SplitKita ke Coolify

Frontend memakai **SvelteKit adapter-node**, jadi build menghasilkan Node server
(`build/`) yang listen di port `3000`. Backend Go tetap terpisah.

```
Browser → https://splitkita.domain (frontend, Coolify)
              │ fetch $PUBLIC_API_BASE_URL + X-API-Key
              ▼
          https://api.splitkita.domain (backend, Coolify)
```

## 1. Buat application di Coolify

1. **+ New Resource** → **Application** → repo `split-kita`.
2. Build pack: **Dockerfile** (ada di root repo).
3. Port: `3000`.
4. Health check path: `/health`.
5. Domain: mis. `https://splitkita.domain` (HTTPS otomatis Coolify).

## 2. Environment variables

```env
# URL absolut backend. Wajib di production kalau beda origin.
PUBLIC_API_BASE_URL=https://api.splitkita.domain

# Google OAuth Web Client ID (sama dengan backend).
PUBLIC_GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com
```

Opsional, biasanya tidak perlu:

```env
# Kalau reverse proxy TIDAK mengirim X-Forwarded-Proto/Host.
# Dockerfile sudah set PROTOCOL_HEADER/HOST_HEADER, jadi kosongkan saja.
# ORIGIN=https://splitkita.domain

# Naikkan kalau ada request body besar (default adapter-node 512K).
# BODY_SIZE_LIMIT=1M
```

Nilai `PUBLIC_*` dibaca **saat runtime** (`$env/dynamic/public`), bukan saat
build. Jadi mengubah env cukup restart/redeploy container, tidak perlu rebuild.

## 3. Wajib sinkron dengan backend & Google

- Backend harus mengizinkan origin frontend:

  ```env
  CORS_ALLOWED_ORIGINS=https://splitkita.domain
  ```

  Persis skema + domain, tanpa trailing slash. Kalau lebih dari satu, pisah
  koma.

- Google Cloud Console → OAuth Client (Web) → **Authorized JavaScript
  origins** → tambahkan `https://splitkita.domain`.

- Kalau `PUBLIC_API_BASE_URL` kosong, request `/api/*` akan dianggap
  same-origin. Itu hanya benar kalau ada reverse proxy yang meneruskan `/api`
  ke backend. Untuk deploy terpisah seperti di atas, isi URL absolut.

## 3b. Cache rules Cloudflare (PWA)

Service worker, manifest, dan `_app/env.js` **tidak boleh** di-cache lama oleh
Cloudflare. Kalau kena cache, update app bisa tertunda sampai 4 jam (Browser
Cache TTL default).

Bikin **Cache Rule** (Caching → Cache Rules) dengan kondisi:

```
http.request.uri.path in {"/service-worker.js" "/manifest.webmanifest" "/offline.html" "/_app/env.js"}
```

Aksi: **Bypass cache**. Verifikasi:

```bash
curl -s -I https://splitkita.domain/service-worker.js | grep -i "cf-cache-status\|cache-control"
```

Harus `cf-cache-status: BYPASS` (atau `DYNAMIC`) dan bukan `HIT`.

## 4. Test lokal

Tanpa Docker:

```powershell
npm run build
$env:PORT = "3000"
$env:PUBLIC_API_BASE_URL = "http://localhost:8080"
$env:PUBLIC_GOOGLE_CLIENT_ID = "xxxxx.apps.googleusercontent.com"
node build
```

Buka `http://localhost:3000`, cek `http://localhost:3000/health`.

Dengan Docker:

```powershell
docker build -t splitkita-frontend .
docker run --rm -p 3000:3000 `
  -e PUBLIC_API_BASE_URL=http://localhost:8080 `
  -e PUBLIC_GOOGLE_CLIENT_ID=xxxxx.apps.googleusercontent.com `
  splitkita-frontend
```

## 5. Yang sudah diatur Dockerfile

- Multi-stage: `npm ci` + `npm run build` → runtime hanya production deps.
- User non-root (`node`).
- `PORT=3000`, `HOST=0.0.0.0`.
- `PROTOCOL_HEADER=x-forwarded-proto` dan `HOST_HEADER=x-forwarded-host`
  untuk Traefik/Coolify.
- Healthcheck memanggil `/health` (endpoint ada di `src/routes/health/+server.ts`).

## 6. Checklist setelah deploy

- [ ] `https://splitkita.domain/health` → `OK`
- [ ] Homepage tampil, tidak ada error hydration.
- [ ] Login Google berhasil (origin sudah didaftarkan).
- [ ] Dashboard memuat bill dari backend production.
- [ ] Buka bill, tambah expense, export CSV/PDF.
- [ ] Reminder WhatsApp + QR tampil.
- [ ] Kalau ada error CORS di console, cek `CORS_ALLOWED_ORIGINS` backend.
- [ ] Kalau ada error "Cross-site POST form submissions are forbidden", set
      `ORIGIN` atau pastikan header proxy diteruskan.

## Catatan

- Frontend tidak butuh akses langsung ke database.
- Jangan taruh secret apa pun di `PUBLIC_*` — semua nilai itu terkirim ke browser.
- `npm audit` menunjukkan beberapa advisory dari dependency; tidak menghalangi
  deploy, tapi bisa ditinjau terpisah.
