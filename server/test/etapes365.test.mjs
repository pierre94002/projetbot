/**
 * etapes365.test.mjs — lot C-5 : les deux étapes 365Scores de la passe (src/data/sources365/etapes365.js).
 * Sans base, sans réseau, sans fichier : le client 365Scores, la lecture ESPN, la porte, le magasin, les deux fusions et
 * le disque (une Map) sont des faux ; resultatsRetenus, calendrier365, identiteDuMatch365, liensParis365, finsDeMatch,
 * meta365 et rangee365 sont les vrais. Chaque essai a été vu rouge une fois sur un mutant fait à la main (lot-C5.md).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerEtapes365, PLAFOND_PASSE_365, FEUILLES_PAR_PASSE_365, FEUILLES_PREMIERE_PASSE_365, lignesPhaseInconnue365, idDeFusionResultats365 } from '../src/data/sources365/etapes365.js';
import { ouvrirResultatsRetenus } from '../src/data/sources365/resultatsRetenus.js';
import { identiteDuMatch365 } from '../src/data/sources365/identiteDuMatch365.js';
import { creerLiensParis365 } from '../src/data/sources365/liensParis365.js';
import { Erreur365 } from '../src/data/sources365/client365.js';

const T0 = Date.parse('2026-12-03T10:00:00Z'); // jeudi 03/12, 11 h à Paris
const H = 3_600_000;
const iso = (t) => new Date(t).toISOString();
const CH = Object.freeze({
  resultats365: 'mem:resultats-365.json', corrections365: 'mem:corrections-365.json', bascule365: 'mem:bascule-365.json',
  calendrier: 'mem:season-calendar.json', resultats: 'mem:match-results.json', paris: 'mem:bets.json'
});
const CLUBS = { 104: ['fotmob-9825', 'Arsenal'], 106: ['fotmob-8455', 'Chelsea'], 107: ['fotmob-8668', 'Everton'], 108: ['fotmob-8650', 'Liverpool'] };
const NOM_DE_ID = Object.fromEntries(Object.values(CLUBS));
const ID_DE_NOM = Object.fromEntries(Object.values(CLUBS).map(([id, nom]) => [nom, id]));
const copie = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** Un match de la liste du jour (et sa feuille) : EPL, fini, 0-0, déroulé vide (fin cohérente). */
function jeu(id, { dom = 104, ext = 106, jour = '2026-12-02', heure = '20:00', statusText = 'Ended', score = [0, 0] } = {}) {
  return {
    id, competitionId: 7, roundNum: 14, stageNum: 1, statusGroup: 4, statusText, shortStatusText: '', startTime: `${jour}T${heure}:00+00:00`,
    homeCompetitor: { id: dom, name: CLUBS[dom][1], score: score[0] }, awayCompetitor: { id: ext, name: CLUBS[ext][1], score: score[1] }, events: []
  };
}
const decision = (verdict) => ({
  verdict, motif: null, regle: 'essai', action: ['espn', 'non-controle'].includes(verdict) ? 'ecrire' : 'aucune', controle: verdict, alerte: null,
  observation: null, appariement: null, espn: null, apres: {}, dernierePasse: null, versions: null, calendrier: null, remarque: null
});

