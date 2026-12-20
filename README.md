# Gelanggang Pendekar

Game pertarungan pendekar 3D **orisinal** untuk browser HP Android (layar mendatar), dibuat dengan **Three.js + Vite**.
Duel 1 lawan 1 di arena bebas gerak dengan kamera yang mengunci kedua petarung, grafis cel-shading bergaya konsol 2000-an.

> Dunia: **Nusa Candra**, kepulauan tempat pendekar dari empat perguruan beradu ilmu.
> Semua karakter, nama, jurus, desain, musik, dan efek adalah ciptaan baru. Aturan gaya ada di [`CLAUDE.md`](CLAUDE.md).

**Main langsung:** `https://<pemilik>.github.io/<nama-repo>/` (diterbitkan otomatis oleh GitHub Actions setiap push ke `main`).

---

## Cara main

| Mode | Isi |
|---|---|
| **Lawan CPU** | Pilih pendekar, lawan CPU (Mudah / Sedang / Sulit), arena. Menang 2 ronde, 99 detik per ronde. |
| **Latihan** | Lawan diam, angka kerusakan tampil di layar, nyawa lawan pulih sendiri, Tenaga Anda terisi bila diam. |
| **Tonton CPU vs CPU** | Dua CPU bertarung — untuk melihat jurus dan menguji. |

### Sistem pertarungan
- **Serangan ringan** berantai 4 pukulan (tekan beruntun). Pukulan 1–3 membuat lawan **terhuyung**, pukulan ke-4 membuatnya **terpental**.
- **Serangan berat**: antisipasi lebih panjang, lawan **terpental**. **Pamungkas** membuat lawan **terlempar** lalu jatuh.
- **Cancel**: bila serangan ringan **kena**, langsung tekan **Jurus** (atau Berat) untuk memotong sisa gerakannya.
- **Input buffer ±6 frame**: tombol yang ditekan sedikit lebih awal tetap tercatat (tidak berkurang selama hit-stop).
- **Tangkis** (tahan): mengurangi kerusakan menjadi 10%. **Tepis**: tekan Tangkis tepat sebelum kena (±8 frame) → penyerang terhuyung sesaat. Menekan Tangkis berulang-ulang tidak bisa menepis.
- **Bar Tenaga** (3 bar) terisi saat menyerang dan saat terkena. **Jurus** memakai 1 bar, **Pamungkas** 3 bar (adegan sinematik ±4 detik, latar menggelap).
- **Serangan jarak jauh** gratis (dengan jeda): tekan Jurus sambil bergerak **menjauh**, atau tekan Jurus saat Tenaga kurang dari 1 bar.
- Rasa pukulan: antisipasi singkat sebelum serangan, jejak senjata, hit-stop 4–5 frame (±67–83 ms), getaran kamera sesuai kekuatan, partikel benturan.

### Pendekar
| Pendekar | Senjata & ilmu | Jurus (1 bar) | Jarak jauh | Pamungkas (3 bar) |
|---|---|---|---|---|
| **Raka Wisesa** — Perguruan Watu Ruas (cokelat-hijau) | Tongkat bambu, ilmu batu | **Perisai Cadas**: gelombang kejut + lapisan batu (zirah, kerusakan masuk 30%, menahan proyektil) | **Serpih Batu** | **Gempa Tujuh Lapis** |
| **Sekar Lintang** — Perguruan Rasi Perak (biru-perak) | Busur, ilmu cahaya bintang | **Panah Rasi**: 3 panah menyebar | **Panah Tunggal** | **Hujan Bintang** |
| Bara Geni (menyusul) | Rantai berbandul, ilmu api | – | – | – |
| Nyi Kabut (menyusul) | Selendang besi, ilmu kabut | – | – | – |

## Kontrol

