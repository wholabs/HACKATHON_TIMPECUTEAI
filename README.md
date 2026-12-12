# KENTONG

Backend KENTONG mengintegrasikan snapshot MAGMA Open API v2 dengan monitoring,
autentikasi warga/instansi, zona bahaya resmi, evakuasi, laporan warga, bantuan,
pemulihan, edukasi, AI assistant, dan Web Push.

Dokumentasi kontrak:

- [Analisis MAGMA](./docs/MAGMA_API_ANALYSIS.md)
- [REST API v1](./docs/API.md)
- [OpenAPI 3.1](./docs/openapi.yaml)
- [Setup Firebase Cloud Messaging](./docs/FCM_SETUP.md)
- [Dependency dan lisensi](./docs/DEPENDENCIES.md)

## Stack penyimpanan

Menggunakan PostgreSQL dengan ekstensi PostGIS dan Prisma. PostgreSQL dipilih
untuk relasi data operasional dan konsistensi transaksi; PostGIS disiapkan untuk
fitur spasial berbasis sumber resmi. Payload MAGMA disimpan sebagai JSON agar
field resmi yang berkembang tetap terjaga.
Peta memakai Leaflet (BSD-2-Clause) dan tile OpenStreetMap; produksi dapat
mengatur penyedia tile melalui `NEXT_PUBLIC_MAP_TILE_URL` dan wajib tetap
menampilkan atribusi penyedia.

## Konfigurasi lokal

Persyaratan: Node.js 20.9 atau lebih baru, npm, PostgreSQL, dan ekstensi PostGIS.

1. Instal dependency yang versinya terkunci:

   ```bash
   npm ci
   ```

2. Salin `.env.example` menjadi `.env.local` dan isi hanya nilai yang diperlukan.
   Prisma memuat `.env.local` sebelum `.env`.
3. Buat database PostgreSQL dan aktifkan dukungan PostGIS.
4. Isi `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY` dengan kredensial resmi tim.
   `MAGMA_API_BASE_URL` harus tetap `https://vsi.esdm.go.id/data`.
5. Buat key enkripsi token dan secret sinkronisasi yang berbeda:

   ```bash
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

   Simpan hasil sebagai `MAGMA_TOKEN_ENCRYPTION_KEY`. Buat nilai acak terpisah
   untuk `MAGMA_SYNC_SECRET`.
6. Siapkan skema database dari migrasi repository:

   ```bash
   npm run db:generate
   npm run db:deploy
   ```

   Migrasi terbaru menambahkan inventaris gudang, pergerakan/reservasi stok, dan
   lampiran foto laporan. Jangan jalankan deploy pada database produksi sebelum
   meninjau backup dan prosedur perubahan database.
7. Isi kredensial akun demo warga dan instansi pada `.env.local` memakai variabel
   `DEMO_CITIZEN_*` dan `DEMO_AGENCY_*`, lalu jalankan `npm run db:seed`.
   Akun instansi hanya dibuat oleh seeder; pendaftaran publik hanya untuk warga.
   Untuk notifikasi FCM, ikuti [petunjuk konfigurasi FCM](./docs/FCM_SETUP.md).
   VAPID private key tidak digunakan backend; pengiriman selalu melalui FCM.
   Untuk AI, atur `AI_API_URL`, `AI_API_KEY`, dan `AI_MODEL` hanya setelah
   menyetujui provider pemrosesannya.

Jangan beri awalan `NEXT_PUBLIC_` pada kredensial. Semua file `.env*` selain
`.env.example` diabaikan Git; jangan salin nilainya ke source control atau log.

## Sinkronisasi MAGMA

Semua request MAGMA dilakukan dari backend. Token hasil login disimpan terenkripsi
di PostgreSQL menggunakan AES-256-GCM dan dipakai ulang hingga kedaluwarsa.
`MAGMA_ACCESS_TOKEN` adalah override server-side opsional; jangan pernah
mencetaknya atau mengirimkannya ke browser. Karena MAGMA membatasi login sukses,
jangan menghapus token cache atau melakukan login untuk setiap pengunjung.

Dashboard membaca snapshot yang sudah tersimpan. Jadwalkan `POST /api/cron/magma`
melalui scheduler deployment (misalnya setiap 15 menit) dengan header:

```text
Authorization: Bearer <MAGMA_SYNC_SECRET>
```

Jangan menjadwalkan polling lebih cepat dari batas kebijakan MAGMA. Endpoint
sinkronisasi mengunci satu pekerjaan aktif, mencatat status per sumber, dan
menyimpan versi saat hash konten berubah. Bila sebagian request gagal, snapshot
sukses sebelumnya tetap tersedia dan kegagalan ditandai.
Untuk menyiapkan atau memeriksa token secara manual, jalankan `npm run magma:token`.
Perintah ini memakai helper dan cooldown database yang sama; token tidak
dicetak atau ditulis ke file. Bila `MAGMA_ACCESS_TOKEN` disetel, helper memakai
nilai environment tersebut alih-alih melakukan login.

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
dan konfigurasi provider opsional diperlukan sebelum fitur terkait dapat
digunakan.