/** Le monde d'un essai : tout en mémoire ; `jours` = { 'AAAA-MM-JJ': [jeux] | Erreur } ou une fonction (date, monde). */
function monde({ jours = {}, coutJour = () => 1, coutFeuille = () => 1, voisins = () => [], porte = () => decision('espn'), disque = new Map(), rangees = new Map(), succes = {}, details = {} } = {}) {
  const m = { horloge: { t: T0 }, journal: [], disque, rangees, succes: { ...succes }, details: { ...details }, alertes: {}, version: 'v1', couper: false, instantane: null, ecrituresBascule: 0 };
  const appels = (m.appels = { jour: [], feuille: [], calendrier: [], rouvrir: 0, rouvrirEspn: 0, lectureEspn: 0 });
  const parType = {};
  let erreursDeSuite = 0;
  const jourUtc = () => iso(m.horloge.t).slice(0, 10);
  const listeDu = (d) => (typeof jours === 'function' ? jours(d, m) : jours[d]);
  m.client = {
    async jour(date) {
      appels.jour.push(date);
      const n = coutJour(date);
      parType.jour = (parType.jour ?? 0) + n;
      const v = listeDu(date);
      if (v instanceof Error) {
        erreursDeSuite += 1; // brut, comme le vrai client : une réponse « vide » y compte aussi
        v.requetes = n;
        throw v;
      }
      erreursDeSuite = 0;
      return { games: copie(v ?? []), requetes: n };
    },
    async feuille(id) {
      appels.feuille.push(id);
      const n = coutFeuille(id);
      parType.feuille = (parType.feuille ?? 0) + n;
      const g = Object.values(typeof jours === 'function' ? {} : jours).filter(Array.isArray).flat().find((x) => x.id === id);
      if (!g) throw new Erreur365('introuvable', `feuille ${id} absente`, { type: 'feuille', requetes: n });
      return { gameId: id, requetes: n, donnees: { game: copie(g) } };
    },
    async calendrier(id) {
      appels.calendrier.push(id);
      parType.calendrier = (parType.calendrier ?? 0) + 1;
      return { games: [], requetes: 1 };
    },
    etat: () => ({ etat: 'ok', ferme: null, jourUtc: jourUtc(), erreursDeSuite }),
    sante: () => ({ parJour: { [jourUtc()]: { parType: { ...parType } } } }),
    rouvrir() {
      appels.rouvrir += 1;
      return null;
    },
    enregistrerSante() {}
  };
  const lireJson = (f, defaut) => (m.disque.has(f) ? JSON.parse(m.disque.get(f)) : defaut);
  const ecrireJson = (f, v) => {
    if (f === CH.bascule365) m.ecrituresBascule += 1;
    m.disque.set(f, JSON.stringify(v));
  };
  const magasin = {
    ecrire(entrees) {
      const b = { crees: 0, misAJour: 0, dejaConnues: 0, aNous: [], refus: [] };
      for (const { verdict, rangee } of entrees) {
        m.journal.push({ quoi: 'magasin', ref: rangee.source_ref, verdict });
        const avant = m.rangees.has(rangee.source_ref);
        m.rangees.set(rangee.source_ref, { ...copie(rangee), controle: verdict });
        if (avant) b.aNous.push({ source_ref: rangee.source_ref });
        else b.crees += 1;
      }
      return b;
    },
    voisins: (cle) => voisins(cle),
    aNous: () => [...m.rangees.values()].map(copie)
  };
  m.deps = {
    maintenant: () => m.horloge.t,
    client: () => m.client,
    rouvrirEspn: () => {
      appels.rouvrirEspn += 1;
      return null;
    },
    creerLectureEspn: ({ passe }) => {
      appels.lectureEspn += 1;
      return { pourLaPorte: async () => null, bilan: () => ({ passe, requetes: 0, lectures: [] }) };
    },
    porte: (a) => porte(a),
    identite: identiteDuMatch365,
    chemins: () => CH,
    ouvrirBase: async () => ({ base: 'aucune' }),
    magasin: async () => magasin,
    lecteursDuMagasin: async () => ({ nomLePlusRecent: (id) => NOM_DE_ID[id] ?? null, clubsDeLaCompetition: () => [], rangeesVoisines: () => 0 }),
    liens: async ({ entrees }) => creerLiensParis365({ paris: () => lireJson(CH.paris, []), clubDuMagasin: (nom) => ID_DE_NOM[nom] ?? null, pronosticsGeles: () => [], entrees }),
    creerLookup: async (res) => (_id, jour, dom, ext) => res.find((x) => x.date === jour && x.homeName === dom && x.awayName === ext) ?? null,
    ouvrirRetenus: (o) => ouvrirResultatsRetenus({ ...o, lireJson, ecrireJson }),
    lireJson,
    ecrireJson,
    existe: (f) => m.disque.has(f),
    fusionCalendrier: async (entrees, { refuserFini }) => {
      m.journal.push({ quoi: 'calendrier', refuserFini, matchs: entrees.map((e) => `${e.homeName}-${e.awayName}`), statuts: entrees.map((e) => e.status),
        // Enquête des témoins (03/12/2026 soir) : les champs envoyés, pour l'essai 19 (l'écriture 3 n'envoie jamais de `round`).
        rounds: entrees.map((e) => e.round), champs: entrees.map((e) => Object.keys(e).sort().join(',')) });
      return { envoyees: entrees.length, refusees: 0, merge: { created: entrees.length, postponed: 0 }, mergeError: null };
    },
    fusionResultats: async (entrees, { chemin }) => {
      if (m.couper) {
        m.instantane = new Map(m.disque); // l'état sur le disque au moment de la coupure (après l'écriture 1)
        throw new Error('passe coupée (essai)');
      }
      m.journal.push({ quoi: 'resultats', matchs: entrees.map((e) => `${e.homeName}-${e.awayName}`), sources: entrees.map((e) => e.source) });
      m.disque.set(chemin, JSON.stringify([...lireJson(chemin, []), ...entrees]));
      return { bilan: { created: entrees.length, conflictsList: [] }, erreur: null };
    },
    version: () => m.version
  };
  return m;
}

/** Une passe, comme runOnce + recordPass : ctx partagé, détails gardés, repère sur ok/warn, alertes remplacées. */
async function passer(m, decalage = 0) {
  m.horloge.t = T0 + decalage;
  const ctx = { reason: 'essai', manuel: false, derniere: (k) => m.succes[k] ?? null, derniersDetails: (k) => m.details[k] ?? null };
  const res = {};
  for (const e of creerEtapes365(m.deps)) {
    if (!e.due(ctx)) continue;
    let r;
    try {
      r = await e.run(ctx);
    } catch (error) {
      r = { status: 'error', summary: `En échec : ${String(error?.message ?? error).slice(0, 300)}` }; // comme runOnce (matchStatsAutoRefresh.js, catch de l'étape : sans details)
    }
    res[e.key] = r;
    m.details[e.key] = r.details;
    if (r.status === 'ok' || r.status === 'warn') m.succes[e.key] = r.resumeFrom ? `${r.resumeFrom}T00:00:00.000Z` : iso(m.horloge.t);
    if (r.alert !== undefined) m.alertes[r.alert.key] = r.alert.value;
  }
  return res;
}
const entree = (m, ref) => JSON.parse(m.disque.get(CH.resultats365)).rencontres[ref];
const textes = (v) => [...(v?.paris ?? []), ...(v?.samples ?? [])].map((l) => l.texte);
const DEJA_PASSE = { calendrier365: iso(T0 - H), resultats365: iso(T0 - H) }; // une passe ordinaire (pas la première)

test('1. ordre des trois écritures (magasin, résultats, calendrier) ; rien d’écrit hors espn / non-controle / corrige', async () => {
  const verdicts = { 5001: 'espn', 5002: 'non-controle', 5003: 'en-attente', 5004: 'divergent' };
  const m = monde({
    jours: { '2026-12-02': [jeu(5001, { heure: '15:00' }), jeu(5002, { dom: 108, ext: 107, heure: '17:00' }), jeu(5003, { dom: 106, ext: 108, heure: '19:00' }), jeu(5004, { dom: 107, ext: 104, heure: '21:00' })] },
    porte: ({ identite }) => decision(verdicts[identite.gameId])
  });
  const { resultats365: r } = await passer(m);
  const ecrits = m.journal.filter((j) => j.quoi === 'magasin');
  assert.deepEqual(ecrits.map((j) => [j.ref, j.verdict]), [['365:5001', 'espn'], ['365:5002', 'non-controle']]);
  assert.ok(ecrits.every((j) => ['espn', 'non-controle', 'corrige'].includes(j.verdict)));
  const iRes = m.journal.findIndex((j) => j.quoi === 'resultats');
  const iCal = m.journal.findIndex((j) => j.quoi === 'calendrier' && j.refuserFini === false);
  assert.ok(iRes > m.journal.lastIndexOf(ecrits.at(-1)) && iCal > iRes, JSON.stringify(m.journal));
  assert.deepEqual(m.journal[iRes].matchs, ['Arsenal-Chelsea', 'Liverpool-Everton']);
  assert.deepEqual(m.journal[iRes].sources, ['365scores', '365scores']);
  assert.deepEqual(m.journal[iCal].statuts, ['finished', 'finished']);
  assert.equal(m.journal.filter((j) => j.quoi === 'resultats').length, 1, 'une seule écriture 2 par passe (reprise 1, décision 2)');
  assert.equal(m.journal.filter((j) => j.quoi === 'calendrier' && j.refuserFini === false).length, 1, 'une seule écriture 3 par passe');
  assert.ok(!m.journal.some((j) => j.quoi !== 'magasin' && j.matchs?.some((x) => ['Chelsea-Liverpool', 'Everton-Arsenal'].includes(x))));
  const e1 = entree(m, '365:5001');
  assert.ok(e1.ecrit.magasinLe && e1.ecrit.resultatsLe && e1.ecrit.calendrierLe);
  assert.equal(entree(m, '365:5003').verdict, 'en-attente');
  assert.ok(r.summary.startsWith('2 résultats écrits (1 contrôlé par ESPN, 1 non contrôlé), 1 en attente de contrôle, 0 déjà connu ; 4 feuilles lues'), r.summary);
  // Pas même tenté : une écriture « en attente » arrêtée par rangee365 (verdict-interdit, lot E1) serait comptée ici.
  assert.doesNotMatch(r.summary, /refusées? par rangee365/, r.summary);
});

