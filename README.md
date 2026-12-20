# Gelanggang Pendekar

Game pertarungan pendekar 3D **orisinal** untuk browser HP Android (layar mendatar), dibuat dengan **Three.js + Vite**.
Duel 1 lawan 1 di arena bebas gerak dengan kamera yang mengunci kedua petarung, grafis cel-shading bergaya konsol 2000-an.

> Dunia: **Nusa Candra**, kepulauan tempat pendekar dari empat perguruan beradu ilmu.
> Semua karakter, nama, jurus, desain, musik, dan efek adalah ciptaan baru. Aturan gaya ada di [`CLAUDE.md`](CLAUDE.md).

**Main langsung:** https://tanjirokamadotanjiro8-afk.github.io/gelanggang-pendekar/ (diterbitkan otomatis oleh GitHub Actions setiap push ke `main`).

---

## Cara main

| Mode | Isi |
|---|---|
| **Lawan CPU** | Pilih pendekar, lawan CPU (Mudah / Sedang / Sulit), arena. Menang 2 ronde, 99 detik per ronde. |
| **Latihan** | Lawan diam, angka kerusakan tampil di layar, nyawa lawan pulih sendiri, Tenaga Anda terisi bila diam. |
| **Tonton CPU vs CPU** | Dua CPU bertarung — untuk melihat jurus dan menguji. |

### Sistem pertarungan
- **Serangan ringan** berantai 4 pukulan (tekan beruntun); setiap pukulan ringan membuat lawan **terhuyung**.
- **Serangan berat**: ancang-ancang terlihat (pose ditahan sesaat, senjata berkilau), lawan **terpental**. **Pamungkas** membuat lawan **terlempar**, jatuh, lalu **bangun**.
- **Cancel**: bila serangan ringan **kena**, langsung tekan **Jurus** (atau Berat) untuk memotong sisa gerakannya.
- **Input buffer 6 frame**: tombol yang ditekan sedikit lebih awal tetap tercatat (jumlah frame bisa diubah di Panel Setel).
- **Tangkis** (tahan): mengurangi kerusakan menjadi 10%. **Tepis**: tekan Tangkis tepat sebelum kena (±8 frame) → penyerang terhuyung sesaat. Menekan Tangkis berulang-ulang tidak bisa menepis.
- **Bar Tenaga** (3 bar) terisi saat menyerang dan saat terkena. **Jurus** memakai 1 bar, **Pamungkas** 3 bar (adegan sinematik ±4 detik, latar menggelap).
- **Serangan jarak jauh** gratis (dengan jeda): tekan Jurus sambil bergerak **menjauh**, atau tekan Jurus saat Tenaga kurang dari 1 bar.

### Rasa pukulan

Semua nilai bawaan ada di **`src/combat/data/rasa-pukulan.json`**. Setiap serangan punya **kelas** (`ringan` / `berat` / `pamungkas`) di data karakter, dan kelas itulah yang menentukan rasanya:

| | Ringan (Serang ×4, tendangan jatuh, serangan jarak jauh) | Berat (Berat, Panah Rasi) | Pamungkas |
|---|---|---|---|
| Hit-stop (waktu nyata) | **50 ms** | **90 ms** | **150 ms** pada pukulan akhir (35 ms untuk pukulan di tengah adegan) |
| Ancang-ancang | – | pose ditahan 5 frame terakhir, bergetar, kilau di ujung senjata/kaki, bunyi tarikan | kilat layar + tenaga berkumpul ke tubuh ±0,4 dtk |
| Reaksi lawan | **terhuyung** (bergoyang, kembali siaga) | **terpental** (terangkat sedikit, terseret dengan debu) | **terlempar** berputar → rebah → **bangun** |
| Jejak senjata | redup, singkat | terang, bertahan 6 frame | – |
| Percikan & cincin kejut | percikan kecil searah pukulan | percikan 1,7×, cincin kejut | percikan 2,6×, cincin kejut besar |
| Kamera | getaran kecil | getaran sedang + sentakan searah pukulan + sentakan zoom | getaran kuat + sentakan besar |

