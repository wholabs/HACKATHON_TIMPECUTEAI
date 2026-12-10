<<<<<<< HEAD
# KENTONG

Backend KENTONG mengintegrasikan snapshot MAGMA Open API v2 dengan monitoring,
autentikasi warga/instansi, zona bahaya resmi, evakuasi, laporan warga, bantuan,
pemulihan, edukasi, AI assistant, dan Web Push.

Dokumentasi kontrak:

- [Analisis MAGMA](./docs/MAGMA_API_ANALYSIS.md)
- [REST API v1](./docs/API.md)
- [OpenAPI 3.1](./docs/openapi.yaml)
- [Setup Firebase Cloud Messaging](./docs/FCM_SETUP.md)

## Stack penyimpanan

Menggunakan PostgreSQL dengan ekstensi PostGIS dan Prisma. PostgreSQL dipilih
untuk relasi data operasional dan konsistensi transaksi; PostGIS disiapkan untuk
fitur spasial berbasis sumber resmi. Payload MAGMA disimpan sebagai JSON agar
field resmi yang berkembang tetap terjaga.

## Konfigurasi lokal

1. Buat database PostgreSQL dan aktifkan dukungan PostGIS.
2. Atur `DATABASE_URL` pada `.env.local` atau `.env`. Jika kedua file ada,
   `.env.local` diprioritaskan.
3. Isi `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` memakai kredensial yang diterbitkan
   untuk tim dan periksa masa berlakunya.
4. Buat key enkripsi token dan secret sinkronisasi yang berbeda:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

   Simpan hasil sebagai `MAGMA_TOKEN_ENCRYPTION_KEY`. Buat nilai acak terpisah
   untuk `MAGMA_SYNC_SECRET`.
5. Siapkan skema database:

   ```bash
   npm run db:generate
   npm run db:migrate
   ```

6. Konfigurasikan `AGENCY_INVITE_CODE` untuk pendaftaran instansi. Untuk
   notifikasi FCM, ikuti [petunjuk konfigurasi FCM](./docs/FCM_SETUP.md).
   VAPID private key tidak digunakan backend; pengiriman selalu melalui FCM.
   Untuk AI, atur `AI_API_URL`, `AI_API_KEY`, dan `AI_MODEL` hanya setelah
   menyetujui provider pemrosesannya.

Jangan beri awalan `NEXT_PUBLIC_` pada kredensial. Semua file `.env*` selain
`.env.example` diabaikan Git; jangan salin nilainya ke source control atau log.

## Sinkronisasi MAGMA

Semua request MAGMA dilakukan dari backend. Token disimpan terenkripsi di
PostgreSQL menggunakan AES-256-GCM dan dipakai ulang hingga kedaluwarsa. Karena
MAGMA membatasi login sukses, jangan menghapus token cache atau melakukan login
untuk setiap pengunjung.

Dashboard membaca snapshot yang sudah tersimpan. Jadwalkan `POST /api/cron/magma`
melalui scheduler deployment (misalnya setiap 15 menit) dengan header:

```text
Authorization: Bearer <MAGMA_SYNC_SECRET>
```

Jangan menjadwalkan polling lebih cepat dari batas kebijakan MAGMA. Endpoint
sinkronisasi mengunci satu pekerjaan aktif, mencatat status per sumber, dan
menyimpan versi saat hash konten berubah. Bila sebagian request gagal, snapshot
sukses sebelumnya tetap tersedia dan kegagalan ditandai.

Jadwalkan `POST /api/cron/notifications` setidaknya setiap 30 detik dengan
`Authorization: Bearer <NOTIFICATION_SYNC_SECRET>` untuk mengirim antrean FCM.
Worker menggunakan lock database dan retry eksponensial hingga lima kali.
Zona bahaya memerlukan geometri dan referensi sumber resmi `go.id` yang
dimasukkan instansi, lalu harus diverifikasi sebelum dapat dipakai. Alert hanya
diaktifkan berdasarkan snapshot MAGMA tersinkron yang segar dan zona resmi;
radius evakuasi tidak dibuat oleh aplikasi.

## Menjalankan aplikasi

```bash
npm run dev
```

Lalu buka [http://localhost:3000](http://localhost:3000). Endpoint REST tersedia
di `/api/v1`; database PostgreSQL/PostGIS, kredensial MAGMA yang masih berlaku,
kode undangan instansi, dan konfigurasi provider terkait diperlukan
sebelum fitur backend operasional dapat digunakan.
=======
# HACKATHON_TIMPECUTEAI
>>>>>>> 3f822b844936615a5756534d9e94fbc49ff5bd50