test('2. déjà connu au magasin : décidé sans feuille', async () => {
  const m = monde({
    jours: { '2026-12-02': [jeu(5101)] },
    voisins: (cle) => (cle.homeId === 'fotmob-9825' ? [{ match_key: 'k', home_goals: 0, away_goals: 0, meta: { reason: null, rev: 3 }, sens: 'meme' }] : [])
  });
  const { resultats365: r } = await passer(m);
  assert.deepEqual(m.appels.feuille, []);
  assert.equal(entree(m, '365:5101').verdict, 'deja-connue');
  assert.equal(m.journal.filter((j) => j.quoi === 'magasin').length, 0);
  assert.match(r.summary, /1 déjà connu ; 0 feuille lue/);
});

test('3. plafonds : 170 requêtes par passe (171 = rouge), 150 feuilles par passe, 330 à la première, le reste « à lire »', async () => {
  // Passe ordinaire : 5 journées à 5 requêtes, feuilles à 2 requêtes (réservation du pire) : 72 feuilles, 169 requêtes.
  const cent = Array.from({ length: 100 }, (_, i) => jeu(6000 + i));
  const m = monde({ jours: { '2026-12-02': cent }, coutJour: () => 5, coutFeuille: () => 2, succes: DEJA_PASSE });
  const { resultats365: r } = await passer(m);
  const total = m.appels.jour.length * 5 + m.appels.feuille.length * 2 + m.appels.calendrier.length;
  assert.ok(total <= PLAFOND_PASSE_365, `${total} requêtes`);
  assert.equal(m.appels.feuille.length, 72);
  assert.match(r.summary, /28 résultats restent à lire \(plafond de la passe\), lus à la prochaine actualisation/);
  assert.equal(entree(m, '365:6099').verdict, 'a-lire');
  // Passe ordinaire, journées et feuilles à 1 requête : 150 feuilles au plus (155 requêtes).
  const m1 = monde({ jours: { '2026-12-02': Array.from({ length: 200 }, (_, i) => jeu(6500 + i)) }, succes: DEJA_PASSE });
  const { resultats365: r1 } = await passer(m1);
  assert.equal(m1.appels.feuille.length, FEUILLES_PAR_PASSE_365);
  assert.match(r1.summary, /50 résultats restent à lire/);
  // Première passe : 330 feuilles au plus, le reste attend.
  const m2 = monde({ jours: { '2026-12-02': Array.from({ length: 340 }, (_, i) => jeu(7000 + i)) } });
  const { resultats365: r2 } = await passer(m2);
  assert.equal(m2.appels.feuille.length, FEUILLES_PREMIERE_PASSE_365);
  assert.match(r2.summary, /10 résultats restent à lire/);
});

test('4. la feuille d’un match visé par un pari passe avant les autres', async () => {
  const m = monde({
    jours: { '2026-12-02': [jeu(7001, { heure: '12:00' }), jeu(7002, { dom: 108, ext: 107, heure: '20:00' })] },
    coutJour: (d) => (d === '2026-12-02' ? 164 : 1), // 168 requêtes de journées : place pour une seule feuille
    coutFeuille: () => 2,
    succes: DEJA_PASSE
  });
  m.disque.set(CH.paris, JSON.stringify([{ id: 'p1', legs: [{ homeName: 'Liverpool', awayName: 'Everton', league: 'EPL', commenceTime: '2026-12-02T20:00:00Z', status: 'pending', market: 'h2h', pick: 'Liverpool', odds: 1.8 }] }]));
  const { resultats365: r } = await passer(m);
  assert.deepEqual(m.appels.feuille, [7002]);
  assert.match(r.summary, /1 résultat reste à lire/);
});

test('5. lointain : une fois par jour de Paris ; ensuite, seule la journée lointaine en échec est relue', async () => {
  const panne = new Erreur365('serveur', 'erreur 503 (essai)', { type: 'jour', statut: 503 });
  const m = monde({ jours: (d) => (d === '2026-12-10' ? panne : []) });
  const lointains = async (decalage) => {
    const avant = m.appels.jour.length;
    await passer(m, decalage);
    const j3 = iso(T0 + decalage + 3 * 24 * H).slice(0, 10);
    return m.appels.jour.slice(avant).filter((d) => d > j3);
  };
  assert.equal((await lointains(0)).length, 42);
  assert.deepEqual(await lointains(H), ['2026-12-10']);
  assert.deepEqual(await lointains(2 * H), ['2026-12-10']); // 3e lecture en échec : l'alerte
  assert.ok(textes(m.alertes.controle365).some((t) => t.startsWith('Journée du 2026-12-10 absente chez 365Scores : 3 lectures en échec')), JSON.stringify(m.alertes.controle365));
  assert.deepEqual(await lointains(3 * H), []);
  assert.equal((await lointains(24 * H)).length, 42); // jour de Paris suivant
});

