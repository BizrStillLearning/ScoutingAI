Bangun aplikasi web **Full-Stack TypeScript + Supabase** yang lengkap dan siap jalan untuk **Platform Analitik Statistik & Pemodelan Prediktif La Liga Real-Time** (dirancang untuk demo presentasi UTS Statistika & Probabilitas serta kebutuhan praktikum Modul 2).

Eksekusi seluruh tahapan secara end-to-end: inisialisasi proyek, pembuatan skema database Supabase, pembuatan scraper mandiri untuk membentuk dataset dari The Analyst, implementasi engine statistika & machine learning murni di TypeScript, pembuatan REST API Route Handlers, pembangunan UI dashboard interaktif, hingga pengujian otomatis dan build check tanpa error.

---

### 1. Tech Stack & Arsitektur Proyek (100% Full-Stack TypeScript)
Gunakan satu repositori monorepo/unified Next.js:
- **Framework:** Next.js (App Router) dengan **TypeScript** (`strict: true`).
- **Database & Storage:** **Supabase** (`@supabase/supabase-js`) dengan skema PostgreSQL yang rapi di `supabase/schema.sql`.
- **Web Scraping (Dataset Builder):** **Playwright** (Chromium) untuk mengekstrak data langsung dari halaman JS-rendered `https://theanalyst.com/competition/la-liga`.
- **Validasi API:** **Zod** (untuk validasi skema ketat dan guard HTTP 422).
- **UI & Visualisasi:** **Tailwind CSS v4**, **Recharts** (seluruh grafik interaktif), dan **Lucide React** (ikon).

---

### 2. Skema Database Supabase (`supabase/schema.sql` & `src/lib/supabase.ts`)
Buat file migrasi SQL lengkap yang siap dijalankan di Supabase SQL Editor, berisi 4 tabel:
1. `laliga_teams`: menyimpan dataset utama hasil scraping per klub dan musim (`id`, `season`, `position`, `team_name`, `team_slug`, `played`, `won`, `drawn`, `lost`, `gf`, `ga`, `gd`, `points`, `xg`, `xga`, `xgd`, `xpts`, `xg_overperformance`, `pts_overperformance`, `goals_per_match`, `win_rate`, `source_url`, `scraped_at`, dengan `UNIQUE(season, team_slug)` agar proses penyimpanan bersifat **idempotent** melalui `upsert`).
2. `laliga_matches`: menyimpan hasil/jadwal laga jika tersedia dari tab fixtures/results di halaman The Analyst (`match_id`, `season`, `match_date`, `home_team`, `away_team`, `home_goals`, `away_goals`, `home_xg`, `away_xg`, `result`, `scraped_at`).
3. `scrape_logs`: mencatat audit setiap proses scraping (`id`, `source_url`, `status`, `rows_scraped`, `missing_cells`, `validity_pct`, `notes`, `created_at`).
4. `classification_logs`: menyimpan riwayat pemanggilan endpoint `POST /api/classify` (`id`, `input_payload`, `prediction`, `p_positive`, `p_negative`, `http_status`, `created_at`).

Sertakan file `.env.example` yang memuat `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY`. Pastikan aplikasi juga tetap dapat berjalan dengan fallback pembacaan file CSV lokal (`data/laliga_theanalyst.csv`) jika kredensial Supabase belum diisi saat pengujian awal.

---

### 3. Scraper Mandiri & Pembentukan Dataset (`scripts/scrape-theanalyst.ts` & `src/lib/scraper/theanalyst.ts`)
Buat modul scraping sendiri yang mengambil data langsung dari **`https://theanalyst.com/competition/la-liga`** (termasuk tab `/table` dan sub-halaman statistik yang relevan):
- **Strategi Ekstraksi Dua Lapis:**
    1. **Intercept Network JSON/API:** Gunakan Playwright untuk memantau respons XHR/Fetch JSON dari Opta/The Analyst agar data numerik (`GF`, `GA`, `xG`, `xGA`, `xPts`, `Points`, dll.) terekstrak presisi dan cepat.
    2. **DOM Table Parsing:** Jika payload JSON terenkripsi atau berubah struktur, baca elemen tabel HTML yang sudah ter-render di DOM setelah menunggu selektor tabel muncul.
