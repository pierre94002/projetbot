/**
 * Lot E1-a du branchement 365Scores (03/12/2026), conception C-E1 § 5.5 et annexe H.1 — LES PARTIES PURES DE
 * L'ÉCRIVAIN des rangées 365Scores (matchStatsDb.js, bloc d'ajout pur).
 *   node --test server/test/ecrivain365.test.mjs        (depuis le dossier du code)
 * Sans réseau et SANS BASE : aucune fonction n'est appelée sans `database`, et l'écrivain tourne sur une FAUSSE base
 * (W6), qui rejoue les sept requêtes de SQL_365 sur un tableau et lève sur toute autre. Le vrai SQL est l'affaire
 * d'I2 (i2Rangees365.test.mjs, lancé par l'orchestrateur).
 *   W1 les constantes : DEBUT_365 = celui de calendrier365.js ; les verdicts écrits ; les motifs de D.9 ;
 *   W2 la garde d'appel (R8) : verdict hors liste, jour d'avant le 30/11, forme (rev, fotmob_id, clé, contrôle…) ;
 *      jamais d'exception ;
 *   W3 les paramètres du voisinage : jour ± 1 (changement de mois), identifiants en liste (jumeau), noms dans les
 *      deux sens, la référence écartée ;
 *   W4 le sens d'une voisine et l'issue : déjà connue, désaccord (score, fin inconnue), sens inverse ;
 *   W5 une rangée à nous retrouvée par son source_ref : autre jour, contrôle après coup, correction ;
 *   W6 l'écrivain sur la fausse base : chaque cas d'I2, jamais d'UPDATE sans source_ref, jamais de DELETE, BEGIN
 *      IMMEDIATE puis COMMIT, ROLLBACK sur une erreur ; la clé de repli = celle d'upsertMatches.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEBUT_365, VERDICTS_ECRITS_365, CONTROLES_APRES_COUP_365, MOTIFS_REFUS_365, SQL_365, cleParLesNoms365, jourDecale365,
  gardeDAppel365, cleDeVoisinage365, parametresDuVoisinage365, sensDuVoisin365, issueDuVoisinage365, suiteParSourceRef365,
  valeursAInserer365, ecrireRangees365, voisinsAuMagasin, rangeesDeSource365
} from '../src/data/db/matchStatsDb.js';
import { DEBUT_365 as DEBUT_CALENDRIER } from '../src/data/sources365/calendrier365.js';
import { slug } from '../src/utils/nameIdentity.js';

/** Une rangée E1 bien formée (§ 5.1), à la main : ces essais ne dépendent pas de rangee365.js. */
function rangee({ gameId = 4736332, date = '2026-12-02', league = 'Serie B', home = 'Vicenza', away = 'Padova', homeId = 'fotmob-9877', awayId = 'fotmob-9881', hg = 2, ag = 1, reason = null, verdict = 'espn', events = null } = {}) {
  const match_key = cleParLesNoms365(date, home, away);
  return {
    match_key, match_id: `stats-${match_key}`, date, league, home_name: home, away_name: away, home_id: homeId, away_id: awayId,
    fotmob_id: null, home_goals: hg, away_goals: ag, updated_at: '2026-12-03T10:00:00.000Z', events, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie B', round: '15', reason, noSheet: true, controle: verdict, source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: verdict
  };
}
const entree = (o = {}, plus = {}) => ({ verdict: o.verdict ?? 'espn', rangee: rangee(o), ...plus });

test('W1 — les constantes : DEBUT_365 = celui du calendrier ; les verdicts écrits ; les motifs de D.9 et de la garde', () => {
  assert.equal(DEBUT_365, '2026-11-30');
  assert.equal(DEBUT_365, DEBUT_CALENDRIER, 'un seul plancher pour le calendrier et le magasin');
  assert.deepEqual([...VERDICTS_ECRITS_365], ['espn', 'non-controle', 'corrige']);
  assert.deepEqual([...CONTROLES_APRES_COUP_365], ['espn', 'divergent', 'corrige']);
  for (const m of ['desaccord-magasin', 'sens-inverse', 'collision-de-cle', 'verdict-interdit', 'avant-debut-365', 'rangee-mal-formee', 'source-ref-autre-date']) assert.ok(MOTIFS_REFUS_365.includes(m), m);
  assert.ok(Object.isFrozen(VERDICTS_ECRITS_365) && Object.isFrozen(SQL_365) && Object.isFrozen(MOTIFS_REFUS_365));
  // La clé de repli est celle d'upsertMatches (resolveMatchKey sans identité) : jour, puis les deux noms en slug.
  assert.equal(cleParLesNoms365('2026-12-02', 'Holstein Kiel', 'Hoffenheim'), `2026-12-02-${slug('Holstein Kiel')}-${slug('Hoffenheim')}`);
  assert.equal(jourDecale365('2026-12-01', -1), '2026-11-30');
  assert.equal(jourDecale365('2026-12-31', 1), '2027-01-01');
});

