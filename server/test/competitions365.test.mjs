/**
 * Lot C-1 du branchement 365Scores (03/12/2026), conception C-E1 annexe F.1 et G.5 (point 1) — LES 72 COMPÉTITIONS.
 *   node --test server/test/competitions365.test.mjs        (depuis le dossier du code)
 * Pur : aucun réseau, aucune base, rien d'écrit. scores365Odds.js et espnOdds.js sont lus comme TEXTE (jamais importés :
 * ils chargent le client 365Scores et la base).
 *   C1 72 lignes ; égalité avec TABLE_COMPETITIONS de scores365Odds.js (73 identifiants) plus la Russie (89) ; slugs,
 *      identifiants, qualifications et fins = ESPN_ODDS_SLUGS d'espnOdds.js ;
 *   C2 contrôle ESPN : 53 « oui », 19 « non » (la colonne de tableau-competitions.md) ; Irlande, Israël, Roumanie, Suisse
 *      « non » ; qualifications 19874, 19887, 20221 ;
 *   C3 les lectures : par identifiant 365Scores, par compétition du magasin, par ligue ESPN ; identifiants mal formés ;
 *   C4 lignes gelées ; module sans import ;
 *   C5 le rouge connu : chaque ligne retirée tour à tour est vue ; un slug faux, un contrôle inversé, un identifiant
 *      365Scores en trop aussi.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPETITIONS_365, competitionDe365, competitionDuMagasin, competitionDeLigueEspn } from '../src/data/sources365/competitions365.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const texte = (...p) => fs.readFileSync(path.join(SRC, ...p), 'utf8');
const RUSSIE = 'Premier League - Russia';

/** TABLE_COMPETITIONS de scores365Odds.js, lue dans le texte : [[id, compétition du magasin], …]. */
function table365() {
  const t = texte('data', 'providers', 'scores365Odds.js');
  const d = t.indexOf('const TABLE_COMPETITIONS = [');
  assert.ok(d >= 0, 'TABLE_COMPETITIONS introuvable');
  const bloc = t.slice(d, t.indexOf('\n];', d));
  const lignes = bloc.split('\n').filter((l) => /^\s*\[\d/.test(l));
  return lignes.map((l) => {
    const m = /^\s*\[(\d+), (?:'([^']*)'|"([^"]*)"), (?:'[^']*'|"[^"]*")\],?\s*$/.exec(l);
    assert.ok(m, `ligne de TABLE_COMPETITIONS illisible : ${l.trim()}`);
    return [Number(m[1]), m[2] ?? m[3]];
  });
}

/** ESPN_ODDS_SLUGS d'espnOdds.js, lu dans le texte : Map(compétition → { slug, id, fin, qualif }). */
function slugsEspn() {
  const t = texte('data', 'providers', 'espnOdds.js');
  const d = t.indexOf('export const ESPN_ODDS_SLUGS = {');
  assert.ok(d >= 0, 'ESPN_ODDS_SLUGS introuvable');
  const m = new Map();
  for (const l of t.slice(d, t.indexOf('\n};', d)).split('\n')) {
    if (!/slug:/.test(l)) continue;
    const r = /^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z]+)): \{ slug: '([^']+)', id: '(\d+)'(?:, fin: '([0-9-]+)')?(?:, qualif: \{ slug: '([^']+)', id: '(\d+)' \})? \},?\s*$/.exec(l);
    assert.ok(r, `ligne d'ESPN_ODDS_SLUGS illisible : ${l.trim()}`);
    m.set(r[1] ?? r[2] ?? r[3], { slug: r[4], id: r[5], fin: r[6] ?? null, qualif: r[7] ? { slug: r[7], id: r[8] } : null });
  }
  return m;
}

