# TugasKita

Aplikasi agency jasa & pendampingan tugas kuliah: landing page, pemesanan,
manajemen pesanan, dan status pesanan. Dibangun dengan Next.js + Supabase,
tanpa payment gateway (pembayaran manual di luar aplikasi).

## Fitur

- **Landing page** dengan katalog paket: Makalah Hemat (Rp30.000), Makalah
  Standar (Rp50.000), Makalah Plus (Rp75.000), dan PPT dari Makalah (Rp30.000).
- **Form pemesanan** minimal: judul dan tenggat wajib; detail lain opsional.
- **Lampiran opsional**: client dapat mengunggah PDF, Word, atau gambar
  pendukung (maksimal 5 file, 4 MB per file, total 15 MB). File bersifat privat
  dan hanya bisa diunduh admin dari detail pesanan.
- **Halaman status pesanan**: timeline, rincian, kuota revisi, dan instruksi
  pembayaran manual.
- **Dashboard admin**: daftar pesanan, filter status, detail pesanan, aksi
  status, konfirmasi pembayaran, serta pengelolaan kuota revisi.
- **Alur status**: `baru → diproses → setengah_jadi → dibayar → revisi → selesai`.
- **Mode lokal**: tanpa kredensial Supabase, data disimpan di
  `.data/orders.json` dan file lampiran di `.data/attachments/` sehingga
  aplikasi langsung bisa dicoba.

## Menjalankan

```bash
npm install
cp .env.local.example .env.local   # lalu sesuaikan nilainya
npm run dev
```

Buka `http://localhost:3000`.

- Admin: `http://localhost:3000/admin`
- Login admin memakai `ADMIN_PASSWORD` (minimal 16 karakter). Tidak ada
  password default: jika variabel itu kosong atau terlalu pendek, login
  ditolak (fail-closed).

## Pengujian

```bash
npm test              # unit test (Vitest)
npm run test:coverage # unit test + laporan coverage
npm run test:e2e      # build + E2E Playwright (Chromium)
npm run test:e2e:ui   # E2E dengan UI Playwright
```

Pertama kali, pasang browser Playwright:

```bash
npx playwright install chromium
```

E2E memakai tiga server production lokal (port 3100, 3101, dan 3102) dengan
`.data` terpisah di direktori temp, bukan database production. Skenario yang
diuji: pembuatan pesanan, status publik, login admin, seluruh transisi status,
kuota revisi, 2FA, penolakan login saat 2FA belum dikonfigurasi di production,
cookie sesi, security headers, unggah lampiran, penolakan file palsu, serta
unduhan lampiran khusus admin.

CI GitHub Actions menjalankan lint, type check, unit test, build, dan E2E pada
setiap Pull Request (`.github/workflows/test.yml`).

## Supabase

