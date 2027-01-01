/**
 * Exécuté DANS une copie de travail (cf. isolement.mjs), jamais directement :
 *   node --import garde.mjs script-controle-quotidien.mjs <serveur de la copie> <phase>
 *
 * Étape 14 — le contrôle quotidien des données, la santé des sources, le badge
 * « à vérifier ». Base = la copie de la base d'essai, réseau coupé, heure
 * figée au 05/10/2026 12 h UTC (fenêtre du contrôle : 05/09 → 05/10/2026).
 * Tout ce qui est examiné est PLANTÉ dans la copie (SQL direct, fichiers de
 * data/runtime) ; la base d'essai n'est jamais touchée. Sortie : une ligne JSON.
 *
 * Lancé dans un BAC SIMULÉ (aides/bacSimule.mjs, `executerDansLeBac`), où que
 * le test tourne : le code s'y reconnaît dans le bac — clés vidées, sources
 * « coupées par le bac », actualisation coupée — comme dans le vrai bac, où
 * ces essais ont été écrits. Les scénarios d'un serveur « réel » (clés
 * présentes) passent CONFIG_REELLE, jamais un emplacement. Le script refuse de
 * tourner s'il ne se reconnaît pas dans le bac.
 *
 * Phases :
 *   scores     la liste des écarts de l'étape 13 et l'historique football-data PLANTÉS : un écart non expliqué,
 *              quatre expliqués (prolongation, tirs au but, résultat attribué, prolongation lue dans le déroulé) ;
 *              une heure plus tard (toujours rouge), 26 h plus tard (rouges « connus », orange), puis corrigé
 *   faux-score la veille (anomalies de la base d'essai trouvées, puis « connues » : feu orange), puis un FAUX SCORE
 *              introduit dans le magasin (Leeds – Newcastle 4-1 → 4-3) : le feu passe au rouge
 *   argentine  les cartons jaunes de la Premier League mis à 0 des deux côtés, le déroulé en compte : le cas argentin
 *   reperes    des repères PLANTÉS (étape 15) : une saison à +6,7 écarts normaux de buts, un match à 35 corners
 *   sources    l'état de chaque source lu dans des notes PLANTÉES, avec un faux fetch qui compte (jamais appelé)
 *   fotmob     les réponses FotMob notées au passage (faux FotMob) : forme attendue, forme inattendue, accès refusé
 *   fotmob-relu  un autre processus relit le suivi enregistré (redémarrage)
 *   apifootball  le compteur noté à chaque vrai appel, jamais la clé ; un appel sans clé n'est pas un appel
 *   badge      « à vérifier » sur le journal des pronostics (route), les lignes des Opportunités, un match par ses noms
 *   joueurs    un écart de BUTEURS (façon Celtic – Ferencváros) et de GARDIENS planté dans la copie, puis un FAUX SCORE : le
 *              prochain match de leurs clubs, marché par marché (journal, Opportunités, analyse), et le compte de la carte
 *   duree      la passe sur la base d'essai : durée, main rendue au serveur
 *   etape      l'étape « controleQuotidien » telle que la passe la lance (verrou, rapport d'omissions, fichiers)
 *   route      GET /api/health/checks, /sources, PUT /jeton-claude, GET /api/refresh — base intacte
 *   ecran      les réponses du vrai serveur pour le rendu des cartes (jamais, prêt, sources)
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import { Socket } from 'node:net';
import { pathToFileURL } from 'node:url';

const [serveur, phase] = process.argv.slice(2);
const imp = (rel) => import(pathToFileURL(path.join(serveur, 'src', rel)).href);
const BASE = process.env.MATCH_STATS_DB;
const RUNTIME = path.join(serveur, 'data', 'runtime');
const MAINTENANT = Date.parse('2026-10-05T12:00:00.000Z');
const HEURE = 3_600_000;

// Le bac doit être SIMULÉ (aides/bacSimule.mjs) : sans lui, « les sources coupées par le bac » ne seraient vraies que dans le vrai bac.
const { modeBacASable } = await imp('config/bacASable.js');
if (!modeBacASable()) throw new Error("Ce script suppose le bac à sable : le lancer par aides/bacSimule.mjs (preparerCopieDeBac, executerDansLeBac), pas par executer.");

const { openDb, closeDb, resolveDbPath } = await imp('data/db/matchStatsDb.js');
if (path.resolve(resolveDbPath()).toLowerCase() !== path.resolve(BASE).toLowerCase()) throw new Error('Base inattendue');
const D = await imp('data/db/dailyChecks.js');

const empreinte = () => crypto.createHash('sha1').update(fs.readFileSync(BASE)).digest('hex');
const ecrireRuntime = (nom, contenu) => {
  fs.mkdirSync(path.dirname(path.join(RUNTIME, nom)), { recursive: true });
  fs.writeFileSync(path.join(RUNTIME, nom), typeof contenu === 'string' ? contenu : JSON.stringify(contenu, null, 1));
};
const lireRuntime = (nom) => (fs.existsSync(path.join(RUNTIME, nom)) ? JSON.parse(fs.readFileSync(path.join(RUNTIME, nom), 'utf8')) : null);
const etatRuntime = () => (fs.existsSync(RUNTIME) ? Object.fromEntries(fs.readdirSync(RUNTIME).sort().map((f) => [f, fs.statSync(path.join(RUNTIME, f)).mtimeMs])) : {});
/** Combien de lignes cette connexion a écrites depuis son ouverture. */
const ecrituresDe = (db) => db.prepare('SELECT total_changes() AS n').get().n;

/** La configuration d'un serveur « réel » (clés présentes) : dans le bac, les clés sont vidées. */
const CONFIG_REELLE = { actualisation: true, intervalleMinutes: 180, cotesGratuites: true, cleOddsApi: true, cleApiFootball: true, jetonClaude: true, bac: false };

async function requeteExpress(app, methode, url, corps = undefined) {
  return new Promise((resolve, reject) => {
    const req = new http.IncomingMessage(new Socket());
    req.method = methode;
    req.url = url;
    req.headers = { host: 'essai', ...(corps !== undefined ? { 'content-type': 'application/json' } : {}) };
    if (corps !== undefined) {
      const texte = JSON.stringify(corps);
      req.headers['content-length'] = String(Buffer.byteLength(texte));
      req.push(texte);
    }
    req.push(null);
    const res = new http.ServerResponse(req);
    const morceaux = [];
    res.write = (c) => {
      morceaux.push(Buffer.from(c));
      return true;
    };
    res.end = (c) => {
      if (c) morceaux.push(Buffer.from(c));
      let r = null;
      try {
        r = JSON.parse(Buffer.concat(morceaux).toString('utf8'));
      } catch {
        // laissé à null
      }
      resolve({ code: res.statusCode, corps: r });
      return res;
    };
    app.handle(req, res, reject);
  });
}

// ------------------------------------------------------------------ plantations

const parCle = (db, cle) => db.prepare('SELECT match_key, date, league, home_name, away_name, home_id, away_id, home_goals, away_goals, meta, events FROM matches WHERE match_key = ?').get(cle);

