# ScoutingAI: Analitik Pemain La Liga

![Ilustrasi pemandu bakat mengamati pemain di stadion](public/cover.svg)

Aplikasi web untuk membantu pemandu bakat menemukan pemain La Liga, dilengkapi lab statistik: statistik deskriptif, korelasi dan regresi, probabilitas, serta klasifikasi pencetak gol elit. Seluruh perhitungan statistik dan model machine learning ditulis langsung dalam TypeScript, tanpa Python atau library statistik.

Dataset bawaan berisi 590 pemain aktif musim 2024/25 dari [Understat](https://understat.com), diambil dari arsip Wayback Machine per 25 Mei 2025.

## Mulai cepat

Prasyarat: Node.js 20.9 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Dataset sudah tersedia di folder `data/`, jadi aplikasi langsung jalan tanpa database atau konfigurasi tambahan.

Jika port 3000 sudah terpakai:

```bash
npm run dev -- -p 3100
```

Untuk mode produksi:

```bash
npm run build
npm start
```

## Fitur

### Cari Pemain (halaman utama)
Halaman untuk pemandu bakat, tanpa istilah statistik:
- Cari berdasarkan nama, posisi, klub, dan pengalaman bermain.
- Pilih kebutuhan: pencetak gol, pemberi umpan, penyelesai peluang, rajin menembak, atau andalan tim. Hasil diurutkan sesuai pilihan.
- Pemain serbabisa muncul di setiap posisi yang pernah dimainkannya.
- Tanda bintang menunjukkan hal yang membuat pemain masuk 10% teratas di liga.
- Pilihan cepat di bagian atas langsung menampilkan penyerang tajam, gelandang kreatif, atau bek andalan.
- "Lihat detail" menampilkan posisi pemain dibanding seluruh liga, dan "Bandingkan" menyandingkan 2 sampai 3 pemain.

Data tidak memuat tekel, sapuan, atau penyelamatan, jadi kemampuan bertahan dan kiper perlu dinilai langsung.

Halaman lain adalah lab statistik untuk analisis lanjutan.

### 1. Ringkasan Liga
- Kartu ringkasan: jumlah pemain, validitas data, top skor, dan pemain dengan gol terbanyak di atas xG.
- Grafik komposisi posisi pemain.
- Bukti idempotensi: membersihkan data dua kali menghasilkan data yang sama.
- Tabel pemain yang bisa dicari (tanpa perlu mengetik aksen), difilter per posisi, dan diurutkan. Tabel menampilkan 100 baris teratas; data lengkap tersedia lewat **Unduh data (CSV)**.

### 2. Sebaran Statistik (lab univariat dan outlier)
- Mean, median, modus, varians, simpangan baku, kuartil, desil ke-9, dan skewness untuk 7 variabel.
- Histogram gol dengan pagar atas Tukey serta daftar pemain outlier.
- Perbandingan grafik bersumbu Y terpotong (menyesatkan) dengan grafik yang mulai dari 0 (jujur).

### 3. Hubungan Statistik (lab bivariat dan regresi)
- Heatmap korelasi Pearson 7×7.
- Scatter plot dan garis regresi OLS untuk xG vs gol dan tembakan vs gol.
- Peringatan multikolinearitas untuk pasangan variabel dengan |r| ≥ 0,60.

### 4. Peluang dan Simulasi (lab probabilitas dan LLN)
- Perbandingan distribusi gol dengan model Poisson dan Binomial, termasuk rasio over-dispersion.
- Simulasi Hukum Bilangan Besar dengan jumlah percobaan, peluang, dan seed yang bisa diubah.
- Tabel kontingensi 2×2 dan kalkulator Teorema Bayes untuk melihat efek base-rate neglect.

### 5. Penilai Pemain AI (model ScoutPulse)
- Model Gaussian Naive Bayes yang memprediksi apakah seorang pemain termasuk pencetak gol elit (10% teratas).
- Confusion matrix, akurasi, precision, dan recall, dibandingkan dengan baseline yang selalu menebak kelas mayoritas.
- Pilih pemain dari daftar berfoto, dan AI langsung menjelaskan peluangnya dengan bahasa sehari-hari, lengkap dengan angka yang dilihatnya dan jumlah gol sebenarnya.
- "Isi angka sendiri" untuk pemain di luar data, sekaligus menguji `POST /api/classify` dengan contoh valid (200) dan angka mustahil (422).
- Confusion matrix dan Grafik 8 ada di "Lihat rincian statistik".

Hasil model pada dataset bawaan (413 data latih, 177 data uji, ambang elit ≥ 4 gol):

| Metrik | Nilai |
|---|---|
| Akurasi | 92,7% |
| Baseline | 84,7% |
| Precision | 79,2% |
| Recall | 70,4% |

Peluang dari model dikalibrasi dengan Platt scaling, karena Naive Bayes mentah terlalu yakin: pada 40 pembagian data acak, prediksi mendekati 100% hanya benar 77%. Setelah dikalibrasi, rata-rata prediksi mendekati kejadian sebenarnya.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server pengembangan |
| `npm run build` | Membuat build produksi |
| `npm start` | Menjalankan build produksi |
| `npm run lint` | Memeriksa tipe TypeScript |
| `npm run verify` | Menguji data, perhitungan, model, dan validasi API |
| `npm run scrape` | Memperbarui dataset musim 2024/25 |
| `npm run photos` | Memperbarui daftar foto pemain dari Wikimedia Commons |
| `npm run scrape -- 2023` | Mengambil musim lain (2023 berarti 2023/24) |

## Konfigurasi (opsional)

Salin `.env.example` menjadi `.env.local`, lalu isi yang diperlukan:

| Variabel | Kegunaan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Kunci publik Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Kunci server untuk menulis ke Supabase. **Rahasia.** |
| `SCRAPE_TOKEN` | Token untuk tombol scrape di mode produksi. **Rahasia.** |
| `SCRAPE_HEADLESS` | Isi `false` untuk menampilkan jendela browser saat scraping |

Hanya `.env.example` yang boleh di-commit. Jangan beri awalan `NEXT_PUBLIC_` pada nilai rahasia, karena awalan itu bisa membuatnya terbaca di browser.

### Supabase

1. Jalankan isi `supabase/schema.sql` di SQL Editor Supabase.
2. Isi ketiga variabel Supabase di `.env.local`, lalu nyalakan ulang server.
3. Jalankan `npm run scrape` untuk mengisi tabel. Data hanya terkirim jika scraping berhasil.

Aplikasi membaca musim terbaru dari Supabase. Jika Supabase belum diatur, kosong, atau tidak bisa dihubungi, aplikasi memakai `data/laliga_players.csv`.

### Tombol scrape

Di mode produksi, tombol **Perbarui data** nonaktif sampai `SCRAPE_TOKEN` diisi. Setelah itu, browser meminta token saat tombol diklik. Jika `SCRAPE_TOKEN` tidak diisi, mode pengembangan tidak meminta token. `npm run scrape` tidak pernah membutuhkannya.

## Cara kerja scraper

Scraper mencoba tiga sumber secara berurutan:

1. Halaman Understat secara langsung.
2. Halaman yang sama lewat browser Chromium (Playwright).
3. Arsip halaman Understat di Wayback Machine.

Jika semuanya gagal, scraper menampilkan error dan dataset lama tidak diubah. Untuk memakai langkah kedua, pasang Chromium sekali:

```bash
npx playwright install chromium
```

## API

| Endpoint | Fungsi |
|---|---|
| `GET /api/health` | Status aplikasi, dataset, dan Supabase |
| `GET /api/dataset` | Data pemain; tambahkan `?format=csv` untuk mengunduh CSV |
| `GET /api/analytics/univariate` | Statistik deskriptif dan outlier |
| `GET /api/analytics/bivariate` | Korelasi dan regresi |
| `GET /api/analytics/distributions` | Kecocokan Poisson dan Binomial |
| `GET /api/analytics/lln?n=2000&p=0.4&seed=2025` | Simulasi Hukum Bilangan Besar |
| `POST /api/analytics/bayes` | Tabel kontingensi dan kalkulator Bayes |
| `GET /api/model/metrics` | Evaluasi model |
| `POST /api/classify` | Prediksi untuk satu pemain |
| `POST /api/scrape` | Memperbarui dataset |

Contoh prediksi:

```bash
curl -X POST http://localhost:3000/api/classify \
  -H "Content-Type: application/json" \
  -d '{"minutes":1200,"xg":8.5,"shots":42,"key_passes":22,"assists":5}'
```

Input yang tidak masuk akal ditolak dengan HTTP 422, misalnya angka negatif, menit di atas 3420, atau xG yang melebihi jumlah tembakan.

## Struktur proyek

```
data/                  Dataset CSV dan metadata
scripts/               Perintah scrape dan verify
src/app/               Halaman dan API
src/components/        Tab dashboard
src/lib/analytics/     Statistik, probabilitas, dan model
src/lib/scraper/       Scraper Understat
supabase/schema.sql    Skema database
```

Teknologi: Next.js 16, React 19, TypeScript 7, Tailwind CSS 4, Recharts 3, Zod 4, Supabase, dan Playwright.

## Keterbatasan

- **Sumber data sedang bermasalah.** Per 18 Desember 2026, Understat menampilkan halaman pemeliharaan dan Wayback Machine membatasi permintaan (HTTP 429), sehingga `npm run scrape` bisa gagal. Dataset bawaan tetap bisa dipakai.
- **Musim yang belum selesai saat diarsipkan bisa tidak lengkap.** Periksa tanggal "Data per" di bagian atas dashboard.
- **Posisi pemain adalah perkiraan.** Understat mengurutkan kode posisi menurut abjad dan aplikasi memakai yang pertama, jadi pemain serbabisa bisa tercatat sebagai bek. `SUB` berarti pemain hanya tampil sebagai pengganti.
- **Tidak semua pemain punya foto.** Foto berlisensi bebas dimuat langsung dari Wikimedia Commons, jadi butuh internet. Pemain lain memakai gambar ilustrasi.
- **Prediksi model bukan penilaian scouting lengkap.** Model hanya melihat menit bermain, xG, tembakan, operan kunci, dan assist dalam satu musim.