/** Les 19 compétitions « contrôle ESPN : non » de tableau-competitions.md (scratchpad, source-365/, 02/12/2026). */
const SANS_CONTROLE = [
  'Ekstraklasa - Poland', 'HNL - Croatia', 'First League - Czechia', 'Veikkausliiga - Finland', 'Besta deildin - Iceland', 'League of Ireland',
  "Ligat ha'Al - Israel", 'Virsliga - Latvia', 'Superliga - Romania', 'Super Liga - Serbia', 'Swiss Superleague', 'Nike Liga - Slovakia',
  'Canadian Premier League', 'Taça da Liga - Portugal', 'Türkiye Kupası', 'Canadian Championship', 'Coupe de Grèce', 'Coupe de Belgique', 'Coupe de Chine'
];

/** Les écarts d'une table de compétitions avec les deux sources (liste vide : d'accord). */
function ecarts(lignes, t365, espn) {
  const e = [];
  if (lignes.length !== 72) e.push(`${lignes.length} lignes au lieu de 72`);
  const parLeague = new Map();
  const parId = new Map();
  for (const l of lignes) {
    if (parLeague.has(l.league)) e.push(`${l.league} : deux lignes`);
    parLeague.set(l.league, l);
    if (l.id365 !== l.ids365[0]) e.push(`${l.league} : id365 ≠ ids365[0]`);
    for (const id of l.ids365) {
      if (parId.has(id)) e.push(`365Scores ${id} : deux lignes`);
      parId.set(id, l);
    }
  }
  for (const [id, league] of t365) if (parId.get(id)?.league !== league) e.push(`365Scores ${id} : ${parId.get(id)?.league ?? 'absent'} au lieu de ${league}`);
  const connus = new Set(t365.map(([id]) => id));
  for (const [id, l] of parId) if (!connus.has(id) && !(id === 89 && l.league === RUSSIE)) e.push(`365Scores ${id} (${l.league}) : hors de TABLE_COMPETITIONS`);
  if (JSON.stringify(parLeague.get(RUSSIE)?.ids365) !== '[89]') e.push('la Russie (89) manque');
  for (const [league, x] of espn) {
    const l = parLeague.get(league);
    if (!l) e.push(`${league} : dans ESPN_ODDS_SLUGS, absente de la table`);
    else if (l.slugEspn !== x.slug || l.idEspn !== x.id || l.finEspn !== x.fin || JSON.stringify(l.qualif) !== JSON.stringify(x.qualif)) e.push(`${league} : ESPN ${JSON.stringify([l.slugEspn, l.idEspn, l.qualif, l.finEspn])} ≠ ${JSON.stringify([x.slug, x.id, x.qualif, x.fin])}`);
  }
  for (const l of lignes) {
    if (!espn.has(l.league) && (l.slugEspn !== null || l.idEspn !== null || l.qualif !== null || l.finEspn !== null)) e.push(`${l.league} : ESPN inventé`);
    const regle = espn.has(l.league) && !espn.get(l.league).fin;
    if (l.controleEspn !== regle) e.push(`${l.league} : contrôle ${l.controleEspn} ≠ ESPN publié encore (${regle})`);
    if (l.controleEspn === SANS_CONTROLE.includes(l.league)) e.push(`${l.league} : contrôle ${l.controleEspn} ≠ tableau-competitions.md`);
  }
  return e;
}

test('C1 — 72 lignes ; égalité avec TABLE_COMPETITIONS (73 identifiants) + la Russie (89) ; ESPN = ESPN_ODDS_SLUGS', () => {
  const t365 = table365();
  const espn = slugsEspn();
  assert.equal(t365.length, 73);
  assert.equal(espn.size, 57);
  assert.equal(COMPETITIONS_365.length, 72);
  assert.deepEqual(ecarts(COMPETITIONS_365, t365, espn), []);
  assert.equal(COMPETITIONS_365.flatMap((c) => c.ids365).length, 74);
});

