import './ui/styles.css';
import { Game } from './core/game.js';
import { loadModelConfig } from './characters/modelLoader.js';

async function boot() {
  // Mode uji bentuk kujang: siluet 2D hasil telusuran di samping model 3D (lihat src/ui/kujangUji.js).
  if (new URLSearchParams(location.search).get('kujang') === 'uji') {
    const { mulaiUjiKujang } = await import('./ui/kujangUji.js');
    return mulaiUjiKujang(document.getElementById('view'), document.getElementById('ui'));
  }
  await loadModelConfig();
  const game = new Game(document.getElementById('view'), document.getElementById('ui'));
  game.start();
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('ui').innerHTML = `<div class="screen"><h2 class="screen-title">Gagal memuat</h2><p>${e.message}</p></div>`;
});
