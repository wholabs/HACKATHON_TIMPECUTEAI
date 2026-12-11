# Analisis MAGMA Open API v2 untuk KENTONG

Dokumen ini merangkum kontrak pada koleksi resmi [MAGMA Open API v2](https://documenter.getpostman.com/view/8106830/2sBY4Mu1rW).
Base URL: `https://vsi.esdm.go.id/data`.

## Autentikasi dan ketentuan penggunaan

- `POST /api/login/stakeholder?app_id=…&secret_key=…` menghasilkan `token`,
  `type`, `days_remaining`, dan `expired_at`.
- Kredensial diterbitkan PVMBG. Jangan kirim secret dari browser, log, atau
  repository.
- Semua endpoint `/api/v2/**` memerlukan `Authorization: Bearer <token>`.
  Endpoint `/api/public/**` untuk Geospatial dan CAP tidak memerlukan token.
- Dokumentasi membatasi login sukses menjadi satu kali per jam per app ID.
  Gunakan ulang token sampai `expired_at`; respons menyatakan token berakhir
  pada 00:00 UTC sehari setelah tanggal `expired_at`.
- Login memakai query parameter sesuai kontrak resmi. Karena itu, backend tidak
  boleh mencatat URL login atau query string-nya.
- Request harus memiliki timeout. Jangan melakukan polling lebih cepat dari
  batas tiga detik yang ditetapkan spesifikasi KENTONG; sinkronisasi terjadwal
  lebih sesuai daripada login/request dari setiap pengguna.
- KENTONG hanya menegakkan jeda minimum tiga detik yang ditetapkan spesifikasi
  proyek. Jangan mengarang batas request per menit atau per hari; ikuti batas
  resmi penyedia dan teruskan respons `429`/`Retry-After`.

## Endpoint resmi dan pemetaan fitur

Parameter yang ditulis di kolom terakhir adalah parameter pada kontrak koleksi.
Parameter route (`:id`, `:code`, dan sejenisnya) bukan query parameter.

| Area | Metode dan path relatif | Parameter | Kegunaan di KENTONG |
|---|---|---|---|
| Auth | `POST /api/login/stakeholder` | `app_id`, `secret_key` (query) | Token server-side |
| Status & informasi | `GET /api/v2/press-release` | `search`, `page`, `limit`, `volcode`, `start_date`, `end_date` | Laporan resmi terbaru |
| Status & informasi | `GET /api/v2/press-release/:route` | `route` (path) | Detail laporan, dokumen, peta, dan gambar |
| Status & informasi | `GET /api/v2/volcano/list` | — | Master gunung api dan koordinat |
| Status & informasi | `GET /api/v2/volcano/list/status` | — | Status aktivitas per level |
| Status & informasi | `GET /api/v2/volcano/list/status-date` | — | Status aktivitas dan tanggal berlakunya |
| Status & informasi | `GET /api/v2/home/esdm` | — | Sorotan gunung api, gerakan tanah, dan gempa |
| Gunung api / VAR | `GET /api/v2/volcano/var` | — | Laporan aktivitas terbaru per gunung api |
| Gunung api / VAR | `GET /api/v2/volcano/var/:code` | `code` (path), `page` (opsional, default 1) | Laporan aktivitas menurut kode gunung |
| Gunung api / VAR | `GET /api/v2/volcano/var/:code/:noticenumber` | `code`, `noticenumber` (path) | Detail laporan VAR |
| Gunung api / VAR | `GET /api/v2/volcano/var/filter` | `code` wajib; `start_date`, `end_date` opsional (format `YYYY-MM-DD`); `page` (default 1, hingga 15 laporan) | Pencarian laporan VAR |
| Gunung api / VEN | `GET /api/v2/volcano/ven` | `page` (opsional, default 1; hingga 15 item) | Histori kejadian letusan |
| Gunung api / VEN | `GET /api/v2/volcano/ven/:id` | `id` (path) | Detail kejadian letusan |
| Gunung api / VEN | `GET /api/v2/volcano/ven/latest` | — | Kejadian letusan terkini |
| Gunung api / VEN | `GET /api/v2/volcano/ven/filter` | `code` wajib; `start_date`, `end_date` opsional (format `YYYY-MM-DD`); `page` (default 1) | Pencarian kejadian letusan |
| Gunung api / VONA | `GET /api/v2/volcano/vona` | `page` (opsional; hingga 15 item) | Histori pemberitahuan penerbangan |
| Gunung api / VONA | `GET /api/v2/volcano/vona/:uuid` | `uuid` (path) | Detail VONA |
| Gunung api / VONA | `GET /api/v2/volcano/vona/latest` | — | VONA terkini |
| Gunung api / VONA | `GET /api/v2/volcano/vona/filter` | `code` wajib; `start_date`, `end_date` opsional (format `YYYY-MM-DD`); `page` (default 1) | Pencarian VONA |
| Gunung api / visual | `GET /api/v2/volcano/visual` | `volcano_code`, `search` (opsional); `page` (default 0), `size` (default 10) | Kamera CCTV/IRCAM/thermal yang aktif |
| Gunung api / visual | `GET /api/v2/volcano/visual/:id/detail` | `id` (path) | Detail kamera dan URL gambar |
| Gunung api / seismik | `GET /api/v2/volcano/helicorder` | `volcano_code`, `search` (opsional); `page` (default 0), `size` (default 10) | Stasiun seismik dan preview helicorder |
| Gunung api / seismik | `GET /api/v2/volcano/helicorder/:scnl/detail` | `scnl` (path) | Detail/render helicorder |
| Gerakan tanah | `GET /api/v2/ground-movement` | Tidak ada parameter request yang dicantumkan pada kontrak koleksi | Daftar tanggapan dan lokasi kejadian |
| Gerakan tanah | `GET /api/v2/ground-movement/:id` | `id` (path) | Detail laporan dan rekomendasi |
| Gerakan tanah | `GET /api/v2/ground-movement/latest` | — | Tanggapan kejadian terkini |
| Gerakan tanah | `GET /api/v2/ground-movement/filter` | `start_date`, `end_date`, `search`, `province_id`, `city_id`, `page` | Pencarian tanggapan kejadian |
| Gempa & tsunami | `GET /api/v2/earthquake-tsunami` | Tidak ada parameter request yang dicantumkan pada kontrak koleksi | Daftar kajian gempa |
| Gempa & tsunami | `GET /api/v2/earthquake-tsunami/:id` | `id` (path) | Detail kajian |
| Gempa & tsunami | `GET /api/v2/earthquake-tsunami/latest` | — | Kajian gempa terkini |
| Gempa & tsunami | `GET /api/v2/earthquake-tsunami/filter` | `start_date`, `end_date`, `search`, `page` | Pencarian kajian |
| Dashboard geohazard | `GET /api/v2/geohazard-dashboard/gunung-api` | — | Ringkasan status aktivitas |
| Dashboard geohazard | `GET /api/v2/geohazard-dashboard/rektek` | — | Rekomendasi teknis |
| Dashboard geohazard | `GET /api/v2/geohazard-dashboard/statistics` | `period` (opsional, default 1 hari; minimum 1) | Statistik VAR, VEN, dan VONA |
| Wilayah administrasi | `GET /api/v2/area/provinces` | — | Master provinsi |
| Wilayah administrasi | `GET /api/v2/area/provinces/:id/cities` | `id` (path) | Master kabupaten/kota |
| Wilayah administrasi | `GET /api/v2/area/cities/:id/districts` | `id` (path) | Master kecamatan |
| Geospatial (publik) | `GET /api/public/geohazard/my-location` | `lat`, `lng` | Lookup geohazard untuk titik lokasi |
| Geospatial (publik) | `GET /api/public/geohazard/map-layer/wms` | `service`, `request`, `layers`, `styles`, `format`, `transparent`, `version`, `tiled`, `width`, `height`, `srs`, `bbox` | Render layer peta WMS |
| Geospatial (publik) | `GET /api/public/geohazard/map-layer/layers` | — | Daftar workspace dan layer |
| CAP (publik) | `GET /api/public/cap/vona/:noticeNumber` | `noticeNumber` (path) | CAP untuk nomor VONA |
| CAP (publik) | `GET /api/public/cap/vona/latest/:smithsonianId` | `smithsonianId` (path) | CAP VONA terbaru per gunung |
| CAP (publik) | `GET /api/public/cap/ven/:uuid` | `uuid` (path) | CAP untuk kejadian VEN |
| CAP (publik) | `GET /api/public/cap/feed` | — | Feed CAP |

Koleksi menyebut daftar berhalaman menggunakan `data`, `links`, dan `meta`.
Record laporan dapat memiliki `id`, tanggal/waktu, identitas gunung/lokasi,
koordinat, rekomendasi, serta URL sumber. Bentuk persis berbeda per endpoint;
contoh publik yang terdokumentasi mencakup:

```json
{
  "data": [
    {
      "id": "<id dari API>",
      "nama_gunung_api": "<nama dari API>",
      "local_datetime": "<waktu dari API>",
      "latitude": "<koordinat dari API>",
      "longitude": "<koordinat dari API>",
      "rekomendasi": "<rekomendasi resmi>"
    }
  ],
  "links": { "first": "<url>", "last": "<url>", "prev": null, "next": null },
  "meta": { "current_page": 1, "last_page": 1, "per_page": 15, "total": 0 }
}
```

Nilai contoh di atas hanya menunjukkan bentuk yang didokumentasikan, bukan
data aktual atau nilai default untuk setiap endpoint. Endpoint detail dan
endpoint latest dapat menggunakan wrapper `{ "success": true, "data": ... }`;
endpoint tunggal lain bisa mengembalikan object langsung. Validasi harus
mengikuti endpoint asal dan tidak boleh mengasumsikan satu wrapper universal.

Response penting lain yang tercantum di dokumentasi:

- Daftar gunung api: array record dengan `ga_code`, nama/lokasi administratif,
  elevasi, longitude, latitude, status, dan URL.
- Ringkasan status: `url` dan `latest[]`; setiap item memiliki `level`,
  `status`, `jumlah`, dan `daftar_gunungapi`.
- VAR: `gunung_api`, `laporan_terakhir`, `url`, `share`.
- VEN: `id`, kode/nama gunung, koordinat, waktu lokal/UTC, tingkat aktivitas,
  rekomendasi, deskripsi, dan foto.
- VONA: `uuid`, `noticenumber`, `issued`, `volcano`, `location`, `vas`,
  `remarks`, `type`, dan uraian resmi.
- Visual dan helicorder: metadata pagination dan `data`; record memuat gunung,
  stasiun/sensor, waktu capture, serta URL/preview.
- Gerakan tanah: lokasi administratif/koordinat, waktu, deskripsi, kerentanan,
  rekomendasi, dan tautan laporan.
- Gempa: magnitudo, kedalaman, koordinat, lokasi, intensitas, potensi tsunami,
  deskripsi, dan rekomendasi.
- Geospatial location awareness: `data` berisi wilayah administratif dan
  ringkasan advisory gunung api, gerakan tanah, gempa, serta tsunami.
- WMS menghasilkan peta; CAP menghasilkan XML. Keduanya tidak boleh diperlakukan
  sebagai response JSON biasa.

## Strategi sinkronisasi dan penyimpanan

1. Satu backend client menangani autentikasi dan seluruh request MAGMA.
2. Sinkronisasi terjadwal mengambil sorotan, master/status gunung api, VAR,
   halaman pertama VEN dan VONA, visual, helicorder, kejadian terbaru, statistik,
   rekomendasi teknis, dan laporan khusus terbaru.
3. Halaman pertama VEN/VONA dan lima laporan khusus bukan histori lengkap.
   Pagination/filter harus mengikuti parameter resmi untuk mengambil arsip.
   Endpoint detail, pencarian, lookup lokasi, CAP per ID, dan WMS dipanggil
   sesuai kebutuhan; jangan mengarang nilai path atau filter.
4. Validasi response, simpan snapshot sumber beserta `endpoint`, waktu fetch,
   hash konten, dan status sinkronisasi. Simpan versi baru saat hash berubah.
5. Dashboard, alert, dan konteks AI membaca sumber internal hasil sinkronisasi,
   bukan memanggil MAGMA langsung.
6. Bila MAGMA gagal, pertahankan snapshot sukses sebelumnya, tandai datanya
   stale, catat error dan waktu sinkronisasi terakhir; jangan tampilkan data
   stale sebagai real-time.

PostgreSQL dengan PostGIS direkomendasikan: model relasional sesuai untuk data
operasional dan relasi pengguna/kejadian, sedangkan PostGIS mendukung query
spasial tanpa membuat radius atau zona bahaya buatan. Data MAGMA mentah tetap
disimpan sebagai JSON agar field resmi yang berkembang tidak hilang. Koordinat
atau geometri hanya boleh dipakai untuk fungsi yang benar-benar didukung
sumbernya.

## Ketersediaan dan batas data

- API menyediakan data geohazard, koordinat sejumlah kejadian, lookup lokasi,
  layer WMS, dan daftar administratif.
- Lookup lokasi dan WMS bukan pengganti geometri batas bahaya terverifikasi.
  Dokumentasi yang dianalisis tidak menyediakan titik evakuasi, kapasitas
  pengungsian, daftar warga, kebutuhan/stok/distribusi bantuan, atau progres
  pemulihan. Data itu harus berasal dari instansi dan disimpan terpisah.
- Jangan mengarang radius/zona aman. WMS dipakai untuk visualisasi layer yang
  benar-benar tersedia; keputusan evakuasi tetap merujuk otoritas resmi.
- Data AI harus berasal dari snapshot tersinkronisasi dan disertai waktu
  pembaruan. Tanpa provider AI/edukasi resmi yang dikonfigurasi, fitur tersebut
  belum dapat dianggap aktif.

## Status verifikasi lingkungan saat ini

Pada pemeriksaan 11 Desember 2026, PostgreSQL dapat diakses dan satu
`POST /api/cron/magma` terautentikasi menyelesaikan sinkronisasi dengan status
`SUCCESS`: 16 dari 16 endpoint MAGMA v2 berhasil dan tersimpan sebagai
snapshot. API lookup publik `/api/v1/magma/location` juga membalas HTTP `200`
dengan `source: MAGMA_ESDM_PUBLIC_LOCATION` dan `fetchedAt`.

Dashboard internal `/api/dashboard` membalas HTTP `200`, melaporkan
`syncStatus: SUCCESS`, `lastSyncedAt: 2026-12-11T16:04:34.176Z`, dan
`stale: false`. Token MAGMA server yang tersedia diterima pada sinkronisasi
tersebut. Upaya login stakeholder sebelumnya pernah membalas HTTP `401`;
keberhasilan token saat ini tidak membuktikan kredensial login dapat
diperbarui. Jika token perlu diterbitkan ulang dan login kembali ditolak,
operator harus memeriksa kredensial resmi dan akses yang diizinkan MAGMA.

## Bukti verifikasi API eksternal dan internal

- Sinkronisasi nyata ke seluruh 16 endpoint MAGMA v2 membalas HTTP `200`,
  menyimpan 16 resource dan 16 status endpoint `SUCCESS`; kuota per menit/hari
  yang sebelumnya diasumsikan tanpa dasar resmi telah dihapus.
- Lookup lokasi publik MAGMA membalas HTTP `200`; proxy KENTONG mengembalikan
  sumber eksternal dan waktu pengambilan aktual.
- Dashboard internal membaca snapshot hasil sinkronisasi, memiliki
  `lastSyncedAt`, dan tidak stale pada saat verifikasi.
- Endpoint MAGMA publik untuk daftar layer dan feed CAP sebelumnya membalas
  HTTP `200`.
- Pembuatan zona dan peringatan melalui API KENTONG membalas HTTP `422` tanpa
  snapshot MAGMA yang sah; aplikasi tidak membuat zona/peringatan palsu.
- API internal Warga dan Instansi untuk ringkasan, laporan, keselamatan,
  evakuasi, bantuan, pemulihan, edukasi, notifikasi, dan profil diuji dengan
  sesi autentikasi serta role yang sesuai.
- Worker notifikasi membalas HTTP `200` dengan status sukses tanpa antrean
  yang gagal pada pemeriksaan.
- Konfigurasi Firebase Web membalas HTTP `200`.
- AI chat membalas HTTP `503` sampai provider AI dan
  `AI_API_URL`/`AI_API_KEY`/`AI_MODEL` dikonfigurasi.
