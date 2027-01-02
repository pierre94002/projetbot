/**
 * Lot CQ-2 (contrôle quotidien, « Chiffres d’équipe impossibles », oui de Pierre le 01/01/2027 à 12 h 05) — l'outil D1,
 * scripts/sources365/tirs-vides-365.mjs : en lecture seule, sur une COPIE de la base.
 *   node --test test/tirsVides365.test.mjs        (depuis server/)
 *
 * La base des essais est NEUVE (jamais la vraie), écrite par le vrai magasin dans <piste>/essais-tmp/cq2-tirs-vides,
 * effacé à la fin ; aucun réseau. Elle porte un match de chaque état (vidé, à nettoyer, juste, sans total des tirs), une
 * rangée relue (2e tour : une relecture aux tirs impossibles ne laisse aucune trace), une rangée propre et une rangée
 * « vide » (jamais listées), et une rangée au meta illisible (comptée à part).
 * Le refus de la vraie base est vérifié AVANT la taille, le -wal, le -journal et l'ouverture, par chacun de ses chemins
 * (2e tour : un chemin réseau, le nom match-stats.db, un chemin réel réseau ou à ce nom, un lien physique) : en
 * processus, chaque appel au disque passe par des espions (aucun ne doit être appelé avant le refus), ou la « vraie
 * base » est une copie ; en ligne de commande, TOUJOURS sous une « maison » fabriquée (USERPROFILE), où la « vraie base »
 * n'est qu'une copie : ni la vraie base ni son identité (un stat) ne sont jamais lues. Puis ce que l'outil ne doit jamais
 * faire, relu dans son code (ni enfant, ni écoute de « exit », ni écriture, ni ouverture autre que la copie, ni import du
 * serveur autre que le module pur src/data/sources365/tirsAuMagasin365.js).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const SERVEUR = path.resolve(ICI, '..');
const CODE = path.resolve(SERVEUR, '..');
const DOSSIER = path.join(path.dirname(CODE), 'essais-tmp', 'cq2-tirs-vides');
const BAC = path.join(os.homedir(), 'CoteMaster', 'bac-a-sable');
const sousLeBac = (p) => path.resolve(p).toLowerCase().startsWith(`${path.resolve(BAC).toLowerCase()}${path.sep}`);
// LE REFUS DE DÉMARRER, avant tout import du magasin : sans lui, c'est peut-être la vraie base.
if (!sousLeBac(DOSSIER) || path.basename(path.dirname(DOSSIER)) !== 'essais-tmp' || /onedrive/i.test(DOSSIER)) {
  throw new Error(`CQ-2 (outil D1) refuse de démarrer : ${DOSSIER} n'est pas un dossier essais-tmp sous ${BAC}`);
}
const SENTINELLE = path.join(DOSSIER, 'jamais-ouverte.db');
process.env.MATCH_STATS_DB = SENTINELLE;
// La « maison » des essais : sa « vraie base » (une copie) est celle de l'outil en ligne de commande, et, en processus,
// celle de chaque appel qui n'a pas d'espions.
const MAISON = path.join(DOSSIER, 'maison');
const FAUSSE_VRAIE = path.join(MAISON, 'CoteMaster', 'match-stats.db');
const M = await import('../src/data/db/matchStatsDb.js');
const S = await import('../src/data/sources365/statistiques365.js');
const OUTIL = path.join(SERVEUR, 'scripts', 'sources365', 'tirs-vides-365.mjs');
const T = await import('../scripts/sources365/tirs-vides-365.mjs');

const T0 = Date.parse('2026-12-07T10:00:00.000Z');
const iso = (t) => new Date(t).toISOString();
const copie = (x) => JSON.parse(JSON.stringify(x));
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const MODELE = JSON.parse(fs.readFileSync(path.join(ICI, '..', 'data', 'fixtures', '365', 'statistiques', 'stats-4732631.json'), 'utf8'));
const DOMICILE = 308;

/** La vraie réponse 4732631 rendue pour `gameId` ; `fautive` : 7 tirs non cadrés au domicile (4 + 7 + 5 = 16 pour 15). */
function reponse(gameId, { fautive = false } = {}) {
  const r = copie(MODELE);
  r.games[0].id = gameId;
  if (fautive) r.statistics.find((s) => s.id === 5 && s.competitorId === DOMICILE).value = '7';
  return r;
}