- **Pembuatan Dataset Fisik & Sync Supabase:**
    - Bersihkan angka/format desimal, hitung fitur turunan (`xG_Overperformance = GF - xG`, `Pts_Overperformance = Points - xPts`, `Goals_Per_Match`, `Win_Rate`).
    - Simpan hasil scraping sebagai file dataset CSV siap unduh di `data/laliga_theanalyst.csv` dan JSON metadata di `data/metadata.json`.
    - Lakukan `upsert` otomatis ke tabel `laliga_teams` di Supabase serta tulis catatan ke `scrape_logs`.
- **Ketahanan Terhadap Anti-Bot:**
    - Gunakan User-Agent browser modern, viewport standar, dan opsi mode non-headless (`SCRAPE_HEADLESS=false`) agar mudah melewati tantangan bot/Cloudflare bila diperlukan.
    - Jika saat runtime situs sementara tidak dapat dijangkau, tangkap error secara informatif di `scrape_logs` dan pertahankan snapshot dataset terakhir di Supabase / `data/laliga_theanalyst.csv` agar dashboard tidak pernah kosong.

---

### 4. Engine Statistika & Machine Learning Murni di TypeScript (`src/lib/analytics/`)
Implementasikan seluruh perhitungan secara matematis di TypeScript (tanpa ketergantungan Python):

1. **Pembersihan Idempotent (`cleaning.ts`):**
    - Buat fungsi `cleanDataset(rows)` untuk normalisasi tipe numerik, pemrosesan nilai kosong, dan perhitungan metrik turunan.
    - Sediakan fungsi verifikasi idempotensi: memastikan `cleanDataset(rows)` menghasilkan output yang identik persis dengan `cleanDataset(cleanDataset(rows))`, serta menghitung **Audit Kualitas Data** (total baris, total kolom, jumlah sel kosong, persentase validitas).

2. **Analisis Univariat & Deteksi Outlier (`univariate.ts`):**
    - Hitung **Mean, Median, Modus, Varians Sampel (koreksi Bessel `n - 1`), Standar Deviasi, Q1, Q3, IQR, Desil (`D1`–`D9`, sorot `D9`), dan Skewness (Fisher-Pearson)** untuk variabel utama (`gf`, `ga`, `xg`, `xga`, `points`, `xpts`, `gd`).
    - Hitung **Five-Number Summary** dan deteksi **Outlier Pagar Tukey** (`Q1 - 1.5*IQR`, `Q3 + 1.5*IQR`). Tampilkan daftar klub/observasi yang menjadi outlier dengan keputusan eksplisit **"Pertahankan (Keep)"** karena merepresentasikan sinyal performa elit nyata di lapangan.

3. **Analisis Bivariat & Diagnostik Regresi (`bivariate.ts`):**
    - Hitung **Matriks Korelasi Pearson** penuh antar variabel utama (`gf`, `ga`, `xg`, `xga`, `points`, `xpts`, `gd`).
    - Hitung **Regresi Linear OLS** (`slope`, `intercept`, `r`, `rSquared`) untuk pasangan `xG vs GF` dan `xPts vs Points`.
    - Deteksi otomatis **Risiko Multikolinearitas** untuk pasangan prediktor dengan `|r| >= 0.60`.

4. **Probabilitas, Teorema Bayes, Fitting Distribusi & Simulasi LLN (`probability.ts`):**
    - **Teorema Bayes & Base-Rate Neglect:** Susun tabel kontingensi `2×2` dari dataset (misal `High_xG_Signal` vs `Top_Performer`), hitung probabilitas Joint, Union, Bersyarat, Uji Independensi (`P(A|B) ≠ P(A)`), dan Posterior (PPV). Sertakan fungsi kalkulator Bayes dinamis (input `prevalence`, `sensitivity`, `specificity`) untuk mendemonstrasikan efek *base-rate neglect*.
    - **Fitting Distribusi (Method of Moments) & PMF From Scratch:** Lakukan fitting distribusi **Poisson** (`lambdaHat`) dan **Binomial** (`n`, `pHat`) terhadap distribusi gol/kemenangan, hitung rasio **Over-Dispersion** (`varians_empiris / varians_model`), dan implementasikan fungsi **PMF Poisson & Binomial dari nol** menggunakan log-faktorial agar stabil secara numerik dan bebas overflow.
    - **Simulasi Monte Carlo Hukum Bilangan Besar (LLN):** Implementasikan PRNG deterministik (`seed = 2025`, misalnya Mulberry32) untuk simulasi Bernoulli (`N = 2000`, `p = 0.4`) yang mengembalikan kurva *running proportion* beserta pita teoritis `±1 SE` dan `±2 SE`.

