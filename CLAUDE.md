# CLAUDE.md — Aturan Proyek "Gelanggang Pendekar"

File ini WAJIB dibaca dan dipatuhi di setiap sesi kerja pada repositori ini.

## 0. Aturan kerja (berlaku setiap sesi)

1. **Semua desain harus orisinal.** Karakter, nama, jurus, perguruan, dunia (Nusa Candra), desain visual, musik, dan efek adalah ciptaan baru. Dilarang meniru karakter, logo, simbol, istilah khas, pose khas, palet ikonik, atau gaya khas waralaba anime/game mana pun.
2. **Nilai gaya visual hanya diubah lewat `src/config/gaya.json`.** Ketebalan dan warna garis tepi, gradien toon, warna/kekuatan/arah cahaya utama, cahaya sekitar, cahaya pinggir (rim light), saturasi, warna langit, bintang, dan kabut tidak boleh ditulis langsung di kode. Kode (`src/core/style.js`, `src/fx/toon.js`, `src/core/arena.js`) hanya membaca dan menerapkan nilai dari file itu.
3. **Nilai rasa pukulan hanya diubah lewat `src/combat/data/rasa-pukulan.json`.** Hit-stop, getaran & sentakan kamera, kecepatan serangan, input buffer, reaksi per kelas, ancang-ancang, jejak, percikan, cincin kejut, dan gerak lambat tidak boleh ditulis langsung di kode; kode (`src/combat/tuning.js` dan pemakainya) hanya membaca file itu. Panel Setel di game hanya mengubah nilai sementara di perangkat. Bila pengguna menempelkan teks dari tombol **Salin Nilai** ("Nilai Panel Setel — … JSON rasa-pukulan: {…}"), tulis nilai di baris JSON itu ke `rasa-pukulan.json` sebagai bawaan baru.
4. **Satu topik per sesi.** Kerjakan hanya topik yang diminta pada sesi itu (mis. "gaya visual" berarti jangan mengubah gameplay, data serangan, kontrol, atau CPU). Temuan di luar topik dicatat di laporan, tidak dikerjakan.
5. **Setiap akhir sesi, sebutkan apa yang harus dicek di HP**: daftar singkat hal yang perlu dilihat/dirasakan langsung di HP Android (layar mendatar), beserta tautan GitHub Pages.
6. Commit per bagian; perbarui README bila perilaku atau cara pakai berubah.

## 1. Orisinalitas — rincian

- Istilah permainan memakai bahasa Indonesia sendiri: *Tenaga* (bar energi), *Jurus* (teknik 1 bar), *Pamungkas* (teknik 3 bar), *Tepis* (tangkis tepat waktu), *Perguruan* (aliran).
- Audio prosedural dibuat sendiri dengan Web Audio API. Berkas audio dari luar hanya boleh jika berlisensi **CC0**, diletakkan di `assets/audio/`, dan sumbernya dicatat di `assets/audio/CREDITS.md`.
- Model 3D dari luar hanya boleh jika berlisensi CC0 (mis. Quaternius), diwarnai ulang sesuai palet di bawah, dan sumbernya dicatat di `CREDITS.md`. Aturan rig & tulang: §6.
- Jangan menambah karakter atau arena baru kecuali sesi itu memang bertopik demikian.

## 2. Palet warna karakter

Nilai heks adalah sumber kebenaran; kode membaca palet dari `src/characters/palette.js`, yang harus selalu sama dengan tabel ini.