test('6. bascule-365.json : écrit à la première passe, jamais réécrit', async () => {
  const m = monde();
  await passer(m);
  const avant = m.disque.get(CH.bascule365);
  assert.deepEqual(JSON.parse(avant), { basculeLe: iso(T0), etape: 'calendrier365', version: 'v1' });
  m.version = 'v2';
  await passer(m, H);
  assert.equal(m.disque.get(CH.bascule365), avant);
  assert.equal(m.ecrituresBascule, 1);
});

test('7. alerte source365 : posée à la 2e passe sans réponse, levée après 2 réussites ; 5 « vide » ne la posent pas', async () => {
  const limite = new Erreur365('limite', 'trop de demandes (429)', { type: 'jour', statut: 429 });
  const m = monde({ jours: (d, w) => (w.panne ? limite : []) });
  m.panne = true;
  await passer(m);
  assert.equal(m.alertes.source365, null);
  await passer(m, H);
  assert.deepEqual({ ...m.alertes.source365, updatedAt: undefined }, { depuis: iso(T0), passes: 2, passesReussies: 0, nature: 'limite', statut: 429, updatedAt: undefined });
  m.panne = false;
  await passer(m, 2 * H);
  assert.equal(m.alertes.source365?.passesReussies, 1);
  await passer(m, 3 * H);
  assert.equal(m.alertes.source365, null);
  // Cinq passes où chaque journée revient « vide » : jamais l'alerte (le compteur brut du client, lui, monte).
  const vide = new Erreur365('vide', 'réponse vide (essai)', { type: 'jour' });
  const m2 = monde({ jours: () => vide });
  for (let i = 0; i < 5; i += 1) {
    await passer(m2, i * H);
    assert.equal(m2.alertes.source365, null, `passe ${i + 1}`);
  }
});

test('8. passe coupée après l’écriture 1 : les écritures 2 et 3 sont refaites sans feuille', async () => {
  const jours = { '2026-12-02': [jeu(8001)] };
  const m = monde({ jours });
  m.couper = true;
  const { resultats365: r1 } = await passer(m);
  assert.equal(r1.status, 'error');
  assert.ok(m.rangees.has('365:8001') && m.instantane);
  const m2 = monde({ jours, disque: m.instantane, rangees: m.rangees, succes: m.succes, details: m.details });
  await passer(m2, H);
  assert.deepEqual(m2.appels.feuille, []);
  assert.deepEqual(m2.journal.find((j) => j.quoi === 'resultats')?.matchs, ['Arsenal-Chelsea']);
  assert.equal(m2.journal.filter((j) => j.quoi === 'resultats').length, 1, 'une seule écriture 2 par passe');
  assert.ok(m2.journal.some((j) => j.quoi === 'calendrier' && j.refuserFini === false && j.matchs.includes('Arsenal-Chelsea')));
  const e = entree(m2, '365:8001');
  assert.ok(e.ecrit.magasinLe && e.ecrit.resultatsLe && e.ecrit.calendrierLe);
});

test('9. rouvrir() une fois par passe, pour 365Scores et pour ESPN', async () => {
  const m = monde({ jours: { '2026-12-02': [jeu(9501)] } });
  await passer(m);
  await passer(m, H);
  assert.deepEqual([m.appels.rouvrir, m.appels.rouvrirEspn, m.appels.lectureEspn], [2, 2, 2]);
});

test('10. correction « match attribué » : jamais écrite, une ligne d’alerte à chaque passe', async () => {
  const m = monde({ jours: { '2026-12-02': [jeu(9001)] }, porte: () => decision('non-controle') });
  await passer(m);
  assert.equal(m.journal.filter((j) => j.quoi === 'magasin').length, 1);
  m.disque.set(CH.corrections365, JSON.stringify([{ source_ref: '365:9001', par: 'Pierre', le: iso(T0 + H / 2), score: [3, 0], fin: 'awarded_win', attribue: true }]));
  const n = m.journal.length;
  const f = m.appels.feuille.length;
  const { resultats365: r } = await passer(m, H);
  assert.equal(m.journal.slice(n).filter((j) => j.quoi === 'magasin').length, 0);
  assert.equal(m.appels.feuille.length, f);
  const ligne = 'Correction refusée pour Arsenal – Chelsea du 02/12 : match attribué, à régler à la main.';
  assert.ok(textes(m.alertes.controle365).includes(ligne), JSON.stringify(m.alertes.controle365));
  assert.match(r.summary, /1 correction refusée \(match attribué\)/);
  await passer(m, 2 * H);
  assert.ok(textes(m.alertes.controle365).includes(ligne));
});

test('11. fin-differente-fotmob : comptée dans le résumé ; une ligne d’alerte seulement si un pari est lié', async () => {
  const jours = { '2026-12-02': [jeu(9101, { statusText: 'After ET', score: [1, 1] })] };
  const voisins = () => [{ match_key: 'k', home_goals: 1, away_goals: 1, meta: { reason: null, rev: 3 }, sens: 'meme' }];
  const texte = 'Arsenal – Chelsea du 02/12 : FotMob et 365Scores ne donnent pas la même fin (fin normale / prolongation). Les paris réglés sur ce match sont à revoir.';
  const sans = monde({ jours, voisins });
  const { resultats365: r } = await passer(sans);
  assert.equal(entree(sans, '365:9101').verdict, 'deja-connue');
  assert.match(r.summary, /fin-differente-fotmob : Arsenal – Chelsea du 02\/12 \(fin normale \/ prolongation\)/);
  assert.ok(!textes(sans.alertes.controle365).includes(texte));
  const avec = monde({ jours, voisins });
  avec.disque.set(CH.paris, JSON.stringify([{ id: 'p9', legs: [{ homeName: 'Arsenal', awayName: 'Chelsea', league: 'EPL', commenceTime: '2026-12-02T20:00:00Z', status: 'won', market: 'h2h', pick: 'Draw', odds: 3.4 }] }]));
  await passer(avec);
  assert.ok(textes(avec.alertes.controle365).includes(texte), JSON.stringify(avec.alertes.controle365));
});

