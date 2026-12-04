/**
 * lectureEspn.test.mjs — le lot C-3 du branchement 365Scores (03/12/2026) : la lecture des tableaux ESPN pour la porte.
 * Tout passe par un faux fetch posé dans un hôte ESPN partagé à horloge virtuelle, SANS fichier de santé : aucune
 * requête réseau, aucune base ouverte, aucun fichier écrit. Les réponses viennent de server/data/fixtures/espn/porte/
 * (relevé du 03/12) ; la réponse de 1 000 événements et celles d'une seule compétition sont FABRIQUÉES ici, à partir des
 * événements enregistrés (dit à chaque essai).
 *
 *   L1 l'analyseur lireEvenementEspn : les champs d'espnOdds.js à l'identique sur les 52 événements enregistrés (la
 *      comparaison passe par __testing DANS L'ESSAI, jamais dans le module), plus la séance (tab) ; pas d'équipe → null.
 *   L2 le mémo par passe : un tableau par jour de New York et par passe (échecs compris) ; une passe neuve relit ; la
 *      lecture en mémoire ne demande rien.
 *   L3 le refus à 1 000 : rien n'est gardé du tableau du jour ; repli par compétition pour les SEULES compétitions
 *      demandées (sorte « tableau-ligue ») ; 999 événements sont acceptés ; de juin à août, le slug des qualifications.
 *   L4 le budget : 20 requêtes par passe, 80 par jour UTC (le compte de l'hôte, repris au démarrage ; les cotes n'y
 *      entrent pas) ; sans budget, aucune requête et l'état « budget ».
 *   L5 la fermeture partagée : un 403 reçu par lectureEspn → 0 requête de cotes ESPN ensuite ; un 403 reçu par les cotes
 *      → 0 requête de lectureEspn (état « ferme »).
 *   L6 rouvrir : jamais appelé par le module ; l'export délègue à l'hôte (pas de réouverture avant 180 min).
 *   L7 les états et l'entrée de la porte : 400 → « lu » sans rencontre ; réponse sans « events » → « erreur » ;
 *      compétition sans contrôle → aucune requête ; voisins J±1 pris dans la mémoire seulement ; aucun fichier.
 *   L8 (après les réponses de l'orchestrateur, question 3) la liste d'une compétition à 100 événements ou plus est
 *      « peut-être coupée » : un match absent y est « non lu » pour la porte, jamais « absente » ; liste FABRIQUÉE.
 * Rouges connus (versions fausses en mémoire, rien n'est écrit) : garde des 100 retirée → L8 ; mémo retiré → L2 ;
 * refus à 1 000 retiré → L3 ;
 * budget de la passe retiré → L4.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { creerHoteEspn, poserHotePartageEspn, REGLAGES_ESPN } from '../src/data/sources365/hoteEspn.js';
import * as lecture from '../src/data/sources365/lectureEspn.js';
import * as cotesEspn from '../src/data/providers/espnOdds.js';
import { porteEspn } from '../src/data/sources365/porteEspn.js';
import { COMPETITIONS_365 } from '../src/data/sources365/competitions365.js';

const { creerLectureEspn, lireEvenementEspn, BUDGET_ESPN_PAR_PASSE, BUDGET_ESPN_PAR_JOUR, EVENEMENTS_MAX_TABLEAU_ESPN } = lecture;

const appelsInterdits = [];
globalThis.fetch = (url) => {
  appelsInterdits.push(String(url));
  throw new Error('réseau interdit dans lectureEspn.test.mjs');
};

const MODULE = new URL('../src/data/sources365/lectureEspn.js', import.meta.url);
const SOURCE = fs.readFileSync(MODULE, 'utf8');
const PORTE = new URL('../data/fixtures/espn/porte/', import.meta.url);
const jourBrut = (d) => JSON.parse(fs.readFileSync(new URL(`${d}.json`, PORTE), 'utf8'));
const JOURS = fs.readdirSync(PORTE).filter((f) => /^\d{8}\.json$/.test(f)).map((f) => f.slice(0, 8));
const T0 = Date.parse('2026-12-03T12:00:00Z');

function fausseHorloge(t = T0) {
  const h = { t };
  h.maintenant = () => h.t;
  h.attendre = async (ms) => {
    h.t += ms;
  };
  return h;
}

/** Un faux fetch : `repondre(url, n)` rend { status, json | texte }. Chaque appel « dure » 50 ms. */
function fauxFetch(horloge, repondre) {
  const appels = [];
  const f = async (url) => {
    appels.push(String(url));
    await new Promise((resolve) => setImmediate(resolve));
    horloge.t += 50;
    const rep = await repondre(String(url), appels.length);
    const status = rep.status ?? 200;
    const corps = rep.texte ?? JSON.stringify(rep.json ?? {});
    return { ok: status >= 200 && status < 300, status, text: async () => corps };
  };
  f.appels = appels;
  return f;
}

