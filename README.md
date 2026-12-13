# KENTONG

**Siap, Tanggap, Pulih** — aplikasi web kesiapsiagaan dan koordinasi
penanganan bencana yang menghubungkan informasi kebencanaan, warga, dan
instansi.

## Latar belakang dan tujuan

Ketika terjadi bencana, informasi resmi, laporan warga, data pengungsian, dan
kebutuhan bantuan dapat berada di tempat yang berbeda. Kondisi ini membuat
warga lebih sulit mencari informasi, sementara instansi perlu mengumpulkan
laporan dan mengoordinasikan respons.

KENTONG menyediakan satu aplikasi dengan dua area penggunaan:

- **Area warga** untuk melihat informasi kebencanaan, panduan, evakuasi, dan
  bantuan; mengirim laporan; serta menyampaikan status keselamatan.
- **Command Center instansi** untuk memantau data dan mengelola laporan,
  peringatan, zona resmi, evakuasi, logistik, edukasi, dan pemulihan.

KENTONG mendukung koordinasi; aplikasi ini **bukan kanal peringatan resmi** dan
tidak menggantikan arahan PVMBG, BNPB/BPBD, atau petugas berwenang.

## Fitur

### Untuk warga

- Melihat ringkasan informasi dan status gunung api dari data MAGMA yang telah
  disinkronkan.
- Membuka peta, melihat lokasi gunung, dan mencari titik evakuasi yang
  terdaftar.
- Membaca informasi peringatan dan panduan edukasi.
- Mengirim laporan kejadian, kondisi, atau kebutuhan bantuan, termasuk foto.
- Check-in/check-out di titik evakuasi dan mengirim konfirmasi keselamatan.
- Melihat notifikasi dan informasi bantuan yang tersedia.

### Untuk instansi

- Memantau status sinkronisasi dan informasi gunung api.
- Meninjau serta memperbarui status laporan warga.
- Membuat dan mengaktifkan peringatan setelah persyaratan sumber resmi
  terpenuhi.
- Mengelola zona bahaya resmi yang diverifikasi, titik evakuasi, kapasitas,
  kebutuhan bantuan, inventaris, dan distribusi.
- Mengelola program pemulihan, konten edukasi, serta notifikasi warga.

Fitur yang bergantung pada layanan eksternal seperti notifikasi FCM dan AI
memerlukan konfigurasi tambahan. AI Assistant hanya menggunakan konteks data
yang diberikan sistem; AI bukan sumber rekomendasi evakuasi resmi.

## Analisis sistem dan alur data

```text
MAGMA Open API ── sinkronisasi backend terjadwal ──> PostgreSQL
                                                       │
Warga / Instansi <── UI dan REST API KENTONG <─────────┘
                                                       │
                                    laporan, evakuasi, bantuan,
                                    peringatan dan pemulihan KENTONG
```

1. **Pengambilan data:** backend mengautentikasi ke MAGMA dan mengambil
   kumpulan endpoint yang dikonfigurasi untuk sinkronisasi.
2. **Penyimpanan snapshot:** respons disimpan di PostgreSQL, bersama waktu
   pengambilan dan status per endpoint. Daftar gunung juga dinormalisasi agar
   nama, kode, status, dan koordinat dapat dipakai fitur aplikasi.
3. **Penyajian:** UI membaca API KENTONG. Dashboard dan halaman monitoring
   menggunakan snapshot yang sudah tersimpan, bukan melakukan login atau
   mengambil data MAGMA baru setiap kali halaman dibuka.
4. **Operasional:** warga dan instansi membuat atau memperbarui data yang
   memang dikelola KENTONG, misalnya laporan, konfirmasi keselamatan, titik
   evakuasi, stok bantuan, dan program pemulihan.

Jika sebuah endpoint gagal, snapshot sukses sebelumnya tetap disimpan dan
status sinkronisasi menunjukkan kegagalan atau hasil parsial. Dashboard
menampilkan waktu sinkronisasi; data dianggap stale jika sinkronisasi sukses
terakhir lebih dari satu jam lalu. Karena itu, snapshot bukan jaminan data
real-time.

