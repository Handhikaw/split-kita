# Pengaturan (Config) — Desain & Aturan

Dokumen ini adalah acuan fitur **Config** SplitKita: apa yang bisa diatur,
mana yang premium, bentuk API, dan perilaku default.

## 1. Prinsip

- Menu Config **terbuka untuk semua user**.
- Item premium tetap terlihat, diberi badge **PRO** + ikon gembok.
- User free yang menekan item premium diarahkan ke `/upgrade` (bukan error).
- Nilai default selalu aman kalau user belum pernah menyimpan setting.
- Setting hanya memengaruhi **bill baru**; bill lama tidak berubah.
- Backend adalah sumber kebenaran. localStorage hanya untuk fallback/UX.

## 2. Matriks Free vs Premium

### Free (semua user)

| Setting | Perilaku |
| --- | --- |
| Tema | Dark / Light / System — tersimpan di akun (`theme`), ikut device lain |
| Format tanggal | Ringkas (`6 Des`) / `DD/MM/YYYY` / `MM/DD/YYYY` (`date_format`) |
| Currency picker | Bisa pilih semua currency, default **IDR**, mengingat **terakhir dipakai** |
| Notifikasi dasar | On/off notifikasi aktivitas |
| Akun | Nama tampilan, avatar, logout |

### Premium (badge PRO)

| Setting | Key | Contoh | Catatan |
| --- | --- | --- | --- |
| Default currency | `default_currency` | `IDR` | Dipakai saat Create |
| Favorit currency | `favorite_currencies` | `["IDR","USD","SGD"]` | Maks **4**, tampil sebagai chips |
| Default tipe tagihan | `default_bill_type` | `split` | Langsung terpilih di Create |
| Default pajak & service | `default_tax_percent`, `default_service_percent` | `11`, `5` | Persen; dipakai lewat tombol preset |
| Kategori favorit | `favorite_categories` | `["Makanan","Transportasi"]` | Maks **6**, diurutkan dulu di form |
| Default export | `export_format` | `csv` \| `pdf` | Format terpilih di menu Export |
| Pesan pengingat | `reminder_include_amount`, `reminder_tone` | `true`, `friendly` \| `formal` | Gaya teks WhatsApp |
| Privasi share | `share_edit_mode`, `require_claim` | — | **Ditunda**: butuh enforcement backend |
| Auto-archive | `auto_archive_days` | — | **Ditunda**: butuh subsystem arsip |

Item yang **tidak** masuk config: limit free (2 hari, 5 peserta, 15 transaksi),
format angka per currency, dan aturan bisnis lain.

## 3. Struktur Data

Tabel `user_settings`:

```sql
CREATE TABLE user_settings (
    user_id     bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    preferences jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at  timestamptz NOT NULL DEFAULT now()
);
```

Isi `preferences` (Fase 1–2):

```json
{
  "theme": "dark",
  "date_format": "dmy",
  "default_currency": "IDR",
  "favorite_currencies": ["IDR", "USD"],
  "default_bill_type": "split",
  "default_tax_percent": 11,
  "default_service_percent": 5,
  "favorite_categories": ["Makanan", "Transportasi"],
  "export_format": "pdf",
  "reminder_include_amount": true,
  "reminder_tone": "friendly"
}
```

`theme` = `"" | "dark" | "light" | "system"` (`""` = preferensi lokal device).
`date_format` = `"" | "dmy" | "mdy"` (ringkas / DD-MM / MM-DD). Field lain premium.

Field baru ditambahkan tanpa migration (JSONB). Validasi di Go memakai struct.

## 4. API

```
GET /api/me/settings   (X-API-Key)
PUT /api/me/settings   (X-API-Key, premium-only)
```

Contoh response `GET`:

```json
{
  "code": "OK",
  "message": "success",
  "data": {
    "theme": "dark",
    "default_currency": "IDR",
    "favorite_currencies": [],
    "default_bill_type": "split",
    "default_tax_percent": 0,
    "default_service_percent": 0,
    "favorite_categories": []
  }
}
```

Contoh request `PUT`:

```json
{
  "theme": "light",
  "default_currency": "IDR",
  "favorite_currencies": ["IDR", "USD"],
  "default_bill_type": "group",
  "default_tax_percent": 11,
  "default_service_percent": 5,
  "favorite_categories": ["Makanan"]
}
```