- Tangkis: hit-stop 35 ms. Tepis: 130 ms.
- **Gerak lambat**: pukulan KO sebuah ronde → 0,55× selama 0,6 dtk; **pukulan penentu kemenangan** (juga KO lawan latihan) → 0,3× selama 1,3 dtk dengan kamera mendekat ke yang kalah.
- Hit-stop dihitung dalam milidetik waktu nyata, jadi 50/90/150 ms tetap tepat walau fps naik-turun. Selama hit-stop input buffer tidak berkurang.

### Panel Setel

Tombol kecil **Setel** di pojok kanan atas (keyboard: **T**) membuka panel penggeser untuk mencoba rasa pukulan langsung di HP:

| Penggeser | Bawaan | Rentang |
|---|---|---|
| Hit-stop ringan / berat / pamungkas | 50 / 90 / 150 ms | 0–150 / 0–200 / 0–300 ms |
| Kekuatan getaran (pengali semua getaran & sentakan kamera) | 1,00× | 0–2× |
| Kecepatan serangan (pengali frame awal/aktif/pulih semua serangan) | 1,00× | 0,6–1,6× |
| Buffer input | 6 frame | 0–12 frame |

- Perubahan langsung berlaku dan tersimpan **di perangkat itu saja**. **Bawaan** mengembalikan nilai dari file data.
- Selama panel terbuka, laga Lawan CPU / Latihan berhenti sementara; di mode Tonton laga tetap berjalan agar perubahan bisa langsung dilihat.
- **Salin Nilai** menyalin semua nilai sebagai teks (ringkasan + satu baris `JSON rasa-pukulan: {...}`). Bila HP menolak menyalin otomatis, teks tampil di bawah tombol — tekan lama lalu Salin. Tempel teks itu di sesi berikutnya agar nilainya ditulis ke `rasa-pukulan.json`.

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
| Panel Setel (rasa pukulan) | **Setel** | T |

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

## Model karakter (Quaternius, CC0)

Raka dan Sekar memakai model **Quaternius** (CC0, sumber di [CREDITS.md](CREDITS.md)) yang semuanya berbagi **satu rig humanoid** (65 tulang, nama tulang seperti `pelvis`, `spine_03`, `Head`, `hand_r`, `hand_l`, `thigh_r`, `calf_r`, `ball_r`):

| Berkas | Isi |
|---|---|
| `assets/characters/raka.glb` | badan pria + rambut *SimpleParted* (≈240 KB) |
| `assets/characters/sekar.glb` | badan wanita + rambut *Long* (≈280 KB) |
| `assets/animations/ual1.glb`, `ual2.glb` | 23 klip terpilih dari Universal Animation Library 1 & 2 (≈220 + 245 KB) |

- **Warna:** tekstur kulit/pakaian dalam asli dibuang. Setiap verteks diberi *wilayah tubuh* (kepala, badan, lengan, gelang, sabuk, rok, paha, betis, kaki, kerah, rambut, …) dan diwarnai dari palet karakter (`CLAUDE.md` §2) — cel-shading + garis tepi seperti gaya di `gaya.json`. Pemain 2 pada laga cermin memakai palet gelap.
- **Senjata buatan kode** dipasang di tulang tangan: tongkat bambu Raka di `hand_r`, busur Sekar di `hand_l`. Hiasan kecil (sanggul, liontin amber, pelindung bahu, bintang perak) juga dari kode.
- **Hitbox** serangan jarak dekat mengikuti titik senjata (atau ujung kaki untuk tendangan) pada frame aktif, dibatasi 0,35 m dari offset di data serangan; jari-jari tetap dari data.
- **Transisi halus**: perpindahan klip memakai *crossfade* (0,04–0,3 dtk per jenis, `transisi` di config). Serangan disinkronkan dengan data frame: pose benturan klip tepat di frame aktif pertama.
- **Cadangan:** bila berkas model/animasi tidak ada atau gagal dimuat, game otomatis memakai karakter placeholder prosedural.

### Peta klip → keadaan game