## Pemanfaatan MAGMA Open API v2

KENTONG menggunakan API MAGMA milik PVMBG dengan base URL
`https://vsi.esdm.go.id/data`. Pemanfaatannya terbagi menjadi autentikasi,
sinkronisasi snapshot terjadwal, penyajian data ke fitur, dan pengambilan
layer peta sesuai kebutuhan.

### Data yang disinkronkan

Sinkronisasi terjadwal mengambil 16 endpoint berikut. Beberapa respons dipakai
langsung untuk dashboard/monitoring; endpoint lain tetap disimpan sebagai
snapshot dan dapat dibaca melalui REST API KENTONG.

| Endpoint MAGMA | Data yang diambil | Pemanfaatan di KENTONG |
|---|---|---|
| `/api/v2/home/esdm` | Sorotan informasi ESDM | Snapshot ringkasan dashboard |
| `/api/v2/volcano/list` | Daftar gunung api dan koordinat | Dinormalisasi untuk daftar gunung dan referensi posisi di peta |
| `/api/v2/volcano/list/status` | Status aktivitas gunung api | Ringkasan dashboard, monitoring, dan konteks AI |
| `/api/v2/volcano/list/status-date` | Status dan tanggal laporan | Tanggal laporan monitoring dan konteks AI |
| `/api/v2/volcano/var` | Laporan aktivitas gunung api | Bahan kartu monitoring, observasi visual, dan ringkasan seismik |
| `/api/v2/volcano/ven?page=1` | Halaman pertama histori letusan | Snapshot MAGMA; bukan arsip lengkap |
| `/api/v2/volcano/ven/latest` | Kejadian letusan terbaru | Ringkasan dashboard, monitoring letusan, dan konteks AI |
| `/api/v2/volcano/vona?page=1` | Halaman pertama VONA | Snapshot MAGMA; bukan arsip lengkap |
| `/api/v2/volcano/vona/latest` | VONA terbaru | Ringkasan dashboard dan konteks AI |
| `/api/v2/volcano/visual` | Data visual gunung api | Snapshot yang dapat diakses melalui API snapshot |
| `/api/v2/volcano/helicorder` | Data stasiun/helicorder | Snapshot yang dapat diakses melalui API snapshot |
| `/api/v2/ground-movement/latest` | Kejadian gerakan tanah terbaru | Snapshot ringkasan dashboard |
| `/api/v2/earthquake-tsunami/latest` | Informasi gempa/tsunami terbaru | Snapshot ringkasan dashboard |
| `/api/v2/geohazard-dashboard/rektek` | Rekomendasi teknis | Snapshot dan konteks AI |
| `/api/v2/geohazard-dashboard/statistics` | Statistik geohazard | Snapshot ringkasan dashboard |
| `/api/v2/press-release?page=1&limit=5` | Maksimal lima rilis terbaru | Snapshot ringkasan dashboard |

Halaman **Monitoring MAGMA** menyusun kartu gunung dari data laporan VAR,
status dan tanggal status; laporan VEN terbaru dapat melengkapi informasi
letusan. Daftar gunung dan koordinat hasil sinkronisasi juga tersedia bagi
fitur daftar dan peta. Dashboard menggabungkan beberapa snapshot, termasuk
sorotan, status gunung, letusan/VONA terbaru, kejadian terbaru, statistik, dan
rilis.

Endpoint visual, helicorder, halaman pertama VEN/VONA, dan snapshot lainnya
disimpan agar dapat dibaca melalui endpoint sumber daya MAGMA KENTONG. Tidak
semua snapshot berarti sudah ditampilkan sebagai layar/fitur khusus di UI.

### Autentikasi, sinkronisasi, dan API internal

- Autentikasi stakeholder MAGMA dilakukan dari server menggunakan
  `MAGMA_APP_ID` dan `MAGMA_SECRET_KEY`. Token yang diperoleh digunakan ulang
  dan disimpan terenkripsi di database; token dan kredensial tidak dikirim ke
  browser.
