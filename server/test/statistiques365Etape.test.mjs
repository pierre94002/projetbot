/**
 * Lot E2a (07/12/2026), conception E2a v2 § 5 à § 7 et § 9 — l'étape « Statistiques d’équipe (365Scores) »
 * (lancerStatistiques365, etapes365.js), SANS BASE : client 365Scores, magasin et liens fabriqués ; l'état de la passe
 * (`ctx.passe365`) est posé à la main avec le VRAI budget et le VRAI client de la passe (creerBudget365,
 * clientDeLaPasse365). Aucun fichier écrit, aucun réseau.
 *   node --test server/test/statistiques365Etape.test.mjs        (depuis le dossier du code de la piste p-365)
 * Couvre : Budget, Pannes, Vides, Alerte, la marque côté étape (pas de redemande, une seule après 24 h),
 * Seconde passe, les prioritaires, le bilan qui nomme les rangées.
 * Lot E2a-b (07/12, relecture du code E2a) : 20 par passe et passe déjà chargée (I5), budget sans requête neutre (m3),
 * m12 retiré (I4), refus « de forme » comptés en panne et liste vide qui garde l'alerte (I2 (a), (c)), 5 vides de suite
 * avec le VRAI client365 à transport fabriqué (I2 (b), I4), trop jeune / Just Ended / colonnes manquantes (I3),
 * pronostics J+2 de l'arriéré sans « warn » (I8), côté inversé (m1), erreur du magasin (m2).
 * Lot E2a-Q7 (07/12, décision de Pierre, Q7) : aucune requête avant 24 h (essai 11 récrit), les tirs dans la révision 1
 * (IDS_REVISION_1), la famille des tirs coupée dite « écrit sans tirs » (essai 11), les tirs au magasin (essai 15).
 * Lot E2a-48h (mesure du 09/12) : aucune requête avant 48 h (essai 11 : 47 h 59 non lu, 48 h pile lu) ; T0 gardé.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  creerEtapes365, creerBudget365, clientDeLaPasse365, requetesCE1DuJour, COUT_MAX_365, TYPES_C_E1_365, STATS_PAR_PASSE_365,
  STATS_PAR_JOUR_365, PASSES_STATS_MUETTES, PANNES_STATS_DE_SUITE_365, RAISONS_STATS_MUETTES_365, suiteStats365,
  ARRETS_STATS_365, PASSE_CHARGEE_STATS_365, AGE_MIN_STATS_365_MS, MARQUES_SANS_CHIFFRES_365
} from '../src/data/sources365/etapes365.js';
import { Erreur365, creerClient365 } from '../src/data/sources365/client365.js';
import { aReprendre365, MOTIFS_STATISTIQUES_365 } from '../src/data/sources365/statistiques365.js';
import { texteAlerteStats365, RAISONS_STATS_365, LIBELLE_ALERTE_STATS_365 } from '../../ui/src/utils/alerteStats365.js';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const MODELE = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'data', 'fixtures', '365', 'statistiques', 'stats-4732631.json'), 'utf8'));
const H = 3_600_000;
// Lot E2a-Q7 : 16 h UTC (10 h avant), pour 24 h passées au 06/12 à 15 h (l'heure par défaut) ; le jour UTC de la passe
// reste le 07/12 (6 h de plus au plus). Lot E2a-48h : T0 gardé, les rangées à lire reculées d'un jour (49 h au moins).
const T0 = Date.parse('2026-12-07T16:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const copie = (x) => JSON.parse(JSON.stringify(x));
const AUCUN = { paris: [], pronostics: [] };
/** Les identifiants 365Scores de la révision 1 : les 9, et (lot E2a-Q7) la famille des tirs 3, 4, 5, 6, 146, 147. */
const IDS_REVISION_1 = new Set([8, 9, 2, 12, 25, 15, 23, 10, 13, 3, 4, 5, 6, 146, 147]);

/** Une vraie réponse game/stats (4732631, fin normale), rendue pour un autre match. */
function reponse(gameId, changer = null) {
  const r = copie(MODELE);
  r.games[0].id = gameId;
  if (changer) changer(r);
  return r;
}
const erreur = (nature, statut = null) => new Erreur365(nature, `essai : ${nature}`, { type: 'statistiques', statut });

/**
 * Une rangée « 365: » telle que la rend listeStatistiques365 (sans marque par défaut). Lot E2a-b (m1) : `buts` = le
 * score de la rangée [domicile, extérieur] ; absent par défaut (aucun recoupement du côté).
 */
function rangee(n, { date = '2026-12-05', heure = '15:00', league = 'Serie A', marque = null, reason = null, controle = 'espn', buts = null } = {}) {
  const gameId = 4900000 + n;
  return {
    source_ref: `365:${gameId}`, match_key: `${date}-dom-${n}-ext-${n}`, gameId, date, league, home_name: `Dom ${n}`, away_name: `Ext ${n}`,
    home_id: `fotmob-${n}1`, away_id: `fotmob-${n}2`, controle, reason, kickoff: `${date}T${heure}:00.000Z`, marque,
    home_goals: buts ? buts[0] : null, away_goals: buts ? buts[1] : null
  };
}

/**
 * Le monde : `reponses(gameId, m)` rend une réponse (objet), une Erreur365 (levée) ou rien (réponse normale). Le client
 * compte ses requêtes par jour UTC comme le vrai (parJour[jour].parType.statistiques). Le magasin applique la règle de
 * la liste (aReprendre365, l'ordre du § 5), sauf `sansRegle` (il rend tout : la garde de l'étape seule protège).
 * Lot E2a-b : `requetesDuJourAuDebut` (le budget de la passe borné par le plafond du jour), `completerLeve(n)` (le
 * magasin lève à son n-ième appel, m2), `client` (un VRAI client365 à la place du faux, I4).
 */