| Keadaan | Raka | Sekar |
|---|---|---|
| diam | Sword_Idle | Sword_Idle (dicerminkan: busur di depan) |
| jalan / lari | Walk_Loop / Sprint_Loop (kecepatan menyesuaikan, mundur = diputar balik) | sama |
| lompat / mendarat | NinjaJump_Idle_Loop / Jump_Land | sama |
| serangan ringan 1–4 | Sword_Regular_A, Sword_Regular_B, Sword_Regular_C, Sword_Attack | Sword_Regular_A ⇄, **tendangan** (Sword_Idle ⇄ + kaki diangkat kode), Melee_Hook ⇄, Sword_Regular_C ⇄ |
| serangan berat | Sword_Dash (ancang-ancang ditahan) | Sword_Dash ⇄ + **tendangan** kode |
| serangan udara | Sword_Attack | NinjaJump_Idle_Loop + **tendangan** kode |
| jurus / jarak jauh | Shield_OneShot / OverhandThrow | Spell_Simple_Shoot (lengan busur ke depan) |
| pamungkas | Sword_Attack (angkat → hantam) | Spell_Simple_Enter → Spell_Simple_Shoot |
| tangkis / tangkis terkena | Sword_Block | Sword_Block ⇄ |
| kena (terhuyung) | Hit_Chest / Hit_Head bergantian | sama |
| terpental / ditepis | Idle_Shield_Break | sama |
| terlempar → rebah | Hit_Knockback | sama |
| bangun | LayToIdle | sama |
| menang | Idle_Torch_Loop (tongkat diangkat) | Idle_Torch_Loop ⇄ (busur diangkat) |
| kalah (waktu habis) | Fixing_Kneeling (berlutut) | sama |

⇄ = klip dicerminkan kiri↔kanan karena Sekar memegang busur di tangan kiri.

**Klip yang tidak ada di pustaka** (memakai klip terdekat): tendangan (Tendang Lintang, Tendangan Komet, Tendang Meteor — kaki diangkat oleh kode di atas klip dasar), memanah/menarik tali busur (diganti Spell_Simple), kombo khusus tongkat (memakai klip pedang satu tangan), dan pose kalah khusus (diganti berlutut).

### Mengubah peta klip atau model

Semua diatur di `assets/models.config.json`: `klip` (nama klip + segmen waktu `mulai`/`dampak`/`akhir`, `cermin`, `tendang`), `warna` (wilayah tubuh → slot palet), `senjata` (tulang & soket), `hiasan`, `transisi`, `hitbox`.
Bila memakai klip baru, buat ulang berkas terkompresi:

```bash
bash scripts/unduh-quaternius.sh   # sekali: sumber aset ke sumber-aset/ (tidak di-commit)
npm run model                      # gltf-transform: pilih klip, buang jejak skala, meshopt → assets/characters & assets/animations
```

Model baru **wajib memakai rig yang sama** (lihat `CLAUDE.md` §6).

## Audio

Semua bunyi dan musik bernuansa gamelan (saron, bonang, kempul, gong, kendang; laras 5 nada) dibuat **prosedural** dengan Web Audio API, dengan variasi pitch acak pada pukulan dan langkah.
Bila ingin memakai berkas **CC0**, letakkan di `assets/audio/`, daftarkan di `assets/models.config.json` → `sounds` (`hitLight`, `hitHeavy`, `block`, `step`, `whoosh`), dan catat sumbernya di `assets/audio/CREDITS.md`. Saat ini folder itu kosong.

## Menyeimbangkan serangan

