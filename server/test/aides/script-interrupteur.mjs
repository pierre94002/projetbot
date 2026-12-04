/**
 * Exécuté DANS une copie de travail (cf. isolement.mjs), jamais directement :
 *   node --import garde.mjs script-interrupteur.mjs <serveur de la copie> <mode : ferme | force>
 *
 * Lot C-0 du branchement 365Scores (03/12/2026), conception C-E1 § 2.5 et annexe F.0 — T6a, « 0 requête FotMob ».
 * Le vrai interrupteur (data/sources365/interrupteur.js), le vrai fotMobProvider.js, le vrai fotMobCommentaire.js et le
 * vrai relevesDesSources.js (les notes de santé), avec un FAUX `globalThis.fetch` qui COMPTE les appels et répond « 200,
 * {} » sans jamais rien joindre (la garde des essais coupe aussi le réseau). Aucune base : la copie est faite sans.
 *
 *   ferme   l'interrupteur tel que le code le pose (SOURCE_DES_RENCONTRES = '365scores') ;
 *   force   le témoin rouge : __essais.forcer('fotmob') avant les appels.
 *
 * Les 10 fonctions : les exports ASYNCHRONES de fotMobProvider.js (relevés ici, l'essai compare la liste aux 8 de
 * l'annexe B.2), puis lireCommentaire et commentaireDuMatch. Chaque appel est rattrapé et décrit.
 * Sortie : une ligne JSON { mode, ouvert, fonctions: [{ nom, appels, adresses, issue, erreur?, rendu? }], appels, suivi }.
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [serveur, mode = 'ferme'] = process.argv.slice(2);
if (!serveur || !['ferme', 'force'].includes(mode)) throw new Error('usage : script-interrupteur.mjs <serveur de la copie> <ferme | force>');
const src = (...p) => pathToFileURL(path.join(serveur, 'src', ...p)).href;

// Le faux fetch : compte, garde l'adresse, ne joint rien.
let appels = 0;
const adresses = [];
globalThis.fetch = async (url) => {
  appels++;
  adresses.push(String(url?.href ?? url));
  return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
};

const I = await import(src('data', 'sources365', 'interrupteur.js'));
const P = await import(src('data', 'providers', 'fotMobProvider.js'));
const C = await import(src('data', 'providers', 'fotMobCommentaire.js'));
const R = await import(src('data', 'relevesDesSources.js'));

R.__testing.viderSuiviFotmob();
if (mode === 'force') I.__essais.forcer('fotmob');

// Les arguments de chaque appel (identifiants fabriqués, jamais joints).
const ARGUMENTS = {
  fetchMatchesByDate: ['2026-12-02'],
  fetchLiveDetail: ['4800001'],
  fetchSquadBirthdates: ['fotmob-9877'],
  fetchPlayerBirthdate: ['fotmob-123456'],
  fetchProbableLineup: ['4800001'],
  fetchMatchStats: ['4800001'],
  fetchLeagueTables: [47],
  fetchLeagueFixtures: [47]
};
const asynchrones = Object.entries(P)
  .filter(([, v]) => typeof v === 'function' && v.constructor?.name === 'AsyncFunction')
  .map(([k]) => k)
  .sort();

const resume = (v) => (v === null ? null : Array.isArray(v) ? { tableau: v.length } : typeof v === 'object' ? { objet: Object.keys(v).length } : { valeur: String(v) });

async function essayer(nom, appel) {
  const avant = appels;
  const debut = adresses.length;
  const sortie = { nom };
  try {
    sortie.rendu = resume(await appel());
    sortie.issue = 'rendu';
  } catch (e) {
    sortie.issue = 'rejet';
    sortie.erreur = { nom: e?.name ?? null, code: e?.code ?? null, fotmobFerme: e instanceof I.FotmobFerme, url: e?.url ?? null, message: String(e?.message ?? e).slice(0, 200) };
  }
  sortie.appels = appels - avant;
  sortie.adresses = adresses.slice(debut);
  return sortie;
}

const fonctions = [];
for (const nom of asynchrones) fonctions.push(await essayer(nom, () => P[nom](...(ARGUMENTS[nom] ?? []))));
fonctions.push(await essayer('lireCommentaire', () => C.lireCommentaire('4800001')));
fonctions.push(await essayer('commentaireDuMatch', () => C.commentaireDuMatch({ fotmobId: '4800001', langs: null })));

const s = R.suiviFotmobEnMemoire();
const ouvert = I.fotmobOuvert();
I.__essais.remettre();
console.log(
  JSON.stringify({
    mode,
    ouvert,
    ouvertApresRemise: I.fotmobOuvert(),
    asynchrones,
    fonctions,
    appels,
    suivi: { requetes: s.requetes, reussites: s.reussites, echecs: s.echecs, types: Object.fromEntries(Object.entries(s.parType ?? {}).map(([k, t]) => [k, t.requetes])) }
  })
);