| Aksi | Sentuh (mendatar) | Keyboard |
|---|---|---|
| Gerak | Joystick virtual kiri (muncul di tempat jari menyentuh) | WASD / tombol panah |
| Lari cepat | Dorong joystick penuh | tahan Shift |
| Serang | **Serang** | J |
| Berat | **Berat** | K |
| Lompat | **Lompat** (Serang di udara = tendangan jatuh) | Spasi |
| Jurus | **Jurus** | U |
| Tangkis / Tepis | tahan **Tangkis** | L (atau I) |
| Pamungkas | tombol **Pamungkas** muncul saat 3 bar penuh | O |
| Jeda | ❚❚ | Esc / P |
| Penghitung FPS | **FPS** | F |
| Ganti gaya tampilan | **Gaya 1/2/3** | V (atau URL `?gaya=N`) |

## Gaya visual (Gaya 1 / 2 / 3)

Pilih gaya lewat tombol **Gaya 1/2/3** di pojok kanan atas, tombol **V**, atau tautan dengan parameter `?gaya=1`, `?gaya=2`, `?gaya=3` (pilihan tersimpan di perangkat). Semua nilai ada di **`src/config/gaya.json`**.

| | Gaya 1 · Senja Lembut | Gaya 2 · Jenuh Tegas | Gaya 3 · Malam Dingin |
|---|---|---|---|
| Garis tepi | tipis 0,012, cokelat gelap | sedang 0,024, hitam | tebal 0,036, hitam kebiruan |
| Bayangan toon | 3 tingkat lembut 0,58 · 0,80 · 1,00 | 2 tingkat tegas 0,45 · 1,00 | 3 tingkat 0,45 · 0,72 · 1,00 |
| Saturasi | 1,00 (asli) | 1,35 (jenuh) | 0,95 |
| Cahaya utama | matahari senja jingga dari barat-laut | matahari lebih tinggi & terang | cahaya bulan biru dari belakang-kanan |
| Cahaya pinggir | – | – | biru muda pada siluet petarung |
| Langit | senja jingga-ungu hangat | senja biru tua-jingga menyala | malam biru gelap berbintang |

## Kinerja

- Pixel ratio maksimal 1,5, bayangan cakram sederhana, partikel instanced (satu draw call per sistem), bambu instanced.
- Logika berjalan dengan langkah tetap 60 Hz, terpisah dari render — kontrol tetap responsif walau fps turun.
- **Kualitas adaptif**: bila rata-rata fps < 52, efek dikurangi bertahap: partikel & daun gugur → jejak senjata → pixel ratio 1,25 → 1,0. Naik lagi bila stabil ≥ 58 fps.
- Penghitung FPS (tombol **FPS** / tombol F) menampilkan fps, waktu frame terburuk, tingkat kualitas, dan jumlah draw call.

## Mengganti model karakter (satu file konfigurasi)

Saat ini folder `assets/` belum berisi model, jadi game memakai **karakter placeholder** dari bentuk sederhana dengan animasi prosedural.
Untuk memakai model `.glb`/`.gltf` (mis. karakter CC0 Quaternius beserta animasinya):

1. Salin file ke `assets/models/`, misalnya `assets/models/Raka.glb`.
2. Buka `assets/models.config.json` lalu isi bagian karakter:
   ```json
   "raka": {
     "url": "models/Raka.glb",
     "scale": 1.0,
     "rotationY": 0,
     "handBone": "Fist.R",
     "offHandBone": "Fist.L",
     "clips": { "idle": "Idle", "walk": "Walk", "run": "Run", "light": "Punch", "heavy": "Sword_Slash", "hit": "HitReact", "knockdown": "Death" },
     "recolor": { "skin": "skin", "shirt": "primary", "pants": "secondary", "hair": "accent" }
   }
   ```
   - `clips`: nama animasi di dalam file untuk tiap keadaan game. Animasi serangan disinkronkan otomatis dengan data frame (antisipasi/aktif/pulih).
   - `handBone`/`offHandBone`: tulang tempat **senjata** (tongkat bambu / busur) dipasang. Bila tidak ditemukan, dicari tulang bernama mirip `hand`/`fist` + `R`/`L`. Opsional `weaponRotation: [x, y, z]` untuk meluruskan senjata.
   - `recolor`: nama material (cocok sebagian) → slot palet di `CLAUDE.md` (primary, secondary, accent, skin, hair, weapon). Semua material diubah ke cel-shading 3 tingkat dan diberi garis tepi, termasuk mesh berkerangka.
