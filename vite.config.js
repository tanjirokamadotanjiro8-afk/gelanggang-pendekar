import { defineConfig } from 'vite';

// Base path mengikuti nama repositori saat dibangun di GitHub Actions
// (GITHUB_REPOSITORY = "pemilik/nama-repo"), atau VITE_BASE bila diisi manual.
// Untuk Capacitor/Android nanti, bangun dengan VITE_BASE=./
function resolveBase() {
  if (process.env.VITE_BASE) return process.env.VITE_BASE;
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo && process.env.GITHUB_ACTIONS) {
    const name = repo.split('/')[1];
    if (name.endsWith('.github.io')) return '/';
    return `/${name}/`;
  }
  return './';
}

export default defineConfig({
  base: resolveBase(),
  // Folder assets/ disajikan apa adanya: model .glb/.gltf, audio CC0, dan models.config.json
  publicDir: 'assets',
  build: {
    outDir: 'dist',
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
  server: { host: true },
});
