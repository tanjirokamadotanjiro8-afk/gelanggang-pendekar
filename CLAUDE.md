# CLAUDE.md — Aturan Proyek "Gelanggang Pendekar"

File ini WAJIB dibaca dan dipatuhi di setiap sesi kerja pada repositori ini.

## 1. Orisinalitas (aturan mutlak)

- Semua karakter, nama, jurus, perguruan, dunia (Nusa Candra), desain visual, musik, dan efek adalah **ciptaan baru**.
- **Dilarang** meniru karakter, logo, simbol, ikat kepala/lambang desa, istilah khas (mis. nama teknik, sistem energi, gelar), pose khas, palet ikonik, atau gaya khas waralaba anime/game mana pun.
- Istilah permainan memakai bahasa Indonesia sendiri: *Tenaga* (bar energi), *Jurus* (teknik 1 bar), *Pamungkas* (teknik 3 bar), *Tepis* (tangkis tepat waktu), *Perguruan* (aliran).
- Audio prosedural dibuat sendiri dengan Web Audio API. Berkas audio dari luar hanya boleh jika berlisensi **CC0** dan diletakkan di `assets/audio/` dengan sumbernya dicatat di `assets/audio/CREDITS.md`.
- Model 3D dari luar hanya boleh jika berlisensi CC0 (mis. Quaternius) dan diwarnai ulang sesuai palet di bawah — jangan memakai model yang meniru karakter yang sudah ada.
- Tahap 2 (poles): **jangan menambah karakter atau arena baru.**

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

## 3. Garis tepi (inverted hull)

- Metode: salinan mesh dengan `BackSide`, verteks didorong sepanjang normal yang dihaluskan (`src/fx/toon.js`).
- Warna garis: `#14110F` (hitam hangat).
- Ketebalan baku (varian **A Klasik**): **0,022 satuan dunia** untuk karakter, **0,035** untuk lingkungan (pengali lingkungan 1,6×).
- Varian uji gaya: **B Tebal** 0,036, **C Halus** 0,012. Jangan keluar dari rentang 0,010–0,040.
- Proyektil dan partikel tidak diberi garis tepi.

## 4. Bayangan toon — tepat 3 tingkat

- Semua permukaan padat memakai `MeshToonMaterial` dengan `gradientMap` 3 piksel, `NearestFilter`.
- Tingkat baku (A Klasik): **gelap 0,42 · tengah 0,72 · terang 1,00**.
- Varian B Tebal: 0,30 · 0,66 · 1,00 (kontras tinggi). Varian C Halus: 0,55 · 0,80 · 1,00.
- Tidak boleh lebih atau kurang dari 3 tingkat. Bayangan jatuh memakai bayangan cakram sederhana (blob) di bawah petarung.

## 5. Cahaya

- **Cahaya utama**: `DirectionalLight` hangat `#FFD2A0`, datang dari **barat-laut atas** — arah vektor posisi **(-0,55; 0,70; 0,45)** (ternormalisasi), elevasi ±45°, seperti matahari senja rendah.
- Cahaya isi: `HemisphereLight` langit `#FFB98A` / tanah `#3B2A3A`.
- Saat Pamungkas: latar menggelap lewat kabut dan peredupan langit; petarung tetap terang (material petarung `fog: false`).

## 6. Kinerja (HP Android kelas menengah)

- Target 60 fps. Pixel ratio maksimal 1,5.
- Bila fps turun: kurangi efek dulu (partikel → jejak → daun → pixel ratio). **Jangan** mengorbankan respons kontrol: logika selalu berjalan dengan langkah tetap 60 Hz dan input buffer 6 frame.
- Partikel memakai instancing; tidak ada mesin fisika berat.

## 7. Struktur kode

- `src/core` mesin, kamera, input, arena, render. `src/combat` petarung, data serangan (JSON), CPU. `src/characters` definisi, palet, rig, pemuat model. `src/ui` layar & HUD. `src/fx` toon, partikel, jejak, audio.
- Data serangan diseimbangkan di `src/combat/data/*.json`, bukan di kode.
- Penggantian model cukup lewat `assets/models.config.json`.
- Commit per bagian/poin; perbarui README bila perilaku berubah.