function poser365(database, { gameId, date, home, away }) {
  const match_key = M.cleParLesNoms365(date, home, away);
  const rangee = {
    match_key, match_id: `stats-${match_key}`, date, league: 'Serie A', home_name: home, away_name: away, home_id: `fotmob-${gameId}1`, away_id: `fotmob-${gameId}2`,
    fotmob_id: null, home_goals: 1, away_goals: 0, updated_at: '2026-12-06T10:00:00.000Z', events: null, lineups: null, shotmap: null,
    meta: { rev365: 1, kickoff: `${date}T19:30:00.000Z`, leagueKey: 'ITA|Serie A', round: '14', reason: null, noSheet: true, controle: 'espn', source: '365scores' },
    sources: [`https://webws.365scores.com/web/game/?gameId=${gameId}`], source_ref: `365:${gameId}`, controle: 'espn'
  };
  const b = M.ecrireRangees365([{ verdict: 'espn', rangee }], { database });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
  return { match_key, source_ref: `365:${gameId}`, gameId };
}
/** Une écriture par le vrai écrivain : la marque comme la fabrique l'étape (`avant` = la marque déjà posée), `colonnes` = celles de la traduction. */
function ecrire(database, r, { etat = 'ecrit', motif = null, revision = S.REVISION_365, colonnes = null, le = iso(T0), avant = null }) {
  const marque = S.marqueStatistiques365({ etat, motif, avant, le, gameId: r.gameId, revision });
  const b = M.completerStatistiques365([{ source_ref: r.source_ref, match_key: r.match_key, gameId: r.gameId, revision, marque, ...(colonnes ? { colonnes } : {}) }], { database, maintenant: le });
  assert.equal(b.refus.length, 0, JSON.stringify(b.refus));
}
const traduire = (gameId, o = {}) => S.traduireStatistiques365(reponse(gameId, o), { gameId, revision: o.revision ?? S.REVISION_365 });
const marqueDe = (database, r) => JSON.parse(database.prepare('SELECT meta FROM matches WHERE source_ref = ?').get(r.source_ref).meta).stats365;
/** Le motif posé À LA MAIN sur une marque déjà écrite (comme la trace d'un nettoyage). */
const tracer = (database, r) => database.prepare("UPDATE matches SET meta = json_set(meta, '$.stats365.motif', ?) WHERE source_ref = ?").run(T.MOTIF, r.source_ref);

const RANGEES = {
  juste: { gameId: 4736332, date: '2026-12-01', home: 'Lecce', away: 'Torino' },
  aNettoyer: { gameId: 4736333, date: '2026-12-02', home: 'Genoa', away: 'Cagliari' },
  videe: { gameId: 4732631, date: '2026-12-03', home: 'Venezia', away: 'Udinese' },
  propre: { gameId: 4736334, date: '2026-12-04', home: 'Sassuolo', away: 'Como' },
  relue: { gameId: 4736338, date: '2026-12-04', home: 'Empoli', away: 'Monza' },
  sansTotal: { gameId: 4736335, date: '2026-12-05', home: 'Parma', away: 'Pisa' },
  sansStatistiques: { gameId: 4736336, date: '2026-12-06', home: 'Verona', away: 'Cremonese' },
  illisible: { gameId: 4736337, date: '2026-12-06', home: 'Bologna', away: 'Roma' }
};
const LIGNES = [
  '365Scores — Lecce – Torino du 01/12 (365:4736332) : tirs impossibles publiés par 365Scores ; le détail au magasin fait son total, rien à nettoyer.',
  '365Scores — Genoa – Cagliari du 02/12 (365:4736333) : tirs impossibles, détail encore écrit (faux chiffres à nettoyer), total gardé ; à reprendre si 365Scores corrige.',
  '365Scores — Venezia – Udinese du 03/12 (365:4732631) : tirs impossibles, détail laissé vide, total gardé ; à reprendre si 365Scores corrige.',
  '365Scores — Parma – Pisa du 05/12 (365:4736335) : tirs impossibles, aucun total des tirs au magasin ; à reprendre si 365Scores corrige.',
  'Σ 4 match(s) « tirs-impossibles » : 1 vidé(s), 1 à nettoyer, 1 juste(s), 1 sans total des tirs ; 1 rangée(s) au meta illisible, non lue(s).'
];

