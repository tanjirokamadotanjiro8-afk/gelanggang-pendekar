# CLAUDE.md — Aturan Proyek "Gelanggang Pendekar"

File ini WAJIB dibaca dan dipatuhi di setiap sesi kerja pada repositori ini.

## 0. Aturan kerja (berlaku setiap sesi)

1. **Semua desain harus orisinal.** Karakter, nama, jurus, perguruan, dunia (Nusa Candra), desain visual, musik, dan efek adalah ciptaan baru. Dilarang meniru karakter, logo, simbol, istilah khas, pose khas, palet ikonik, atau gaya khas waralaba anime/game mana pun. **Nama, jurus, dan desain karakter tidak boleh diambil dari komik, film, sinetron, game, atau novel silat yang sudah ada** (rincian §1).
2. **Nilai gaya visual hanya diubah lewat `src/config/gaya.json`.** Ketebalan dan warna garis tepi, gradien toon, warna/kekuatan/arah cahaya utama, cahaya sekitar, cahaya pinggir (rim light), saturasi, warna langit, bintang, dan kabut tidak boleh ditulis langsung di kode. Kode (`src/core/style.js`, `src/fx/toon.js`, `src/core/arena.js`) hanya membaca dan menerapkan nilai dari file itu.
3. **Nilai rasa pukulan hanya diubah lewat `src/combat/data/rasa-pukulan.json`.** Hit-stop, getaran & sentakan kamera, kecepatan serangan, input buffer, reaksi per kelas, ancang-ancang, jejak, percikan, cincin kejut, dan gerak lambat tidak boleh ditulis langsung di kode; kode (`src/combat/tuning.js` dan pemakainya) hanya membaca file itu. Panel Setel di game hanya mengubah nilai sementara di perangkat. Bila pengguna menempelkan teks dari tombol **Salin Nilai** ("Nilai Panel Setel — … JSON rasa-pukulan: {…}"), tulis nilai di baris JSON itu ke `rasa-pukulan.json` sebagai bawaan baru; baris `JSON senjata: {…}` (bila ada) ditulis ke entri senjata yang sama di `src/combat/data/weapons.json` (lihat §7).
4. **Satu topik per sesi.** Kerjakan hanya topik yang diminta pada sesi itu (mis. "gaya visual" berarti jangan mengubah gameplay, data serangan, kontrol, atau CPU). Temuan di luar topik dicatat di laporan, tidak dikerjakan.
5. **Setiap akhir sesi, sebutkan apa yang harus dicek di HP**: daftar singkat hal yang perlu dilihat/dirasakan langsung di HP Android (layar mendatar), beserta tautan GitHub Pages.
6. Commit per bagian; perbarui README bila perilaku atau cara pakai berubah.

## 1. Orisinalitas — rincian

- Istilah permainan memakai bahasa Indonesia sendiri: *Tenaga* (bar energi), *Jurus* (teknik 1 bar), *Pamungkas* (teknik 3 bar), *Tepis* (tangkis tepat waktu), *Perguruan* (aliran).
- Audio prosedural dibuat sendiri dengan Web Audio API. Berkas audio dari luar hanya boleh jika berlisensi **CC0**, diletakkan di `assets/audio/`, dan sumbernya dicatat di `assets/audio/CREDITS.md`.
- Model 3D dari luar hanya boleh jika berlisensi CC0 (mis. Quaternius), diwarnai ulang sesuai palet di bawah, dan sumbernya dicatat di `CREDITS.md`. Aturan rig & tulang: §6.
- **Nama, jurus, dan desain karakter tidak boleh diambil dari komik, film, sinetron, game, atau novel silat yang sudah ada.** Sebelum menambah karakter, jurus, atau Pamungkas, periksa namanya (cari di web); bila sama dengan tokoh, jurus, atau judul karya yang sudah ada, ganti namanya dan catat di laporan. Kata umum bahasa Indonesia/daerah (mis. *bara*, *kabut*, *tapak*) boleh dipakai selama gabungannya bukan nama tokoh/jurus yang sudah dikenal. Desain (siluet, pakaian, palet, senjata, gerak khas) juga tidak boleh menyalin tokoh dari karya mana pun.
- Jangan menambah karakter, arena, atau senjata baru kecuali sesi itu memang bertopik demikian.