/** Un hôte ESPN à faux fetch, SANS fichier de santé, posé comme hôte partagé le temps de `corps`. */
async function avecHote(repondre, corps, options = {}) {
  const h = fausseHorloge();
  const f = fauxFetch(h, repondre);
  const hote = creerHoteEspn({ fetchImpl: f, horloge: h, fichierSante: null, ...options });
  const avant = poserHotePartageEspn(hote);
  try {
    await corps({ h, f, hote });
  } finally {
    assert.equal(poserHotePartageEspn(avant), hote, 'l’hôte retiré est bien celui de l’essai');
  }
  assert.deepEqual(appelsInterdits, []);
}

const urlTous = (url) => /\/soccer\/all\/scoreboard\?dates=(\d{8})&limit=1000$/.exec(url)?.[1] ?? null;
const urlLigue = (url) => {
  const m = /\/soccer\/([^/]+)\/scoreboard\?dates=(\d{8})$/.exec(url);
  return m && m[1] !== 'all' ? { slug: m[1], jour: m[2] } : null;
};
/** Le tableau enregistré d'un jour (AAAAMMJJ), ou un tableau vide. */
const tableau = (d) => (JOURS.includes(d) ? jourBrut(d) : { events: [] });
/** FABRIQUÉ : la réponse d'une seule compétition, faite des événements enregistrés de sa ligue ESPN. */
const tableauDeLigue = (d, idLigue) => ({ events: tableau(d).events.filter((e) => String(e.uid).includes(`~l:${idLigue}~`)) });
/** FABRIQUÉ : un tableau du jour de `n` événements (clones légers d'un événement enregistré, identifiants distincts). */
function tableauDe(n, modele) {
  const events = [];
  for (let i = 0; i < n; i++) events.push({ ...modele, id: String(900000000 + i), uid: String(modele.uid).replace(/~e:\d+/, `~e:${900000000 + i}`) });
  return { events };
}
const KIEL = jourBrut('20261028').events.find((e) => e.id === '401917034');
/** Les compétitions contrôlées sans tours préliminaires : un slug chacune, jamais partagé. */
const CONTROLEES = COMPETITIONS_365.filter((c) => c.controleEspn && !c.qualif).map((c) => c.league);