let BASE;
const cles = {};
before(() => {
  fs.rmSync(DOSSIER, { recursive: true, force: true });
  fs.mkdirSync(DOSSIER, { recursive: true });
  BASE = path.join(DOSSIER, 'copie-essai.db');
  const db = M.openDb({ file: BASE });
  const r = Object.fromEntries(Object.entries(RANGEES).map(([k, v]) => [k, poser365(db, v)]));
  for (const [k, v] of Object.entries(r)) cles[k] = v.match_key;
  // Juste : des chiffres justes écrits, puis le motif posé À LA MAIN (sur une mauvaise clé au nettoyage, par exemple) :
  // D1 la liste « juste » (le contrôle quotidien n'en fait aucune ligne).
  const j = traduire(r.juste.gameId);
  assert.equal(j.motif, null);
  ecrire(db, r.juste, { colonnes: { home: j.home, away: j.away } });
  tracer(db, r.juste);
  // À nettoyer : des chiffres faux écrits AVANT le lot CQ-2 (sans la garde, révision 1 ; étude § 1.7), puis le motif posé
  // à la main (la trace du nettoyage, avant que le détail faux ne soit vidé).
  const n1 = traduire(r.aNettoyer.gameId, { revision: 1 });
  ecrire(db, r.aNettoyer, { revision: 1, colonnes: { home: { ...n1.home, shots_off_goal: 7 }, away: n1.away } });
  tracer(db, r.aNettoyer);
  // Vidée : la première écriture, par la garde (le motif posé par l'appli).
  const v = traduire(r.videe.gameId, { fautive: true });
  ecrire(db, r.videe, { motif: v.motif, colonnes: { home: v.home, away: v.away } });
  // Propre (jamais listée) : la même réponse, juste.
  const p = traduire(r.propre.gameId);
  assert.equal(p.motif, null);
  ecrire(db, r.propre, { motif: p.motif, colonnes: { home: p.home, away: p.away } });
  // Relue (jamais listée, 2e tour) : des chiffres justes de la révision 1, puis une relecture (révision 2) qui reçoit des
  // tirs impossibles, la marque d'avant relue dans la base (comme etapes365.js) : rien n'est vidé, aucune trace.
  const l1 = traduire(r.relue.gameId, { revision: 1 });
  ecrire(db, r.relue, { revision: 1, colonnes: { home: l1.home, away: l1.away } });
  const l2 = traduire(r.relue.gameId, { fautive: true });
  assert.equal(l2.motif, 'tirs-impossibles');
  ecrire(db, r.relue, { motif: l2.motif, avant: marqueDe(db, r.relue), colonnes: { home: l2.home, away: l2.away } });
  assert.deepEqual([marqueDe(db, r.relue).etat, marqueDe(db, r.relue).motif], ['ecrit', null], 'une relecture ne laisse aucune trace');
  // Sans total des tirs : une marque tracée posée à la main (comme le nettoyage du coordinateur), aucun chiffre.
  const marque = { etat: 'ecrit', motif: 'tirs-impossibles', essais: 1, le: iso(T0), gameId: r.sansTotal.gameId, revision: S.REVISION_365 };
  db.prepare("UPDATE matches SET meta = json_set(meta, '$.stats365', json(?)) WHERE source_ref = ?").run(JSON.stringify(marque), r.sansTotal.source_ref);
  // « vide » sans-statistiques (jamais listée) ; enfin une rangée au meta illisible (comptée, jamais lue).
  ecrire(db, r.sansStatistiques, { etat: 'vide', motif: 'sans-statistiques' });
  db.prepare("UPDATE matches SET meta = '{pas du json' WHERE source_ref = ?").run(r.illisible.source_ref);
  M.closeDb(BASE);
  for (const s of ['-wal', '-journal']) assert.ok(!fs.existsSync(`${BASE}${s}`) || fs.statSync(`${BASE}${s}`).size === 0, `${s} vidé à la fermeture`);
  for (const s of ['-wal', '-shm']) fs.rmSync(`${BASE}${s}`, { force: true });
  fs.mkdirSync(path.dirname(FAUSSE_VRAIE), { recursive: true });
  fs.copyFileSync(BASE, FAUSSE_VRAIE);
});
after(() => {
  M.closeDb();
  fs.rmSync(DOSSIER, { recursive: true, force: true });
});