test('W2 — la garde d’appel (R8) : un refus compté, jamais une exception', () => {
  assert.equal(gardeDAppel365(entree()), null, 'une entrée bien formée passe');
  for (const v of ['non-controle', 'corrige', 'divergent']) assert.equal(gardeDAppel365(entree({ verdict: v })), null, v);
  assert.equal(gardeDAppel365(entree({ date: '2026-11-30' })), null, 'le 30/11 même est permis');
  const motif = (e) => gardeDAppel365(e)?.motif;
  for (const v of ['en-attente', 'refuse', 'deja-connue', 'a-lire', 'ecarte', undefined, 'ESPN']) {
    const e = entree(); e.verdict = v; e.rangee.controle = v; e.rangee.meta.controle = v;
    assert.equal(motif(e), 'verdict-interdit', String(v));
  }
  assert.equal(motif(entree({ date: '2026-11-29' })), 'avant-debut-365');
  assert.equal(motif(entree({ date: '2025-12-31' })), 'avant-debut-365');
  const fautes = {
    'date absente': (r) => { delete r.date; }, 'date « 2026-02-30 »': (r) => { r.date = '2026-02-30'; }, 'date « 2026-13-01 »': (r) => { r.date = '2026-13-01'; },
    'fotmob_id = identifiant 365Scores': (r) => { r.fotmob_id = '4736332'; }, 'meta.rev écrit': (r) => { r.meta.rev = 6; },
    'match_id 365Scores': (r) => { r.match_id = '4736332'; }, 'clé qui n’est pas la clé de repli': (r) => { r.match_key = '365-4736332'; },
    'source_ref sans 365:': (r) => { r.source_ref = '4736332'; }, 'controle ≠ verdict': (r) => { r.controle = 'non-controle'; },
    'meta.controle ≠ verdict': (r) => { r.meta.controle = 'non-controle'; }, 'score en texte': (r) => { r.home_goals = '2'; },
    'score négatif': (r) => { r.away_goals = -1; }, 'sans identifiant': (r) => { r.home_id = null; }, 'lineups écrit': (r) => { r.lineups = []; },
    'sources vides': (r) => { r.sources = []; }, 'meta en texte': (r) => { r.meta = '{}'; }, 'nom vide': (r) => { r.away_name = ' '; },
    'events sans prolongation': (r) => { r.events = [{ type: 'goal', minute: 10, side: 'home' }]; }, 'events en texte': (r) => { r.meta.reason = 'afterextra'; r.events = '[]'; }
  };
  assert.equal(gardeDAppel365(entree({ reason: 'afterpenalties', events: [] })), null, 'une prolongation sans but : events vide permis');
  assert.equal(gardeDAppel365(entree({ reason: 'afterextra' })), null, 'une prolongation sans events connus : NULL permis');
  for (const [nom, gater] of Object.entries(fautes)) {
    const e = entree(); gater(e.rangee);
    assert.equal(motif(e), 'rangee-mal-formee', nom);
  }
  for (const bizarre of [null, undefined, 42, 'espn', {}, { verdict: 'espn' }, { verdict: 'espn', rangee: 'x' }, { verdict: 'espn', rangee: { date: 7 } }]) {
    assert.doesNotThrow(() => gardeDAppel365(bizarre));
    assert.ok(gardeDAppel365(bizarre)?.motif, String(bizarre));
  }
});

