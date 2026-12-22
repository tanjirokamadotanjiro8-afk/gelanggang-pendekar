// Proyektil: serpih batu (ilmu batu), panah cahaya & panah rasi (ilmu cahaya bintang), bola bara (ilmu api),
// gumpalan kabut (ilmu kabut), sabit angin (ilmu angin), gelombang kejut (ilmu tenaga dalam), anak sumpit (senjata Sumpit);
// makhluk: bongkah tanah berakar (Buto Alas), letik api & bola api pengejar (Banaspati), semburan air (Naga Tirta),
// kelapa tua & hujan kerikil yang melambung (Genderuwo).
// Logika 60 Hz, visual mengikuti. Panah Sekar berupa ILMU (cahaya yang dilepas dari tangan), bukan anak panah dari
// busur — tetap masuk akal dengan senjata apa pun (CLAUDE.md §7). Proyektil tidak diberi garis tepi (CLAUDE.md §3).
import * as THREE from 'three';
import { sphereCapsule, segmentVsCylinders, segmentSegmentDist } from '../core/collision.js';
import { makeToon } from '../fx/toon.js';
import { weaponColor } from '../characters/weaponModels.js';
import { spritePendar } from '../fx/pendar.js';
import { percikAir, tetesAir } from '../fx/efekMakhluk.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3();
const DT = 1 / 60;
const API = new Set(['apiKejar', 'letik']); // api pucat (Banaspati)
const DITANGAN = new Set(['bongkah', 'kelapa', 'kerikil']); // benda yang sudah terlihat di tangan selama ancang-ancang
const sudut = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const dirOf = (yaw) => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

/** Sabit (busur cincin) mendatar di bidang XZ, cembung ke +Z, pusat lengkung di belakang titik proyektil. */
function arcGeo(r0, r1, span) {
  const g = new THREE.RingGeometry(r0, r1, 18, 1, -Math.PI / 2 - span / 2, span);
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, -r1 * 0.75);
  return g;
}

/** Segenggam kerikil: tiga batu kecil bersudut dalam satu geometri (satu panggilan gambar). */
function kerikilGeo() {
  const pos = [], nor = [];
  for (const [x, y, z, r, i] of [[0, 0, 0, 0.125, 0], [0.17, 0.09, -0.06, 0.085, 1], [-0.13, 0.12, 0.09, 0.075, 2]]) {
    const g = new THREE.DodecahedronGeometry(r, 0); // tiap sisi bernormal sendiri (tampak bersudut)
    g.scale(1, 0.78, 1.12); g.rotateX(i * 1.7 + 0.4); g.rotateY(i * 2.3); g.translate(x, y, z); g.computeVertexNormals();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}

/** Nyala berbentuk tetes: bulat di depan (+Z), meruncing ke belakang sepanjang `ekor` m. */
function tetesGeo(r, ekor) {
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10; // 0 = ujung depan, 1 = ujung ekor
    pts.push(new THREE.Vector2(t < 0.3 ? r * Math.sin((t / 0.3) * Math.PI / 2) : r * Math.pow(1 - (t - 0.3) / 0.7, 1.3), r * 0.9 - t * (r * 0.9 + ekor)));
  }
  const g = new THREE.LatheGeometry(pts, 10);
  g.rotateX(Math.PI / 2); // sumbu putar Y → Z
  return g;
}