// En ligne de commande, TOUJOURS sous la maison fabriquée : la « vraie base » de l'outil y est une copie (jamais la vraie,
// jamais son identité).
const env = (o = {}) => {
  const e = { ...process.env, MATCH_STATS_DB: SENTINELLE, USERPROFILE: MAISON, HOME: MAISON, ...o };
  delete e.NODE_TEST_CONTEXT;
  return e;
};
const lancer = (args, o = {}) => spawnSync(process.execPath, [OUTIL, ...args], { cwd: SERVEUR, encoding: 'utf8', timeout: 60_000, env: env(o) });
const lignesDe = (texte) => String(texte ?? '').split('\n').map((l) => l.replace(/\s+$/, '')).filter(Boolean);
/** En processus : la « vraie base » est la copie de la maison, sauf si l'essai en donne une ; la vraie, seulement avec les quatre espions. */
async function enProcessus(argv, o = {}) {
  if (o.vraieBase !== undefined && T.memeChemin(o.vraieBase, T.VRAIE_BASE) && !(o.taille && o.reel && o.identite && o.ouvrir)) {
    throw new Error('essai : la vraie base seulement avec les quatre espions (aucun appel au disque ne doit l’atteindre)');
  }
  const lignes = [];
  const erreurs = [];
  const r = await T.listerTirsVides365({ argv, vraieBase: FAUSSE_VRAIE, journal: (l) => lignes.push(l), erreur: (l) => erreurs.push(l), ...o });
  return { ...r, sortie: lignes, erreurs };
}
/** Les quatre appels au disque de l'outil, remplacés : chacun noté ; `ouvrir` lève toujours (rien n'est jamais ouvert). */
function espions({ reel = (p) => path.resolve(p), identite = (p) => `id:${path.resolve(String(p)).toLowerCase()}` } = {}) {
  const appels = [];
  return {
    appels,
    taille: (p) => {
      appels.push(['taille', p]);
      return /\.db$/i.test(String(p)) ? 4096 : null;
    },
    reel: (p) => {
      appels.push(['reel', p]);
      return reel(p);
    },
    identite: (p) => {
      appels.push(['identite', p]);
      return identite(p);
    },
    ouvrir: async (p) => {
      appels.push(['ouvrir', p]);
      throw new Error('essai : l’outil ne devait rien ouvrir');
    }
  };
}

test('D1 sur la copie : un match par état, dans l’ordre des dates, les lignes exactes ; ni la rangée propre, ni la « vide », ni celle au meta illisible (comptée à part)', async () => {
  const avant = sha256(BASE);
  const r = await enProcessus([BASE]);
  assert.deepEqual([r.code, r.refus, r.erreurs], [0, null, []]);
  assert.deepEqual(r.sortie, LIGNES);
  assert.deepEqual(r.lignes, LIGNES);
  assert.deepEqual(r.matchs, [
    { match_key: cles.juste, etat: 'juste' },
    { match_key: cles.aNettoyer, etat: 'a-nettoyer' },
    { match_key: cles.videe, etat: 'vide' },
    { match_key: cles.sansTotal, etat: 'sans-total' }
  ]);
  assert.ok(!r.matchs.some((m) => m.match_key === cles.relue), 'la rangée relue n’a aucune trace : jamais listée');
  assert.equal(sha256(BASE), avant, 'la copie n’a pas changé d’un octet');
  for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(`${BASE}${s}`), false, `aucun ${s} posé à côté de la copie`);
});

test('D1 en ligne de commande : les mêmes lignes sur la sortie, code 0, rien sur les erreurs, la copie inchangée', () => {
  const avant = sha256(BASE);
  const r = lancer([BASE]);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(lignesDe(r.stdout), LIGNES);
  assert.equal(String(r.stderr).trim(), '');
  assert.equal(sha256(BASE), avant);
  for (const s of ['-wal', '-shm', '-journal']) assert.equal(fs.existsSync(`${BASE}${s}`), false, `aucun ${s} posé à côté de la copie`);
});

/** Le message d'un refus, mot pour mot. */
const refusMot = (refus, raison) => [`REFUS ${refus} — ${raison}. Rien n’est lu.`];