test('W3 — les paramètres du voisinage : jour ± 1, identifiants en liste (jumeau), noms dans les deux sens, référence écartée', () => {
  const e = entree({ date: '2026-12-01' }, { idsDomicile: ['fotmob-9877', 'fotmob-145007'] });
  const cle = cleDeVoisinage365(e);
  assert.deepEqual(cle.idsDomicile, ['fotmob-9877', 'fotmob-145007'], 'la colonne d’abord, puis le jumeau, sans doublon');
  assert.deepEqual(cle.idsExterieur, ['fotmob-9881'], 'sans liste : la colonne seule');
  assert.deepEqual(parametresDuVoisinage365(cle), ['Serie B', '2026-11-30', '2026-12-02', '365:4736332',
    '["fotmob-9877","fotmob-145007"]', '["fotmob-9881"]', '["fotmob-9881"]', '["fotmob-9877","fotmob-145007"]', 'Vicenza', 'Padova', 'Padova', 'Vicenza']);
  // Lecture avant feuille() : sans référence, '' (aucune rangée n'a un source_ref vide) ; identifiants par homeId/awayId.
  const p = parametresDuVoisinage365({ league: 'Serie B', date: '2026-12-02', homeId: 'fotmob-1', awayId: 'fotmob-2', idsDomicile: ['fotmob-1', '', null], homeName: 'A', awayName: 'B' });
  assert.equal(p[3], '');
  assert.deepEqual([p[4], p[5]], ['["fotmob-1"]', '["fotmob-2"]']);
  // Le SQL : la compétition, le jour, la référence, les deux sens d'identifiants, les noms seulement sans identifiant.
  assert.match(SQL_365.voisinage, /WHERE league = \? AND date BETWEEN \? AND \? AND \(source_ref IS NULL OR source_ref <> \?\)/);
  assert.match(SQL_365.voisinage, /\(home_id IS NULL OR away_id IS NULL\) AND \(\(home_name = \? AND away_name = \?\) OR \(home_name = \? AND away_name = \?\)\)/);
  assert.equal((SQL_365.voisinage.match(/\?/g) ?? []).length, p.length, 'autant de ? que de paramètres');
  assert.equal((SQL_365.inserer.match(/\?/g) ?? []).length, valeursAInserer365(rangee()).length);
  assert.match(SQL_365.inserer, /VALUES \(\?, \?, \?, \?, \?, \?, \?, \?, NULL, \?, \?, \?, \?, NULL, \?, NULL, \?, \?, \?\)/, 'fotmob_id, lineups et shotmap NULL en dur');
});

test('W4 — le sens d’une voisine et l’issue : déjà connue, désaccord (score, fin inconnue), sens inverse', () => {
  const r = rangee();
  const cle = cleDeVoisinage365({ rangee: r, idsDomicile: ['fotmob-145007'] });
  const v = (o) => ({ match_key: 'k', home_id: null, away_id: null, home_name: null, away_name: null, home_goals: 2, away_goals: 1, meta: { rev: 6, kickoff: 'x' }, ...o });
  assert.equal(sensDuVoisin365(v({ home_id: 'fotmob-145007', away_id: 'fotmob-9881' }), cle), 'meme', 'le jumeau compte');
  assert.equal(sensDuVoisin365(v({ home_id: 'fotmob-9881', away_id: 'fotmob-9877' }), cle), 'inverse');
  assert.equal(sensDuVoisin365(v({ home_id: 'fotmob-1', away_id: 'fotmob-9881' }), cle), null);
  assert.equal(sensDuVoisin365(v({ home_name: 'Vicenza', away_name: 'Padova' }), cle), 'meme', 'vieille rangée sans identifiant : par noms');
  assert.equal(sensDuVoisin365(v({ home_id: 'fotmob-9877', home_name: 'Padova', away_name: 'Vicenza' }), cle), 'inverse', 'un seul identifiant : par noms');
  assert.equal(issueDuVoisinage365([], r), null);
  assert.deepEqual(issueDuVoisinage365([v({ sens: 'meme' })], r), { dejaConnue: true, voisin: 'k' });
  assert.deepEqual(issueDuVoisinage365([v({ sens: 'meme', home_goals: 1 })], r), { motif: 'desaccord-magasin', variante: 'score', voisin: 'k', magasin: [1, 1], s365: [2, 1] });
  assert.equal(issueDuVoisinage365([v({ sens: 'meme', home_goals: null })], r).motif, 'desaccord-magasin', 'score absent au magasin');
  assert.deepEqual(issueDuVoisinage365([v({ sens: 'inverse' })], r), { motif: 'sens-inverse', voisin: 'k' });
  assert.equal(issueDuVoisinage365([v({ sens: 'inverse' }), v({ sens: 'meme', match_key: 'm' })], r).dejaConnue, true, 'un même sens l’emporte');
  // Fin inconnue au magasin (noSheet, sans kickoff ni reason) face à une prolongation chez 365Scores [rel-25].
  const sansFin = v({ sens: 'meme', meta: { noSheet: 1 } });
  assert.deepEqual(issueDuVoisinage365([sansFin], rangee({ reason: 'afterextra' })), { motif: 'desaccord-magasin', variante: 'fin-inconnue', voisin: 'k', magasin: [2, 1], s365: [2, 1] });
  assert.equal(issueDuVoisinage365([sansFin], rangee({ reason: 'afterpenalties' })).variante, 'fin-inconnue');
  assert.equal(issueDuVoisinage365([sansFin], r).dejaConnue, true, 'fin normale : rien à dire');
  assert.equal(issueDuVoisinage365([v({ sens: 'meme', meta: { noSheet: 1, kickoff: '2026-12-02T19:30:00Z' } })], rangee({ reason: 'afterextra' })).dejaConnue, true, 'avec kickoff, la fin est connue');
});