/** Une copie du module où `remplacer(source)` a changé une règle, chargée en mémoire : rien n'est écrit. */
function mutant(remplacer) {
  const source = remplacer(SOURCE)
    .replace(/(from\s+|import\()(['"])(\.{1,2}\/[^'"]+)\2/g, (_, avant, q, chemin) => `${avant}${q}${new URL(chemin, MODULE).href}${q}`)
    .replaceAll('import.meta.url', JSON.stringify(MODULE.href));
  assert.notEqual(source, SOURCE, 'le mutant change bien le module');
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}

test('L1 l’analyseur : les champs d’espnOdds.js à l’identique, la séance à part, null sans équipe', () => {
  let n = 0;
  for (const d of JOURS) {
    for (const e of jourBrut(d).events) {
      const a = lireEvenementEspn(e);
      const b = cotesEspn.__testing.lireEvenement(e);
      assert.deepEqual(
        { id: a.id, ligueId: a.ligueId, kickoff: a.kickoff, statut: a.statut, termine: a.termine, dom: { id: a.dom.id, nom: a.dom.nom, score: a.dom.score }, ext: { id: a.ext.id, nom: a.ext.nom, score: a.ext.score } },
        { id: b.id, ligueId: b.ligueId, kickoff: b.kickoff, statut: b.statut, termine: b.termine, dom: b.dom, ext: b.ext },
        `événement ${e.id}`
      );
      n++;
    }
  }
  assert.equal(n, 52, 'les 52 événements enregistrés');
  const kiel = lireEvenementEspn(KIEL);
  assert.deepEqual(kiel, {
    id: '401917034',
    ligueId: '3954',
    kickoff: '2026-10-28T19:45:00.000Z',
    statut: 'STATUS_FINAL_PEN',
    termine: true,
    dom: { id: '7884', nom: 'Holstein Kiel', score: 1, tab: 4 },
    ext: { id: '7911', nom: 'TSG Hoffenheim', score: 1, tab: 3 }
  });
  assert.equal(lireEvenementEspn({ id: '1', competitions: [{ competitors: [{ homeAway: 'home', team: { id: '1' } }] }] }), null);
  assert.equal(lireEvenementEspn(null), null);
  // Le module ne s'appuie jamais sur __testing (il le nomme seulement dans un commentaire).
  assert.doesNotMatch(SOURCE, /__testing[.]/);
});

test('L2 le mémo : un tableau par jour de New York et par passe, échecs compris ; une passe neuve relit', async () => {
  await avecHote(
    (url) => ({ json: tableau(urlTous(url)) }),
    async ({ f, hote }) => {
      const passe = creerLectureEspn({ passe: '2026-12-03T12:00:00.000Z' });
      const pokal = await passe.evenements('DFB Pokal - Germany', '2026-10-28');
      const liga = await passe.evenements('La Liga - Spain', '2026-10-28');
      const enMemoire = await passe.evenementsEnMemoire('DFB Pokal - Germany', '2026-10-28');
      assert.equal(f.appels.length, 1, 'un seul tableau pour le jour');
      assert.match(f.appels[0], /\/all\/scoreboard\?dates=20261028&limit=1000$/);
      assert.deepEqual([pokal.etat, pokal.mode, pokal.evenements.length], ['lu', 'tous', 8]);
      assert.deepEqual([liga.etat, liga.evenements.length], ['lu', 0], 'filtré par compétition');
      assert.deepEqual(enMemoire.evenements, pokal.evenements);
      assert.equal(hote.etat().parTypeDuJour['tableau-jour'], 1);
      // Un jour jamais lu n'est pas demandé par la lecture en mémoire.
      assert.equal((await passe.evenementsEnMemoire('DFB Pokal - Germany', '2026-10-29')).etat, 'non-lu');
      assert.equal(f.appels.length, 1);
      // Une passe neuve relit le jour.
      const suivante = creerLectureEspn({ passe: '2026-12-03T15:00:00.000Z' });
      await suivante.evenements('DFB Pokal - Germany', '2026-10-28');
      assert.equal(f.appels.length, 2);
      assert.equal(passe.bilan().requetes, 1);
      assert.equal(suivante.bilan().requetes, 1);
    }
  );
  // Un échec est gardé pour la passe : 503 deux fois (une redemande), puis plus rien.
  await avecHote(
    () => ({ status: 503, texte: 'indisponible' }),
    async ({ f }) => {
      const passe = creerLectureEspn();
      const a = await passe.evenements('EPL', '2026-12-05');
      const b = await passe.evenements('Championship', '2026-12-05');
      assert.deepEqual([a.etat, b.etat, f.appels.length], ['erreur', 'erreur', 2]);
      assert.equal(a.lectures[0].httpStatus, 503);
      assert.equal(passe.bilan().requetes, 2, 'la redemande compte dans le budget');
    }
  );
  // Rouge connu : sans le mémo, deux compétitions du même jour font deux requêtes.
  const sansMemo = await mutant((s) => s.replace('if (!jours.has(jourNY)) jours.set(jourNY, enFile(() => lireUne(jourNY, null)));\n    return jours.get(jourNY);', 'return enFile(() => lireUne(jourNY, null));'));
  await avecHote(
    (url) => ({ json: tableau(urlTous(url)) }),
    async ({ f }) => {
      const passe = sansMemo.creerLectureEspn();
      await passe.evenements('DFB Pokal - Germany', '2026-10-28');
      await passe.evenements('La Liga - Spain', '2026-10-28');
      assert.equal(f.appels.length, 2, 'rouge : sans mémo, le jour est relu');
    }
  );
});

test('L3 le refus à 1 000 : repli par compétition, seulement pour celles demandées ; 999 acceptés ; qualifications l’été', async () => {
  assert.equal(EVENEMENTS_MAX_TABLEAU_ESPN, 1000);
  // FABRIQUÉ : un tableau du 28/10 de 1 000 événements (clones de Holstein Kiel – Hoffenheim).
  await avecHote(
    (url) => {
      if (urlTous(url)) return { json: tableauDe(1000, KIEL) };
      const l = urlLigue(url);
      return { json: tableauDeLigue(l.jour, l.slug === 'ger.dfb_pokal' ? '3954' : 'aucune') };
    },
    async ({ f, hote }) => {
      const passe = creerLectureEspn();
      const pokal = await passe.evenements('DFB Pokal - Germany', '2026-10-28');
      assert.deepEqual([pokal.etat, pokal.mode], ['lu', 'ligue']);
      assert.deepEqual(
        pokal.evenements.map((e) => e.id).sort(),
        tableauDeLigue('20261028', '3954').events.map((e) => e.id).sort(),
        'les événements du repli, aucun des 1 000'
      );
      assert.equal(pokal.lectures[0].etat, 'refuse-mille');
      assert.equal(pokal.lectures[0].nombre, 1000);
      assert.deepEqual(f.appels.slice(1), ['https://site.api.espn.com/apis/site/v2/sports/soccer/ger.dfb_pokal/scoreboard?dates=20261028']);
      assert.equal(hote.etat().parTypeDuJour['tableau-ligue'], 1);
      // Une autre compétition demandée ensuite : son seul slug ; le jour n'est pas relu.
      await passe.evenements('EPL', '2026-10-28');
      assert.deepEqual(f.appels.slice(1), ['https://site.api.espn.com/apis/site/v2/sports/soccer/ger.dfb_pokal/scoreboard?dates=20261028', 'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=20261028']);
      // De juin à août, une compétition européenne lit aussi le slug de ses qualifications.
      await passe.evenements('UEFA Champions League', '2026-08-12');
      assert.deepEqual(f.appels.slice(4), [
        'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions_qual/scoreboard?dates=20260812',
        'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard?dates=20260812'
      ]);
      await passe.evenements('UEFA Champions League', '2026-10-21');
      assert.equal(f.appels.at(-1), 'https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard?dates=20261021');
    }
  );
  // 999 événements : acceptés tels quels, aucun repli.
  await avecHote(
    () => ({ json: tableauDe(999, KIEL) }),
    async ({ f }) => {
      const r = await creerLectureEspn().evenements('DFB Pokal - Germany', '2026-10-28');
      assert.deepEqual([r.etat, r.mode, r.evenements.length, f.appels.length], ['lu', 'tous', 999, 1]);
    }
  );
  // Rouge connu : sans le refus, les 1 000 clones seraient pris pour le tableau du jour.
  const sansRefus = await mutant((s) => s.replace('if (!slug && bruts.length >= EVENEMENTS_MAX_TABLEAU_ESPN) {', 'if (false) {'));
  await avecHote(
    () => ({ json: tableauDe(1000, KIEL) }),
    async () => {
      const r = await sansRefus.creerLectureEspn().evenements('DFB Pokal - Germany', '2026-10-28');
      assert.equal(r.evenements.length, 1000, 'rouge : la réponse peut-être coupée est gardée');
    }
  );
});

test('L4 le budget : 20 par passe, 80 par jour UTC (compte de l’hôte, cotes à part) ; sans budget, aucune requête', async () => {
  assert.deepEqual([BUDGET_ESPN_PAR_PASSE, BUDGET_ESPN_PAR_JOUR], [20, 80]);
  const ligues = CONTROLEES;
  assert.ok(ligues.length >= 25 && new Set(ligues.map((l) => COMPETITIONS_365.find((c) => c.league === l).slugEspn)).size === ligues.length);
  // 20 par passe : le jour refusé à 1 000, puis 25 compétitions → 1 + 19 requêtes, le reste « budget ».
  await avecHote(
    (url) => (urlTous(url) ? { json: tableauDe(1000, KIEL) } : { json: { events: [] } }),
    async ({ f }) => {
      const passe = creerLectureEspn();
      const etats = [];
      for (const l of ligues.slice(0, 25)) etats.push((await passe.evenements(l, '2026-10-28')).etat);
      assert.equal(f.appels.length, 20);
      assert.equal(passe.bilan().requetes, 20);
      assert.deepEqual(etats.slice(0, 19), Array(19).fill('lu'));
      assert.deepEqual(etats.slice(19), Array(6).fill('budget'));
      assert.match(passe.bilan().lectures.at(-1).erreur, /budget de la passe atteint \(20 requêtes\)/);
      // L'état « budget » n'est jamais compté par la porte comme une passe sans confirmation.
      const d = porteEspn({
        fin: { etat: 'fini', reason: null, scoreFinal: { home: 1, away: 0 }, coherent: true },
        identite: { league: ligues[24], kickoff: '2026-10-28T19:00:00Z', home: { teamId: 'fotmob-1', nom: 'A' }, away: { teamId: 'fotmob-2', nom: 'B' } },
        espn: { jourNY: '2026-10-28', etat: etats[24], evenements: [] },
        entree: { espn: { passesSansConfirmation: 1 } },
        passe: 'P'
      });
      assert.deepEqual([d.verdict, d.motif, d.observation, d.apres.passesSansConfirmation], ['en-attente', 'attente-espn', 'non-lu', 1]);
    }
  );
  // 80 par jour UTC : 79 lectures déjà faites aujourd'hui (reprises de la santé), 50 requêtes de cotes à part.
  const santeLue = { parJour: { '2026-12-03': { requetes: 129, reussites: 129, echecs: 0, parType: { 'tableau-jour': 70, 'tableau-ligue': 9, cotes: 50 } } } };
  await avecHote(
    (url) => ({ json: tableau(urlTous(url)) }),
    async ({ f }) => {
      const passe = creerLectureEspn();
      assert.equal((await passe.evenements('DFB Pokal - Germany', '2026-10-28')).etat, 'lu');
      assert.equal((await passe.evenements('KNVB Cup - Netherlands', '2026-10-29')).etat, 'budget');
      assert.equal(f.appels.length, 1);
      assert.match(passe.bilan().lectures.at(-1).erreur, /budget du jour UTC atteint \(80 requêtes\)/);
      assert.equal(passe.bilan().budget.requetesDuJour, 80);
    },
    { santeLue }
  );
  // Rouge connu : sans le budget de la passe, les 25 compétitions sont toutes lues.
  const sansBudget = await mutant((s) => s.replace('const permis = Math.min(restePasse, resteJour);', 'const permis = resteJour;'));
  await avecHote(
    (url) => (urlTous(url) ? { json: tableauDe(1000, KIEL) } : { json: { events: [] } }),
    async ({ f }) => {
      const passe = sansBudget.creerLectureEspn();
      for (const l of ligues.slice(0, 25)) await passe.evenements(l, '2026-10-28');
      assert.equal(f.appels.length, 26, 'rouge : 26 requêtes dans la passe');
    }
  );
});

test('L5 la fermeture partagée : 403 reçu par la lecture → 0 requête de cotes ; 403 reçu par les cotes → 0 lecture', async () => {
  await avecHote(
    (url, n) => (n === 1 ? { status: 403, texte: 'Forbidden' } : { json: { events: [], items: [] } }),
    async ({ f, hote }) => {
      const passe = creerLectureEspn();
      const r = await passe.evenements('EPL', '2026-12-05');
      assert.deepEqual([r.etat, r.lectures[0].httpStatus, f.appels.length], ['erreur', 403, 1]);
      assert.equal(hote.etat().ferme.nature, 'acces-refuse');
      assert.equal(hote.etat().ferme.type, 'tableau-jour');
      const cotes = await cotesEspn.fetchEventOdds('eng.1', '704512');
      const tableauCotes = await cotesEspn.fetchAllScoreboard('2026-12-05');
      assert.equal(f.appels.length, 1, 'aucune requête de cotes après le 403 de la lecture');
      assert.match(cotes.error, /hôte ESPN fermé/);
      assert.match(tableauCotes.error, /hôte ESPN fermé/);
      // La même passe ne redemande pas le jour ; un autre jour : « ferme », sans requête.
      assert.equal((await passe.evenements('EPL', '2026-12-06')).etat, 'ferme');
      assert.equal(f.appels.length, 1);
    }
  );
  await avecHote(
    (url, n) => (n === 1 ? { status: 403, texte: 'Forbidden' } : { json: tableau('20261028') }),
    async ({ f, hote }) => {
      const cotes = await cotesEspn.fetchEventOdds('ger.dfb_pokal', '401917034');
      assert.equal(cotes.httpStatus, 403);
      assert.equal(hote.etat().ferme.type, 'cotes');
      const r = await creerLectureEspn().evenements('DFB Pokal - Germany', '2026-10-28');
      assert.deepEqual([r.etat, r.evenements.length, f.appels.length], ['ferme', 0, 1]);
      // La porte compte un hôte fermé comme « ESPN en erreur ou refus ».
      const d = porteEspn({
        fin: { etat: 'fini', reason: null, scoreFinal: { home: 1, away: 1 }, coherent: true },
        identite: { league: 'DFB Pokal - Germany', kickoff: '2026-10-28T19:45:00Z', home: { teamId: 'fotmob-8150', nom: 'Holstein Kiel' }, away: { teamId: 'fotmob-8226', nom: 'Hoffenheim' } },
        espn: { jourNY: '2026-10-28', etat: r.etat, evenements: r.evenements },
        entree: null,
        passe: 'P'
      });
      assert.deepEqual([d.observation, d.apres.passesSansConfirmation, d.motif], ['erreur', 1, 'attente-espn']);
    }
  );
});

test('L6 rouvrir : jamais appelé par le module ; l’export délègue à l’hôte (180 min)', async () => {
  // Le seul appel est dans la fonction exportée.
  assert.equal((SOURCE.match(/\.rouvrir\(/g) ?? []).length, 1);
  assert.match(SOURCE, /export function rouvrir\(\) \{\n {2}return hotePartageEspn\(\)\.rouvrir\(\);\n\}/);
  await avecHote(
    () => ({ status: 429, texte: 'Too Many Requests' }),
    async ({ f, h }) => {
      await creerLectureEspn().evenements('EPL', '2026-12-05');
      assert.equal(f.appels.length, 1);
      // Une lecture neuve (une passe neuve) ne rouvre rien.
      assert.equal((await creerLectureEspn().evenements('EPL', '2026-12-05')).etat, 'ferme');
      assert.equal(lecture.rouvrir(), null, 'pas avant 180 min');
      h.t += REGLAGES_ESPN.reouvertureMs;
      assert.equal(lecture.rouvrir().nature, 'limite');
      assert.equal((await creerLectureEspn().evenements('EPL', '2026-12-05')).etat, 'erreur');
      assert.equal(f.appels.length, 2);
    }
  );
});

test('L7 les états, l’entrée de la porte, et aucun fichier', async () => {
  await avecHote(
    (url) => {
      const l = urlLigue(url);
      if (urlTous(url) === '20261121') return { json: { pasDEvents: true } };
      if (urlTous(url) === '20261120') return { status: 400, texte: 'bad request' };
      if (l) return { json: { events: [] } };
      return { json: tableau(urlTous(url)) };
    },
    async ({ f }) => {
      const passe = creerLectureEspn();
      const r400 = await passe.evenements('EPL', '2026-11-20');
      assert.deepEqual([r400.etat, r400.evenements, r400.lectures[0].httpStatus], ['lu', [], 400], '400 : une réponse, aucune rencontre');
      assert.equal((await passe.evenements('EPL', '2026-11-21')).etat, 'erreur', 'réponse sans « events »');
      const sans = await passe.evenements('Ekstraklasa - Poland', '2026-11-20');
      assert.deepEqual([sans.etat, sans.evenements.length], ['sans-controle', 0]);
      assert.equal(f.appels.length, 2, 'aucune requête pour une compétition sans contrôle');
      await assert.rejects(passe.evenements('Ligue inconnue', '2026-11-20'), TypeError);
      await assert.rejects(passe.evenements('EPL', '20/11/2026'), TypeError);
      // L'entrée de la porte : le jour du coup d'envoi (New York) ; les voisins viennent de la mémoire seulement.
      const p = await passe.pourLaPorte({ league: 'Primera División - Argentina', kickoff: '2026-11-29T23:30:00Z' });
      assert.deepEqual([p.jourNY, p.etat, p.evenements.length, p.voisins.length], ['2026-11-29', 'lu', 2, 0]);
      const n = f.appels.length;
      const r = await passe.pourLaPorte({ league: 'Primera División - Argentina', kickoff: '2026-11-29T23:30:00Z' }, { sansRequete: true, voisins: true });
      assert.equal(f.appels.length, n, 'recomparaison : aucune requête');
      assert.deepEqual([r.etat, r.voisins.length], ['lu', 0], 'J−1 et J+1 pas en mémoire : aucun voisin');
      await passe.evenements('Primera División - Argentina', '2026-11-30');
      const v = await passe.pourLaPorte({ league: 'Primera División - Argentina', kickoff: '2026-11-29T23:30:00Z' }, { sansRequete: true, voisins: true });
      assert.deepEqual(v.voisins.map((x) => x.jourNY), ['2026-11-30']);
      const absent = await creerLectureEspn().pourLaPorte({ league: 'EPL', kickoff: '2026-11-29T15:00:00Z' }, { sansRequete: true });
      assert.equal(absent.etat, 'non-lu');
      // Le mémo n'est jamais rendu par référence.
      p.evenements.length = 0;
      assert.equal((await passe.pourLaPorte({ league: 'Primera División - Argentina', kickoff: '2026-11-29T23:30:00Z' })).evenements.length, 2);
    }
  );
  // Aucun fichier : ni import de fs, ni écriture, ni le chemin de sante-espn.json.
  assert.doesNotMatch(SOURCE, /from 'node:fs'|writeJson|writeFile|FICHIER_SANTE_ESPN|sante-espn\.json'/);
  assert.doesNotMatch(SOURCE, /resolveur|apprendreAlias|openDb/);
  assert.match(SOURCE, /^import \{ fetchAllScoreboard, fetchScoreboard, jourEspn \} from '\.\.\/providers\/espnOdds\.js';$/m);
  assert.match(SOURCE, /^import \{ hotePartageEspn \} from '\.\/hoteEspn\.js';$/m);
});

test('L8 une liste de compétition à 100 événements ou plus est « peut-être coupée » : absent → « non lu », pas compté ; rouge', async () => {
  assert.equal(lecture.EVENEMENTS_MAX_LISTE_COMPETITION, 100);
  const j1201 = jourBrut('20261201').events;
  const cartagena = j1201.find((e) => e.id === '401936408');
  const huescaGirona = j1201.find((e) => e.id === '401936417');
  // FABRIQUÉ : le tableau du jour refusé (1 000 clones), puis une liste de la Copa del Rey de n événements : des clones
  // de Huesca – Girona, avec ou sans Cartagena – Elche.
  const liste = (n, avecLeMatch) => ({ events: [...(avecLeMatch ? [cartagena] : []), ...tableauDe(n - (avecLeMatch ? 1 : 0), huescaGirona).events] });
  const identite = { league: 'Copa del Rey - Spain', kickoff: '2026-12-01T20:00:00Z', home: { teamId: 'fotmob-8554', nomFotmob: 'Cartagena' }, away: { teamId: 'fotmob-10268', nomFotmob: 'Elche' }, meta: { leagueKey: 'ESP|Copa del Rey', round: '2nd Round' } };
  const fin = { etat: 'fini', reason: 'afterextra', scoreFinal: { home: 4, away: 3 }, coherent: true };
  async function unePasse(n, avecLeMatch, module = lecture) {
    let vu;
    await avecHote(
      (url) => (urlTous(url) ? { json: tableauDe(1000, KIEL) } : { json: liste(n, avecLeMatch) }),
      async ({ f }) => {
        const passe = module.creerLectureEspn({ passe: 'P1' });
        const espn = await passe.pourLaPorte({ league: identite.league, kickoff: identite.kickoff });
        vu = { espn, bilan: passe.bilan(), requetes: f.appels.length, decision: porteEspn({ fin, identite, espn, entree: { espn: { passesSansConfirmation: 0 } }, passe: 'P1' }) };
      }
    );
    return vu;
  }
  const cent = await unePasse(100, false);
  assert.deepEqual([cent.espn.etat, cent.espn.mode, cent.espn.peutEtreCoupee, cent.espn.evenements.length, cent.bilan.listesPeutEtreCoupees, cent.requetes], ['lu', 'ligue', true, 100, 1, 2]);
  assert.deepEqual(
    [cent.decision.verdict, cent.decision.observation, cent.decision.remarque, cent.decision.compte.sansConfirmation, cent.decision.apres.passesSansConfirmation],
    ['en-attente', 'non-lu', 'liste-espn-peut-etre-coupee', 0, 0]
  );
  // 99 événements : la liste est entière ; l'absence est comptée.
  const quatreVingtDixNeuf = await unePasse(99, false);
  assert.deepEqual([quatreVingtDixNeuf.espn.peutEtreCoupee, quatreVingtDixNeuf.bilan.listesPeutEtreCoupees, quatreVingtDixNeuf.decision.observation, quatreVingtDixNeuf.decision.apres.passesSansConfirmation], [false, 0, 'absente', 1]);
  // Le match dans une liste de 100 : apparié et écrit (une liste peut-être coupée confirme ce qu'elle montre).
  const avec = await unePasse(100, true);
  assert.deepEqual([avec.espn.peutEtreCoupee, avec.decision.verdict, avec.decision.action], [true, 'espn', 'ecrire']);
  // Le tableau du jour (1 000 au plus) n'est jamais « peut-être coupé » par compétition.
  await avecHote(
    () => ({ json: { events: tableauDe(150, huescaGirona).events } }),
    async () => {
      const r = await creerLectureEspn().pourLaPorte({ league: identite.league, kickoff: identite.kickoff });
      assert.deepEqual([r.mode, r.evenements.length, r.peutEtreCoupee], ['tous', 150, false]);
    }
  );
  // Rouge connu : sans la garde, la liste de 100 passe pour entière et l'absence est comptée.
  const sansGarde = await mutant((s) => s.split('\n').map((l) => (l.includes('// [LISTE COUPEE]') ? '    const peutEtreCoupee = false;' : l)).join('\n'));
  const rouge = await unePasse(100, false, sansGarde);
  assert.deepEqual([rouge.espn.peutEtreCoupee, rouge.decision.observation, rouge.decision.apres.passesSansConfirmation], [false, 'absente', 1], 'rouge : une absence comptée dans une liste peut-être coupée');
});
