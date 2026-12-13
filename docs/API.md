# KENTONG REST API v1

Base URL: `/api/v1`. Semua body dan response adalah JSON kecuali dinyatakan
berbeda. Timestamp memakai ISO 8601. Route autentikasi mengeluarkan cookie sesi
`HttpOnly`, `SameSite=Strict`; jangan menyimpan token sesi di JavaScript.
Koordinat lokasi warga hanya disimpan setelah persetujuan eksplisit.

## Status error

- `400`: JSON tidak valid atau parameter tidak dikenal.
- `401` / `403`: belum login atau role/origin tidak diizinkan.
- `404`: data tidak ditemukan atau bukan milik warga saat ini.
- `409`: perubahan konflik, kapasitas penuh, atau transisi status tidak valid.
- `422`: validasi input atau persyaratan sumber resmi gagal.
- `429`: terlalu banyak percobaan login atau MAGMA meminta jeda; header
  `Retry-After` diteruskan bila disediakan MAGMA.
- `503`: integrasi/provider belum dikonfigurasi atau data sumber belum tersedia.

Validasi gagal mengembalikan `{ "message": "...", "issues": [...] }`.
Route non-GET memeriksa Origin untuk menolak cross-origin browser request.

## Pemetaan integrasi frontend

| Modul | Endpoint aktual | Method | Status |
|---|---|---|---|
| Autentikasi dan profil | `/auth/login`, `/auth/register`, `/auth/me`, `/auth/logout` | POST/GET | Dipakai oleh UI; ringkasan profil hanya-baca |
| Pembaruan wilayah profil | `/profile/location` | POST | Dipakai pemilih wilayah; koordinat memerlukan consent |
| Dashboard warga | `/citizen/summary`, `/notifications`, `/dashboard` | GET | Terverifikasi |
| Data gunung API dan dashboard | `/magma/resources`, `/volcanoes`, `/volcanoes/monitoring`, `/dashboard` | GET | Terverifikasi |
| Lookup geohazard lokasi publik MAGMA | `/magma/location?lat=...&lng=...` | GET | Backend tersedia; belum dipanggil oleh layar peta saat ini |
| Peringatan dini | `/alerts`, `/alerts/:id` | GET/POST/PATCH | Terverifikasi |
| Peta dan zona bahaya | `/hazard-zones`, `/evacuation-points`, `/aid-needs`, `/volcanoes` | GET/POST/PATCH | Terverifikasi; peta Leaflet memakai koordinat gunung hasil sinkron MAGMA |
| Evakuasi dan keselamatan | `/evacuation-points/:id/check-in`, `/evacuation-points/:id/check-out`, `/safety-confirmations` | POST/GET | Terverifikasi |
| Laporan masyarakat | `/reports`, `/reports/:id`, `/reports/:id/attachments/:attachmentId`, `/reports/:id/aid-need` | GET/POST/PATCH | Terverifikasi; foto tersimpan di database |
| Bantuan kemanusiaan | `/aid-needs`, `/aid-distributions`, `/aid-distributions/:id/receipt`, `/agency/aid-coverage`, `/warehouse/items` | GET/POST/PATCH | Terverifikasi; stok gudang dan reservasi distribusi |
| Pemulihan | `/recovery-projects`, `/recovery-projects/:id` | GET/POST/PATCH | Terverifikasi |
| Edukasi | `/education`, `/education/:id` | GET/POST/PATCH | Terverifikasi |
| Notifikasi | `/notifications`, `/notifications/:id`, `/push-subscriptions` | GET/POST/PATCH/DELETE | Terverifikasi |
| AI assistant | `/ai/chat` | POST | Terverifikasi bila provider dikonfigurasi |

## Autentikasi

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| POST | `/auth/register` | publik | Daftar warga; koordinat opsional wajib dengan `locationConsent: true` |
| POST | `/auth/login` | publik | Login, 10 kegagalan per email/15 menit |
| POST | `/auth/logout` | sesi | Cabut sesi saat ini |
| GET | `/auth/me` | sesi | Profil ringkas dan role |
| POST | `/profile/location` | sesi | Simpan `districtCode`, atau simpan koordinat dengan `consent: true` |