1. Buat project di [supabase.com](https://supabase.com).
2. Jalankan isi `supabase/schema.sql` di SQL Editor.
3. Isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di `.env.local`.
4. Restart dev server. Dashboard admin akan menampilkan mode Supabase.

> Service role key hanya dipakai di server (server actions). Jangan
> menaruhnya di variabel `NEXT_PUBLIC_*`.

### Lampiran pesanan

- Format yang diterima: PDF, DOC, DOCX, JPG/JPEG, PNG, WebP, HEIC, dan HEIF.
  AVIF sengaja ditolak.
- Batas: 5 file per pesanan, 4 MB per file, total 15 MB.
- Server memeriksa isi file (magic bytes, struktur ZIP/OLE), bukan hanya
  ekstensi atau MIME dari browser. Nama file dibersihkan sebelum ditampilkan;
  path penyimpanan selalu memakai UUID.
- Pada mode Supabase, file disimpan di bucket **privat**
  `order-attachments`. Bucket dan limitnya dibuat oleh migrasi. Tidak ada
  policy publik; unduhan hanya lewat route admin yang memeriksa sesi.
- Pada mode lokal, file disimpan di `.data/attachments/` dan tetap hanya
  dapat diakses lewat route admin.
- File staging berumur lebih dari 1 jam dibersihkan secara oportunistik.
  Pesanan yang gagal tidak meninggalkan file final.
- Jika `SESSION_SECRET` tidak valid, unggahan lampiran ditolak (fail-closed),
  tetapi pesanan tanpa lampiran tetap dapat dibuat.

Untuk database yang sudah berjalan, terapkan migrasi lampiran:

```bash
npx supabase db push --linked
```

Migrasi `20261026120000_order_attachments.sql` menambahkan kolom
`orders.attachments` dan bucket privat. `supabase/schema.sql` sudah memuat
keduanya untuk instalasi baru. Di dashboard Supabase, pastikan bucket
`order-attachments` tetap **private** dan limitnya 4 MB.

## Keamanan admin

- **Fail-closed**: tanpa `ADMIN_PASSWORD` (minimal 16 karakter) dan
  `SESSION_SECRET` (minimal 16 karakter), login tidak bisa dipakai sama
  sekali. Password lebih pendek dianggap belum dikonfigurasi, bukan dipakai
  apa adanya.
- **Rate limit login**: maksimal 5 percobaan per 15 menit per IP. Percobaan
  berlebih diblokir sementara.
- **Rate limit pesanan**: maksimal 5 pesanan per jam per IP.
- **Rate limit unggahan lampiran**: maksimal 40 unggahan per jam per IP.
  Endpoint unggahan juga memeriksa origin/`Sec-Fetch-Site` dan memakai token
  staging bertanda tangan; client tidak bisa menentukan nama path atau tipe
  file yang disimpan.
- **Lampiran privat**: tidak ada URL publik. Route unduhan admin memeriksa
  sesi, mengembalikan 404 untuk pengunjung tanpa sesi, memakai
  `Content-Disposition: attachment`, `nosniff`, dan `Cache-Control: no-store`.
  Pemegang kode pelacakan tidak otomatis bisa mengunduh lampiran.
- **Rate limit tidak fail-open**: kalau RPC `consume_rate_limit` gagal,
  hitungan jatuh ke bucket in-memory per-proses, bukan mengizinkan semua
  request. Reset rate limit membersihkan bucket lokal dan baris database.
- **IP tepercaya**: IP klien hanya diambil dari `x-vercel-forwarded-for`
  ketika berjalan di Vercel, atau dari `x-forwarded-for` yang dihitung dari
  kanan sebanyak `TRUSTED_PROXY_HOPS` (default 1). `x-real-ip` dan entri XFF
  di sebelah kiri diabaikan karena bisa dikirim klien. Tanpa IP tepercaya,
  request masuk bucket bersama supaya rate limit tidak bisa dilewati dengan
  memalsukan header.
- **Sesi 8 jam** dengan cookie `httpOnly`, `sameSite=lax`, dan `secure` di
  production.
- **Session versioning**: token berisi versi turunan dari password. Mengganti
  `ADMIN_PASSWORD` otomatis membatalkan semua sesi lama.
- **Audit log**: percobaan login (berhasil/gagal/diblokir) dan pemblokiran
  pesanan dicatat di tabel `auth_logs`. IP disimpan sebagai hash memakai
  `SESSION_SECRET`, bukan IP mentah; tanpa secret yang valid, IP tidak
  disamarkan dan semua request berbagi bucket rate limit. Ringkasan
  aktivitas terakhir tampil di dashboard admin.
- **2FA TOTP wajib di production**: `ADMIN_TOTP_SECRET` harus terisi.
  Selama `NODE_ENV=production` dan secret kosong, login admin ditolak
  seluruhnya (fail-closed) dan alasannya dicatat di audit log — password saja
  tidak cukup untuk dashboard admin. Login lalu meminta password + kode 6
  digit dari Google Authenticator/Authy/1Password. Setiap kode hanya bisa
  dipakai sekali (replay ditolak lewat tabel `totp_state` dan fungsi
  `consume_totp_step`). `ADMIN_REQUIRE_2FA=false` hanya untuk server E2E dan
  tidak boleh diset di deployment nyata.
- **Security headers**: HSTS, CSP, `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy`, dan
  `Permissions-Policy` dipasang lewat `next.config.ts`. Header `X-Powered-By`
  dimatikan. CSP saat ini masih mengizinkan inline script karena bootstrap
  Next.js; nonce/CSP ketat bisa menjadi langkah lanjutan.
- Logika rate limit memakai fungsi Postgres `consume_rate_limit` agar
  penghitungan atomik.
- **Retensi data**: baris `rate_limits` dan `auth_logs` dibersihkan otomatis
  (lihat bagian berikut), jadi tabel keamanan tidak tumbuh selamanya.

### Retensi data keamanan

`supabase/migrations/20261025120000_security_retention.sql` menambahkan
fungsi pembersihan:

| Data | Retensi default | Fungsi |
| --- | --- | --- |
| `rate_limits` | 1 hari | `prune_rate_limits(interval)` |
| `auth_logs` | 90 hari | `prune_auth_logs(interval)` |

Keduanya dipanggil sekaligus oleh `prune_security_data()`. Retensi di bawah
1 jam (rate limit) atau 1 hari (audit log) ditolak supaya baris yang masih
aktif tidak ikut terhapus — menghapus baris rate limit yang belum
kedaluwarsa sama saja mereset hitungan.

Kalau pg_cron aktif di project Supabase, migrasi otomatis menjadwalkan
`prune_security_data()` setiap hari pukul 03:17 UTC. Kalau belum, aktifkan
dulu pg_cron (Dashboard Supabase → Database → Extensions), lalu jalankan
ulang blok `do $$ ... $$` di migrasi tersebut. Pembersihan manual:

```sql
select * from public.prune_security_data();
```

Mode lokal (tanpa Supabase) memakai aturan yang sama: bucket rate limit yang
kedaluwarsa dibuang dari memori, dan `.data/auth-logs.json` dibatasi 500
event berumur maksimal 90 hari.

### Mengaktifkan 2FA

2FA wajib di production, jadi lakukan ini sebelum deploy pertama:

```bash
npm run totp:setup
```

Scan QR yang muncul, lalu simpan nilai `ADMIN_TOTP_SECRET` dari output ke
`.env.local` dan Environment Variables Vercel. Restart/redeploy. Saat login,
masukkan password diikuti kode 6 digit.

Di development (`NODE_ENV` bukan `production`) 2FA tetap opsional, supaya
pengembangan lokal tidak terganggu.

Jika perangkat 2FA hilang, login akan terkunci sampai secret diganti: jalankan
`npm run totp:setup` lagi, perbarui `ADMIN_TOTP_SECRET` di Vercel, lalu
deploy ulang. Jangan menyimpan secret di repository.

Untuk database yang sudah berjalan, terapkan migrasi:

```bash
npx supabase db push --linked
```

Atau jalankan migrasi di `supabase/migrations/` secara berurutan di SQL
Editor (`20261024120000_admin_hardening.sql` untuk rate limit & audit log,
`20261025120000_security_retention.sql` untuk retensi, dan
`20261026120000_order_attachments.sql` untuk lampiran). `supabase/schema.sql`
sudah memuat semuanya untuk instalasi baru.

## Alur kerja branch

Jangan push langsung ke `main`. Buat branch baru untuk setiap fitur/perbaikan:

```bash
git checkout -b feat/nama-fitur
# ...kerjakan perubahan...
git push -u origin feat/nama-fitur
```

Gabungkan lewat Pull Request setelah build dan pengujian lokal lolos.

## Alur bisnis

1. Client memesan lewat form (tanpa bayar di awal).
2. Operator mengerjakan dan mengirim **draf setengah jadi** (bagian yang
   belum diisi dibuat placeholder), status menjadi `setengah_jadi`.
3. Client melakukan pembayaran manual dan mengirim bukti via WhatsApp.
4. Operator mengonfirmasi pembayaran → status `dibayar`.
5. File utuh dikirim. Revisi berjalan sesuai kuota paket (Hemat 1×,
   Standar 1×, Plus 4×, PPT 1×). Add-on revisi Rp10.000 per revisi.
6. Status akhir: `selesai`.

## Deploy ke Vercel

1. Buat repo GitHub (public atau private) lalu hubungkan sebagai remote:
   ```bash
   git remote add origin https://github.com/USERNAME/REPO.git
   git push -u origin main
   ```
2. Import repo tersebut di [vercel.com](https://vercel.com/new).
3. Framework preset terdeteksi otomatis sebagai **Next.js**.
4. Tambahkan Environment Variables berikut di Vercel (Settings → Environment Variables):

   | Variable | Keterangan |
   | --- | --- |
   | `SUPABASE_URL` | URL project Supabase |
   | `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server only) |
   | `SUPABASE_ATTACHMENT_BUCKET` | Opsional; default `order-attachments` (harus privat) |
   | `ADMIN_PASSWORD` | Password dashboard admin (minimal 16 karakter; wajib) |
   | `SESSION_SECRET` | String acak panjang untuk cookie sesi (minimal 16 karakter) |
   | `TRUSTED_PROXY_HOPS` | Jumlah proxy tepercaya di depan aplikasi (default 1; tidak perlu diisi di Vercel) |
   | `ADMIN_TOTP_SECRET` | Secret 2FA dari `npm run totp:setup` (wajib di production) |
   | `ADMIN_REQUIRE_2FA` | `false` hanya untuk pengujian otomatis; jangan diset di production |
   | `BANK_NAME` | Nama bank untuk instruksi transfer |
   | `BANK_ACCOUNT` | Nomor rekening |
   | `ACCOUNT_NAME` | Nama pemilik rekening |
   | `WHATSAPP_NUMBER` | Nomor WhatsApp format `628...` |

5. Deploy.

> **Penting:** filesystem Vercel tidak persisten. Mode penyimpanan lokal
> (`.data/orders.json` dan `.data/attachments/`) hanya untuk development.
> Untuk production, wajib menghubungkan Supabase, menjalankan
> `supabase/schema.sql`/migrasi, dan memakai bucket privat
> `order-attachments`. Tanpa itu lampiran tidak dapat disimpan.

### File yang tidak boleh ikut ter-commit

`.gitignore` sudah mengecualikan `.env*` (kecuali `.env.local.example`),
`.data/`, `node_modules/`, `.next/`, dan `*.tsbuildinfo`. Jangan pernah
menghapus entri tersebut atau memaksa `git add -f` untuk file sensitif.

## Struktur

```
src/
  app/
    (site)/            # halaman publik + layout header/footer
      page.tsx         # landing page
      pesan/           # form pemesanan & status pesanan
    admin/             # login, dashboard, detail pesanan
  actions/             # server actions (pesanan & auth)
  components/          # komponen UI
  lib/                 # tipe, katalog paket, status, data, auth
scripts/               # utilitas (setup TOTP, bersihkan data E2E)
tests/
  unit/                # Vitest (logika auth, TOTP, rate limit, DB, dll.)
  e2e/                 # Playwright (alur pesanan, admin, 2FA, headers)
.github/workflows/     # CI lint, type check, unit, build, E2E
supabase/schema.sql    # skema tabel orders
```