5. **Pelatihan Model Classifier — Gaussian Naive Bayes From Scratch (`classifier.ts`):**
    - Implementasikan kelas **`GaussianNBScratch`** murni di TypeScript menggunakan log-probabilitas (stabilitas numerik, pembagian train/test deterministik dengan `seed = 2025`) yang dilatih langsung menggunakan dataset La Liga dari Supabase untuk mengklasifikasikan tier performa klub (`Top-Tier / Overperforming` vs `Standard / Underperforming` berdasarkan fitur `xg`, `xga`, `gf`, `ga`).
    - Hitung **Confusion Matrix (`TP`, `FP`, `FN`, `TN`)**, **Akurasi**, **Baseline Trivial (selalu tebak kelas mayoritas)**, **Precision (PPV)**, **Recall**, serta `trainingBaseRate` dan `trainingPrecisionPPV`. Tunjukkan secara eksplisit mengapa akurasi saja dapat menyesatkan pada kelas tidak seimbang.

---

### 5. REST API Route Handlers (`src/app/api/`)
Buat endpoint Next.js App Router berikut:
- `GET /api/health` — status server, koneksi Supabase, dan timestamp scraping terakhir.
- `GET /api/dataset` — mengembalikan dataset dari Supabase (atau fallback CSV), audit kualitas data, dan status verifikasi idempotensi.
- `POST /api/scrape` — memicu scraper `theanalyst.com/competition/la-liga`, memperbarui tabel Supabase & `data/laliga_theanalyst.csv`, melatih ulang model, lalu mengembalikan ringkasan hasil.
- `GET /api/analytics/univariate` — tabel deskriptif lengkap, desil, five-number summary, dan daftar outlier Tukey.
- `GET /api/analytics/bivariate` — matriks korelasi Pearson, data scatter plot + garis tren OLS, dan peringatan multikolinearitas.
- `GET /api/analytics/distributions` — hasil fitting Binomial & Poisson, rasio over-dispersion, dan array overlay PMF (Empiris vs Model).
- `GET /api/analytics/lln?n=2000&p=0.4&seed=2025` — data kurva konvergensi Monte Carlo LLN dan pita `±1 SE`.
- `POST /api/analytics/bayes` — perhitungan tabel kontingensi & kalkulator Posterior PPV dinamis.
- `GET /api/model/metrics` — metrik evaluasi `GaussianNBScratch` (Confusion Matrix, Akurasi vs Baseline Trivial, Precision, Recall).
- `POST /api/classify` — endpoint prediksi dengan **validasi Zod ketat**:
    - Jika input mustahil/di luar rentang (misal nilai negatif, `gf > 150`, atau `xg > 150`), wajib menolak dengan **HTTP 422 Unprocessable Entity** dan detail field yang salah.
    - Jika input valid (**HTTP 200 OK**), **jangan pernah mengembalikan label kelas telanjang**—selalu sertakan `prediction`, `probabilities` (`p_positive`, `p_negative`), `training_base_rate`, dan `training_precision_ppv`, lalu simpan log ke tabel `classification_logs` di Supabase.

---