test('C2 — contrôle ESPN : 53 « oui », 19 « non » ; Irlande, Israël, Roumanie, Suisse « non » ; qualifications 19874, 19887, 20221', () => {
  assert.equal(COMPETITIONS_365.filter((c) => c.controleEspn).length, 53);
  assert.equal(SANS_CONTROLE.length, 19);
  assert.deepEqual(COMPETITIONS_365.filter((c) => !c.controleEspn).map((c) => c.league).sort(), [...SANS_CONTROLE].sort());
  for (const league of ['League of Ireland', "Ligat ha'Al - Israel", 'Superliga - Romania', 'Swiss Superleague']) {
    const c = competitionDuMagasin(league);
    assert.equal(c.controleEspn, false, league);
    assert.match(c.finEspn, /^2025-\d{2}-\d{2}$/, `${league} : la fin de publication chez ESPN`);
  }
  assert.deepEqual(
    COMPETITIONS_365.filter((c) => c.qualif).map((c) => [c.league, c.qualif.id]),
    [['UEFA Champions League', '19874'], ['UEFA Europa League', '19887'], ['UEFA Europa Conference League', '20221']]
  );
});

test('C3 — les lectures : identifiant 365Scores, compétition du magasin, ligue ESPN ; les identifiants mal formés rendent null', () => {
  assert.equal(competitionDe365(7).league, 'EPL');
  assert.equal(competitionDe365('7').league, 'EPL');
  assert.equal(competitionDe365(572).league, 'UEFA Champions League');
  assert.equal(competitionDe365(332).league, 'UEFA Champions League');
  assert.equal(competitionDe365(596).league, 'UEFA Europa League');
  assert.equal(competitionDe365(89).league, RUSSIE);
  assert.equal(competitionDe365(332).id365, 572);
  assert.equal(competitionDe365(7919), null, 'la Copa Paceña (7919) n’est pas la División Profesional (5055)');
  for (const faux of ['7a', '07', 7.5, 0, -7, null, undefined, '', ' ', {}, NaN]) assert.equal(competitionDe365(faux), null, String(faux));
  assert.equal(competitionDuMagasin('EPL').id365, 7);
  assert.equal(competitionDuMagasin('Coupe de Chine').slugEspn, null);
  assert.equal(competitionDuMagasin('epl'), null);
  assert.equal(competitionDeLigueEspn('700').league, 'EPL');
  assert.equal(competitionDeLigueEspn(19874).league, 'UEFA Champions League');
  assert.equal(competitionDeLigueEspn('20221').league, 'UEFA Europa Conference League');
  assert.equal(competitionDeLigueEspn('3930').controleEspn, false, 'Irlande : connue, sans contrôle');
  assert.equal(competitionDeLigueEspn('5499'), null, 'une ligue hors tableau');
  assert.equal(competitionDeLigueEspn('0700'), null);
});

test('C4 — lignes gelées ; module pur, sans import', () => {
  assert.ok(Object.isFrozen(COMPETITIONS_365));
  for (const c of COMPETITIONS_365) {
    assert.ok(Object.isFrozen(c) && Object.isFrozen(c.ids365) && (c.qualif === null || Object.isFrozen(c.qualif)), c.league);
  }
  assert.throws(() => { COMPETITIONS_365[0].controleEspn = false; }, TypeError);
  assert.doesNotMatch(texte('data', 'sources365', 'competitions365.js'), /^\s*import\s/m);
});

test('C5 — rouge connu : chaque ligne retirée tour à tour est vue ; un slug faux, un contrôle inversé, un identifiant en trop aussi', () => {
  const t365 = table365();
  const espn = slugsEspn();
  for (let i = 0; i < COMPETITIONS_365.length; i++) {
    const sans = COMPETITIONS_365.filter((_, k) => k !== i);
    assert.ok(ecarts(sans, t365, espn).length > 0, `${COMPETITIONS_365[i].league} retirée : rien vu`);
  }
  const change = (league, quoi) => COMPETITIONS_365.map((c) => (c.league === league ? { ...c, ...quoi } : c));
  assert.ok(ecarts(change('EPL', { slugEspn: 'eng.2' }), t365, espn).length > 0, 'slug faux');
  assert.ok(ecarts(change('League of Ireland', { controleEspn: true }), t365, espn).length > 0, 'contrôle inversé');
  assert.ok(ecarts(change('EPL', { ids365: [7, 7919] }), t365, espn).length > 0, 'identifiant en trop');
  assert.ok(ecarts(change(RUSSIE, { ids365: [90], id365: 90 }), t365, espn).length > 0, 'la Russie sans 89');
});