Registrasi publik hanya menerima role `CITIZEN`; permintaan role `AGENCY`
ditolak. Akun instansi demo dibuat oleh administrator melalui `npm run db:seed`
dengan kredensial dari environment. Seeder hanya berjalan di luar production
dan tidak mengubah akun yang sudah ada. Password minimum registrasi adalah
12 karakter.

## MAGMA dan monitoring

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| GET | `/magma/resources` | publik | Daftar snapshot dan waktu fetch |
| GET | `/magma/resources?endpoint=...` | publik | Snapshot untuk endpoint MAGMA tersinkron yang dikenal |
| GET | `/magma/geohazard/layers` | publik | Katalog layer WMS geohazard dari API publik MAGMA, diambil langsung tanpa cache |
| GET | `/magma/changes?endpoint=...&limit=25` | publik | Histori versi, maksimum 100 |
| GET | `/volcanoes` | publik | Daftar gunung hasil materialisasi sinkronisasi MAGMA |
| GET | `/volcanoes/monitoring` | publik | Kartu monitoring gunung api dari snapshot VAR, status, dan laporan terbaru MAGMA |
| GET | `/agency/summary` | instansi | Statistik laporan, pengungsian, alert, bantuan dan sinkronisasi |
| GET | `/agency/aid-coverage` | instansi | Kebutuhan, alokasi dan pemenuhan bantuan per wilayah |
| GET | `/citizen/summary` | sesi | Alert, check-in dan titik pengungsian |

Data MAGMA disajikan dari cache backend. Bila tidak ada cache, API tidak
mengarang fallback.

## Zona bahaya dan peringatan

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| GET | `/hazard-zones` | publik | Zona aktif yang belum kedaluwarsa |
| GET | `/hazard-zones?all=true` | instansi | Semua status zona |
| GET | `/hazard-zones/:id` | publik/instansi | Detail; zona draft hanya terlihat instansi |
| POST | `/hazard-zones` | instansi | Simpan GeoJSON resmi sebagai draft |
| POST | `/hazard-zones/:id/verify` | instansi | Validasi geometri PostGIS dan aktifkan zona |
| PATCH | `/hazard-zones/:id` | instansi | Pensiunkan dengan `{ "status": "RETIRED" }` |
| GET | `/alerts` | publik | Alert aktif; instansi melihat semua status |
| GET | `/alerts/:id` | publik/instansi | Detail alert; draft hanya instansi |
| POST | `/alerts` | instansi | Buat draft terikat hash payload MAGMA segar |
| POST | `/alerts/:id/activate` | instansi | Aktifkan; buat penerima dalam zona resmi dan antre notifikasi |
| PATCH | `/alerts/:id` | instansi | Tutup dengan `{ "status": "CLOSED" }` |

Zona harus menyertakan otoritas, judul dokumen, URL `https://*.go.id`, waktu
terbit/kedaluwarsa bila diketahui, dan geometri Polygon/MultiPolygon yang valid.
Draft belum terlihat warga. Alert hanya bisa diaktifkan jika gunung dan hash
sumber ada pada snapshot MAGMA segar (maksimum satu jam), rekomendasi dikutip
langsung dari payload, dan zona resmi aktif terverifikasi tersedia. Tidak ada
radius buatan; penerima dihitung dengan cakupan geometri PostGIS.

Halaman zona instansi mengambil katalog layer geohazard WMS MAGMA langsung.
Jika katalog MAGMA kosong, InaRISK BNPB `INDEKS_BAHAYA_GUNUNGAPI` ditampilkan
hanya sebagai referensi sementara. Layer ini adalah indeks bahaya nasional,
bukan batas KRB per gunung dan bukan data real-time; jangan gunakan sebagai
pengganti rekomendasi PVMBG/MAGMA atau acuan evakuasi.