test('D1 refuse la vraie base AVANT tout appel au disque : le chemin de %USERPROFILE%\\CoteMaster\\match-stats.db, quelle que soit son écriture', async () => {
  assert.ok(T.memeChemin(T.VRAIE_BASE, path.join(os.homedir(), 'CoteMaster', 'match-stats.db')));
  const sep = path.sep;
  const variantes = [
    T.VRAIE_BASE,
    T.VRAIE_BASE.toUpperCase(),
    T.VRAIE_BASE.split(sep).join('/'),
    `${os.homedir()}${sep}CoteMaster${sep}.${sep}match-stats.db`,
    `${os.homedir()}/CoteMaster/autre/../match-stats.db`,
    path.relative(process.cwd(), T.VRAIE_BASE)
  ];
  for (const v of variantes) {
    const e = espions();
    const r = await enProcessus([v], { vraieBase: T.VRAIE_BASE, ...e });
    assert.deepEqual([r.code, r.refus], [2, 'tirs-vides:vraie-base'], v);
    assert.deepEqual(e.appels, [], `${v} : aucun appel au disque avant le refus`);
    assert.deepEqual(r.sortie, []);
    assert.deepEqual(r.erreurs, refusMot('tirs-vides:vraie-base', `${path.resolve(v)} est la vraie base : seulement une copie`), v);
  }
  // Un lien (ou une jonction) qui mène à la vraie base : refusé par son chemin réel, avant la taille et l'ouverture.
  const lien = espions({ reel: () => T.VRAIE_BASE });
  const base = path.join(DOSSIER, 'lien.db');
  const r = await enProcessus([base], { vraieBase: T.VRAIE_BASE, ...lien });
  assert.deepEqual([r.code, r.refus], [2, 'tirs-vides:vraie-base']);
  assert.deepEqual(r.erreurs, refusMot('tirs-vides:vraie-base', `${base} mène à la vraie base : seulement une copie`));
  assert.deepEqual(lien.appels.map(([quoi]) => quoi), ['reel']);
  // Le témoin des espions : une copie ordinaire va jusqu'à l'ouverture (fabriquée, qui lève) — ils voient bien tout,
  // l'identité de la copie puis celle de la vraie base comprises (deux espions : aucun stat réel).
  const temoin = espions();
  const autre = path.join(DOSSIER, 'autre.db');
  const t = await enProcessus([autre], { vraieBase: T.VRAIE_BASE, ...temoin });
  assert.deepEqual([t.code, t.refus], [2, 'tirs-vides:base-illisible']);
  assert.deepEqual(temoin.appels.map(([quoi]) => quoi), ['reel', 'identite', 'identite', 'taille', 'taille', 'taille', 'ouvrir']);
  assert.deepEqual(temoin.appels.filter(([quoi]) => quoi === 'identite').map(([, p]) => p), [autre, T.VRAIE_BASE]);
});

test('D1 refuse un chemin réseau donné (\\\\localhost\\C$\\…, //serveur/…) AVANT tout appel au disque, même s’il ne porte pas le nom de la vraie base', async () => {
  const lecteur = (p) => p.replace(/^([A-Za-z]):/, (_, l) => `${l}$`);
  for (const v of [`\\\\localhost\\${lecteur(T.VRAIE_BASE)}`, '\\\\localhost\\C$\\Temp\\copie-essai.db', '//serveur/partage/copie-essai.db', '\\\\?\\C:\\Temp\\copie-essai.db']) {
    const e = espions();
    const r = await enProcessus([v], { vraieBase: T.VRAIE_BASE, ...e });
    assert.deepEqual([r.code, r.refus, r.sortie], [2, 'tirs-vides:chemin', []], v);
    assert.deepEqual(e.appels, [], `${v} : aucun appel au disque avant le refus`);
    assert.deepEqual(r.erreurs, refusMot('tirs-vides:chemin', `${v} est un chemin réseau : seulement une copie sur ce PC`), v);
  }
  assert.equal(T.estReseau(`\\\\localhost\\${lecteur(T.VRAIE_BASE)}`), true);
  assert.equal(T.estReseau(T.VRAIE_BASE), false);
  assert.equal(T.estReseau('\\Temp\\copie-essai.db'), false, 'une seule barre : la racine du lecteur, pas le réseau');
  assert.equal(T.estReseau('/Temp/copie-essai.db'), false);
});

