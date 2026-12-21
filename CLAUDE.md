# CLAUDE.md — Aturan Proyek "Gelanggang Pendekar"

File ini WAJIB dibaca dan dipatuhi di setiap sesi kerja pada repositori ini.

## 0. Aturan kerja (berlaku setiap sesi)

1. **Semua desain harus orisinal.** Karakter, nama, jurus, perguruan, dunia (Nusa Candra), desain visual, musik, dan efek adalah ciptaan baru. Dilarang meniru karakter, logo, simbol, istilah khas, pose khas, palet ikonik, atau gaya khas waralaba anime/game mana pun. **Nama, jurus, dan desain karakter tidak boleh diambil dari komik, film, sinetron, game, atau novel silat yang sudah ada** (rincian §1). Makhluk boleh berasal dari *jenis* makhluk cerita rakyat Jawa, tetapi desain visualnya tetap ciptaan sendiri dan mengikuti aturan budaya §8.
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
- Jangan menambah karakter, makhluk, arena, atau senjata baru kecuali sesi itu memang bertopik demikian.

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
| Buto Alas (makhluk; cokelat kehijauan, hutan) | `#5E4A32` kain kulit kayu | `#4A5A2A` hijau lumut | `#E8DFC0` gading taring & mata | `#6F7145` cokelat kehijauan | `#453C26` gimbal | `#7B5B3A` akar | `#C6D95B` hijau daun muda |
| Banaspati (makhluk; api pucat kebiruan) | `#8EA6F0` biru pucat | `#5C7FD6` biru api | `#F6FBFF` inti putih | `#CFE4FF` putih kebiruan | `#3E5FB8` biru ujung api | `#BFE0FF` lidah api | `#B4C8FF` cahaya biru pucat |

Aturan tambahan:
- Bila kedua pemain memilih karakter yang sama, pemain 2 memakai varian palet yang digelapkan 25% (warna utama & kedua) — tetap turunan dari palet ini.
- Hitam murni `#000000` tidak dipakai untuk warna permukaan; hitam hanya untuk garis tepi.
- Warna cahaya ilmu dipakai untuk jejak senjata bawaan (`warnaJejak: "ilmu"` di `weapons.json`), partikel jurus, panah cahaya, bara, kabut, jejak angin, gelombang tenaga dalam, retakan Tapak Gunung, dan kilau Pamungkas karakter itu. Kolom **Senjata** = warna senjata bawaan (tongkat, busur, rantai berbandul, selendang besi, balutan kain Tangan Kosong; slot palet `senjata`, heks yang sama ditulis di `model.warna` senjata itu di `weapons.json`); senjata Nusantara (keris, kujang, golok, kerambit, mandau, rencong, badik, celurit, tombak, sumpit) memakai warna logam/kayu/tanduk di parameter `model` dan `warnaJejak` di `weapons.json` — bila senjata Nusantara menjadi senjata bawaan (kerambit Damar), slot `senjata` = warna bilahnya di `model.warna`. Makhluk tidak bersenjata: slot `senjata` = warna bahan khasnya (Buto Alas: akar pada gelang dan ikat pinggang; Banaspati: lidah api).
- Kabut Pekat (Pamungkas Nyi Kabut) mewarnai kabut arena dengan warna aksen palet (digelapkan), bukan warna baru.
- Lingkungan (Hutan Bambu Senja) memakai hijau bambu `#6E9F3A`/`#4E7A2A`, tanah `#B98B57`, dan langit senja jingga-ungu; jangan memakai warna yang sama persis dengan warna utama karakter agar petarung tetap menonjol.

## 3. Gaya visual