## 2. Palet warna karakter

Nilai heks adalah sumber kebenaran; kode membaca palet dari `src/combat/data/characters.json` → `palet` (lewat `src/characters/palette.js`), yang harus selalu sama dengan tabel ini.

| Karakter | Utama | Kedua | Aksen | Kulit | Rambut | Senjata | Cahaya ilmu |
|---|---|---|---|---|---|---|---|
| Raka Wisesa (cokelat-hijau, ilmu batu) | `#8B5A2B` cokelat bambu tua | `#4F7942` hijau lumut | `#9C9A8E` abu batu | `#C68B59` | `#3A2616` | `#C9B26B` bambu kering | `#E0A040` amber |
| Sekar Lintang (biru-perak, cahaya bintang) | `#1F4E9C` biru malam | `#C8D0DA` perak | `#EAF2FF` putih bintang | `#E0AC80` | `#1C2340` | `#8FB3E0` perak kebiruan | `#9FD8FF` biru muda |
| Bara Geni (merah tua-hitam, api) | `#7A1414` merah tua | `#1A1A1A` hitam arang | `#FF6A1A` jingga bara | `#B8774A` | `#2A1010` | `#3A3A3A` rantai besi | `#FF8A2A` jingga api |
| Nyi Kabut (abu-ungu, kabut) | `#8A8A92` abu kabut | `#6B4F8C` ungu | `#D7CCE8` lila pucat | `#D9B391` | `#E8E4EE` putih uban | `#A9A9B8` selendang besi | `#C9B8F0` lila |
| Damar Seta (hitam-krem, angin) | `#262A33` hitam pangsi | `#7A5230` cokelat iket & sabuk | `#E6D3A3` krem baju | `#C99368` | `#1E1A18` | `#7E868E` bilah kerambit | `#A8E6C8` hijau angin |
| Ratri Kencana (hijau tua-emas, tenaga dalam) | `#2F5A3C` hijau kebaya | `#8A6A3A` cokelat jarik | `#D9B45B` emas | `#BF8A60` | `#211A16` | `#E6DCC3` balutan kain | `#FFE6A0` kuning tenaga |

Aturan tambahan:
- Bila kedua pemain memilih karakter yang sama, pemain 2 memakai varian palet yang digelapkan 25% (warna utama & kedua) — tetap turunan dari palet ini.
- Hitam murni `#000000` tidak dipakai untuk warna permukaan; hitam hanya untuk garis tepi.
- Warna cahaya ilmu dipakai untuk jejak senjata bawaan (`warnaJejak: "ilmu"` di `weapons.json`), partikel jurus, panah cahaya, bara, kabut, jejak angin, gelombang tenaga dalam, retakan Tapak Gunung, dan kilau Pamungkas karakter itu. Kolom **Senjata** = warna senjata bawaan (tongkat, busur, rantai berbandul, selendang besi, balutan kain Tangan Kosong; slot palet `senjata`, heks yang sama ditulis di `model.warna` senjata itu di `weapons.json`); senjata Nusantara (keris, kujang, golok, kerambit, mandau, rencong, badik, celurit, tombak, sumpit) memakai warna logam/kayu/tanduk di parameter `model` dan `warnaJejak` di `weapons.json` — bila senjata Nusantara menjadi senjata bawaan (kerambit Damar), slot `senjata` = warna bilahnya di `model.warna`.
- Kabut Pekat (Pamungkas Nyi Kabut) mewarnai kabut arena dengan warna aksen palet (digelapkan), bukan warna baru.
- Lingkungan (Hutan Bambu Senja) memakai hijau bambu `#6E9F3A`/`#4E7A2A`, tanah `#B98B57`, dan langit senja jingga-ungu; jangan memakai warna yang sama persis dengan warna utama karakter agar petarung tetap menonjol.

## 3. Gaya visual

