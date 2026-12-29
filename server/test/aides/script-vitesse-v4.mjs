/**
 * Exécuté DANS une copie de travail (cf. isolement.mjs), jamais directement :
 *   node --import garde.mjs script-vitesse-v4.mjs <serveur de la copie>
 *
 * Lot V4 de la vitesse (29/12/2026) : les routes légères des résultats et la réponse courte de l'enregistrement des
 * pronostics, servies par la vraie application (createApp, toutes les routes montées), sans réseau, sur les fichiers
 * FABRIQUÉS de la copie (match-results.json, predictions.json) — jamais les vrais. Comme script-vitesse-v2a.mjs : la base
 * est celle de la copie (sinon on s'arrête), et scripts/merge-match-stats.mjs est recopié dans la copie avant de la charger.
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
const lire = async (methode, url, corps) => {
  const r = await requeteExpress(app, methode, url, corps);
  return { code: r.code, corps: r.corps, brut: JSON.stringify(r.corps) };
};
const entree = (matchId, market) => ({ matchId, homeName: 'Ville A', awayName: 'Ville B', league: 'Essai', market, predictedOutcome: 'home', predictedLabel: 'Ville A', predictedOdds: 1.8 });
const sale = (matchId) => ({ matchId, homeName: 'Ville A', awayName: 'Ville B', market: 'Résultat', predictedLabel: 'Ville A', predictedOdds: '1.8', commenceTime: 'pas une date' });
const s = {
  tout: await lire('GET', '/api/match-results'),
  desPronostics: await lire('GET', '/api/match-results/des-pronostics'),
  duMatch: await lire('GET', '/api/match-results/match/evt-a'),
  duMatchCode: await lire('GET', `/api/match-results/match/${encodeURIComponent('web 2026/12/19')}`),
  absent: await lire('GET', '/api/match-results/match/evt-absent'),
  courte: await lire('POST', '/api/predictions?reponse=courte', { entries: [entree('evt-neuf-1', 'Résultat'), entree('evt-neuf-2', 'Résultat')] }),
  longue: await lire('POST', '/api/predictions', { entries: [entree('evt-neuf-3', 'Résultat')] }),
  autre: await lire('POST', '/api/predictions?reponse=longue', { entries: [entree('evt-neuf-4', 'Résultat')] }),
  refus: await lire('POST', '/api/predictions?reponse=courte', { entries: [] }),
  // Relecture du lot : une entrée « sale » (cote en texte, avantage absent, coup d'envoi illisible) écrite en réponse
  // courte, puis la même en réponse longue ; une entrée sans équipe à domicile, refusée en réponse courte.
  courteSale: await lire('POST', '/api/predictions?reponse=courte', { entries: [sale('evt-sale-c')] }),
  refusCourt: await lire('POST', '/api/predictions?reponse=courte', { entries: [{ matchId: 'evt-sans-nom', awayName: 'Ville B', market: 'Résultat', predictedLabel: 'Ville A', predictedOdds: 1.8 }] }),
  longueSale: await lire('POST', '/api/predictions', { entries: [sale('evt-sale-l')] })
};
console.log(JSON.stringify(s));