- Sumber nilai: **`src/config/gaya.json`** (lihat §0 butir 2). Berisi 3 gaya; `default` = gaya bawaan, `selectorEnabled` = tombol pemilih "Gaya 1/2/3" dan `?gaya=N` aktif atau tidak.
- Gaya dapat dipilih lewat tombol **Gaya 1/2/3** di pojok kanan atas, tombol V, atau parameter URL `?gaya=1|2|3` (pilihan tersimpan di perangkat).
- Teknik tetap (bukan nilai gaya): `MeshToonMaterial` dengan `gradientMap` `NearestFilter` (2 atau 3 tingkat sesuai jumlah angka `toon`), garis tepi inverted hull (salinan mesh `BackSide` didorong sepanjang normal yang dihaluskan; lingkungan memakai pengali 1,6×), bayangan cakram (blob) di bawah petarung.
- Cahaya pinggir (rim) hanya mengenai petarung, tidak mengenai lingkungan.
- Proyektil dan partikel tidak diberi garis tepi.
- Makhluk berwujud api (Banaspati: bola api, wajah, manusia api, lidah api) juga **tanpa garis tepi**: apinya shader berpita di `src/characters/apiRig.js` (tingkat warna tegas seperti toon, semua warna dari palet §2) dengan pendar lembut dari `src/fx/pendar.js`. Benda padat di adegan Pamungkas (batang pohon Amuk Alas) memakai toon + garis tepi seperti senjata. Bagian wajah kecil (mata, biji mata, mulut, pusar) boleh bertanda `tanpaGaris`.
- Saat Pamungkas: latar menggelap lewat kabut dan peredupan langit; petarung tetap terang (material petarung `fog: false`). Kabut Pekat memakai cara yang sama dengan warna kabut dari palet karakter (`arena.setDarken(v, { warna, dekat, jauh, redup, langit })`), langit ikut tertutup warna kabut.
- Pendekar yang larut dalam kabut (Langkah Kabut, Kabut Pekat) disembunyikan seluruhnya (badan, senjata, bayangan cakram); kemunculannya ditandai kepulan kabut, bukan transparansi material.
- **Belum ada gaya yang dikunci.** Bila pengguna menulis "Kunci gaya N": jadikan gaya N `default`, set `selectorEnabled: false` / hapus tombol pemilih, dan tulis nilai gaya N di bagian ini sebagai aturan tetap.

## 4. Kinerja (HP Android kelas menengah)

- Target 60 fps. Pixel ratio maksimal 1,5.
- Bila fps turun: kurangi efek dulu (partikel → jejak → daun → pixel ratio). **Jangan** mengorbankan respons kontrol: logika selalu berjalan dengan langkah tetap 60 Hz dan input buffer (bawaan 6 frame, `bufferFrame` di `rasa-pukulan.json`).
- Hit-stop dan gerak lambat dihitung dalam waktu nyata (ms) di `Game.frame()`, bukan dengan melewatkan langkah logika.
- Partikel memakai instancing; tidak ada mesin fisika berat.
- Benda yang baru muncul di tengah jurus atau Pamungkas (mis. manusia api, batang pohon, bongkah) dibuat dan digambar sekali di awal laga (`siapkanMakhluk` → `game.gambarSekali`); cincin kejut & proyektil dipakai ulang, bukan dibuat dan dibuang. Shader yang dirakit di tengah laga terasa sebagai sentakan di HP.

## 5. Struktur kode

