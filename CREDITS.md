# Kredit aset

Semua kode, desain karakter, jurus, musik, dan efek dibuat sendiri untuk game ini. Aset luar hanya yang berlisensi **CC0**.

## Model & animasi 3D — Quaternius (CC0 1.0)

| Paket | Sumber | Dipakai |
|---|---|---|
| **Universal Base Characters** [Standard] | https://quaternius.itch.io/universal-base-characters · https://quaternius.com | `Superhero_Male_FullBody` (badan dasar pria), `Superhero_Female_FullBody` (badan dasar wanita), rambut `Hair_Buzzed`, `Hair_BuzzedFemale` & `Hair_Long`, tekstur mata `T_Eye_Brown.png` |
| **Universal Animation Library** [Standard] | https://quaternius.itch.io/universal-animation-library | `UAL1_Standard.glb`: Sword_Idle, Walk_Loop, Sprint_Loop, Jump_Land, Sword_Attack, Spell_Simple_Enter, Spell_Simple_Shoot, Hit_Chest, Hit_Head, Idle_Torch_Loop, Fixing_Kneeling, Idle_Loop, Jog_Fwd_Loop, Pistol_Aim_Up, Pistol_Shoot, Punch_Cross, Punch_Jab, Push_Loop |
| **Universal Animation Library 2** [Standard] | https://quaternius.itch.io/universal-animation-library-2 | `UAL2_Standard.glb`: NinjaJump_Idle_Loop, Sword_Regular_A/B/C, Sword_Dash, Sword_Block, Melee_Hook, OverhandThrow, Shield_OneShot, Idle_Shield_Break, Hit_Knockback, LayToIdle, Farm_Harvest, Farm_PlantSeed, Idle_FoldArms_Loop, Sword_Heavy_Combo, Sword_Regular_Combo, Zombie_Idle_Loop, Zombie_Walk_Fwd_Loop |

Lisensi: CC0 1.0 Universal (Public Domain Dedication) — https://creativecommons.org/publicdomain/zero/1.0/ · Models by @Quaternius.

Perubahan untuk game ini (oleh `scripts/siapkan-model.mjs`): tekstur kulit/pakaian dibuang dan badan diwarnai ulang per wilayah tubuh dari palet karakter (`CLAUDE.md` §2), rambut diubah menjadi mesh kaku pada tulang kepala, animasi dipilih/dipotong (jejak skala & translasi selain panggul dibuang), sebagian klip dicerminkan saat dimuat, lalu dikompres (meshopt). Senjata, pakaian & hiasan, skala tulang per karakter, dan gerak tendangan dibuat dengan kode.

## Audio

Lihat `assets/audio/CREDITS.md` (saat ini semua bunyi prosedural, belum ada berkas audio luar).
