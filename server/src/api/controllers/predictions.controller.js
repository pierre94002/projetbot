import {
  listPredictions,
  upsertPredictions,
  updatePredictionStatus,
  deletePrediction,
  avecAVerifier
} from '../../data/repositories/predictionsRepository.js';
import { preparerAVerifierParNoms, familleDuMarche } from '../../data/controleQuotidien.js';
import { lireControle } from '../../data/repositories/controleQuotidienRepository.js';
import { ApiError } from '../middlewares/errorHandler.js';

const VALID_STATUSES = new Set(['pending', 'correct', 'incorrect', 'void']);

/**
 * Étape 14 : la règle « à vérifier » d'un pronostic du journal. Seuls ceux que
 * le contrôle quotidien peut concerner sont regardés : en attente, ou joués
 * depuis le début de sa fenêtre (30 jours) ; les plus anciens restent sans
 * marque. Les raisons générales (magasin pas à jour, FotMob en panne) ne
 * valent que pour un pronostic en attente.
 */
function regleAVerifier() {
  let verifier;
  try {
    verifier = preparerAVerifierParNoms();
  } catch {
    return null;
  }
  const lu = lireControle();
  const debut = lu.etat === 'pret' ? lu.controle.fenetre?.du ?? null : null;
  return (p) => {
    const jour = String(p.commenceTime ?? p.day ?? '').slice(0, 10);
    const enAttente = p.status === 'pending';
    if (!enAttente && (!debut || !jour || jour < debut)) return null;
    return verifier({ league: p.league ?? null, date: jour, homeName: p.homeName, awayName: p.awayName, famille: familleDuMarche(p.marketId ?? p.market), global: enAttente });
  };
}

export function getPredictions(req, res) {
  res.json({ entries: avecAVerifier(listPredictions(), regleAVerifier()) });
}

function validateEntry(entry, index) {
  const { matchId, homeName, awayName, market, predictedOutcome, predictedLabel, predictedOdds, action } = entry ?? {};
  if (!matchId || !homeName || !awayName || !market || !predictedLabel) {
    throw new ApiError(400, `Entrée ${index + 1} : "matchId", "homeName", "awayName", "market" et "predictedLabel" sont requis.`);
  }
  const numericOdds = Number(predictedOdds);
  if (!Number.isFinite(numericOdds)) {
    throw new ApiError(400, `Entrée ${index + 1} : "predictedOdds" doit être un nombre.`);
  }
  return {
    matchId,
    homeName,
    awayName,
    league: entry.league ?? null,
    market,
    predictedOutcome: predictedOutcome ?? null,
    predictedLabel,
    predictedOdds: numericOdds,
    action: action ?? null,
    edgePercent: Number(entry.edgePercent) || 0,
    // Coup d'envoi : c'est lui qui permet au règlement automatique de
    // retrouver le résultat d'un match scanné plusieurs jours à l'avance.
    commenceTime: typeof entry.commenceTime === 'string' && !Number.isNaN(Date.parse(entry.commenceTime)) ? entry.commenceTime : null,
    // Identifiant de marché structuré + paramètres (cf. sports/football/markets.js)
    // — optionnels : absents pour tout ce qui a été journalisé avant la
    // migration, jamais requis ici pour ne pas casser un futur sport qui
    // n'aurait pas encore cette dérivation.
    marketId: entry.marketId ?? null,
    params: entry.params ?? null,
    // Étape 25 du plan : la version du moteur qui a calculé ce pronostic (engineVersion de l'analyse) ;
    // absente ou illisible : « sans version », jamais un numéro deviné.
    engineVersion: Number.isInteger(entry.engineVersion) && entry.engineVersion >= 1 ? entry.engineVersion : null
  };
}

export function postPredictions(req, res) {
  const { entries } = req.body ?? {};
  if (!Array.isArray(entries) || entries.length === 0) throw new ApiError(400, 'Au moins une entrée ("entries") est requise.');

  const log = upsertPredictions(entries.map(validateEntry));
  // Lot V4 de la vitesse (29/12/2026) : « ?reponse=courte » (Mes paris, à chaque scan, par paquets de 100) : le seul
  // nombre d'entrées reçues, au lieu du journal entier (6,8 Mo par paquet). Sans elle, la réponse d'avant.
  if (req.query?.reponse === 'courte') {
    res.status(201).json({ enregistres: entries.length });
    return;
  }
  res.status(201).json({ entries: log });
}

export function patchPredictionStatus(req, res) {
  const { status } = req.body ?? {};
  if (!VALID_STATUSES.has(status)) throw new ApiError(400, `Statut invalide : "${status}".`);

  const entry = updatePredictionStatus(req.params.entryId, status);
  if (!entry) throw new ApiError(404, `Entrée introuvable : ${req.params.entryId}`);
  res.json(entry);
}

export function removePrediction(req, res) {
  const deleted = deletePrediction(req.params.entryId);
  if (!deleted) throw new ApiError(404, `Entrée introuvable : ${req.params.entryId}`);
  res.status(204).send();
}