test('W5 — une rangée à nous retrouvée par son source_ref : autre jour refusé ; contrôle après coup ; correction', () => {
  const t = (o = {}) => ({ match_key: 'k', date: '2026-12-02', home_goals: 2, away_goals: 1, meta: JSON.stringify({ controle: o.controle ?? 'non-controle', reason: null }), controle: 'non-controle', ...o });
  assert.equal(suiteParSourceRef365(t({ date: '2026-12-01' }), entree()).motif, 'source-ref-autre-date');
  assert.deepEqual(suiteParSourceRef365(t(), entree()), { maj: { controle: 'espn' } });
  assert.deepEqual(suiteParSourceRef365(t(), entree({ verdict: 'divergent' })), { maj: { controle: 'divergent' } });
  assert.deepEqual(suiteParSourceRef365(t(), entree({ verdict: 'non-controle' })), { maj: null }, 'la reprise : rien à changer');
  assert.deepEqual(suiteParSourceRef365(t({ controle: 'espn' }), entree()), { maj: null });
  assert.deepEqual(suiteParSourceRef365(t({ controle: 'espn' }), entree({ verdict: 'non-controle' })), { maj: null }, 'jamais vers non-controle');
  assert.deepEqual(suiteParSourceRef365(t({ controle: 'corrige' }), entree()), { maj: null }, 'la correction de Pierre ne cède qu’à une autre');
  assert.deepEqual(suiteParSourceRef365(t(), entree({ verdict: 'corrige', hg: 3 })), { maj: { controle: 'corrige' } });
  assert.deepEqual(suiteParSourceRef365(t({ controle: 'corrige' }), entree({ verdict: 'corrige' })), { maj: null }, 'la même correction : rien');
  assert.deepEqual(suiteParSourceRef365(t({ controle: 'corrige' }), entree({ verdict: 'corrige', reason: 'afterextra' })), { maj: { controle: 'corrige' } }, 'la fin change');
});

/**
 * La FAUSSE base : les sept requêtes de SQL_365 rejouées sur `lignes` (sémantique du SQL, écrite en JS), BEGIN,
 * COMMIT et ROLLBACK notés ; toute autre requête LÈVE (rien dans team_stats, players, aucun DELETE). `journal` note
 * chaque écriture avec la ligne visée telle qu'elle était.
 */
