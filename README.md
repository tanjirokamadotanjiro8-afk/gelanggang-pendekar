# Gelanggang Pendekar

Game pertarungan pendekar 3D **orisinal** untuk browser HP Android (layar mendatar), dibuat dengan **Three.js + Vite**.
Duel 1 lawan 1 di arena bebas gerak dengan kamera yang mengunci kedua petarung, grafis cel-shading bergaya konsol 2000-an.

> Dunia: **Nusa Candra**, kepulauan tempat pendekar dari enam perguruan dan makhluk cerita rakyat beradu ilmu.
> Semua karakter, nama, jurus, desain, musik, dan efek adalah ciptaan baru; makhluknya diambil dari *jenis* makhluk dalam cerita rakyat Jawa dengan desain visual sendiri. Aturan gaya dan budaya ada di [`CLAUDE.md`](CLAUDE.md).

**Main langsung:** https://tanjirokamadotanjiro8-afk.github.io/gelanggang-pendekar/ (diterbitkan otomatis oleh GitHub Actions setiap push ke `main`).

---

## Cara main

| Mode | Isi |
|---|---|
| **Jalur Tantangan** | Lima duel berurutan yang makin sulit: 2 pendekar acak, 1 makhluk, 1 pendekar, lalu 1 makhluk sebagai bos. Mengalahkan makhluk di sini **membuka** makhluk itu untuk semua mode (lihat [Jalur Tantangan](#jalur-tantangan)). |
| **Lawan CPU** | Pilih petarung (tab **Pendekar** atau **Makhluk**), lawan CPU (Mudah / Sedang / Sulit), **senjata** (hanya pendekar), arena. Menang 2 ronde, 99 detik per ronde. CPU memilih senjata secara acak. |
| **Latihan** | Lawan diam, angka kerusakan tampil di layar, nyawa lawan pulih sendiri, Tenaga Anda terisi bila diam. |
| **Tonton CPU vs CPU** | Dua CPU bertarung dengan senjata acak — untuk melihat jurus dan menguji. |

### Jalur Tantangan

| Duel | Lawan | Tingkat CPU | Waktu reaksi · peluang menangkis |
|---|---|---|---|
| 1 · Pembuka | pendekar acak | Mudah | 26 frame · 18% |
| 2 · Penantang | pendekar acak | Mudah–Sedang | 21 frame · 32% |
| 3 · Lawan Tengah | **makhluk** | hampir Sedang | 16 frame · 42% |
| 4 · Penantang Kuat | pendekar acak | Sedang–Sulit | 12 frame · 55% |
| 5 · Bos | **makhluk** | Sulit | 8 frame · 70% |

- Pilih petarung (dan senjata), lihat jalur lima lawan, lalu mulai. Tiap duel menang 2 ronde. Kalah? Ulangi duel yang sama tanpa batas; jalur tidak diacak ulang. **Jalur Baru** mengganti petarung dan mengacak lawan lain.
- Lawan tidak berulang dalam satu jalur dan tidak pernah sama dengan petarung Anda. Senjata lawan diacak sekali di awal jalur. Makhluk yang masih terkunci didahulukan, jadi **dua jalur sudah cukup untuk membuka keempat makhluk**; dari dua makhluk sebuah jalur, yang nyawanya terbesar menjadi bos.
- **Makhluk terkunci** di tab Makhluk (semua mode, sebagai petarung maupun lawan) sampai dikalahkan di sini. Ketuk kartu yang terkunci untuk membaca teks infonya.
- **Kemajuan tersimpan di perangkat** (`localStorage`, kunci `gp.tantangan`) setelah tiap duel: makhluk yang terbuka, jalur yang sedang berjalan, dan jumlah jalur yang tamat. Bila browser menolak menyimpan (mis. mode penyamaran tertentu), permainan tetap jalan dan layar jalur memberi tahu bahwa kemajuan hilang saat halaman ditutup.
- **`?buka=semua`** di alamat membuka semua makhluk untuk uji, tanpa mengubah kemajuan yang tersimpan.
- Urutan, peran, dan tingkat CPU tiap duel ada di `src/combat/data/tantangan.json` (`tingkat` 0 = Mudah, 1 = Sedang, 2 = Sulit; angka pecahan dicampur). Statistik lawan tidak diubah: yang naik hanya kepandaian CPU. Diukur dengan CPU Sedang sebagai ganti pemain (200–300 duel per tingkat), peluang menang tiap duel turun bertahap: 100% → 81% → 60% → 39% → 25%.

### Sistem pertarungan
- **Serangan ringan** berantai (tekan beruntun; 2–5 pukulan menurut senjata: kerambit 5, golok, badik & tombak 3, sumpit 2 tiupan, lainnya 4 — Tangan Kosong: tumbuk kiri, tumbuk kanan, tendang sabit, sodok rusuk); setiap pukulan ringan membuat lawan **terhuyung**. Serangan ringan & berat ditentukan oleh **senjata** (lihat [Senjata Nusantara](#senjata-nusantara)).
- **Serangan berat**: ancang-ancang terlihat (pose ditahan sesaat, senjata berkilau), lawan **terpental**. **Pamungkas** membuat lawan **terlempar**, jatuh, lalu **bangun**.
- **Cancel**: bila serangan ringan **kena**, langsung tekan **Jurus** (atau Berat) untuk memotong sisa gerakannya.
- **Input buffer 6 frame**: tombol yang ditekan sedikit lebih awal tetap tercatat (jumlah frame bisa diubah di Panel Setel).
- **Tangkis** (tahan): mengurangi kerusakan menjadi 10%. **Tepis**: tekan Tangkis tepat sebelum kena (±8 frame) → penyerang terhuyung sesaat. Menekan Tangkis berulang-ulang tidak bisa menepis.
- **Bar Tenaga** (3 bar) terisi saat menyerang dan saat terkena. **Jurus** memakai 1 bar, **Pamungkas** 3 bar (adegan sinematik ±4 detik, latar menggelap).
- **Serangan jarak jauh** gratis (dengan jeda): tekan Jurus sambil bergerak **menjauh**, atau tekan Jurus saat Tenaga kurang dari 1 bar.
- **Makhluk besar** tidak tersentak oleh serangan ringan (super armor), tetapi mudah dikenai dan lama pulih; serangan berat, Tepis, dan Pamungkas tetap menggoyahkannya. **Cengkeraman** (bantingan Buto Alas, Lilitan Naga) menembus tangkisan: hindari dengan melompat, menjauh, atau Tepis. **Gelombang tanah** dan **sapuan ekor** bisa dilompati atau ditangkis (lihat [Makhluk](#makhluk)).

### Rasa pukulan

Semua nilai bawaan ada di **`src/combat/data/rasa-pukulan.json`**. Setiap serangan punya **kelas** (`ringan` / `berat` / `pamungkas`) di data senjata dan data karakter, dan kelas itulah yang menentukan rasanya:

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
- Bagian **Senjata** di panel (pilihan senjata; saat laga terbuka pada senjata P1): **Kecepatan** (0,6–1,6×), **Kerusakan** (0,5–1,8×), **Jangkauan** (±40%, model & kapsul hitbox ikut memanjang), dan properti khususnya (bonus Serang Balik keris, tinggi Kaitan kujang, lama Pecah Tangkis golok, lebar Tebasan Lebar mandau, bonus & sudut Serang Sisi rencong, bonus & waktu Balas Tepis badik, jarak akhir Kait Tarik celurit, batas & kerusakan jarak dekat tombak/sumpit, laju & lama lambat anak sumpit). Berlaku untuk petarung yang memakai senjata itu.
- **Salin Nilai** menyalin semua nilai sebagai teks (ringkasan + baris `JSON rasa-pukulan: {...}` dan `JSON senjata: {...}`). Bila HP menolak menyalin otomatis, teks tampil di bawah tombol — tekan lama lalu Salin. Tempel teks itu di sesi berikutnya agar nilainya ditulis ke `rasa-pukulan.json` dan `weapons.json`.

### Pendekar
| Pendekar | Senjata bawaan & ilmu | Jurus (1 bar) | Jarak jauh | Pamungkas (3 bar) |
|---|---|---|---|---|
| **Raka Wisesa** — Perguruan Watu Ruas (cokelat-hijau) | Tongkat bambu, ilmu batu | **Perisai Cadas**: gelombang kejut + lapisan batu (zirah ±1 detik: kerusakan masuk 60%, tidak terhuyung, menahan proyektil) | **Serpih Batu** | **Gempa Tujuh Lapis** |
| **Sekar Lintang** — Perguruan Rasi Perak (biru-perak) | Busur, ilmu cahaya bintang | **Panah Rasi**: 3 panah cahaya menyebar | **Panah Tunggal** (panah cahaya) | **Hujan Bintang** |
| **Bara Geni** — Perguruan Tungku Wesi (merah tua-hitam) | Rantai berbandul, ilmu api | **Cambuk Bara**: rantai menyala menyapu busur lebar di depan badan (±2,7 m) | **Lontar Bara** (bola bara) | **Pusaran Bara**: rantai berputar membentuk pusaran api, lawan terseret berputar lalu terlempar |
| **Nyi Kabut** — Perguruan Lembah Halimun (abu-ungu) | Selendang besi, ilmu kabut | **Langkah Kabut**: larut dalam kabut (tak terlihat & kebal), muncul di samping lawan, lalu memukul | **Kabut Merayap** (gumpalan kabut lambat yang memperlambat lawan) | **Kabut Pekat**: gelanggang tertutup kabut, Nyi Kabut menyerang dari beberapa arah |
| **Damar Seta** — Perguruan Pucuk Angin (hitam-krem; pemuda ramping, celana pangsi hitam, iket batik, rambut dikuncir) | Kerambit, **ilmu peringan tubuh**: tekan Lompat lagi di udara = lompatan kedua (salto) yang melayang sebentar di puncaknya; tahan Lompat saat jatuh = melayang turun pelan | **Tapak Daun Jatuh**: dari tanah melompat, dari udara melayang sejenak, lalu meluncur lurus ke lawan (±5 m) sambil menebas ke bawah — bisa dipakai di udara sekali per lompatan | **Sayat Angin** (sabit angin) | **Seribu Langkah Angin**: 8 lesatan melintasi lawan dari banyak arah membentuk bintang jejak angin, lalu tebasan penutup dari udara |
| **Ratri Kencana** — Perguruan Sendang Wening (hijau tua-emas; tegap, kebaya tempur hijau tua, kain jarik dililit pendek, rambut panjang dikepang) | **Tangan kosong** (pukulan & tendangan), **ilmu tenaga dalam** | **Tapak Dorong**: dua telapak memancarkan gelombang kejut yang memanjang sampai ±3,4 m di depan badan dan mendorong lawan ±3,3 m | **Riak Tenaga** (gelombang cincin dari telapak) | **Tapak Gunung**: telapak menghantam lantai, retakan bercahaya menjalar ke bawah lawan dan berdenyut 5 kali (lempeng lantai mencuat), lantai meledak melontarkan lawan, Ratri melompat dan menghantamkan telapak di udara |

Jurus, serangan jarak jauh, dan Pamungkas milik pendekar, bukan milik senjata, jadi tetap sama dengan senjata apa pun. Panah Sekar adalah **panah cahaya** (ilmu) yang muncul dari tangan, bukan anak panah dari busur.

### Makhluk

Tab **Makhluk** di layar pilih karakter (terkunci sampai dikalahkan di [Jalur Tantangan](#jalur-tantangan)). Jenis makhluknya diambil dari cerita rakyat Jawa, bentuk visualnya rancangan sendiri; teks info di kartunya hanya gambaran umum dari cerita rakyat (aturan lengkap: `CLAUDE.md` §8). Makhluk **tidak memakai senjata** — serangan ringan dan beratnya bawaan tubuh, dan layar Pilih Senjata dilewati.

| Makhluk | Serang (rantai) | Berat | Jurus (1 bar) | Jarak jauh | Pamungkas (3 bar) |
|---|---|---|---|---|---|
| **Buto Alas** — raksasa hutan ±1,7× pendekar: kulit cokelat kehijauan berlumut, mata melotot, taring besar, rambut gimbal, gelang akar, kain kulit kayu | Gebuk Kanan 38, Gebuk Kiri 38, Hantam Palu 54 — lambat, tetapi memukul sekelas serangan berat (lawan terpental). Di udara: Timpa 58 | **Cengkeram Banting** 96: menangkap, mengangkat, lalu membanting; menembus tangkisan | **Hentak Bumi** 74: hentakan kaki, gelombang kejut melebar di tanah sampai ±5 m dan merebahkan lawan | **Lempar Bongkah** 46 (bongkah tanah berakar) | **Amuk Alas**: mencabut batang pohon, mengayunkannya dua kali, lalu menghantamkannya sampai pecah |
| **Banaspati** — bola api melayang berwajah, api pucat kebiruan berinti putih | Sambar 26, Sambar Balik 26, Gigit Api 40 — sangat cepat | **Terjang Api** 72: menerjang jauh ke depan | **Semburan Banaspati** 4 × 20: bola-bola api kecil yang mengejar lawan selama 1 detik, lalu melaju lurus | **Letik Api** 28 | **Geni Sungsang**: menjadi manusia api yang berjalan dengan kedua tangan, kaki di atas, lalu menjulurkan lidah api (4 jilatan + semburan) |
| **Naga Tirta** — ular raksasa tanpa kaki yang merayap di tanah (tidak terbang): sisik hijau kebiruan beruas, perut pucat, sirip di sisi kepala, mahkota dan gelang emas bermotif ombak | Patuk Kanan 30, Patuk Kiri 30, **Gigitan Menerjang** 50. Di udara: Tukik 52 | **Sapuan Ekor** 66: rendah dan lebar (±2,3 m), menjatuhkan lawan; bisa dilompati | **Lilitan Naga** 4 × 13 + 42: melilit lawan, meremasnya, lalu melontarkannya; menembus tangkisan | **Percik Tirta** 34 | **Penjaga Gerbang**: melingkari lawan sambil memanggil tiga ombak, membentuk lengkung gerbang di atasnya, lalu menerjang dari atas |
| **Genderuwo** — tinggi besar, berbulu lebat, kulit hitam kemerahan, bungkuk seperti kera, mata menyala; usil, tidak sepenuhnya jahat | Cakar Kanan 28, Cakar Kiri 28, Cakar Silang 44. Di udara: Tindih 54 | **Terkaman** 62: jongkok, lalu melompat ke arah lawan (±3,6 m) dan merebahkannya | **Lempar Kerikil** 9 × 13: hujan kerikil dari jauh; bayangan di tanah menandai tempat jatuhnya | **Sambit Kelapa** 40 | **Tumbuh Sekejap**: mengecil di bawah serangan lawan, mencolek pundaknya dari belakang, lalu tiba-tiba membesar 2,4× dan menghantam |

- **Makhluk besar (Buto Alas, Naga Tirta, Genderuwo):** serangan ringan melukai penuh tetapi tidak menyentaknya. Sebagai gantinya hurtbox-nya besar dan semua pemulihannya lebih lama: 1,3× (Buto Alas) atau 1,2× (Naga Tirta, Genderuwo) untuk pulih serangan, terhuyung, rebah, dan bangun. Serangan berat mementalkannya; serangan berat kedua selagi ia masih goyah **merebahkannya** (tulisan **TUMBANG**). Ia tidak bisa ditarik Kait Tarik, dibanting, atau dililit.
- **Melawan cengkeraman Buto Alas dan lilitan Naga Tirta:** lompat, menjauh, Lesat, atau Tepis tepat waktu — menangkis biasa tidak cukup. **Hentak Bumi** bisa dilompati, ditangkis, atau dihindari dengan Lesat.
- **Melawan Naga Tirta:** Sapuan Ekor menyapu rendah — lompati atau tangkis. Badannya panjang, tetapi yang bisa dikenai hanya kepala dan lehernya yang tegak.
- **Melawan Genderuwo:** berpindah tempat begitu bayangan kerikil muncul di tanah. Terkaman didahului jongkok yang jelas: tangkis, Tepis, atau **berlari** ke samping (berjalan saja tidak cukup).
- **Banaspati melayang** dan tidak melompat: tombol **Lompat** menjadi **Lesat** (menerjang ±2,7 m ke arah joystick, jeda 40 frame). Serang selagi Lesat = **Sambar Lesat** 38. Hurtbox-nya paling kecil, tetapi nyawanya paling sedikit.
- **Kamera** otomatis menjauh dan naik bila ada makhluk besar di gelanggang.

### Statistik & keseimbangan petarung

Nilai dari `characters.json`; kerusakan jurus, jarak jauh, dan Pamungkas diukur oleh `npm run test:e2e`, yang juga mencetak tabel ini. Tempo serangan mengalikan kecepatan serangan ringan & berat (senjata apa pun yang dipakai, atau serangan bawaan makhluk). Hurtbox = jari-jari × tinggi teratas badan yang bisa dikenai (Banaspati melayang: hanya 0,72–1,38 m di atas tanah).

| Petarung | Nyawa | Jalan / lari (m/dtk) | Lompat | Berat | Tempo serangan | Hurtbox (m) | Jurus | Jarak jauh | Pamungkas (total) | Menang vs CPU sulit / sedang | Rata-rata |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Raka Wisesa | 900 | 2,9 / 6,4 | 7,6 | 1,15 | 0,95× | 0,42 × 1,50 | Perisai Cadas 45 + zirah ±1 dtk | Serpih Batu 42 | Gempa Tujuh Lapis 279 | 46% / 46% | 46% |
| Sekar Lintang | 920 | 3,5 / 7,2 | 8,4 | 0,90 | 1,04× | 0,42 × 1,50 | Panah Rasi 3 × 44 | Panah Tunggal 30 | Hujan Bintang 285 | 55% / 56% | 56% |
| Bara Geni | 1.100 | 2,8 / 6,0 | 7,0 | 1,40 | 0,93× | 0,47 × 1,62 | Cambuk Bara 76 | Lontar Bara 46 | Pusaran Bara 268 | 34% / 57% | 45% |
| Nyi Kabut | 1.050 | 2,4 / 5,8 | 6,8 | 0,80 | 1,15× | 0,40 × 1,36 | Langkah Kabut 75 | Kabut Merayap 34 + lambat | Kabut Pekat 238 | 45% / 40% | 42% |
| Damar Seta | 960 | 3,7 / 7,7 | 8,6 (+ lompatan kedua) | 0,80 | 1,20× | 0,40 × 1,38 | Tapak Daun Jatuh 78 | Sayat Angin 32 | Seribu Langkah Angin 256 | 61% / 46% | 54% |
| Ratri Kencana | 1.170 | 3,1 / 6,6 | 7,4 | 1,35 | 1,12× | 0,43 × 1,50 | Tapak Dorong 72 + dorongan ±3,3 m | Riak Tenaga 36 | Tapak Gunung 230 | 56% / 53% | 55% |
| **Buto Alas** (makhluk) | 1.250 | 2,2 / 4,8 | 6,4 | 2,20 | 0,90× | **0,62 × 2,00** | Hentak Bumi 74 | Lempar Bongkah 46 | Amuk Alas 229 | 74% / 36% | 55% |
| **Banaspati** (makhluk) | 720 | 4,0 / 8,0 | – (Lesat) | 0,60 | 1,10× | **0,32 × 1,38** (melayang) | Semburan Banaspati 4 × 20 | Letik Api 28 | Geni Sungsang 230 | 44% / 48% | 46% |
| **Naga Tirta** (makhluk) | 1.150 | 2,5 / 5,4 | 6,6 | 1,70 | 0,95× | **0,52 × 1,70** | Lilitan Naga 76 (4 remasan + lontaran) | Percik Tirta 34 | Penjaga Gerbang 231 | 41% / 60% | 50% |
| **Genderuwo** (makhluk) | 1.080 | 2,8 / 6,0 | 7,0 | 1,60 | 0,98× | **0,55 × 1,80** | Lempar Kerikil 9 × 13 (±6 yang kena) | Sambit Kelapa 40 | Tumbuh Sekejap 229 | 44% / 56% | 50% |

Persentase menang: **`npm run imbang`** — CPU vs CPU untuk tiap pasangan petarung (kedua sisi, senjata bawaan, benih CPU acak per laga, 60 laga per pasangan per sisi), di tingkat CPU sulit dan sedang. Semua rata-rata berada di 42–56% (sasaran 40–60%); bila dijalankan dua kali, rata-ratanya berselisih paling banyak 2 poin (per tingkat 4 poin). Angka ini mengukur CPU lawan CPU, jadi rasa bertarungnya di tangan pemain tetap perlu dicoba langsung.

- **Buto Alas** kuat bila kedua CPU bermain di tingkat sulit (74%) dan lemah di tingkat sedang (36%). Mengubah nyawa, kerusakan, pemulihan, atau cengkeramannya tidak mengecilkan selisih itu, jadi tampaknya berasal dari cara CPU bermain di tiap tingkat. Di kedua tingkat, Damar dan Ratri yang cepat adalah lawan tersulitnya; Raka, Nyi Kabut, dan Naga Tirta paling kesulitan melawannya di tingkat sulit.
- **Banaspati** seimbang di kedua tingkat. Nyawanya paling sedikit, tetapi hurtbox kecil, kecepatan, dan Lesat membuatnya sulit dikenai. Di tingkat sulit, Damar, panah Sekar, dan dua makhluk besar baru paling menyulitkannya.
- **Naga Tirta** menjangkau jauh dan lilitannya menembus tangkisan, jadi ia lebih kuat melawan CPU sedang yang jarang menangkis dan menepis (60%) daripada CPU sulit (41%). Damar dan Ratri yang cepat menyulitkannya di tingkat sulit, begitu pula Buto Alas: patukannya tidak menyentak sesama makhluk besar, sedangkan gebukan Buto menyentaknya.
- **Genderuwo** seimbang di kedua tingkat, tetapi lemah melawan Damar dan Ratri: tendangan dan sayatan cepat masuk di sela cakarannya yang berancang-ancang. Ia unggul melawan Banaspati, Raka, dan Naga Tirta.
- **Bara Geni** unggul melawan CPU yang jarang menangkis (sedang) dan lemah melawan CPU yang sering menangkis dan menepis (sulit) — wajar untuk petarung lambat yang memukul keras; di tingkat sulit, Banaspati dan Damar paling menyulitkannya.
- **Nyi Kabut** pendekar yang paling lambat berjalan, tetapi kibasan selendangnya cepat dan ia tahan pukulan.
- **Damar** dan **Ratri** membawa senjata bawaan terpendek (kerambit 0,20 m, Tangan Kosong 0,12 m), jadi harus masuk ke jarak dekat untuk memukul. Sebagai imbangan, Damar paling tangkas di antara pendekar (tempo 1,20×, lari 7,7 m/dtk, lompat ganda), sedangkan Ratri pendekar yang paling tahan pukulan (nyawa 1.170, berat 1,35). Profil CPU keduanya `rapat`: berlari mendekat agar cepat melewati jangkauan lawan. CPU Ratri juga lebih sering memakai Tapak Dorong dari jarak menengah (`jurusTengah`).

### Roster & mode uji siluet

Semua data karakter ada di **`src/combat/data/characters.json`**: nama, latar singkat (makhluk: asal & teks info), jenis (`pendekar` / `makhluk`), model dasar Quaternius (badan, proporsi, rambut), skala tulang, palet warna, warna wilayah tubuh, potongan pakaian, kuda-kuda, statistik (nyawa, jalan, lari, lompat, berat, tempo serangan, hurtbox), senjata bawaan (makhluk: `serangan` bawaan), ilmu (unsur + serangan jarak jauh), jurus, Pamungkas, profil CPU, dan pose cadangan placeholder. Medan khusus makhluk — `bentuk`, `besar` (super armor, pemulihan, kamera), `melayang` (Lesat), `cengkeram` (membanting atau `lilit`), `hentak`, `rendah` (sapuan yang bisa dilompati), `hujan` (kerikil), `luncur.tunda` & `kejar` (Terkaman) — dijelaskan di `_catatan` pada awal file itu. Menambah pendekar cukup lewat file ini (plus peta klip di `models.config.json`); tampilannya dibuat lewat kode (lihat [Tampilan karakter lewat kode](#tampilan-karakter-lewat-kode)).

Mode uji **`?roster=siluet`** menampilkan semua karakter berjajar sebagai siluet gelap di latar terang — tiap karakter harus bisa dikenali dari siluetnya saja. `?roster=warna` menampilkan warna aslinya. Tombol di atas: Siluet/Warna, sudut pandang (depan, ¾, samping), nama, keluar. Tambahan URL: `&fokus=<id>` (dekat ke satu karakter, mis. `&fokus=raka`), `&sudut=samping`. Uji e2e mengukur siluet tiap karakter dan tumpang-tindihnya (`window.__roster.ukur()`).

### Senjata Nusantara

Setelah memilih pendekar (makhluk tidak memakai senjata), layar **Pilih Senjata** menampilkan pratinjau 3D yang berputar, nama, asal, teks info, 3 bar statistik (**jangkauan**, **kecepatan**, **kekuatan**), dan properti khusus. Senjata bawaan diberi tanda *Bawaan*. Senjata hanya menentukan **serangan ringan dan berat** (jangkauan, kecepatan, kerusakan, kombo); semua data di **`src/combat/data/weapons.json`**.

| Senjata | Kelas · asal | Jangkauan | Kecepatan | Kerusakan | Kombo ringan | Khusus | Bunyi |
|---|---|---|---|---|---|---|---|
| **Tongkat Bambu** (bawaan Raka) | Tongkat · Nusantara | 1,48 m | 1,00× | 1,00× | 4 | – | kayu |
| **Busur Perak** (bawaan Sekar) | Busur · Nusantara | 0,65 m | 1,00× | 1,00× | 4 (dengan tendangan) | – | kayu |
| **Rantai Berbandul** (bawaan Bara) | Rantai · rekaan | 1,25 m | 1,00× | 1,00× | 3 lecutan | **Ayunan Putar**: serangan berat memutar rantai di sekeliling badan — kena dari segala arah sejauh ±1,5 m | rantai |
| **Selendang Besi** (bawaan Nyi Kabut) | Selendang · rekaan | 1,90 m (panjang, lentur) | 1,00× (lambat) | 1,00× | 3 kibasan | **Lentur**: selendang melilit tangkisan — 35% kerusakan tetap masuk walau ditangkis (Tepis tetap menahan semuanya) | selendang |
| **Tangan Kosong** (bawaan Ratri; bukan senjata tradisional) | Tangan Kosong · Nusantara | 0,12 m (kepalan; terpendek) | 1,35× (sangat cepat) | 0,85× | 4 (tumbuk kiri, tumbuk kanan, tendang sabit, sodok rusuk) | – (berat = tendangan samping, udara = tendangan menukik) | tangan |
| **Keris** (lurus, luk 5, luk 7) | Belati · Jawa | 0,40 m | 1,25× (cepat) | 0,85× | 4 tusukan | **Serang Balik**: +30% bila mengenai lawan yang sedang menyerang | tusuk |
| **Kujang** | Bilah kait · Sunda, Jawa Barat | 0,36 m | 1,00× | 1,10× | 4 sabetan | **Kaitan**: serangan berat mengait dan menjatuhkan lawan | sabet |
| **Golok** | Parang · Jawa Barat, Banten, Betawi | 0,48 m | 0,85× (lambat) | 1,30× | 3 bacokan | **Pecah Tangkis**: serangan berat yang ditangkis membuat lawan terbuka 50 frame | bacok |
| **Kerambit** | Cakar · Minangkabau, Sumatra Barat | 0,20 m (sangat pendek) | 1,35× (sangat cepat) | 0,85× | 5 sayatan | – | cakar |
| **Mandau** | Pedang · Dayak, Kalimantan | 0,66 m (menengah) | 0,95× | 1,15× | 4 tebasan | **Tebasan Lebar**: jari-jari kapsul hitbox ×1,45 pada semua serangan ringan & berat — mengenai area lebih luas | tebas |
| **Rencong** | Belati · Aceh | 0,42 m | 1,15× (cepat) | 0,95× | 4 tusukan | **Serang Sisi**: kerusakan +50% bila mengenai lawan lebih dari 60° dari arah hadapnya (samping atau belakang) | tusuk |
| **Badik** | Pisau · Bugis dan Makassar, Sulawesi Selatan | 0,30 m | 1,20× (cepat) | 0,90× | 3 tusukan | **Balas Tepis**: serangan pertama yang kena ≤ 45 frame sesudah Tepis berhasil, kerusakan +100% | tusuk |
| **Celurit** | Sabit · Madura, Jawa Timur | 0,55 m (menengah) | 1,00× | 1,15× | 4 sabetan | **Kait Tarik**: serangan berat pembuka (lawan belum dikombo) mengait dan **menarik lawan mendekat** sampai ±0,95 m, lawan terhuyung | sabit |
| **Tombak** (lurus, berlekuk) | Tombak · Nusantara | 1,85 m (terpanjang) | 1,00× (pemulihan panjang) | 0,90× | 3 (tusuk, sabet landeyan, tusuk) | **Ujung Tombak**: kerusakan −50% bila lawan lebih dekat dari 1,5 m (lemah di jarak sangat dekat) | tusuk |
| **Sumpit** | Tiup · Dayak, Kalimantan | 1,60 m (tabung) | 1,00× | 1,15× | 2 tiupan | **Anak Sumpit**: serangan ringan & berat menembakkan anak sumpit (melesat ±7 m) yang **memperlambat** lawan 90 frame (laju jalan ×0,55); kerusakan −50% bila lawan lebih dekat dari 2 m. Serangan udara = tendangan | tiup |

**Statistik** (3 bar layar Pilih Senjata; dihitung dari `weapons.json` oleh `weaponStats` di `src/combat/weapons.js`). Aturan keseimbangan: **tidak ada senjata yang unggul di semua statistik** — tiap senjata kalah dari senjata lain setidaknya di satu bar (diperiksa otomatis oleh `npm run test:e2e`).

| Senjata | Jangkauan | Kecepatan (serangan ringan/dtk) | Kekuatan (rata-rata kerusakan ringan & berat) | Kombo |
|---|---|---|---|---|
| Tongkat Bambu | 1,48 m | 2,3 | 52 | 4 |
| Busur Perak | 0,65 m | 2,7 | 44 | 4 |
| Rantai Berbandul | 1,25 m | 1,9 | 57 | 3 |
| Selendang Besi | 1,90 m | 1,8 | 43 | 3 |
| Tangan Kosong | 0,12 m | 4,4 | 28 | 4 |
| Keris | 0,40 m | 3,5 | 35 | 4 |
| Kujang | 0,36 m | 2,5 | 48 | 4 |
| Golok | 0,48 m | 1,8 | 72 | 3 |
| Kerambit | 0,20 m | 4,2 | 27 | 5 |
| Mandau | 0,66 m | 2,1 | 54 | 4 |
| Rencong | 0,42 m | 3,2 | 39 | 4 |
| Badik | 0,30 m | 3,3 | 39 | 3 |
| Celurit | 0,55 m | 2,4 | 50 | 4 |
| Tombak | 1,85 m | 1,7 | 46 | 3 |
| Sumpit | 1,60 m (anak sumpit ±7 m) | 2,3 | 34 | 2 |

Bar jangkauan memakai skala logaritmik (`bar.jangkauan` = `[0.08, 2.0, "log"]`) agar senjata pendek tetap terbedakan (Tangan Kosong 0,12 m, kerambit 0,20 m). Jangkauan sumpit = panjang tabung; jarak tembak anak sumpit (±7 m) disebut di teks khususnya.

- Model senjata dibuat lewat kode (Shape, ExtrudeGeometry, LatheGeometry, dan sapuan tabung sepanjang kurva untuk gagang melengkung), 192–952 segitiga, cel-shading + garis tepi seperti petarung (proyektil anak sumpit tanpa garis tepi). Keris: bilah sempit dengan pangkal lebar yang asimetris (ganja), pamor keperakan berlapis (tekstur prosedural), hulu sedikit melengkung, varian lurus / luk 5 / luk 7. Kujang: bilah pipih melengkung dengan perut menonjol, ujung lancip, lekukan bergerigi di punggung, lubang kecil di badan bilah, gagang pendek. Golok: bilah tebal bermata satu yang melebar ke ujung, ujung sedikit melengkung, gagang kayu.
- Kerambit: bilah kecil melengkung seperti cakar dengan mata di sisi dalam lengkungan, gagang melengkung, cincin di ujung gagang; dipegang terbalik (bilah keluar dari sisi kelingking). Mandau: bilah panjang bermata satu yang sedikit melebar ke ujung, ujung serong, takik kecil di punggung dekat pangkal, ukiran sulur pada bilah (tekstur prosedural), hulu berukir yang melengkung di kepala dengan lilitan rotan dan simpai. Rencong: bilah lurus meruncing bermata satu dengan punggung lurus, lancip kecil di pangkal sisi mata, gagang bersiku (menekuk ±90° ke arah punggung bilah, menebal di siku), selut logam. Badik: bilah pendek bermata satu dengan perut menggembung di sisi mata dan punggung lurus, gagang melengkung ke arah mata, selut logam. Ukiran memakai pola sulur umum, bukan lambang atau motif khas daerah tertentu.
- Celurit: bilah besi melengkung seperti sabit besar (lengkung ±150°) dengan mata tajam di sisi dalam lengkungan, menyempit ke ujung yang lancip, selut logam, gagang kayu lurus. Tombak: mata tombak bermata dua berbentuk daun di ujung gagang kayu panjang (landeyan, sedikit menggembung di tengah), cincin logam di leher mata (methuk) dan di pangkal mata (sopal), tutup logam di ujung bawah gagang; varian **lurus** dan **berlekuk** (5 lekuk). Sumpit: tabung kayu panjang dan lurus berlubang di tengah, sedikit mengecil ke arah mulut tabung, dua ikatan cincin; anak sumpit = batang bambu kecil runcing dengan pangkal gabus.
- **Tangan Kosong**: tidak ada senjata — balutan kain krem dililit 4 kali dari pergelangan sampai buku jari di **kedua** tangan (`hand_r` dan `hand_l`, ukuran mengikuti tangan badan dasar), hanya tampilan permainan. Pukulan kiri (Tumbuk Kiri) memakai kapsul & jejak dari tangan kiri; tendangan memakai bola di ujung kaki.
- Senjata dipasang di tulang tangan model (`hand_r`; busur di `hand_l`; balutan Tangan Kosong di keduanya) atau di tangan karakter placeholder. Kapsul hitbox sepanjang bilah (kerambit & celurit: sepanjang tali busur lengkungan bilah; tombak: mata tombak). Sumpit tidak punya kapsul: anak sumpit lepas dari mulut tabung (1,9 m di depan badan); lawan yang sudah lebih dekat dari mulut tabung langsung kena.
- Jejak senjata: warna logam/kayu senjata (`warnaJejak`); senjata bawaan memakai warna cahaya ilmu pendekar. Jejak mandau diperpanjang melewati ujung bilah sesuai Tebasan Lebar.
- Bunyi prosedural per jenis senjata: hantaman kayu, tusukan, sabetan, bacokan berat, goresan cakar (kerambit), tebasan lebar (mandau), desing sabit (celurit), tiupan + desis anak sumpit (sumpit), debam tumpul pukulan & tendangan (Tangan Kosong); denting logam saat ditangkis (Tangan Kosong: tepukan tumpul).
- Serang Sisi dan Balas Tepis memunculkan tulisan **DARI SAMPING** / **DARI BELAKANG** / **BALAS TEPIS** dan aksen bunyi saat kena; Kait Tarik memunculkan **TERTARIK** (dengan bunyi tarikan dan debu terseret), Ujung Tombak / anak sumpit dari dekat **TERLALU DEKAT**, anak sumpit **LAMBAT** (lawan yang diperlambat mengeluarkan butir pucat).

## Kontrol

| Aksi | Sentuh (mendatar) | Keyboard |
|---|---|---|
| Gerak | Joystick virtual kiri (muncul di tempat jari menyentuh) | WASD / tombol panah |
| Lari cepat | Dorong joystick penuh | tahan Shift |
| Serang | **Serang** | J |
| Berat | **Berat** (Buto Alas: Cengkeram Banting; Naga Tirta: Sapuan Ekor; Genderuwo: Terkaman) | K |
| Lompat | **Lompat** (Serang di udara = tendangan jatuh). Damar Seta: tekan lagi di udara = lompatan kedua, tahan saat jatuh = melayang turun. Banaspati: tombol ini menjadi **Lesat** (arahkan dengan joystick; Serang selagi Lesat = Sambar Lesat) | Spasi |
| Jurus | **Jurus** | U |
| Tangkis / Tepis | tahan **Tangkis** | L (atau I) |
| Pamungkas | tombol **Pamungkas** muncul saat 3 bar penuh | O |
| Jeda | ❚❚ | Esc / P |
| Penghitung FPS | **FPS** | F |
| Ganti gaya tampilan | **Gaya 1/2/3** | V (atau URL `?gaya=N`) |
| Panel Setel (rasa pukulan & senjata) | **Setel** | T |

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

Semua karakter berbentuk manusia, termasuk Buto Alas dan Genderuwo, memakai model **Quaternius** (CC0, sumber di [CREDITS.md](CREDITS.md)) yang berbagi **satu rig humanoid** (65 tulang, nama tulang seperti `pelvis`, `spine_03`, `Head`, `hand_r`, `hand_l`, `thigh_r`, `calf_r`, `ball_r`). Hanya ada dua badan dasar; perbedaan antarkarakter dibuat lewat kode (lihat *Tampilan karakter lewat kode*). Pengecualiannya dua makhluk yang tidak berbentuk manusia, yang digambar dan digerakkan sepenuhnya oleh kode: **Banaspati** (bola api dan wajahnya: `src/characters/apiRig.js`, shader api berpita tanpa garis tepi; manusia api di Pamungkasnya memakai kerangka yang sama dengan pose dari kode) dan **Naga Tirta** (badan ular 27 ruas: gerak meliuk di `ularRig.js`, bentuk di `ularBadan.js`, cel-shading + garis tepi seperti petarung lain).

| Berkas | Isi |
|---|---|
| `assets/characters/pria.glb` | badan dasar pria (*Superhero_Male*, ≈225 KB) |
| `assets/characters/wanita.glb` | badan dasar wanita (*Superhero_Female*, ≈230 KB) |
| `assets/characters/rambut.glb` | rambut kaku untuk tulang `Head`: `cepak`, `cepakWanita`, `panjang` (≈70 KB) |
| `assets/animations/ual1.glb`, `ual2.glb` | 37 klip terpilih dari Universal Animation Library 1 & 2 (≈335 + 415 KB) |

- **Warna:** tekstur kulit/pakaian dalam asli dibuang. Setiap verteks diberi *wilayah tubuh* (kepala, badan, lengan, gelang, sabuk, rok, paha, betis, kaki, kerah, rambut, …) dan diwarnai dari palet karakter (`CLAUDE.md` §2) menurut `warnaBadan` di `characters.json` — cel-shading + garis tepi seperti gaya di `gaya.json`. Pemain 2 pada laga cermin memakai palet gelap.
- **Senjata buatan kode** dipasang di tulang tangan menurut `weapons.json` (`tulang` + `pegangan`): tongkat, keris, kujang, golok, mandau, rencong, badik, celurit, tombak, sumpit di `hand_r`; kerambit di `hand_r` dengan pegangan terbalik (rotasi `[-π/2, 0, π]`, bilah keluar dari sisi kelingking); busur di `hand_l`. Ukuran senjata tetap walau lengan karakter diskalakan.

### Tampilan karakter lewat kode

Semua diatur per karakter di `src/combat/data/characters.json` (kode di `src/characters/pakaian.js`):

- **`modelDasar`**: badan `pria`/`wanita`, proporsi `superhero`/`biasa`/`remaja` (preset skala tulang di `proporsi`), dan `rambut` (`cepak`, `cepakWanita`, `panjang`).
- **`skalaTulang`**: `tinggi` (seluruh badan), `bahu` (tulang selangka), `lengan`, `kaki`, `badan` (dada), `kepala`, dan untuk makhluk `lenganBawah` (lengan bawah & tangan) serta `telapak` (telapak kaki) — dikalikan dengan preset proporsi. Buto Alas: tinggi 1,58, bahu 1,26, kaki 0,88 (pendek), telapak 1,18. Tinggi panggul dikalibrasi ulang otomatis agar kaki tetap menapak.
- **`pakaian`**: potongan prosedural yang dipasang ke tulang — `kainJarik`, `sarung`, `celanaPangsi`, `kebaya`, `rompi`, `iket`, `blangkon`, `sanggul`, `kuncir`, `kepang`, `selendang`, `sabuk`, `gelang`, ditambah hiasan `liontin`, `pelindungBahu`, `kubahBahu`, `bintangRambut`, `rambutKasar`. Tiap potongan diukur dari bentuk badan pada pose ikat (penampang badan per ketinggian), lalu diberi bobot tulang: kain mengikuti panggul–paha–betis, ikat kepala, kuncir, dan sanggul mengikuti `Head`, kepang menjuntai dari `Head` ke punggung (`spine_03`), bagian bawah kebaya (peplum) mengikuti panggul & paha (badan & lengan kebaya = warna wilayah badan), rompi menyalin bobot kulit di bawahnya. Warna = slot palet (`warna`, `warna2`), motif kain `kotak`, `lereng`, `tepi`, `ceplok` (iket batik Damar), `tumpal` (deret segitiga di kaki jarik Ratri), atau `serat` (serat kulit kayu Buto Alas). Placeholder memakai bentuk sederhana yang setara.
- **Bagian tubuh makhluk** (`src/characters/pakaianMakhluk.js`, ditulis di daftar `pakaian` yang sama): `perut`, `wajahButo` (alis, hidung, rahang), `mataMelotot`, `taring`, `rambutGimbal`, `lumut`, `kainKulitKayu` (dua lapis bertepi koyak), `ikatAkar`, `gelangAkar`. Milik Genderuwo di `pakaianBulu.js`: rumpun bulu yang mengikuti bobot kulit badan, surai dengan ranting kering, wajah (alis, pipi, mulut menyeringai, gigi), mata menyala, cakar.
- **`kudaKuda`** (di atas klip animasi, setelah mixer): `rendah` (panggul turun, m), `lebar` (kaki melebar, m — IK dua tulang paha–betis, telapak tetap menapak), `condong` (badan condong ke depan, radian, dari `spine_01`), `bungkuk` (punggung membungkuk dari `spine_02/03`; leher & kepala diputar balik agar tetap menatap lawan), `kepala` (tengadah tambahan). Kuda-kuda penuh saat menapak, berkurang saat berlari atau terhuyung, hilang di udara dan saat rebah. Ikut dihitung saat kalibrasi hitbox senjata.
- **`statistik`**: `jalan` & `lari` (m/dtk), `lompat`, `berat` (ketahanan dorongan), `tempo` (pengali kecepatan serangan ringan & berat dari senjata — animasi ikut lebih cepat/lambat), `badan` (hurtbox: `jari`, `tinggi`, dan `bawah` untuk makhluk yang melayang).
- **Hitbox** serangan senjata = kapsul dari pangkal ke ujung bilah pada frame aktif (awal–tengah–akhir), digeser bila titik 60% bilah lebih dari 0,35 m dari offset di data serangan; tendangan = bola di ujung kaki; jari-jari tetap dari data.
- **Transisi halus**: perpindahan klip memakai *crossfade* (0,04–0,3 dtk per jenis, `transisi` di config). Serangan disinkronkan dengan data frame: pose benturan klip tepat di frame aktif pertama.
- **Cadangan:** bila berkas model/animasi tidak ada atau gagal dimuat, game otomatis memakai karakter placeholder prosedural (Buto Alas: raksasa sederhana; Genderuwo: raksasa berbulu sederhana; manusia api: boneka sederhana; Banaspati dan Naga Tirta tidak butuh berkas model).
- **Badan ular Naga Tirta** (`ularRig.js`): tiap keadaan (merayap, mematuk, menyapu, melilit, terkena) menentukan satu garis lintasan di tanah atau udara; 27 ruas badan mengejar garis itu dengan jarak antarruas yang tetap, sehingga liukannya mengikuti geraknya sendiri, bukan rekaman animasi.
- **Tanpa sentakan:** benda yang baru muncul di tengah aksi makhluk (manusia api, batang pohon, bongkah, bola api, ombak, kerikil) dibuat dan digambar sekali di awal laga (`game.gambarSekali`), supaya shader-nya tidak dirakit di tengah jurus.

### Peta klip → keadaan game

| Keadaan | Raka | Sekar |
|---|---|---|
| diam | Sword_Idle | Sword_Idle (dicerminkan: busur di depan) |
| jalan / lari | Walk_Loop / Sprint_Loop (kecepatan menyesuaikan, mundur = diputar balik) | sama |
| lompat / mendarat | NinjaJump_Idle_Loop / Jump_Land | sama |
| serangan ringan, berat, udara | menurut **kelas senjata** (tabel berikut) | sama |
| jurus / jarak jauh | Shield_OneShot / OverhandThrow | Spell_Simple_Shoot (lengan busur ke depan) |
| pamungkas | Sword_Attack (angkat → hantam) | Spell_Simple_Enter → Spell_Simple_Shoot |
| tangkis / tangkis terkena | Sword_Block (busur: ⇄) | sama |
| kena (terhuyung) | Hit_Chest / Hit_Head bergantian | sama |
| terpental / ditepis | Idle_Shield_Break | sama |
| terlempar → rebah | Hit_Knockback | sama |
| bangun | LayToIdle | sama |
| menang | Idle_Torch_Loop (senjata diangkat; busur: ⇄) | sama |
| kalah (waktu habis) | Fixing_Kneeling (berlutut) | sama |

Klip serangan per kelas senjata (`kelasSenjata` di config; diam = Sword_Idle, tangkis = Sword_Block untuk semua kelas):

| Kelas (senjata) | Ringan 1 → N | Berat | Udara |
|---|---|---|---|
| Tongkat (Tongkat Bambu) | Sword_Regular_A, Sword_Regular_B, Sword_Regular_C, Sword_Attack | Sword_Dash (ancang-ancang ditahan) | Sword_Attack |
| Busur (Busur Perak) | Sword_Regular_A ⇄, **tendangan** (Sword_Idle ⇄ + kaki diangkat kode), Melee_Hook ⇄, Sword_Regular_C ⇄ | Sword_Dash ⇄ + **tendangan** kode | NinjaJump_Idle_Loop + **tendangan** kode |
| Belati (Keris) | Punch_Cross, Punch_Jab ⇄, Sword_Regular_A, Melee_Hook — semuanya **tusukan**: bilah diarahkan ke depan oleh kode (`arahBilah`) | Sword_Regular_C (tusukan menerjang dari atas) | Sword_Attack (tikaman ke bawah) |
| Bilah kait (Kujang) | Sword_Regular_B, Sword_Regular_A, Sword_Regular_C (sabetan naik berputar), Sword_Regular_C (terjangan) | Melee_Hook (**kaitan** sambil menerjang) | Sword_Attack |
| Parang (Golok) | Sword_Attack (bacokan), Sword_Regular_B, Sword_Regular_C | Sword_Heavy_Combo (**tetakan** dari atas kepala, ancang-ancang ditahan) | Sword_Attack |
| Belati (Rencong) | sama dengan Keris (kelas yang sama) | sama | sama |
| Cakar (Kerambit) | Punch_Cross, Sword_Regular_B, Sword_Regular_C, Sword_Regular_A, Melee_Hook (kait penutup) — sayatan pendek beruntun | Sword_Dash (**terkam** menerjang) | Sword_Attack |
| Pedang (Mandau) | Sword_Regular_A, Sword_Regular_B, Sword_Regular_C, Sword_Regular_Combo 1,00–1,42 dtk (**tebasan melingkar** mendatar) | Sword_Heavy_Combo 0,10–0,80 dtk (**tebasan mendatar** setinggi pinggang) | Sword_Attack |
| Pisau (Badik) | Sword_Regular_B, Punch_Cross (**tikaman**, `arahBilah`), Sword_Regular_Combo 1,47–1,95 dtk (tikaman rendah menerjang, `arahBilah`) | Sword_Dash + `arahBilah` (tikaman menerjang) | Sword_Attack + `arahBilah` |
| Sabit (Celurit) | Sword_Regular_A, Sword_Regular_B, Sword_Regular_C (sambaran rendah), Sword_Attack (tetakan) | Melee_Hook (**kaitan** yang menarik lawan) | Sword_Attack |
| Tombak (Tombak) | Punch_Cross (**tusukan lurus**, `arahBilah`), Sword_Regular_B (sabetan landeyan), Sword_Regular_Combo 1,47–1,95 dtk (tusukan menerjang, `arahBilah`) | Sword_Dash + `arahBilah` (hujaman menerjang) | Sword_Attack + `arahBilah` (tusukan ke bawah) |
| Tiup (Sumpit) | Pistol_Shoot (**meniup**: lengan dibawa kode ke mulut lewat IK `mulut`, tabung lurus ke depan), dua kali | Pistol_Shoot + `mulut` (tiupan panjang, ancang-ancang ditahan) | NinjaJump_Idle_Loop + **tendangan** kode |
| Tangan Kosong (Tangan Kosong) | Punch_Jab (**Tumbuk Kiri**: kapsul & jejak dari tangan kiri), Punch_Cross (Tumbuk Kanan), **Tendang Sabit** (kaki kanan diangkat kode), Melee_Hook (Sodok Rusuk) | **Tendang Samping** (kaki diangkat kode) | NinjaJump_Idle_Loop + **tendangan menukik** kode |

⇄ = klip dicerminkan kiri↔kanan karena busur dipegang di tangan kiri. Tangan Kosong: diam = pose siaga (frame awal Punch_Jab, kepalan di depan wajah), menang = Idle_FoldArms_Loop.

Klip ilmu Damar & Ratri (keadaan lain sama dengan Raka; Pamungkas memakai `{ ancang, pukul, penutup }` yang dipilih adegan, jurus Ratri memakai dua klip `{ ancang, pukul, ganti }`):

| Pendekar | Jurus | Jarak jauh | Pamungkas |
|---|---|---|---|
| Damar Seta | Sword_Heavy_Combo 2,31–3,10 dtk (tebasan ke bawah saat meluncur) | Sword_Regular_C (sabetan melepas Sayat Angin) | Sword_Dash (ancang & lesatan) → Sword_Heavy_Combo 2,31–3,0 dtk (tebasan penutup); lompatan kedua = salto kode di atas NinjaJump_Idle_Loop |
| Ratri Kencana | Farm_PlantSeed 0,22–0,42 dtk (telapak ditarik) → Push_Loop (dua telapak didorong) | Spell_Simple_Enter (telapak mendorong Riak Tenaga) | OverhandThrow 0,1–0,3 dtk (telapak diangkat) → Farm_PlantSeed (menghantam lantai) → Push_Loop (hantaman telapak di udara) |

Klip Buto Alas (kelas `raksasa` untuk pukulan, `characters.buto` untuk keadaan lain; Banaspati dan Naga Tirta tidak memakai klip):

| Keadaan | Klip |
|---|---|
| diam / tangkis / menang | Zombie_Idle_Loop (ditegakkan `kudaKuda`) / Zombie_Idle_Loop + kedua lengan diangkat kode (`raih`) / Idle_Loop + kedua lengan terangkat (`raih`) |
| jalan / lari | Zombie_Walk_Fwd_Loop / Jog_Fwd_Loop |
| Gebuk Kanan, Gebuk Kiri, Hantam Palu, Timpa | OverhandThrow (kiri: dicerminkan) + `raih`: kepalan dibawa kode ke titik kena, karena lawannya jauh lebih pendek |
| Cengkeram Banting | OverhandThrow (ancang) → Push_Loop (kedua tangan menangkap) → OverhandThrow (`banting`: mengangkat lalu membanting) |
| Hentak Bumi / Lempar Bongkah | Sword_Regular_C (kaki diangkat lalu dihentakkan) / OverhandThrow |
| Amuk Alas | Idle_Loop (meraung) → Farm_Harvest (mencabut) → NinjaJump_Idle_Loop (melompat) → Sword_Regular_A & B (ayunan) → OverhandThrow (hantaman); kedua tangan digenggamkan ke batang oleh kode |

Klip Genderuwo (kelas `kera` untuk cakaran, `characters.genderuwo` untuk keadaan lain):

| Keadaan | Klip |
|---|---|
| diam / jalan / lari | Zombie_Idle_Loop / Walk_Loop / Jog_Fwd_Loop, dengan kedua tangan bertumpu pada buku jari lewat kode (`raih.langkah`: menapak bergantian seirama kaki) |
| tangkis / menang | Zombie_Idle_Loop / Idle_Loop + kedua lengan diangkat kode (`raih`) |
| Cakar Kanan, Cakar Kiri, Cakar Silang | Sword_Regular_A (kiri: dicerminkan), OverhandThrow + `raih`: tangan menyapu dari luar ke dalam |
| Terkaman / Tindih | Jump_Land (jongkok) → NinjaJump_Idle_Loop + kedua tangan terjulur → Jump_Land (menapak dengan keempat anggota badan) / NinjaJump_Idle_Loop + `raih` |
| Lempar Kerikil / Sambit Kelapa | Farm_PlantSeed (meraup) → OverhandThrow / OverhandThrow |
| Tumbuh Sekejap | Zombie_Idle_Loop, NinjaJump_Idle_Loop, Jog_Fwd_Loop, Idle_Loop, OverhandThrow, dan Jump_Land, semuanya dengan `raih`; ukuran badan diubah kode |

Semua petarung yang dililit Naga Tirta memakai `klipUmum.terlilit` (Hit_Chest + kedua lengan terjepit di sisi badan lewat kode).

**Klip yang tidak ada di pustaka** (memakai klip terdekat): tendangan (Tendang Lintang, Tendangan Komet, Tendang Meteor — kaki diangkat oleh kode di atas klip dasar), memanah/menarik tali busur (diganti Spell_Simple), kombo khusus tongkat (memakai klip pedang satu tangan), tusukan belati (klip pukulan + tangan diputar kode agar bilah keris menunjuk ke depan), kaitan senjata melengkung (Melee_Hook = pukulan kait), bacokan golok (klip pedang), **pegangan terbalik kerambit** (tidak ada klip pisau terbalik: klip pukulan/pedang biasa, bilah keluar dari sisi kelingking sehingga sayatan mengikuti ayunan lengan), **tikaman badik/rencong** (klip pukulan/pedang + `arahBilah`), **tebasan mandau** (potongan klip kombo pedang, bukan gerak khas mandau), **meniup sumpit** (tidak ada klip tangan ke mulut: Pistol_Shoot + IK lengan dua tulang di kode, `mulut` di config), **kait-tarik celurit** (Melee_Hook = pukulan kait; tarikan lawan dari kode), **tombak dua tangan** (tidak ada klip tombak: klip pukulan/pedang satu tangan + `arahBilah`), kuda-kuda khusus tiap senjata (semua memakai Sword_Idle), pose kalah khusus (diganti berlutut), **tendangan Tangan Kosong** (Tendang Sabit, Tendang Samping, tendangan menukik — kaki diangkat kode), **dorongan dua telapak** Tapak Dorong (Farm_PlantSeed → Push_Loop), **hantaman telapak ke lantai** Tapak Gunung (Farm_PlantSeed), dan untuk makhluk: **gebukan raksasa dari atas** (OverhandThrow + `raih`), **mencengkeram & membanting** (Push_Loop + OverhandThrow, badan lawan digerakkan kode), **hentakan kaki** (Sword_Regular_C), **mencabut & mengayun batang pohon dua tangan** (Farm_Harvest + klip pedang satu tangan, tangan kedua lewat IK), **berjalan dengan kedua tangan** (seluruhnya pose kode), **gerak kera** Genderuwo — berjalan bertumpu buku jari, mencakar, menerkam (klip jalan, pedang, dan lompat + `raih`) — dan **terlilit** (Hit_Chest + `raih`).

### Mengubah peta klip atau model

Semua diatur di `assets/models.config.json`: `klip` per karakter (keadaan, jurus, jarak jauh, Pamungkas) dan `kelasSenjata` (klip per kelas senjata) — nama klip + segmen waktu `mulai`/`dampak`/`akhir`, `cermin`, `tendang`, `arahBilah`, `raih` (pergelangan dibawa ke titik [kanan, atas, depan] m), `laju`; `modelDasar` & `rambut` (berkas + sumber), `transisi`, `hitbox`. Warna wilayah tubuh, pakaian, dan skala tulang ada di `characters.json`. Tulang & soket senjata ada di `weapons.json` (`tulang`, `pegangan`).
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
- `src/combat/data/weapons.json` — serangan ringan & berat per **kelas senjata** (kerusakan, frame awal/aktif/pulih, hitbox `offset` [kanan, atas, depan] + `radius`, **kelas** `ringan` / `berat`, `antisipasi`, dorongan, Tenaga, cancel) dan statistik tiap senjata (jangkauan, kecepatan, kerusakan, properti khusus, model, pegangan, warna jejak, bunyi).
- `src/combat/data/characters.json` — data semua pendekar dan makhluk: jurus, serangan jarak jauh, dan Pamungkas (format yang sama, kelas `pamungkas` untuk Pamungkas), serangan ringan & berat bawaan makhluk (`serangan`), super armor & pemulihan (`besar`), Lesat (`melayang`), statistik, tempo, kuda-kuda, tampilan, profil CPU.
- `src/combat/data/tantangan.json` — lima duel Jalur Tantangan: jenis lawan, peran, dan tingkat CPU (lihat [Jalur Tantangan](#jalur-tantangan)).
- `src/combat/data/common.json` — Tenaga, jendela Tepis, skala kombo, gravitasi, lama ronde.
- `src/combat/data/rasa-pukulan.json` — rasa pukulan per kelas: hit-stop, getaran & sentakan kamera, kecepatan serangan, input buffer, reaksi, ancang-ancang, jejak, percikan, cincin kejut, gerak lambat (lihat [Rasa pukulan](#rasa-pukulan)).

## Pengembangan

```bash
npm install
npm run dev          # server pengembangan (buka alamat jaringan di HP untuk uji langsung)
npm run build        # hasil di dist/
npm run test:e2e     # uji Chrome: 10 bagian yang berjalan bersamaan (±45 dtk); BAGIAN=makhluk,roster = sebagian saja
npm run imbang       # keseimbangan petarung: CPU vs CPU tiap pasangan (N=laga, TINGKAT=sulit,sedang, PARALEL=jumlah peramban; ±2 menit)
```

`npm run test:e2e` memakai **puppeteer-core** dengan Chrome di `$CHROME_PATH`. Uji dibagi menjadi bagian yang berdiri sendiri — `layar`, `model`, `senjata`, `roster`, `mekanik`, `pendekar`, `makhluk`, `tantangan`, `panel`, `laga` — masing-masing di Chrome sendiri (`PARALEL` = berapa yang bersamaan, `SKIP_BUILD=1` = memakai `dist/` yang ada, `LAMBAT=600` = menahan tiap gambar 600 md untuk meniru mesin lambat). Uji ini memeriksa: layar judul tanpa error konsol, tombol gaya, model Quaternius termuat (klip lengkap, senjata di `hand_r`/`hand_l`, hitbox dari tulang) dan cadangan placeholder bila berkas .glb tidak ada, tiap senjata & varian (keris, tombak) terpasang di tulang tangan model dan di tangan placeholder (≤ 1.500 segitiga, kapsul hitbox sepanjang bilah), layar Pilih Senjata (pratinjau berputar, teks info, 3 bar, varian keris, laga dimulai dengan senjata pilihan, CPU memilih acak), keseimbangan (tabel statistik; tidak ada senjata yang unggul di semua statistik), kombo keris 4 / kujang 4 / golok 3 / kerambit 5 / mandau 4 / rencong 4 / badik 3 dengan bunyinya, Serang Balik keris, Kaitan kujang, Pecah Tangkis golok, Tebasan Lebar mandau (jari-jari ×1,45, jangkauan kena lebih jauh), Serang Sisi rencong (+50% dari samping/belakang, tanpa bonus dari depan), Balas Tepis badik (+100% hanya untuk pukulan pertama dalam jendela), kombo celurit 4 / tombak 3 / sumpit 2 tiupan dengan bunyinya, Kait Tarik celurit (lawan tertarik dari 1,9 m ke ±0,95 m, tidak menarik di tengah kombo), Ujung Tombak (kerusakan ×0,5 dari jarak sangat dekat), anak sumpit (kena dari 5 m, lawan diperlambat 90 frame dengan laju jalan ×0,55, dari dekat ×0,5, ditangkis tanpa lambat), rantai 4 pukulan (terhuyung, hit-stop 50 ms), serangan berat (ancang-ancang, 90 ms, terpental), input buffer (dan penggeser buffer 0/6 frame), penggeser kecepatan serangan, cancel ringan → jurus, Tepis, tangkis biasa, Pamungkas sinematik (150 ms, terlempar → rebah → bangun), hit-stop nyata 50/90/150 ms ≈ 3/6/9 frame, gerak lambat pukulan penentu, Panel Setel (laga berhenti, penggeser senjata, Salin Nilai, Bawaan), Panah Rasi 3 panah, roster (semua petarung di `characters.json` termuat sebagai model dan sebagai placeholder dengan senjata bawaannya; palet = tabel `CLAUDE.md` §2; `?roster=siluet`: siluet tiap pasangan petarung harus cukup berbeda — tumpang-tindih (IoU) < 0,7 di tampak depan dan samping, tabel ukuran & IoU dicetak), tiap petarung (jurus, jarak jauh, dan Pamungkas kena; tabel statistik petarung dicetak), ilmu peringan Damar (lompatan kedua lebih tinggi & lebih lama, melayang di puncak dan turun pelan saat Lompat ditahan; pendekar lain tidak bisa lompat ganda), Tapak Daun Jatuh dari udara (kena), gelombang Tapak Dorong Ratri (kena & mendorong lawan dari 4,3 m, meleset dari 5,2 m), Tumbuk Kiri Tangan Kosong (kapsul dari tangan kiri), Ayunan Putar rantai (kena lawan di belakang badan), Lentur selendang (35% tembus tangkisan), Langkah Kabut (larut & kebal, muncul ±1,1 m di samping lawan, memukul), Kabut Merayap (memperlambat lawan), makhluk (tab Makhluk & teks info sesuai naskah, tanpa Pilih Senjata, hurtbox; Buto Alas: super armor terhadap serangan ringan, terpental oleh serangan berat, tumbang oleh dua serangan berat, bangun lebih lama, Cengkeram Banting menembus tangkisan dan digagalkan Tepis atau lompatan, gelombang Hentak Bumi kena dari dekat, meleset dari jauh, bisa dilompati; kamera menjauh; Banaspati: melayang tanpa melompat, Lesat menghindari Hentak Bumi, Sambar Lesat, bola api pengejar, manusia api terbalik yang berjalan dengan tangan; Naga Tirta: Sapuan Ekor menjatuhkan, bisa dilompati dan ditangkis, Lilitan Naga menembus tangkisan dan digagalkan Tepis atau lompatan, Penjaga Gerbang; Genderuwo: super armor, Terkaman kena dari ±4 m dan lolos dengan berlari ke samping, Lempar Kerikil kena lawan yang diam dan meleset bila ia berpindah, Tumbuh Sekejap mengembalikan ukuran badan; gelanggang bersih lagi setelah adegan, juga bila laga diulang di tengahnya), Jalur Tantangan (susunan lima duel, makhluk terkunci, alur pilih → jalur → duel → hasil, kalah mengulang duel yang sama, makhluk terbuka setelah dikalahkan, kemajuan bertahan setelah halaman dimuat ulang, dua jalur membuka keempat makhluk, tingkat CPU naik tiap duel, `?buka=semua` tidak menulis apa pun, penyimpanan yang ditolak atau rusak tidak menghentikan mode), dan satu ronde CPU vs CPU (senjata acak) sampai selesai. Mode uji juga bisa dibuka manual: `?autotest=1&speed=4&rounds=1`; tambahkan `&s1=keris&k1=luk7&s2=golok` untuk memilih senjata (`acak` = bawaan uji).

### Struktur

```
src/core        mesin, loop 60 Hz, kamera, input (buffer), tabrakan, arena, gaya, fps/kualitas, kemajuan Jalur Tantangan (tantangan.js)
src/combat      petarung, sistem serangan, proyektil, Pamungkas (makhluk: adeganMakhluk.js, adeganNaga.js, adeganGenderuwo.js), CPU, tuning.js (nilai rasa pukulan), weapons.js (senjata), data/*.json
src/characters  roster (dari characters.json), palet, pakaian prosedural & skala tulang, bagian tubuh makhluk (pakaianMakhluk.js, pakaianBulu.js), rig api Banaspati (apiRig.js), rig ular Naga Tirta (ularRig.js, ularBadan.js), rig placeholder, animator pose, pose kelas senjata, model senjata prosedural, pemuat model GLTF (klip, transisi, warna, kuda-kuda, senjata, hitbox)
src/ui          layar menu, Pilih Senjata (pratinjau 3D), HUD, kontrol sentuh, Panel Setel, mode uji roster (rosterView.js), CSS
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

**Sudah jadi (Tahap 1 + poles Tahap 2):** 6 pendekar (Raka Wisesa, Sekar Lintang, Bara Geni, Nyi Kabut, Damar Seta, Ratri Kencana) dan 4 makhluk cerita rakyat Jawa (Buto Alas, Banaspati, Naga Tirta, Genderuwo) dari roster `characters.json` dengan mode uji `?roster=siluet` dan uji keseimbangan `npm run imbang`, 1 arena (Hutan Bambu Senja), seluruh sistem pertarungan, kontrol sentuh & keyboard, CPU 3 tingkat, mode Jalur Tantangan (5 duel, kunci makhluk, kemajuan tersimpan), Latihan & Tonton, layar judul/pilih/arena/hasil/jeda, cel-shading + garis tepi inverted hull, 3 gaya visual dari satu file konfigurasi, model Quaternius beranimasi (37 klip, warna dari palet, pakaian prosedural, senjata di tulang tangan), 15 senjata (Tongkat Bambu, Busur Perak, Rantai Berbandul, Selendang Besi, Tangan Kosong, Keris lurus/luk 5/luk 7, Kujang, Golok, Kerambit, Mandau, Rencong, Badik, Celurit, Tombak lurus/berlekuk, Sumpit) dengan layar Pilih Senjata, rasa pukulan per kelas (hit-stop 50/90/150 ms, ancang-ancang, reaksi terhuyung/terpental/terlempar, gerak lambat) + Panel Setel, kamera halus anti-tembus, FPS & kualitas adaptif, audio prosedural, uji e2e, GitHub Pages.

**Belum:** arena Dermaga Malam, makhluk lain, klip tendangan, memanah, dorongan dua telapak, gerak raksasa & gerak kera asli, audio CC0, mode 2 pemain, pembungkus Android.