- `src/core` mesin, kamera, input, arena, render. `src/combat` petarung, data serangan (JSON), senjata (`weapons.js`), CPU, adegan Pamungkas (`ultimate.js`; makhluk: `adeganMakhluk.js`). `src/characters` roster (`roster.js`), palet, rig, pemuat model, pakaian prosedural & skala tulang (`pakaian.js`, alat ukur badan `bentukBadan.js`), bagian tubuh makhluk (`pakaianMakhluk.js`), rig prosedural makhluk api (`apiRig.js`), model senjata prosedural (`weaponModels.js`, termasuk senjata lentur `ChainFlex`), pose kelas senjata untuk placeholder (`weaponPoses.js`). `src/ui` layar (termasuk Pilih Senjata + `weaponPreview.js`, tampilan roster `rosterView.js`) & HUD. `src/fx` toon, partikel, jejak, efek, pendar (`pendar.js`), batang pohon (`batangPohon.js`), audio.
- **Roster: semua data karakter di `src/combat/data/characters.json`** — nama, perguruan, latar singkat, jenis (`pendekar` / `makhluk`; medan khusus makhluk: §8), model dasar Quaternius (`modelDasar`: badan pria/wanita, proporsi superhero/biasa/remaja, rambut), skala tulang (tinggi, bahu, lengan, lenganBawah, telapak, kaki, kepala, badan), palet (§2), warna wilayah badan, potongan pakaian, kuda-kuda, statistik (nyawa, jalan, lari, lompat, berat, tempo serangan, hurtbox), senjata bawaan, ilmu (jarak jauh), jurus, Pamungkas, profil CPU, dan pose placeholder. Kode hanya membaca file itu; karakter baru = entri baru (+ klip di `assets/models.config.json` → `characters`).
- Data serangan diseimbangkan di `src/combat/data/*.json`, bukan di kode: serangan ringan & berat di `weapons.json` (per kelas senjata), jurus / jarak jauh / Pamungkas di `characters.json` (makhluk: juga serangan ringan & berat bawaannya, `serangan`). Setiap serangan punya `kelas` (`ringan` / `berat` / `pamungkas`); rasa pukulan per kelas ada di `src/combat/data/rasa-pukulan.json` (dibaca lewat `src/combat/tuning.js`, penggeser di `src/ui/tunePanel.js`).
- **Mode uji `?roster=siluet`** (dan `?roster=warna`): semua karakter berjajar, siluet hitam atau berwarna. Setiap karakter harus bisa dikenali dari siluetnya saja (badan, proporsi, kuda-kuda, pakaian, rambut, senjata bawaan); `npm run test:e2e` memeriksa bahwa siluet tiap pasangan karakter cukup berbeda.
- **Keseimbangan petarung** (pendekar dan makhluk): `npm run imbang` (CPU vs CPU tiap pasangan petarung, kedua sisi, senjata bawaan, CPU sulit & sedang). Rata-rata menang tiap petarung dijaga di kisaran 40–60%; bila statistik, serangan, jurus, atau Pamungkas seorang petarung berubah, jalankan lagi dan laporkan tabelnya (README → Statistik & keseimbangan petarung).
- **Uji** `npm run test:e2e` terbagi menjadi bagian yang berjalan bersamaan; `BAGIAN=makhluk,roster npm run test:e2e` menjalankan sebagian saja (daftar bagian di awal `scripts/e2e.mjs`). Bagian baru harus berdiri sendiri. Uji menunggu kejadiannya (`__tunggu`, `__gambar`), bukan lama waktu tetap, karena server GitHub bisa jauh lebih lambat; periksa dengan `LAMBAT=600 npm run test:e2e`.
- Nilai gaya visual di `src/config/gaya.json`, bukan di kode.
- Penggantian model & peta klip cukup lewat `assets/models.config.json`; berkas `.glb` dibuat ulang dengan `npm run model` (lihat §6).
- Commit per bagian/poin; perbarui README bila perilaku berubah.

## 6. Model karakter, rig, dan tulang