### 6. Desain Antarmuka Dashboard Web (`src/app/`)
Bangun dashboard analitik olahraga bertema gelap yang tajam dan kustom (hindari template AI ungu generik, dan **jangan gunakan skeleton loader**—gunakan transisi instan dan indikator status inline yang bersih):
- **Arah Visual:** Latar gelap obsidian (`#0B0F17`), kartu permukaan (`#131A26`) dengan border tipis 1px (`#1F2A3C`), tipografi bersih dengan angka monospace tabular (`font-mono tabular-nums`), serta warna aksen kontras tinggi (Emerald `#10B981`, Cyan `#06B6D4`, Rose `#F43F5E`, Amber `#F59E0B`).
- **Navigasi & Header:** Sidebar kiri tetap (responsif di layar kecil) + top bar dengan badge status sumber data (`The Analyst Live` / `Supabase Synced`), waktu sinkronisasi terakhir, tombol **"Scrape & Update Dataset"** (`POST /api/scrape`), dan tombol **"Download CSV"**.
- **5 Halaman / Tab Utama (semua teks UI dalam Bahasa Indonesia yang rapi & profesional):**
    1. **Ringkasan & Inspektor Dataset:** Kartu KPI utama (Total Klub, Validitas Data %, Rata-rata Gol vs xG, Klub Overperformer Tertinggi), tabel klasemen & xG interaktif (bisa diurutkan dan dicari), serta lencana bukti audit idempotensi.
    2. **Lab Univariat & Outlier:** Tabel statistik deskriptif lengkap (`Mean`, `Median`, `Modus`, `SD`, `IQR`, `D9`, `Skewness`), grafik Histogram + garis vertikal Pagar Atas Tukey yang menyorot klub outlier dengan penjelasan keputusan **Keep**, serta panel **Audit Visualisasi Jujur** yang membandingkan grafik *Sumbu Y Terpotong (Menyesatkan)* berdampingan dengan grafik *Sumbu Y Mulai dari 0 (Jujur)*.
    3. **Lab Bivariat & Diagnostik Regresi:** **Heatmap Matriks Korelasi Pearson** interaktif (warna berkode dengan nilai `r` presisi), **Scatter Plot + Garis Regresi OLS** (`xG vs GF` dan `xPts vs Points` dengan tooltip nama klub), serta kartu diagnostik **Risiko Multikolinearitas**.
    4. **Lab Probabilitas, Distribusi & LLN (Modul 2):**
        - **Grafik Overlay PMF** (Empiris vs Fitted Poisson & Binomial + badge rasio Over-Dispersion).
        - **Simulator Monte Carlo LLN Interaktif** (slider `N`, `p`, dan `seed` yang memperbarui kurva dan pita `±1 SE` secara langsung).
        - **Kalkulator Teorema Bayes & Base-Rate Neglect** (ubah prevalensi, sensitivitas, spesifisitas untuk melihat perubahan PPV secara real-time).
    5. **Model Classifier & API Playground (`POST /api/classify`):**
        - Panel evaluasi `GaussianNBScratch` (Confusion Matrix visual, perbandingan Akurasi vs Baseline Trivial, Precision/Recall).
        - **Penguji API Langsung:** Form input interaktif dengan dua tombol preset cepat — **"Uji Input Valid (HTTP 200)"** dan **"Uji Guard Di Luar Rentang (HTTP 422)"** — yang menampilkan status kode HTTP asli dan respons JSON lengkap (siap untuk live demo dan screenshot laporan).

---

### 7. Verifikasi Otomatis Sebelum Selesai
Lakukan pemeriksaan akhir berikut dan pastikan seluruhnya lulus:
1. Tambahkan skrip npm di `package.json`: `"scrape": "tsx scripts/scrape-theanalyst.ts"` dan `"verify": "tsx scripts/verify-all.ts"`.
2. Jalankan `npm run scrape` untuk membentuk dataset dari `https://theanalyst.com/competition/la-liga` ke `data/laliga_theanalyst.csv` (dan sinkron ke Supabase jika env tersedia).
3. Jalankan `npm run verify` untuk memastikan:
    - Fungsi `cleanDataset` lulus uji idempotensi.
    - Seluruh perhitungan univariat, korelasi, PMF Poisson/Binomial, dan simulasi LLN menghasilkan angka valid tanpa `NaN`.
    - `GaussianNBScratch` berjalan dan menghasilkan probabilitas yang berjumlah 1.0.
    - Validasi Zod pada `POST /api/classify` mengembalikan status `200` pada input valid dan `422` pada input di luar rentang.
4. Jalankan `npm run build` dan pastikan **0 error TypeScript maupun Next.js**.
5. Tampilkan panduan singkat konfigurasi `.env.local` (Supabase), cara menjalankan SQL schema, serta perintah terminal untuk menjalankan scraper dan aplikasi lokal.