test('D1 refuse un fichier nommé match-stats.db où qu’il soit (majuscules comprises), AVANT tout appel au disque ; une copie porte un autre nom', async () => {
  for (const nom of ['MATCH-STATS.DB', 'Match-Stats.db', 'match-stats.db']) {
    const v = path.join(DOSSIER, 'ailleurs', nom);
    const e = espions();
    const r = await enProcessus([v], { vraieBase: T.VRAIE_BASE, ...e });
    assert.deepEqual([r.code, r.refus, r.sortie], [2, 'tirs-vides:vraie-base', []], v);
    assert.deepEqual(e.appels, [], `${v} : aucun appel au disque avant le refus (par le chemin donné, pas par le chemin réel)`);
    assert.deepEqual(r.erreurs, refusMot('tirs-vides:vraie-base', `${v} porte le nom de la vraie base : une copie porte un autre nom`), v);
  }
  assert.equal(T.porteLeNomDeLaVraieBase('copie-match-stats.db'), false);
  assert.equal(T.porteLeNomDeLaVraieBase('match-stats.db.copie'), false);
  // L'usage le dit.
  const sans = await enProcessus([]);
  assert.match(sans.erreurs.join('\n'), /ne s’appelle jamais match-stats\.db \(par exemple copie-match-stats\.db\)/);
});

test('D1 refuse par le chemin RÉEL (lien ou jonction suivis) : un chemin réseau, le nom match-stats.db — après le seul appel « reel », avant la taille et l’ouverture', async () => {
  const base = path.join(DOSSIER, 'lien-ordinaire.db');
  for (const [reelle, refus, raison] of [
    ['\\\\serveur\\partage\\copie-essai.db', 'tirs-vides:chemin', '\\\\serveur\\partage\\copie-essai.db est un chemin réseau : seulement une copie sur ce PC'],
    [path.join(DOSSIER, 'ailleurs', 'Match-Stats.db'), 'tirs-vides:vraie-base', `${path.join(DOSSIER, 'ailleurs', 'Match-Stats.db')} porte le nom de la vraie base : une copie porte un autre nom`]
  ]) {
    const e = espions({ reel: () => reelle });
    const r = await enProcessus([base], { vraieBase: T.VRAIE_BASE, ...e });
    assert.deepEqual([r.code, r.refus, r.sortie], [2, refus, []], reelle);
    assert.deepEqual(e.appels.map(([quoi]) => quoi), ['reel'], reelle);
    assert.deepEqual(r.erreurs, refusMot(refus, raison), reelle);
  }
});

test('D1 refuse la vraie base sous un autre nom (lien physique : même volume, même numéro de fichier) — par deux espions, puis par un vrai lien physique entre deux copies', async () => {
  // 1. Par les espions : la même identité, refusée avant la taille et l'ouverture.
  const base = path.join(DOSSIER, 'lien-physique.db');
  const meme = espions({ identite: () => '7:42' });
  const r = await enProcessus([base], { vraieBase: T.VRAIE_BASE, ...meme });
  assert.deepEqual([r.code, r.refus, r.sortie], [2, 'tirs-vides:vraie-base', []]);
  assert.deepEqual(meme.appels.map(([quoi]) => quoi), ['reel', 'identite', 'identite']);
  assert.deepEqual(r.erreurs, refusMot('tirs-vides:vraie-base', `${base} est la vraie base sous un autre nom : seulement une copie`));
  // Une identité illisible (null) ne se compare pas : ni refus, ni stat de la vraie base.
  const nulle = espions({ identite: () => null });
  const n = await enProcessus([base], { vraieBase: T.VRAIE_BASE, ...nulle });
  assert.deepEqual([n.code, n.refus], [2, 'tirs-vides:base-illisible']);
  assert.deepEqual(nulle.appels.map(([quoi]) => quoi), ['reel', 'identite', 'taille', 'taille', 'taille', 'ouvrir']);
  // 2. Pour de vrai, entre deux fichiers des essais (jamais la vraie base) : l'identité par défaut (un stat bigint).
  const vraieFausse = path.join(DOSSIER, 'vraie-fausse.db');
  fs.copyFileSync(BASE, vraieFausse);
  const lienPhysique = path.join(DOSSIER, 'lien-physique-reel.db');
  fs.linkSync(vraieFausse, lienPhysique);
  const l = await enProcessus([lienPhysique], { vraieBase: vraieFausse });
  assert.deepEqual([l.code, l.refus, l.sortie], [2, 'tirs-vides:vraie-base', []]);
  assert.deepEqual(l.erreurs, refusMot('tirs-vides:vraie-base', `${lienPhysique} est la vraie base sous un autre nom : seulement une copie`));
  // Le témoin : une copie ordinaire de la même « vraie base » a une autre identité, elle est lue.
  const copieSimple = path.join(DOSSIER, 'copie-simple.db');
  fs.copyFileSync(vraieFausse, copieSimple);
  const c = await enProcessus([copieSimple], { vraieBase: vraieFausse });
  assert.deepEqual([c.code, c.refus, c.erreurs], [0, null, []]);
  assert.deepEqual(c.sortie, LIGNES);
});