- **Semua karakter berbentuk manusia — pendekar dan makhluk humanoid seperti Buto Alas — WAJIB memakai rig yang sama**: rig humanoid Quaternius *Universal* (Universal Base Characters + Universal Animation Library 1 & 2), 65 tulang dengan nama persis: `root`, `pelvis`, `spine_01`–`spine_03`, `neck_01`, `Head`, `clavicle_l/r`, `upperarm_l/r`, `lowerarm_l/r`, `hand_l/r`, jari (`thumb|index|middle|ring|pinky_01..04_l/r`), `thigh_l/r`, `calf_l/r`, `foot_l/r`, `ball_l/r`, `ball_leaf_l/r`. Model menghadap +Z, tinggi ±1,8 m, skala 1. Animasi dipakai langsung per nama tulang tanpa *retarget*; model dengan rig lain tidak boleh dipakai (konversikan dulu ke rig ini).
- **Pengecualian satu-satunya: makhluk yang tidak berbentuk manusia** (`bentuk` selain `humanoid` di `characters.json`, mis. `bolaApi` = Banaspati) digerakkan prosedural oleh rig sendiri di `src/characters/` (`apiRig.js`, tercatat `prosedural` di `modelInfo.karakter`). Rig itu harus menyediakan antarmuka yang sama dengan rig lain (`root`, `updateFromFighter`, `flash`, `throwHand`, penanda serangan, `ekstra`) dan tetap jalan tanpa berkas model. Bila makhluk itu berubah menjadi wujud manusia dalam adegan (manusia api Geni Sungsang), wujud itu memakai kerangka Quaternius yang sama dengan pose dari kode.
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
| Kepalan makhluk humanoid (tanpa senjata) | `weaponBase`/`weaponTip` langsung di `hand_r` dan `weaponBaseKiri`/`weaponTipKiri` di `hand_l` (pergelangan → depan kepalan, tanpa model senjata): kalibrasi hitbox, jejak, dan kilau pukulan; `tangan: "kiri"` memakai tangan kiri |
| Pukulan yang diarahkan kode (`raih` di spesifikasi klip, Buto Alas) | IK dua tulang `upperarm` + `lowerarm` membawa `hand_r`/`hand_l` ke titik [kanan, atas, depan] m; condong tambahan di `spine_01`/`spine_02` (`neck_01` diputar balik). `raih.ancang` = letak tangan saat ancang-ancang, `raih.tetap: true` = ditahan selama keadaan itu (tangkis, menang) |
| Mencengkeram & membanting lawan (`cengkeram` di data serangan, bagian `banting` di spesifikasi klip) | kedua tangan (`hand_r`, `hand_l`) memegang badan lawan lewat IK yang sama; lawan (`held`) dimiringkan seluruh badannya di sekitar panggul |
| Benda adegan di tangan (batang pohon Amuk Alas) | kait `rig.ekstra(f, spec)` yang dijalankan setelah klip & IK: `hand_r` + `hand_l` memegang batang |
| Manusia api (Geni Sungsang) | seluruh kerangka diputar terbalik; lengan (IK `upperarm`–`lowerarm`, telapak di tanah), kaki, punggung, dan `Head` dipose oleh kode; kobaran menempel di tulang; lidah api keluar dari `Head` |
| Hitbox & jejak tendangan | `ball_leaf_r` (ujung kaki kanan) dan `calf_r`; kaki diangkat kode lewat `thigh_r` + `calf_r` |
| Lemparan / panah / gelombang ilmu | `lemparDari` per karakter di config: `hand_r` (Raka, Damar, Buto Alas), `hand_l` (Sekar, Bara, Nyi Kabut, Ratri); anak sumpit lepas dari mulut tabung (`depan` m di depan badan, setinggi `height`) |
| Skala tulang (`skalaTulang` × `proporsi`) | seluruh model (tinggi), `spine_02` (badan; `neck_01` dikembalikan), `clavicle_l/r` (bahu), `upperarm_l/r` (lengan), `lowerarm_l/r` (lenganBawah: lengan bawah & tangan), `Head` (kepala), `thigh_l/r` (kaki), `foot_l/r` (telapak: telapak kaki); senjata diberi skala balik |
| Kuda-kuda (`kudaKuda`, setelah mixer) | `pelvis` (turun), `thigh_l/r` + `calf_l/r` (IK kaki melebar, telapak tetap), `spine_01` (condong), `spine_02/03` (bungkuk), `neck_01` + `Head` (tetap menatap lawan; `kepala` = tengadah tambahan) |
| Pakaian prosedural (`pakaian.js`, daftar `pakaian` di `characters.json`) | SkinnedMesh pada kerangka badan yang sama, diukur dari bentuk badan: kain jarik / sarung / celana pangsi = `pelvis`–`thigh`–`calf`; kebaya = bagian bawah kebaya (peplum, terbuka di depan) berbobot `pelvis`/`spine_01`/`thigh_l/r` + list tepi & dada (badan & lengan kebaya diwarnai lewat `warnaBadan`); rompi menyalin bobot kulit badan; sabuk = `pelvis`/`spine_01`; selendang = bahu (`clavicle`) → pinggang; gelang = `lowerarm_l/r`; iket, blangkon, sanggul, kuncir, rambut kasar, bintang = `Head`; kepang = ruas atas `Head`, ruas bawah `spine_03` (menjuntai di punggung); liontin = `spine_03`; pelindung & kubah bahu = `upperarm_l/r` |
| Bagian tubuh makhluk (`pakaianMakhluk.js`, juga lewat daftar `pakaian`) | perut = `pelvis`/`spine_01`/`spine_02`; wajah (alis, hidung, rahang), mata melotot, taring, rambut gimbal = `Head`; lumut = bahu, punggung, lengan, paha; gelang akar = `lowerarm_l/r` atau `calf_l/r`; ikat akar = `pelvis`/`spine_01`; kain kulit kayu = `pelvis`–`thigh_l/r` |
| Tinggi panggul | `pelvis`; kaki menapak diukur dari `ball_l/r` |

