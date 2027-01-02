/**
 * Exécuté DANS une copie de travail rangée dans un bac simulé (aides/bacSimule.mjs : preparerCopieDeBac,
 * executerDansLeBac), jamais directement :
 *   node --import garde.mjs script-tirs-vides-365.mjs <serveur de la copie> <phase>
 *
 * Lot CQ-2 (oui de Pierre le 01/01/2027 à 12 h 05) — les lignes orange « tirs laissés vides » sous « Chiffres d’équipe
 * impossibles ». Base = la copie de la base d'essai, réseau coupé, heure figée au 05/10/2026 12 h UTC (fenêtre du
 * contrôle : 05/09 → 05/10/2026). Tout ce qui est examiné est PLANTÉ dans la copie (SQL direct) ; la base d'essai n'est
 * jamais touchée. Sortie : une ligne JSON. Le script refuse de tourner s'il ne se reconnaît pas dans le bac.
 *
 * Phase :
 *   tirs-vides  onze rencontres de coupe de 365Scores plantées, chacune avec sa marque des statistiques (meta.stats365) :
 *               t1 (02/10), t3 (05/09, premier jour de la fenêtre) et t4 (05/10, jour de la passe) tracées
 *               « tirs-impossibles », le détail laissé vide ; t2 (01/10) tracée aussi, mais son détail faux encore écrit
 *               (11 tirs cadrés pour 10 tirs : le rouge demeure) ; 2e tour : t5 (20/09) tracée, aucune rangée
 *               team_stats, et t6 (12/09) tracée, deux rangées sans total des tirs (« sans-total ») ; j1 (25/09) tracée,
 *               son détail juste (« juste » : aucune ligne) ; h1 (04/09) et h2 (06/10) tracées hors de la fenêtre ;
 *               p1 propre (« ecrit », aucun motif) et p2 « vide » sans-statistiques. Puis le contrôle trois fois : base
 *               normale ; la même base dont seule la lecture des marques « tirs-impossibles » échoue ; la même base où
 *               le meta de p1 n'est plus du JSON (la fenêtre ne se lit plus : le contrôle finit quand même).
 */

import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [serveur, phase] = process.argv.slice(2);
const imp = (rel) => import(pathToFileURL(path.join(serveur, 'src', rel)).href);
const BASE = process.env.MATCH_STATS_DB;
const MAINTENANT = Date.parse('2026-10-05T12:00:00.000Z');

// Le bac doit être SIMULÉ (aides/bacSimule.mjs) : sans lui, « les sources coupées par le bac » ne seraient vraies que dans le vrai bac.
const { modeBacASable } = await imp('config/bacASable.js');
if (!modeBacASable()) throw new Error("Ce script suppose le bac à sable : le lancer par aides/bacSimule.mjs (preparerCopieDeBac, executerDansLeBac), pas par executer.");

const { openDb, closeDb, resolveDbPath } = await imp('data/db/matchStatsDb.js');
if (path.resolve(resolveDbPath()).toLowerCase() !== path.resolve(BASE).toLowerCase()) throw new Error('Base inattendue');
const D = await imp('data/db/dailyChecks.js');
const { etatDesSources } = await imp('data/sourceHealth.js');

const sortie = { phase };
const TIRS = ['total_shots', 'shots_on_goal', 'shots_off_goal', 'blocked_shots', 'shots_insidebox', 'shots_outsidebox'];
const VIDE = [15, null, null, null, 10, 5];
const JUSTE = [13, 5, 4, 4, 9, 4];

