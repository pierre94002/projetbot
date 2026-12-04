/**
 * cinqMatchs365.mjs — les 5 matchs E1 d'I3 et d'I4 (lot C-5 ; conception C-E1, annexe F.2), écrits dans la COPIE de la
 * base de l'enveloppe par les vrais modules (identiteDuMatch365, finDeMatch365, meta365, rangee365, ecrireRangees365)
 * depuis des feuilles enregistrées, et leurs résultats dans le match-results.json de copie (merge-daily-results.mjs).
 * Aide d'essai : n'est importée que par i3Reglement365 et i4Juge365, qui vérifient l'enveloppe AVANT de l'importer.
 *   normale             : une feuille « Ended » du 02/12, verdict espn ;
 *   prolongation-buts   : Bayer Leverkusen 4-5 RB Leipzig (DFB Pokal, 02/12, après prolongation ; 3-3 à la 90e) ;
 *   prolongation-sans   : une feuille « After ET » du 02/12 dont les DEUX clubs sont dans la table de B : Mirandes 5-4
 *                         CD Leganés, sinon AD Ceuta FC 1-2 Cadiz CF (Copa del Rey) ; écrite en « corrige »
 *                         (prolongation, au score final de la feuille) SANS déroulé : `events` NULL, le cas
 *                         « prolongation sans events » de § 6.1. (Zamora – Real Valladolid, choisi d'abord, est refusé
 *                         par l'identité : Zamora CF, n° 185 chez 365Scores, n'est pas dans la table — I1, 03/12.)
 *   non-controle        : une autre feuille « Ended » du 02/12, verdict non-controle ;
 *   tirs-au-but         : Holstein Kiel – Hoffenheim (DFB Pokal, 1-1, tirs au but ; feuille du 28/10 de fins/,
 *                         recalée au 03/12 19:45Z : E1 refuse tout jour avant le 30/11), sinon Willem II – Excelsior
 *                         (Coupe des Pays-Bas, 01/12, 1-1, tirs au but).
 * Une feuille qui ne s'écrit pas est passée et la suivante est prise ; sa RAISON est dite au journal (reprise 1 du lot
 * C-5, décision 10) : compétition hors de competitions365, identité (verdict, motif, raison), refus de rangee365, bilan
 * d'ecrireRangees365 (crees, dejaConnues, misAJour, motifs de refus). Si aucune feuille d'un cas ne s'écrit, l'erreur
 * donne la raison de chacune.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { identiteDuMatch365, lecteursDuMagasin365, jourUtc365 } from '../../src/data/sources365/identiteDuMatch365.js';
import { finDeMatch365 } from '../../src/data/sources365/finsDeMatch.js';
import { meta365 } from '../../src/data/sources365/meta365.js';
import { competitionDe365 } from '../../src/data/sources365/competitions365.js';
import { rangee365 } from '../../src/data/sources365/rangee365.js';
import { ecrireResultats365 } from '../../src/data/sources365/etapes365.js';
import { ecrireRangees365 } from '../../src/data/db/matchStatsDb.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const F365 = path.resolve(ICI, '..', '..', 'data', 'fixtures', '365');
const feuille = (f) => JSON.parse(fs.readFileSync(path.join(F365, f), 'utf8')).game;

export async function poserCinqMatchs365({ database, cheminResultats, dossierTampon, maintenant = new Date(), journal = (t) => console.log(t) }) {
  const lecteurs = await lecteursDuMagasin365(database);
  const poses = [];
  const passees = [];
  /** Écrit la rangée d'un cas : rend null si elle est créée, sinon la raison. */
  async function essayer(cas, game, verdict, { correction = null, fin = undefined } = {}) {
    const comp = competitionDe365(game.competitionId);
    if (!comp) return `compétition 365Scores ${game.competitionId} hors de competitions365`;
    const id = identiteDuMatch365(game, { lecteurs, calendrierGarde: [], matchs365DuJour: () => null });
    if (id.identite !== 'table' || !id.home?.teamId || !id.away?.teamId) {
      return `identité ${id.identite ?? 'aucune'} (verdict ${id.verdict ?? '—'}, motif ${id.motif ?? '—'}${id.raison ? ` : ${id.raison}` : ''}) ; domicile ${id.home?.teamId ?? 'sans identifiant'}, extérieur ${id.away?.teamId ?? 'sans identifiant'}`;
    }
    const finLue = fin === undefined ? finDeMatch365(game) : fin;
    const entree = { gameId: Number(game.id), league: id.league ?? comp.league, kickoff: game.startTime, date: jourUtc365(game.startTime), home: id.home, away: id.away, identite: id.identite };
    let rangee;
    try {
      rangee = rangee365({ entree, fin: finLue, meta: meta365(game, entree.league), identites: id, verdict, correction, maintenant });
    } catch (error) {
      return `rangee365 refuse : ${error.message}`;
    }
    const w = ecrireRangees365([{ verdict, rangee, idsDomicile: [rangee.home_id], idsExterieur: [rangee.away_id] }], { database });
    if (w.crees !== 1) {
      return `ecrireRangees365 : crees ${w.crees}, dejaConnues ${w.dejaConnues}, misAJour ${w.misAJour}${w.refus?.length ? ` ; refus : ${w.refus.map((x) => x.motif).join(' ; ')}` : ''}`;
    }
    poses.push({
      cas, gameId: entree.gameId, league: rangee.league, date: rangee.date, kickoff: rangee.meta.kickoff, homeName: rangee.home_name, awayName: rangee.away_name,
      homeId: rangee.home_id, awayId: rangee.away_id, score: [rangee.home_goals, rangee.away_goals], reason: rangee.meta.reason, controle: rangee.controle,
      events: rangee.events, a90: finLue?.scoreA90 ? [finLue.scoreA90.home, finLue.scoreA90.away] : null
    });
    return null;
  }
  async function poser(cas, game, verdict, options) {
    const raison = await essayer(cas, game, verdict, options);
    if (raison === null) return true;
    passees.push({ cas, gameId: game?.id ?? null, raison });
    journal(`cinqMatchs365 : ${cas}, feuille ${game?.id} (${game?.homeCompetitor?.name} – ${game?.awayCompetitor?.name}) passée : ${raison}`);
    return false;
  }
  const raisonsDe = (cas) => passees.filter((p) => p.cas === cas).map((p) => `${p.gameId} : ${p.raison}`).join(' | ') || 'aucune feuille essayée';
  /** La première feuille de `jeux` qui s'écrit ; aucune : l'erreur dit la raison de chacune. */
  async function premiere(cas, jeux, verdict, options = () => ({})) {
    for (const g of jeux) if (await poser(cas, g, verdict, options(g))) return;
    throw new Error(`${cas} : aucune feuille écrite — ${raisonsDe(cas)}`);
  }
  const finis = fs.readdirSync(F365).filter((f) => f.startsWith('feuille-')).map(feuille)
    .filter((g) => g.statusText === 'Ended' && jourUtc365(g.startTime) === '2026-12-02').sort((a, b) => a.id - b.id);
  let i = 0;
  while (i < finis.length && !(await poser('normale', finis[i], 'espn'))) i += 1;
  i += 1;
  while (i < finis.length && !(await poser('non-controle', finis[i], 'non-controle'))) i += 1;
  await premiere('prolongation-buts', [feuille('feuille-4888750.json')], 'espn');
  // Sans déroulé : une correction (prolongation, au score final de la feuille) sans fin S1, donc `events` NULL
  // (rangee365 ne les prend qu'à S1).
  await premiere('prolongation-sans', [feuille('feuille-4899384.json'), feuille('feuille-4899400.json')], 'corrige',
    (g) => ({ correction: { score: [g.homeCompetitor.score, g.awayCompetitor.score], fin: 'afterextra' }, fin: null }));
  const kiel = JSON.parse(fs.readFileSync(path.join(F365, 'fins', 'game-4847395.json'), 'utf8'));
  const g = kiel.game ?? kiel;
  await premiere('tirs-au-but', [{ ...g, startTime: '2026-12-03T19:45:00+00:00' }, feuille('feuille-4887735.json')], 'espn');
  if (poses.length !== 5) {
    throw new Error(`cinq matchs attendus, ${poses.length} écrits : ${poses.map((p) => p.cas).join(', ')} — normale : ${raisonsDe('normale')} — non-controle : ${raisonsDe('non-controle')}`);
  }
  const w2 = await ecrireResultats365(poses.map((p) => ({ date: p.date, league: p.league, homeName: p.homeName, awayName: p.awayName, homeGoals: p.score[0], awayGoals: p.score[1], source: '365scores', ...(p.controle === 'corrige' ? { correctsScore: true } : {}) })), { cheminResultats, dossierTampon });
  if (w2.erreur) throw new Error(`match-results.json non écrit : ${w2.erreur}`);
  return poses;
}