test('12. match reporté puis rejoué 10 jours plus tard, même identifiant 365Scores : écrit, le report levé', async () => {
  const jours = { '2026-12-02': [jeu(7001, { statusText: 'Postponed' })] };
  let reporte = true;
  const m = monde({ jours, porte: () => (reporte ? { ...decision(null), calendrier: 'postponed' } : decision('espn')) });
  await passer(m);
  assert.equal(entree(m, '365:7001').calendrier, 'postponed');
  assert.equal(m.journal.filter((j) => j.quoi === 'magasin').length, 0);
  // 365Scores déplace le match à sa nouvelle date (même gameId), fini ; la passe du 13/12 lit le 12/12 (J−1).
  jours['2026-12-02'] = [];
  jours['2026-12-12'] = [jeu(7001, { jour: '2026-12-12' })];
  reporte = false;
  await passer(m, 10 * 24 * H);
  assert.deepEqual(m.journal.filter((j) => j.quoi === 'magasin').map((j) => [j.ref, j.verdict]), [['365:7001', 'espn']], JSON.stringify(m.journal));
  const e = entree(m, '365:7001');
  assert.equal(e.calendrier, null, 'le report est levé');
  assert.equal(e.verdict, 'espn');
  assert.equal(m.rangees.get('365:7001').date, '2026-12-12');
});

// --- Reprise 1 du lot C-5 (03/12/2026, après I1) ---

test('13. écritures 2 et 3 : une seule fusion de chaque par passe, après la dernière écriture 1 (12 matchs)', async () => {
  const douze = Array.from({ length: 12 }, (_, i) => jeu(7100 + i, { heure: `${String(8 + i).padStart(2, '0')}:00` }));
  const m = monde({ jours: { '2026-12-02': douze } });
  await passer(m);
  const quoi = m.journal.map((j) => j.quoi);
  assert.equal(quoi.filter((q) => q === 'magasin').length, 12);
  const res = m.journal.filter((j) => j.quoi === 'resultats');
  assert.equal(res.length, 1, `une seule fusion des résultats : ${JSON.stringify(quoi)}`);
  assert.equal(res[0].matchs.length, 12);
  assert.equal(m.journal.filter((j) => j.quoi === 'calendrier' && j.refuserFini === false).length, 1, 'une seule écriture 3');
  assert.ok(quoi.indexOf('resultats') > quoi.lastIndexOf('magasin'), 'après la dernière écriture 1');
});

test('14. résultat déjà enregistré au même score (FotMob) : jamais réécrit, même par une reprise ; la rangée reste seule', async () => {
  const jours = { '2026-12-01': [jeu(9301, { jour: '2026-12-01' })] };
  let verdict = 'en-attente';
  const m = monde({ jours, porte: () => decision(verdict) });
  const fotmob = { matchId: idDeFusionResultats365('2026-12-01', 'Arsenal', 'Chelsea'), date: '2026-12-01', league: 'EPL', homeName: 'Arsenal', awayName: 'Chelsea', homeGoals: 0, awayGoals: 0, source: 'fotmob' };
  assert.equal(fotmob.matchId, 'web-2026-12-01-arsenal-chelsea', 'l’identifiant de merge-daily-results');
  m.disque.set(CH.resultats, JSON.stringify([fotmob]));
  await passer(m);
  assert.equal(entree(m, '365:9301').verdict, 'en-attente');
  verdict = 'espn'; // la passe suivante : ESPN confirme, le match est repris (le chemin des deux matchs de la Coupe des Pays-Bas d'I1)
  await passer(m, H);
  assert.deepEqual(m.journal.filter((j) => j.quoi === 'magasin').map((j) => [j.ref, j.verdict]), [['365:9301', 'espn']]);
  assert.ok(!m.journal.some((j) => j.quoi === 'resultats'), `aucune écriture 2 : ${JSON.stringify(m.journal)}`);
  assert.ok(!m.journal.some((j) => j.quoi === 'calendrier' && j.refuserFini === false), 'aucune écriture 3');
  assert.deepEqual(JSON.parse(m.disque.get(CH.resultats)), [fotmob], 'la provenance FotMob reste');
  assert.equal(entree(m, '365:9301').ecrit.resultatFotmob, true);
});

test('15. conflit de résultat : une ligne seulement si un pari est lié ; retenté, la ligne part quand le conflit disparaît', async () => {
  const jours = { '2026-12-02': [jeu(9401)] };
  const texte = "Arsenal – Chelsea du 02/12 : le score déjà enregistré (1-0) n'est pas celui de 365Scores (0-0) ; rien n'a été remplacé. Les paris réglés sur ce match sont à revoir.";
  let conflit = true;
  const enConflit = (m) => {
    m.deps.fusionResultats = async (entrees) => {
      m.journal.push({ quoi: 'resultats', matchs: entrees.map((e) => `${e.homeName}-${e.awayName}`) });
      return conflit
        ? { bilan: { created: 0, conflicts: 1, conflictsList: [{ matchId: 'web-2026-12-02-arsenal-chelsea', homeName: 'Arsenal', awayName: 'Chelsea', known: '1-0', source: '0-0' }] }, erreur: null }
        : { bilan: { created: 1, conflicts: 0, conflictsList: [] }, erreur: null };
    };
    return m;
  };
  const sans = enConflit(monde({ jours }));
  const { resultats365: r0 } = await passer(sans);
  assert.match(r0.summary, /1 score refusé par la fusion des résultats/);
  assert.ok(!textes(sans.alertes.controle365).includes(texte), 'sans pari lié : aucune ligne');
  assert.ok(!entree(sans, '365:9401').ecrit.resultatsLe, 'non noté : retenté');
  const avec = enConflit(monde({ jours }));
  avec.disque.set(CH.paris, JSON.stringify([{ id: 'p15', legs: [{ homeName: 'Arsenal', awayName: 'Chelsea', league: 'EPL', commenceTime: '2026-12-02T20:00:00Z', status: 'won', market: 'h2h', pick: 'Arsenal', odds: 2.1 }] }]));
  await passer(avec);
  assert.ok(textes(avec.alertes.controle365).includes(texte), JSON.stringify(avec.alertes.controle365));
  conflit = false;
  await passer(avec, H);
  assert.ok(!textes(avec.alertes.controle365).includes(texte), 'la ligne part avec le conflit');
  assert.ok(entree(avec, '365:9401').ecrit.resultatsLe, 'retenté, puis écrit');
});