if (phase === 'tirs-vides') {
  const db = openDb();
  // [cas, date, motif, état de la marque, tirs du domicile, tirs de l'extérieur (null : aucune statistique d'équipe), buts]
  const CAS = [
    ['t1', '2026-10-02', 'tirs-impossibles', 'ecrit', VIDE, JUSTE, [1, 0]],
    ['t2', '2026-10-01', 'tirs-impossibles', 'ecrit', [10, 11, 2, 1, 6, 4], [8, 3, 3, 2, 5, 3], [1, 0]],
    ['t3', '2026-09-05', 'tirs-impossibles', 'ecrit', VIDE, JUSTE, [1, 0]],
    ['t4', '2026-10-05', 'tirs-impossibles', 'ecrit', VIDE, JUSTE, [1, 0]],
    ['h1', '2026-09-04', 'tirs-impossibles', 'ecrit', VIDE, JUSTE, [1, 0]],
    ['h2', '2026-10-06', 'tirs-impossibles', 'ecrit', VIDE, JUSTE, [null, null]],
    ['p1', '2026-10-02', null, 'ecrit', [15, 4, 6, 5, 10, 5], JUSTE, [1, 0]],
    ['p2', '2026-10-02', 'sans-statistiques', 'vide', null, null, [1, 0]],
    ['t5', '2026-09-20', 'tirs-impossibles', 'ecrit', null, null, [1, 0]],
    ['t6', '2026-09-12', 'tirs-impossibles', 'ecrit', [null, 4, 6, 5, 10, 5], [null, 3, 3, 2, 5, 3], [1, 0]],
    ['j1', '2026-09-25', 'tirs-impossibles', 'ecrit', [15, 4, 6, 5, 10, 5], JUSTE, [1, 0]]
  ];
  const planter = db.prepare(
    `INSERT INTO matches (match_key, match_id, date, league, home_name, away_name, home_goals, away_goals, updated_at, meta, home_id, away_id, fotmob_id, source_ref)
     VALUES (?, ?, ?, 'EFL Cup', ?, ?, ?, ?, '2026-10-05T10:00:00.000Z', ?, ?, ?, NULL, ?)`
  );
  const planterTirs = db.prepare(`INSERT INTO team_stats (match_key, side, ${TIRS.join(', ')}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  sortie.plantes = {};
  sortie.noms = {};
  CAS.forEach(([cas, date, motif, etat, dom, ext, [bd, be]], i) => {
    const cle = `${date}-essai-tirs-${cas}-dom-essai-tirs-${cas}-ext`;
    const nom = `Essai tirs ${cas.toUpperCase()}`;
    const gameId = 4100001 + i;
    const meta = JSON.stringify({ noSheet: 1, stats365: { etat, motif, essais: 1, le: '2026-10-05T09:00:00.000Z', gameId, revision: 2 } });
    planter.run(cle, `essai-tirs-${cas}`, date, `${nom} Dom`, `${nom} Ext`, bd, be, meta, `fotmob-9903${i}1`, `fotmob-9903${i}2`, `365:${gameId}`);
    if (dom) planterTirs.run(cle, 'home', ...dom);
    if (ext) planterTirs.run(cle, 'away', ...ext);
    sortie.plantes[cas] = cle;
    sortie.noms[cas] = [`${nom} Dom`, `${nom} Ext`];
  });
  const sources = await etatDesSources({ maintenant: MAINTENANT, config: null });
  const courts = (l) => (l ?? []).map((x) => ({ id: x.id, classe: x.classe, texte: x.texte, matchKey: x.matchKey, date: x.date, aVerifier: x.aVerifier, familles: x.familles }));
  const vue = (etat) => {
    const c = etat.controles.find((x) => x.cle === 'chiffres-equipe');
    return {
      temps: Object.keys(etat.temps),
      statuts: Object.fromEntries(etat.controles.map((x) => [x.cle, x.statut ?? null])),
      cles: etat.controles.map((x) => x.cle),
      chiffres: { libelle: c.libelle, famille: c.famille, classe: c.classe, statut: c.statut, raisonNonFait: c.raisonNonFait ?? null, statutLe: c.statutLe, total: c.total, parClasse: c.parClasse, constats: courts(c.constats) }
    };
  };
  sortie.normal = vue(await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources }));
  // La lecture des marques « tirs-impossibles » échoue, toutes les autres passent : seule cette requête est refusée.
  let refus = 0;
  const enPanne = new Proxy(db, {
    get(cible, nom) {
      if (nom === 'prepare') {
        return (sql, ...reste) => {
          if (String(sql).includes("'$.stats365.motif'")) {
            refus++;
            throw new Error('lecture des marques des statistiques en échec (essai)');
          }
          return cible.prepare(sql, ...reste);
        };
      }
      const v = Reflect.get(cible, nom, cible);
      return typeof v === 'function' ? v.bind(cible) : v;
    }
  });
  sortie.lectureRatee = { ...vue(await D.lancerControleQuotidien({ database: enPanne, maintenant: MAINTENANT, sources })), refus };
  // Un meta qui n'est plus du JSON, dans la fenêtre : la fenêtre ne se lit plus (comme avant le lot) ; le contrôle finit.
  db.prepare("UPDATE matches SET meta = '{pas du json' WHERE match_key = ?").run(sortie.plantes.p1);
  sortie.metaIllisible = vue(await D.lancerControleQuotidien({ database: db, maintenant: MAINTENANT, sources }));
  closeDb();
} else {
  throw new Error(`phase inconnue : ${phase}`);
}

process.stdout.write(`${JSON.stringify(sortie)}\n`);