- Sinkronisasi dijalankan lewat `POST /api/cron/magma`, dilindungi
  `Authorization: Bearer <MAGMA_SYNC_SECRET>`. Atur scheduler deployment;
  interval 15 menit merupakan contoh yang disarankan untuk proyek ini, bukan
  jaminan atau SLA dari MAGMA.
- Sistem mencatat status per endpoint dan membandingkan hash respons. Versi
  payload baru dicatat ketika isi berubah. Satu sinkronisasi aktif pada satu
  waktu; kegagalan sebagian tidak menghapus snapshot endpoint yang berhasil
  sebelumnya.
- UI membaca data melalui endpoint KENTONG seperti `GET /api/dashboard`,
  `GET /api/v1/volcanoes`, dan `GET /api/v1/volcanoes/monitoring`.
  Snapshot MAGMA dapat diperiksa melalui `GET /api/v1/magma/resources` dan
  histori perubahan melalui `GET /api/v1/magma/changes`.

### Peta dan batas integrasi

- Leaflet menampilkan peta; koordinat gunung api berasal dari katalog MAGMA
  yang disinkronkan. Tile peta menggunakan penyedia yang dikonfigurasi, dengan
  OpenStreetMap sebagai nilai contoh.
- Katalog layer geohazard WMS MAGMA tersedia melalui
  `GET /api/v1/magma/geohazard/layers` dan digunakan sebagai referensi peta
  pada pengelolaan zona instansi. WMS bukan batas evakuasi yang otomatis
  ditetapkan aplikasi.
- Endpoint lookup publik MAGMA berdasarkan koordinat tersedia di backend,
  tetapi belum dipanggil oleh layar peta saat ini.
- Sinkronisasi hanya mengambil halaman atau item terbaru yang tercantum di
  tabel. Sistem tidak otomatis mengunduh seluruh histori laporan, dan lookup
  lokasi maupun WMS tidak menyediakan pengganti geometri zona resmi.

### MAGMA dan data operasional KENTONG

MAGMA menyediakan informasi kebencanaan yang diterbitkan sumber resmi, seperti
status dan laporan gunung api serta kejadian geohazard. Data operasional berikut
bukan data yang disuplai oleh endpoint sinkronisasi MAGMA dan dikelola terpisah
oleh aplikasi/penggunanya:

- akun, profil, laporan warga, dan konfirmasi keselamatan;
- titik serta kapasitas evakuasi;
- zona bahaya yang bersumber dari dokumen resmi dan diverifikasi instansi;
- kebutuhan, stok gudang, distribusi bantuan, dan penerimaan bantuan;
- proyek pemulihan serta materi edukasi.

Peringatan KENTONG tidak dibuat otomatis hanya dari data API. Instansi harus
mengaktifkannya, data MAGMA terkait harus tersedia dan segar (maksimal satu
jam), dan cakupan zona harus berasal dari geometri resmi yang telah
diverifikasi. KENTONG tidak mengarang radius atau zona aman.

## Teknologi

- **Web responsif:** Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **API dan validasi input:** Next.js Route Handlers dan Zod
- **Database:** PostgreSQL, Prisma ORM, PostGIS
- **Peta:** Leaflet dan tile OpenStreetMap (dapat dikonfigurasi)
- **Notifikasi:** Firebase Cloud Messaging (FCM), opsional
- **AI Assistant:** provider AI eksternal, opsional

## Menjalankan secara lokal

### Persyaratan

- Node.js 20.9 atau lebih baru dan npm
- PostgreSQL dengan ekstensi PostGIS
- Kredensial resmi MAGMA untuk menjalankan sinkronisasi

### Instalasi dan konfigurasi

Jalankan perintah dari folder proyek:

```bash
npm ci
```

Salin `.env.example` menjadi `.env.local` (PowerShell):

```powershell
Copy-Item .env.example .env.local
```