Aturan:

- `GET` untuk user free mengembalikan `theme` + `date_format` tersimpan, dan
  **default** untuk field premium.
- `PUT` field premium dari user free → `403 FORBIDDEN`; `theme` & `date_format`
  boleh untuk free.
- Tema dan format tanggal dianggap preferensi semua user.
- Currency harus didukung backend (`money.IsSupportedCurrency`).
- Favorit: maks 4, unik, tanpa duplikat.
- Field yang tidak dikirim tidak diubah.
- `updated_at` di-update otomatis.

## 5. Perilaku Currency Picker

Urutan penentuan currency awal saat Create:

1. `default_currency` dari settings (premium).
2. `sk-last-currency` di localStorage (semua user).
3. `IDR`.

Saat user memilih currency:

- Simpan ke `sk-last-currency` (selalu).
- Untuk premium, pilihan ini **tidak** otomatis mengubah default (default diatur di Config).

Tampilan picker:

- Trigger full-width: bendera + kode + nama + chevron.
- Sheet berisi:
  - Chips **Favorit** (premium; kalau kosong tampil hint).
  - Search.
  - Daftar semua currency (12 yang didukung frontend).
  - Untuk free: catatan “Favorit mata uang khusus Premium” + link `/upgrade`.

## 6. Halaman `/settings`

- Header dengan back ke `/dashboard`.
- Section **Preferensi Tagihan**:
  - Mata uang default (premium).
  - Favorit mata uang (premium).
- Item premium untuk free: disabled + badge PRO + klik → `/upgrade`.
- Tombol **Simpan** hanya aktif kalau ada perubahan dan user premium.
- Sukses → toast; gagal → pesan dari API.

Entry point: ikon gear di header dashboard (dan/atau kartu profil).

## 7. Fase

| Fase | Status | Isi |
| --- | --- | --- |
| 1 | ✅ | Tabel + API settings, currency picker baru, default currency + favorit, halaman `/settings` |
| 2 | ✅ | Tema lintas device (free), default tipe tagihan, default pajak/service (preset), kategori favorit |
| 3 | ✅ sebagian | Format tanggal (free), default export, gaya pesan pengingat |
| 4 | — | Privasi share (enforcement backend), auto-archive (subsystem arsip), reminder terjadwal |

### Format tanggal & pengingat (Fase 3)

- `date_format` hanya memengaruhi **teks tanggal** (mis. tanggal pengeluaran
  dan preview di Create). `<input type="date">` tetap mengikuti browser.
- `reminder_*` hanya mengubah **isi pesan** tombol “Ingatkan” (wa.me). Tidak ada
  pengiriman otomatis/terjadwal — itu butuh scheduler + provider WhatsApp.
- `export_format` hanya menentukan format awal di menu Export; user tetap bisa
  ganti sekali klik.

### Pajak & service (Fase 2)

Nilai di app adalah **nominal**, bukan persen. Karena itu default persen
**tidak** diterapkan otomatis (bisa salah hitung). Di halaman split bill muncul
tombol **“Pakai default: PPN 11% · Service 5%”** (premium, hanya kalau pajak &
service masih 0). Tombol menghitung nominal dari subtotal lalu memanggil commit
yang sama seperti input manual.

## 8. Testing Checklist

- Free user: `GET` → default; `PUT` → 403.
- Premium: simpan `IDR` + `["IDR","USD"]`, reload → nilai sama.
- Favorit > 4 → 400.
- Currency tidak didukung → 400.
- Create: currency awal = default premium; kalau belum ada = last used; kalau kosong = IDR.
- Picker: search, pilih, sheet tertutup, nilai tersimpan.
- **Tema**: ganti di device A → reload device B (akun sama) → tema ikut.
- **Tipe tagihan default**: set Patungan → Create langsung memilih Patungan.
- **Preset pajak/service**: set 11/5 → buka split bill kosong → tombol preset muncul,
  klik → nominal pajak/service terisi dari subtotal.
- **Kategori favorit**: set Makanan/Transportasi → buka form pengeluaran → dua
  kategori itu tampil paling depan.
- Free: ganti tema tetap tersimpan; field premium lain ditolak 403.
- Tidak ada horizontal overflow di 390px.
