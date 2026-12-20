import './ui/styles.css';
import { Game } from './core/game.js';
import { loadModelConfig } from './characters/modelLoader.js';

async function boot() {
  await loadModelConfig();
  const game = new Game(document.getElementById('view'), document.getElementById('ui'));
  game.start();
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('ui').innerHTML = `<div class="screen"><h2 class="screen-title">Gagal memuat</h2><p>${e.message}</p></div>`;
});