function fausseBase(lignes, { insertionLeve = false } = {}) {
  const journal = [];
  const copie = (l) => (l ? { ...l } : undefined);
  const parRef = (ref) => lignes.find((l) => l.source_ref === ref);
  const jeux = {
    [SQL_365.parSourceRef]: { get: (ref) => copie(parRef(ref)) },
    [SQL_365.parCle]: { get: (k) => copie(lignes.find((l) => l.match_key === k)) },
    [SQL_365.deSource]: { all: (d) => lignes.filter((l) => String(l.source_ref ?? '').startsWith('365:') && l.date >= d).map(copie) },
    [SQL_365.voisinage]: {
      all: (...p) => {
        const [lg, d1, d2, ref, dom, ext, ext2, dom2, h, a, a2, h2] = p;
        const dans = (json, v) => JSON.parse(json).includes(v);
        return lignes.filter((l) => l.league === lg && l.date >= d1 && l.date <= d2 && (l.source_ref == null || l.source_ref !== ref) &&
          ((dans(dom, l.home_id) && dans(ext, l.away_id)) || (dans(ext2, l.home_id) && dans(dom2, l.away_id)) ||
            ((l.home_id == null || l.away_id == null) && ((l.home_name === h && l.away_name === a) || (l.home_name === a2 && l.away_name === h2))))).map(copie);
      }
    },
    [SQL_365.inserer]: {
      run: (...v) => {
        if (insertionLeve) throw new Error('disque plein (simulé)');
        const [match_key, match_id, date, league, home_name, away_name, home_id, away_id, home_goals, away_goals, updated_at, events, meta, sources, source_ref, controle] = v;
        if (lignes.some((l) => l.match_key === match_key)) throw new Error('UNIQUE constraint failed: matches.match_key');
        journal.push({ quoi: 'INSERT', match_key });
        lignes.push({ match_key, match_id, date, league, home_name, away_name, home_id, away_id, fotmob_id: null, home_goals, away_goals, updated_at, events, lineups: null, meta, shotmap: null, sources, source_ref, controle });
        return { changes: 1 };
      }
    },
    [SQL_365.controle]: {
      run: (c, mc, ref, k) => {
        const l = lignes.find((x) => x.source_ref === ref && x.match_key === k);
        journal.push({ quoi: 'UPDATE controle', match_key: k, visee: copie(l) });
        if (!l) return { changes: 0 };
        l.controle = c; l.meta = JSON.stringify({ ...JSON.parse(l.meta ?? '{}'), controle: mc });
        return { changes: 1 };
      }
    },
    [SQL_365.corrige]: {
      run: (hg, ag, u, reason, ref, k) => {
        const l = lignes.find((x) => x.source_ref === ref && x.match_key === k);
        journal.push({ quoi: 'UPDATE corrige', match_key: k, visee: copie(l) });
        if (!l) return { changes: 0 };
        Object.assign(l, { controle: 'corrige', home_goals: hg, away_goals: ag, updated_at: u, meta: JSON.stringify({ ...JSON.parse(l.meta ?? '{}'), controle: 'corrige', reason }) });
        return { changes: 1 };
      }
    }
  };
  return {
    journal, lignes,
    prepare(sql) {
      const jeu = jeux[sql];
      if (!jeu) throw new Error(`fausse base : requête inattendue « ${String(sql).slice(0, 80)} »`);
      return { get: (...p) => jeu.get(...p), all: (...p) => jeu.all(...p), run: (...p) => jeu.run(...p) };
    },
    exec(sql) {
      if (!['BEGIN IMMEDIATE', 'COMMIT', 'ROLLBACK'].includes(sql)) throw new Error(`fausse base : exec inattendu « ${sql} »`);
      journal.push({ quoi: sql });
    }
  };
}

/** Les rangées FotMob du magasin de la fausse base (sans source_ref), comme FotMob les écrivait. */
function fotmob({ date = '2026-12-02', league = 'Serie B', home = 'Vicenza', away = 'Padova', homeId = 'fotmob-9877', awayId = 'fotmob-9881', hg = 2, ag = 1, meta = { rev: 6, kickoff: `${date}T19:30:00.000Z`, reason: null } } = {}) {
  const match_key = `${date}-${slug(home)}-${slug(away)}`;
  return { match_key, match_id: '4800001', date, league, home_name: home, away_name: away, home_id: homeId, away_id: awayId, fotmob_id: '4800001', home_goals: hg, away_goals: ag, updated_at: '2026-12-02T23:00:00.000Z', events: null, lineups: '{"x":1}', meta: JSON.stringify(meta), shotmap: null, sources: '["fotmob"]', source_ref: null, controle: null };
}