- Sumber nilai: **`src/config/gaya.json`** (lihat §0 butir 2). Berisi 3 gaya; `default` = gaya bawaan, `selectorEnabled` = tombol pemilih "Gaya 1/2/3" dan `?gaya=N` aktif atau tidak.
- Gaya dapat dipilih lewat tombol **Gaya 1/2/3** di pojok kanan atas, tombol V, atau parameter URL `?gaya=1|2|3` (pilihan tersimpan di perangkat).
- Teknik tetap (bukan nilai gaya): `MeshToonMaterial` dengan `gradientMap` `NearestFilter` (2 atau 3 tingkat sesuai jumlah angka `toon`), garis tepi inverted hull (salinan mesh `BackSide` didorong sepanjang normal yang dihaluskan; lingkungan memakai pengali 1,6×), bayangan cakram (blob) di bawah petarung.
- Cahaya pinggir (rim) hanya mengenai petarung, tidak mengenai lingkungan.
- Proyektil dan partikel tidak diberi garis tepi.
- Saat Pamungkas: latar menggelap lewat kabut dan peredupan langit; petarung tetap terang (material petarung `fog: false`). Kabut Pekat memakai cara yang sama dengan warna kabut dari palet karakter (`arena.setDarken(v, { warna, dekat, jauh, redup, langit })`), langit ikut tertutup warna kabut.
- Pendekar yang larut dalam kabut (Langkah Kabut, Kabut Pekat) disembunyikan seluruhnya (badan, senjata, bayangan cakram); kemunculannya ditandai kepulan kabut, bukan transparansi material.
- **Belum ada gaya yang dikunci.** Bila pengguna menulis "Kunci gaya N": jadikan gaya N `default`, set `selectorEnabled: false` / hapus tombol pemilih, dan tulis nilai gaya N di bagian ini sebagai aturan tetap.

## 4. Kinerja (HP Android kelas menengah)

- Target 60 fps. Pixel ratio maksimal 1,5.
- Bila fps turun: kurangi efek dulu (partikel → jejak → daun → pixel ratio). **Jangan** mengorbankan respons kontrol: logika selalu berjalan dengan langkah tetap 60 Hz dan input buffer (bawaan 6 frame, `bufferFrame` di `rasa-pukulan.json`).
- Hit-stop dan gerak lambat dihitung dalam waktu nyata (ms) di `Game.frame()`, bukan dengan melewatkan langkah logika.
- Partikel memakai instancing; tidak ada mesin fisika berat.

## 5. Struktur kode

- `src/core` mesin, kamera, input, arena, render. `src/combat` petarung, data serangan (JSON), senjata (`weapons.js`), CPU, adegan Pamungkas (`ultimate.js`). `src/characters` roster (`roster.js`), palet, rig, pemuat model, pakaian prosedural & skala tulang (`pakaian.js`), model senjata prosedural (`weaponModels.js`, termasuk senjata lentur `ChainFlex`), pose kelas senjata untuk placeholder (`weaponPoses.js`). `src/ui` layar (termasuk Pilih Senjata + `weaponPreview.js`, tampilan roster `rosterView.js`) & HUD. `src/fx` toon, partikel, jejak, efek, audio.
- **Roster: semua data karakter di `src/combat/data/characters.json`** — nama, perguruan, latar singkat, jenis (`pendekar` / `makhluk`), model dasar Quaternius (`modelDasar`: badan pria/wanita, proporsi superhero/biasa/remaja, rambut), skala tulang (tinggi, bahu, lengan, kaki, kepala, badan), palet (§2), warna wilayah badan, potongan pakaian, kuda-kuda, statistik (nyawa, jalan, lari, lompat, berat, tempo serangan, hurtbox), senjata bawaan, ilmu (jarak jauh), jurus, Pamungkas, profil CPU, dan pose placeholder. Kode hanya membaca file itu; karakter baru = entri baru (+ klip di `assets/models.config.json` → `characters`).
- Data serangan diseimbangkan di `src/combat/data/*.json`, bukan di kode: serangan ringan & berat di `weapons.json` (per kelas senjata), jurus / jarak jauh / Pamungkas di `characters.json`. Setiap serangan punya `kelas` (`ringan` / `berat` / `pamungkas`); rasa pukulan per kelas ada di `src/combat/data/rasa-pukulan.json` (dibaca lewat `src/combat/tuning.js`, penggeser di `src/ui/tunePanel.js`).
- **Mode uji `?roster=siluet`** (dan `?roster=warna`): semua karakter berjajar, siluet hitam atau berwarna. Setiap karakter harus bisa dikenali dari siluetnya saja (badan, proporsi, kuda-kuda, pakaian, rambut, senjata bawaan); `npm run test:e2e` memeriksa bahwa siluet tiap pasangan karakter cukup berbeda.
- **Keseimbangan pendekar**: `npm run imbang` (CPU vs CPU tiap pasangan pendekar, kedua sisi, senjata bawaan, CPU sulit & sedang). Rata-rata menang tiap pendekar dijaga di kisaran 40–60%; bila statistik, jurus, atau Pamungkas pendekar berubah, jalankan lagi dan laporkan tabelnya (README → Statistik & keseimbangan pendekar).
- Nilai gaya visual di `src/config/gaya.json`, bukan di kode.
- Penggantian model & peta klip cukup lewat `assets/models.config.json`; berkas `.glb` dibuat ulang dengan `npm run model` (lihat §6).
- Commit per bagian/poin; perbarui README bila perilaku berubah.

