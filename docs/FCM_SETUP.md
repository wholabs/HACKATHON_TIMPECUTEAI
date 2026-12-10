# Mengaktifkan Firebase Cloud Messaging

FCM tercantum sebagai layanan No-cost pada
[halaman harga Firebase](https://firebase.google.com/pricing). Kuota, kebijakan,
dan persyaratan akun Google Cloud tetap dapat berubah. KENTONG mengirim notifikasi
server lewat Firebase Admin SDK/FCM HTTP v1.

## 1. Buat atau pilih proyek Firebase

1. Buat project Firebase dan daftarkan aplikasi Web di Firebase Console.
2. Pada **Project settings → General → Your apps**, salin:
   - Web API key → `FCM_WEB_API_KEY`
   - Auth domain → `FCM_WEB_AUTH_DOMAIN`
   - App ID → `FCM_WEB_APP_ID`
   - Project ID → `FCM_PROJECT_ID`
3. Pada **Project settings → Cloud Messaging**, salin Sender ID ke
   `FCM_MESSAGING_SENDER_ID` dan aktifkan Cloud Messaging API bila diminta.
4. Di **Cloud Messaging → Web Push certificates**, buat/ambil public key lalu
   simpan sebagai `FCM_WEB_VAPID_KEY`. Ini kunci public Firebase untuk registrasi
   browser; **private VAPID key tidak diperlukan atau disimpan oleh KENTONG**.

FCM pada browser Web memerlukan public VAPID key ini ketika browser memperoleh
registration token. Android/iOS native FCM tidak menggunakan VAPID. Semua
pengiriman dari backend, termasuk ke browser Web, tetap melalui FCM.

## 2. Buat service account untuk backend

1. Pada **Project settings → Service accounts**, buat/private key untuk service
   account khusus backend.
2. Pastikan Cloud Messaging API aktif dan service account berizin mengirim pesan
   FCM pada project tersebut. Batasi akses key dan jangan unggah ke Git atau
   mengirimkannya melalui chat.
3. Simpan `project_id` sebagai `FCM_PROJECT_ID`, `client_email` sebagai
   `FCM_CLIENT_EMAIL`, dan `private_key` sebagai `FCM_PRIVATE_KEY` di `.env`.
   Untuk private key multiline, representasikan line break sebagai `\n`, contoh:
   `FCM_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`.
4. Generate `NOTIFICATION_SYNC_SECRET` terpisah dari MAGMA secret dan simpan di
   environment server serta scheduler.

Firebase Web config dan FCM public VAPID key boleh di-serve ke browser. **Service
account private key dan API keys provider tidak boleh diekspos ke frontend.**

## 3. Menyalakan token perangkat web

Server harus menggunakan HTTPS (localhost dapat digunakan untuk development).
Setelah nilai FCM Web lengkap, akun warga/instansi yang sudah login dapat
memanggil helper `enableWebPushNotifications()` dari
`lib/firebase-messaging.ts`. Helper meminta izin browser, mendaftarkan
`/firebase-messaging-sw.js`, mengambil token melalui Firebase SDK, lalu
menyimpan token tersebut di akun sesi saat ini. Panggil
`disableWebPushNotifications()` saat pengguna memilih berhenti menerima push.

Perangkat Android/iOS menggunakan Firebase client SDK pada aplikasi native untuk
mendapatkan registration token, kemudian mendaftarkannya ke
`POST /api/v1/push-subscriptions` menggunakan sesi KENTONG dan platform masing-
masing. Implementasi aplikasi native tidak termasuk dalam repository Next.js ini.

## 4. Mengirim antrean

Jalankan scheduler `POST /api/cron/notifications` setidaknya setiap 30 detik
dengan:

```text
Authorization: Bearer <NOTIFICATION_SYNC_SECRET>
```

Worker mengambil maksimal 10 notifikasi per run, membatasi waktu permintaan,
menggunakan lock database, menyimpan status, dan mencoba ulang pengiriman gagal
hingga lima kali. Token yang FCM nyatakan tidak valid/terdaftar lagi dihapus.
