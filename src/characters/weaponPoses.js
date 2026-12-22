// Pose rig placeholder (cadangan bila model Quaternius tidak ada) per KELAS senjata (weapons.json → kelas).
// Pose ditulis sebagai timpaan sebagian di atas pose siaga karakter (serangan darat) atau pose lompat (air),
// sehingga satu set pose senjata dapat dipakai karakter mana pun. Senjata di tangan placeholder searah lengan bawah (−Y).
// Tongkat & busur = pose lama Raka & Sekar (tidak berubah); kelas lain = tangan kanan.
// Cakar (Kerambit) dipegang terbalik: bilah searah lengan bawah ke arah siku (soket peganganPlaceholder).
// Tiup (Sumpit): tabung di depan wajah lewat tekukan pergelangan (handR), anak sumpit lepas dari mulut tabung.
// Tangan Kosong: balutan kain di kedua tangan; pukulan kiri memakai tangan kiri (serangan bertanda tangan: kiri).
// Raksasa (makhluk besar, tanpa senjata): gebukan kepalan dari atas; heavy.angkat & heavy.banting = mengangkat lalu
// membanting lawan yang dicengkeram.
// Kera (Genderuwo, tanpa senjata): cakaran menyilang di depan badan yang bungkuk; heavy = berjongkok lalu menerkam.

