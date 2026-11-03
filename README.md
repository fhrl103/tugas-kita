# TugasKita

Aplikasi agency jasa & pendampingan tugas kuliah: landing page, pemesanan,
manajemen pesanan, dan status pesanan. Dibangun dengan Next.js + Supabase,
tanpa payment gateway (pembayaran manual di luar aplikasi).

## Fitur

- **Landing page** dengan katalog paket: Makalah Hemat (Rp20.000, harga
  perkenalan dari Rp30.000), Makalah Standar (Rp30.000), Makalah Plus
  (Rp60.000), dan PPT dari Makalah (Rp15.000).
- **Form pemesanan** minimal: judul, tenggat, dan jumlah halaman wajib; detail
  lain opsional. Client melihat rincian harga (paket + biaya halaman + biaya
  kilat) sebelum mengirim.
- **Lampiran opsional**: client dapat mengunggah PDF, Word, atau gambar
  pendukung (maksimal 5 file, 4 MB per file, total 15 MB). File bersifat privat
  dan hanya bisa diunduh admin dari detail pesanan.
- **Halaman status pesanan**: timeline, rincian, kuota revisi, dan instruksi
  pembayaran manual.
- **Notifikasi Telegram** untuk admin setiap ada pesanan baru: ringkas, tanpa
  nama/nomor client, dan tidak menahan proses pemesanan.
- **Dashboard admin**: daftar pesanan dengan penanda tenggat (terlambat, hari
  ini, besok, sisa 2 hari), urutan paling mendesak, saringan kilat, ringkasan
  statistik per periode, detail pesanan, aksi status, konfirmasi pembayaran,
  serta pengelolaan kuota revisi.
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

## Harga & biaya tambahan

Semua aturan harga berada di **satu tempat** supaya tidak ada angka yang
bisa berbeda antar halaman: `src/lib/packages.ts` (harga paket, promo,
kebijakan per paket) dan `src/lib/pricing.ts` (batas, ambang, dan rumus
perhitungan). Landing page, form, halaman status, `/lacak`, dan admin memakai
fungsi yang sama.

### Harga paket

| Paket | Harga | Revisi | Biaya halaman | Biaya kilat |
| --- | --- | --- | --- | --- |
| Makalah Hemat | Rp20.000 | 1× | ya | +50% (Rp10.000) |
| Makalah Standar | Rp30.000 | 1× | ya | +50% (Rp15.000) |
| Makalah Plus | Rp60.000 | 4× | ya | tidak tersedia |
| PPT dari Makalah | Rp15.000 | 1× | tidak (flat) | tidak ada tambahan |

Add-on revisi tambahan tetap **Rp10.000 per revisi** dan dihitung manual oleh
operator (tidak mengubah `price` pesanan).

### Biaya halaman

- Input jumlah halaman berupa **angka bulat**, maksimal 100. Di atas itu client
  diarahkan menghubungi admin lewat WhatsApp.
- Sampai **24 halaman**: tanpa biaya tambahan.
- Mulai **25 halaman**: +Rp5.000, dengan kenaikan berikutnya di halaman 35, 40,
  50, 55, 65, 70, 80, 85, 95, 100 (selang bergantian 10 dan 5). Tiap ambang
  menambah Rp5.000.
- Contoh: 24 → Rp0; 25–34 → Rp5.000; 35–39 → Rp10.000; 40–49 → Rp15.000;
  50–54 → Rp20.000; 55–64 → Rp25.000; 100 → Rp55.000.
- Paket PPT tidak kena biaya halaman ( harganya flat).

### Biaya kilat

- Pesanan disebut kilat kalau tenggat jatuh **paling lambat 1 hari setelah
  tanggal pemesanan** (hari ini atau besok), dihitung per **hari kalender zona
  waktu Asia/Jakarta**, bukan per 24 jam.