- **Hitbox mengikuti tulang**: serangan senjata = kapsul `weaponBase` → `weaponTip` pada frame aktif (awal–tengah–akhir), digeser utuh bila titik 60% bilah lebih dari `hitbox.batasGeser` (0,35 m) dari `hitbox.offset` di data serangan; tendangan = bola di ujung kaki; jari-jari tetap dari data. Serangan area (offset depan < 0,3 m, mis. Perisai Cadas) tetap memakai data. Serangan proyektil senjata (anak sumpit) tidak punya kapsul; kenanya dihitung proyektil (bila lawan sudah di dalam jarak mulut tabung: kena langsung).
- **Jurus, jarak jauh, dan Pamungkas (ilmu karakter) tidak dikalibrasi dari tulang**: hitbox dari data `characters.json` (`sapuan` = kapsul yang berputar di depan badan; `teleport` = bola di depan badan setelah muncul; `luncur` = bola di depan badan selama meluncur; `dorong` = kapsul gelombang yang memanjang dari `dari` ke `jari` m di depan badan), agar sama dengan senjata apa pun.
- **Senjata lentur** (rantai berbandul, selendang besi): penanda `weaponBase`/`weaponTip` tetap kaku (hitbox dari pose kaku); rantai/lempeng selendang disimulasikan hanya untuk tampilan (`ChainFlex` di `weaponModels.js`: menjuntai, diarahkan ke ujung kapsul hitbox saat menyerang, berputar saat Pamungkas); jejak senjata memakai titik simulasi.
- **Klip serangan per kelas senjata** di `kelasSenjata` (`assets/models.config.json`): diam, tangkis, menang, serangan ringan & berat; klip karakter dipakai untuk keadaan lain, jurus, jarak jauh, Pamungkas. Bila tidak ada klip yang cocok, gerak disesuaikan lewat rotasi tulang di kode (`tendang`, `arahBilah`) dan klip yang kurang dicatat di laporan. Satu serangan boleh memakai **dua klip** (`{ ancang, pukul, ganti }`: klip ancang sampai `ganti` frame sebelum frame aktif, lalu klip pukul — mis. Tapak Dorong); Pamungkas memakai `{ ancang, pukul, penutup }` atau bagian bernama lain (mis. `cabut`, `ayunA`) yang dipilih adegan; `laju` mengalikan kecepatan putar klip.
- **Warna model** berasal dari palet §2 lewat *wilayah tubuh* (`warna` di config); tekstur kulit/pakaian asli tidak dipakai (hanya tekstur mata). Material tetap toon + garis tepi dari `gaya.json`.
- **Sumber mentah** di `sumber-aset/` (tidak di-commit): unduh dengan `bash scripts/unduh-quaternius.sh`, lalu `npm run model` (gltf-transform + meshopt) menulis `assets/characters/*.glb` dan `assets/animations/*.glb`. Klip yang disimpan = semua klip yang dirujuk config. Sumber aset dicatat di `CREDITS.md`.
- Karakter placeholder prosedural harus tetap berfungsi sebagai cadangan bila berkas model tidak ada (senjata dipasang di tangan placeholder lewat `peganganPlaceholder`). Berlaku juga untuk makhluk: Buto Alas punya placeholder raksasa, manusia api Banaspati memakai boneka sederhana dengan nama tulang yang sama.

## 7. Senjata Nusantara

(Hanya untuk pendekar; makhluk tidak memakai sistem senjata — §8.)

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

## 8. Makhluk cerita rakyat Jawa