test('16. phase-inconnue : une ligne par compétition et par clé, avec le nombre de matchs des 7 derniers jours', async () => {
  const lignes = lignesPhaseInconnue365(
    [{ source_ref: '365:1', league: 'EPL', competition: 'EPL', date: '2026-11-30' }, { source_ref: '365:0', league: 'EPL', date: '2026-11-20' }],
    [
      { source_ref: '365:2', league: 'EPL', date: '2026-12-02', cle: 'Premier League §r#' },
      { source_ref: '365:3', league: 'EPL', date: '2026-12-02', cle: 'Premier League §r#' },
      { source_ref: '365:4', league: 'EPL', date: '2026-12-01', cle: 'Premier League §r#' },
      { source_ref: '365:5', league: 'EPL', date: '2026-12-02', cle: 'FA Cup §r-' },
      { source_ref: '365:3', league: 'EPL', date: '2026-12-02', cle: 'Premier League §r#' }
    ],
    '2026-11-26'
  );
  assert.deepEqual(lignes.map((l) => [l.league, l.cle, l.n]), [['EPL', null, 1], ['EPL', 'FA Cup §r-', 1], ['EPL', 'Premier League §r#', 3]]);
  assert.equal(lignes[2].texte, 'Phase inconnue chez 365Scores : clé par défaut pour EPL (3 matchs sur 7 jours ; clé « Premier League §r# »).');
  // Dans une passe : 4 matchs d'une même clé inconnue → UNE ligne racine, de 4 matchs ; la passe suivante les garde.
  const m = monde({ jours: { '2026-12-02': [jeu(9501, { heure: '12:00' }), jeu(9502, { dom: 108, ext: 107, heure: '14:00' }), jeu(9503, { dom: 106, ext: 108, heure: '16:00' }), jeu(9504, { dom: 107, ext: 104, heure: '18:00' })] } });
  await passer(m);
  const racine = () => JSON.parse(m.disque.get(CH.resultats365)).lignes['phase-inconnue'].lignes;
  assert.deepEqual(racine().map((l) => [l.league, l.n]), [['EPL', 4]]);
  await passer(m, H);
  assert.deepEqual(racine().map((l) => [l.league, l.n]), [['EPL', 4]]);
});

test('17. alerte : 113 lignes de la racine et 5 lignes de rencontres → les 5 rencontres parmi les 10 exemples', () => {
  const disque = new Map();
  let t = T0;
  const r = ouvrirResultatsRetenus({
    chemin: CH.resultats365, cheminCorrections: CH.corrections365, maintenant: () => new Date(t), passe: 'essai-17', liensDe: () => ({ paris: [], pronostics: [] }),
    lireJson: (f, defaut) => (disque.has(f) ? JSON.parse(disque.get(f)) : defaut), ecrireJson: (f, v) => disque.set(f, JSON.stringify(v))
  });
  for (let i = 1; i <= 3; i++) {
    r.voir(`365:${i}`, { gameId: i, league: 'EPL', date: '2026-12-02', kickoff: '2026-12-02T15:00:00Z', home: { nom: 'Arsenal', teamId: 'fotmob-9825' }, away: { nom: 'Chelsea', teamId: 'fotmob-8455' }, identite: 'table' });
    r.noterDecision(`365:${i}`, { ...decision('en-attente'), motif: 'incoherent', alerte: { sorte: 'incoherent', due: true } });
    t += 60_000;
  }
  t += H; // les lignes de la racine, posées à la passe même, sont plus récentes que celles des rencontres
  r.poserLignes('phase-inconnue', Array.from({ length: 113 }, (_, i) => ({ league: `L${i}`, date: '2026-12-02', texte: `racine ${i}` })));
  const enPlus = [4, 5].map((i) => ({ source_ref: `365:${i}`, league: 'EPL', date: '2026-12-02', match: `M${i}`, sorte: 'conflit-resultat', texte: `rencontre ${i}`, pari: [] }));
  const v = r.valeurAlerte(enPlus);
  assert.equal(v.count, 118);
  assert.equal(v.samples.length, 10);
  assert.deepEqual(v.samples.slice(0, 5).map((l) => l.source_ref).sort(), ['365:1', '365:2', '365:3', '365:4', '365:5']);
  assert.equal(v.samples[5].texte, 'racine 0');
  assert.equal(v.autres, 108);
});

test('18. lot C-7, reprise 1 : l’écriture 2 note l’identifiant que la fusion donne au résultat écrit (ecrit.resultId), celui que Mes paris relie', async () => {
  const m = monde({
    jours: { '2026-12-02': [jeu(5101, { heure: '15:00' }), jeu(5102, { dom: 108, ext: 107, heure: '17:00' })] },
    porte: ({ identite }) => decision(String(identite.gameId) === '5101' ? 'espn' : 'non-controle')
  });
  await passer(m);
  assert.deepEqual(m.journal.find((j) => j.quoi === 'resultats')?.matchs, ['Arsenal-Chelsea', 'Liverpool-Everton']);
  for (const [ref, dom, ext] of [['365:5101', 'Arsenal', 'Chelsea'], ['365:5102', 'Liverpool', 'Everton']]) {
    const e = entree(m, ref);
    assert.ok(e.ecrit.resultatsLe, `${ref} : écrit aux résultats`);
    assert.equal(e.ecrit.resultId, idDeFusionResultats365(e.date, dom, ext), `${ref} : l’identifiant du résultat écrit`);
    assert.match(e.ecrit.resultId, /^web-\d{4}-\d{2}-\d{2}-[a-z]+-[a-z]+$/);
  }
});