/** Des clubs football-data et des lignes d'historique (table fd_history, étape 13), rattachées à leur rencontre du magasin. */
function planterFd(db, lignes) {
  const club = (nom) => {
    db.prepare("INSERT OR IGNORE INTO fd_teams (pays, nom) VALUES ('ENG', ?)").run(nom);
    return db.prepare("SELECT id FROM fd_teams WHERE pays = 'ENG' AND nom = ?").get(nom).id;
  };
  const ins = db.prepare('INSERT INTO fd_history (code, saison, date, date_fichier, dom, ext, match_key, lien, bd, be) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  for (const l of lignes) ins.run(l.code ?? 'E0', l.saison ?? '2026-27', l.date, l.date, club(l.dom), club(l.ext), l.matchKey, l.lien, l.bd, l.be);
  const fichier = db.prepare("INSERT OR REPLACE INTO fd_fichiers (fichier, code, saison, statut, lu_le, lignes, updated_at) VALUES (?, ?, ?, 'importe', '2026-10-04T10:00:00.000Z', ?, '2026-10-04T10:00:00.000Z')");
  for (const code of [...new Set(lignes.map((l) => l.code ?? 'E0'))]) fichier.run(`mmz4281/2627/${code}`, code, '2627', lignes.filter((l) => (l.code ?? 'E0') === code).length);
}

/** La liste des écarts que l'étape 13 garde (résumé de l'historique, odds_source_state 'fd-historique' / 'resume'). */
async function planterListeEtape13(db, ecarts) {
  const { writeSourceState } = await imp('data/db/oddsQuotesRepository.js');
  writeSourceState('fd-historique', 'resume', { detail: { calculeLe: '2026-10-04T10:00:00.000Z', totaux: { matchs: 1000, ecarts: ecarts.length }, ecarts: { total: ecarts.length, liste: ecarts } } }, { database: db });
}

const meta = (m) => JSON.parse(m.meta ?? '{}');
const majMatch = (db, cle, { home_goals, away_goals, meta: m, events } = {}) => {
  const avant = parCle(db, cle);
  db.prepare('UPDATE matches SET home_goals = ?, away_goals = ?, meta = ?, events = ? WHERE match_key = ?').run(
    home_goals ?? avant.home_goals,
    away_goals ?? avant.away_goals,
    m === undefined ? avant.meta : JSON.stringify(m),
    events === undefined ? avant.events : JSON.stringify(events),
    cle
  );
};
const buts = (liste) => liste.map(([side, minute], i) => ({ type: 'goal', minute, side, player: `Buteur ${i + 1}` }));

/**
 * Les écarts de score plantés : quatre EXPLIQUÉS et un NON EXPLIQUÉ, et des lignes football-data
 * « rattachées au même score » pour toutes les rencontres de la Premier League de la fenêtre.
 */
async function planterLesEcarts(db) {
  // Une rencontre de coupe de la fenêtre, sans motif ni lignes joueur : changer son score ne trouble pas l'audit des buteurs.
  const efl = db
    .prepare(
      `SELECT match_key FROM matches m WHERE league IN ('EFL Cup', 'Coppa Italia - Italy', 'US Open Cup') AND date >= '2026-09-05' AND json_extract(meta, '$.reason') IS NULL
       AND NOT EXISTS (SELECT 1 FROM players p WHERE p.match_key = m.match_key) ORDER BY date, match_key LIMIT 1`
    )
    .get().match_key;
  const cas = {
    tirsAuBut: '2026-09-15-peterborough-united-barnsley',
    prolongation: '2026-08-24-hallescher-fc-schalke-04',
    attribue: '2026-09-05-brentford-sunderland',
    deroule: efl,
    nonExplique: '2026-09-05-millwall-bolton'
  };
  // Résultat attribué : FotMob donne 3-0 (tapis vert), football-data le score du terrain (1-1).
  majMatch(db, cas.attribue, { home_goals: 3, away_goals: 0, meta: { ...meta(parCle(db, cas.attribue)), awarded: 1, reason: 'awarded_win' } });
  // Prolongation que FotMob ne dit pas : 2-1 avec un but à la 105e ; à 90 minutes, 1-1.
  majMatch(db, cas.deroule, { home_goals: 2, away_goals: 1, meta: { ...meta(parCle(db, cas.deroule)), reason: null }, events: buts([['home', 30], ['away', 60], ['home', 105]]) });
  // Non expliqué : FotMob 4-0, déroulé complet dans le temps réglementaire ; football-data 3-0.
  majMatch(db, cas.nonExplique, { home_goals: 4, away_goals: 0, events: buts([['home', 10], ['home', 20], ['home', 30], ['home', 40]]) });
  const fd = {
    tirsAuBut: [4, 3],
    prolongation: [2, 2],
    attribue: [1, 1],
    deroule: [1, 1],
    nonExplique: [3, 0]
  };
  const liste = [];
  for (const [quoi, cle] of Object.entries(cas)) {
    const m = parCle(db, cle);
    liste.push({ code: 'E0', league: m.league, saison: '2026-27', date: m.date, dom: `${m.home_name} (fd)`, ext: `${m.away_name} (fd)`, scoreFootballData: `${fd[quoi][0]}-${fd[quoi][1]}`, matchKey: cle });
  }
  await planterListeEtape13(db, liste);
  // L'historique de la fenêtre : la Premier League, rattachée au même score (lien = 1).
  const epl = db.prepare("SELECT match_key, date, home_name, away_name, home_goals, away_goals FROM matches WHERE league = 'EPL' AND date >= '2026-09-05' AND home_goals IS NOT NULL ORDER BY date, match_key").all();
  planterFd(
    db,
    epl.map((m) => ({ date: m.date, dom: m.home_name, ext: m.away_name, matchKey: m.match_key, lien: 1, bd: m.home_goals, be: m.away_goals }))
  );
  return { cas, fd, eplFenetre: epl.length };
}

/** Le cas argentin, en Premier League : jaunes publiés à 0 des deux côtés, rouges relevés, le déroulé compte deux jaunes. */
function planterJaunesAZero(db) {
  const cles = db
    .prepare("SELECT m.match_key FROM matches m WHERE m.league = 'EPL' AND m.date >= '2026-09-05' AND EXISTS (SELECT 1 FROM team_stats t WHERE t.match_key = m.match_key) ORDER BY m.date, m.match_key")
    .all()
    .map((r) => r.match_key);
  db.prepare(`UPDATE team_stats SET yellow_cards = 0 WHERE match_key IN (${cles.map(() => '?').join(',')})`).run(...cles);
  db.prepare("UPDATE team_stats SET red_cards = 1 WHERE side = 'home' AND match_key = ?").run(cles[0]);
  for (const cle of cles) {
    const m = parCle(db, cle);
    const ev = JSON.parse(m.events ?? '[]').filter((e) => !(e.type === 'card' && e.card === 'yellow'));
    ev.push({ type: 'card', minute: 20, side: 'home', player: 'Joueur A', card: 'yellow' }, { type: 'card', minute: 70, side: 'away', player: 'Joueur B', card: 'yellow' });
    db.prepare('UPDATE matches SET events = ? WHERE match_key = ?').run(JSON.stringify(ev), cle);
  }
  // Deux jaunes à 0 seulement en Serie A : sous le seuil (5 matchs et la moitié du championnat), jamais signalé.
  const italie = db.prepare("SELECT match_key FROM matches WHERE league = 'Serie A - Italy' AND date >= '2026-09-05' AND EXISTS (SELECT 1 FROM team_stats t WHERE t.match_key = matches.match_key) ORDER BY date, match_key LIMIT 2").all().map((r) => r.match_key);
  db.prepare(`UPDATE team_stats SET yellow_cards = 0 WHERE match_key IN (${italie.map(() => '?').join(',')})`).run(...italie);
  return { epl: cles.length, italie: italie.length };
}

/** Des repères (table league_benchmarks, étape 15) PLANTÉS : une Premier League 2026-27 à 4,2 buts par match, une Championship ordinaire. */
function planterReperes(db) {
  const ins = db.prepare(
    `INSERT OR REPLACE INTO league_benchmarks (league, saison, repere, debut, valeur, matchs, ecart, source, detail, calcule_le) VALUES (?, ?, ?, ?, ?, ?, ?, 'fotmob', ?, '2026-10-05T03:00:00.000Z')`
  );
  const saisons = ['2021-22', '2022-23', '2023-24', '2024-25', '2025-26'];
  const ligne = (league, saison, repere, valeur, matchs, ecart) => ins.run(league, saison, repere, Number(saison.slice(0, 4)), valeur, matchs, ecart, null);
  for (const s of saisons) {
    ligne('EPL', s, 'matchs', 380, 380, null);
    ligne('EPL', s, 'buts', 2.8, 380, 1.67);
    ligne('Championship', s, 'matchs', 552, 552, null);
    ligne('Championship', s, 'corners', 10.5, 552, 3.4);
    ligne('Serie A - Italy', s, 'matchs', 380, 380, null);
    ligne('Serie A - Italy', s, 'buts', 2.6, 380, 1.6);
  }
  ligne('EPL', '2026-27', 'matchs', 80, 80, null);
  ligne('EPL', '2026-27', 'buts', 4.2, 80, 1.9);
  ligne('Championship', '2026-27', 'matchs', 90, 90, null);
  ligne('Championship', '2026-27', 'corners', 10.6, 90, 3.3);
  // Très loin de l'attendu, mais sur 20 matchs seulement : pas assez pour dire « hors repères ».
  ligne('Serie A - Italy', '2026-27', 'matchs', 20, 20, null);
  ligne('Serie A - Italy', '2026-27', 'buts', 4.5, 20, 1.8);
  const general = db.prepare(
    `INSERT OR REPLACE INTO league_benchmarks (league, saison, repere, debut, valeur, matchs, ecart, source, detail, calcule_le) VALUES ('*', 'toutes', ?, NULL, ?, ?, ?, 'fotmob+football-data', ?, '2026-10-05T03:00:00.000Z')`
  );
  general.run('buts', 2.7, 10000, 1.65, JSON.stringify({ k: 500, variance: 2.75, tau2Saisons: 0.01, ligues: 3, parMatch: 2.75, tau2: 0.004 }));
  general.run('corners', 10.2, 10000, 3.4, JSON.stringify({ k: 400, variance: 11.5, tau2Saisons: 0.05, ligues: 3, parMatch: 11.5, tau2: 0.02 }));
  // Un match à 35 corners en Championship (20 + 15).
  const cle = '2026-09-05-portsmouth-cardiff';
  db.prepare("UPDATE team_stats SET corner_kicks = CASE side WHEN 'home' THEN 20 ELSE 15 END WHERE match_key = ?").run(cle);
  return { aberrant: cle };
}

/**
 * La base d'essai s'arrête au 21/09/2026 : vu du 05/10, le magasin n'a « rien reçu depuis » (raison générale de
 * « à vérifier »). Une rencontre de coupe reçue la veille (sans feuille, clubs d'essai) le remet à jour.
 */
function rafraichirLeMagasin(db) {
  db.prepare(
    `INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_goals, away_goals, updated_at, meta, home_id, away_id, fotmob_id)
     VALUES ('2026-10-04-essai-a-essai-b', 'essai', '2026-10-04', 'EFL Cup', 'Essai A', 'Essai B', 1, 0, '2026-10-05T10:00:00.000Z', '{"noSheet":1}', 'fotmob-990001', 'fotmob-990002', '990009')`
  ).run();
}

const sourcesDe = async (config = null) => {
  const { etatDesSources } = await imp('data/sourceHealth.js');
  return etatDesSources({ maintenant: MAINTENANT, config });
};
const resumer = (etat) => ({
  feu: etat.feu,
  compte: etat.compte,
  controles: Object.fromEntries(etat.controles.map((c) => [c.cle, { statut: c.statutLe, total: c.total, classe: c.classe, constats: (c.constats ?? []).map((x) => ({ id: x.id, classe: x.classe, texte: x.texte, detail: x.detail, sorte: x.sorte ?? null, matchKey: x.matchKey, clubs: x.clubs, familles: x.familles, aVerifier: x.aVerifier, trouveLe: x.trouveLe, raison: x.raison })) }])),
  aVerifier: etat.aVerifier,
  fenetre: etat.fenetre,
  dureeMs: etat.dureeMs,
  blocMaxMs: etat.blocMaxMs,
  pauses: etat.pauses,
  vus: etat.vus
});

const sortie = { phase };

// ====================================================================== phases

if (phase === 'scores') {
  const db = openDb();
  sortie.plante = await planterLesEcarts(db);
  const sources = await sourcesDe();
  // 1. Le contrôle sur les écarts plantés — sans rien écrire dans la base.
  const avant = ecrituresDe(db);
  const premier = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources });
  sortie.ecrituresPendantLeControle = ecrituresDe(db) - avant;
  sortie.premier = resumer(premier);
  // 2. Une heure plus tard, rien de corrigé : le rouge, trouvé il y a moins de 24 h, reste rouge.
  const second = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT + HEURE, precedent: premier, sources });
  sortie.second = resumer(second);
  // 3. Vingt-six heures plus tard, rien de corrigé : les rouges sont « connus », orange, et restent listés.
  const troisieme = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT + 26 * HEURE, precedent: second, sources });
  sortie.troisieme = resumer(troisieme);
  // 4. Le même état lu au moment de la lecture (re-daté) : la règle de couleur est la même.
  sortie.relu25h = D.etatAuMoment(second, { maintenant: MAINTENANT + 26 * HEURE, sources }).feu;
  // 5. Corrigé (le magasin dit maintenant le score de football-data) : l'écart disparaît du contrôle suivant.
  db.prepare('UPDATE matches SET home_goals = 3 WHERE match_key = ?').run(sortie.plante.cas.nonExplique);
  const corrige = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT + 27 * HEURE, precedent: troisieme, sources });
  sortie.corrige = resumer(corrige);
  closeDb();
} else if (phase === 'faux-score') {
  const db = openDb();
  // L'historique football-data de la Premier League de la fenêtre, rattaché au même score que le magasin.
  const epl = db.prepare("SELECT match_key, date, home_name, away_name, home_goals, away_goals FROM matches WHERE league = 'EPL' AND date >= '2026-09-05' AND home_goals IS NOT NULL ORDER BY date, match_key").all();
  planterFd(db, epl.map((m) => ({ date: m.date, dom: m.home_name, ext: m.away_name, matchKey: m.match_key, lien: 1, bd: m.home_goals, be: m.away_goals })));
  const sources = await sourcesDe();
  // La veille : les anomalies de la base d'essai (classements) sont trouvées ; le lendemain, elles sont « connues », orange.
  const veille = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT - 25 * HEURE, sources });
  sortie.veille = { feu: veille.feu, compte: veille.compte };
  const avant = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, precedent: veille, sources });
  sortie.avant = resumer(avant);
  // LE FAUX SCORE : Leeds – Newcastle, 4-1 au magasin et chez football-data, passe à 4-3 dans le magasin.
  const faux = '2026-09-14-leeds-newcastle';
  sortie.faux = { cle: faux, avant: [parCle(db, faux).home_goals, parCle(db, faux).away_goals], ids: [parCle(db, faux).home_id, parCle(db, faux).away_id] };
  db.prepare('UPDATE matches SET away_goals = 3 WHERE match_key = ?').run(faux);
  const apres = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT + HEURE, precedent: avant, sources });
  sortie.apres = resumer(apres);
  sortie.badge = D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-10', homeId: sortie.faux.ids[0], awayId: 'fotmob-1', famille: 'buts' });
  // Buteurs et gardiens (données de joueurs) ne marquent pas un marché de buts ; ils marquent un marché de joueur, et ne sont pas dans le résumé du match.
  sortie.badgeJoueur = D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-10', homeId: sortie.faux.ids[0], awayId: 'fotmob-1', famille: D.familleDuMarche('anytimeScorer') });
  sortie.badgeResume = D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-10', homeId: sortie.faux.ids[0], awayId: 'fotmob-1', famille: null });
  closeDb();
} else if (phase === 'argentine') {
  const db = openDb();
  const sources = await sourcesDe();
  const avant = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources });
  sortie.avant = resumer(avant);
  sortie.plante = planterJaunesAZero(db);
  const apres = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, precedent: avant, sources });
  sortie.apres = resumer(apres);
  sortie.badge = {
    cartons: D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-08', famille: 'cartons' }),
    buts: D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-08', famille: 'buts' }),
    toutes: D.aVerifierDuMatch(apres, { league: 'EPL', date: '2026-10-08', famille: null }),
    autreLigue: D.aVerifierDuMatch(apres, { league: 'Championship', date: '2026-10-08', famille: 'cartons' })
  };
  closeDb();
} else if (phase === 'reperes') {
  const db = openDb();
  sortie.plante = planterReperes(db);
  const { valeursAttendues } = await imp('data/db/leagueBenchmarks.js');
  sortie.attendus = { epl: valeursAttendues('EPL', '2026-27', { database: db }).reperes.buts, italie: valeursAttendues('Serie A - Italy', '2026-27', { database: db }).reperes.buts };
  const etat = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources: await sourcesDe() });
  sortie.etat = resumer(etat);
  closeDb();
} else if (phase === 'sources') {
  // Un faux fetch qui COMPTE : rien ici ne doit l'appeler (la garde coupe déjà le réseau).
  let appels = 0;
  globalThis.fetch = async (...a) => {
    appels++;
    throw new Error(`fetch interdit dans la lecture de la santé des sources (${a[0]})`);
  };
  const db = openDb();
  const { writeJsonAtomic } = await imp('utils/atomicJson.js');
  // --- les notes d'un serveur en bonne santé
  planterFd(db, [{ date: '2026-10-01', dom: 'A', ext: 'B', matchKey: null, lien: 0, bd: 1, be: 0 }]);
  const passe = (etapes, finishedAt = '2026-10-05T09:00:00.000Z') => ({ id: finishedAt, reason: 'périodique', startedAt: finishedAt, finishedAt, durationMs: 1000, outcome: 'ok', steps: etapes });
  const refreshBon = {
    version: 1,
    running: null,
    lastCompletedAt: '2026-10-05T09:00:00.000Z',
    stepsLastSuccess: { calendrier: '2026-10-05T09:00:00.000Z', nouvelles: '2026-10-05T09:00:00.000Z', feuilles: '2026-10-05T09:00:00.000Z', cotesPassees: '2026-10-05T03:00:00.000Z', cotesGratuites: '2026-10-05T09:00:00.000Z' },
    alerts: { contradictions: null, audit: null, cotes: null },
    history: [
      passe([
        { key: 'calendrier', label: 'Calendrier et résultats', status: 'ok', summary: 'ok' },
        { key: 'nouvelles', label: 'Nouvelles rencontres terminées', status: 'ok', summary: 'ok' },
        { key: 'cotesPassees', label: 'Cotes passées (football-data.co.uk)', status: 'ok', summary: '1 200 cotes rattachées sur 1 210 lignes.' },
        { key: 'cotesGratuites', label: 'Cotes gratuites', status: 'ok', summary: 'ok', details: { sources: [{ source: 'espn', nom: 'ESPN', written: 120 }, { source: 'kalshi', nom: 'Kalshi', written: 40 }] } }
      ])
    ]
  };
  writeJsonAtomic(path.join(RUNTIME, 'refresh-status.json'), refreshBon);
  ecrireRuntime('releve-payant.json', { version: 1, at: '2026-10-05T08:00:00.000Z', clesDemandees: 37, clesRelevees: ['soccer_epl', 'soccer_france_ligue_one'], echecs: [], matchs: 120, quota: { restants: 412, utilises: 88 }, cout: 37, coutParCle: {}, matchsParCle: {} });
  ecrireRuntime('compteur-api-football.json', { version: 1, jours: { '2026-10-05': { appels: 3, echecs: 0, premier: '2026-10-05T07:00:00.000Z', dernier: '2026-10-05T07:30:00.000Z' } }, dernier: { le: '2026-10-05T07:30:00.000Z', jour: '2026-10-05', ok: true, statut: 200, chemin: '/fixtures', limiteJour: 100, restantJour: 97, erreur: null } });
  ecrireRuntime('jeton-claude.json', { version: 1, expireLe: '2027-09-30', majLe: '2026-10-01T10:00:00.000Z' });
  ecrireRuntime('journal-claude/2026-10-05.json', { version: 1, jour: '2026-10-05', canal: 'claude-code', majLe: '2026-10-05T08:00:00.000Z', totaux: null, appels: [{ id: 'a1', at: '2026-10-05T08:00:00.000Z', jour: '2026-10-05', canal: 'claude-code', type: 'avance', statut: 'ok', tokens: { total: 15000 } }] });
  const { __testing: R } = await imp('data/relevesDesSources.js');
  R.viderSuiviFotmob();
  // Reprise 1 du lot C-6 : les notes de 365Scores et d'ESPN (contrôle) d'un serveur en bonne santé ; interrupteur fermé
  // (décision 75), la carte a huit lignes et FotMob y est « Coupée ». La version « FotMob ouvert » (bonOuvert, pannesOuvert,
  // etatFotmobOuvert) garde les anciennes attentes : 365Scores et ESPN y sont « coupés ».
  ecrireRuntime('sante-365.json', { version: 1, budgetParJour: 3000, erreursDeSuite: 0, derniereReussite: '2026-10-05T09:00:00.000Z', derniereErreur: null, ferme: null, parType: {}, parJour: { '2026-10-05': { requetes: 212, parType: { jour: 12, calendrier: 0, feuille: 200 } } } });
  ecrireRuntime('sante-espn.json', { derniereReussite: '2026-10-05T09:00:00.000Z', erreursDeSuite: 0, derniereErreur: null, parJour: { '2026-10-05': { requetes: 18, echecs: 0 } } });
  const OUVERT = { ...CONFIG_REELLE, fotmobOuvert: true };
  sortie.bon = await sourcesDe(CONFIG_REELLE);
  sortie.bonOuvert = await sourcesDe(OUVERT);
  // --- les mêmes notes, ce serveur sans clé (le bac) : coupées, jamais « en panne »
  sortie.bac = await sourcesDe();
  // --- les notes d'un serveur en difficulté
  ecrireRuntime('releve-payant.json', { version: 1, at: '2026-10-04T08:00:00.000Z', clesDemandees: 37, clesRelevees: ['soccer_epl'], echecs: [], matchs: 40, quota: { restants: 20, utilises: 480 }, cout: 37, coutParCle: {}, matchsParCle: {} });
  ecrireRuntime('compteur-api-football.json', { version: 1, jours: { '2026-10-05': { appels: 95, echecs: 1, premier: '2026-10-05T07:00:00.000Z', dernier: '2026-10-05T11:30:00.000Z' } }, dernier: { le: '2026-10-05T11:30:00.000Z', jour: '2026-10-05', ok: true, statut: 200, chemin: '/fixtures', limiteJour: 100, restantJour: 5, erreur: null } });
  ecrireRuntime('jeton-claude.json', { version: 1, expireLe: '2026-10-01', majLe: '2026-09-01T10:00:00.000Z' });
  ecrireRuntime('sante-fotmob.json', { version: 1, enregistreLe: '2026-10-05T09:00:00.000Z', depuis: '2026-10-05T06:00:00.000Z', requetes: 40, reussites: 34, echecs: 6, erreursDeSuite: 6, derniereReussite: '2026-10-05T07:00:00.000Z', derniereErreur: { le: '2026-10-05T09:00:00.000Z', type: 'liste-du-jour', nature: 'acces-refuse', statut: 403, message: 'HTTP 403' }, parType: {} });
  db.prepare("INSERT OR REPLACE INTO fd_fichiers (fichier, code, saison, statut, lu_le, erreur, essais, updated_at) VALUES ('mmz4281/2627/E1', 'E1', '2627', 'echec', NULL, 'HTTP 503', 2, '2026-10-05T03:00:00.000Z')").run();
  writeJsonAtomic(path.join(RUNTIME, 'refresh-status.json'), { ...refreshBon, alerts: { ...refreshBon.alerts, cotes: { sources: [{ source: 'kalshi', name: 'Kalshi', error: 'HTTP 500' }], updatedAt: '2026-10-05T09:00:00.000Z' } } });
  sortie.pannes = await sourcesDe(CONFIG_REELLE);
  sortie.pannesOuvert = await sourcesDe(OUVERT);
  // --- l'étape 46 : l'état de FotMob, lu dans les notes enregistrées
  const { etatFotmob } = await imp('data/sourceHealth.js');
  sortie.etatFotmob = etatFotmob({ maintenant: MAINTENANT, config: CONFIG_REELLE });
  sortie.etatFotmobOuvert = etatFotmob({ maintenant: MAINTENANT, config: OUVERT });
  // --- un relevé payant d'un mois précédent, un jeton illisible, des crédits épuisés ce mois-ci
  ecrireRuntime('releve-payant.json', { version: 1, at: '2026-09-20T08:00:00.000Z', clesDemandees: 37, clesRelevees: ['soccer_epl'], echecs: [], matchs: 40, quota: { restants: 10, utilises: 490 }, cout: 37, coutParCle: {}, matchsParCle: {} });
  ecrireRuntime('jeton-claude.json', '{ pas du json');
  sortie.moisPrecedent = (await sourcesDe(CONFIG_REELLE)).sources;
  ecrireRuntime('releve-payant.json', { version: 1, at: '2026-10-05T10:00:00.000Z', clesDemandees: 37, clesRelevees: ['soccer_epl'], echecs: [], matchs: 40, quota: { restants: 0, utilises: 500 }, cout: 37, coutParCle: {}, matchsParCle: {} });
  sortie.epuise = (await sourcesDe(CONFIG_REELLE)).sources.find((s) => s.cle === 'odds-api');
  // --- la lecture complète (route, contrôle) n'appelle rien non plus
  const { createApp } = await imp('app.js');
  const app = createApp();
  sortie.route = await requeteExpress(app, 'GET', '/api/health/sources');
  sortie.checks = (await requeteExpress(app, 'GET', '/api/health/checks')).code;
  sortie.appelsFetch = appels;
  closeDb();
} else if (phase === 'fotmob') {
  const P = await imp('data/providers/fotMobProvider.js');
  const R = await imp('data/relevesDesSources.js');
  const { etatFotmob } = await imp('data/sourceHealth.js');
  R.__testing.viderSuiviFotmob();
  const reponses = { liste: null, statut: 200, brut: null };
  const appels = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (!u.startsWith('https://www.fotmob.com/api/data/')) throw new Error(`Appel réseau interdit dans les tests (${u})`);
    appels.push(u);
    if (reponses.brut) return { status: 200, ok: true, json: async () => JSON.parse(reponses.brut) };
    return { status: reponses.statut, ok: reponses.statut < 400, json: async () => JSON.parse(JSON.stringify(reponses.liste ?? {})) };
  };
  const bonne = { leagues: [{ ccode: 'ENG', name: 'Premier League', id: 47, matches: [{ id: 101, leagueId: 47, home: { id: 1, name: 'A' }, away: { id: 2, name: 'B' }, status: { utcTime: '2026-10-05T14:00:00Z', started: false, finished: false } }] }] };
  reponses.liste = bonne;
  sortie.liste = await P.fetchMatchesByDate('2026-10-05');
  sortie.apresBonne = { suivi: R.suiviFotmobEnMemoire(), etat: etatFotmob({ maintenant: MAINTENANT, config: CONFIG_REELLE }) };
  // Une forme inattendue : des matchs sans identifiant de club ni heure.
  reponses.liste = { leagues: [{ ccode: 'ENG', name: 'Premier League', id: 47, matches: [{ id: 102, status: { started: false } }] }] };
  sortie.listeInattendue = await P.fetchMatchesByDate('2026-10-06');
  sortie.apresInattendue = { suivi: R.suiviFotmobEnMemoire(), etat: etatFotmob({ maintenant: MAINTENANT, config: CONFIG_REELLE }) };
  // Une réponse illisible (une page HTML de contrôle à la place du JSON).
  reponses.brut = '<html>contrôle</html>';
  try {
    await P.fetchLiveDetail('555');
  } catch (error) {
    sortie.illisible = error.name;
  }
  reponses.brut = null;
  // L'accès refusé, cinq fois de suite : en panne.
  reponses.statut = 403;
  reponses.liste = {};
  for (let i = 0; i < 5; i++) {
    try {
      await P.fetchLiveDetail(String(900 + i));
    } catch (error) {
      sortie.refus = error.message;
    }
  }
  sortie.apresRefus = { suivi: R.suiviFotmobEnMemoire(), etat: etatFotmob({ maintenant: MAINTENANT, config: CONFIG_REELLE }) };
  sortie.enregistre = R.enregistrerSuiviFotmob({ maintenant: MAINTENANT });
  sortie.fichier = lireRuntime('sante-fotmob.json');
  sortie.appels = appels.length;
  sortie.partage = P.sharedDayListStats();
  // FotMob répond de nouveau : la série d'échecs s'arrête, il n'est plus en panne (le fichier enregistré, lui, reste celui d'avant).
  reponses.statut = 200;
  reponses.liste = bonne;
  await P.fetchMatchesByDate('2026-10-07');
  sortie.apresRetour = etatFotmob({ maintenant: MAINTENANT, config: CONFIG_REELLE });
} else if (phase === 'fotmob-relu') {
  const { etatFotmob } = await imp('data/sourceHealth.js');
  sortie.etat = etatFotmob({ maintenant: MAINTENANT + HEURE, config: CONFIG_REELLE });
  // Reprise 1 du lot C-6 : interrupteur fermé, l'état relu est celui de 365Scores ; la version « FotMob ouvert » relit le fichier de FotMob.
  sortie.etatOuvert = etatFotmob({ maintenant: MAINTENANT + HEURE, config: { ...CONFIG_REELLE, fotmobOuvert: true } });
} else if (phase === 'apifootball') {
  const R = await imp('data/relevesDesSources.js');
  const entetes = new Map([['x-ratelimit-requests-limit', '100'], ['x-ratelimit-requests-remaining', '97']]);
  const avecGet = { get: (n) => entetes.get(n) ?? null };
  for (let i = 0; i < 3; i++) R.noterAppelApiFootball({ chemin: '/fixtures?team=33&season=2024', ok: true, statut: 200, entetes: avecGet, maintenant: MAINTENANT + i * 60_000 });
  // Le dernier appel noté, celui des matchs d'un club : son chemin, jamais ses paramètres.
  sortie.brutApresTrois = fs.readFileSync(path.join(RUNTIME, 'compteur-api-football.json'), 'utf8');
  R.noterAppelApiFootball({ chemin: '/teams', ok: false, erreur: new Error('fetch failed pour la clé abcdefghijklmnopqrstuvwxyz0123456789'), maintenant: MAINTENANT + 5 * 60_000 });
  sortie.compteur = lireRuntime('compteur-api-football.json');
  sortie.brut = fs.readFileSync(path.join(RUNTIME, 'compteur-api-football.json'), 'utf8');
  // Quinze jours de notes : seuls les quatorze derniers restent.
  for (let j = 1; j <= 15; j++) R.noterAppelApiFootball({ chemin: '/teams', ok: true, statut: 200, entetes: avecGet, maintenant: MAINTENANT - j * 86_400_000 });
  sortie.jours = Object.keys(lireRuntime('compteur-api-football.json').jours).sort();
  // Le vrai client : sans clé (le bac la vide), aucun appel, rien de noté ; avec une clé (d'essai) et un faux fetch, l'appel est noté.
  fs.rmSync(path.join(RUNTIME, 'compteur-api-football.json'));
  const client = await imp('data/providers/apiFootballClient.js');
  const { env } = await imp('config/env.js');
  try {
    await client.searchTeamsRaw('Arsenal');
  } catch (error) {
    sortie.sansCle = error.message;
  }
  sortie.sansCleFichier = fs.existsSync(path.join(RUNTIME, 'compteur-api-football.json'));
  env.apiFootball.apiKey = 'cle-d-essai-qui-ne-doit-jamais-apparaitre';
  let vu = null;
  globalThis.fetch = async (url, options) => {
    vu = { url: String(url), entete: Boolean(options?.headers?.['x-apisports-key']) };
    return { status: 200, ok: true, headers: { get: (n) => entetes.get(n) ?? null }, json: async () => ({ response: [{ team: { id: 42, name: 'Arsenal' } }], errors: [] }) };
  };
  sortie.avecCle = await client.searchTeamsRaw('Arsenal');
  sortie.vu = vu;
  sortie.apresAppel = fs.readFileSync(path.join(RUNTIME, 'compteur-api-football.json'), 'utf8');
} else if (phase === 'badge') {
  const db = openDb();
  const plante = await planterLesEcarts(db);
  planterJaunesAZero(db);
  rafraichirLeMagasin(db);
  const { executerControleQuotidien, preparerAVerifier, preparerAVerifierParNoms } = await imp('data/controleQuotidien.js');
  const { etat } = await executerControleQuotidien({ database: db, maintenant: MAINTENANT });
  sortie.aVerifier = etat.aVerifier;
  const millwall = parCle(db, plante.cas.nonExplique);
  const arsenal = parCle(db, '2026-09-06-arsenal-chelsea');
  const stoke = parCle(db, '2026-09-05-stoke-charlton');
  sortie.noms = { millwall: millwall.home_name, bolton: millwall.away_name, arsenal: arsenal.home_name, chelsea: arsenal.away_name, stoke: stoke.home_name, charlton: stoke.away_name };
  const base = { action: 'PASS', edgePercent: 0, predictedOdds: 1.8, firstSeenAt: '2026-10-01T10:00:00.000Z', lastSeenAt: '2026-10-01T10:00:00.000Z', settledAt: null };
  const p = (id, x) => ({ id, day: '2026-10-01', ...base, ...x });
  ecrireRuntime('predictions.json', [
    p('a', { matchId: 'cal-a', homeName: millwall.home_name, awayName: 'Swansea', league: 'Championship', commenceTime: '2026-10-08T14:00:00Z', market: 'Total buts', marketId: 'totalGoals', predictedLabel: 'Plus de 2.5 buts', status: 'pending' }),
    p('b', { matchId: 'cal-b', homeName: stoke.home_name, awayName: stoke.away_name, league: 'Championship', commenceTime: '2026-10-08T14:00:00Z', market: 'Total buts', marketId: 'totalGoals', predictedLabel: 'Moins de 2.5 buts', status: 'pending' }),
    p('c1', { matchId: 'cal-c', homeName: arsenal.home_name, awayName: arsenal.away_name, league: 'EPL', commenceTime: '2026-10-09T14:00:00Z', market: 'Cartons', marketId: 'totalCards', predictedLabel: 'Plus de 3.5 cartons', status: 'pending' }),
    p('c2', { matchId: 'cal-c', homeName: arsenal.home_name, awayName: arsenal.away_name, league: 'EPL', commenceTime: '2026-10-09T14:00:00Z', market: 'Résultat', marketId: 'result', predictedLabel: `${arsenal.home_name} gagne`, status: 'pending' }),
    p('d', { matchId: 'cal-d', homeName: millwall.home_name, awayName: millwall.away_name, league: 'Championship', commenceTime: '2026-08-01T14:00:00Z', market: 'Total buts', marketId: 'totalGoals', predictedLabel: 'Plus de 1.5 buts', status: 'correct', settledAt: '2026-08-01T18:00:00.000Z' }),
    p('e', { matchId: 'cal-e', homeName: millwall.home_name, awayName: millwall.away_name, league: 'Championship', commenceTime: `${millwall.date}T14:00:00Z`, market: 'Total buts', marketId: 'totalGoals', predictedLabel: 'Plus de 2.5 buts', status: 'correct', settledAt: `${millwall.date}T18:00:00.000Z` })
  ]);
  const { createApp } = await imp('app.js');
  const app = createApp();
  const r = await requeteExpress(app, 'GET', '/api/predictions');
  sortie.predictions = Object.fromEntries((r.corps?.entries ?? []).map((e) => [e.id, e.aVerifier ?? null]));
  // Le champ n'existe que s'il y a une raison (jamais « aVerifier: null »).
  sortie.avecChamp = Object.fromEntries((r.corps?.entries ?? []).map((e) => [e.id, Object.hasOwn(e, 'aVerifier')]));
  sortie.predictionsCode = r.code;
  sortie.predictionsIntactes = JSON.stringify((r.corps?.entries ?? []).map(({ aVerifier, ...reste }) => reste).sort((a, b) => a.id.localeCompare(b.id))) === JSON.stringify(lireRuntime('predictions.json').sort((a, b) => a.id.localeCompare(b.id)));
  // Les lignes de la page Opportunités : par identifiants, le verdict et le tri intacts.
  const { marquerAVerifier } = await imp('data/opportunities.js');
  const verdict = { etat: 'value', vert: true, pourcent: 4.2, cote: 2.1, bookmaker: 'William Hill' };
  const lignes = [
    { cle: 'x|home', league: 'Championship', commenceTime: '2026-10-08T14:00:00Z', homeId: millwall.home_id, awayId: 'fotmob-1', marche: 'home', verdict },
    { cle: 'y|over25', league: 'Championship', commenceTime: '2026-10-08T14:00:00Z', homeId: stoke.home_id, awayId: stoke.away_id, marche: 'over25', verdict }
  ];
  const marquees = marquerAVerifier(lignes, { maintenant: MAINTENANT });
  sortie.opportunites = marquees.map((l) => ({ cle: l.cle, aVerifier: l.aVerifier ?? null, verdictIdentique: JSON.stringify(l.verdict) === JSON.stringify(verdict), memeObjet: l === lignes.find((x) => x.cle === l.cle) }));
  // Un match par ses noms (journal, analyse) : les clubs par l'annuaire du magasin, puis par identifiant.
  const parNoms = preparerAVerifierParNoms({ maintenant: MAINTENANT });
  sortie.parNoms = {
    millwall: parNoms({ league: 'Championship', date: '2026-10-08', homeName: millwall.home_name, awayName: 'Club inconnu de l annuaire', famille: 'buts' }),
    inconnus: parNoms({ league: 'Championship', date: '2026-10-08', homeName: 'Club inconnu A', awayName: 'Club inconnu B', famille: 'buts' }),
    cartonsEpl: parNoms({ league: 'EPL', date: '2026-10-09', homeName: stoke.home_name, awayName: 'X', famille: 'cartons' }),
    // La même écriture à la casse près : le même club.
    casse: parNoms({ league: 'Championship', date: '2026-10-08', homeName: millwall.home_name.toUpperCase(), awayName: 'X', famille: 'buts' }),
    // Tous les mots de « Millwall » dans un autre nom : JAMAIS le même club (aucun rapprochement souple).
    motsInclus: parNoms({ league: 'Championship', date: '2026-10-08', homeName: `${millwall.home_name} Athletic Reserves`, awayName: 'X', famille: 'buts' })
  };
  const verifier = preparerAVerifier({ maintenant: MAINTENANT });
  sortie.sansGeneral = verifier({ league: 'Championship', date: millwall.date, homeId: millwall.home_id, awayId: millwall.away_id, famille: 'buts', global: false });
  closeDb();
} else if (phase === 'joueurs') {
  // Retouche du 07/10/2026 : un écart de BUTEURS ou de GARDIENS (données de joueurs) ne marque aucun pronostic d'aujourd'hui ;
  // un faux score, lui, les marque tous. Trois passes du contrôle sur la même copie : propre, écarts de joueurs, faux score.
  const db = openDb();
  rafraichirLeMagasin(db);
  // L'historique football-data de la Premier League de la fenêtre, rattaché au même score que le magasin (comme « faux-score »).
  const epl = db.prepare("SELECT match_key, date, home_name, away_name, home_goals, away_goals FROM matches WHERE league = 'EPL' AND date >= '2026-09-05' AND home_goals IS NOT NULL ORDER BY date, match_key").all();
  planterFd(db, epl.map((m) => ({ date: m.date, dom: m.home_name, ext: m.away_name, matchKey: m.match_key, lien: 1, bd: m.home_goals, be: m.away_goals })));
  const { executerControleQuotidien, preparerAVerifier, preparerAVerifierParNoms } = await imp('data/controleQuotidien.js');
  const { marquerAVerifier } = await imp('data/opportunities.js');
  const { MARCHES_SAISIE } = await imp('data/saisiesCotes.js');
  const { MARKET_LABELS } = await imp('sports/football/markets.js');
  const { createApp } = await imp('app.js');
  const app = createApp();
  // Trois rencontres de la Premier League dont les clubs n'ont aucun constat dans la base d'essai (le classement officiel n'en parle pas).
  const cles = { buteurs: '2026-09-12-bournemouth-brentford', gardiens: '2026-09-13-coventry-brighton', faux: '2026-09-14-leeds-newcastle' };
  const clubs = Object.fromEntries(
    Object.entries(cles).map(([quoi, cle]) => {
      const m = parCle(db, cle);
      return [quoi, { cle, dom: m.home_name, ext: m.away_name, domId: m.home_id, extId: m.away_id, score: [m.home_goals, m.away_goals] }];
    })
  );
  // Les marchés d'aujourd'hui : ceux du moteur et ceux qu'on peut saisir à la main, sauf le marché de joueur (« anytimeScorer »).
  const marchesDuMoteur = [...new Set([...Object.keys(MARKET_LABELS), ...MARCHES_SAISIE.filter((m) => !m.joueur).map((m) => m.id)])];
  const JOUR = '2026-10-10';
  const raisonsDe = (r) => (r ? r.raisons.map((x) => `${x.controle}`).sort() : null);

  /** Une passe du contrôle (l'état est gardé dans data/runtime comme l'étape de l'actualisation le fait), puis ce que voit Pierre. */
  const passe = async (decalageHeures, { corps = false } = {}) => {
    const maintenant = MAINTENANT + decalageHeures * HEURE;
    const { etat } = await executerControleQuotidien({ database: db, maintenant });
    const verifier = preparerAVerifier({ maintenant });
    const parNoms = preparerAVerifierParNoms({ maintenant, database: db });
    const gardeEnFichier = lireRuntime('controle-quotidien.json');
    const resume = (cle) => {
      const c = etat.controles.find((x) => x.cle === cle);
      return { statut: c.statutLe, total: c.total, parClasse: c.parClasse, constats: c.constats.map((x) => ({ texte: x.texte, raison: x.raison, familles: x.familles, aVerifier: x.aVerifier, clubs: x.clubs, classe: x.classe })) };
    };
    // Le prochain match d'un club (à domicile, puis à l'extérieur), marché par marché : quels contrôles le marquent.
    const prochain = (quoi) => {
      const k = clubs[quoi];
      const parMarche = (marche, id, domicile) =>
        raisonsDe(verifier({ league: 'EPL', date: JOUR, homeId: domicile ? id : 'fotmob-1', awayId: domicile ? 'fotmob-1' : id, famille: D.familleDuMarche(marche) }));
      const ids = { dom: k.domId, ext: k.extId };
      const sortieClub = {};
      for (const [camp, id] of Object.entries(ids)) {
        sortieClub[camp] = {
          aDomicile: Object.fromEntries([...marchesDuMoteur, 'anytimeScorer'].map((m) => [m, parMarche(m, id, true)])),
          alExterieur: { result: parMarche('result', id, false), totalCorners: parMarche('totalCorners', id, false), anytimeScorer: parMarche('anytimeScorer', id, false) }
        };
      }
      // Par les noms (le journal des pronostics et l'analyse d'un match) : le résumé d'un match (sans famille) = le bandeau.
      // Le résumé tel que l'analyse d'un match le joint (et que le bandeau le lit), puis ce qu'il dit.
      sortieClub.bandeau = parNoms({ league: 'EPL', date: JOUR, homeName: k.dom, awayName: 'Club inconnu', famille: null });
      sortieClub.analyse = raisonsDe(sortieClub.bandeau);
      sortieClub.badgeScorer = verifier({ league: 'EPL', date: JOUR, homeId: k.domId, awayId: 'fotmob-1', famille: D.familleDuMarche('anytimeScorer') });
      return sortieClub;
    };
    // Le compte de la carte (la route que la carte lit), et le même compte refait SANS la règle : combien de clubs ont, pour leur prochain match, un badge sur au moins un marché d'aujourd'hui.
    const route = await requeteExpress(app, 'GET', '/api/health/checks');
    const index = gardeEnFichier.aVerifier.clubs;
    const parBadge = Object.keys(index).filter((id) => ['buts', 'corners', 'tirs', 'cartons'].some((f) => D.aVerifierDuMatch(gardeEnFichier, { league: null, date: JOUR, homeId: id, famille: f }) !== null));
    const joueursSeuls = Object.keys(index).filter((id) => !parBadge.includes(id));
    return {
      feu: etat.feu,
      buteurs: resume('buteurs-score'),
      gardiens: resume('gardiens-score'),
      footballData: resume('score-football-data'),
      prochains: { buteurs: prochain('buteurs'), gardiens: prochain('gardiens'), faux: prochain('faux') },
      carte: { code: route.code, aVerifier: route.corps?.aVerifier ?? null, ...(corps ? { corps: route.corps } : {}) },
      index: { clubs: Object.keys(index).length, parBadge: parBadge.length, joueursSeuls: joueursSeuls.sort() },
      global: gardeEnFichier.aVerifier.global.length
    };
  };

  sortie.clubs = clubs;
  sortie.marchesDuMoteur = marchesDuMoteur;
  sortie.registres = {
    saisie: MARCHES_SAISIE.map((m) => ({ id: m.id, joueur: m.joueur, famille: D.familleDuMarche(m.id) })),
    moteur: Object.keys(MARKET_LABELS).map((id) => ({ id, famille: D.familleDuMarche(id) }))
  };
  // 1. La base d'essai telle quelle : aucun constat pour ces clubs.
  sortie.propre = await passe(0);
  // 2. Un écart de BUTEURS façon Celtic – Ferencváros (le score est bon, mais les joueurs de l'équipe qui reçoit ont un but de PLUS que lui —
  //    une vraie contradiction ; correctif du 28/10/2026 : des buteurs qui MANQUENT ne sont plus qu'orange, cf. la phase « buteurs-source »)
  //    et un écart de GARDIENS façon Antofagasta – Deportes Iquique (le gardien de l'équipe qui reçoit n'encaisse rien pour 5 buts adverses).
  db.prepare(
    "UPDATE players SET goals = COALESCE(goals, 0) + 1 WHERE match_key = ? AND side = 'home' AND player_key = (SELECT player_key FROM players WHERE match_key = ? AND side = 'home' ORDER BY ord LIMIT 1)"
  ).run(cles.buteurs, cles.buteurs);
  db.prepare("UPDATE players SET goals_conceded = 0 WHERE match_key = ? AND side = 'home' AND goals_conceded IS NOT NULL").run(cles.gardiens);
  sortie.ecartsDeJoueurs = await passe(1, { corps: true });
  // 3. Un FAUX SCORE (Leeds – Newcastle 4-1 → 4-3, football-data dit 4-1) : tous les marchés de ses deux clubs sont à vérifier.
  db.prepare('UPDATE matches SET away_goals = 3 WHERE match_key = ?').run(cles.faux);
  sortie.fauxScore = await passe(2);
  // 4. Ce que disent le journal des pronostics et la page Opportunités, avec un marché de buteur FABRIQUÉ (le moteur n'en calcule aucun).
  const base = { action: 'PASS', edgePercent: 0, predictedOdds: 1.8, firstSeenAt: '2026-10-01T10:00:00.000Z', lastSeenAt: '2026-10-01T10:00:00.000Z', settledAt: null, status: 'pending', league: 'EPL', commenceTime: `${JOUR}T14:00:00Z`, day: '2026-10-01' };
  const pronostic = (id, club, marche, marketId, label) => ({ id, ...base, matchId: `cal-${id}`, homeName: club.dom, awayName: 'Club inconnu', market: marche, marketId, predictedLabel: label });
  ecrireRuntime('predictions.json', [
    pronostic('b-resultat', clubs.buteurs, 'Résultat', 'result', `${clubs.buteurs.dom} gagne`),
    pronostic('b-corners', clubs.buteurs, 'Total corners', 'totalCorners', 'Plus de 9.5 corners'),
    pronostic('b-buteur', clubs.buteurs, 'Buteur (à tout moment)', 'anytimeScorer', 'Un joueur marque'),
    pronostic('b-ancien', clubs.buteurs, 'Buteur — Haaland', undefined, 'Haaland marque'),
    pronostic('f-resultat', clubs.faux, 'Résultat', 'result', `${clubs.faux.dom} gagne`),
    pronostic('f-buteur', clubs.faux, 'Buteur (à tout moment)', 'anytimeScorer', 'Un joueur marque')
  ]);
  const journal = await requeteExpress(app, 'GET', '/api/predictions');
  sortie.journal = { code: journal.code, parId: Object.fromEntries((journal.corps?.entries ?? []).map((e) => [e.id, e.aVerifier ? { controles: raisonsDe(e.aVerifier), texte: e.aVerifier.texte, brut: e.aVerifier } : null])) };
  const verdict = { etat: 'value', vert: true, pourcent: 4.2, cote: 2.1, bookmaker: 'William Hill' };
  const ligne = (cle, club, marche) => ({ cle, league: 'EPL', commenceTime: `${JOUR}T14:00:00Z`, homeId: club.domId, awayId: 'fotmob-1', marche, verdict });
  sortie.opportunites = marquerAVerifier([ligne('b|home', clubs.buteurs, 'home'), ligne('b|buteur', clubs.buteurs, 'anytimeScorer'), ligne('f|home', clubs.faux, 'home')], { maintenant: MAINTENANT + 3 * HEURE }).map((l) => ({ cle: l.cle, controles: raisonsDe(l.aVerifier ?? null) }));
  closeDb();
} else if (phase === 'duree') {
  const db = openDb();
  let pauses = 0;
  const debut = Date.now();
  const etat = await D.lancerControleQuotidien({
    database: db,
    maintenant: MAINTENANT,
    sources: await sourcesDe(),
    rendreLaMain: () => {
      pauses++;
      return new Promise((fin) => setImmediate(fin));
    }
  });
  sortie.mesure = { dureeMs: etat.dureeMs, blocMaxMs: etat.blocMaxMs, blocMaxOu: etat.blocMaxOu, pausesEtat: etat.pauses, pausesComptees: pauses, temps: etat.temps, controles: etat.controles.length, rencontres: etat.fenetre.rencontres, total: Date.now() - debut };
  closeDb();
} else if (phase === 'etape') {
  const { withRefreshLock } = await imp('data/providers/refreshLock.js');
  const job = await imp('jobs/matchStatsAutoRefresh.js');
  sortie.etapes = job.REFRESH_STEPS.map((e) => e.key);
  let db = openDb();
  const plante = await planterLesEcarts(db);
  const millwall = parCle(db, plante.cas.nonExplique);
  const stoke = parCle(db, '2026-09-05-stoke-charlton');
  closeDb();
  const e0 = empreinte();
  const omissions = {
    leagues: 1,
    seasons: 1,
    played: 40,
    failed: [],
    missing: [{ league: 'Championship', season: '2026/2027', matchId: '990001', date: '2026-09-20', round: '7', homeId: millwall.home_id, awayId: stoke.home_id, homeName: millwall.home_name, awayName: stoke.home_name, homeGoals: 1, awayGoals: 0, finished: true, played: true }]
  };
  const runtimeAvant = etatRuntime();
  sortie.passe = await withRefreshLock(() => job.__testing.passeControleQuotidien({ omissions, manuel: false, derniere: () => null }), { stamp: false });
  closeDb();
  sortie.baseIntacte = empreinte() === e0;
  sortie.fichierControle = lireRuntime('controle-quotidien.json');
  sortie.fichierFotmob = lireRuntime('sante-fotmob.json');
  sortie.nouveauxFichiers = Object.keys(etatRuntime()).filter((f) => !(f in runtimeAvant));
  db = openDb();
  sortie.manquants = { millwall: millwall.home_id, stoke: stoke.home_id };
  closeDb();
} else if (phase === 'route' || phase === 'ecran') {
  const { createApp } = await imp('app.js');
  const app = createApp();
  const get = (url) => requeteExpress(app, 'GET', url);
  openDb();
  closeDb();
  const e0 = empreinte();
  const runtimeAvant = etatRuntime();
  sortie.jamais = await get('/api/health/checks');
  sortie.sourcesJamais = await get('/api/health/sources');
  sortie.refreshJamais = (await get('/api/refresh')).corps?.controleQuotidien ?? null;
  sortie.sante = await get('/api/health');
  closeDb();
  sortie.baseIntacteJamais = empreinte() === e0;
  sortie.runtimeIntactJamais = JSON.stringify(etatRuntime()) === JSON.stringify(runtimeAvant);
  // Une passe : écarts, cas argentin et repères plantés, puis l'étape du contrôle.
  const db = openDb();
  await planterLesEcarts(db);
  planterJaunesAZero(db);
  planterReperes(db);
  closeDb();
  const { executerControleQuotidien } = await imp('data/controleQuotidien.js');
  await executerControleQuotidien({ maintenant: MAINTENANT });
  closeDb();
  const e1 = empreinte();
  sortie.pret = await get('/api/health/checks');
  sortie.refreshPret = (await get('/api/refresh')).corps?.controleQuotidien ?? null;
  closeDb();
  sortie.baseIntactePret = empreinte() === e1;
  if (phase === 'route') {
    const put = (corps) => requeteExpress(app, 'PUT', '/api/health/jeton-claude', corps);
    const fichier = path.join(RUNTIME, 'jeton-claude.json');
    sortie.putMauvaiseDate = await put({ expireLe: '2027-02-30' });
    sortie.putChampEnPlus = await put({ expireLe: '2027-09-30', jeton: 'sk-ant-secret' });
    sortie.fichierApresRefus = fs.existsSync(fichier);
    sortie.putBon = await put({ expireLe: '2027-09-30' });
    const mtime = fs.statSync(fichier).mtimeMs;
    sortie.putIdentique = await put({ expireLe: '2027-09-30' });
    sortie.fichierInchange = fs.statSync(fichier).mtimeMs === mtime;
    sortie.putAutre = await put({ expireLe: '2027-10-15' });
    sortie.fichierJeton = JSON.parse(fs.readFileSync(fichier, 'utf8'));
    fs.writeFileSync(fichier, '{ illisible');
    sortie.putIllisible = await put({ expireLe: '2027-10-16' });
    sortie.fichierIllisibleGarde = fs.readFileSync(fichier, 'utf8');
    sortie.inconnue = (await get('/api/health/inconnue')).code;
  } else {
    // Pour l'écran : la santé des sources d'un serveur réel (clés présentes), en bonne santé puis en difficulté.
    const { etatDesSources } = await imp('data/sourceHealth.js');
    sortie.sourcesBac = etatDesSources({ maintenant: MAINTENANT });
    ecrireRuntime('releve-payant.json', { version: 1, at: '2026-10-05T08:00:00.000Z', clesDemandees: 37, clesRelevees: ['soccer_epl'], echecs: [], matchs: 120, quota: { restants: 20, utilises: 480 }, cout: 37, coutParCle: {}, matchsParCle: {} });
    ecrireRuntime('compteur-api-football.json', { version: 1, jours: { '2026-10-05': { appels: 4, echecs: 0 } }, dernier: { le: '2026-10-05T07:30:00.000Z', jour: '2026-10-05', ok: true, statut: 200, chemin: '/fixtures', limiteJour: 100, restantJour: 96, erreur: null } });
    ecrireRuntime('jeton-claude.json', { version: 1, expireLe: '2026-10-20', majLe: '2026-10-01T10:00:00.000Z' });
    ecrireRuntime('sante-fotmob.json', { version: 1, enregistreLe: '2026-10-05T09:00:00.000Z', depuis: '2026-10-05T06:00:00.000Z', requetes: 40, reussites: 34, echecs: 6, erreursDeSuite: 6, derniereReussite: '2026-10-05T07:00:00.000Z', derniereErreur: { le: '2026-10-05T09:00:00.000Z', type: 'liste-du-jour', nature: 'acces-refuse', statut: 403, message: 'HTTP 403' }, parType: {} });
    sortie.sourcesReelles = etatDesSources({ maintenant: MAINTENANT, config: CONFIG_REELLE });
    // Reprise 1 du lot C-6 : la même carte avec FotMob ouvert (les anciennes attentes de l'écran).
    sortie.sourcesReellesOuvert = etatDesSources({ maintenant: MAINTENANT, config: { ...CONFIG_REELLE, fotmobOuvert: true } });
  }
} else if (phase === 'buteurs-source') {
  // Correctif du 28/10/2026 (A) — « buteurs et score » au rouge depuis le 27/10 : les constats RÉELS du contrôle de Pierre du 28/10
  // (copie figée test/fixtures/buteurs-27-10.json, mise par le test dans data/runtime de la copie) PLANTÉS tels quels — noms,
  // identifiants FotMob, compétition, date, score, buts crédités et csc lus dans leur texte : Arosa SC – Pontevedra (2-0, aucun but
  // crédité à Arosa, aucun gardien relevé, comme les feuilles des petits clubs), Boluspor – Karşıyaka (1-3, un but crédité à
  // Karşıyaka, le gardien de Boluspor encaisse bien 3), Lille – Galatasaray (2-4, 3 buts crédités à Galatasaray + 2 csc de Lille :
  // buteur en trop). Le contrôle tourne à l'heure de celui de Pierre (la fenêtre ne contient que ces trois rencontres : la base
  // d'essai s'arrête au 21/09). Puis le carnet de santé : l'audit de ces rencontres, un contrôle complet, et une passe de nuit
  // partie d'un carnet écrit par le code d'AVANT (les deux écarts remis en « erreur, N buteurs manquants ») : ré-audités une
  // fois, la nuit suivante ne les relit plus.
  const F = lireRuntime('buteurs-27-10.json');
  if (!F) throw new Error('buteurs-27-10.json manque dans data/runtime de la copie');
  const db = openDb();
  const MOTIF = /\((\d+)-(\d+)\) — (\d+) buts crédités aux joueurs \(\+ (\d+) csc adverses\) pour un score de (\d+) : /;
  const plantes = [];
  const insMatch = db.prepare(
    "INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_id, away_id, fotmob_id, home_goals, away_goals, updated_at, meta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}')"
  );
  const insJoueur = db.prepare(
    'INSERT INTO players (match_key, side, player_key, ord, player_id, name, position, starter, minutes, goals, own_goals, goals_conceded) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 90, ?, ?, ?)'
  );
  F.constats.forEach((c, i) => {
    const m = MOTIF.exec(c.texte);
    if (!m) throw new Error(`texte du constat illisible : ${c.texte}`);
    const camp = c.id.endsWith(':home') ? 'home' : 'away';
    const autre = camp === 'home' ? 'away' : 'home';
    const score = { home: Number(m[1]), away: Number(m[2]) };
    const [dom, ext] = c.label.split(' – ');
    // Les buts de chaque camp : ceux du constat pour le camp visé (ses « csc adverses » sont des buts contre leur camp des joueurs
    // de l'autre camp) ; l'autre camp a tous ses buteurs (aucun constat sur lui chez Pierre).
    const credites = { [camp]: Number(m[3]), [autre]: score[autre] };
    const csc = { [autre]: Number(m[4]), [camp]: 0 };
    // Le gardien : rien de relevé pour les petits clubs d'Arosa – Pontevedra ; ailleurs, il encaisse le score de l'adversaire.
    const sansGardien = c.matchKey.includes('arosa');
    const encaisse = { home: sansGardien ? null : score.away, away: sansGardien ? null : score.home };
    insMatch.run(c.matchKey, `essai-buteurs-${i}`, c.date, c.league, dom, ext, c.clubs[0], c.clubs[1], `99000${i}`, score.home, score.away, F.controleLe);
    for (const side of ['home', 'away']) {
      for (let k = 0; k < 11; k++) {
        const poste = k === 0 ? 'Goalkeeper' : k < 5 ? 'Defender' : k < 8 ? 'Midfielder' : 'Forward';
        // Les buts sur l'avant-centre (dernier joueur), les csc sur le premier défenseur.
        insJoueur.run(c.matchKey, side, `j${k}`, k, `fotmob-99${i}${side === 'home' ? 1 : 2}${String(k).padStart(2, '0')}`, `Joueur ${side} ${k}`, poste, k === 10 ? credites[side] : 0, k === 1 ? csc[side] : 0, k === 0 ? encaisse[side] : null);
      }
    }
    plantes.push({ cle: c.matchKey, camp, score, credites, csc, sansGardien });
  });
  sortie.plantes = plantes;
  const sources = await sourcesDe();
  const maintenant = Date.parse(F.controleLe);
  // Comme chez Pierre : les dates de découverte de ses constats (Lille – Galatasaray, rouge trouvé le 21/10, est « connu » le 28/10) ;
  // puis la même passe sans passé (tout est « nouveau » : le buteur en trop est rouge).
  const precedent = { version: D.VERSION_CONTROLE, vus: Object.fromEntries(F.constats.map((c) => [c.id, c.trouveLe])), historique: [] };
  const etat = await D.lancerControleQuotidien({ database: db, maintenant, precedent, sources });
  sortie.etat = resumer(etat);
  sortie.etatNeuf = resumer(await D.lancerControleQuotidien({ database: db, maintenant, sources }));
  sortie.relu = D.etatAuMoment(etat, { maintenant: maintenant + HEURE, sources }).controles.find((c) => c.cle === 'buteurs-score').statutLe;
  sortie.badgeJoueur = Object.fromEntries(
    F.constats.map((c) => [c.matchKey, D.aVerifierDuMatch(etat, { league: c.league, date: '2026-10-29', homeId: c.clubs[0], awayId: c.clubs[1], famille: D.familleDuMarche('anytimeScorer') })])
  );
  // Le carnet de santé reprend le même audit (dataHealth.controlesAudit) : gravité de chaque anomalie de ces rencontres.
  const H = await imp('data/db/dataHealth.js');
  const { lireRencontres } = H;
  const cles = F.constats.map((c) => c.matchKey);
  sortie.audit = H.controlesAudit(db, { cles, rencontres: lireRencontres(db, { cles }) }).anomalies.map((a) => ({ id: a.id, sorte: a.sorte, gravite: a.gravite, detail: a.detail }));
  // Un contrôle complet du carnet, puis le même carnet tel que le code d'AVANT l'aurait écrit, puis deux passes de nuit.
  const complet = await H.controleComplet({ database: db, maintenant: maintenant + HEURE, rendreLaMain: () => Promise.resolve() });
  const ANCIEN = new Map(F.constats.map((c) => [`impossible:buteurs:${c.matchKey}:${c.id.endsWith(':home') ? 'home' : 'away'}`, c.texte.split(' — ').slice(1).join(' — ')]));
  const ancien = structuredClone(complet);
  for (const a of ancien.anomalies) if (ANCIEN.has(a.id) && a.gravite !== 'erreur') Object.assign(a, { gravite: 'erreur', detail: ANCIEN.get(a.id) });
  const parId = (etatCarnet) => Object.fromEntries(etatCarnet.anomalies.filter((a) => a.sorte === 'buteurs' || a.sorte === 'gardiens').map((a) => [a.id, { gravite: a.gravite, detail: a.detail, trouveeLe: a.trouveeLe, controleLe: a.controleLe }]));
  sortie.carnet = { complet: parId(complet), ancien: parId(ancien), idsComplet: complet.anomalies.map((a) => a.id).sort() };
  const nuit1 = await H.controleDeNuit({ database: db, precedent: ancien, maintenant: maintenant + 2 * HEURE, rendreLaMain: () => Promise.resolve() });
  const nuit2 = nuit1 ? await H.controleDeNuit({ database: db, precedent: nuit1, maintenant: maintenant + 3 * HEURE, rendreLaMain: () => Promise.resolve() }) : null;
  sortie.carnet.nuit1 = nuit1 ? { buteurs: parId(nuit1), ids: nuit1.anomalies.map((a) => a.id).sort(), audit: nuit1.controle.audit, nouvelles: nuit1.controle.nouvellesAnomalies, levees: nuit1.controle.anomaliesLevees } : null;
  sortie.carnet.nuit2 = nuit2 ? { buteurs: parId(nuit2), ids: nuit2.anomalies.map((a) => a.id).sort(), audit: nuit2.controle.audit } : null;
  closeDb();
} else if (phase === 'identifiants-365') {
  // Lot L3-4 (01/2027, oui de Pierre le 31/12/2026) : une rencontre écrite par 365Scores a son identifiant (source_ref
  // « 365:<gameId> », la forme stricte de matchStatsDb.js) : « rencontre sans identifiant » ne la signale plus. Cinq
  // rencontres de coupe plantées (clubs d'essai, « sans feuille ») : (a) de 365Scores, sans identifiant FotMob ; (b) ni
  // l'un ni l'autre ; (c) « 365:0 » et (d) « 365:abc », des formes fausses ; (e) l'identifiant FotMob 0, partagé, avec un
  // source_ref. Puis le même contrôle sur la même base, dont seule la lecture des source_ref échoue.
  // 2e tour (relecture du 01/01/2027, constat 7) : trois rencontres de plus, « sans feuille » elles aussi : (f) un vrai
  // identifiant FotMob, sans source_ref ; (g) et (h) de 365Scores, au jour de la passe (05/10/2026) et au premier jour de
  // la fenêtre (05/09/2026), les deux bords de la lecture des source_ref.
  const db = openDb();
  const CAS = [
    ['a', '2026-10-03', '365:4000001', null],
    ['b', '2026-10-03', null, null],
    ['c', '2026-10-02', '365:0', null],
    ['d', '2026-10-02', '365:abc', null],
    ['e', '2026-10-02', '365:4000005', '0'],
    ['f', '2026-10-03', null, '990161'],
    ['g', '2026-10-05', '365:4000007', null],
    ['h', '2026-09-05', '365:4000008', null]
  ];
  const planter = db.prepare(
    `INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_goals, away_goals, updated_at, meta, home_id, away_id, fotmob_id, source_ref)
     VALUES (?, ?, ?, 'EFL Cup', ?, ?, 1, 0, '2026-10-05T10:00:00.000Z', '{"noSheet":1}', ?, ?, ?, ?)`
  );
  sortie.plantes = {};
  CAS.forEach(([cas, date, ref, fotmob], i) => {
    const cle = `${date}-essai-365-${cas}-dom-essai-365-${cas}-ext`;
    const nom = `Essai 365 ${cas.toUpperCase()}`;
    planter.run(cle, `essai-365-${cas}`, date, `${nom} Dom`, `${nom} Ext`, `fotmob-9901${i}1`, `fotmob-9901${i}2`, fotmob, ref);
    sortie.plantes[cas] = cle;
  });
  // 2e tour, T2-A (oui de Pierre le 01/01/2027 à 12 h 05) : les feuilles de match en retard. Sept rencontres de coupe
  // jouées (2-1), chacune avec son identifiant : cinq de 365Scores, « sans feuille » comme toute rangée de 365Scores,
  // datées d'il y a 3 jours (j3), 4 jours (j4), 2 jours (j2) et 5 jours (j5), et une d'il y a 3 jours avec ses
  // statistiques d'équipe (j3s) ; deux de FotMob, l'une « sans feuille » d'il y a 3 jours (f3), l'autre sans statistiques
  // ni « sans feuille » d'il y a 2 jours (f2).
  const FEUILLES = [
    ['j3', '2026-10-02', '365:4000103', null, '{"noSheet":1}', false],
    ['j4', '2026-10-01', '365:4000104', null, '{"noSheet":1}', false],
    ['j2', '2026-10-03', '365:4000102', null, '{"noSheet":1}', false],
    ['j5', '2026-09-30', '365:4000105', null, '{"noSheet":1}', false],
    ['j3s', '2026-10-02', '365:4000106', null, '{"noSheet":1}', true],
    ['f3', '2026-10-02', null, '990173', '{"noSheet":1}', false],
    ['f2', '2026-10-03', null, '990172', '{}', false]
  ];
  const planterFeuille = db.prepare(
    `INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_goals, away_goals, updated_at, meta, home_id, away_id, fotmob_id, source_ref)
     VALUES (?, ?, ?, 'EFL Cup', ?, ?, 2, 1, '2026-10-05T10:00:00.000Z', ?, ?, ?, ?, ?)`
  );
  const planterStats = db.prepare('INSERT INTO team_stats (match_key, side, corner_kicks) VALUES (?, ?, ?)');
  sortie.feuilles = {};
  FEUILLES.forEach(([cas, date, ref, fotmob, meta, avecStats], i) => {
    const cle = `${date}-essai-feuille-${cas}-dom-essai-feuille-${cas}-ext`;
    const nom = `Essai feuille ${cas.toUpperCase()}`;
    planterFeuille.run(cle, `essai-feuille-${cas}`, date, `${nom} Dom`, `${nom} Ext`, meta, `fotmob-9902${i}1`, `fotmob-9902${i}2`, fotmob, ref);
    if (avecStats) {
      planterStats.run(cle, 'home', 6);
      planterStats.run(cle, 'away', 3);
    }
    sortie.feuilles[cas] = cle;
  });
  const sources = await sourcesDe();
  const courts = (l) => (l ?? []).map((x) => ({ id: x.id, classe: x.classe, texte: x.texte, matchKey: x.matchKey, aVerifier: x.aVerifier }));
  const vue = (etat) => {
    const r = etat.controles.find((c) => c.cle === 'rencontres-sans-identifiant');
    const f = etat.controles.find((c) => c.cle === 'feuilles-en-retard');
    return {
      temps: Object.keys(etat.temps),
      fenetre: etat.fenetre,
      statuts: Object.fromEntries(etat.controles.map((c) => [c.cle, c.statut ?? null])),
      cles: etat.controles.map((c) => c.cle),
      sansIdentifiant: { statut: r.statut, statutLe: r.statutLe, total: r.total, parClasse: r.parClasse, constat: r.constat, constats: courts(r.constats) },
      feuilles: { libelle: f.libelle, famille: f.famille, classe: f.classe, quoi: f.quoi, statut: f.statut, total: f.total, parClasse: f.parClasse, constats: courts(f.constats) }
    };
  };
  sortie.normal = vue(await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources }));
  // La lecture des source_ref échoue, toutes les autres passent : seule cette requête est refusée.
  let refus = 0;
  const enPanne = new Proxy(db, {
    get(cible, nom) {
      if (nom === 'prepare') {
        return (sql, ...reste) => {
          if (String(sql).startsWith('SELECT match_key, source_ref FROM matches')) {
            refus++;
            throw new Error('lecture des source_ref en échec (essai)');
          }
          return cible.prepare(sql, ...reste);
        };
      }
      const v = Reflect.get(cible, nom, cible);
      return typeof v === 'function' ? v.bind(cible) : v;
    }
  });
  sortie.lectureRatee = { ...vue(await D.lancerControleQuotidien({ database: enPanne, maintenant: MAINTENANT, sources })), refus };
  closeDb();
} else if (phase === 'expliques') {
  // Lot CQ-3 (oui de Pierre le 31/12/2026) : les constats déjà expliqués, sur les écarts plantés (planterLesEcarts).
  //   p1 : sans liste, à MAINTENANT − 2 h ;
  //   p2 : une heure plus tard, la passe p1 pour précédent, avec une liste d'essai de six entrées :
  //        E1 le rouge Millwall – Bolton (garde juste), E2 une garde fausse, E3 pas encore en vigueur, E4 expirée,
  //        E5 une clé sans constat, E6 une garde vide ;
  //   p2d : la même passe avec la liste du code (par défaut), en vigueur seulement à partir du 31/12/2026 : rien à dire ;
  //   p3 : à MAINTENANT, la passe p2 pour précédent, sans liste : le constat E1 revient, avec sa date de découverte.
  // Puis la vraie passe (data/controleQuotidien.js, liste du code) lue par la vraie route, et enfin p2, gardée dans la
  // copie comme une passe la garde (data/runtime/controle-quotidien.json), lue par la vraie route GET /api/health/checks.
  const { createApp } = await imp('app.js');
  const app = createApp();
  const get = (url) => requeteExpress(app, 'GET', url);
  openDb();
  closeDb();
  sortie.jamais = await get('/api/health/checks');
  closeDb();
  const db = openDb();
  sortie.plante = await planterLesEcarts(db);
  const sources = await sourcesDe();
  const court = (x) => ({
    id: x.id,
    controle: x.controle,
    classe: x.classe,
    texte: x.texte,
    score: x.score,
    matchKey: x.matchKey,
    aVerifier: x.aVerifier,
    trouveLe: x.trouveLe,
    ...(x.expliqueMaisChange ? { expliqueMaisChange: x.expliqueMaisChange } : {}),
    ...(x.explication ? { explication: x.explication } : {})
  });
  const vue = (etat) => ({
    le: etat.le,
    feu: etat.feu,
    compte: etat.compte,
    temps: Object.keys(etat.temps),
    expliques: etat.notes?.expliques ?? null,
    vus: etat.vus,
    aVerifier: etat.aVerifier,
    controles: Object.fromEntries(
      etat.controles.map((c) => [
        c.cle,
        { statut: c.statut, statutLe: c.statutLe, total: c.total, parClasse: c.parClasse, constat: c.constat, constats: (c.constats ?? []).map(court), ...('expliques' in c ? { expliques: c.expliques.map(court) } : {}) }
      ])
    )
  });
  const p1 = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT - 2 * HEURE, sources, constatsExpliques: [] });
  const e1 = p1.controles.find((c) => c.cle === 'score-football-data').constats.find((x) => x.matchKey === sortie.plante.cas.nonExplique);
  // Les autres constats de l'essai : des constats orange pris tour à tour dans chaque contrôle (le premier de chaque
  // contrôle, puis le deuxième, …), dans l'ordre des contrôles, hors de la famille « complétude » (ses constats suivent
  // l'heure de la passe : ils changeraient d'une passe à l'autre). Sur la base d'essai, deux contrôles en ont : les
  // cartons jaunes non relevés (4) et les zéros non relevés (17).
  const oranges = p1.controles
    .filter((c) => c.cle !== 'score-football-data' && c.famille !== 'completude')
    .map((c) => (c.constats ?? []).filter((k) => k.classe === 'orange'));
  const autres = [];
  for (let rang = 0; autres.length < 4 && oranges.some((l) => l.length > rang); rang++) {
    for (const l of oranges) if (l[rang] && autres.length < 4) autres.push(l[rang]);
  }
  if (!e1 || autres.length < 4) throw new Error(`constats d'essai introuvables (E1 ${e1 ? 'trouvé' : 'absent'}, ${autres.length} constats orange)`);
  const [c2, c3, c4, c6] = autres;
  const entree = (cle, controle, garde, { le = '2026-10-01', jusquAu = '2026-11-01', sorte = 'match-arrete', mesure = null } = {}) => ({
    cle,
    controle,
    sorte,
    raison: `Raison d’essai de ${cle}.`,
    preuve: `Preuve d’essai de ${cle}.`,
    le,
    jusquAu,
    garde,
    ...(mesure ? { mesure } : {})
  });
  const LISTE = [
    entree(e1.id, e1.controle, { score: e1.score, texteContient: ['Millwall', 'football-data'] }, { sorte: 'score-confirme-espn', mesure: { requete: 'q-essai.sql', le: '2026-10-02', resultat: 'Résultat d’essai.' } }),
    entree(c2.id, c2.controle, { texteContient: 'un morceau qui n’est pas dans le texte' }),
    entree(c3.id, c3.controle, { texteContient: c3.texte.slice(0, 12) }, { le: '2026-10-06' }),
    entree(c4.id, c4.controle, { texteContient: c4.texte.slice(0, 12) }, { le: '2026-09-01', jusquAu: '2026-10-05' }),
    entree('score-football-data:2026-09-06-essai-sans-constat', 'score-football-data', { score: '1-0' }),
    entree(c6.id, c6.controle, {})
  ];
  sortie.liste = LISTE;
  sortie.choisis = { e1: court(e1), c2: court(c2), c3: court(c3), c4: court(c4), c6: court(c6) };
  const avant = ecrituresDe(db);
  const p2 = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT - HEURE, precedent: p1, sources, constatsExpliques: LISTE });
  sortie.ecrituresPendantLaPasse2 = ecrituresDe(db) - avant;
  const p2d = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT - HEURE, precedent: p1, sources });
  const p3 = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, precedent: p2, sources, constatsExpliques: [] });
  // 2e tour (relecture du 01/01/2027 : constats 1, 5 et 6, mutants M4 à M9 et X14) :
  //   p6 : à MAINTENANT − 1 h, la passe p1 pour précédent, deux entrées d'essai à garde juste et SANS mesure, sous
  //        « zeros-non-releves » (le 3e et le 4e de ses constats) : le contrôle garde ses autres constats, et le bilan n'a
  //        ni changé, ni expiré, ni sans constat, ni non contrôlé ;
  //   p5 : la liste du code (par défaut), le 02/01/2027 à 12 h UTC, où ses trois entrées valent ;
  //   p8 : la même passe, dont seule la lecture de la fenêtre est refusée : les trois entrées sont « non contrôlées ».
  const zeros = p1.controles.find((c) => c.cle === 'zeros-non-releves').constats.filter((k) => k.classe === 'orange');
  if (zeros.length < 4) throw new Error(`constats « zéros » introuvables (${zeros.length})`);
  const LISTE6 = [zeros[2], zeros[3]].map((c) => entree(c.id, c.controle, { texteContient: c.texte }));
  sortie.liste6 = LISTE6;
  sortie.choisis6 = [court(zeros[2]), court(zeros[3])];
  const p6 = await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT - HEURE, precedent: p1, sources, constatsExpliques: LISTE6 });
  const LE_02_01_2027 = Date.parse('2027-01-02T12:00:00.000Z');
  const p5 = await D.lancerControleQuotidien({ database: db, maintenant: LE_02_01_2027, sources });
  let refusFenetre = 0;
  const fenetreRefusee = new Proxy(db, {
    get(cible, nom) {
      if (nom === 'prepare') {
        return (sql, ...reste) => {
          if (String(sql) === 'SELECT match_key FROM matches WHERE date >= ? AND date <= ?') {
            refusFenetre++;
            throw new Error('lecture de la fenêtre en échec (essai)');
          }
          return cible.prepare(sql, ...reste);
        };
      }
      const v = Reflect.get(cible, nom, cible);
      return typeof v === 'function' ? v.bind(cible) : v;
    }
  });
  const p8 = await D.lancerControleQuotidien({ database: fenetreRefusee, maintenant: LE_02_01_2027, sources });
  const bref = (etat) => ({
    le: etat.le,
    expliques: etat.notes?.expliques ?? null,
    statuts: Object.fromEntries(etat.controles.map((c) => [c.cle, c.statut ?? null])),
    avecExpliques: etat.controles.filter((c) => 'expliques' in c).map((c) => c.cle)
  });
  Object.assign(sortie, { p1: vue(p1), p2: vue(p2), p2d: vue(p2d), p3: vue(p3), p6: vue(p6), p5: bref(p5), p8: { ...bref(p8), refus: refusFenetre } });
  closeDb();
  // La vraie passe (module de la passe, liste du code), puis la vraie route.
  const { executerControleQuotidien } = await imp('data/controleQuotidien.js');
  await executerControleQuotidien({ maintenant: MAINTENANT });
  closeDb();
  const reelle = await get('/api/health/checks');
  closeDb();
  sortie.passeReelle = { code: reelle.code, etat: reelle.corps?.etat ?? null, expliques: reelle.corps?.notes?.expliques ?? null, avecExpliques: (reelle.corps?.controles ?? []).filter((c) => 'expliques' in c).map((c) => c.cle) };
  // La passe p2, gardée comme une passe la garde (JSON compact), lue par la vraie route : le corps de l'écran.
  ecrireRuntime('controle-quotidien.json', JSON.stringify(p2));
  sortie.route = await get('/api/health/checks');
  closeDb();
  // 2e tour : les passes p6 et p8, gardées de même, lues par la vraie route (deux autres corps de l'écran).
  ecrireRuntime('controle-quotidien.json', JSON.stringify(p6));
  sortie.route6 = await get('/api/health/checks');
  closeDb();
  ecrireRuntime('controle-quotidien.json', JSON.stringify(p8));
  sortie.route8 = await get('/api/health/checks');
  closeDb();
} else {
  throw new Error(`phase inconnue : ${phase}`);
}

process.stdout.write(`${JSON.stringify(sortie)}\n`);