- **Makhluk diambil dari jenis makhluk dalam cerita rakyat Jawa** (buto, banaspati, …) **dengan desain visual orisinal** yang tidak menyerupai tokoh komik, film, atau game mana pun. Sumber yang boleh dipakai hanya gambaran umum di cerita rakyat (mis. "raksasa bertaring", "bola api yang menjadi manusia api"); bentuk, warna, wajah, dan geraknya rancangan sendiri. Nama jurus & Pamungkas tetap diperiksa di web (§1).
- **Aturan budaya** (wajib):
  - Teks info hanya memuat gambaran umum dari cerita rakyat, **tanpa klaim gaib, ritual, atau ilmu hitam**.
  - **Jangan memakai tokoh yang dihormati atau terkait keyakinan dan ritual** (misalnya Nyi Roro Kidul, Semar, Batara Kala, dan dewa-dewa wayang).
  - **Jangan memakai sosok yang terkait jenazah atau kekerasan seksual.**
  - **Jangan menampilkan unsur seksual dari cerita rakyat.**
  - Wajah dan hiasan makhluk tidak menyalin ragam hias kala di candi, topeng, wayang, atau perlengkapan upacara.
  - Teks info Buto Alas dan Banaspati (`info` di `characters.json`) ditentukan pengguna; jangan diubah tanpa diminta. Teks info makhluk baru ditulis dengan pola yang sama ("Terinspirasi …, … dalam cerita rakyat Jawa …").
- **Makhluk tidak memakai sistem senjata**: serangan ringan, berat, dan udara bawaan tubuhnya ada di `characters.json` → `serangan` (kelas pose & klip `kelasSerangan`, bunyi `bunyi`); layar Pilih Senjata dan penggeser senjata Panel Setel tidak berlaku. Jurus, serangan jarak jauh, dan Pamungkas seperti pendekar.
- **Badan**: makhluk berbentuk manusia memakai rig humanoid (§6) dengan skala tulang dan tambahan prosedural (`pakaianMakhluk.js`); makhluk yang tidak berbentuk manusia digerakkan secara prosedural (§6, pengecualian).
- **Makhluk besar** (`besar` di `characters.json`): tidak tersentak oleh serangan ringan (**super armor**, `tahanRingan`: kerusakan tetap penuh), tetapi hurtbox-nya lebih besar (`statistik.badan`) dan pemulihannya lebih lambat (`pemulihan` mengalikan pulih serangan, lama terhuyung, rebah, bangun, mendarat). Serangan berat, kaitan, Tepis, dan Pamungkas tetap berlaku padanya; serangan berat yang kena selagi ia masih goyah merebahkannya (`tumbang`), dan ia terlalu berat untuk ditarik (Kait Tarik) atau dibanting makhluk besar lain. Kelebihan dan kelemahan ini satu paket: jangan memberi super armor tanpa hurtbox besar dan pemulihan lambat.
- **Kamera otomatis menjauh** bila ada makhluk besar di gelanggang (`besar.kamera`: jarak, tinggi, pandang), halus saat masuk dan keluar; adegan Pamungkas menyesuaikan jaraknya dengan `ukuran`.
- **Cengkeraman** (`cengkeram`) menembus tangkisan biasa, tetapi harus selalu bisa dihindari: digagalkan oleh Tepis, lompatan, dan Lesat. **Gelombang tanah** (`hentak`) bisa ditangkis, dilompati, dan dihindari dengan Lesat.
- **Makhluk melayang** (`melayang`) tidak melompat: tombol Lompat menjadi **Lesat** (menerjang cepat ke arah joystick, dengan jeda), hurtbox kecil di atas tanah, nyawa rendah.
- **Tab Makhluk** di layar pilih karakter memuat semua entri berjenis `makhluk` (kartu, teks info, cara bertarung). Setelah memilih makhluk, layar Pilih Senjata dilewati.

| Makhluk | Wujud (rancangan sendiri) | Serangan bawaan | Jurus | Pamungkas |
|---|---|---|---|---|
| Buto Alas | raksasa hutan ±1,7× pendekar: kulit cokelat kehijauan berlumut, mata melotot, taring besar, rambut gimbal, gelang akar, kain kulit kayu | gebukan berat yang lambat, Cengkeram Banting, Lempar Bongkah (jarak jauh) | Hentak Bumi: hentakan kaki, gelombang kejut di tanah | Amuk Alas: mencabut batang pohon lalu mengayunkannya |
| Banaspati | bola api melayang berwajah, api pucat kebiruan berinti putih | sambaran cepat, Terjang Api, Letik Api (jarak jauh) | Semburan Banaspati: bola-bola api kecil yang mengejar lawan | Geni Sungsang: menjadi manusia api yang berjalan dengan kedua tangan, kaki di atas, lalu menjulurkan lidah api |
