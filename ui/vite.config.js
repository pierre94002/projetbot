import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

// Bac à sable (docs/bac-a-sable.md) : node_modules y est une JONCTION vers
// celui du dépôt. Vite range son cache de dépendances dans node_modules/.vite :
// sans ceci, l'interface du bac l'écrirait DANS le dépôt, sous l'interface de
// Pierre qui tourne en même temps — et comme la racine du projet entre dans
// l'empreinte de ce cache, chacune invaliderait celui de l'autre à chaque
// démarrage. Le cache reste donc à côté du code quand node_modules est un lien
// (ou avec CM_BAC_A_SABLE). Hors bac, rien ne change.
const ICI = fileURLToPath(new URL('.', import.meta.url));
const modulesPartages = (() => {
  try {
    return fs.lstatSync(path.join(ICI, 'node_modules')).isSymbolicLink();
  } catch {
    return false;
  }
})();
const cacheAPart = modulesPartages || /^\s*(1|true|oui|yes|on)\s*$/i.test(process.env.CM_BAC_A_SABLE ?? '');

// Lot V3 de la vitesse (29/12/2026) : l'interface CONSTRUITE (ui/scripts/lancer-interface.mjs, lancé par
// demarrer-cotemaster.bat). Elle est rangée HORS OneDrive, dans un dossier à elle : une construction efface puis
// réécrit des dizaines de fichiers, que OneDrive synchroniserait, pourrait verrouiller ou laisser « en ligne seulement ».
// Ce dossier est À CÔTÉ de la vraie base (%USERPROFILE%\CoteMaster\match-stats.db) : le lanceur refuse de le vider
// s'il n'a pas son nom ou s'il contient une base (verifierDossier). Dans le bac (cacheAPart), il reste à côté du code,
// comme le cache (ou ailleurs pour les essais : CM_DOSSIER_CONSTRUIT), et l'interface peut prendre un autre port
// (CM_PORT_INTERFACE) : 5173 est celui de l'appli de Pierre.
const DOSSIER_CONSTRUIT = cacheAPart
  ? process.env.CM_DOSSIER_CONSTRUIT?.trim() || path.join(ICI, 'dist')
  : path.join(os.homedir(), 'CoteMaster', 'interface-construite');
const PORT_INTERFACE = cacheAPart && /^\d{4,5}$/.test(process.env.CM_PORT_INTERFACE ?? '') ? Number(process.env.CM_PORT_INTERFACE) : 5173;

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  ...(cacheAPart ? { cacheDir: path.join(ICI, '.vite-cache') } : {}),
  // Aucune configuration PostCSS cherchée hors de ui/ (Vite remonterait les dossiers jusqu'au dossier personnel) :
  // l'interface n'en a pas, et l'empreinte du lanceur (scripts/lancer-interface.mjs) ne lit que ui/.
  css: { postcss: {} },
  build: {
    outDir: DOSSIER_CONSTRUIT,
    emptyOutDir: true
  },
  server: {
    port: PORT_INTERFACE,
    strictPort: true
  },
  // L'interface construite, à la même adresse : le serveur n'accepte que http://localhost:5173 (CORS_ORIGIN).
  preview: {
    port: PORT_INTERFACE,
    strictPort: true
  }
});