## Evakuasi, keselamatan, dan laporan warga

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| GET | `/evacuation-points` | publik | Titik non-tutup, okupansi dan kapasitas tersisa |
| GET | `/evacuation-points/:id` | publik | Detail titik tanpa catatan internal |
| POST | `/evacuation-points` | instansi | Buat titik |
| PATCH | `/evacuation-points/:id` | instansi | Perbarui titik, status, kapasitas |
| POST | `/evacuation-points/:id/check-in` | warga | Daftar jumlah orang; cek kapasitas atomik |
| POST | `/evacuation-points/:id/check-out` | warga/instansi | Akhiri check-in aktif |
| POST | `/safety-confirmations` | warga | Kirim `SAFE` atau `NEEDS_ASSISTANCE`; koordinat mensyaratkan `locationConsent: true` |
| GET | `/safety-confirmations` | instansi | Riwayat konfirmasi terbaru |
| POST | `/reports` | warga | Kirim laporan darurat/kondisi/kebutuhan bantuan; JSON atau multipart dengan foto JPEG/PNG/WebP; koordinat mensyaratkan `locationConsent: true` |
| GET | `/reports` | warga/instansi | Warga melihat miliknya; instansi semua laporan |
| GET | `/reports/:id` | pemilik/instansi | Detail laporan |
| GET | `/reports/:id/attachments/:attachmentId` | pemilik/instansi | Foto bukti laporan; hanya konten gambar tervalidasi, respons pribadi `no-store` |
| PATCH | `/reports/:id` | instansi | Verifikasi/perbarui status dan catatan penyelesaian |
| POST | `/reports/:id/aid-need` | instansi | Ubah laporan kebutuhan bantuan terverifikasi menjadi kebutuhan terpantau |

Upload multipart menerima maksimum tiga foto; setiap foto maksimum 4 MB dan
total request maksimum 13 MB. Server memvalidasi MIME serta signature JPEG,
PNG, atau WebP, lalu menyimpan byte file di PostgreSQL bersama laporan. SVG dan
jenis lain ditolak. Foto tidak dipublikasikan sebagai URL terbuka; endpoint
lampiran memerlukan sesi pemilik laporan atau role instansi. Tidak ada pemindaian
antivirus, jadi foto tetap harus diperiksa oleh petugas sebelum dipercaya.

## Bantuan, pemulihan dan edukasi

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| GET | `/aid-needs` | publik | Kebutuhan terbuka; instansi melihat semua |
| POST | `/aid-needs` | instansi | Buat kebutuhan |
| PATCH | `/aid-needs/:id` | instansi | Perbarui kebutuhan tanpa distribusi |
| GET | `/aid-distributions` | pemilik/instansi | Distribusi untuk penerima atau seluruh instansi |
| POST | `/aid-distributions` | instansi | Alokasikan bantuan tanpa melebihi kebutuhan |
| PATCH | `/aid-distributions/:id` | instansi | Transisi persiapan, dikirim, diterima, dibatalkan |
| GET | `/aid-distributions/:id/receipt` | penerima/instansi | Lihat status penerimaan |
| PATCH | `/aid-distributions/:id/receipt` | penerima/instansi | Konfirmasi distribusi yang telah dikirim |
| GET | `/warehouse/items` | instansi | Inventaris gudang, stok tersedia/terpesan, dan lima pergerakan terbaru |
| POST | `/warehouse/items` | instansi | Buat barang dengan stok awal dan ambang restok |
| PATCH | `/warehouse/items/:id` | instansi | Catat pergerakan stok `INBOUND` atau `OUTBOUND`; tidak dapat mengurangi stok yang dipesan |
| GET | `/recovery-projects` | publik | Program pemulihan |
| POST | `/recovery-projects` | instansi | Buat program |
| PATCH | `/recovery-projects/:id` | instansi | Perbarui status, progres dan jadwal |
| GET | `/education` | publik | Materi yang telah dipublikasikan |
| POST | `/education` | instansi | Buat materi dengan hingga tiga gambar |
| PATCH | `/education/:id` | instansi | Perbarui materi; gambar baru menggantikan galeri sebelumnya |

Gambar diunggah sebagai field multipart `images` (maksimal tiga gambar JPEG,
PNG, atau WebP; 4 MB per gambar). Respons artikel menyertakan daftar `images`
dengan URL gambar masing-masing. URL lama `/education/:id/image` tetap
menampilkan gambar pertama; URL `/education/:id/image/:imageId` menampilkan
gambar tertentu.

Alokasi distribusi dapat menyertakan `warehouseItemId`. Barang harus memiliki
satuan yang sama dengan kebutuhan dan stok tersedia yang cukup; jumlahnya
direservasi secara atomik. Pembatalan melepas reservasi sebelum pengiriman.
Saat status distribusi menjadi `DISPATCHED`, stok fisik dikurangi dan pergerakan
`OUTBOUND` dicatat. Barang gudang dan distribusi tidak wajib dihubungkan agar
alur distribusi lama tetap berjalan.

