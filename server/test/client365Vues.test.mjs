/**
 * Lot D-2a (14/12/2026), conception D v2 § 2.6 et additif B19 (A) — T31 : les vues domicile et extérieur du classement
 * (`classementVue(competitionId, type)` du client 365Scores, data/sources365/client365.js, trois blocs marqués).
 *   node --test server/test/client365Vues.test.mjs        (depuis le dossier du code de la piste p-365)
 * AUCUN réseau : `fetch` global remplacé par une erreur ; le client reçoit un faux transport (`fetchImpl`) et une fausse
 * horloge ; `fichierSante: null` (aucun fichier écrit). Les réponses sont FABRIQUÉES (une rangée suffit au contrôle).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerClient365, Erreur365, urls365 } from '../src/data/sources365/client365.js';

// Aucun réseau dans l'essai : un appel au vrai fetch lèverait.
globalThis.fetch = () => {
  throw new Error('réseau interdit dans client365Vues.test.mjs');
};

const T0 = Date.parse('2026-12-14T12:00:00Z');
// L'adresse générale, figée à la main (comme client365.test.mjs, T1) : la vue n'y ajoute que « &type=N ».
const GENERALE_7 = 'https://webws.365scores.com/web/standings/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=5&competitions=7';

/** Une horloge virtuelle : attendre(ms) avance le temps aussitôt. */
function fausseHorloge(t = T0) {
  const h = { t };
  h.maintenant = () => h.t;
  h.attendre = async (ms) => {
    h.t += ms;
  };
  return h;
}

/** Un faux transport : `repondre(url)` rend { status, json | texte } ; chaque appel est noté. */
function fauxTransport(horloge, repondre) {
  const appels = [];
  const f = async (url, init = {}) => {
    appels.push({ url, init });
    await new Promise((fin) => setImmediate(fin));
    horloge.t += 50;
    const rep = repondre(url);
    const status = rep.status ?? 200;
    const corps = rep.texte ?? JSON.stringify(rep.json ?? {});
    return { ok: status >= 200 && status < 300, status, text: async () => corps };
  };
  f.appels = appels;
  return f;
}

/** FABRIQUÉ : une réponse de classement à une rangée. */
const UNE_RANGEE = { standings: [{ competitionId: 7, seasonNum: 132, stageNum: 1, rows: [{ competitor: { id: 104 }, position: 1, gamePlayed: 6, gamesWon: 5, gamesEven: 1, gamesLost: 0, for: 12, against: 4, ratio: 8, points: 16 }] }], games: [] };

/** Lance une promesse qui doit échouer en Erreur365 de nature `nature` ; rend l'erreur. */
async function echoue(promesse, nature) {
  try {
    await promesse;
  } catch (error) {
    assert.ok(error instanceof Erreur365, `Erreur365 attendue, reçu : ${error?.stack ?? error}`);
    assert.equal(error.nature, nature, error.message);
    return error;
  }
  assert.fail(`une erreur « ${nature} » était attendue`);
}

test('T31. classementVue(id, 2 | 3) : adresse générale + « &type=N », santé « classement », même contrôle ; type 4 ou identifiant illisible : parametre SANS requête ; adresse générale inchangée', async () => {
  // L'adresse générale ne bouge pas (client365.test.mjs:197 la fige aussi) ; la vue = la générale + « &type=N ».
  assert.equal(urls365.classement(7), GENERALE_7);
  assert.equal(typeof urls365.classementVue, 'function', 'urls365.classementVue absente');
  assert.equal(urls365.classementVue(7, 2), `${GENERALE_7}&type=2`);
  assert.equal(urls365.classementVue(7, 3), `${GENERALE_7}&type=3`);

  const h = fausseHorloge();
  const f = fauxTransport(h, (url) => {
    const u = new URL(url);
    if (u.pathname !== '/web/standings/') throw new Error(`adresse imprévue : ${url}`);
    return { json: UNE_RANGEE };
  });
  const c = creerClient365({ fetchImpl: f, horloge: h, fichierSante: null });
  assert.equal(typeof c.classementVue, 'function', 'classementVue absente du client');

  // Domicile, puis extérieur : une requête chacune, à la bonne adresse, comptées sous « classement » dans la santé.
  const dom = await c.classementVue(7, 2);
  assert.deepEqual({ competitionId: dom.competitionId, type: dom.type, url: dom.url, requetes: dom.requetes }, { competitionId: 7, type: 2, url: `${GENERALE_7}&type=2`, requetes: 1 });
  assert.deepEqual(dom.donnees, UNE_RANGEE);
  const ext = await c.classementVue('7', 3);
  assert.equal(ext.url, `${GENERALE_7}&type=3`);
  assert.equal(ext.competitionId, 7);
  assert.deepEqual(f.appels.map((a) => a.url), [`${GENERALE_7}&type=2`, `${GENERALE_7}&type=3`]);
  const jour = new Date(h.maintenant()).toISOString().slice(0, 10);
  assert.equal(c.sante().parJour[jour].parType.classement, 2, 'les vues comptent dans le type « classement » (plafond du jour de D)');

  // Un autre type, ou un identifiant illisible : « parametre », AUCUNE requête.
  for (const type of [4, 1, 0, '2', null, undefined, 2.5]) await echoue(c.classementVue(7, type), 'parametre');
  for (const id of ['7a', 0, -1, null, '07']) await echoue(c.classementVue(id, 2), 'parametre');
  assert.equal(f.appels.length, 2, 'aucune requête pour un type ou un identifiant illisible');

  // Le même contrôle que la générale : aucune rangée → « vide » ; pas un objet → « forme ».
  const h2 = fausseHorloge();
  const reponses = [{ json: { standings: [{ rows: [] }] } }, { texte: '[1,2]' }, { json: UNE_RANGEE }];
  const f2 = fauxTransport(h2, () => reponses.shift());
  const c2 = creerClient365({ fetchImpl: f2, horloge: h2, fichierSante: null });
  await echoue(c2.classementVue(7, 2), 'vide');
  await echoue(c2.classementVue(7, 3), 'forme');
  // Jumeau : une vraie rangée passe.
  assert.equal((await c2.classementVue(7, 2)).requetes, 1);
});