function monde({ rangees = [], reponses = () => undefined, liens = () => AUCUN, jours = {}, depenseAvant = 0, faitsDuJour = 0, sansRegle = false, requetesDuJourAuDebut = 0, completerLeve = null, client = null } = {}) {
  const m = { t: T0, rangees, details: {}, alertes: {}, appels: [], ecritures: [], listes: [], parJour: {}, jours, depenseAvant, sansRegle, budgets: [], requetesDuJourAuDebut, appelsCompleter: 0 };
  const jour = () => iso(m.t).slice(0, 10);
  m.parJour[jour()] = { statistiques: faitsDuJour };
  m.client = {
    async statistiques(gameId) {
      m.appels.push(gameId);
      const v = reponses(gameId, m);
      const d = (m.parJour[jour()] ??= {});
      if (!(v instanceof Error && v.sansRequete)) d.statistiques = (d.statistiques ?? 0) + 1;
      if (v instanceof Error) {
        v.requetes = v.sansRequete ? 0 : 1;
        throw v;
      }
      return { gameId, url: `essai/${gameId}`, requetes: 1, donnees: v ?? reponse(gameId) };
    },
    etat: () => ({ jourUtc: jour(), ferme: null }),
    sante: () => ({ parJour: Object.fromEntries(Object.entries(m.parJour).map(([j, pt]) => [j, { parType: { ...pt } }])) })
  };
  m.magasin = {
    liste({ revision, depuis, maintenant, limite = null, prioritaires = [] }) {
      m.listes.push({ revision, depuis, prioritaires: [...prioritaires] });
      const prio = new Set(prioritaires);
      const l = m.rangees.filter((r) => r.date >= depuis && (m.sansRegle || aReprendre365(r.marque, { revision, maintenant })));
      l.sort((a, b) => Number(prio.has(b.match_key)) - Number(prio.has(a.match_key)) || b.date.localeCompare(a.date) || String(b.kickoff ?? '').localeCompare(String(a.kickoff ?? '')) || a.match_key.localeCompare(b.match_key));
      return (Number.isInteger(limite) ? l.slice(0, limite) : l).map((r) => ({ ...r }));
    },
    completer(entrees, { maintenant } = {}) {
      m.appelsCompleter += 1;
      if (completerLeve && m.appelsCompleter === completerLeve) throw new Error('SQLITE_BUSY: database is locked (essai)');
      const b = { ecrits: 0, marques: 0, colonnes: 0, exclues: 0, refus: [] };
      for (const e of entrees) {
        m.ecritures.push({ ...e, maintenant });
        const r = m.rangees.find((x) => x.source_ref === e.source_ref);
        r.marque = e.marque;
        const n = e.colonnes ? [...Object.values(e.colonnes.home), ...Object.values(e.colonnes.away)].filter((v) => v !== null).length : 0;
        if (n) {
          b.ecrits += 1;
          b.colonnes += n;
          r.chiffres = e.colonnes;
        } else b.marques += 1;
      }
      return b;
    },
    sans: ({ depuis }) => m.rangees.filter((r) => r.date >= depuis && r.marque?.etat !== 'ecrit').map((r) => ({ ...r }))
  };
  m.liens = liens;
  m.deps = { maintenant: () => m.t, statistiques365: async () => m.magasin };
  if (client) m.client = client;
  return m;
}

/** Une passe : l'état de la passe posé à la main (budget et client de la passe RÉELS), puis l'étape seule. */
async function passer(m, heures = 0) {
  m.t = T0 + heures * H;
  m.appels.length = 0;
  const budget = creerBudget365({ premiere: false, requetesDuJourAuDebut: m.requetesDuJourAuDebut });
  if (m.depenseAvant) budget.noter('feuille', m.depenseAvant); // ce que resultats365 a déjà pris
  m.budgets.push(budget);
  const p = { id: iso(m.t), brut: m.client, budget, client: clientDeLaPasse365(m.client, budget), database: { essai: true }, liens: { liensDe: (o) => m.liens(o) } };
  p.pret = Promise.resolve(p);
  const jours365 = new Map(Object.entries(m.jours).map(([d, games]) => [d, Promise.resolve({ date: d, ok: true, games, enEchec: null })]));
  const ctx = { reason: 'essai', passe365: p, jours365, derniere: () => null, derniersDetails: (k) => m.details[k] ?? null };
  const etape = creerEtapes365(m.deps).find((e) => e.key === 'statistiques365');
  assert.equal(etape.due(ctx), true);
  const r = await etape.run(ctx);
  m.details.statistiques365 = r.details;
  if (r.alert !== undefined) m.alertes[r.alert.key] = r.alert.value;
  return r;
}
const marques = (m) => Object.fromEntries(m.rangees.map((r) => [r.gameId, r.marque ? `${r.marque.etat}${r.marque.motif ? `:${r.marque.motif}` : ''}#${r.marque.essais}` : null]));

