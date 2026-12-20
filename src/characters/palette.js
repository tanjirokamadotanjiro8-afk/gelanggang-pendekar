// Palet resmi — HARUS sama dengan tabel di CLAUDE.md §2.
export const PALETTES = {
  raka:  { primary: 0x8b5a2b, secondary: 0x4f7942, accent: 0x9c9a8e, skin: 0xc68b59, hair: 0x3a2616, weapon: 0xc9b26b, glow: 0xe0a040 },
  sekar: { primary: 0x1f4e9c, secondary: 0xc8d0da, accent: 0xeaf2ff, skin: 0xe0ac80, hair: 0x1c2340, weapon: 0x8fb3e0, glow: 0x9fd8ff },
  bara:  { primary: 0x7a1414, secondary: 0x1a1a1a, accent: 0xff6a1a, skin: 0xb8774a, hair: 0x2a1010, weapon: 0x3a3a3a, glow: 0xff8a2a },
  kabut: { primary: 0x8a8a92, secondary: 0x6b4f8c, accent: 0xd7cce8, skin: 0xd9b391, hair: 0x5a5068, weapon: 0xa9a9b8, glow: 0xc9b8f0 },
};

/** Varian palet pemain 2 untuk pertandingan cermin (CLAUDE.md §2). */
export function mirrorPalette(p) {
  const dark = (c) => {
    const r = ((c >> 16) & 255) * 0.75, g = ((c >> 8) & 255) * 0.75, b = (c & 255) * 0.75;
    return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  };
  return { ...p, primary: dark(p.primary), secondary: dark(p.secondary) };
}