export class ProjectileManager {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.pool = { rock: [], arrow: [], starArrow: [], dart: [], ember: [], kabut: [], angin: [], gelombang: [], bongkah: [], apiKejar: [], letik: [], air: [], kelapa: [], kerikil: [] };
    this.geos = {
      rock: new THREE.DodecahedronGeometry(0.22, 0),
      shaft: new THREE.CylinderGeometry(0.02, 0.02, 0.8, 5),
      head: new THREE.ConeGeometry(0.05, 0.16, 6),
      halo: new THREE.CylinderGeometry(0.05, 0.012, 0.9, 6),
      // Anak sumpit (sedikit dibesarkan agar terlihat di layar HP): bilah bambu runcing + pangkal gabus berbentuk kerucut.
      dart: new THREE.CylinderGeometry(0.009, 0.004, 0.34, 5),
      dartTip: new THREE.ConeGeometry(0.009, 0.05, 5),
      dartTail: new THREE.CylinderGeometry(0.008, 0.034, 0.07, 8),
      // Bola bara (Lontar Bara): inti terang + selubung api.
      emberCore: new THREE.IcosahedronGeometry(0.17, 1),
      emberHalo: new THREE.IcosahedronGeometry(0.3, 0),
      // Kabut Merayap: gumpalan kabut bergulung rendah.
      puff: new THREE.IcosahedronGeometry(0.3, 1),
      // Sayat Angin: sabit angin mendatar (busur 125°) yang cembung ke depan (+Z).
      sabit: arcGeo(0.36, 0.5, 2.2),
      sabitInti: arcGeo(0.42, 0.47, 1.9),
      // Riak Tenaga: cincin gelombang tegak menghadap arah lesat.
      riak: new THREE.RingGeometry(0.34, 0.5, 32),
      riakInti: new THREE.RingGeometry(0.4, 0.45, 32),
      // Lempar Bongkah: bongkah tanah, tunggul akar yang mencuat, dan lumut.
      tanah: new THREE.DodecahedronGeometry(0.26, 0),
      akar: new THREE.ConeGeometry(0.035, 0.34, 5),
      lumut: new THREE.IcosahedronGeometry(0.17, 0),
      // Api pucat: inti bulat dan nyala berbentuk tetes (ekornya ke belakang, −Z).
      apiInti: new THREE.SphereGeometry(0.1, 10, 8),
      apiNyala: tetesGeo(0.17, 0.52),
      // Percik Tirta: gumpalan air berekor (tetes besar), buih di sekelilingnya.
      tetes: tetesGeo(0.24, 0.5),
      buih: new THREE.SphereGeometry(0.07, 8, 6),
      // Sambit Kelapa: kelapa tua bersabut (lonjong, sedikit bersegi) dengan tampuk pucat di pangkalnya.
      kelapa: new THREE.SphereGeometry(0.2, 9, 7),
      tampuk: new THREE.ConeGeometry(0.1, 0.09, 7),
      // Lempar Kerikil: segenggam kerikil & bayangan di tempat jatuhnya.
      kerikil: kerikilGeo(),
      bayang: new THREE.CircleGeometry(0.3, 14).rotateX(-Math.PI / 2),
    };
  }

  /** Material cahaya: aditif, tanpa kabut & tanpa garis tepi. */
  _light(color, opacity = 1) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  }

  _mesh(kind, owner, pd) {
    const pool = this.pool[kind];
    let m = pool.pop();
    if (!m) {
      m = new THREE.Group();
      if (kind === 'dart') {
        // Anak sumpit: benda nyata (toon tanpa garis tepi), menghadap +Z.
        const body = new THREE.Mesh(this.geos.dart, makeToon({ color: 0xd9c78f, fog: false }));
        body.rotation.x = Math.PI / 2;
        const tip = new THREE.Mesh(this.geos.dartTip, body.material);
        tip.rotation.x = Math.PI / 2; tip.position.z = 0.195;
        const tail = new THREE.Mesh(this.geos.dartTail, makeToon({ color: 0xefe6d2, fog: false }));
        tail.rotation.x = -Math.PI / 2; tail.position.z = -0.17;
        m.add(body, tip, tail);
        m.userData.dart = [body.material, tail.material];
      } else if (kind === 'ember') {
        const core = new THREE.Mesh(this.geos.emberCore, this._light(0xfff0c0, 0.95));
        const halo = new THREE.Mesh(this.geos.emberHalo, this._light(0xffffff, 0.6));
        const outer = new THREE.Mesh(this.geos.emberHalo, this._light(0xffffff, 0.3));
        outer.scale.setScalar(1.45);
        m.add(core, halo, outer);
        m.userData.tint = [halo.material, outer.material];
        m.userData.spin = [halo, outer];
      } else if (kind === 'kabut') {
        // Kabut Merayap: 5 gumpalan tembus pandang (bukan cahaya: campuran biasa) bergulung rendah di atas tanah.
        const mats = [], puffs = [];
        const at = [[0, -0.45, 0.1, 1.5], [0.32, -0.6, -0.12, 1.2], [-0.34, -0.58, -0.05, 1.25], [0.1, -0.2, -0.3, 1.1], [-0.12, -0.1, 0.18, 0.9]];
        for (const [x, y, z, sc] of at) {
          const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, fog: false });
          const puff = new THREE.Mesh(this.geos.puff, mat);
          puff.position.set(x, y, z); puff.scale.setScalar(sc);
          puff.userData.base = sc;
          mats.push(mat); puffs.push(puff); m.add(puff);
        }
        m.userData.kabut = mats;
        m.userData.spin = puffs;
      } else if (kind === 'angin') {
        // Sayat Angin: dua sabit cahaya ilmu (aditif, tanpa garis tepi), sedikit miring seperti bekas sabetan.
        const tilt = new THREE.Group();
        tilt.rotation.z = 0.45;
        const outer = new THREE.Mesh(this.geos.sabit, this._light(0xffffff, 0.7));
        const inner = new THREE.Mesh(this.geos.sabitInti, this._light(0xffffff, 0.95));
        const back = new THREE.Mesh(this.geos.sabit, this._light(0xffffff, 0.35));
        back.position.set(0, 0.05, -0.22); back.scale.setScalar(0.8);
        tilt.add(outer, inner, back);
        m.add(tilt);
        m.userData.tint = [outer.material, back.material];
        m.userData.tilt = tilt;
      } else if (kind === 'gelombang') {
        // Riak Tenaga: cincin tegak (tenaga dalam dari telapak) yang membesar saat melesat.
        const ring = new THREE.Mesh(this.geos.riak, this._light(0xffffff, 0.6));
        const core = new THREE.Mesh(this.geos.riakInti, this._light(0xffffff, 0.9));
        const echo = new THREE.Mesh(this.geos.riak, this._light(0xffffff, 0.3));
        echo.position.z = -0.25; echo.scale.setScalar(0.75);
        const grp = new THREE.Group();
        grp.add(ring, core, echo);
        m.add(grp);
        m.userData.tint = [ring.material, echo.material];
        m.userData.grow = grp;
      } else if (kind === 'bongkah') {
        // Lempar Bongkah: gumpalan tanah dengan akar mencuat dan lumut (warna dari palet pemiliknya).
        const tanah = makeToon({ color: 0xffffff, fog: false }), akar = makeToon({ color: 0xffffff, fog: false }), lumut = makeToon({ color: 0xffffff, fog: false });
        for (const [x, y, z, sc] of [[0, 0, 0, 1.15], [0.2, 0.07, -0.1, 0.72], [-0.17, -0.1, 0.09, 0.66], [0.03, 0.17, 0.12, 0.6]]) {
          const t = new THREE.Mesh(this.geos.tanah, tanah);
          t.position.set(x, y, z); t.scale.setScalar(sc); t.rotation.set(x * 9, y * 9, z * 9);
          m.add(t);
        }
        for (const [x, y, z] of [[0.3, 0.16, 0.05], [-0.28, 0.05, -0.16], [0.05, -0.3, -0.08], [-0.1, 0.24, -0.22]]) {
          const a = new THREE.Mesh(this.geos.akar, akar);
          a.position.set(x, y, z); a.quaternion.setFromUnitVectors(_n.set(0, 1, 0), _m.set(x, y, z).normalize());
          m.add(a);
        }
        const l = new THREE.Mesh(this.geos.lumut, lumut);
        l.position.set(-0.04, 0.23, 0.03); l.scale.set(1.25, 0.6, 1.1);
        m.add(l);
        m.userData.palet = [[tanah, 'primary'], [akar, 'weapon'], [lumut, 'secondary']];
      } else if (API.has(kind)) {
        // Api pucat Banaspati: inti putih dan nyala biru pucat memakai campuran biasa (tetap biru di depan langit senja),
        // pendarnya cahaya aditif.
        const biasa = (o) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, fog: false });
        const luar = new THREE.Mesh(this.geos.apiNyala, biasa(0.8)), dalam = new THREE.Mesh(this.geos.apiNyala, biasa(0.95));
        const inti = new THREE.Mesh(this.geos.apiInti, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
        const pendar = spritePendar(0xffffff, 0.5); pendar.scale.setScalar(1.25);
        luar.scale.set(1.25, 1.25, 1.2); dalam.scale.set(0.85, 0.85, 0.8); inti.position.z = 0.02;
        luar.renderOrder = 3; dalam.renderOrder = 4; inti.renderOrder = 4;
        const grp = new THREE.Group();
        grp.add(pendar, luar, dalam, inti);
        grp.scale.setScalar(kind === 'letik' ? 0.85 : 1.05);
        m.add(grp);
        m.userData.palet = [[luar.material, 'primary'], [dalam.material, 'skin'], [inti.material, 'accent'], [pendar.material, 'glow']];
        m.userData.nyala = [luar, dalam];
      } else if (kind === 'air') {
        // Percik Tirta: selubung air tembus pandang, inti terang, dan butir buih yang berputar di sekelilingnya.
        const luar = new THREE.Mesh(this.geos.tetes, makeToon({ color: 0xffffff, fog: false, transparent: true, opacity: 0.82 }));
        const inti = new THREE.Mesh(this.geos.tetes, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false, depthWrite: false }));
        inti.scale.set(0.5, 0.5, 0.62); inti.position.z = 0.03; luar.renderOrder = 3; inti.renderOrder = 4;
        const buih = new THREE.Group(), mat = makeToon({ color: 0xf4ffff, fog: false });
        for (const [x, y, z, sc] of [[0.24, 0.06, -0.12, 1], [-0.16, 0.2, -0.2, 0.75], [-0.1, -0.22, -0.02, 0.9], [0.1, -0.12, -0.42, 0.6]]) { const b = new THREE.Mesh(this.geos.buih, mat); b.position.set(x, y, z); b.scale.setScalar(sc); buih.add(b); }
        m.add(luar, inti, buih);
        m.userData.palet = [[luar.material, 'glow'], [inti.material, 'skin']];
        m.userData.buih = buih;
      } else if (kind === 'kelapa') {
        // Sambit Kelapa: sabut cokelat kemerahan, tampuk gading.
        const sabut = makeToon({ color: 0xffffff, fog: false }), tampuk = makeToon({ color: 0xffffff, fog: false });
        const buah = new THREE.Mesh(this.geos.kelapa, sabut), t = new THREE.Mesh(this.geos.tampuk, tampuk);
        buah.scale.set(1, 1.18, 1); t.position.y = 0.235;
        m.add(buah, t);
        m.userData.palet = [[sabut, 'secondary'], [tampuk, 'accent']];
      } else if (kind === 'kerikil') {
        // Lempar Kerikil: tiga batu kecil berputar bersama; bayangannya menandai tempat jatuh agar bisa dihindari.
        const batu = makeToon({ color: 0xffffff, fog: false });
        const isi = new THREE.Mesh(this.geos.kerikil, batu);
        m.add(isi);
        m.userData.palet = [[batu, 'weapon']];
        m.userData.isi = isi;
        const by = new THREE.Mesh(this.geos.bayang, new THREE.MeshBasicMaterial({ color: 0x2a1a14, transparent: true, opacity: 0.4, depthWrite: false, fog: false }));
        by.position.y = 0.025; by.renderOrder = 1;
        m.userData.bayang = by;
      } else if (kind === 'rock') {
        for (let i = 0; i < 3; i++) {
          const r = new THREE.Mesh(this.geos.rock, makeToon({ color: 0x9c9a8e, fog: false }));
          r.position.set((i - 1) * 0.16, (i % 2) * 0.1, -i * 0.12);
          r.scale.setScalar(1 - i * 0.2);
          m.add(r);
        }
      } else {
        // Panah cahaya: inti putih + selubung & mata panah berwarna cahaya ilmu pemiliknya.
        const core = new THREE.Mesh(this.geos.shaft, this._light(0xffffff, 0.95));
        core.rotation.x = Math.PI / 2;
        const halo = new THREE.Mesh(this.geos.halo, this._light(0xffffff, 0.55));
        halo.rotation.x = -Math.PI / 2; halo.position.z = 0.02;
        const head = new THREE.Mesh(this.geos.head, this._light(0xffffff));
        head.rotation.x = Math.PI / 2; head.position.z = 0.45;
        if (kind === 'starArrow') { halo.scale.set(1.6, 1, 1.6); head.scale.setScalar(1.5); }
        m.add(core, halo, head);
        m.userData.tint = [halo.material, head.material];
      }
      m.userData.kind = kind;
    }
    for (const mat of m.userData.tint || []) mat.color.setHex(owner.palette.glow);
    for (const [mat, slot] of m.userData.palet || []) mat.color.setHex(owner.palette[slot]);
    if (m.userData.kabut) {
      const P = owner.palette, cols = [P.accent, P.glow, P.primary, P.accent, P.glow];
      m.userData.kabut.forEach((mat, i) => mat.color.setHex(cols[i % cols.length]));
    }
    if (m.userData.dart) {
      const W = pd?.warna || {};
      m.userData.dart[0].color.setHex(weaponColor(W.anak ?? 0xd9c78f));
      m.userData.dart[1].color.setHex(weaponColor(W.gabus ?? 0xefe6d2));
    }
    m.scale.setScalar(1); m.rotation.set(0, 0, 0);
    this.game.scene.add(m);
    return m;
  }

  /** Satu wujud proyektil dibuat lebih dulu dan disimpan (awal laga), agar tidak tersendat saat pertama kali dilepas. */
  siapkan(owner, pd) {
    const pool = this.pool[pd.kind];
    if (!pool.length) { const m = this._mesh(pd.kind, owner, pd); this.game.scene.remove(m); pool.push(m); }
    return pool[0];
  }

  /**
   * Lepaskan proyektil. Tambahan untuk makhluk: `lepas` + `turun` = titik lepas setinggi `lepas` m yang turun ke `height`
   * dalam `turun` frame (lemparan raksasa); `tunda` = bola ke-i dilepas i × `tunda` frame kemudian (menunggu di dekat
   * pemiliknya, padam bila ia terkena pukulan); `kejar` + `belok` = selama `kejar` frame membelok ke arah lawan paling
   * banyak `belok`° per frame, sesudah itu lurus; `hujan` = semua dilepas serentak dan melambung (lihat _lambung).
   */
  spawn(owner, pd) {
    const n = pd.count || 1;
    const opp = owner === this.game.f1 ? this.game.f2 : this.game.f1;
    // Bidik ke arah lawan bila cukup dekat dengan arah hadap.
    let yaw = owner.yaw;
    const toYaw = Math.atan2(opp.pos.x - owner.pos.x, opp.pos.z - owner.pos.z);
    let d = Math.atan2(Math.sin(toYaw - yaw), Math.cos(toYaw - yaw));
    if (Math.abs(d) < 0.6) yaw += d;
    const putar = Math.random() * Math.PI * 2; // hujan kerikil: pola jatuh diputar acak
    for (let i = 0; i < n; i++) {
      const off = n > 1 ? THREE.MathUtils.degToRad(pd.spread) * (i - (n - 1) / 2) : 0;
      const y = yaw + off;
      const dir = { x: Math.sin(y), z: Math.cos(y) };
      // Titik lepas: `depan` m di depan badan (anak sumpit: mulut tabung), bawaan 0,7 m (dari tangan).
      const start = owner.localToWorld([0, pd.lepas ?? pd.height, pd.depan ?? 0.7], new THREE.Vector3());
      // Lawan yang sudah lebih dekat dari titik lepas (di antara badan dan mulut tabung) langsung kena.
      if ((pd.depan ?? 0.7) > 0.8 && this._pointBlank(owner, opp, pd, start)) continue;
      const p = {
        owner, data: pd, kind: pd.kind,
        pos: start, dir, life: pd.life, mesh: this._mesh(pd.kind, owner, pd), spin: Math.random() * 6,
        i, n, umur: 0, tunda: i * (pd.tunda || 0), geser: off,
      };
      if (pd.hujan) this._lambung(p, owner, opp, putar);
      if (p.tunda) this._tunggu(p);
      p.mesh.position.copy(start);
      p.mesh.rotation.set(0, y, 0);
      this.list.push(p);
    }
    const fx = this.game.fx;
    if (fx && pd.kind === 'dart') {
      // Embusan kecil di mulut tabung.
      const at = owner.localToWorld([0, pd.height, pd.depan ?? 0.7], _a);
      const col = weaponColor(pd.warna?.jejak ?? 0xe3ebc8);
      fx.add.emit({ pos: at, life: 0.12, size: 0.45, endSize: 0.05, color: 0xffffff, alpha: 0.7 });
      fx.add.burst(at, fx.n(4), { speed: 1.6, color: col, life: 0.22, size: 0.08 });
    } else if (fx && pd.kind === 'kabut') {
      fx.mistPuff(owner.localToWorld([0, 0, 0.7], _a), owner.palette, 0.5);
    } else if (fx && pd.kind === 'gelombang') {
      // Telapak didorong: cincin tegak di depan telapak + percik cahaya ilmu.
      const at = owner.localToWorld([0, pd.height, 0.6], _a);
      fx.ring(at, owner.palette.glow, { size: 1.6, flat: false, life: 0.22 });
      fx.add.burst(at, fx.n(8), { speed: 3.5, color: owner.palette.glow, life: 0.25, size: 0.14 });
    } else if (fx && pd.kind === 'bongkah') {
      // Tanah rontok saat bongkah dilepas.
      const at = owner.localToWorld([0, pd.lepas ?? pd.height, 0.6], _a);
      fx.dust.burst(at, fx.n(8), { speed: 2.4, color: owner.palette.primary, life: 0.6, size: 0.12, gravity: 11, drag: 1 });
    } else if (fx && pd.kind === 'kelapa') {
      fx.dust.burst(owner.localToWorld([0, pd.lepas ?? pd.height, 0.7], _a), fx.n(5), { speed: 1.8, color: owner.palette.secondary, life: 0.4, size: 0.1, gravity: 9, drag: 1.5 });
    } else if (fx && pd.kind === 'kerikil') {
      // Segenggam kerikil dihamburkan: tanah rontok dari telapak tangan.
      fx.dust.burst(owner.localToWorld([0, pd.height, 0.6], _a), fx.n(10), { speed: 3, color: owner.palette.weapon, life: 0.5, size: 0.09, gravity: 10, drag: 1 });
    } else if (fx && pd.kind === 'air') {
      // Semburan dari mulut: air memercik di titik lepas.
      percikAir(fx, owner.localToWorld([0, pd.lepas ?? pd.height, pd.depan ?? 0.7], _a), owner.palette, 0.7, dirOf(yaw));
    } else if (fx && pd.kind !== 'rock') {
      // Kilat saat cahaya dilepas dari tangan.
      const at = owner.localToWorld([0, pd.height, 0.55], _a);
      fx.add.emit({ pos: at, life: 0.16, size: pd.kind === 'starArrow' ? 1.4 : 0.9, endSize: 0.1, color: 0xffffff, alpha: 0.9 });
      fx.add.burst(at, fx.n(pd.kind === 'starArrow' ? 10 : 5), { speed: 3, color: owner.palette.glow, life: 0.25, size: 0.14 });
    }
    this.game.emit('projectile', { owner, kind: pd.kind });
  }

  /** Sapuan dari badan ke titik lepas: lawan yang berada di antaranya langsung kena (jarak sangat dekat). */
  _pointBlank(owner, target, pd, start) {
    if (target.invulnerable) return false;
    const from = owner.localToWorld([0, pd.height, 0.3], _c);
    const r = target.hurtbox(_a, _b);
    if (segmentSegmentDist(from, start, _a, _b, _n, _m) > pd.radius + r) return false;
    if (target.armorFrames > 0) { this.game.emit('shieldBlock', { pos: _n.clone(), def: target }); return true; }
    _n.set(target.pos.x, target.tinggiKena(from.y), target.pos.z).lerp(from, 0.3);
    const dx = start.x - from.x, dz = start.z - from.z, l = Math.hypot(dx, dz) || 1;
    this.game.combat.resolve(owner, target, pd, _n.clone(), true, { x: dx / l, z: dz / l });
    return true;
  }

  /**
   * Hujan kerikil (`hujan`): batu ke-i melambung ke dekat tempat lawan berdiri saat dilepas dan mendarat `waktu` + i × `jeda`
   * frame kemudian (lebih lama bila lawan jauh), tersebar sampai `sebar` m di sekelilingnya. Lawan yang bergeser luput.
   */
  _lambung(p, owner, opp, putar) {
    const H = p.data.hujan, jauh = Math.hypot(opp.pos.x - p.pos.x, opp.pos.z - p.pos.z);
    const T = (H.waktu + p.i * H.jeda + Math.max(0, jauh - 7) * 1.6) * DT, r = H.sebar * Math.sqrt(p.i / Math.max(1, p.n - 1)), a = putar + p.i * 2.4;
    const x = opp.pos.x + Math.cos(a) * r, z = opp.pos.z + Math.sin(a) * r;
    p.dari = p.pos.clone();
    p.v = { x: (x - p.pos.x) / T, y: (0.06 - p.pos.y) / T + H.gravitasi * T / 2, z: (z - p.pos.z) / T };
    p.T = T;
    p.dir = { x: owner.forward(_n).x, z: owner.forward(_n).z };
    p.bayang = p.mesh.userData.bayang;
    p.bayang.position.x = x; p.bayang.position.z = z; p.bayang.scale.setScalar(0.3);
    this.game.scene.add(p.bayang);
  }

  /** Bola yang belum dilepas: menunggu di lingkaran kecil di depan-atas pemiliknya. */
  _tunggu(p) {
    const a = (p.i / p.n) * Math.PI * 2 + p.umur * 0.05;
    p.owner.localToWorld([Math.sin(a) * 0.55, p.data.height + 0.25 + Math.cos(a) * 0.4, 0.25], p.pos);
  }

  /** Bola pengejar: arah dibelokkan ke lawan (laju belok terbatas) dan tingginya mengikuti badan lawan pelan-pelan. */
  _kejar(p, target) {
    const mau = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z), kini = Math.atan2(p.dir.x, p.dir.z);
    const maks = THREE.MathUtils.degToRad(p.data.belok ?? 3), y = kini + THREE.MathUtils.clamp(sudut(mau - kini), -maks, maks);
    p.dir.x = Math.sin(y); p.dir.z = Math.cos(y);
    target.hurtbox(_a, _b);
    p.pos.y = Math.max(0.35, p.pos.y + THREE.MathUtils.clamp((_a.y + _b.y) / 2 - p.pos.y, -0.02, 0.02));
  }

  tick() {
    const g = this.game;
    for (const p of this.list) {
      if (p.dead) continue;
      const target = p.owner === g.f1 ? g.f2 : g.f1;
      if (p.tunda > 0) {
        if (p.owner.inHitstun || p.owner.hp <= 0) { this._kill(p, 'fade'); continue; }
        p.tunda--; p.umur++;
        this._tunggu(p);
        if (p.tunda > 0) continue;
        const y = Math.atan2(target.pos.x - p.pos.x, target.pos.z - p.pos.z) + p.geser;
        p.dir = { x: Math.sin(y), z: Math.cos(y) };
        g.emit('bolaLepas', { f: p.owner, pos: p.pos.clone(), kind: p.kind });
      }
      const step = p.data.speed * DT;
      const prev = _c.copy(p.pos);
      if (p.data.kejar && p.data.life - p.life < p.data.kejar && !target.larut) this._kejar(p, target);
      if (p.v) {
        // Kerikil melambung: lintasan peluru, hilang saat menyentuh tanah.
        const t = ++p.umur * DT;
        p.pos.set(p.dari.x + p.v.x * t, p.dari.y + p.v.y * t - p.data.hujan.gravitasi * t * t / 2, p.dari.z + p.v.z * t);
        if (t >= p.T) { p.pos.y = 0.06; this._kill(p, 'tanah'); continue; }
      } else { p.pos.x += p.dir.x * step; p.pos.z += p.dir.z * step; }
      if (p.kind === 'rock') p.pos.y = Math.max(0.3, p.pos.y - 0.004 * (p.data.life - p.life));
      if (p.data.lepas) {
        const t = Math.min(1, (p.data.life - p.life + 1) / p.data.turun);
        p.pos.y = p.data.height + (p.data.lepas - p.data.height) * (1 - t * t * (3 - 2 * t));
      }
      p.life--;
      // Rintangan (batang bambu, batu)
      if (segmentVsCylinders(prev, p.pos, g.arena.colliders, 0) < 1) { this._kill(p, 'wall'); continue; }
      if (Math.hypot(p.pos.x, p.pos.z) > g.arena.radius + 4) { this._kill(p, 'fade'); continue; }
      // Kerikil hanya mengenai lawan saat menurun (bukan selagi melambung naik).
      if (!target.invulnerable && (!p.v || p.umur * DT > p.v.y / p.data.hujan.gravitasi)) {
        const r = target.hurtbox(_a, _b);
        if (sphereCapsule(p.pos, p.data.radius, _a, _b, r)) {
          if (target.armorFrames > 0) { g.emit('shieldBlock', { pos: p.pos.clone(), def: target }); this._kill(p, 'shield'); continue; }
          g.combat.resolve(p.owner, target, p.data, p.pos, true, p.dir);
          this._kill(p, 'hit');
          continue;
        }
      }
      if (p.life <= 0) this._kill(p, 'fade');
    }
    // Proyektil berlawanan saling meniadakan.
    for (let i = 0; i < this.list.length; i++) for (let j = i + 1; j < this.list.length; j++) {
      const a = this.list[i], b = this.list[j];
      if (a.dead || b.dead || a.owner === b.owner) continue;
      if (a.pos.distanceTo(b.pos) < a.data.radius + b.data.radius) { this._kill(a, 'clash'); this._kill(b, 'clash'); g.emit('clash', { pos: a.pos.clone() }); }
    }
    this.list = this.list.filter((p) => !p.dead);
  }

  _kill(p, why) {
    p.dead = true;
    this.game.scene.remove(p.mesh);
    if (p.bayang) this.game.scene.remove(p.bayang);
    this.pool[p.kind].push(p.mesh);
    const color = p.kind === 'dart' ? weaponColor(p.data.warna?.jejak ?? 0xe3ebc8) : p.owner.palette.glow;
    if (why === 'hit' && p.kind === 'kabut') this.game.fx?.mistPuff(p.pos, p.owner.palette, 0.6);
    if (why !== 'hit' && why !== 'clear') this.game.emit('projectileEnd', { pos: p.pos.clone(), kind: p.kind, why, color, palette: p.owner.palette });
  }

  /** Lempar Bongkah, Sambit Kelapa, Lempar Kerikil: benda sudah di tangan selama ancang-ancang, lalu lepas sebagai proyektil. */
  _diTangan() {
    for (const f of [this.game.f1, this.game.f2]) {
      const pd = f?.move?.projectile, pegang = f && f.state === 'attack' && DITANGAN.has(pd?.kind) && f.ph && f.stateFrame < f.ph.st;
      if (f?.benda && (!pegang || f.benda.userData.kind !== pd.kind)) this._simpanBenda(f);
      if (!pegang) continue;
      const m = f.benda || (f.benda = this._mesh(pd.kind, f, pd)), t = Math.min(1, (f.stateFrame + 1) / (f.ph.st * 0.35));
      f.rig?.throwHand?.getWorldPosition(m.position);
      m.position.y += pd.kind === 'bongkah' ? 0.2 : -0.06; m.scale.setScalar(0.3 + 0.7 * t);
    }
  }

  _simpanBenda(f) {
    if (!f?.benda) return;
    this.game.scene.remove(f.benda); this.pool[f.benda.userData.kind].push(f.benda); f.benda = null;
  }

  /** Visual tiap frame render. */
  render(dt) {
    const fx = this.game.fx;
    this._diTangan();
    for (const p of this.list) {
      p.mesh.position.copy(p.pos);
      if (p.kind === 'rock') { p.spin += dt * 14; p.mesh.rotation.x = p.spin; }
      else if (p.kind === 'bongkah') {
        p.spin += dt * 9; p.mesh.rotation.x = p.spin;
        if (fx && Math.random() < 0.5) fx.dust.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5) * 0.8, y: 0, z: (Math.random() - 0.5) * 0.8 }, life: 0.5, size: 0.1, endSize: 0.05, color: Math.random() < 0.6 ? p.owner.palette.primary : p.owner.palette.secondary, gravity: 9, alpha: 0.9 });
      }
      else if (p.kind === 'kelapa') {
        p.spin += dt * 13; p.mesh.rotation.set(p.spin, Math.atan2(p.dir.x, p.dir.z), 0.5);
        if (fx && Math.random() < 0.3) fx.dust.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5) * 0.6, y: 0, z: (Math.random() - 0.5) * 0.6 }, life: 0.4, size: 0.06, endSize: 0.03, color: p.owner.palette.secondary, gravity: 8, alpha: 0.9 });
      }
      else if (p.kind === 'kerikil') {
        p.spin += dt * 11;
        p.mesh.userData.isi.rotation.set(p.spin + p.i, p.spin * 0.7 + p.i * 2, 0);
        const k = Math.min(1, p.umur * DT / p.T); // bayangan makin besar dan pekat menjelang jatuh
        p.bayang.scale.setScalar(0.3 + 0.7 * k); p.bayang.material.opacity = 0.12 + 0.38 * k;
      }
      else if (p.kind === 'air') {
        // Gumpalan air bergetar searah lesatannya; tetes tertinggal di belakang.
        p.spin += dt * 16;
        p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        p.mesh.scale.set(1 + Math.sin(p.spin) * 0.09, 1 - Math.sin(p.spin) * 0.09, 1 + Math.sin(p.spin * 0.7) * 0.12);
        p.mesh.userData.buih.rotation.z = p.spin * 0.6;
        if (fx) tetesAir(fx, { x: p.pos.x - p.dir.x * 0.4, y: p.pos.y, z: p.pos.z - p.dir.z * 0.4 }, p.owner.palette, 0.26, 0.2);
      }
      else if (API.has(p.kind)) {
        // Api pucat: nyala bergetar searah lesatannya, percik biru tertinggal di belakang.
        p.spin += dt * 24;
        const S = p.data.radius / 0.26;
        p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z);
        p.mesh.scale.setScalar(p.tunda > 0 ? S * Math.min(1, 0.45 + p.umur * 0.05) : S);
        p.mesh.userData.nyala.forEach((o, i) => { o.scale.z = (i ? 0.8 : 1.2) * (1 + Math.sin(p.spin * (1 + i * 0.4) + p.i) * 0.22); });
        if (fx && Math.random() < 0.7) {
          const P = p.owner.palette;
          fx.dust.emit({ pos: { x: p.pos.x - p.dir.x * 0.15, y: p.pos.y + (Math.random() - 0.5) * 0.14, z: p.pos.z - p.dir.z * 0.15 }, vel: { x: -p.dir.x * 1.2, y: 0.8, z: -p.dir.z * 1.2 }, life: 0.32, size: 0.2 * S, endSize: 0.03, color: Math.random() < 0.6 ? P.primary : P.glow, alpha: 0.75, drag: 1.5 });
        }
      }
      else if (p.kind === 'ember') {
        // Bola bara: selubung berputar & berdenyut, lidah api dan bara kecil tertinggal di belakang.
        p.spin += dt * 9;
        const [h, o] = p.mesh.userData.spin;
        h.rotation.set(p.spin, p.spin * 0.7, 0); o.rotation.set(-p.spin * 0.6, p.spin, 0);
        o.scale.setScalar(1.35 + Math.sin(p.spin * 2.3) * 0.12);
        if (fx) {
          const P = p.owner.palette;
          fx.add.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5) * 1.2 - p.dir.x * 2, y: 0.6 + Math.random(), z: (Math.random() - 0.5) * 1.2 - p.dir.z * 2 }, life: 0.3, size: 0.42, endSize: 0.06, color: Math.random() < 0.5 ? P.glow : P.accent, drag: 2 });
          if (Math.random() < 0.5) fx.add.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5) * 2, y: Math.random() * 1.5, z: (Math.random() - 0.5) * 2 }, life: 0.5, size: 0.1, endSize: 0.02, color: 0xffd27a, drag: 1 });
        }
      }
      else if (p.kind === 'kabut') {
        // Kabut Merayap: gumpalan berpilin & berdenyut, kabut tipis tertinggal di belakang.
        p.spin += dt * 2.2;
        p.mesh.userData.spin.forEach((o, i) => {
          o.rotation.set(p.spin * (0.6 + i * 0.13), p.spin * (1 - i * 0.1), 0);
          o.scale.setScalar(o.userData.base * (1 + Math.sin(p.spin * 2 + i * 1.7) * 0.12));
        });
        if (fx && Math.random() < 0.6) {
          const P = p.owner.palette;
          fx.dust.emit({ pos: { x: p.pos.x - p.dir.x * 0.3 + (Math.random() - 0.5) * 0.5, y: 0.2 + Math.random() * 0.6, z: p.pos.z - p.dir.z * 0.3 + (Math.random() - 0.5) * 0.5 }, vel: { x: -p.dir.x * 0.8, y: 0.15, z: -p.dir.z * 0.8 }, life: 0.7, size: 0.4, endSize: 0.9, color: Math.random() < 0.5 ? P.accent : P.glow, alpha: 0.4, drag: 1.5 });
        }
      }
      else if (p.kind === 'angin') {
        // Sabit angin bergetar halus; titik angin tersibak dari kedua ujungnya.
        p.spin += dt * 30;
        p.mesh.userData.tilt.rotation.z = 0.45 + Math.sin(p.spin) * 0.04;
        if (fx && Math.random() < 0.8) {
          const P = p.owner.palette, s = Math.random() < 0.5 ? 1 : -1, rx = p.dir.z, rz = -p.dir.x;
          fx.add.emit({ pos: { x: p.pos.x + rx * s * 0.4, y: p.pos.y + s * 0.18, z: p.pos.z + rz * s * 0.4 }, vel: { x: -p.dir.x * 3 + rx * s, y: 0, z: -p.dir.z * 3 + rz * s }, life: 0.3, size: 0.12, endSize: 0.02, color: Math.random() < 0.5 ? P.glow : 0xffffff, drag: 2 });
        }
      }
      else if (p.kind === 'gelombang') {
        // Gelombang kejut membesar sepanjang lesatan; riak cahaya tertinggal.
        const k = 1 - p.life / p.data.life;
        p.mesh.userData.grow.scale.setScalar(0.85 + k * 0.9);
        if (fx && Math.random() < 0.5) fx.add.emit({ pos: p.pos, vel: { x: -p.dir.x * 2, y: 0, z: -p.dir.z * 2 }, life: 0.25, size: 0.5 + k * 0.4, endSize: 0.1, color: p.owner.palette.glow, alpha: 0.35 });
      }
      else if (p.kind === 'dart') {
        // Jejak tipis anak sumpit (warna jejak senjata), tidak semerah cahaya ilmu.
        if (fx && Math.random() < 0.7) fx.add.emit({ pos: p.pos, life: 0.16, size: 0.07, endSize: 0.01, color: weaponColor(p.data.warna?.jejak ?? 0xe3ebc8), alpha: 0.7 });
      } else if (fx) {
        fx.add.emit({ pos: p.pos, vel: { x: (Math.random() - 0.5), y: (Math.random() - 0.5), z: (Math.random() - 0.5) }, life: 0.25, size: p.kind === 'starArrow' ? 0.3 : 0.16, color: p.owner.palette.glow });
      }
    }
  }

  clear() {
    for (const p of this.list) this._kill(p, 'clear');
    this.list = [];
    for (const f of [this.game.f1, this.game.f2]) this._simpanBenda(f);
  }
}