## 6. Model karakter, rig, dan tulang

- **Semua model karakter WAJIB memakai rig yang sama**: rig humanoid Quaternius *Universal* (Universal Base Characters + Universal Animation Library 1 & 2), 65 tulang dengan nama persis: `root`, `pelvis`, `spine_01`–`spine_03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, jari (`thumb|index|middle|ring|pinky_01..04_l/r`), `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`, `ball_leaf_l/r`. Model menghadap +Z, tinggi ±1,8 m, skala 1. Animasi dipakai langsung per nama tulang tanpa *retarget*; model dengan rig lain tidak boleh dipakai (konversikan dulu ke rig ini).
- Animasi hanya membawa rotasi tulang + translasi `pelvis` (proporsi tiap badan tetap). Tinggi panggul dikalibrasi otomatis per badan agar kaki menapak.
- Tulang yang dipakai kode (nama juga tercatat di `tulang` pada `assets/models.config.json`):

| Kegunaan | Tulang |
|---|---|
| Senjata tangan kanan (tongkat bambu, rantai berbandul, selendang besi, keris, kujang, golok, mandau, rencong, badik, celurit, tombak, sumpit) | `hand_r` — `tulang` + `pegangan` di `weapons.json`: posisi `[-0.025, 0.085, 0]`, rotasi `[-π/2, 0, 0]`: bilah ke +Z lokal (sisi ibu jari, arah bilah klip pedang) |
| Senjata pegangan terbalik (kerambit) | `hand_r` — posisi `[-0.025, 0.085, 0]`, rotasi `[-π/2, 0, π]`: bilah ke −Z lokal (sisi kelingking), mata tetap ke arah buku jari; cincin di sisi ibu jari |
| Senjata tangan kiri (busur) | `hand_l` — posisi `[0.025, 0.085, 0]`, rotasi `[0, 0, π]`: lengan busur sepanjang Z lokal, tali ke arah siku |
| Senjata dua tangan (Tangan Kosong: balutan kain) | `hand_r` (`tulang` + `pegangan`) dan `hand_l` (`kiri` di `weapons.json`), posisi `[0, 0, 0]`, rotasi `[0, 0, π]`; balutan diskalakan menurut ukuran tangan badan dasar. Penanda `weaponBase`/`weaponTip` di tangan kanan, `weaponBaseKiri`/`weaponTipKiri` di tangan kiri: serangan bertanda `tangan: "kiri"` (Tumbuk Kiri) dikalibrasi, diberi jejak, dan berkilau dari tangan kiri |
| Hitbox pukulan senjata | kapsul `weaponBase` (pangkal bilah) → `weaponTip` (ujung), anak model senjata di `hand_r` / `hand_l`; titik 60% dibatasi `batasGeser` |
| Arah bilah oleh kode (`arahBilah`, mis. tusukan keris dari klip pukulan) | tulang tangan senjata (`hand_r`) diputar setelah mixer |
| Sumpit di mulut (`mulut` di spesifikasi klip kelas `tiup`) | IK dua tulang setelah mixer: `upperarm_r` + `lowerarm_r` membawa `hand_r` ke depan mulut (`Head` + arah hadap), pangkal tabung di mulut, tabung lurus ke depan; `upperarm_l` + `lowerarm_l` menopang tabung |
| Hitbox & jejak tendangan | `ball_leaf_r` (ujung kaki kanan) dan `calf_r`; kaki diangkat kode lewat `thigh_r` + `calf_r` |
| Lemparan / panah / gelombang ilmu | `lemparDari` per karakter di config: `hand_r` (Raka, Damar), `hand_l` (Sekar, Bara, Nyi Kabut, Ratri); anak sumpit lepas dari mulut tabung (`depan` m di depan badan, setinggi `height`) |
| Skala tulang (`skalaTulang` × `proporsi`) | seluruh model (tinggi), `spine_02` (badan; `neck_01` dikembalikan), `clavicle_l/r` (bahu), `upperarm_l/r` (lengan), `Head` (kepala), `thigh_l/r` (kaki); senjata diberi skala balik |
| Kuda-kuda (`kudaKuda`, setelah mixer) | `pelvis` (turun), `thigh_l/r` + `calf_l/r` (IK kaki melebar, telapak tetap), `spine_01` (condong), `spine_02/03` (bungkuk), `neck_01` + `Head` (tetap menatap lawan) |
| Pakaian prosedural (`pakaian.js`, daftar `pakaian` di `characters.json`) | SkinnedMesh pada kerangka badan yang sama, diukur dari bentuk badan: kain jarik / sarung / celana pangsi = `pelvis`–`thigh`–`calf`; kebaya = bagian bawah kebaya (peplum, terbuka di depan) berbobot `pelvis`/`spine_01`/`thigh_l/r` + list tepi & dada (badan & lengan kebaya diwarnai lewat `warnaBadan`); rompi menyalin bobot kulit badan; sabuk = `pelvis`/`spine_01`; selendang = bahu (`clavicle`) → pinggang; gelang = `lowerarm_l/r`; iket, blangkon, sanggul, kuncir, rambut kasar, bintang = `Head`; kepang = ruas atas `Head`, ruas bawah `spine_03` (menjuntai di punggung); liontin = `spine_03`; pelindung & kubah bahu = `upperarm_l/r` |
| Tinggi panggul | `pelvis`; kaki menapak diukur dari `ball_l/r` |

- **Hitbox mengikuti tulang**: serangan senjata = kapsul `weaponBase` → `weaponTip` pada frame aktif (awal–tengah–akhir), digeser utuh bila titik 60% bilah lebih dari `hitbox.batasGeser` (0,35 m) dari `hitbox.offset` di data serangan; tendangan = bola di ujung kaki; jari-jari tetap dari data. Serangan area (offset depan < 0,3 m, mis. Perisai Cadas) tetap memakai data. Serangan proyektil senjata (anak sumpit) tidak punya kapsul; kenanya dihitung proyektil (bila lawan sudah di dalam jarak mulut tabung: kena langsung).
- **Jurus, jarak jauh, dan Pamungkas (ilmu karakter) tidak dikalibrasi dari tulang**: hitbox dari data `characters.json` (`sapuan` = kapsul yang berputar di depan badan; `teleport` = bola di depan badan setelah muncul; `luncur` = bola di depan badan selama meluncur; `dorong` = kapsul gelombang yang memanjang dari `dari` ke `jari` m di depan badan), agar sama dengan senjata apa pun.
- **Senjata lentur** (rantai berbandul, selendang besi): penanda `weaponBase`/`weaponTip` tetap kaku (hitbox dari pose kaku); rantai/lempeng selendang disimulasikan hanya untuk tampilan (`ChainFlex` di `weaponModels.js`: menjuntai, diarahkan ke ujung kapsul hitbox saat menyerang, berputar saat Pamungkas); jejak senjata memakai titik simulasi.
- **Klip serangan per kelas senjata** di `kelasSenjata` (`assets/models.config.json`): diam, tangkis, menang, serangan ringan & berat; klip karakter dipakai untuk keadaan lain, jurus, jarak jauh, Pamungkas. Bila tidak ada klip yang cocok, gerak disesuaikan lewat rotasi tulang di kode (`tendang`, `arahBilah`) dan klip yang kurang dicatat di laporan. Satu serangan boleh memakai **dua klip** (`{ ancang, pukul, ganti }`: klip ancang sampai `ganti` frame sebelum frame aktif, lalu klip pukul — mis. Tapak Dorong); Pamungkas memakai `{ ancang, pukul, penutup }` yang dipilih adegan.
- **Warna model** berasal dari palet §2 lewat *wilayah tubuh* (`warna` di config); tekstur kulit/pakaian asli tidak dipakai (hanya tekstur mata). Material tetap toon + garis tepi dari `gaya.json`.
- **Sumber mentah** di `sumber-aset/` (tidak di-commit): unduh dengan `bash scripts/unduh-quaternius.sh`, lalu `npm run model` (gltf-transform + meshopt) menulis `assets/characters/*.glb` dan `assets/animations/*.glb`. Klip yang disimpan = semua klip yang dirujuk config. Sumber aset dicatat di `CREDITS.md`.
- Karakter placeholder prosedural harus tetap berfungsi sebagai cadangan bila berkas model tidak ada (senjata dipasang di tangan placeholder lewat `peganganPlaceholder`).

## 7. Senjata Nusantara

- **Senjata hanya menentukan serangan ringan dan berat** (jangkauan, kecepatan, kerusakan, kombo, properti khusus). Serangan ringan/berat boleh berupa proyektil senjata (`type: "projectile"`, mis. anak sumpit); itu tetap serangan senjata, bukan jurus. Jurus, serangan jarak jauh, dan Pamungkas tetap milik karakter. Bila jurus bergantung pada senjata bawaan, wujudnya dibuat ilmu agar masuk akal dengan senjata apa pun (mis. Panah Rasi Sekar = panah cahaya dari tangan).
- Senjata bawaan karakter (Tongkat Bambu Raka, Busur Perak Sekar, Rantai Berbandul Bara, Selendang Besi Nyi Kabut, Kerambit Damar Seta, Tangan Kosong Ratri Kencana) ada di daftar yang sama dengan senjata lain; pasangan karakter → senjata ditulis di `characters.json` → `senjataBawaan`. Senjata bawaan rekaan (`asal: "Rekaan"`) harus disebut rekaan di teks info, dengan bentuk dasar yang lazim di Nusantara (rantai, selendang) dan tanpa mengaku sebagai senjata tradisional tertentu.
- **Tangan Kosong** (kelas `tanganKosong`: pukulan dan tendangan, cepat, jangkauan pendek) **bukan senjata tradisional**: teks infonya menyebut bertarung tanpa senjata seperti jurus tangan kosong pencak silat, dan balutan kain di kedua tangan hanya tampilan permainan. Jangkauannya = pergelangan sampai depan kepalan; tendangan memakai bola di ujung kaki.
- **Sumber nilai: `src/combat/data/weapons.json`** — per senjata: `id`, `nama`, `asal`, `info`, `kelas`, `jangkauan`, `kecepatan`, `kerusakan`, `khusus`, `model` (parameter bentuk & warna), `tulang`, `pegangan`, `peganganPlaceholder`, `warnaJejak`, `bunyi`; per kelas: data serangan ringan & berat. Kode (`src/combat/weapons.js` dan pemakainya) hanya membaca file itu; Panel Setel hanya mengubah nilai sementara di perangkat.
- **Model senjata dibuat lewat kode** (`src/characters/weaponModels.js`: Shape, ExtrudeGeometry, LatheGeometry, sapuan tabung sepanjang kurva untuk gagang melengkung; mata rantai & lempeng selendang memakai instancing), paling banyak ±1.500 segitiga per senjata, material toon + garis tepi sesuai §3. Panjang kapsul hitbox = panjang bilah (dari `model.pangkal` sampai ujung; bilah melengkung seperti kerambit dan celurit: tali busur lengkungannya; tombak: mata tombak saja).
- **Keseimbangan**: tidak boleh ada senjata yang unggul di semua statistik (3 bar Pilih Senjata: jangkauan, kecepatan, kekuatan dari `weaponStats`); setiap senjata harus kalah dari senjata lain setidaknya di satu bar. Diperiksa oleh `npm run test:e2e`, yang juga mencetak tabel statistik.
- **Aturan budaya** (wajib):
  - Bentuk senjata mengikuti bentuk tradisional aslinya.
  - Teks info harus akurat dan netral; jangan mengarang sejarah atau unsur mistis.
  - Jangan menyalin lambang atau logo resmi daerah.
  - Tampilkan senjata tradisional dengan hormat.