test('1. Budget : 20 par passe au plus (19 requêtes d’une), rien si la passe a déjà dépensé plus de 100 requêtes, le reste du budget de la passe après resultats365 (sans requête : neutre), 300 par jour lus dans la santé du client ; jamais dans TYPES_C_E1_365', async () => {
  assert.deepEqual({ ...COUT_MAX_365 }, { jour: 4, feuille: 2, calendrier: 10, statistiques: 2 });
  assert.deepEqual([...TYPES_C_E1_365], ['jour', 'calendrier', 'feuille']);
  assert.equal(STATS_PAR_PASSE_365, 20, 'I5 : 20 par passe au départ');
  assert.equal(STATS_PAR_JOUR_365, 300);
  assert.equal(PASSE_CHARGEE_STATS_365, 100);
  assert.equal(requetesCE1DuJour({ etat: () => ({ jourUtc: '2026-12-07' }), sante: () => ({ parJour: { '2026-12-07': { parType: { jour: 3, feuille: 4, statistiques: 50 } } } }) }), 7, 'les statistiques ne comptent pas dans C + E1');
  // a. Le plafond de la passe.
  const cent = monde({ rangees: Array.from({ length: 100 }, (_, i) => rangee(i + 1, { date: '2026-12-0' + (1 + (i % 5)) })) }); // lot E2a-48h : du 01/12 au 05/12 (49 h au moins)
  const a = await passer(cent);
  assert.equal(cent.appels.length, 19, 'un appel n’est lancé que si le plafond couvre son pire coût (2)');
  assert.equal(a.details.requetes, 19);
  assert.deepEqual([a.details.arret?.raison, a.details.compte.ecrits, a.details.compte.reste], ['plafond-passe', 19, 81]);
  assert.equal(a.status, 'ok', 'notre propre plafond n’est pas une alerte');
  assert.equal(a.changed, true);
  assert.match(a.summary, /19 matchs complétés/);
  assert.match(a.summary, /81 matchs restent à lire \(plafond de 20 requêtes par passe\)/);
  // b. I5 : la passe a déjà dépensé plus de 100 requêtes (calendrier, résultats) → aucune requête, « plafond-passe »,
  //    neutre (le compteur des passes muettes ne bouge pas) ; à 100 tout juste, E2a demande.
  const charge = monde({ rangees: Array.from({ length: 10 }, (_, i) => rangee(i + 1)), depenseAvant: 101 });
  charge.details.statistiques365 = { muettes: { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' } };
  const b = await passer(charge);
  assert.equal(charge.appels.length, 0, 'passe déjà chargée : aucune requête');
  assert.deepEqual([b.details.arret?.raison, b.details.arret?.nature, b.details.depenseAvant, b.details.compte.reste], ['plafond-passe', 'passe-chargee', 101, 10]);
  assert.deepEqual(b.details.muettes, { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' }, 'neutre : ni +1 ni remise à zéro');
  assert.equal(b.alert.value, null);
  assert.match(b.summary, /10 matchs restent à lire \(passe déjà chargée : 101 requêtes avant les statistiques, plus de 100\)/);
  const cent100 = monde({ rangees: Array.from({ length: 10 }, (_, i) => rangee(i + 1)), depenseAvant: 100 });
  await passer(cent100);
  assert.equal(cent100.appels.length, 10, '100 requêtes avant : E2a demande');
  // c. Le budget de la passe, borné par le plafond du jour (1 195 requêtes au début de la passe) : 4 requêtes (il en
  //    reste 5, 4, 3, 2 avant chacune), puis « budget » SANS requête (il en reste 1, moins que le pire coût 2).
  const partage = monde({ rangees: Array.from({ length: 10 }, (_, i) => rangee(i + 1)), requetesDuJourAuDebut: 1195 });
  const bb = await passer(partage);
  assert.equal(partage.appels.length, 4);
  assert.equal(bb.details.arret?.raison, 'budget');
  assert.equal(partage.budgets[0].refus.statistiques, 1, 'le refus du budget est compté, sans requête');
  assert.equal(partage.budgets[0].depense.statistiques, 4);
  assert.equal(partage.budgets[0].restant(), 1);
  // m3 : le budget épuisé AVANT toute requête d'E2a (resultats365 a tout pris) : « neutre », jamais « muette ».
  const epuise = monde({ rangees: [rangee(1), rangee(2)], requetesDuJourAuDebut: 1199 });
  epuise.details.statistiques365 = { muettes: { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' } };
  const e = await passer(epuise);
  assert.deepEqual([epuise.appels.length, e.details.arret?.raison, e.details.requetes], [0, 'budget', 0]);
  assert.deepEqual(e.details.muettes, { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' }, 'm3 : budget sans requête → neutre');
  assert.equal(e.alert.value, null, 'la 2e passe n’est pas comptée muette : pas d’alerte');
  // d. Le plafond du jour, relu dans la santé du client : 299 faites → aucune ; 298 → une seule.
  const plein = monde({ rangees: [rangee(1), rangee(2)], faitsDuJour: 299 });
  const c = await passer(plein);
  assert.equal(plein.appels.length, 0);
  assert.deepEqual([c.details.arret?.raison, c.details.muettes.passes, c.alert.value, c.status], ['plafond-jour', 0, null, 'ok']);
  const presque = monde({ rangees: [rangee(1), rangee(2)], faitsDuJour: 298 });
  await passer(presque);
  assert.equal(presque.appels.length, 1);
  // e. Le client de la passe garde `statistiques` comme les autres : budget épuisé → Erreur365 « budget », aucune requête.
  const budget = creerBudget365({});
  budget.noter('feuille', 169);
  let brut = 0;
  const client = clientDeLaPasse365({ statistiques: async () => { brut += 1; return { requetes: 1 }; }, etat: () => ({}) }, budget);
  await assert.rejects(client.statistiques(1), (e) => e instanceof Erreur365 && e.nature === 'budget' && e.sansRequete === true);
  assert.equal(brut, 0);
});

test('2. Pannes : arrêt après 2 pannes de suite (aucune marque, rangées en fin de liste à la passe suivante) ; 401/403/429 → plus d’E2a ce jour UTC ; « ferme » arrête ; 404 marqué ; un bogue garde les détails', async () => {
  assert.equal(PANNES_STATS_DE_SUITE_365, 2);
  const lignes = () => [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' }), rangee(3, { date: '2026-12-03' }), rangee(4, { date: '2026-12-02' })];
  // a. Deux pannes de suite.
  let enPanne = true;
  const m = monde({ rangees: lignes(), reponses: (id) => (enPanne && (id === 4900001 || id === 4900002) ? erreur('serveur', 503) : undefined) });
  const a = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002]);
  assert.equal(a.details.arret?.raison, 'pannes');
  assert.equal(m.ecritures.length, 0, 'aucune marque pour une panne');
  assert.deepEqual(a.details.enPanne, ['365:4900001', '365:4900002']);
  assert.equal(a.status, 'warn');
  // La passe suivante : les deux rangées en panne passent en fin de liste.
  const a2 = await passer(m, 3);
  assert.deepEqual(m.appels, [4900003, 4900004, 4900001, 4900002], 'les rangées en panne à la passe d’avant, en dernier');
  assert.equal(a2.details.compte.ecrits, 2);
  enPanne = false;
  // b. Une réponse lue remet le compte à zéro ; une réponse « vide » ne le remet pas (comme le client partagé).
  const alterne = monde({ rangees: lignes(), reponses: (id) => (id % 2 ? erreur('reseau') : undefined) });
  await passer(alterne);
  assert.equal(alterne.appels.length, 4, 'panne, réponse, panne, réponse : jamais deux de suite');
  const avecVide = monde({ rangees: lignes(), reponses: (id) => (id === 4900002 ? erreur('vide') : id !== 4900004 ? erreur('serveur', 500) : undefined) });
  const v = await passer(avecVide);
  assert.deepEqual(avecVide.appels, [4900001, 4900002, 4900003], '« vide » entre deux pannes : toujours deux de suite');
  assert.equal(v.details.arret?.raison, 'pannes');
  assert.equal(marques(avecVide)[4900002], 'vide:sans-statistiques#1');
  // c. 401 : arrêt, plus aucune requête ce jour UTC ; le lendemain, reprise.
  let refuse = true;
  const r401 = monde({ rangees: lignes(), reponses: () => (refuse ? erreur('acces-refuse', 401) : undefined) });
  const c1 = await passer(r401);
  assert.deepEqual([r401.appels.length, c1.details.arret?.raison, c1.details.arretDuJour?.jour, c1.details.arretDuJour?.statut], [1, 'acces-refuse', '2026-12-07', 401]);
  assert.equal(r401.ecritures.length, 0);
  refuse = false;
  const c2 = await passer(r401, 6);
  assert.deepEqual([r401.appels.length, c2.details.arret?.raison], [0, 'arret-du-jour'], 'le même jour UTC : aucune requête');
  const c3 = await passer(r401, 15);
  assert.equal(c3.details.arret, null);
  assert.equal(r401.appels.length, 4, 'le lendemain (UTC) : reprise');
  for (const [nature, statut] of [['acces-refuse', 403], ['limite', 429]]) {
    const x = monde({ rangees: lignes(), reponses: () => erreur(nature, statut) });
    const r = await passer(x);
    assert.deepEqual([x.appels.length, r.details.arret?.raison, r.details.arretDuJour?.statut], [1, nature, statut]);
  }
  // d. Client fermé : arrêt sans marque.
  const ferme = monde({ rangees: lignes(), reponses: () => Object.assign(erreur('ferme'), { sansRequete: true }) });
  const d = await passer(ferme);
  assert.deepEqual([d.details.arret?.raison, ferme.ecritures.length], ['ferme', 0]);
  // e. 404 : la rangée est marquée « refus / introuvable » et l'étape continue.
  const introuvable = monde({ rangees: lignes(), reponses: (id) => (id === 4900001 ? erreur('introuvable', 404) : undefined) });
  const e = await passer(introuvable);
  assert.equal(introuvable.appels.length, 4);
  assert.equal(marques(introuvable)[4900001], 'refus:introuvable#1');
  assert.equal(e.details.compte.ecrits, 3);
  // f. Un bogue (pas une Erreur365) : « error », les détails d'avant gardés (sansPerteSurException365), aucune alerte touchée.
  const bogue = monde({ rangees: lignes(), reponses: () => { throw new TypeError('bogue d’essai'); } });
  bogue.details.statistiques365 = { muettes: { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' } };
  const f = await passer(bogue);
  assert.equal(f.status, 'error');
  assert.equal(f.alert, undefined);
  assert.deepEqual(f.details.muettes, { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' });
});

test('3. Vides : « vide » du client → marque vide ; traduction vide ou refus → sa marque ; un refus « de forme » (camp-inconnu) → aucune marque ; « justEnded » → aucune marque, relu ensuite ; jamais de saut sans requête (I4 : m12 retiré)', async () => {
  const m = monde({
    rangees: [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' }), rangee(3, { date: '2026-12-03' }), rangee(4, { date: '2026-12-02' }), rangee(5, { date: '2026-12-01' }), rangee(6, { date: '2026-11-30' })],
    // Une liste du jour qui dirait `hasStats: false` (forme jamais vue dans les listes gardées, I4) ne change plus rien.
    jours: { '2026-12-05': [{ id: 4900001, hasStats: false }], '2026-12-04': [{ id: 4900002, hasStats: true }] },
    reponses: (id) => ({
      4900003: erreur('vide'),
      4900004: reponse(4900004, (r) => { r.statistics = r.statistics.filter((s) => !IDS_REVISION_1.has(s.id)); }),
      4900005: reponse(4900005, (r) => { r.games[0].isHomeAwayInverted = true; }),
      4900006: reponse(4900006, (r) => { r.games[0].justEnded = true; })
    })[id]
  });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002, 4900003, 4900004, 4900005, 4900006], 'I4 : chaque match passe par une vraie requête');
  assert.equal(m.parJour['2026-12-07'].statistiques, 6);
  assert.deepEqual(marques(m), {
    4900001: 'ecrit#1',
    4900002: 'ecrit#1',
    4900003: 'vide:sans-statistiques#1',
    4900004: 'vide:aucune-valeur#1',
    4900005: null,
    4900006: null
  });
  assert.deepEqual([r.details.compte.vides, r.details.compte.refus, r.details.compte.pannes, r.details.compte.formes, r.details.compte.attendre], [2, 0, 1, 1, 1]);
  assert.deepEqual(r.details.formes, { 'camp-inconnu': 1 });
  assert.match(r.summary, /2 matchs sans statistiques chez 365Scores/);
  assert.match(r.summary, /dont 1 réponse que l’appli ne sait pas lire \(camp-inconnu 1\)/);
  for (const e of m.ecritures) if (e.marque.motif) assert.ok(MOTIFS_STATISTIQUES_365.includes(e.marque.motif), e.marque.motif);
  assert.ok(!MOTIFS_STATISTIQUES_365.includes('liste-sans-statistiques'), 'I4 : motif retiré');
  const ecrite = m.ecritures.find((e) => e.gameId === 4900002);
  assert.equal(ecrite.colonnes.home.corner_kicks, 3);
  assert.equal(ecrite.colonnes.home.ball_possession, 46);
  // La passe suivante : le match tout juste fini, et celui au côté illisible (une panne, sans marque), sont redemandés.
  await passer(m, 3);
  assert.deepEqual(m.appels, [4900006, 4900005]);
});

test('4. Alerte stats365 : posée à la 2e passe muette, levée dès que des chiffres sont écrits ; nos plafonds ne comptent pas ; une liste vide remet à zéro ; texte de l’écran', async () => {
  assert.equal(PASSES_STATS_MUETTES, 2);
  let pannes = true;
  const m = monde({ rangees: [rangee(1), rangee(2), rangee(3)], reponses: () => (pannes ? erreur('serveur', 502) : undefined) });
  const p1 = await passer(m);
  assert.deepEqual([p1.details.muettes.passes, p1.alert.key, p1.alert.value], [1, 'stats365', null]);
  const p2 = await passer(m, 3);
  assert.equal(p2.alert.value?.passes, 2);
  assert.deepEqual([p2.alert.value.raison, p2.alert.value.enAttente, p2.alert.value.depuis], ['pannes', 3, iso(T0)]);
  const texte = texteAlerteStats365(p2.alert.value);
  assert.equal(texte, 'Statistiques d’équipe de 365Scores muettes depuis 2 actualisations (pannes de 365Scores) : 3 matchs attendent leurs statistiques. Les paris sur les corners et les tirs attendent.');
  assert.equal(LIBELLE_ALERTE_STATS_365, 'Statistiques 365Scores muettes');
  assert.equal(texteAlerteStats365(null), null);
  pannes = false;
  const p3 = await passer(m, 6);
  assert.deepEqual([p3.alert.value, p3.details.muettes.passes], [null, 0], 'des chiffres écrits : l’alerte part');
  // Nos plafonds avant toute requête : ni +1 ni remise à zéro.
  const plein = monde({ rangees: [rangee(1)], faitsDuJour: 300 });
  plein.details.statistiques365 = { muettes: { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' } };
  const n = await passer(plein);
  assert.deepEqual(n.details.muettes, { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' });
  assert.equal(n.alert.value, null);
  // Rien à faire : remise à zéro.
  const vide = monde({ rangees: [] });
  vide.details.statistiques365 = { muettes: { passes: 3, depuis: iso(T0 - 9 * H), raison: 'pannes' } };
  const z = await passer(vide);
  assert.deepEqual([z.details.muettes.passes, z.alert.value, z.status], [0, null, 'ok']);
  // Le compteur seul, et chaque raison a ses mots à l'écran.
  assert.deepEqual(suiteStats365({ passes: 1, depuis: 'x', raison: 'pannes' }, 'muette', 'budget', 'y'), { passes: 2, depuis: 'x', raison: 'budget' });
  assert.deepEqual(suiteStats365({ passes: 4 }, 'ecrit', null, 'y'), { passes: 0, depuis: null, raison: null });
  for (const code of RAISONS_STATS_MUETTES_365) assert.ok(RAISONS_STATS_365[code], `raison sans mots à l’écran : ${code}`);
  assert.match(texteAlerteStats365({ passes: 2, raison: 'budget', enAttente: 1, pronosticsJ2: 2 }), /1 match attend ses statistiques ; 2 pronostics gelés encore sans statistiques à J\+2/);
});

test('5. Marque côté étape : jamais redemandé avant 24 h, une seule fois après, plus jamais après 2 essais — même si le magasin les rendait', async () => {
  const m = monde({ rangees: [rangee(1), rangee(2, { marque: { etat: 'ecrit', motif: null, essais: 1, le: iso(T0 - 50 * H), gameId: 4900002, revision: 1 } })], sansRegle: true, reponses: () => erreur('vide') });
  const p1 = await passer(m);
  assert.deepEqual(m.appels, [4900001]);
  assert.equal(p1.details.compte.nonRelues, 1, 'la rangée écrite sous la révision en cours n’est jamais redemandée');
  assert.equal(marques(m)[4900001], 'vide:sans-statistiques#1');
  for (const h of [3, 12, 23.9]) {
    const p = await passer(m, h);
    assert.deepEqual(m.appels, [], `${h} h après : aucune requête`);
    assert.equal(p.details.compte.nonRelues, 2);
  }
  await passer(m, 24);
  assert.deepEqual(m.appels, [4900001], '24 h après : une seule');
  assert.equal(marques(m)[4900001], 'vide:sans-statistiques#2');
  for (const h of [48, 96]) {
    await passer(m, h);
    assert.deepEqual(m.appels, [], 'deux essais : plus jamais');
  }
});

test('6. Seconde passe : une écrite n’est plus lue ; une « vide » attend 24 h ; une « juste finie » est relue ; puis plus rien à faire', async () => {
  const m = monde({
    rangees: [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' }), rangee(3, { date: '2026-12-03' })],
    reponses: (id, w) => (id === 4900002 ? erreur('vide') : id === 4900003 && w.t === T0 ? reponse(id, (r) => { r.games[0].justEnded = true; }) : undefined)
  });
  const p1 = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002, 4900003]);
  assert.equal(p1.changed, true);
  const p2 = await passer(m, 3);
  assert.deepEqual(m.appels, [4900003]);
  assert.deepEqual(marques(m), { 4900001: 'ecrit#1', 4900002: 'vide:sans-statistiques#1', 4900003: 'ecrit#1' });
  assert.equal(p2.changed, true);
  const p3 = await passer(m, 25);
  assert.deepEqual(m.appels, [4900002]);
  assert.equal(marques(m)[4900002], 'vide:sans-statistiques#2');
  assert.equal(p3.changed, false, 'une marque sans chiffre ne change rien pour la passe');
  const p4 = await passer(m, 50);
  assert.deepEqual(m.appels, []);
  assert.deepEqual([p4.details.compte.candidats, p4.details.muettes.passes, p4.alert.value], [0, 0, null]);
  assert.match(p4.summary, /1 match sorti de la liste sans statistiques \(2 essais\) : Dom 2 – Ext 2 \(Serie A, 04\/12\)/);
});

test('7. Prioritaires : un match lié à un pari ou à un pronostic gelé passe d’abord, même ancien ; des liens illisibles n’arrêtent rien', async () => {
  const lignes = () => [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' }), rangee(3, { date: '2026-12-01' })];
  const vus = [];
  const m = monde({ rangees: lignes(), liens: (o) => (vus.push(o), o.source_ref === '365:4900003' ? { paris: [{ id: 'b1', jambe: 0 }], pronostics: [] } : AUCUN) });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900003, 4900001, 4900002]);
  assert.equal(r.details.compte.prioritaires, 1);
  assert.deepEqual(m.listes.map((l) => l.prioritaires), [[], ['2026-12-01-dom-3-ext-3']]);
  assert.deepEqual(vus.find((o) => o.source_ref === '365:4900003'), { league: 'Serie A', date: '2026-12-01', home: { teamId: 'fotmob-31' }, away: { teamId: 'fotmob-32' }, source_ref: '365:4900003', gameId: 4900003 });
  assert.match(r.summary, /1 match lié à un pari ou à un pronostic gelé, lu d’abord/);
  const casse = monde({ rangees: lignes(), liens: () => { throw new Error('bets.json illisible'); } });
  const c = await passer(casse);
  assert.deepEqual(casse.appels, [4900001, 4900002, 4900003]);
  assert.match(c.details.erreurLiens, /bets\.json illisible/);
});

test('8. Bilan : nomme les rangées sans statistiques ni marque depuis plus de 48 h, les pronostics gelés encore sans statistiques à J+2 (warn), les sorties de la liste des 7 derniers jours', async () => {
  const finale = (jours) => ({ etat: 'vide', motif: 'sans-statistiques', essais: 2, le: iso(T0 - jours * 24 * H), gameId: 0, revision: 1 });
  const m = monde({
    rangees: [
      rangee(1, { date: '2026-12-07', heure: '01:00' }),
      rangee(2, { date: '2026-12-05' }),
      rangee(3, { date: '2026-12-04', marque: finale(1) }),
      rangee(4, { date: '2026-11-30', marque: finale(8) })
    ],
    faitsDuJour: 300,
    liens: (o) => (o.source_ref === '365:4900002' ? { paris: [], pronostics: [{ fixtureKey: 'fotmob:fotmob-21|fotmob-22|2026-12-05', marketKey: 'corners' }] } : AUCUN)
  });
  const r = await passer(m);
  assert.equal(m.appels.length, 0);
  const n = r.details.nommees;
  assert.deepEqual(n.totaux, { sansMarque: 1, pronosticsJ2: 1, pronosticsJ2Pesants: 0, sorties: 1 });
  assert.deepEqual(n.sansMarque.map((x) => x.source_ref), ['365:4900002'], 'le match de cette nuit (moins de 48 h) n’est pas nommé');
  assert.deepEqual(n.pronosticsJ2.map((x) => x.source_ref), ['365:4900002']);
  assert.deepEqual(n.sorties.map((x) => [x.source_ref, x.marque.essais]), [['365:4900003', 2]], 'sortie il y a 8 jours : plus nommée');
  // Lot E2a-b (I8) : nommé, mais ce pronostic porte sur une rangée jamais atteinte (sans marque) : pas de « warn ».
  assert.equal(r.status, 'ok', 'un pronostic gelé sur une rangée pas encore lue : nommé, sans « warn » (I8)');
  assert.match(r.summary, /1 match sans statistiques ni marque depuis plus de 48 h : Dom 2 – Ext 2 \(Serie A, 05\/12\)/);
  assert.match(r.summary, /1 pronostic gelé encore sans statistiques à J\+2 : Dom 2 – Ext 2/);
  assert.equal(r.details.enAttente, 2, 'les deux rangées sans marque définitive');
});

// Lot E2a-48b (09/12) : le bilan ne nomme que les rangées DUES (l'âge où la boucle les demande, AGE_MIN_STATS_365_MS),
// jamais celles qui attendent leur âge. Avec l'ancien seuil de 24 h, chaque passe aurait nommé environ un jour de matchs.
test('8b. Bilan à 48 h : une rangée de 30 h et une de 44 h (pronostic gelé, J+2 par la date) ne sont pas nommées ; celle de 48 h pile l’est, dans les deux listes', async () => {
  const lie = (o) => (['365:4900001', '365:4900002', '365:4900003'].includes(o.source_ref) ? { paris: [], pronostics: [{ fixtureKey: 'x', marketKey: 'corners' }] } : AUCUN);
  const m = monde({
    rangees: [
      rangee(1, { date: '2026-12-06', heure: '10:00' }), // 30 h
      rangee(2, { date: '2026-12-05', heure: '20:00' }), // 44 h, à J+2 par la date
      rangee(3, { date: '2026-12-05', heure: '16:00' }) // 48 h pile : due
    ],
    faitsDuJour: 300,
    liens: lie
  });
  const r = await passer(m);
  assert.equal(m.appels.length, 0);
  const n = r.details.nommees;
  assert.deepEqual(n.sansMarque.map((x) => x.source_ref), ['365:4900003'], 'seule la rangée due (48 h) est nommée');
  assert.deepEqual(n.pronosticsJ2.map((x) => x.source_ref), ['365:4900003'], 'le pronostic d’un match de 44 h attend son âge : pas nommé');
  assert.match(r.summary, /1 match sans statistiques ni marque depuis plus de 48 h : Dom 3 – Ext 3/);
  assert.match(r.summary, /1 pronostic gelé encore sans statistiques à J\+2 : Dom 3 – Ext 3/);
  assert.doesNotMatch(r.summary, /Dom 1 – Ext 1|Dom 2 – Ext 2/);
  assert.equal(r.status, 'ok');
  assert.equal(r.details.enAttente, 3, 'les trois attendent, nommées ou non');
});

test('9. Libellé renommé chez 365Scores (I2 (a), (c)) : une panne « forme », aucune marque, arrêt à 2 de suite, « warn » ; alerte « forme » à la 2e passe ; une liste vide alors que des rangées attendent garde l’alerte, plus rien n’attend la lève', async () => {
  assert.ok(['forme', 'sans-chiffres', 'magasin'].every((x) => ARRETS_STATS_365.includes(x)));
  const renomme = (id) => reponse(id, (r) => { for (const s of r.statistics) if (s.id === 8) s.name = 'Corner Kicks'; });
  const m = monde({ rangees: [1, 2, 3, 4].map((n) => rangee(n)), reponses: (id) => renomme(id) });
  const p1 = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002], 'arrêt à la 2e réponse illisible');
  assert.deepEqual(Object.values(marques(m)), [null, null, null, null], 'aucune marque : rien de fermé');
  assert.deepEqual([p1.details.arret.raison, p1.details.arret.nature, p1.details.compte.pannes, p1.details.compte.formes, p1.details.compte.reste], ['forme', 'forme-inconnue', 2, 2, 2]);
  assert.deepEqual(p1.details.formes, { 'forme-inconnue': 2 });
  assert.equal(p1.status, 'warn');
  assert.match(p1.summary, /2 matchs restent à lire \(2 réponses de suite que l’appli ne sait pas lire \(libellé, club ou côté inattendu\) : aucune marque posée\)/);
  assert.deepEqual([p1.details.muettes.passes, p1.alert.value], [1, null]);
  const p2 = await passer(m, 3);
  assert.deepEqual(m.appels, [4900003, 4900004], 'les deux rangées en panne passent en fin de liste');
  assert.deepEqual([p2.alert.value?.passes, p2.alert.value?.raison, p2.alert.value?.enAttente], [2, 'forme', 4]);
  assert.equal(texteAlerteStats365(p2.alert.value), 'Statistiques d’équipe de 365Scores muettes depuis 2 actualisations (365Scores répond sous une forme que l’appli ne sait pas lire : libellé, club ou côté inattendu) : 4 matchs attendent leurs statistiques. Les paris sur les corners et les tirs attendent.');
  // (c) Des rangées marquées pendant un incident attendent leurs 24 h : la liste est vide, l'alerte reste.
  const marquerTout = (essais) => { for (const x of m.rangees) x.marque = { etat: 'refus', motif: 'un-seul-camp', essais, le: iso(T0 + 4 * H), gameId: x.gameId, revision: 1 }; };
  marquerTout(1);
  const p3 = await passer(m, 5);
  assert.deepEqual([m.appels.length, p3.details.compte.candidats, p3.details.enAttente], [0, 0, 4]);
  assert.deepEqual([p3.details.muettes.passes, p3.alert.value?.passes, p3.alert.value?.raison, p3.status], [2, 2, 'forme', 'warn'], 'liste vide, des rangées attendent : l’alerte reste');
  // Plus rien n'attend (2 essais : définitives) : remise à zéro.
  marquerTout(2);
  const p4 = await passer(m, 6);
  assert.deepEqual([p4.details.enAttente, p4.details.muettes.passes, p4.alert.value], [0, 0, null]);
});

test('10. Cinq réponses sans chiffres de suite (I2 (b)), par le VRAI client365 au transport fabriqué (I4) : arrêt « sans-chiffres », la 6e rangée sans marque, « warn » ; le client compte 5 échecs « vide » sans se fermer ; un match écrit dans la passe : pas d’arrêt', async () => {
  assert.equal(MARQUES_SANS_CHIFFRES_365, 5);
  const urls = [];
  const idDe = (u) => Number(new URL(u).searchParams.get('games'));
  const fetchImpl = async (url) => {
    urls.push(url);
    return { ok: true, status: 200, text: async () => JSON.stringify({ games: [{ id: idDe(url) }], statistics: [] }) };
  };
  let m = null;
  const client = creerClient365({ fetchImpl, pauseMs: 0, horloge: { maintenant: () => m?.t ?? T0, attendre: async () => {} } });
  m = monde({ rangees: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => rangee(n)), client });
  const r = await passer(m);
  assert.deepEqual(urls.map(idDe), [4900001, 4900002, 4900003, 4900004, 4900005], 'cinq vraies requêtes game/stats, pas une de plus');
  const vide = 'vide:sans-statistiques#1';
  assert.deepEqual(marques(m), { 4900001: vide, 4900002: vide, 4900003: vide, 4900004: vide, 4900005: vide, 4900006: null, 4900007: null, 4900008: null });
  assert.deepEqual([r.details.arret.raison, r.details.compte.vides, r.details.compte.traites, r.details.compte.reste, r.details.requetes], ['sans-chiffres', 5, 5, 3, 5]);
  assert.equal(r.status, 'warn');
  assert.match(r.summary, /3 matchs restent à lire \(5 réponses de suite sans chiffres \(vides ou refusées\), aucun match écrit : relevé arrêté pour cette passe\)/);
  const e = client.etat();
  assert.deepEqual([e.ferme, e.pannesDeSuite, e.erreursDeSuite], [null, 0, 5], 'le client partagé n’est pas fermé : « vide » n’est pas une panne');
  assert.equal(client.sante().parJour['2026-12-07'].parType.statistiques, 5);
  // Un match écrit dans la passe : les « vide » qui suivent ne l'arrêtent plus.
  const w = monde({ rangees: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => rangee(n)), reponses: (id) => (id === 4900001 ? undefined : erreur('vide')) });
  const s = await passer(w);
  assert.equal(w.appels.length, 8);
  assert.deepEqual([s.details.arret, s.details.compte.ecrits, s.details.compte.vides], [null, 1, 7]);
});

test('11. Trop jeune, « Just Ended », colonnes manquantes (I3 ; lot E2a-48h : 48 h) : moins de 48 h → aucune requête (47 h 59 compris, 48 h pile lu) ; « Just Ended » → relu ; une colonne toujours publiée absente ou la famille des tirs coupée → écrite et dite (la réponse n’est jamais lue avant 48 h) ; une passe où tout est trop jeune est « neutre »', async () => {
  const sansCorners = (id) => reponse(id, (r) => { r.statistics = r.statistics.filter((s) => s.id !== 8); });
  const sansTotalDomicile = (id) => reponse(id, (r) => { r.statistics = r.statistics.filter((s) => !(s.id === 3 && s.competitorId === 308)); });
  const m = monde({
    rangees: [
      rangee(1, { date: '2026-12-06', heure: '08:00' }), // 32 h : lu avant le lot E2a-48h (24 h), plus maintenant
      rangee(2, { date: '2026-12-05', heure: '16:01' }), // 47 h 59
      rangee(3, { date: '2026-12-05', heure: '04:00' }), // 60 h, sans corners
      rangee(4, { date: '2026-12-04' }), // « Just Ended » (statusText)
      rangee(5, { date: '2026-12-04', heure: '18:00' }), // « Just Ended » (shortStatusText)
      rangee(6, { date: '2026-12-05', heure: '16:00' }) // 48 h pile, sans « Total Shots » pour le domicile
    ],
    reponses: (id) => ({
      4900002: sansCorners(id),
      4900003: sansCorners(id),
      4900004: reponse(id, (r) => { r.games[0].statusText = 'Just Ended'; }),
      4900005: reponse(id, (r) => { r.games[0].shortStatusText = 'Just Ended'; }),
      4900006: sansTotalDomicile(id)
    })[id]
  });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900006, 4900003, 4900005, 4900004], 'les matchs de 32 h et de 47 h 59 : aucune requête');
  assert.deepEqual(marques(m), { 4900001: null, 4900002: null, 4900003: 'ecrit#1', 4900004: null, 4900005: null, 4900006: 'ecrit#1' });
  const c = r.details.compte;
  assert.deepEqual([c.attendre, c.tropJeunes, c.incompletes, c.ecrits, c.ecritsIncomplets], [4, 2, 0, 2, 2]);
  assert.deepEqual(r.details.manquantes, { tirs: 1, corners: 1 });
  const ecrite = m.ecritures.find((e) => e.gameId === 4900003);
  assert.deepEqual([ecrite.colonnes.home.corner_kicks, ecrite.colonnes.away.corner_kicks, ecrite.colonnes.home.ball_possession], [null, null, 46]);
  const coupee = m.ecritures.find((e) => e.gameId === 4900006);
  const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];
  assert.deepEqual(TIRS.map((x) => coupee.colonnes.home[x]), [null, null, null, null, null, null], 'domicile : aucun tir sans « Total Shots »');
  assert.deepEqual(TIRS.map((x) => coupee.colonnes.away[x]), [13, 5, 4, 4, 9, 4], 'extérieur : intact');
  assert.equal(coupee.colonnes.home.corner_kicks, 3, 'les autres familles du domicile restent écrites');
  assert.match(r.summary, /2 matchs commencés il y a moins de 48 h : aucune requête, lus plus tard/);
  assert.match(r.summary, /2 matchs tout juste finis, relus à la passe suivante/);
  assert.doesNotMatch(r.summary, /sans toutes (ses|leurs) statistiques/, 'jamais lue avant 48 h : aucune réponse incomplète en attente');
  assert.match(r.summary, /2 matchs écrits sans tirs \(1\), corners \(1\)/);
  // Une passe où tous les candidats sont trop jeunes : « neutre » (ni +1 ni remise à zéro).
  const jeune = monde({ rangees: [rangee(1, { date: '2026-12-07', heure: '05:00' })] }); // 11 h
  jeune.details.statistiques365 = { muettes: { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' } };
  const j = await passer(jeune);
  assert.deepEqual([jeune.appels.length, j.details.compte.tropJeunes], [0, 1]);
  assert.deepEqual(j.details.muettes, { passes: 1, depuis: iso(T0 - 3 * H), raison: 'pannes' });
  assert.equal(j.alert.value, null);
  // Le chiffre, seul porté par la constante exportée (dit à la fin : les comportements rougissent d'abord).
  assert.equal(AGE_MIN_STATS_365_MS, 48 * H);
});

test('12. Arriéré (I8) : 200 rangées liées à des pronostics gelés à J+3, plafond de la passe atteint → statut « ok », tous nommés ; seul un match déjà essayé et encore récupérable pèse', async () => {
  const lie = () => ({ paris: [], pronostics: [{ fixtureKey: 'x', marketKey: 'corners' }] });
  const m = monde({ rangees: Array.from({ length: 200 }, (_, k) => rangee(k + 1, { date: '2026-12-04' })), liens: lie });
  const r = await passer(m);
  assert.deepEqual([m.appels.length, r.details.compte.ecrits, r.details.arret.raison], [19, 19, 'plafond-passe']);
  assert.deepEqual(r.details.nommees.totaux, { sansMarque: 181, pronosticsJ2: 181, pronosticsJ2Pesants: 0, sorties: 0 });
  assert.equal(r.status, 'ok', 'l’arriéré seul ne met pas la passe « à vérifier »');
  assert.match(r.summary, /181 pronostics gelés encore sans statistiques à J\+2/);
  // Déjà essayé et encore récupérable (1 essai) : pèse ; définitif (2 essais, déjà dans « sorties ») : ne pèse pas.
  const marque = (essais, heures) => ({ etat: 'vide', motif: 'sans-statistiques', essais, le: iso(T0 - heures * H), gameId: 0, revision: 1 });
  const w = monde({ rangees: [rangee(1, { date: '2026-12-04', marque: marque(1, 2) }), rangee(2, { date: '2026-12-04', marque: marque(2, 30) })], liens: lie });
  const s = await passer(w);
  assert.equal(w.appels.length, 0);
  assert.deepEqual(s.details.nommees.totaux, { sansMarque: 0, pronosticsJ2: 2, pronosticsJ2Pesants: 1, sorties: 1 });
  assert.equal(s.status, 'warn');
});

test('13. Côté inversé (m1) : la même réponse aux deux clubs échangés → refus « camp-inverse », une panne sans marque ; un nul inversé reste indétectable ; aucun recoupement pour « corrige » ni après tirs au but', async () => {
  const echange = (r) => { const g = r.games[0]; [g.homeCompetitor, g.awayCompetitor] = [g.awayCompetitor, g.homeCompetitor]; };
  const m = monde({
    rangees: [
      rangee(1, { date: '2026-12-05', buts: [2, 1] }), // la rangée dit 2-1 ; la réponse, clubs échangés, 1-2
      rangee(2, { date: '2026-12-04', buts: [2, 1] }), // la même réponse, à l'endroit
      rangee(3, { date: '2026-12-03', buts: [1, 1] }), // un nul à l'envers
      rangee(4, { date: '2026-12-02', buts: [2, 1], controle: 'corrige' }), // score de Pierre : pas de recoupement
      rangee(5, { date: '2026-12-01', buts: [2, 1], reason: 'afterpenalties' }) // tirs au but : pas de recoupement
    ],
    reponses: (id) => ({
      4900001: reponse(id, echange),
      4900003: reponse(id, (r) => { r.games[0].homeCompetitor.score = 1; r.games[0].awayCompetitor.score = 1; echange(r); }),
      4900004: reponse(id, echange),
      4900005: reponse(id, (r) => { Object.assign(r.games[0], { statusText: 'After Penalties', shortStatusText: 'After Penalties', statusId: 155 }); echange(r); })
    })[id]
  });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002, 4900003, 4900004, 4900005]);
  assert.deepEqual(marques(m), { 4900001: null, 4900002: 'ecrit#1', 4900003: 'ecrit#1', 4900004: 'ecrit#1', 4900005: 'ecrit#1' });
  assert.deepEqual([r.details.compte.pannes, r.details.compte.formes, r.details.formes, r.details.enPanne], [1, 1, { 'camp-inverse': 1 }, ['365:4900001']]);
  assert.match(r.summary, /dont 1 réponse que l’appli ne sait pas lire \(camp-inverse 1\)/);
  // Le nul à l'envers est écrit tel que 365Scores le donne (corners d'Udinese à domicile) : indétectable par le score.
  assert.equal(m.ecritures.find((e) => e.gameId === 4900003).colonnes.home.corner_kicks, 7);
});

test('14. Erreur du magasin (m2) : « completer » lève au 2e appel → arrêt « magasin », « warn », le 1er match compté écrit, aucune requête de plus, la 2e rangée sans marque relue ensuite', async () => {
  const m = monde({ rangees: [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' }), rangee(3, { date: '2026-12-03' })], completerLeve: 2 });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002], 'aucune requête après l’erreur');
  assert.deepEqual(marques(m), { 4900001: 'ecrit#1', 4900002: null, 4900003: null });
  assert.deepEqual([r.details.arret.raison, r.details.compte.ecrits, r.details.compte.traites, r.details.compte.reste], ['magasin', 1, 1, 2]);
  assert.deepEqual([r.status, r.changed], ['warn', true]);
  assert.deepEqual([r.details.erreurMagasin.source_ref, /SQLITE_BUSY/.test(r.details.erreurMagasin.message)], ['365:4900002', true]);
  assert.match(r.summary, /2 matchs restent à lire \(le magasin n’a pas pu écrire \(base occupée \?\) : arrêt propre, rien d’écrit à moitié\)/);
  assert.match(r.summary, /magasin : SQLITE_BUSY: database is locked \(essai\) \(Dom 2 – Ext 2/);
  await passer(m, 3);
  assert.deepEqual(m.appels, [4900002, 4900003]);
});

test('15. Lot E2a-Q7 (décision de Pierre, Q7) : une réponse qui porte les tirs → les 6 colonnes de tirs passées au magasin avec les 9, chiffre pour chiffre ; jamais le xG ni les jaunes ; une réponse sans 146 ni 147 → NULL, jamais 0, et rien de dit', async () => {
  const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];
  const sansSurface = (id) => reponse(id, (r) => { r.statistics = r.statistics.filter((s) => s.id !== 146 && s.id !== 147); });
  const m = monde({ rangees: [rangee(1, { date: '2026-12-05' }), rangee(2, { date: '2026-12-04' })], reponses: (id) => (id === 4900002 ? sansSurface(id) : undefined) });
  const r = await passer(m);
  assert.deepEqual(m.appels, [4900001, 4900002]);
  assert.deepEqual(marques(m), { 4900001: 'ecrit#1', 4900002: 'ecrit#1' });
  const pleine = m.ecritures.find((e) => e.gameId === 4900001);
  assert.deepEqual(TIRS.map((x) => pleine.colonnes.home[x]), [15, 4, 6, 5, 10, 5], 'domicile (308) : relu à la main dans la réponse');
  assert.deepEqual(TIRS.map((x) => pleine.colonnes.away[x]), [13, 5, 4, 4, 9, 4], 'extérieur (229)');
  assert.equal(pleine.colonnes.home.corner_kicks, 3, 'avec les 9');
  for (const camp of ['home', 'away']) for (const x of ['expected_goals', 'xgot', 'expected_assists', 'yellow_cards']) assert.ok(!Object.hasOwn(pleine.colonnes[camp], x), `${camp} ${x} : jamais passé au magasin`);
  const sans = m.ecritures.find((e) => e.gameId === 4900002);
  assert.deepEqual([sans.colonnes.home.shots_insidebox, sans.colonnes.home.shots_outsidebox, sans.colonnes.away.shots_insidebox, sans.colonnes.away.shots_outsidebox], [null, null, null, null], 'non publiés → NULL, jamais 0');
  assert.deepEqual([sans.colonnes.home.total_shots, sans.colonnes.away.shots_on_goal], [15, 5]);
  assert.deepEqual(r.details.manquantes, {}, 'une colonne de tirs non publiée : rien de dit');
  assert.equal(r.details.compte.ecritsIncomplets, 0);
  const chiffres = (e) => [...Object.values(e.colonnes.home), ...Object.values(e.colonnes.away)].filter((v) => v !== null).length;
  assert.equal(chiffres(pleine) - chiffres(sans), 4, 'les 4 chiffres de la surface, seuls en moins');
  assert.equal(r.details.compte.colonnes, chiffres(pleine) + chiffres(sans));
});