3. Muat ulang. Bila file gagal dimuat, game otomatis kembali ke placeholder (lihat konsol).

## Audio

Semua bunyi dan musik bernuansa gamelan (saron, bonang, kempul, gong, kendang; laras 5 nada) dibuat **prosedural** dengan Web Audio API, dengan variasi pitch acak pada pukulan dan langkah.
Bila ingin memakai berkas **CC0**, letakkan di `assets/audio/`, daftarkan di `assets/models.config.json` → `sounds` (`hitLight`, `hitHeavy`, `block`, `step`, `whoosh`), dan catat sumbernya di `assets/audio/CREDITS.md`. Saat ini folder itu kosong.

## Menyeimbangkan serangan

Semua data serangan ada di JSON, tidak perlu menyentuh kode:
- `src/combat/data/raka.json`, `src/combat/data/sekar.json` — kerusakan, frame awal/aktif/pulih, hitbox (`offset` [kanan, atas, depan] + `radius`), reaksi (`stagger` / `knockback` / `launch`), hit-stop, getaran, Tenaga, cancel.
- `src/combat/data/common.json` — Tenaga, jendela Tepis, input buffer, skala kombo, gravitasi, lama ronde.

## Pengembangan

```bash
npm install
npm run dev          # server pengembangan (buka alamat jaringan di HP untuk uji langsung)
npm run build        # hasil di dist/
npm run test:e2e     # uji Chrome: termuat tanpa error, mekanik inti, satu ronde CPU vs CPU
```

`npm run test:e2e` memakai **puppeteer-core** dengan Chrome di `$CHROME_PATH`. Uji ini memeriksa: layar judul tanpa error konsol, tombol gaya, rantai 4 pukulan dengan reaksi berbeda, input buffer, cancel ringan → jurus, Tepis, tangkis biasa, Pamungkas sinematik, Panah Rasi 3 panah, dan satu ronde CPU vs CPU sampai selesai. Mode uji juga bisa dibuka manual: `?autotest=1&speed=4&rounds=1`.

### Struktur

```
src/core        mesin, loop 60 Hz, kamera, input (buffer), tabrakan, arena, gaya, fps/kualitas
src/combat      petarung, sistem serangan, proyektil, Pamungkas, CPU, data/*.json
src/characters  definisi Raka & Sekar, palet, rig placeholder, animator pose, pemuat model GLTF
src/ui          layar menu, HUD, kontrol sentuh, CSS
src/fx          cel-shading & garis tepi, partikel instanced, jejak senjata, efek, audio
assets/         disajikan apa adanya: models.config.json, models/, audio/
```

### Rilis

`.github/workflows/deploy.yml` membangun dan menerbitkan ke GitHub Pages setiap push ke `main`; base path Vite otomatis `/<nama-repo>/`. Di repositori, pastikan **Settings → Pages → Source = GitHub Actions**.

### Android (nanti)

Proyek sudah siap dibungkus **Capacitor**: bangun dengan `VITE_BASE=./ npm run build` lalu arahkan `webDir` ke `dist`. Bagian Android belum dikerjakan.

## Status

**Sudah jadi (Tahap 1 + poles Tahap 2):** 2 pendekar, 1 arena (Hutan Bambu Senja), seluruh sistem pertarungan, kontrol sentuh & keyboard, CPU 3 tingkat, mode Latihan & Tonton, layar judul/pilih/arena/hasil/jeda, cel-shading + garis tepi inverted hull, 3 gaya visual dari satu file konfigurasi, rasa pukulan, kamera halus anti-tembus, FPS & kualitas adaptif, audio prosedural, uji e2e, GitHub Pages.

**Belum:** Bara Geni & Nyi Kabut, arena Dermaga Malam, model 3D asli (masih placeholder karena `assets/` kosong), audio CC0, mode 2 pemain, pembungkus Android.
