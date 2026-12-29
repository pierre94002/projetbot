/**
 * Exécuté DANS une copie de travail (cf. isolement.mjs), jamais directement :
 *   node --import garde.mjs script-vitesse-v2a.mjs <serveur de la copie>
 *
 * Lot V2a de la vitesse (29/12/2026) : GET /api/match-ai-analysis/ids servi par la vraie application (createApp, toutes
 * les routes montées), sans réseau, sur le fichier des analyses FABRIQUÉ de la copie — jamais le vrai. À côté : la page
 * d'un match nommé « ids » (/match/ids), et la liste complète (GET /), témoin que le fichier fabriqué est bien lu.
 * Comme script-boucle-routes.mjs : la base est celle de la copie (sinon on s'arrête), et scripts/merge-match-stats.mjs,
 * que l'application importe hors de src, est recopié dans la copie avant de la charger.
 * Sortie : une ligne JSON, chaque réponse avec son code, son corps et son texte brut.
 */

import path from 'node:path';
import { importeur, requeteExpress } from './versionsMoteurCommun.mjs';
import { recopierScripts } from './claudeSimule.mjs';

const [serveur] = process.argv.slice(2);
const imp = importeur(serveur);
const { resolveDbPath } = await imp('data/db/matchStatsDb.js');
if (path.resolve(resolveDbPath()).toLowerCase() !== path.resolve(process.env.MATCH_STATS_DB).toLowerCase()) throw new Error('Base inattendue');
recopierScripts(serveur);
const { createApp } = await imp('app.js');
const app = createApp();
const lire = async (url) => {
  const r = await requeteExpress(app, 'GET', url);
  return { code: r.code, corps: r.corps, brut: JSON.stringify(r.corps) };
};
const s = {
  ids: await lire('/api/match-ai-analysis/ids'),
  match: await lire('/api/match-ai-analysis/match/ids'),
  tout: await lire('/api/match-ai-analysis')
};
console.log(JSON.stringify(s));