| Karakter | Utama | Kedua | Aksen | Kulit | Rambut | Senjata | Cahaya ilmu |
|---|---|---|---|---|---|---|---|
| Raka Wisesa (cokelat-hijau, ilmu batu) | `#8B5A2B` cokelat bambu tua | `#4F7942` hijau lumut | `#9C9A8E` abu batu | `#C68B59` | `#3A2616` | `#C9B26B` bambu kering | `#E0A040` amber |
| Sekar Lintang (biru-perak, cahaya bintang) | `#1F4E9C` biru malam | `#C8D0DA` perak | `#EAF2FF` putih bintang | `#E0AC80` | `#1C2340` | `#8FB3E0` perak kebiruan | `#9FD8FF` biru muda |
| Bara Geni (nanti — merah tua-hitam, api) | `#7A1414` | `#1A1A1A` | `#FF6A1A` | `#B8774A` | `#2A1010` | `#3A3A3A` rantai besi | `#FF8A2A` |
| Nyi Kabut (nanti — abu-ungu, kabut) | `#8A8A92` | `#6B4F8C` | `#D7CCE8` | `#D9B391` | `#5A5068` | `#A9A9B8` selendang besi | `#C9B8F0` |

Aturan tambahan:
- Bila kedua pemain memilih karakter yang sama, pemain 2 memakai varian palet yang digelapkan 25% (warna utama & kedua) — tetap turunan dari palet ini.
- Hitam murni `#000000` tidak dipakai untuk warna permukaan; hitam hanya untuk garis tepi.
- Warna cahaya ilmu dipakai untuk jejak senjata, partikel jurus, dan kilau Pamungkas karakter itu.
- Lingkungan (Hutan Bambu Senja) memakai hijau bambu `#6E9F3A`/`#4E7A2A`, tanah `#B98B57`, dan langit senja jingga-ungu; jangan memakai warna yang sama persis dengan warna utama karakter agar petarung tetap menonjol.

## 3. Gaya visual

- Sumber nilai: **`src/config/gaya.json`** (lihat §0 butir 2). Berisi 3 gaya; `default` = gaya bawaan, `selectorEnabled` = tombol pemilih "Gaya 1/2/3" dan `?gaya=N` aktif atau tidak.
- Gaya dapat dipilih lewat tombol **Gaya 1/2/3** di pojok kanan atas, tombol V, atau parameter URL `?gaya=1|2|3` (pilihan tersimpan di perangkat).
- Teknik tetap (bukan nilai gaya): `MeshToonMaterial` dengan `gradientMap` `NearestFilter` (2 atau 3 tingkat sesuai jumlah angka `toon`), garis tepi inverted hull (salinan mesh `BackSide` didorong sepanjang normal yang dihaluskan; lingkungan memakai pengali 1,6×), bayangan cakram (blob) di bawah petarung.
- Cahaya pinggir (rim) hanya mengenai petarung, tidak mengenai lingkungan.
- Proyektil dan partikel tidak diberi garis tepi.
- Saat Pamungkas: latar menggelap lewat kabut dan peredupan langit; petarung tetap terang (material petarung `fog: false`).
- **Belum ada gaya yang dikunci.** Bila pengguna menulis "Kunci gaya N": jadikan gaya N `default`, set `selectorEnabled: false` / hapus tombol pemilih, dan tulis nilai gaya N di bagian ini sebagai aturan tetap.

## 4. Kinerja (HP Android kelas menengah)

- Target 60 fps. Pixel ratio maksimal 1,5.
- Bila fps turun: kurangi efek dulu (partikel → jejak → daun → pixel ratio). **Jangan** mengorbankan respons kontrol: logika selalu berjalan dengan langkah tetap 60 Hz dan input buffer (bawaan 6 frame, `bufferFrame` di `rasa-pukulan.json`).
- Hit-stop dan gerak lambat dihitung dalam waktu nyata (ms) di `Game.frame()`, bukan dengan melewatkan langkah logika.
- Partikel memakai instancing; tidak ada mesin fisika berat.

## 5. Struktur kode