test('D1 en ligne de commande sous une « maison » fabriquée : sa « vraie base » (une copie) est refusée par son chemin, code 2, rien de listé ; une autre copie y est lue', () => {
  const r = lancer([FAUSSE_VRAIE]);
  assert.equal(r.status, 2, r.stdout);
  assert.equal(String(r.stdout).trim(), '', 'rien de listé');
  assert.equal(String(r.stderr).trim(), refusMot('tirs-vides:vraie-base', `${FAUSSE_VRAIE} est la vraie base : seulement une copie`)[0], 'refusée par son chemin : la « vraie base » de l’outil est bien celle de la maison');
  const autre = path.join(MAISON, 'copie.db');
  fs.copyFileSync(BASE, autre);
  const t = lancer([autre]);
  assert.equal(t.status, 0, t.stderr);
  assert.deepEqual(lignesDe(t.stdout), LIGNES, 'sous la même maison, une copie est lue (le refus ne vient que du chemin)');
});

test('D1 refuse le reste sans rien lister : aucun chemin, deux chemins, une option, une copie absente, un -wal ou un -journal non vide, un fichier qui n’est pas une base', async () => {
  for (const [argv, refus] of [[[], 'tirs-vides:chemin'], [[BASE, BASE], 'tirs-vides:chemin'], [['--ecrire', BASE], 'tirs-vides:option-inconnue'], [[path.join(DOSSIER, 'absente.db')], 'tirs-vides:base-absente']]) {
    const r = await enProcessus(argv);
    assert.deepEqual([r.code, r.refus, r.sortie], [2, refus, []], JSON.stringify(argv));
  }
  for (const s of ['-wal', '-journal']) {
    const c = path.join(DOSSIER, `avec${s}.db`);
    fs.copyFileSync(BASE, c);
    fs.writeFileSync(`${c}${s}`, 'x');
    const r = await enProcessus([c]);
    assert.deepEqual([r.code, r.refus, r.sortie], [2, `tirs-vides:${s.slice(1)}-present`, []]);
  }
  const faux = path.join(DOSSIER, 'pas-une-base.db');
  fs.writeFileSync(faux, 'ceci n’est pas une base SQLite, seulement du texte pour l’essai\n'.repeat(80));
  const r = await enProcessus([faux]);
  assert.deepEqual([r.code, r.refus, r.sortie], [2, 'tirs-vides:base-illisible', []]);
  assert.match(r.erreurs[0], /^REFUS tirs-vides:base-illisible — .* Rien n’est listé\.$/s, 'une copie illisible a été ouverte et lue : rien n’est listé');
  const l = lancer([]);
  assert.equal(l.status, 2);
  assert.match(l.stderr, /REFUS tirs-vides:chemin/);
});