## Peta warga

Peta menggunakan Leaflet (BSD-2-Clause) dengan tile OpenStreetMap dan atribusi
yang terlihat. Lapisan gunung berasal dari `/volcanoes` (koordinat sinkron
MAGMA), zona hanya dari GeoJSON yang aktif/terverifikasi, serta titik evakuasi
dan logistik dari database. Tombol “Lokasi saya” meminta izin browser secara
eksplisit; koordinat hanya disimpan di state halaman dan tidak dikirim ke server.
Produksi dengan trafik tinggi perlu memakai penyedia tile yang sesuai kebijakan
operasional; atur `NEXT_PUBLIC_MAP_TILE_URL` dan tetap tampilkan atribusi tile.

## AI assistant

`POST /ai/chat` memerlukan sesi dan body
`{ "question": "...", "externalProcessingConsent": true }`. Persetujuan eksplisit
ini diwajibkan sebelum teks pertanyaan diteruskan ke provider AI. Konteks berisi
snapshot MAGMA cache, zona resmi aktif, titik pengungsian dan edukasi internal.
Endpoint memerlukan `AI_API_URL`, `AI_API_KEY`, dan `AI_MODEL`; pertanyaan yang
tampak memuat email, NIK 16 digit, atau nomor telepon ditolak agar PII tidak
dikirim ke provider. Konfigurasi hanya untuk provider HTTPS. Respons menyertakan
sumber waktu sinkron dan disclaimer bahwa AI bukan instruksi resmi.

## Notifikasi Web Push

| Method | Path | Akses | Ringkasan |
|---|---|---|---|
| GET | `/push-subscriptions/config` | publik | Firebase Web SDK config publik dan VAPID key Firebase untuk browser |
| GET | `/push-subscriptions` | sesi | Metadata subscription milik sesi |
| POST | `/push-subscriptions` | sesi | Daftarkan token FCM dengan platform `WEB`, `ANDROID`, atau `IOS` |
| DELETE | `/push-subscriptions` | sesi | Hapus dengan body `{ "token": "..." }` |
| GET | `/notifications` | sesi | Histori notifikasi milik pengguna |
| GET | `/notifications/:id` | pemilik | Detail notifikasi |
| PATCH | `/notifications/:id` | pemilik | Tandai telah dibaca |

Pengiriman server memakai Firebase Admin SDK dan HTTP v1. Konfigurasikan
`FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, dan `FCM_PRIVATE_KEY` dari service account;
aktifkan FCM API serta beri service account izin mengirim pesan. Nilai service
account tetap rahasia dan tidak dikirim ke browser.

Untuk Web, Firebase client SDK mendaftarkan token melalui service worker
`/firebase-messaging-sw.js`; config Firebase web dan public VAPID key dibaca dari
`/push-subscriptions/config`. Public VAPID key hanya dipakai Firebase Web SDK
untuk registrasi browser, bukan untuk pengiriman server. Android/iOS mendaftarkan
token native ke endpoint yang sama tanpa VAPID. Server hanya mengirim melalui
FCM.

Pemrosesan antrean internal: `POST /api/cron/notifications` dengan bearer
`NOTIFICATION_SYNC_SECRET`. Jadwalkan minimal setiap 30 detik; pengiriman memakai
lock lintas instance, retry eksponensial hingga lima percobaan, dan menghapus
token FCM yang dicabut penyedia.

## Implementasi yang memerlukan integrasi lanjutan

- Penerbitan zona berwenang tetap merupakan verifikasi instansi manusia; aplikasi
  menyimpan sumber resmi dan memeriksa geometri, tetapi tidak mengambil alih
  otoritas penetapan zona.
- Kredensial service account/Firebase Web, public VAPID key Firebase (Web saja),
  PostgreSQL/PostGIS, serta kode undangan instansi harus diatur operator sebelum
  fitur aktif. AI tetap nonaktif sampai provider dipilih dan dikonfigurasi.
- Deployment perlu menyediakan rate limiting login lintas instance dan kebijakan
  retensi/backup data; rate limit percobaan login tersimpan pada database.