Semua data serangan ada di JSON, tidak perlu menyentuh kode:
- `src/combat/data/raka.json`, `src/combat/data/sekar.json` — kerusakan, frame awal/aktif/pulih, hitbox (`offset` [kanan, atas, depan] + `radius`), **kelas** (`ringan` / `berat` / `pamungkas`), `antisipasi`, dorongan, lama terhuyung, Tenaga, cancel.
- `src/combat/data/common.json` — Tenaga, jendela Tepis, skala kombo, gravitasi, lama ronde.
- `src/combat/data/rasa-pukulan.json` — rasa pukulan per kelas: hit-stop, getaran & sentakan kamera, kecepatan serangan, input buffer, reaksi, ancang-ancang, jejak, percikan, cincin kejut, gerak lambat (lihat [Rasa pukulan](#rasa-pukulan)).

## Pengembangan

```bash
npm install
npm run dev          # server pengembangan (buka alamat jaringan di HP untuk uji langsung)
npm run build        # hasil di dist/
npm run test:e2e     # uji Chrome: termuat tanpa error, mekanik inti, satu ronde CPU vs CPU
```

`npm run test:e2e` memakai **puppeteer-core** dengan Chrome di `$CHROME_PATH`. Uji ini memeriksa: layar judul tanpa error konsol, tombol gaya, model Quaternius termuat (klip lengkap, senjata di `hand_r`/`hand_l`, hitbox dari tulang) dan cadangan placeholder bila berkas .glb tidak ada, rantai 4 pukulan (terhuyung, hit-stop 50 ms), serangan berat (ancang-ancang, 90 ms, terpental), input buffer (dan penggeser buffer 0/6 frame), penggeser kecepatan serangan, cancel ringan → jurus, Tepis, tangkis biasa, Pamungkas sinematik (150 ms, terlempar → rebah → bangun), hit-stop nyata 50/90/150 ms ≈ 3/6/9 frame, gerak lambat pukulan penentu, Panel Setel (laga berhenti, Salin Nilai, Bawaan), Panah Rasi 3 panah, dan satu ronde CPU vs CPU sampai selesai. Mode uji juga bisa dibuka manual: `?autotest=1&speed=4&rounds=1`.

### Struktur

```
src/core        mesin, loop 60 Hz, kamera, input (buffer), tabrakan, arena, gaya, fps/kualitas
src/combat      petarung, sistem serangan, proyektil, Pamungkas, CPU, tuning.js (nilai rasa pukulan), data/*.json
src/characters  definisi Raka & Sekar, palet, rig placeholder, animator pose, pemuat model GLTF (klip, transisi, warna, senjata, hitbox)
src/ui          layar menu, HUD, kontrol sentuh, Panel Setel, CSS
src/fx          cel-shading & garis tepi, partikel instanced, jejak senjata, efek, audio
assets/         disajikan apa adanya: models.config.json, characters/*.glb, animations/*.glb, audio/
scripts/        uji e2e, siapkan-model.mjs (pipeline gltf-transform), unduh-quaternius.sh
sumber-aset/    sumber model mentah (tidak di-commit; diunduh ulang dengan skrip)
```

### Rilis

`.github/workflows/deploy.yml` membangun dan menerbitkan ke GitHub Pages setiap push ke `main`; base path Vite otomatis `/<nama-repo>/`. Di repositori, pastikan **Settings → Pages → Source = GitHub Actions**.

### Android (nanti)

Proyek sudah siap dibungkus **Capacitor**: bangun dengan `VITE_BASE=./ npm run build` lalu arahkan `webDir` ke `dist`. Bagian Android belum dikerjakan.

## Status

**Sudah jadi (Tahap 1 + poles Tahap 2):** 2 pendekar, 1 arena (Hutan Bambu Senja), seluruh sistem pertarungan, kontrol sentuh & keyboard, CPU 3 tingkat, mode Latihan & Tonton, layar judul/pilih/arena/hasil/jeda, cel-shading + garis tepi inverted hull, 3 gaya visual dari satu file konfigurasi, model Quaternius beranimasi (23 klip, warna dari palet, senjata di tulang tangan), rasa pukulan per kelas (hit-stop 50/90/150 ms, ancang-ancang, reaksi terhuyung/terpental/terlempar, gerak lambat) + Panel Setel, kamera halus anti-tembus, FPS & kualitas adaptif, audio prosedural, uji e2e, GitHub Pages.

**Belum:** Bara Geni & Nyi Kabut, arena Dermaga Malam, klip tendangan & memanah asli, audio CC0, mode 2 pemain, pembungkus Android.