- `src/core` mesin, kamera, input, arena, render. `src/combat` petarung, data serangan (JSON), CPU. `src/characters` definisi, palet, rig, pemuat model. `src/ui` layar & HUD. `src/fx` toon, partikel, jejak, audio.
- Data serangan diseimbangkan di `src/combat/data/*.json`, bukan di kode. Setiap serangan punya `kelas` (`ringan` / `berat` / `pamungkas`); rasa pukulan per kelas ada di `src/combat/data/rasa-pukulan.json` (dibaca lewat `src/combat/tuning.js`, penggeser di `src/ui/tunePanel.js`).
- Nilai gaya visual di `src/config/gaya.json`, bukan di kode.
- Penggantian model & peta klip cukup lewat `assets/models.config.json`; berkas `.glb` dibuat ulang dengan `npm run model` (lihat §6).
- Commit per bagian/poin; perbarui README bila perilaku berubah.

## 6. Model karakter, rig, dan tulang

- **Semua model karakter WAJIB memakai rig yang sama**: rig humanoid Quaternius *Universal* (Universal Base Characters + Universal Animation Library 1 & 2), 65 tulang dengan nama persis: `root`, `pelvis`, `spine_01`–`spine_03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, jari (`thumb|index|middle|ring|pinky_01..04_l/r`), `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`, `ball_leaf_l/r`. Model menghadap +Z, tinggi ±1,8 m, skala 1. Animasi dipakai langsung per nama tulang tanpa *retarget*; model dengan rig lain tidak boleh dipakai (konversikan dulu ke rig ini).
- Animasi hanya membawa rotasi tulang + translasi `pelvis` (proporsi tiap badan tetap). Tinggi panggul dikalibrasi otomatis per badan agar kaki menapak.
- Tulang yang dipakai kode (nama juga tercatat di `tulang` pada `assets/models.config.json`):

| Kegunaan | Tulang |
|---|---|
| Senjata Raka (tongkat bambu) | `hand_r` — soket posisi `[-0.025, 0.085, 0]`, rotasi `[-π/2, 0, 0]`: ujung panjang ke +Z lokal (sisi ibu jari, arah bilah klip pedang) |
| Senjata Sekar (busur) | `hand_l` — soket posisi `[0.025, 0.085, 0]`, rotasi `[0, 0, π]`: lengan busur sepanjang Z lokal, tali ke arah siku |
| Hitbox pukulan senjata | titik 60% dari `weaponBase` ke `weaponTip` (anak soket senjata di `hand_r` / `hand_l`) |
| Hitbox & jejak tendangan | `ball_leaf_r` (ujung kaki kanan) dan `calf_r`; kaki diangkat kode lewat `thigh_r` + `calf_r` |
| Lemparan / panah | `hand_r` (Raka), `hand_l` (Sekar) |
| Hiasan | `Head` (sanggul, bintang), `spine_03` (liontin), `upperarm_l/r` (pelindung bahu) |
| Tinggi panggul | `pelvis`; kaki menapak diukur dari `ball_l/r` |

- **Hitbox mengikuti tulang**: pusat hitbox serangan jarak dekat = titik di atas pada frame aktif (awal–tengah–akhir), dibatasi `hitbox.batasGeser` (0,35 m) dari `hitbox.offset` di data serangan; jari-jari tetap dari data. Serangan area (offset depan < 0,3 m, mis. Perisai Cadas) tetap memakai data.
- **Warna model** berasal dari palet §2 lewat *wilayah tubuh* (`warna` di config); tekstur kulit/pakaian asli tidak dipakai (hanya tekstur mata). Material tetap toon + garis tepi dari `gaya.json`.
- **Sumber mentah** di `sumber-aset/` (tidak di-commit): unduh dengan `bash scripts/unduh-quaternius.sh`, lalu `npm run model` (gltf-transform + meshopt) menulis `assets/characters/*.glb` dan `assets/animations/*.glb`. Klip yang disimpan = semua klip yang dirujuk config. Sumber aset dicatat di `CREDITS.md`.
- Karakter placeholder prosedural harus tetap berfungsi sebagai cadangan bila berkas model tidak ada.