test('W6 — l’écrivain sur la fausse base : les cas d’I2 ; jamais d’UPDATE sans source_ref ni de DELETE ; BEGIN IMMEDIATE, COMMIT, ROLLBACK', () => {
  const cas = (nom, lignes, entrees, attendu) => {
    const db = fausseBase(lignes.map((l) => ({ ...l })));
    const avant = JSON.stringify(db.lignes.filter((l) => l.source_ref == null));
    const b = ecrireRangees365(entrees, { database: db });
    assert.deepEqual(db.journal.filter((j) => /BEGIN|COMMIT|ROLLBACK/.test(j.quoi)).map((j) => j.quoi), ['BEGIN IMMEDIATE', 'COMMIT'], nom);
    for (const j of db.journal.filter((x) => x.quoi.startsWith('UPDATE'))) assert.ok(j.visee?.source_ref?.startsWith('365:'), `${nom} : UPDATE d’une rangée qui n’est pas à nous`);
    assert.equal(JSON.stringify(db.lignes.filter((l) => l.source_ref == null)), avant, `${nom} : une rangée FotMob a changé`);
    const resume = { crees: b.crees, misAJour: b.misAJour, dejaConnues: b.dejaConnues, aNous: b.aNous.length, refus: b.refus.map((x) => x.motif), lignes: db.lignes.length };
    assert.deepEqual(resume, attendu, nom);
    return { b, db };
  };
  cas('rangée FotMob complète, même sens, même score', [fotmob()], [entree()], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });
  cas('rangée FotMob complète, score différent', [fotmob({ hg: 1 })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'], lignes: 1 });
  const sf = cas('rangée FotMob sans feuille, prolongation chez 365Scores', [fotmob({ meta: { rev: 6, noSheet: 1 } })], [entree({ reason: 'afterextra' })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'], lignes: 1 });
  assert.equal(sf.b.refus[0].variante, 'fin-inconnue');
  cas('sens inverse', [fotmob({ home: 'Padova', away: 'Vicenza', homeId: 'fotmob-9881', awayId: 'fotmob-9877' })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['sens-inverse'], lignes: 1 });
  cas('− 1 jour', [fotmob({ date: '2026-12-01' })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });
  cas('+ 1 jour', [fotmob({ date: '2026-12-03' })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });
  cas('+ 2 jours : pas une voisine', [fotmob({ date: '2026-12-04' })], [entree()], { crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [], lignes: 2 });
  cas('vieille rangée sans identifiant, par noms', [fotmob({ homeId: null, awayId: null })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });
  cas('collision de clé dans une autre compétition', [fotmob({ league: 'Coppa Italia' })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['collision-de-cle'], lignes: 1 });
  cas('jumeau de Vicenza (fotmob-145007) au magasin, sans la liste : collision', [fotmob({ homeId: 'fotmob-145007' })], [entree()], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['collision-de-cle'], lignes: 1 });
  cas('jumeau de Vicenza, avec la liste de l’appelant : déjà connue', [fotmob({ homeId: 'fotmob-145007' })], [entree({}, { idsDomicile: ['fotmob-9877', 'fotmob-145007'] })], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });
  cas('avant DEBUT_365', [], [entree({ date: '2026-11-29' })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['avant-debut-365'], lignes: 0 });
  const hors = entree(); hors.verdict = 'en-attente'; hors.rangee.controle = 'en-attente'; hors.rangee.meta.controle = 'en-attente';
  cas('verdict hors de la liste', [], [hors], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['verdict-interdit'], lignes: 0 });
  cas('divergent sans rangée à nous', [], [entree({ verdict: 'divergent' })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['verdict-interdit'], lignes: 0 });
  cas('corrige sur une rangée FotMob : refusé', [fotmob()], [entree({ verdict: 'corrige', hg: 3 })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['desaccord-magasin'], lignes: 1 });

  // Création, puis la reprise (aNous), le contrôle après coup, la correction, l'autre jour.
  const neuve = cas('création', [fotmob({ home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' })], [entree({ verdict: 'non-controle' })], { crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [], lignes: 2 });
  const ecrite = neuve.db.lignes.find((l) => l.source_ref === '365:4736332');
  assert.deepEqual(ecrite.meta, JSON.stringify(rangee({ verdict: 'non-controle' }).meta));
  assert.equal(ecrite.fotmob_id, null);
  assert.equal(ecrite.events, null, 'fin normale : events NULL');
  const zero = cas('prolongation sans but (0-0, tirs au but)', [], [entree({ gameId: 11, hg: 0, ag: 0, reason: 'afterpenalties', events: [] })], { crees: 1, misAJour: 0, dejaConnues: 0, aNous: 0, refus: [], lignes: 1 });
  assert.equal(zero.db.lignes[0].events, '[]', 'gardé vide : 0-0 à la 90e pour butsA90');
  const base = [neuve.db.lignes.find((l) => l.source_ref === '365:4736332')];
  const reprise = cas('la reprise : même entrée, rendue dans aNous', base, [entree({ verdict: 'non-controle' })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 1, refus: [], lignes: 1 });
  assert.deepEqual(reprise.b.aNous[0], { source_ref: '365:4736332', match_key: ecrite.match_key, date: '2026-12-02', league: 'Serie B', home_name: 'Vicenza', away_name: 'Padova', home_goals: 2, away_goals: 1, reason: null, controle: 'non-controle', misAJour: false });
  const espn = cas('non-controle → espn', base, [entree()], { crees: 0, misAJour: 1, dejaConnues: 0, aNous: 1, refus: [], lignes: 1 });
  assert.equal(espn.b.aNous[0].controle, 'espn');
  assert.equal(JSON.parse(espn.db.lignes[0].meta).controle, 'espn');
  assert.equal(espn.db.lignes[0].updated_at, base[0].updated_at, 'contrôle seul : updated_at gardé');
  const corr = cas('corrige sur une rangée à nous', base, [entree({ verdict: 'corrige', hg: 3, reason: 'afterextra' })], { crees: 0, misAJour: 1, dejaConnues: 0, aNous: 1, refus: [], lignes: 1 });
  assert.deepEqual([corr.b.aNous[0].home_goals, corr.b.aNous[0].away_goals, corr.b.aNous[0].reason, corr.b.aNous[0].controle], [3, 1, 'afterextra', 'corrige']);
  cas('source_ref à une autre date', base, [entree({ date: '2026-12-03' })], { crees: 0, misAJour: 0, dejaConnues: 0, aNous: 0, refus: ['source-ref-autre-date'], lignes: 1 });
  cas('une voisine à nous, d’un autre gameId : déjà connue', base, [entree({ gameId: 4736333 })], { crees: 0, misAJour: 0, dejaConnues: 1, aNous: 0, refus: [], lignes: 1 });

  // Plusieurs entrées d'un coup : chacune compte une fois.
  const lot = cas('un lot', [fotmob()], [entree(), entree({ gameId: 5, home: 'Bari', away: 'Pisa', homeId: 'fotmob-1', awayId: 'fotmob-2' }), entree({ date: '2026-11-01' }), null],
    { crees: 1, misAJour: 0, dejaConnues: 1, aNous: 0, refus: ['avant-debut-365', 'verdict-interdit'], lignes: 2 });
  assert.equal(lot.b.refus[1].source_ref, null);

  // Une erreur de la base : ROLLBACK, puis l'erreur remonte (comme upsertMatches).
  const db = fausseBase([], { insertionLeve: true });
  assert.throws(() => ecrireRangees365([entree()], { database: db }), /disque plein/);
  assert.deepEqual(db.journal.map((j) => j.quoi), ['BEGIN IMMEDIATE', 'ROLLBACK']);

  // En lecture seule : voisinsAuMagasin et rangeesDeSource365 sur la fausse base (aucune écriture).
  const lect = fausseBase([fotmob({ date: '2026-12-01' }), fotmob({ date: '2026-12-02', home: 'Padova', away: 'Vicenza', homeId: 'fotmob-9881', awayId: 'fotmob-9877' }), { ...base[0] }]);
  const vs = voisinsAuMagasin({ league: 'Serie B', date: '2026-12-02', homeId: 'fotmob-9877', awayId: 'fotmob-9881', homeName: 'Vicenza', awayName: 'Padova', sourceRef: '365:4736332' }, { database: lect });
  assert.deepEqual(vs.map((x) => x.sens), ['meme', 'inverse'], 'sa propre rangée n’est pas une voisine');
  assert.equal(vs[0].meta.rev, 6, 'meta lue');
  assert.deepEqual(voisinsAuMagasin({ league: 'Serie B', date: '2026-12-02', homeId: 'fotmob-9877', awayId: 'fotmob-9881', homeName: 'Vicenza', awayName: 'Padova' }, { database: lect }).length, 3, 'sans référence, la rangée à nous est une voisine');
  assert.deepEqual(rangeesDeSource365({ database: lect }).map((x) => x.source_ref), ['365:4736332']);
  assert.deepEqual(rangeesDeSource365({ depuis: '2026-12-03', database: lect }), []);
  assert.equal(lect.journal.length, 0);
});