test('les règles de D1, pures : celles du contrôle (un terme NULL ne se juge pas), l’état au magasin, la ligne', () => {
  const camp = (x) => ({ total_shots: 15, shots_on_goal: 4, shots_off_goal: 6, blocked_shots: 5, shots_insidebox: 10, shots_outsidebox: 5, ...x });
  assert.equal(T.campFaux(camp()), false);
  assert.equal(T.campFaux(camp({ shots_on_goal: 16, shots_off_goal: null, blocked_shots: null })), true, 'cadrés > tirs');
  assert.equal(T.campFaux(camp({ shots_off_goal: 7 })), true, '4 + 7 + 5 ≠ 15');
  assert.equal(T.campFaux(camp({ shots_off_goal: 7, blocked_shots: null })), false, 'un terme NULL : la somme ne se juge pas');
  assert.equal(T.campFaux(camp({ shots_insidebox: 11 })), true, '11 + 5 ≠ 15');
  assert.equal(T.campFaux(camp({ shots_insidebox: 0, shots_outsidebox: 0 })), false, '0 + 0 ne se juge pas');
  assert.equal(T.campFaux(camp({ total_shots: null, shots_on_goal: 30 })), false, 'sans total, rien ne se juge');
  assert.equal(T.etatAuMagasin([]), 'sans-total');
  assert.equal(T.etatAuMagasin([camp({ shots_off_goal: 7 }), camp()]), 'a-nettoyer');
  assert.equal(T.etatAuMagasin([camp({ shots_on_goal: null, shots_off_goal: null, blocked_shots: null }), camp()]), 'vide');
  assert.equal(T.etatAuMagasin([camp(), camp()]), 'juste');
  const r = { home_name: 'Dom', away_name: 'Ext', date: '2026-12-03', source_ref: '365:4732631', game_id: 4732631 };
  assert.equal(T.ligneDuMatch(r, 'vide'), '365Scores — Dom – Ext du 03/12 (365:4732631) : tirs impossibles, détail laissé vide, total gardé ; à reprendre si 365Scores corrige.');
  assert.equal(T.ligneDuMatch({ ...r, source_ref: null }, 'vide'), '365Scores — Dom – Ext du 03/12 (365:4732631) : tirs impossibles, détail laissé vide, total gardé ; à reprendre si 365Scores corrige.', 'sans source_ref : l’identifiant de la marque');
  assert.equal(T.ligneDuMatch(r, 'juste'), '365Scores — Dom – Ext du 03/12 (365:4732631) : tirs impossibles publiés par 365Scores ; le détail au magasin fait son total, rien à nettoyer.');
  assert.equal(T.ligneDuMatch(r, 'sans-total'), '365Scores — Dom – Ext du 03/12 (365:4732631) : tirs impossibles, aucun total des tirs au magasin ; à reprendre si 365Scores corrige.');
  assert.equal(T.MOTIF, 'tirs-impossibles');
  assert.ok(S.MOTIFS_STATISTIQUES_365.includes(T.MOTIF));
});

/** Le code sans ses commentaires (blocs et lignes entières), comme calculsAPartFin.test.mjs. */
const sansCommentaires = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n');
const ECOUTE = /([A-Za-z_$][\w$]*)\s*\??\.\s*(on|once|addListener|prependListener|prependOnceListener)\(\s*(['"`])(exit|close)\3/g;

test('ce que D1 ne fait jamais, relu dans son code : ni enfant, ni écoute de « exit » ou de « close », ni écriture, ni réseau, ni import du serveur autre que le module pur', () => {
  const code = sansCommentaires(fs.readFileSync(OUTIL, 'utf8'));
  assert.doesNotMatch(code, /\bfork\(/);
  assert.doesNotMatch(code, /\bnew Worker\(|child_process|\bspawn|\bexec(File)?(Sync)?\(/);
  assert.deepEqual([...code.matchAll(ECOUTE)].map((m) => m[0]), []);
  assert.doesNotMatch(code, /process\.exit\(/, 'process.exitCode, jamais process.exit()');
  assert.deepEqual([...code.matchAll(/^import\s[^;]*?from\s+'([^']+)';/gm)].map((m) => m[1]), ['node:fs', 'node:os', 'node:path', 'node:url', '../../src/data/sources365/tirsAuMagasin365.js']);
  assert.doesNotMatch(code, /\bopenSync\b|\bopen\(|readFileSync|createReadStream/, 'aucune ouverture de fichier : l’identité est un stat');
  assert.match(code, /fs\.statSync\(p, \{ bigint: true \}\)/);
  assert.deepEqual([...code.matchAll(/\bimport\(\s*'([^']+)'\s*\)/g)].map((m) => m[1]), ['node:sqlite']);
  assert.doesNotMatch(code, /matchStatsDb|communs|scores365Odds|fotMobProvider/);
  assert.doesNotMatch(code, /\b(writeFile|writeFileSync|appendFile|appendFileSync|createWriteStream|rmSync|unlinkSync|renameSync|copyFileSync|mkdirSync|fetch)\b|https?:\/\//);
  assert.doesNotMatch(code, /\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA|ATTACH|VACUUM)\b/);
  assert.match(code, /readOnly: true/);
  assert.match(code, /\?immutable=1/);
});

test('aucune ouverture de base « par défaut » pendant ces essais', () => {
  assert.equal(fs.existsSync(SENTINELLE), false, SENTINELLE);
});