- Besarnya **50% dari harga paket**: Hemat +Rp10.000, Standar +Rp15.000.
- **Makalah Plus tidak menyediakan kilat**: kalau client memilih tenggat 1 hari
  atau kurang, form menampilkan saran agar memperpanjang tenggat atau pindah ke
  Hemat/Standar, dan server menolak pengiriman.
- **PPT** menerima tenggat kilat tanpa biaya tambahan (kebijakan lama dipertahankan
  karena spesifikasi hanya menyebut Hemat/Standar berbayar dan Plus ditolak).
- Client selalu melihat alasan biaya kilat sebelum mengirim: catatan di kolom
  tenggat, baris "Biaya kilat" di rincian harga, dan penjelasan singkat di
  bawahnya.

### Promo harga coret

Harga coret hanyalah tampilan; yang ditagih selalu `price`. Konfigurasinya ada
di paket (`promo: { enabled, label, compareAtPrice }`) dan dibaca lewat
`activePromo()`, jadi:

- mengganti label → ubah `promo.label` di `packages.ts`;
- mematikan promo → `enabled: false` atau hapus properti `promo`;
- promo otomatis tidak ditampilkan kalau `compareAtPrice <= price`.

Kartu paket, ringkasan form, dan FAQ landing menurunkannya dari konfigurasi
yang sama.

### Harga tersimpan, bukan dihitung ulang saat tampil

Saat pesanan dibuat, server menghitung rincian (`base_price`,
`page_surcharge`, `rush_surcharge`, `pages`, `rush`, `total`) dan menyimpannya
di kolom `orders.pricing` bersama `price = total`. Karena itu:

- mengubah harga katalog kemudian **tidak** mengubah pesanan yang sudah ada;
- admin, halaman status client, dan `/lacak` menampilkan angka yang sama dengan
  yang dilihat client saat memesan;
- pesanan lama (kolom `pricing` null) tetap tampil dengan nominal `price`-nya
  sendiri, tanpa rincian;
- konsistensi `total = base + halaman + kilat` dan `total = price` dijaga oleh
  check constraint di database dan oleh normalisasi saat membaca data.

Nominal pembayaran (halaman pembayaran, pesan WA bukti transfer) memakai
`order.price`, yaitu total tersimpan tersebut.

## Dashboard admin: tenggat & statistik

Semua perhitungannya murni di `src/lib/admin-insights.ts` dan memakai tanggal
kalender WIB (`jakartaDate`), bukan jam server.

### Penanda tenggat

- Hanya untuk pesanan yang belum `selesai` atau `dibatalkan`.
- Empat tingkat, berdasarkan selisih tenggat dengan hari ini (WIB):
  `Terlambat N hari`, `Jatuh tempo hari ini`, `Jatuh tempo besok`, dan
  `Sisa 2 hari`. Tenggat lebih dari dua hari tidak diberi penanda.
- Setiap tingkat punya teks dan ikon berbeda, jadi tidak bergantung pada warna.
- Tampil di daftar pesanan dan di header halaman detail.

### Urutan dan saringan daftar

- `?sort=terbaru` (bawaan) atau `?sort=tenggat` (paling mendesak: pesanan
  aktif dengan tenggat terdekat di atas; `selesai`/`dibatalkan` di bawah).
- `?kilat=1` hanya menampilkan pesanan yang snapshot harganya bertanda kilat.
  Pesanan lama tanpa snapshot tidak bisa dikenali dan dijelaskan di halaman.
- Filter status yang sudah ada tetap berlaku, dan semua parameter bisa
  digabung (mis. `?status=baru&sort=tenggat&kilat=1`).

### Ringkasan periode

- `?periode=bulan` (bawaan, sejak tanggal 1 bulan berjalan WIB),
  `?periode=30hari` (termasuk hari ini), atau `?periode=semua`.
- Semua angka memakai kohort **tanggal pesanan dibuat** (WIB).
- **Pendapatan per paket**: jumlah `price` pesanan yang statusnya `dibayar`,
  `selesai`, atau sudah punya `payment_confirmed_at` (mis. sedang `revisi`).
