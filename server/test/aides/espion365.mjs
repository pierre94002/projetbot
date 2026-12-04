/**
 * espion365.mjs — l'espion réseau des essais d'intégration 365Scores (lot C-5 ; conception C-E1, annexe F.2 et T6b).
 * Aide d'essai, jamais du code serveur. Chargé AVANT tout module par `NODE_OPTIONS=--import=<cette adresse>` (posé par
 * enveloppe365.mjs) : le processus de l'essai ET ses enfants (fusions, calculs à part) le chargent, et notent dans le
 * MÊME relevé.
 *
 * - `globalThis.fetch` est remplacé : `webws.365scores.com` et `site.api.espn.com` sont REJOUÉS depuis
 *   server/data/fixtures/365 et server/data/fixtures/espn (README-I1.md) ; une adresse sans réponse enregistrée rend
 *   un 404 noté « manquant » ; TOUT autre hôte est REFUSÉ (une erreur réseau, aucune requête) et noté « refuse ».
 * - Chaque appel est une ligne JSON du relevé (`CM_ESPION_RELEVE`) : { t, pid, hote, chemin, issue }.
 * - `CM_ESPION_DECALAGE_MS` (posé par l'enveloppe) décale l'horloge (`Date.now()`, `new Date()`) du même nombre de
 *   millisecondes dans tous les processus : l'essai rejoue la nuit du 02 au 03/12 quel que soit le jour où il tourne.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const RELEVE = process.env.CM_ESPION_RELEVE;
const FIXTURES = process.env.CM_ESPION_FIXTURES;
if (!RELEVE || !FIXTURES) throw new Error('espion365 : CM_ESPION_RELEVE et CM_ESPION_FIXTURES manquent (lancer par enveloppe365.mjs)');

// --- L'horloge décalée ---------------------------------------------------------------------------------------------
const decalage = Number(process.env.CM_ESPION_DECALAGE_MS) || 0;
if (decalage) {
  const DateReelle = Date;
  class DateDecalee extends DateReelle {
    constructor(...a) {
      if (a.length === 0) super(DateReelle.now() + decalage);
      else super(...a);
    }
    static now() {
      return DateReelle.now() + decalage;
    }
  }
  globalThis.Date = DateDecalee;
}

// --- Les réponses enregistrées -------------------------------------------------------------------------------------
const cle = (u) => {
  const p = [...u.searchParams.entries()].sort(([a, x], [b, y]) => a.localeCompare(b) || x.localeCompare(y));
  return `${u.hostname}${u.pathname}?${p.map(([k, v]) => `${k}=${v}`).join('&')}`;
};
const index365 = new Map();
const fichierIndex = path.join(FIXTURES, '365', 'index.json');
if (fs.existsSync(fichierIndex)) {
  for (const r of JSON.parse(fs.readFileSync(fichierIndex, 'utf8')).reponses ?? []) index365.set(cle(new URL(r.url)), r);
}
let idsEspn = null; // slug ESPN → identifiant de ligue (uid « l:<id> »), lu dans la table des compétitions 365
async function idDeLigue(slug) {
  if (!idsEspn) {
    const { COMPETITIONS_365 } = await import(new URL('../../src/data/sources365/competitions365.js', import.meta.url));
    idsEspn = new Map(COMPETITIONS_365.filter((c) => c.slugEspn && c.idEspn).map((c) => [c.slugEspn, String(c.idEspn)]));
  }
  return idsEspn.get(slug) ?? null;
}
function tableauEspn(jour) {
  const f = path.join(FIXTURES, 'espn', `${jour}.json.gz`);
  return fs.existsSync(f) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8')) : null;
}

function noter(ligne) {
  try {
    fs.appendFileSync(RELEVE, `${JSON.stringify({ t: new Date().toISOString(), pid: process.pid, ...ligne })}\n`);
  } catch {
    // le relevé ne doit jamais casser l'essai
  }
}
const repondre = (corps, statut = 200) => new Response(typeof corps === 'string' ? corps : JSON.stringify(corps), { status: statut, headers: { 'content-type': 'application/json; charset=utf-8' } });

async function rejouer(u) {
  if (u.hostname === 'webws.365scores.com') {
    const r = index365.get(cle(u));
    if (!r) return null;
    return repondre(fs.readFileSync(path.join(FIXTURES, '365', r.fichier), 'utf8'), r.statut ?? 200);
  }
  if (u.hostname === 'site.api.espn.com') {
    const m = /^\/apis\/site\/v2\/sports\/soccer\/([^/]+)\/scoreboard$/.exec(u.pathname);
    const jour = u.searchParams.get('dates');
    if (!m || !/^\d{8}$/.test(String(jour))) return null;
    const tout = tableauEspn(jour);
    if (!tout) return null;
    if (m[1] === 'all') return repondre(tout);
    const id = await idDeLigue(m[1]);
    if (!id) return null;
    return repondre({ ...tout, events: (tout.events ?? []).filter((e) => String(e?.uid ?? '').includes(`~l:${id}~`)) });
  }
  return undefined; // hôte non rejoué
}

const fetchReel = globalThis.fetch;
globalThis.fetch = async function fetchEspion(entree, init) {
  const texte = typeof entree === 'string' ? entree : entree instanceof URL ? entree.href : entree?.url;
  let u;
  try {
    u = new URL(texte);
  } catch {
    noter({ hote: null, chemin: String(texte).slice(0, 200), issue: 'refuse' });
    throw new TypeError(`espion365 : adresse illisible « ${texte} »`);
  }
  const reponse = await rejouer(u);
  if (reponse === undefined) {
    noter({ hote: u.hostname, chemin: u.pathname, issue: 'refuse' });
    throw new TypeError(`espion365 : hôte non rejoué « ${u.hostname} » (aucune requête)`);
  }
  if (reponse === null) {
    noter({ hote: u.hostname, chemin: `${u.pathname}${u.search}`.slice(0, 300), issue: 'manquant' });
    return repondre({ message: 'réponse non enregistrée (espion365)' }, 404);
  }
  noter({ hote: u.hostname, chemin: `${u.pathname}${u.search}`.slice(0, 300), issue: 'rejoue' });
  return reponse;
};
globalThis.__espion365 = Object.freeze({ releve: RELEVE, fixtures: FIXTURES, decalage, reponses365: index365.size, fetchReel: Boolean(fetchReel) });