test('19. enquête des témoins (03/12) : l’écriture 3 n’envoie au calendrier ni `round` ni autre champ que la conception (§ 1.3 point 5, G.4 : round null comme FotMob)', async () => {
  // Témoin : avec l'ancienne ligne (`round: x.round ?? null`), les jeux de cet essai (roundNum 14) envoyaient un `round`
  // que la fusion écrivait sur l'entrée FotMob (`existing.round = round ?? existing.round`) et que retirer-365 ne défaisait pas
  // (51 entrées sur la copie du 02/12). Cet essai rougissait alors sur `rounds`.
  const m = monde({
    jours: { '2026-12-02': [jeu(5201, { heure: '15:00' }), jeu(5202, { dom: 108, ext: 107, heure: '17:00' })] },
    porte: ({ identite }) => decision(String(identite.gameId) === '5201' ? 'espn' : 'non-controle')
  });
  await passer(m);
  const cal = m.journal.filter((j) => j.quoi === 'calendrier' && j.refuserFini === false);
  assert.equal(cal.length, 1, JSON.stringify(m.journal));
  assert.deepEqual(cal[0].matchs, ['Arsenal-Chelsea', 'Liverpool-Everton']);
  assert.deepEqual(cal[0].rounds, [null, null], 'aucun `round` envoyé par l’écriture 3');
  for (const c of cal[0].champs) assert.equal(c, 'awayGoals,awayName,date,homeGoals,homeName,league,round,source,status', c);
});

test('20. relecture Fable B1 (04/12) : « desaccord-trou » reste en attente aux passes suivantes, qu’ESPN confirme 365Scores ou que le match soit hors ESPN ; seul le geste de Pierre (corrections-365.json) le débloque', async () => {
  for (const verdictPorte of ['espn', 'non-controle']) {
    const m = monde({ jours: { '2026-12-01': [jeu(9401, { jour: '2026-12-01' })] }, porte: () => decision(verdictPorte) }); // 365Scores : 0-0
    const fotmob = { matchId: idDeFusionResultats365('2026-12-01', 'Arsenal', 'Chelsea'), date: '2026-12-01', league: 'EPL', homeName: 'Arsenal', awayName: 'Chelsea', homeGoals: 1, awayGoals: 0, source: 'fotmob' };
    m.disque.set(CH.resultats, JSON.stringify([fotmob]));
    await passer(m);
    const e1 = entree(m, '365:9401');
    assert.deepEqual([e1.verdict, e1.motif, e1.alerte?.sorte], ['en-attente', 'desaccord-trou', 'desaccord-trou'], verdictPorte);
    for (const k of [1, 2, 3]) { // trois passes de plus dans les 24 h : ESPN relu à chaque passe (horizon « chaque-passe »)
      await passer(m, k * H);
      const e = entree(m, '365:9401');
      assert.deepEqual([e.verdict, e.motif, e.alerte?.sorte, e.alerte?.le], ['en-attente', 'desaccord-trou', 'desaccord-trou', e1.alerte.le], `${verdictPorte}, passe ${k + 1}`);
    }
    assert.equal(m.journal.filter((j) => j.quoi === 'magasin').length, 0, `${verdictPorte} : aucune rangée écrite ${JSON.stringify(m.journal)}`);
    assert.ok(!m.journal.some((j) => j.quoi === 'resultats'), `${verdictPorte} : aucun envoi à la fusion des résultats`);
    assert.deepEqual(JSON.parse(m.disque.get(CH.resultats)), [fotmob], `${verdictPorte} : le résultat FotMob reste seul`);
    assert.ok(textes(m.alertes.controle365).some((t) => t.includes('Désaccord avec le résultat FotMob du trou : FotMob 1-0, 365Scores 0-0')), JSON.stringify(m.alertes.controle365));
    // Contre-essai : le geste de Pierre débloque l'entrée, et son score est écrit (« corrige »).
    m.disque.set(CH.corrections365, JSON.stringify([{ source_ref: '365:9401', par: 'Pierre', le: iso(T0 + 4 * H), score: [1, 0], fin: null }]));
    await passer(m, 5 * H);
    assert.equal(entree(m, '365:9401').verdict, 'corrige', verdictPorte);
    assert.deepEqual(m.journal.filter((j) => j.quoi === 'magasin').map((j) => [j.ref, j.verdict]), [['365:9401', 'corrige']], verdictPorte);
  }
});

test('21. relecture Fable I1 (04/12) : en reprise, une feuille relue qui a changé depuis le jugement est rejugée (porte, trou), jamais écrite avec le verdict d’avant ; inchangée, elle s’écrit comme avant', async () => {
  for (const change of [true, false]) {
    const jours = { '2026-12-02': [jeu(9601)] }; // 0-0, fin normale
    let n = 0;
    // ESPN ne confirme que « 0-0 en fin normale » ; 1re passe : attente ESPN.
    const porte = ({ fin, entree: e }) => {
      const f = fin ?? e?.fin;
      if (n === 1) return decision('en-attente');
      return f?.reason ? { ...decision('en-attente'), motif: 'fin-differente', alerte: { sorte: 'divergent', due: true, condition: null } } : decision('espn'); // sorte de porteEspn.js (SORTES_D_ALERTE)
    };
    const m = monde({ jours, porte });
    n = 1;
    await passer(m);
    assert.equal(entree(m, '365:9601').verdict, 'en-attente');
    if (change) jours['2026-12-02'][0].statusText = 'After ET'; // 365Scores change la fin entre les deux passes
    n = 2;
    const { resultats365: r } = await passer(m, H);
    const ecrits = m.journal.filter((j) => j.quoi === 'magasin').map((j) => [j.ref, j.verdict]);
    const e = entree(m, '365:9601');
    if (change) {
      assert.deepEqual(ecrits, [], `aucune rangée « espn » sur une fin que la porte n’a pas jugée : ${JSON.stringify(m.journal)}`);
      assert.deepEqual([e.verdict, e.motif, e.fin.reason], ['en-attente', 'fin-differente', 'afterextra']);
      assert.match(r.summary, /1 feuille relue a changé depuis le jugement : rejugée/, r.summary);
    } else {
      assert.deepEqual(ecrits, [['365:9601', 'espn']]);
      assert.equal(e.verdict, 'espn');
    }
  }
});