- **Jumlah per status**: seluruh status pada periode tersebut.
- **Rata-rata pengerjaan**: dari event `selesai` di `history` dikurangi
  `created_at`, dalam hari. Pesanan selesai tanpa event tersebut dilewati dan
  dilaporkan di catatan.
- **Tertahan di setengah jadi**: status `setengah_jadi` tanpa
  `payment_confirmed_at`; nilainya total `price`, umurnya dihitung sejak
  pesanan dibuat.
- **Pesanan kilat & biaya halaman**: dihitung dari snapshot `pricing`.
- Data yang tidak lengkap (tanggal dibuat tidak valid, riwayat selesai tidak
  ada, snapshot harga tidak ada) tidak menghentikan halaman: pesanan dilewati
  atau angkanya diberi catatan di bawah ringkasan.

Tidak ada perubahan skema untuk fitur ini: semua data sudah tersimpan di
`orders` (termasuk `pricing`, `payment_confirmed_at`, `history`).

## Notifikasi Telegram

Admin mendapat pesan Telegram setiap ada pesanan baru. Tidak ada perubahan
skema dan alur pemesanan tidak berubah: notifikasi dijalankan lewat `after()`
setelah respons dibuat, jadi client tidak menunggu dan kegagalan Telegram
tidak pernah menggagalkan pesanan yang sudah tersimpan.

### Mengaktifkan

1. Chat [@BotFather](https://t.me/BotFather), buat bot baru, lalu salin
   tokennya.
2. Kirim pesan apa pun ke bot tersebut (atau ke grup admin yang sudah
   ditambahkan bot), lalu buka
   `https://api.telegram.org/bot<TOKEN>/getUpdates` dan salin `chat.id`.
   Chat ID grup biasanya diawali `-100`.
3. Isi environment (lihat `.env.local.example`):

   ```bash
   TELEGRAM_BOT_TOKEN=123456:token-dari-botfather
   TELEGRAM_CHAT_ID=-1001234567890
   APP_URL=https://domain-aplikasi-kamu
   ```

4. Restart server. Kalau `TELEGRAM_BOT_TOKEN` atau `TELEGRAM_CHAT_ID` kosong,
   fitur otomatis nonaktif dan mode lokal tetap berjalan seperti biasa.
   `TELEGRAM_API_BASE` hanya perlu diisi untuk pengujian (stub lokal).

### Isi pesan

- ID pesanan pendek, paket, judul (dipotong 80 karakter), tenggat beserta
  penanda yang sama dengan dashboard, jumlah halaman/slide, total, dan status
  kilat.
- Tombol **Buka detail pesanan** menuju `/admin/orders/<id>` kalau `APP_URL`
  diisi.
- Dikirim sebagai plain text tanpa `parse_mode`, jadi karakter seperti `<`
  atau `_` pada judul tidak bisa merusak format pesan.
- **Nama, nomor WhatsApp, instruksi, dan sumber client tidak ikut dikirim.**
  Data itu tetap hanya bisa dilihat setelah login admin.
- Kegagalan hanya dicatat di log server (token bot disensor), tidak
  mengubah status pesanan.

### Pengujian

`tests/unit/notify.test.ts` menguji konfigurasi, isi pesan, penyaringan data
pribadi, serta kegagalan HTTP/jaringan/timeout. E2E memakai
`scripts/telegram-stub.mjs` di port 3199 untuk memastikan pesan benar-benar
terkirim saat pesanan dibuat dan tombolnya mengarah ke detail admin.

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
`20261025120000_security_retention.sql` untuk retensi,
`20261026120000_order_attachments.sql` untuk lampiran, dan
`20261027120000_order_pricing.sql` untuk rincian harga). `supabase/schema.sql`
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

1. Client memesan lewat form (tanpa bayar di awal). Server menghitung total:
   harga paket + biaya halaman (kalau ada) + biaya kilat (kalau ada), lalu
   menyimpan rinciannya bersama pesanan.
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
