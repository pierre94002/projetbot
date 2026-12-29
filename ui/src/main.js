import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import { router } from './router/index.js';
import '@/assets/styles/main.css';

// Lot V3 de la vitesse (29/12/2026) : l'interface est CONSTRUITE à chaque lancement de CôteMaster
// (ui/scripts/lancer-interface.mjs). Un onglet resté ouvert pendant une relance demande alors des morceaux de page
// d'avant, effacés par la construction : Vite le signale par « vite:preloadError ». On recharge la page (la nouvelle
// version), au plus une fois par minute, pour ne jamais boucler si un morceau manque vraiment.
window.addEventListener('vite:preloadError', (event) => {
  const cle = 'cotemaster-rechargement-apres-construction';
  try {
    if (Date.now() - (Number(window.sessionStorage.getItem(cle)) || 0) < 60_000) return;
    window.sessionStorage.setItem(cle, String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.mount('#app');