test('22. relecture Fable I2 (04/12) : une écriture refusée après la décision (écrivain ou rangee365) met l’entrée « en-attente / ecriture-refusee », avec une ligne d’alerte si un pari vise le match, statut warn, et plus aucune feuille redemandée', async () => {
  const pari = JSON.stringify([{ id: 'p22', legs: [{ homeName: 'Arsenal', awayName: 'Chelsea', league: 'EPL', commenceTime: '2026-12-02T20:00:00Z', status: 'pending', market: 'h2h', pick: 'Draw', odds: 3.1 }] }]);
  // a) l'écrivain refuse (motif de REFUS_E1, « jamais une alerte » jusqu'ici).
  const a = monde({ jours: { '2026-12-02': [jeu(9701)] }, porte: () => decision('non-controle') });
  a.disque.set(CH.paris, pari);
  const vrai = await a.deps.magasin();
  a.deps.magasin = async () => ({ ...vrai, ecrire: (entrees) => ({ crees: 0, misAJour: 0, dejaConnues: 0, aNous: [], refus: [{ motif: 'source-ref-autre-date', source_ref: entrees[0].rangee.source_ref, detail: 'rangée déjà au 01/12' }] }) });
  const { resultats365: r1 } = await passer(a);
  const e = entree(a, '365:9701');
  assert.deepEqual([e.verdict, e.motif, e.alerte?.sorte, e.alerte?.condition], ['en-attente', 'ecriture-refusee', 'ecriture-refusee', 'pari-ou-pronostic']);
  assert.equal(r1.status, 'warn');
  assert.match(r1.summary, /1 résultat mis en attente après une écriture refusée/, r1.summary);
  assert.ok(textes(a.alertes.controle365).some((t) => t.startsWith('Résultat de 365Scores non enregistré (source-ref-autre-date : rangée déjà au 01/12) : Arsenal – Chelsea du 02/12.')), JSON.stringify(a.alertes.controle365));
  const feuilles = a.appels.feuille.length;
  await passer(a, H);
  await passer(a, 2 * H);
  assert.equal(a.appels.feuille.length, feuilles, 'plus aucune feuille redemandée');
  assert.deepEqual([entree(a, '365:9701').verdict, entree(a, '365:9701').motif], ['en-attente', 'ecriture-refusee']);
  // b) rangee365 refuse : l'entrée garde le jour du 02/12 mais son coup d'envoi passe après minuit UTC (match déplacé,
  //    piège de Bucaramanga) : « jour de l'entrée ≠ jour UTC de startTime ».
  const jours = { '2026-12-02': [jeu(9702)] };
  let n = 0;
  const b = monde({ jours, porte: () => decision(n === 1 ? 'en-attente' : 'espn') });
  n = 1;
  await passer(b);
  const etat = JSON.parse(b.disque.get(CH.resultats365));
  etat.rencontres['365:9702'].kickoff = '2026-12-03T00:15:00Z';
  b.disque.set(CH.resultats365, JSON.stringify(etat));
  n = 2;
  const { resultats365: r2 } = await passer(b, H);
  assert.equal(r2.status, 'warn', r2.summary);
  assert.match(r2.summary, /rangée refusée par rangee365/, r2.summary);
  assert.deepEqual([entree(b, '365:9702').verdict, entree(b, '365:9702').motif], ['en-attente', 'ecriture-refusee']);
  assert.equal(b.journal.filter((j) => j.quoi === 'magasin').length, 0);
});

test('23. relecture Fable I7 (04/12) : une passe où les étapes 365 lèvent (verrou OneDrive) garde les compteurs et l’alerte source365 ; la passe suivante reprend le compte (rouge : compteur à zéro, alerte effacée)', async () => {
  const limite = new Erreur365('limite', 'trop de demandes (429)', { type: 'jour', statut: 429 });
  const m = monde({ jours: () => limite });
  await passer(m);
  await passer(m, H);
  assert.deepEqual([m.alertes.source365?.depuis, m.alertes.source365?.passes], [iso(T0), 2]);
  const chemins = m.deps.chemins;
  m.deps.chemins = () => {
    throw new Error('EBUSY: verrou OneDrive (essai)');
  };
  const res3 = await passer(m, 2 * H);
  m.deps.chemins = chemins;
  assert.deepEqual([res3.calendrier365.status, res3.resultats365.status], ['error', 'error']);
  assert.deepEqual([m.alertes.source365?.depuis, m.alertes.source365?.passes], [iso(T0), 2], 'alerte gardée pendant la passe qui lève');
  assert.deepEqual([m.details.calendrier365?.source365?.echecs, m.details.calendrier365?.source365?.posee], [2, true], 'compteur gardé dans les details');
  assert.equal(m.details.calendrier365?.exceptionsDeSuite, 1);
  assert.ok(res3.calendrier365.summary.includes('EBUSY: verrou OneDrive (essai)'), res3.calendrier365.summary);
  await passer(m, 3 * H);
  assert.deepEqual([m.alertes.source365?.depuis, m.alertes.source365?.passes], [iso(T0), 3], 'le compte reprend, même « depuis »');
  assert.equal(m.details.calendrier365?.exceptionsDeSuite, undefined, 'une passe sans exception repart de zéro');
});

test('24. relecture Fable I6 (04/12) : feuilles de match toutes en échec deux passes de suite → une ligne durable « feuilles-muettes » ; elle part dès qu’une feuille se lit (rouge : aucune alerte)', async () => {
  const m = monde({ jours: { '2026-12-02': [jeu(9801)] }, porte: () => decision('non-controle') });
  const feuille = m.client.feuille;
  m.client.feuille = async (id) => {
    m.appels.feuille.push(id);
    throw new Erreur365('reseau', 'HTTP 503 (essai)', { type: 'feuille', requetes: 1 });
  };
  const ligne = (v) => textes(v).find((t) => t.startsWith('Feuilles de match de 365Scores illisibles'));
  const { resultats365: r1 } = await passer(m);
  assert.equal(ligne(m.alertes.controle365), undefined, '1re passe : pas encore');
  assert.equal(r1.details.feuillesMuettes, 1);
  await passer(m, H);
  assert.equal(ligne(m.alertes.controle365), 'Feuilles de match de 365Scores illisibles depuis 2 actualisations : aucun résultat de 365Scores n’est écrit.', JSON.stringify(m.alertes.controle365));
  m.client.feuille = feuille;
  const { resultats365: r3 } = await passer(m, 2 * H);
  assert.equal(r3.details.feuillesMuettes, 0);
  assert.equal(ligne(m.alertes.controle365), undefined, 'une feuille lue : la ligne part');
});