const CLASS_POSES = {
  tongkat: {
    anims: {
      light1: {
        windup: { twist: 0.9, chest: [0, 0.3, 0], uArmR: [-0.2, 0, -1.35], lArmR: [-0.4, 0, 0], handR: [0, 0, 0.6] },
        strike: { twist: -0.6, chest: [0.1, -0.3, 0], uArmR: [-1.5, 0, 0.5], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.9], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: 0.5, uArmR: [-0.3, 0, -0.3], lArmR: [-1.7, 0, 0], handR: [-0.2, 0, 0], lean: -0.08 },
        strike: { twist: -0.2, lean: 0.15, uArmR: [-1.55, 0, 0], lArmR: [-0.05, 0, 0], handR: [-1.5, 0, 0], uArmL: [-1.3, 0, 0.2], lArmL: [-0.3, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.4, 0, -0.1] },
      },
      light3: {
        windup: { twist: -0.8, uArmR: [-1.4, 0, 0.6], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.8] },
        strike: { twist: 1.6, y: -0.15, uArmR: [-0.6, 0, -1.5], lArmR: [-0.1, 0, 0], handR: [0, 0, 1.0], thighL: [-0.7, 0, 0.3], shinL: [0.8, 0, 0] },
      },
      light4: {
        windup: { y: 0.05, lean: -0.25, uArmR: [-3.0, 0, -0.2], lArmR: [-0.6, 0, 0], handR: [-0.5, 0, 0], uArmL: [-2.8, 0, 0.2], lArmL: [-0.6, 0, 0] },
        strike: { y: -0.25, lean: 0.4, uArmR: [-1.3, 0, -0.1], lArmR: [-0.1, 0, 0], handR: [-0.6, 0, 0], uArmL: [-1.2, 0, 0.2], lArmL: [-0.2, 0, 0], thighL: [-1.0, 0, 0.1], shinL: [0.9, 0, 0], thighR: [0.5, 0, -0.1] },
      },
      heavy: {
        windup: { y: 0.0, twist: 0.7, lean: -0.35, chest: [-0.2, 0.4, 0], uArmR: [-2.9, 0, -0.6], lArmR: [-0.9, 0, 0], handR: [-0.6, 0, 0], uArmL: [-2.6, 0, 0.5], lArmL: [-0.8, 0, 0], thighR: [0.4, 0, -0.1] },
        strike: { y: -0.32, twist: -0.3, lean: 0.55, uArmR: [-1.2, 0, 0.1], lArmR: [0, 0, 0], handR: [-0.7, 0, 0], uArmL: [-1.1, 0, 0.1], lArmL: [-0.1, 0, 0], thighL: [-1.2, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.7, 0, -0.1], shinR: [0.2, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0], lArmR: [0, 0, 0], handR: [-0.8, 0, 0], thighR: [-1.2, 0, 0], shinR: [0.2, 0, 0] },
      },
    },
  },
  busur: {
    anims: {
      light1: {
        windup: { twist: 0.6, uArmL: [-0.5, 0, 1.3], lArmL: [-0.3, 0, 0] },
        strike: { twist: -0.8, uArmL: [-1.5, 0, -0.5], lArmL: [-0.1, 0, 0], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { lean: -0.15, twist: -0.3, thighR: [0.4, 0, -0.1], shinR: [1.5, 0, 0], uArmL: [-0.4, 0, 0.6] },
        strike: { lean: -0.3, twist: -0.5, thighR: [-1.6, 0, -0.1], shinR: [0.05, 0, 0], footR: [0.4, 0, 0], uArmL: [-0.2, 0, 1.0], uArmR: [0.2, 0, -0.9] },
      },
      light3: {
        windup: { twist: -1.0, uArmL: [-1.4, 0, -0.6], lArmL: [-0.2, 0, 0] },
        strike: { twist: 0.7, uArmL: [-1.2, 0, 1.4], lArmL: [-0.1, 0, 0], thighR: [-0.5, 0, -0.1], shinR: [0.4, 0, 0] },
      },
      light4: {
        windup: { y: -0.15, twist: 1.0, uArmL: [-0.4, 0, 1.5], lArmL: [-0.1, 0, 0], uArmR: [-0.4, 0, -1.4] },
        strike: { y: -0.2, twist: -2.4, uArmL: [-1.3, 0, -0.3], lArmL: [0, 0, 0], uArmR: [-0.3, 0, -1.4], thighL: [-0.8, 0, 0.4], shinL: [0.7, 0, 0] },
      },
      heavy: {
        windup: { y: 0.05, lean: -0.3, twist: 0.4, thighR: [0.6, 0, -0.1], shinR: [1.9, 0, 0], thighL: [-0.4, 0, 0.1], shinL: [0.5, 0, 0], uArmL: [-0.2, 0, 1.1], uArmR: [-0.2, 0, -1.1] },
        strike: { y: 0.15, lean: -0.55, twist: -0.4, thighR: [-1.8, 0, 0], shinR: [0, 0, 0], footR: [0.5, 0, 0], thighL: [0.3, 0, 0.1], shinL: [1.2, 0, 0], uArmL: [0.4, 0, 1.3], uArmR: [0.4, 0, -1.3] },
      },
      air: {
        windup: { thighR: [0.2, 0, 0], shinR: [2.0, 0, 0] },
        strike: { lean: 0.45, thighR: [-1.3, 0, 0], shinR: [0.1, 0, 0], footR: [0.4, 0, 0], uArmL: [-0.2, 0, 1.2] },
      },
    },
  },
  // Rantai (Rantai Berbandul): sabetan kanan→kiri & balik, hantaman bandul dari atas; Ayunan Putar = lengan terentang
  // ke samping (badan diputar 360° oleh rig, rantai lentur lurus saat menyerang).
  rantai: {
    siaga: { uArmR: [-0.35, 0, -0.35], lArmR: [-0.5, 0, 0], handR: [0, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.8, uArmR: [-0.4, 0, -1.3], lArmR: [-0.3, 0, 0], handR: [0, 0, 0.5] },
        strike: { twist: -0.6, uArmR: [-1.5, 0, 0.6], lArmR: [-0.1, 0, 0], handR: [0, 0, -0.6], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: -0.7, uArmR: [-1.4, 0, 0.7], lArmR: [-0.3, 0, 0] },
        strike: { twist: 0.7, uArmR: [-1.4, 0, -1.2], lArmR: [-0.1, 0, 0], handR: [0, 0, 0.5], thighL: [-0.5, 0, 0.1], shinL: [0.4, 0, 0] },
      },
      light3: {
        windup: { lean: -0.25, uArmR: [-3.0, 0, -0.2], lArmR: [-0.5, 0, 0] },
        strike: { y: -0.2, lean: 0.35, uArmR: [-1.2, 0, -0.1], lArmR: [-0.1, 0, 0], handR: [-0.6, 0, 0], thighL: [-0.9, 0, 0.1], shinL: [0.8, 0, 0] },
      },
      heavy: {
        windup: { twist: 0.9, y: -0.05, uArmR: [-0.6, 0, -1.5], lArmR: [-0.2, 0, 0], handR: [0, 0, 0] },
        strike: { twist: 0, y: -0.15, uArmR: [-0.2, 0, -1.55], lArmR: [0, 0, 0], handR: [0, 0, 0], uArmL: [-0.2, 0, 1.2], thighL: [-0.5, 0, 0.3], shinL: [0.6, 0, 0], thighR: [-0.3, 0, -0.3], shinR: [0.5, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0], lArmR: [0, 0, 0], handR: [-0.8, 0, 0], thighR: [-1.2, 0, 0], shinR: [0.2, 0, 0] },
      },
    },
  },
  // Selendang (Selendang Besi): kibasan kanan & balik, sabetan lebar, lecutan dari atas kepala; selendang lentur
  // diarahkan rig ke ujung kapsul hitbox saat menyerang.
  selendang: {
    siaga: { uArmR: [-0.4, 0, -0.25], lArmR: [-0.7, 0, 0], handR: [0, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.7, uArmR: [-0.6, 0, -1.2], lArmR: [-0.4, 0, 0], handR: [0, 0, 0.4] },
        strike: { twist: -0.5, uArmR: [-1.5, 0, 0.5], lArmR: [-0.1, 0, 0], handR: [0, 0, -0.5], thighL: [-0.5, 0, 0.1], shinL: [0.4, 0, 0] },
      },
      light2: {
        windup: { twist: -0.6, uArmR: [-1.4, 0, 0.6], lArmR: [-0.3, 0, 0] },
        strike: { twist: 0.6, uArmR: [-1.4, 0, -1.1], lArmR: [-0.1, 0, 0], handR: [0, 0, 0.4], thighL: [-0.4, 0, 0.1], shinL: [0.4, 0, 0] },
      },
      light3: {
        windup: { twist: 0.9, uArmR: [-0.5, 0, -1.5], lArmR: [-0.2, 0, 0] },
        strike: { twist: -0.7, lean: 0.15, uArmR: [-1.55, 0, 0.7], lArmR: [0, 0, 0], handR: [0, 0, -0.4], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      heavy: {
        windup: { lean: -0.2, uArmR: [-3.0, 0, -0.3], lArmR: [-0.6, 0, 0], uArmL: [-0.8, 0, 0.6] },
        strike: { y: -0.12, lean: 0.3, uArmR: [-1.3, 0, -0.1], lArmR: [-0.1, 0, 0], handR: [-0.5, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.7, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0], lArmR: [0, 0, 0], handR: [-0.8, 0, 0], thighR: [-1.2, 0, 0], shinR: [0.2, 0, 0] },
      },
    },
  },
  // Belati (Keris): empat tusukan cepat lurus ke depan, tusukan terjang untuk serangan berat.
  belati: {
    siaga: { uArmR: [-0.7, 0, -0.2], lArmR: [-1.25, 0, 0], handR: [-0.45, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.4, uArmR: [-0.6, 0, -0.3], lArmR: [-1.7, 0, 0], handR: [0, 0, 0] },
        strike: { twist: -0.3, lean: 0.12, uArmR: [-1.55, 0, 0.05], lArmR: [-0.05, 0, 0], handR: [-0.1, 0, 0], thighL: [-0.7, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: 0.6, uArmR: [-0.3, 0, -0.5], lArmR: [-1.9, 0, 0], handR: [0, 0, 0] },
        strike: { twist: -0.5, lean: 0.15, uArmR: [-1.35, 0, 0.25], lArmR: [0, 0, 0], handR: [-0.1, 0, 0], thighL: [-0.7, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light3: {
        windup: { twist: 0.3, y: -0.1, uArmR: [-0.2, 0, -0.2], lArmR: [-1.2, 0, 0] },
        strike: { y: -0.2, lean: 0.25, uArmR: [-1.2, 0, 0.1], lArmR: [-0.1, 0, 0], handR: [0.2, 0, 0], thighL: [-1.0, 0, 0.1], shinL: [0.9, 0, 0] },
      },
      light4: {
        windup: { twist: 0.8, lean: -0.1, uArmR: [-0.4, 0, -0.6], lArmR: [-2.0, 0, 0] },
        strike: { twist: -0.6, lean: 0.35, y: -0.15, uArmR: [-1.6, 0, 0.1], lArmR: [0, 0, 0], thighL: [-1.1, 0, 0.1], shinL: [0.8, 0, 0], thighR: [0.6, 0, -0.1] },
      },
      heavy: {
        windup: { twist: 0.9, lean: -0.25, uArmR: [-0.3, 0, -0.9], lArmR: [-2.2, 0, 0], uArmL: [-1.2, 0, 0.4] },
        strike: { twist: -0.5, lean: 0.5, y: -0.25, uArmR: [-1.6, 0, 0.05], lArmR: [0, 0, 0], uArmL: [-0.4, 0, 0.9], thighL: [-1.2, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.8, 0, -0.1] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.8, 0, 0] },
        strike: { lean: 0.5, uArmR: [-0.9, 0, 0], lArmR: [0, 0, 0], handR: [-0.6, 0, 0] },
      },
    },
  },
  // Bilah kait (Kujang): sabetan melengkung; serangan berat = kaitan rendah yang menjatuhkan.
  bilahKait: {
    siaga: { uArmR: [-0.65, 0, -0.3], lArmR: [-1.1, 0, 0], handR: [-0.3, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.8, uArmR: [-0.3, 0, -1.3], lArmR: [-0.5, 0, 0], handR: [0, 0, 0.4] },
        strike: { twist: -0.6, uArmR: [-1.45, 0, 0.6], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.6], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: -0.6, uArmR: [-1.4, 0, 0.7], lArmR: [-0.3, 0, 0], handR: [0, 0, -0.5] },
        strike: { twist: 0.7, uArmR: [-0.8, 0, -1.3], lArmR: [-0.1, 0, 0], handR: [0, 0, 0.6] },
      },
      light3: {
        windup: { twist: 0.4, y: -0.1, uArmR: [0.2, 0, -0.4], lArmR: [-0.3, 0, 0] },
        strike: { twist: -0.4, lean: 0.05, uArmR: [-2.2, 0, 0.3], lArmR: [-0.2, 0, 0], thighL: [-0.5, 0, 0.1], shinL: [0.4, 0, 0] },
      },
      light4: {
        windup: { lean: -0.2, uArmR: [-2.8, 0, -0.5], lArmR: [-0.6, 0, 0] },
        strike: { lean: 0.35, y: -0.2, uArmR: [-1.0, 0, 0.5], lArmR: [0, 0, 0], thighL: [-0.9, 0, 0.1], shinL: [0.8, 0, 0] },
      },
      heavy: {
        windup: { twist: 0.9, y: -0.05, uArmR: [-0.6, 0, -1.2], lArmR: [-0.8, 0, 0] },
        strike: { y: -0.45, lean: 0.45, twist: -0.7, uArmR: [-0.9, 0, 0.7], lArmR: [-0.5, 0, 0], handR: [0, 0, -0.9], thighL: [-1.3, 0, 0.3], shinL: [1.5, 0, 0], thighR: [0.3, 0, -0.3], shinR: [1.2, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.9, 0, -0.4], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.45, uArmR: [-0.9, 0, 0.4], lArmR: [0, 0, 0] },
      },
    },
  },
  // Parang (Golok): bacokan lebar yang berat; serangan berat = tetakan dari atas kepala.
  parang: {
    siaga: { uArmR: [-0.55, 0, -0.35], lArmR: [-1.0, 0, 0], handR: [-0.3, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 1.0, chest: [0, 0.3, 0], uArmR: [-0.4, 0, -1.5], lArmR: [-0.6, 0, 0] },
        strike: { twist: -0.7, uArmR: [-1.5, 0, 0.6], lArmR: [-0.1, 0, 0], handR: [0, 0, -0.8], thighL: [-0.7, 0, 0.1], shinL: [0.6, 0, 0] },
      },
      light2: {
        windup: { twist: -0.8, uArmR: [-1.5, 0, 0.8], lArmR: [-0.2, 0, 0] },
        strike: { twist: 0.9, uArmR: [-0.7, 0, -1.4], lArmR: [-0.1, 0, 0] },
      },
      light3: {
        windup: { y: 0.05, lean: -0.3, uArmR: [-3.0, 0, -0.2], lArmR: [-0.7, 0, 0], uArmL: [-2.6, 0, 0.3], lArmL: [-0.7, 0, 0] },
        strike: { y: -0.3, lean: 0.45, uArmR: [-1.2, 0, 0], lArmR: [0, 0, 0], handR: [-0.6, 0, 0], uArmL: [-1.1, 0, 0.2], lArmL: [-0.2, 0, 0], thighL: [-1.1, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.5, 0, -0.1] },
      },
      heavy: {
        windup: { twist: 0.6, lean: -0.4, chest: [-0.2, 0.4, 0], uArmR: [-3.0, 0, -0.7], lArmR: [-1.0, 0, 0], handR: [-0.6, 0, 0], uArmL: [-2.4, 0, 0.6], lArmL: [-0.8, 0, 0], thighR: [0.4, 0, -0.1] },
        strike: { y: -0.35, twist: -0.3, lean: 0.6, uArmR: [-1.1, 0, 0.1], lArmR: [0, 0, 0], handR: [-0.8, 0, 0], uArmL: [-1.0, 0, 0.2], lArmL: [-0.1, 0, 0], thighL: [-1.2, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.7, 0, -0.1], shinR: [0.2, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.9, 0, -0.2], lArmR: [-0.6, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0], lArmR: [0, 0, 0], handR: [-0.8, 0, 0] },
      },
    },
  },
  // Cakar (Kerambit): genggaman terbalik — lima sayatan & kaitan pendek tangan kanan; berat = terkaman.
  cakar: {
    siaga: { uArmR: [-0.9, 0, -0.25], lArmR: [-1.6, 0, 0], handR: [0.2, 0, 0], uArmL: [-0.8, 0, 0.25], lArmL: [-1.5, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.5, uArmR: [-0.6, 0, -0.4], lArmR: [-1.9, 0, 0] },
        strike: { twist: -0.4, lean: 0.12, uArmR: [-1.5, 0, 0.15], lArmR: [-0.3, 0, 0], handR: [0.4, 0, 0], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: -0.6, uArmR: [-1.3, 0, 0.7], lArmR: [-0.6, 0, 0] },
        strike: { twist: 0.6, uArmR: [-1.0, 0, -1.1], lArmR: [-0.4, 0, 0], handR: [0, 0, 0.5] },
      },
      light3: {
        windup: { twist: 0.4, y: -0.08, uArmR: [-0.3, 0, -0.6], lArmR: [-1.4, 0, 0] },
        strike: { twist: -0.5, y: -0.18, lean: 0.25, uArmR: [-1.0, 0, 0.4], lArmR: [-0.3, 0, 0], thighL: [-0.9, 0, 0.1], shinL: [0.8, 0, 0] },
      },
      light4: {
        windup: { twist: 0.8, uArmR: [-0.5, 0, -1.2], lArmR: [-0.9, 0, 0] },
        strike: { twist: -0.7, uArmR: [-1.4, 0, 0.7], lArmR: [-0.3, 0, 0], handR: [0, 0, -0.5], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light5: {
        windup: { twist: 1.0, lean: -0.1, uArmR: [-0.4, 0, -1.4], lArmR: [-1.4, 0, 0] },
        strike: { twist: -0.9, lean: 0.35, y: -0.12, uArmR: [-1.4, 0, 0.9], lArmR: [-0.6, 0, 0], thighL: [-1.0, 0, 0.2], shinL: [0.9, 0, 0], thighR: [0.5, 0, -0.1] },
      },
      heavy: {
        windup: { y: -0.15, lean: 0.1, twist: 0.6, uArmR: [-0.4, 0, -0.9], lArmR: [-1.8, 0, 0], uArmL: [-0.6, 0, 0.7], thighL: [-0.6, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.2, 0, -0.1], shinR: [1.0, 0, 0] },
        strike: { y: -0.2, lean: 0.55, twist: -0.6, uArmR: [-1.6, 0, 0.4], lArmR: [-0.2, 0, 0], uArmL: [-0.3, 0, 1.0], thighL: [-1.3, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.8, 0, -0.1] },
      },
      air: {
        windup: { uArmR: [-2.6, 0, -0.5], lArmR: [-1.2, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0.4], lArmR: [-0.3, 0, 0] },
      },
    },
  },
  // Pedang (Mandau): tebasan lebar mendatar; Tebas Melingkar berputar; berat = sapuan mendatar rendah.
  pedang: {
    siaga: { uArmR: [-0.6, 0, -0.35], lArmR: [-1.0, 0, 0], handR: [-0.35, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 1.0, chest: [0, 0.3, 0], uArmR: [-0.6, 0, -1.5], lArmR: [-0.4, 0, 0] },
        strike: { twist: -0.8, uArmR: [-1.5, 0, 0.9], lArmR: [-0.1, 0, 0], handR: [0, 0, -0.9], thighL: [-0.7, 0, 0.1], shinL: [0.6, 0, 0] },
      },
      light2: {
        windup: { twist: -0.9, uArmR: [-1.5, 0, 1.0], lArmR: [-0.2, 0, 0] },
        strike: { twist: 1.0, uArmR: [-0.9, 0, -1.5], lArmR: [-0.1, 0, 0], handR: [0, 0, 0.7] },
      },
      light3: {
        windup: { twist: 0.6, lean: -0.15, uArmR: [-2.6, 0, -0.7], lArmR: [-0.4, 0, 0] },
        strike: { twist: -0.6, lean: 0.3, y: -0.1, uArmR: [-1.0, 0, 0.7], lArmR: [0, 0, 0], handR: [-0.4, 0, -0.5], thighL: [-0.8, 0, 0.1], shinL: [0.7, 0, 0] },
      },
      light4: {
        windup: { twist: 1.3, uArmR: [-0.5, 0, -1.5], lArmR: [-0.2, 0, 0] },
        strike: { twist: -2.2, y: -0.15, uArmR: [-1.4, 0, 1.2], lArmR: [0, 0, 0], handR: [0, 0, -1.0], thighL: [-0.8, 0, 0.4], shinL: [0.7, 0, 0] },
      },
      heavy: {
        windup: { twist: 1.2, lean: -0.2, y: -0.05, chest: [0, 0.4, 0], uArmR: [-0.4, 0, -1.6], lArmR: [-0.3, 0, 0], uArmL: [-0.8, 0, 0.6] },
        strike: { twist: -1.2, lean: 0.4, y: -0.3, uArmR: [-1.5, 0, 1.3], lArmR: [0, 0, 0], handR: [0, 0, -1.0], uArmL: [-0.4, 0, 1.0], thighL: [-1.2, 0, 0.2], shinL: [1.0, 0, 0], thighR: [0.7, 0, -0.1] },
      },
      air: {
        windup: { uArmR: [-2.9, 0, -0.3], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0.3], lArmR: [0, 0, 0], handR: [-0.8, 0, 0] },
      },
    },
  },
  // Pisau (Badik): sayatan cepat lalu dua tikaman; berat = tikaman menerjang.
  pisau: {
    siaga: { uArmR: [-0.7, 0, -0.25], lArmR: [-1.2, 0, 0], handR: [-0.45, 0, 0] },
    anims: {
      light1: {
        windup: { twist: -0.6, uArmR: [-1.3, 0, 0.6], lArmR: [-0.5, 0, 0] },
        strike: { twist: 0.6, uArmR: [-0.9, 0, -1.2], lArmR: [-0.2, 0, 0], handR: [0, 0, 0.6] },
      },
      light2: {
        windup: { twist: 0.5, uArmR: [-0.5, 0, -0.4], lArmR: [-1.8, 0, 0] },
        strike: { twist: -0.4, lean: 0.15, uArmR: [-1.55, 0, 0.1], lArmR: [-0.05, 0, 0], handR: [-0.1, 0, 0], thighL: [-0.7, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light3: {
        windup: { twist: 0.8, lean: -0.1, y: -0.05, uArmR: [-0.3, 0, -0.6], lArmR: [-2.0, 0, 0] },
        strike: { twist: -0.6, lean: 0.45, y: -0.3, uArmR: [-1.4, 0, 0.1], lArmR: [0, 0, 0], thighL: [-1.3, 0, 0.1], shinL: [1.1, 0, 0], thighR: [0.8, 0, -0.1] },
      },
      heavy: {
        windup: { twist: 0.9, lean: -0.25, uArmR: [-0.3, 0, -0.9], lArmR: [-2.2, 0, 0], uArmL: [-1.2, 0, 0.4] },
        strike: { twist: -0.5, lean: 0.55, y: -0.25, uArmR: [-1.6, 0, 0.05], lArmR: [0, 0, 0], uArmL: [-0.4, 0, 0.9], thighL: [-1.2, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.8, 0, -0.1] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.8, 0, 0] },
        strike: { lean: 0.5, uArmR: [-0.9, 0, 0], lArmR: [0, 0, 0], handR: [-0.6, 0, 0] },
      },
    },
  },
  // Sabit (Celurit): sabetan & kaitan melengkung; berat = jangkauan tinggi lalu kaitan yang menarik ke badan.
  sabit: {
    siaga: { uArmR: [-0.6, 0, -0.35], lArmR: [-1.1, 0, 0], handR: [-0.3, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.9, chest: [0, 0.3, 0], uArmR: [-0.4, 0, -1.4], lArmR: [-0.6, 0, 0] },
        strike: { twist: -0.7, uArmR: [-1.5, 0, 0.7], lArmR: [-0.2, 0, 0], handR: [0, 0, -0.7], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light2: {
        windup: { twist: -0.7, uArmR: [-1.4, 0, 0.8], lArmR: [-0.4, 0, 0] },
        strike: { twist: 0.8, uArmR: [-0.8, 0, -1.4], lArmR: [-0.1, 0, 0], handR: [0, 0, 0.6] },
      },
      light3: {
        windup: { twist: 0.6, y: -0.1, uArmR: [-0.2, 0, -1.0], lArmR: [-0.4, 0, 0] },
        strike: { twist: -0.6, y: -0.3, lean: 0.3, uArmR: [-0.9, 0, 0.6], lArmR: [0, 0, 0], handR: [0.3, 0, -0.5], thighL: [-1.0, 0, 0.2], shinL: [0.9, 0, 0] },
      },
      light4: {
        windup: { y: 0.05, lean: -0.25, uArmR: [-2.9, 0, -0.3], lArmR: [-0.7, 0, 0] },
        strike: { y: -0.25, lean: 0.4, uArmR: [-1.2, 0, 0], lArmR: [0, 0, 0], handR: [-0.6, 0, 0], thighL: [-1.0, 0, 0.1], shinL: [0.9, 0, 0], thighR: [0.5, 0, -0.1] },
      },
      heavy: {
        windup: { twist: 0.5, lean: -0.2, uArmR: [-2.5, 0, -0.4], lArmR: [-0.3, 0, 0], uArmL: [-1.0, 0, 0.4], thighL: [-0.7, 0, 0.1], shinL: [0.6, 0, 0] },
        strike: { twist: -0.5, lean: -0.1, y: -0.12, uArmR: [-0.9, 0, 0.3], lArmR: [-1.4, 0, 0], handR: [-0.4, 0, 0], uArmL: [-0.5, 0, 0.6], thighL: [-0.5, 0, 0.1], shinL: [0.5, 0, 0], thighR: [0.6, 0, -0.1], shinR: [0.4, 0, 0] },
      },
      air: {
        windup: { uArmR: [-2.9, 0, -0.3], lArmR: [-0.5, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0.3], lArmR: [0, 0, 0], handR: [-0.6, 0, 0] },
      },
    },
  },
  // Tombak: siaga mata tombak ke depan setinggi pinggang; tusukan lurus, sabetan landeyan, tusukan menerjang.
  tombak: {
    siaga: { uArmR: [-0.4, 0, -0.15], lArmR: [-1.2, 0, 0], handR: [0.1, 0, 0], uArmL: [-0.9, 0, 0.35], lArmL: [-0.7, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.5, uArmR: [0.2, 0, -0.25], lArmR: [-1.6, 0, 0], uArmL: [-1.1, 0, 0.4], lArmL: [-0.5, 0, 0] },
        strike: { twist: -0.3, lean: 0.15, uArmR: [-1.6, 0, 0.05], lArmR: [-0.05, 0, 0], handR: [-0.05, 0, 0], uArmL: [-1.2, 0, 0.3], lArmL: [-0.3, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.6, 0, 0] },
      },
      light2: {
        windup: { twist: 0.9, uArmR: [-0.5, 0, -1.4], lArmR: [-0.4, 0, 0] },
        strike: { twist: -0.8, uArmR: [-1.4, 0, 0.8], lArmR: [-0.1, 0, 0], handR: [0, 0, -0.6], thighL: [-0.6, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      light3: {
        windup: { twist: 0.6, lean: -0.1, y: -0.05, uArmR: [0.3, 0, -0.3], lArmR: [-1.75, 0, 0], uArmL: [-1.0, 0, 0.4], lArmL: [-0.5, 0, 0] },
        strike: { twist: -0.4, lean: 0.35, y: -0.25, uArmR: [-1.7, 0, 0.05], lArmR: [0, 0, 0], handR: [0.15, 0, 0], uArmL: [-1.0, 0, 0.3], lArmL: [-0.2, 0, 0], thighL: [-1.1, 0, 0.1], shinL: [1.0, 0, 0], thighR: [0.6, 0, -0.1] },
      },
      heavy: {
        windup: { twist: 1.0, lean: -0.25, y: -0.05, uArmR: [0.45, 0, -0.35], lArmR: [-1.85, 0, 0], uArmL: [-1.3, 0, 0.3], lArmL: [-0.4, 0, 0], thighR: [0.3, 0, -0.1] },
        strike: { twist: -0.5, lean: 0.55, y: -0.3, uArmR: [-2.05, 0, 0.05], lArmR: [0, 0, 0], uArmL: [-0.4, 0, 0.9], thighL: [-1.3, 0, 0.1], shinL: [1.1, 0, 0], thighR: [0.9, 0, -0.1] },
      },
      air: {
        windup: { uArmR: [-2.8, 0, -0.2], lArmR: [-0.6, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.1, 0, 0], lArmR: [0, 0, 0], handR: [0.2, 0, 0] },
      },
    },
  },
  // Tiup (Sumpit): siaga tabung ke depan; meniup = kedua tangan di depan wajah, tabung lurus ke depan; udara = tendangan.
  tiup: {
    siaga: { uArmR: [-0.5, 0, -0.2], lArmR: [-1.1, 0, 0], handR: [0.2, 0, 0], uArmL: [-0.5, 0, 0.2], lArmL: [-0.9, 0, 0] },
    anims: {
      light1: {
        windup: { uArmR: [-1.0, 0, 0.5], lArmR: [-1.7, 0, 0], handR: [1.1, 0, 0], uArmL: [-1.4, 0, -0.3], lArmL: [-0.4, 0, 0] },
        strike: { lean: -0.05, uArmR: [-1.1, 0, 0.55], lArmR: [-1.9, 0, 0], handR: [1.3, 0, 0], uArmL: [-1.5, 0, -0.35], lArmL: [-0.2, 0, 0] },
      },
      light2: {
        windup: { uArmR: [-1.0, 0, 0.5], lArmR: [-1.7, 0, 0], handR: [1.1, 0, 0], uArmL: [-1.4, 0, -0.3], lArmL: [-0.4, 0, 0] },
        strike: { lean: -0.05, uArmR: [-1.1, 0, 0.55], lArmR: [-1.9, 0, 0], handR: [1.3, 0, 0], uArmL: [-1.5, 0, -0.35], lArmL: [-0.2, 0, 0] },
      },
      heavy: {
        windup: { lean: -0.12, chest: [-0.15, 0, 0], uArmR: [-1.0, 0, 0.5], lArmR: [-1.7, 0, 0], handR: [1.1, 0, 0], uArmL: [-1.4, 0, -0.3], lArmL: [-0.4, 0, 0] },
        strike: { lean: 0.08, uArmR: [-1.1, 0, 0.55], lArmR: [-1.9, 0, 0], handR: [1.3, 0, 0], uArmL: [-1.5, 0, -0.35], lArmL: [-0.2, 0, 0], thighL: [-0.4, 0, 0.1], shinL: [0.3, 0, 0] },
      },
      air: {
        windup: { thighR: [0.2, 0, 0], shinR: [2.0, 0, 0], uArmR: [-0.6, 0, -0.6] },
        strike: { lean: 0.45, thighR: [-1.3, 0, 0], shinR: [0.1, 0, 0], footR: [0.4, 0, 0], uArmR: [-0.4, 0, -0.9] },
      },
    },
  },
  // Tangan Kosong: siaga kepalan di depan dada; pukulan lurus kiri lalu kanan, tendangan sabit & samping (kaki kanan),
  // sodokan rendah kanan; udara = tendangan menukik.
  tanganKosong: {
    siaga: { uArmR: [-0.6, 0, -0.25], lArmR: [-1.9, 0, 0], uArmL: [-0.75, 0, 0.25], lArmL: [-1.8, 0, 0] },
    anims: {
      light1: {
        windup: { twist: 0.25, uArmL: [-0.9, 0, 0.3], lArmL: [-1.9, 0, 0] },
        strike: { twist: -0.35, lean: 0.1, uArmL: [-1.55, 0, -0.05], lArmL: [-0.05, 0, 0], thighL: [-0.4, 0, 0.1], shinL: [0.35, 0, 0] },
      },
      light2: {
        windup: { twist: -0.3, uArmR: [-0.8, 0, -0.3], lArmR: [-2.0, 0, 0] },
        strike: { twist: 0.45, lean: 0.12, uArmR: [-1.55, 0, 0.05], lArmR: [-0.05, 0, 0], thighL: [-0.5, 0, 0.1], shinL: [0.4, 0, 0] },
      },
      light3: {
        windup: { lean: -0.1, twist: 0.3, thighR: [0.2, 0, -0.5], shinR: [1.6, 0, 0] },
        strike: { lean: -0.25, twist: 0.6, thighR: [-1.3, 0, -0.6], shinR: [0.15, 0, 0], footR: [0.4, 0, 0] },
      },
      light4: {
        windup: { twist: -0.6, y: -0.05, uArmR: [-0.2, 0, -0.6], lArmR: [-1.6, 0, 0] },
        strike: { twist: 0.5, y: -0.18, lean: 0.3, uArmR: [-1.1, 0, 0.3], lArmR: [-0.9, 0, 0], thighL: [-0.8, 0, 0.1], shinL: [0.7, 0, 0], thighR: [0.4, 0, -0.1] },
      },
      heavy: {
        windup: { lean: -0.2, twist: 0.4, thighR: [-0.6, 0, -0.2], shinR: [2.0, 0, 0], thighL: [-0.2, 0, 0.1], shinL: [0.4, 0, 0] },
        strike: { lean: -0.5, twist: 0.7, y: 0.05, thighR: [-1.6, 0, -0.3], shinR: [0, 0, 0], footR: [0.3, 0, 0], thighL: [0.2, 0, 0.1], shinL: [0.5, 0, 0] },
      },
      air: {
        windup: { thighR: [0.2, 0, 0], shinR: [2.0, 0, 0] },
        strike: { lean: 0.45, thighR: [-1.3, 0, 0], shinR: [0.1, 0, 0], footR: [0.4, 0, 0] },
      },
    },
  },
  raksasa: {
    anims: {
      light1: {
        windup: { twist: 0.5, lean: -0.1, uArmR: [-2.6, 0, -0.6], lArmR: [-1.1, 0, 0] },
        strike: { twist: -0.45, lean: 0.4, uArmR: [-1.15, 0, 0.15], lArmR: [-0.05, 0, 0], thighL: [-0.8, 0, 0.25], shinL: [0.8, 0, 0], thighR: [0.2, 0, -0.25] },
      },
      light2: {
        windup: { twist: -0.5, lean: -0.1, uArmL: [-2.6, 0, 0.6], lArmL: [-1.1, 0, 0] },
        strike: { twist: 0.45, lean: 0.4, uArmL: [-1.15, 0, -0.15], lArmL: [-0.05, 0, 0], thighR: [-0.8, 0, -0.25], shinR: [0.8, 0, 0], thighL: [0.2, 0, 0.25] },
      },
      light3: {
        windup: { lean: -0.25, y: 0, uArmR: [-3.0, 0, 0.2], lArmR: [-0.8, 0, 0], uArmL: [-3.0, 0, -0.2], lArmL: [-0.8, 0, 0] },
        strike: { lean: 0.6, y: -0.18, uArmR: [-1.0, 0, 0.2], lArmR: [0, 0, 0], uArmL: [-1.0, 0, -0.2], lArmL: [0, 0, 0], thighL: [-1.0, 0, 0.25], shinL: [1.0, 0, 0] },
      },
      heavy: {
        windup: { lean: -0.15, uArmR: [-1.2, 0, -1.0], lArmR: [-0.6, 0, 0], uArmL: [-1.2, 0, 1.0], lArmL: [-0.6, 0, 0] },
        strike: { lean: 0.4, uArmR: [-1.3, 0, 0.25], lArmR: [-0.2, 0, 0], uArmL: [-1.3, 0, -0.25], lArmL: [-0.2, 0, 0], thighL: [-0.8, 0, 0.25], shinL: [0.8, 0, 0] },
        angkat: { lean: -0.15, uArmR: [-2.6, 0, 0.1], lArmR: [-0.5, 0, 0], uArmL: [-2.6, 0, -0.1], lArmL: [-0.5, 0, 0] },
        banting: { lean: 0.65, y: -0.2, uArmR: [-1.0, 0, 0.1], lArmR: [0, 0, 0], uArmL: [-1.0, 0, -0.1], lArmL: [0, 0, 0], thighL: [-1.1, 0, 0.3], shinL: [1.1, 0, 0] },
      },
      air: {
        windup: { lean: -0.15, uArmR: [-3.0, 0, 0.2], lArmR: [-0.7, 0, 0], uArmL: [-3.0, 0, -0.2], lArmL: [-0.7, 0, 0] },
        strike: { lean: 0.45, uArmR: [-0.9, 0, 0.2], lArmR: [0, 0, 0], uArmL: [-0.9, 0, -0.2], lArmL: [0, 0, 0] },
      },
    },
  },
  kera: {
    anims: {
      light1: {
        windup: { twist: 0.6, lean: -0.05, uArmR: [-2.2, 0, -1.0], lArmR: [-1.0, 0, 0] },
        strike: { twist: -0.6, lean: 0.25, uArmR: [-1.25, 0, 0.55], lArmR: [-0.1, 0, 0], thighL: [-1.0, 0, 0.3], shinL: [0.9, 0, 0] },
      },
      light2: {
        windup: { twist: -0.6, lean: -0.05, uArmL: [-2.2, 0, 1.0], lArmL: [-1.0, 0, 0] },
        strike: { twist: 0.6, lean: 0.25, uArmL: [-1.25, 0, -0.55], lArmL: [-0.1, 0, 0], thighR: [-1.0, 0, -0.3], shinR: [0.9, 0, 0] },
      },
      light3: {
        windup: { lean: -0.2, uArmR: [-2.3, 0, -1.1], lArmR: [-0.9, 0, 0], uArmL: [-2.3, 0, 1.1], lArmL: [-0.9, 0, 0] },
        strike: { lean: 0.35, y: -0.18, uArmR: [-1.2, 0, 0.55], lArmR: [-0.1, 0, 0], uArmL: [-1.2, 0, -0.55], lArmL: [-0.1, 0, 0], thighL: [-1.0, 0, 0.3], shinL: [1.0, 0, 0] },
      },
      heavy: {
        windup: { y: -0.32, lean: 0.1, uArmR: [0.5, 0, -0.5], lArmR: [-0.4, 0, 0], uArmL: [0.5, 0, 0.5], lArmL: [-0.4, 0, 0], thighL: [-1.3, 0, 0.35], shinL: [1.9, 0, 0], thighR: [-1.2, 0, -0.35], shinR: [1.9, 0, 0] },
        strike: { y: -0.05, lean: 0.6, uArmR: [-1.9, 0, -0.1], lArmR: [-0.2, 0, 0], uArmL: [-1.9, 0, 0.1], lArmL: [-0.2, 0, 0], thighL: [0.2, 0, 0.25], shinL: [0.7, 0, 0], thighR: [0.4, 0, -0.25], shinR: [0.7, 0, 0] },
      },
      air: {
        windup: { lean: -0.15, uArmR: [-2.8, 0, -0.3], lArmR: [-0.7, 0, 0], uArmL: [-2.8, 0, 0.3], lArmL: [-0.7, 0, 0] },
        strike: { lean: 0.5, uArmR: [-1.0, 0, 0.1], lArmR: [0, 0, 0], uArmL: [-1.0, 0, -0.1], lArmL: [0, 0, 0] },
      },
    },
  },
};

const cache = new Map();

/**
 * Set pose placeholder untuk karakter + kelas senjata: { poses, anims } (bentuk sama dengan definisi karakter).
 * Serangan ringan/berat dari kelas senjata; jurus/jarak jauh/Pamungkas dari karakter.
 */
export function buildPoseSet(def, kelas) {
  const key = `${def.id}|${kelas}`;
  let set = cache.get(key);
  if (set) return set;
  const C = CLASS_POSES[kelas] || {};
  const idle = C.siaga ? { ...def.poses.idle, ...C.siaga } : def.poses.idle;
  const poses = C.siaga ? { ...def.poses, idle } : def.poses;
  const anims = { ...def.anims };
  for (const [id, a] of Object.entries(C.anims || {})) {
    const base = id === 'air' ? poses.jump : idle;
    anims[id] = Object.fromEntries(Object.entries(a).map(([bagian, pose]) => [bagian, { ...base, ...pose }])); // windup, strike, …
  }
  set = { id: def.id, poses, anims };
  cache.set(key, set);
  return set;
}