Isi minimal `DATABASE_URL` untuk koneksi database. Untuk sinkronisasi MAGMA,
atur `MAGMA_APP_ID`, `MAGMA_SECRET_KEY`, `MAGMA_TOKEN_ENCRYPTION_KEY`, dan
`MAGMA_SYNC_SECRET`. Pastikan `MAGMA_API_BASE_URL` tetap
`https://vsi.esdm.go.id/data`.

Buat kunci enkripsi dengan:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Gunakan hasilnya untuk `MAGMA_TOKEN_ENCRYPTION_KEY`; buat nilai acak terpisah
untuk `MAGMA_SYNC_SECRET`. Jangan commit `.env.local`, menampilkan kredensial
di log, atau memberikan awalan `NEXT_PUBLIC_` pada secret server.

Aktifkan PostGIS pada database, lalu buat client dan jalankan migrasi:

```bash
npm run db:generate
npm run db:deploy
```

Opsional:

- Isi `DEMO_CITIZEN_*` dan `DEMO_AGENCY_*`, lalu jalankan `npm run db:seed`
  untuk membuat akun demo.
- Ikuti [panduan FCM](./docs/FCM_SETUP.md) untuk mengaktifkan notifikasi.
- Isi `AI_API_URL`, `AI_API_KEY`, dan `AI_MODEL` untuk mengaktifkan AI Assistant.
- `MAGMA_ACCESS_TOKEN` dan `MAGMA_ACCESS_TOKEN_EXPIRES_AT` dapat digunakan
  sebagai override token server, jika tersedia.

Jalankan aplikasi:

```bash
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Pendaftaran publik
tersedia untuk warga; akun instansi dibuat melalui proses seeding/admin.

## Petunjuk penggunaan

### Warga

1. Daftar atau masuk sebagai warga, lalu pilih wilayah profil.
2. Buka beranda untuk melihat ringkasan, status sinkronisasi, dan informasi
   yang tersedia.
3. Gunakan menu **Peta**, **Evakuasi**, **Bantuan**, **Laporan**, **Edukasi**,
   dan **Notifikasi**.
4. Saat melapor atau mengirim konfirmasi keselamatan, berikan izin lokasi hanya
   jika ingin mengirim koordinat.

### Instansi

1. Masuk menggunakan akun instansi yang dibuat oleh administrator.
2. Buka **Command Center** untuk memeriksa ringkasan dan status sinkronisasi.
3. Tinjau laporan dan kelola peringatan, zona resmi, evakuasi, logistik,
   pemulihan, serta edukasi sesuai kewenangan.
4. Sebelum mengaktifkan peringatan, pastikan sumber MAGMA segar dan zona resmi
   telah diverifikasi.

### Operator deployment

Konfigurasikan scheduler untuk:

```text
POST /api/cron/magma
Authorization: Bearer <MAGMA_SYNC_SECRET>
```

Jika FCM dikonfigurasi, jadwalkan worker notifikasi:

```text
POST /api/cron/notifications
Authorization: Bearer <NOTIFICATION_SYNC_SECRET>
```

Pantau hasil sinkronisasi, waktu data terakhir diambil, dan status stale
sebelum mengandalkan snapshot. Untuk lingkungan produksi, tinjau backup,
migrasi database, kebijakan API MAGMA, keamanan secret, serta atribusi dan
kebijakan tile peta yang digunakan.

## Video demonstrasi

Lihat [video demonstrasi KENTONG di Google Drive](https://drive.google.com/drive/folders/1Q8vQ5Hno7D6ut2xloyokGoBVEVv63e_O?usp=sharing).

## Dokumentasi lanjutan

- [Analisis kontrak MAGMA Open API v2](./docs/MAGMA_API_ANALYSIS.md)
- [Endpoint dan dokumentasi REST API KENTONG](./docs/API.md)
- [Spesifikasi OpenAPI](./docs/openapi.yaml)
- [Setup Firebase Cloud Messaging](./docs/FCM_SETUP.md)
- [Dependency dan lisensi](./docs/DEPENDENCIES.md)
