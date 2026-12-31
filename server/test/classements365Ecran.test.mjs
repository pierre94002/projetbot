/**
 * Lot D-2b (14/12/2026), conception D v2 § 4.6 et additif v3 B20 et B18 (T80) — L'ÉCRAN des classements officiels repris de
 * 365Scores : la phrase de provenance et la pastille de pénalité (ui/src/utils/provenanceClassement.js, StandingsTable.vue),
 * les appelants de StandingsTable, le contrôleur (/api/standings) et les textes de l'alerte (ui/src/utils/alerteClassements365.js,
 * RefreshStatusPanel.vue).
 * SANS BASE, sans réseau, sans rien écrire : des modules purs, le TEXTE de fichiers .vue, et le contrôleur appelé avec une
 * provenance FABRIQUÉE (jamais la base : `provenanceDeLaTableMontree` reçoit sa provenance en paramètre).
 *   sh essais-tmp/d2/lancer.sh <sortie.txt> server/test/classements365Ecran.test.mjs      (depuis …\pistes\p-365)
 * Règle de séance (lancement D-2b, § 1) : l'écran ne dit jamais « FotMob » pour une table marquée 365Scores, ni la date du jour
 * pour une table qui n'a pas été relevée ce jour.
 * Témoins :
 *   T36 — la pastille de pénalité : −4 → « −4 » (vrai signe moins), 4 → « −4 », 0 et null → rien ; StandingsTable.vue l'emploie.
 *   T46b — le côté contrôleur et écran de T46 : la provenance d'une base SANS la table des marques (elle répond FotMob, à la
 *         date de CETTE table) → source « fotmob », libellé « FotMob », la date de la table, phrase « (FotMob) » ; jumeau : une
 *         provenance qui lève → ni source ni date, et jamais « FotMob ».
 *   T80 — alerteClassements365.js : un texte par code de MOTIFS_CLASSEMENTS_365 (dont « echec »), un code inconnu → texte de
 *         repli ; l'issue « retard-365 » et « echec » ; les détails essaisEnEchec, relusEnRetard, retenues en mots simples ;
 *         la phrase et les lignes de la note.
 *   T84 — la phrase : 365Scores ; 365Scores vérifiée un autre jour ; FotMob « identique chez 365Scores le … » ; sourceLabel
 *         nul : jamais « FotMob » ; le jour est celui de Paris.
 *   T85 — les appelants : chaque <StandingsTable (et <ExpectedPointsTable) qui reçoit `official` passe `:source-label` (et
 *         `:verified-at`), dans MatchesView.vue, LeagueStandingsPanel.vue, ExpectedPointsTable.vue, SeasonCalendarView.vue ;
 *         StandingsTable.vue n'écrit plus « FotMob » en dur ; ExpectedPointsTable.vue non plus.
 *   T130 — le contrôleur : la provenance de la table MONTRÉE (sa source, SA date, sa vérification), demandée par sa clé
 *         (compétition, saison, table) ; une table calculée n'en demande pas ; une provenance nulle → ni source ni date.
 *   T132 — RefreshStatusPanel.vue : la note de l'alerte est dans des blocs marqués ; blocs retirés, le fichier d'avant le lot
 *         à l'octet.
 * Lot D-2c (14/12/2026, corrections de la relecture Fable du lot D-2b) :
 *   T80 — (V) la liste des issues est lue dans le code du serveur, les quatre arrêts du client compris ; (D, X) attendus
 *         de la phrase et de l'heure changés (« 0 h 31 »).
 *   T150 — (C) la note compte les compétitions, pas les lignes. Jumeau : deux compétitions → « 2 ».
 *   T151 — (D) la phrase fixe est vraie pour tous les motifs ; les lignes « pour information » (table mise à jour, à vérifier)
 *          sont dites à part. Jumeau : la même compétition refusée aussi → « à regarder ».
 *   T152 — (X) une ligne « pas-relu » : le texte du serveur seul (sans le libellé redit) ; une seule façon d'écrire l'heure,
 *          celle du serveur. Jumeau : sans texte du serveur, le libellé revient.
 *   T161 — (S) une provenance qui lève laisse une trace au journal (compétition, saison, table, message), une fois par clé.
 *          Jumeau : une provenance lue ou nulle → aucune trace.
 * Lot D-2d (14/12/2026, corrections de la relecture Fable du lot D-2c) :
 *   T80 — (AB) la liste des issues est la liste FIGÉE exportée par le serveur (ISSUES_ECRITES_CLASSEMENTS_365), plus un
 *         motif de texte ; T176 (classements365Etape) vérifie que toute issue écrite par une passe y est.
 *   T150, T151 — (Z, AA) attendus changés : la phrase sans le préfixe (il est dans le titre), la phrase neutre.
 *   T178 — (Z, AA) le titre calculé (« pour information » quand toutes les compétitions le sont), la phrase sans préfixe et
 *          neutre, le panneau qui prend le titre calculé dans ses blocs marqués. Jumeau : une compétition à regarder.
 * Lot D-3 (15/12/2026, Y côté écran, question 1 du lot D-2d) :
 *   T80 — attendu changé : le détail « retenues » est daté comme le texte de l'étape, « Retenue jusqu’au 11/12 » (le
 *         lendemain de `details.jourParis`) ; jumeaux : sans `jourParis`, ou un jour illisible → « Retenue jusqu’au
 *         lendemain de la passe » ; le 31/12 → « 01/01 ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Lot D-2d (constat AB) : + la liste figée des issues que le serveur écrit.
import { MOTIFS_CLASSEMENTS_365, heureDeParis365, ISSUES_ECRITES_CLASSEMENTS_365 } from '../src/data/sources365/classements365.js';

globalThis.fetch = async () => {
  throw new Error('classements365Ecran.test : aucun réseau');
};

const ICI = path.dirname(fileURLToPath(import.meta.url));
const CODE = path.resolve(ICI, '..', '..');
const UI = path.join(CODE, 'ui', 'src');
const P = await import(pathToFileURL(path.join(UI, 'utils', 'provenanceClassement.js')).href);
const A = await import(pathToFileURL(path.join(UI, 'utils', 'alerteClassements365.js')).href);
// Le contrôleur : importé seulement (aucune de ses routes n'est appelée : elles ouvriraient la base).
const C = await import('../src/api/controllers/standings.controller.js');

const MOINS = String.fromCharCode(0x2212); // « − », le signe moins de la pastille (jamais le tiret « - »)
const lireUi = (rel) => fs.readFileSync(path.join(UI, ...rel.split('/')), 'utf8');
const sha1 = (t) => crypto.createHash('sha1').update(t, 'utf8').digest('hex');

// Des instants FABRIQUÉS : D écrit à 0 h 31 de Paris le 10/12 (23 h 31 UTC le 09/12) ; FotMob a relevé le 30/11.
const ECRITE_PAR_D = '2026-12-09T23:31:00.000Z';
const LE_30_11 = '2026-11-30T22:30:43.329Z';
const VERIFIEE_LE_13 = '2026-12-12T23:40:00.000Z';

/** Les balises <Nom …> d'un texte .vue : une Map par balise (attribut → valeur, ou true sans valeur). */
function balises(texte, nom) {
  const out = [];
  const re = new RegExp(`<${nom}\\b`, 'g');
  for (let m = re.exec(texte); m; m = re.exec(texte)) {
    let i = m.index + m[0].length;
    const attributs = new Map();
    for (;;) {
      while (/\s/.test(texte[i])) i++;
      if (texte.startsWith('/>', i) || texte[i] === '>') break;
      const a = /^[^\s=/>]+/.exec(texte.slice(i));
      assert.ok(a, `balise ${nom} illisible`);
      i += a[0].length;
      let valeur = true;
      if (texte[i] === '=') {
        const q = texte[i + 1];
        const fin = texte.indexOf(q, i + 2);
        valeur = texte.slice(i + 2, fin);
        i = fin + 1;
      }
      attributs.set(a[0], valeur);
    }
    out.push(attributs);
  }
  return out;
}

/** Tous les fichiers .vue de ui/src (chemins depuis ui/src, « / »). */
function fichiersVue(dossier = UI, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...fichiersVue(path.join(dossier, e.name), rel));
    else if (e.name.endsWith('.vue')) out.push(rel);
  }
  return out;
}

// Lot D-2d (constat AB) : la lecture des issues dans le code du serveur par des motifs de texte (issuesDuServeur, lot D-2c)
// est retirée : T80 lit la liste figée ISSUES_ECRITES_CLASSEMENTS_365 que le serveur exporte (classements365.js).

/** Une règle d'écran pure : ses seuls imports sont d'autres règles du même dossier ; ni Vue, ni réseau, ni navigateur. */
function regleePure(nom) {
  const texte = lireUi(`utils/${nom}`);
  for (const m of texte.matchAll(/^\s*import\s[^;]*?from\s+'([^']+)'/gm)) assert.match(m[1], /^\.\/[A-Za-z0-9]+\.js$/, `${nom} importe « ${m[1]} »`);
  assert.doesNotMatch(texte, /\bfetch\(|\bdocument\.|\bwindow\.|localStorage|from 'vue'|from 'pinia'/, `${nom} : ni effet de bord ni Vue`);
}

// ---------------------------------------------------------------------------------------------------------------------

test('T36. La pastille de pénalité : « −N » avec le vrai signe moins, quel que soit le signe rangé ; rien pour 0 ou null', () => {
  regleePure('provenanceClassement.js');
  assert.equal(P.texteDeduction(-4), `${MOINS}4`, '−4 : la pastille dit « −4 »');
  assert.equal(P.texteDeduction(4), `${MOINS}4`, '4 (signe d’avant D) : la pastille dit aussi « −4 »');
  assert.equal(P.texteDeduction(-6), `${MOINS}6`);
  assert.equal(P.texteDeduction('-3'), `${MOINS}3`, 'un nombre en texte est lu');
  for (const rien of [0, -0, null, undefined, '', 'x', Number.NaN]) assert.equal(P.texteDeduction(rien), '', `pas de pastille pour ${String(rien)}`);
  assert.notEqual(P.texteDeduction(-4), '-4', 'jamais le tiret « - »');
  // StandingsTable.vue l'emploie (l'ancienne expression montrait « 4 » sans signe pour −4).
  const t = lireUi('components/matches/StandingsTable.vue');
  assert.match(t, /v-if="texteDeduction\(row\.deduction\)"/, 'la pastille ne paraît que si texteDeduction dit quelque chose');
  assert.match(t, /\{\{ texteDeduction\(row\.deduction\) \}\}/, 'la pastille montre texteDeduction');
  assert.doesNotMatch(t, /row\.deduction > 0 \? '−' : ''/, 'l’ancienne expression a disparu');
  assert.match(t, /import \{[^}]*texteDeduction[^}]*\} from '@\/utils\/provenanceClassement\.js';/);
});

test('T84. La phrase de provenance : 365Scores ; vérifiée un autre jour ; FotMob identique chez 365Scores ; sans source, jamais « FotMob »', () => {
  regleePure('provenanceClassement.js');
  const saison = '2026-27';
  // Le jour de Paris, pas celui du fuseau de la machine : 23 h 31 UTC le 09/12 = le 10/12 à Paris ; l'été, UTC + 2.
  assert.equal(P.jourDeParisClassement(ECRITE_PAR_D), '10/12/2026');
  assert.equal(P.jourDeParisClassement('2026-07-13T22:30:00.000Z'), '14/07/2026');
  assert.equal(P.jourDeParisClassement(LE_30_11), '30/11/2026');
  for (const rien of [null, undefined, '', 'pas une date']) assert.equal(P.jourDeParisClassement(rien), null);
  // 1. Écrite par D (365Scores).
  assert.equal(
    P.phraseDeProvenance({ official: true, sourceLabel: '365Scores', seasonLabel: saison, fetchedAt: ECRITE_PAR_D, verifiedAt: null }),
    'Classement officiel (365Scores) — saison 2026-27, relevé le 10/12/2026'
  );
  // … vérifiée le même jour de Paris : rien de plus ; un autre jour : « , vérifié le … ».
  assert.equal(
    P.phraseDeProvenance({ official: true, sourceLabel: '365Scores', seasonLabel: saison, fetchedAt: ECRITE_PAR_D, verifiedAt: '2026-12-10T09:00:00.000Z' }),
    'Classement officiel (365Scores) — saison 2026-27, relevé le 10/12/2026'
  );
  // 2. Vérifiée un autre jour.
  assert.equal(
    P.phraseDeProvenance({ official: true, sourceLabel: '365Scores', seasonLabel: saison, fetchedAt: ECRITE_PAR_D, verifiedAt: VERIFIEE_LE_13 }),
    'Classement officiel (365Scores) — saison 2026-27, relevé le 10/12/2026, vérifié le 13/12/2026'
  );
  // 3. Une table de FotMob trouvée identique par D (marque « fotmob », jamais réécrite).
  assert.equal(
    P.phraseDeProvenance({ official: true, sourceLabel: 'FotMob', seasonLabel: saison, fetchedAt: LE_30_11, verifiedAt: ECRITE_PAR_D }),
    'Classement officiel (FotMob) — saison 2026-27, relevé le 30/11/2026, identique chez 365Scores le 10/12/2026'
  );
  assert.equal(
    P.phraseDeProvenance({ official: true, sourceLabel: 'FotMob', seasonLabel: saison, fetchedAt: LE_30_11, verifiedAt: null }),
    'Classement officiel (FotMob) — saison 2026-27, relevé le 30/11/2026'
  );
  // 4. Sans source connue (erreur de provenance) : jamais « FotMob », jamais de parenthèses vides.
  const sans = P.phraseDeProvenance({ official: true, sourceLabel: null, seasonLabel: saison, fetchedAt: ECRITE_PAR_D, verifiedAt: null });
  assert.equal(sans, 'Classement officiel — saison 2026-27, relevé le 10/12/2026');
  assert.equal(P.phraseDeProvenance({ official: true, seasonLabel: saison }), 'Classement officiel — saison 2026-27');
  assert.equal(P.phraseDeProvenance({ official: true }), 'Classement officiel');
  for (const p of [sans, P.phraseDeProvenance({ official: true, seasonLabel: saison })]) assert.doesNotMatch(p, /FotMob|\(\)/);
  // La table calculée : la phrase d'avant, telle quelle.
  assert.equal(
    P.phraseDeProvenance({ official: false, sourceLabel: 'FotMob', seasonLabel: saison, fetchedAt: ECRITE_PAR_D }),
    'Classement calculé sur les résultats du magasin — saison 2026-27 — sans pénalités ni départages du règlement'
  );
  // La note du rang réel (ExpectedPointsTable.vue) : la source de la table, ou aucune.
  assert.equal(P.noteDuRangOfficiel('365Scores'), 'Rang réel : celui du classement officiel (365Scores).');
  assert.equal(P.noteDuRangOfficiel('FotMob'), 'Rang réel : celui du classement officiel (FotMob).');
  assert.equal(P.noteDuRangOfficiel(null), 'Rang réel : celui du classement officiel.');
});

test('T85. Les appelants passent la source et la vérification de la table montrée ; plus aucun « FotMob » en dur', () => {
  // StandingsTable.vue : deux propriétés de plus, nulles par défaut (jamais « FotMob »), et la phrase du module pur.
  const st = lireUi('components/matches/StandingsTable.vue');
  assert.match(st, /sourceLabel: \{ type: String, default: null \}/, 'sourceLabel, nul par défaut');
  assert.match(st, /verifiedAt: \{ type: String, default: null \}/, 'verifiedAt, nul par défaut');
  assert.match(st, /phraseDeProvenance\(\{ official: props\.official, sourceLabel: props\.sourceLabel, seasonLabel: props\.seasonLabel, fetchedAt: props\.fetchedAt, verifiedAt: props\.verifiedAt \}\)/);
  assert.doesNotMatch(st, /Classement officiel \(FotMob\)/, 'plus de « (FotMob) » en dur');
  // Les quatre fichiers de la consigne.
  const fichiers = {
    'views/MatchesView.vue': { standings: 1, attendus: 0 },
    'components/matches/LeagueStandingsPanel.vue': { standings: 1, attendus: 1 },
    'components/matches/ExpectedPointsTable.vue': { standings: 0, attendus: 0 },
    'views/SeasonCalendarView.vue': { standings: 0, attendus: 0 }
  };
  for (const [f, n] of Object.entries(fichiers)) {
    const t = lireUi(f);
    const st2 = balises(t, 'StandingsTable');
    const ep = balises(t, 'ExpectedPointsTable');
    assert.equal(st2.length, n.standings, `${f} : ${n.standings} <StandingsTable attendue(s)`);
    assert.equal(ep.length, n.attendus, `${f} : ${n.attendus} <ExpectedPointsTable attendue(s)`);
    for (const b of st2) {
      assert.ok(b.has(':official'), `${f} : <StandingsTable sans :official`);
      assert.ok(b.has(':source-label'), `${f} : <StandingsTable sans :source-label`);
      assert.ok(b.has(':verified-at'), `${f} : <StandingsTable sans :verified-at`);
    }
    for (const b of ep) {
      if (b.has(':official')) assert.ok(b.has(':source-label'), `${f} : <ExpectedPointsTable officielle sans :source-label`);
    }
  }
  // MatchesView.vue garde la source et la vérification de la réponse (sinon :source-label vaudrait toujours undefined).
  const mv = lireUi('views/MatchesView.vue');
  assert.match(mv, /sourceLabel: result\.sourceLabel \?\? null/);
  assert.match(mv, /verifiedAt: result\.verifiedAt \?\? null/);
  const [bmv] = balises(mv, 'StandingsTable');
  assert.equal(bmv.get(':source-label'), 'standings.sourceLabel');
  assert.equal(bmv.get(':verified-at'), 'standings.verifiedAt');
  // LeagueStandingsPanel.vue lit la réponse elle-même.
  const lp = lireUi('components/matches/LeagueStandingsPanel.vue');
  const [blp] = balises(lp, 'StandingsTable');
  assert.equal(blp.get(':source-label'), 'etat.data?.sourceLabel ?? null');
  assert.equal(blp.get(':verified-at'), 'etat.data?.verifiedAt ?? null');
  assert.equal(balises(lp, 'ExpectedPointsTable')[0].get(':source-label'), 'etat.data?.sourceLabel ?? null');
  // ExpectedPointsTable.vue : la note du rang réel dit la source reçue, jamais « FotMob » en dur.
  const ep = lireUi('components/matches/ExpectedPointsTable.vue');
  assert.match(ep, /sourceLabel: \{ type: String, default: null \}/);
  assert.match(ep, /noteDuRangOfficiel\(props\.sourceLabel\)/);
  assert.doesNotMatch(ep, /classement officiel FotMob/i);
  // SeasonCalendarView.vue : le classement vient de LeagueStandingsPanel, qui lit la provenance lui-même ; rien à passer.
  const sc = lireUi('views/SeasonCalendarView.vue');
  const [bsc] = balises(sc, 'LeagueStandingsPanel');
  assert.ok(bsc && !bsc.has(':official'), 'SeasonCalendarView ne passe pas de table officielle');
  // Tout l'écran : aucune autre <StandingsTable officielle sans sa source (un appelant ajouté plus tard serait vu).
  for (const f of fichiersVue()) {
    for (const b of balises(lireUi(f), 'StandingsTable')) {
      if (b.has(':official')) assert.ok(b.has(':source-label') && b.has(':verified-at'), `${f} : <StandingsTable officielle sans sa provenance`);
    }
  }
});

test('T46b. Base sans la table des marques : le contrôleur dit FotMob, à la date de CETTE table ; une provenance en erreur ne dit ni source ni date', () => {
  assert.equal(typeof C.provenanceDeLaTableMontree, 'function', 'provenanceDeLaTableMontree exportée par le contrôleur');
  // Ce que provenanceDesClassements rend sur une base d'avant D (T46) : « fotmob », la date de la table.
  const standings = { official: true, season: 2026, seasonLabel: '2026-27', table: 'Apertura', fetchedAt: ECRITE_PAR_D, source: 'fotmob' };
  const fotmob = () => ({ source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: null });
  const r = C.provenanceDeLaTableMontree(standings, 'Liga MX - Mexico', { provenance: fotmob });
  assert.deepEqual(r, { source: 'fotmob', sourceLabel: 'FotMob', fetchedAt: LE_30_11, verifiedAt: null });
  const reponse = { ...standings, ...r };
  assert.equal(
    P.phraseDeProvenance({ official: reponse.official, sourceLabel: reponse.sourceLabel, seasonLabel: reponse.seasonLabel, fetchedAt: reponse.fetchedAt, verifiedAt: reponse.verifiedAt }),
    'Classement officiel (FotMob) — saison 2026-27, relevé le 30/11/2026',
    'la date de CETTE table (30/11), pas la plus récente de la compétition (10/12)'
  );
  // Jumeau : toute autre erreur de provenance → ni source, ni date ; la phrase ne dit jamais « FotMob ».
  const enErreur = () => {
    throw new Error('SQLITE_BUSY: database is locked');
  };
  const e = C.provenanceDeLaTableMontree(standings, 'Liga MX - Mexico', { provenance: enErreur });
  assert.deepEqual(e, { source: null, sourceLabel: null, fetchedAt: null, verifiedAt: null });
  const phrase = P.phraseDeProvenance({ official: true, sourceLabel: e.sourceLabel, seasonLabel: '2026-27', fetchedAt: e.fetchedAt, verifiedAt: e.verifiedAt });
  assert.equal(phrase, 'Classement officiel — saison 2026-27');
  assert.doesNotMatch(phrase, /FotMob|relevé/);
});

test('T130. Le contrôleur : la provenance de la table MONTRÉE (sa source, SA date) ; une table calculée n’en demande pas', () => {
  const demandes = [];
  const provenance = (cle) => {
    demandes.push(cle);
    return { source: '365scores', libelle: '365Scores', releveLe: ECRITE_PAR_D, verifieLe: VERIFIEE_LE_13 };
  };
  // La réponse de standingsService : la date la plus récente de la compétition et « fotmob » en dur (matchStatsRead.js).
  const standings = { official: true, season: 2026, table: 'Clausura', fetchedAt: '2026-12-13T23:10:00.000Z', source: 'fotmob' };
  const r = C.provenanceDeLaTableMontree(standings, 'Liga MX - Mexico', { provenance });
  assert.deepEqual(demandes, [{ league: 'Liga MX - Mexico', season: 2026, table: 'Clausura' }], 'demandée par la clé de la table montrée');
  assert.deepEqual(r, { source: '365scores', sourceLabel: '365Scores', fetchedAt: ECRITE_PAR_D, verifiedAt: VERIFIEE_LE_13 });
  assert.notEqual(r.fetchedAt, standings.fetchedAt, 'jamais la date la plus récente de la compétition');
  // La provenance ne trouve pas la table (une course) : ni source ni date.
  assert.deepEqual(C.provenanceDeLaTableMontree(standings, 'Liga MX - Mexico', { provenance: () => null }), { source: null, sourceLabel: null, fetchedAt: null, verifiedAt: null });
  // Une table calculée sur le magasin : rien demandé, rien changé.
  const n = demandes.length;
  assert.deepEqual(C.provenanceDeLaTableMontree({ official: false, season: 2026, table: 'Calculé sur les résultats' }, 'Liga MX - Mexico', { provenance }), {});
  assert.equal(demandes.length, n, 'aucune provenance demandée pour une table calculée');
  // getStandings l'emploie, APRÈS la réponse de standingsService (ses champs remplacent « fotmob » et la date maximale).
  const texte = fs.readFileSync(path.join(CODE, 'server', 'src', 'api', 'controllers', 'standings.controller.js'), 'utf8');
  const corps = texte.slice(texte.indexOf('export async function getStandings'));
  assert.match(corps, /res\.json\(\{\s*\.\.\.standings,\s*\.\.\.provenanceDeLaTableMontree\(standings, league\),/);
});

test('T80. Les textes de l’alerte : un par motif (echec compris), un repli pour un code inconnu ; retard-365 et les détails en mots simples', () => {
  regleePure('alerteClassements365.js');
  const repliMotif = (code) => `motif inconnu : « ${code} »`;
  assert.ok(MOTIFS_CLASSEMENTS_365.includes('echec') && MOTIFS_CLASSEMENTS_365.includes('pas-relu'));
  for (const code of MOTIFS_CLASSEMENTS_365) {
    const t = A.texteMotifClassements365(code);
    assert.equal(typeof t, 'string', `${code} : un texte`);
    assert.ok(t.length >= 10, `${code} : un vrai texte (« ${t} »)`);
    assert.notEqual(t, repliMotif(code), `${code} : le texte de repli`);
    assert.equal(A.MOTIFS_ALERTE_CLASSEMENTS_365[code], t);
  }
  // Rien de plus que les codes du serveur (une faute de frappe d'un côté serait vue).
  assert.deepEqual(Object.keys(A.MOTIFS_ALERTE_CLASSEMENTS_365).sort(), [...MOTIFS_CLASSEMENTS_365].sort());
  assert.equal(A.texteMotifClassements365('xyz'), repliMotif('xyz'));
  assert.equal(A.texteMotifClassements365(undefined), repliMotif('?'));
  // Les issues que l'écran doit savoir dire, dont « echec » et « retard-365 » (lot D-2a-b). Lot D-2c (constat V) : la liste
  // est LUE dans le code du serveur, plus recopiée à la main ; les quatre arrêts du client compris. Lot D-2d (constat AB) :
  // plus de lecture du code par des motifs de texte : la liste FIGÉE que le serveur exporte (ISSUES_ECRITES_CLASSEMENTS_365,
  // classements365.js) ; l'essai d'étape T176 vérifie que toute issue écrite par une passe y est.
  const issues = new Set(ISSUES_ECRITES_CLASSEMENTS_365);
  assert.ok(Object.isFrozen(ISSUES_ECRITES_CLASSEMENTS_365), 'la liste du serveur est figée');
  // Lot D-6a : attendu changé (avant : la liste sans « retard-magasin » ni « magasin-requis », les deux issues de la règle (f)).
  for (const connue of ['ecrite', 'identique', 'verifiee', 'refusee', 'en-retard', 'vues-requises', 'en-cours', 'vide', 'vide-hors-saison', 'panne', 'table-changee', 'echec', 'retard-365', 'sautee', 'magasin', 'forme', 'introuvable', 'parametre', 'acces-refuse', 'limite', 'ferme', 'budget', 'retard-magasin', 'magasin-requis']) {
    assert.ok(issues.has(connue), `issue ${connue} dans la liste du serveur`);
  }
  for (const issue of issues) {
    const t = A.texteIssueClassements365(issue);
    assert.ok(typeof t === 'string' && t.length >= 5 && !t.startsWith('issue inconnue'), `issue ${issue} : un texte`);
  }
  // Lot D-6a : attendu changé (avant : /365Scores n’a pas encore compté/) : le texte neutre de la règle (f) (M2-4).
  assert.match(A.texteIssueClassements365('retard-365'), /365Scores compte moins de matchs que nos résultats/);
  assert.match(A.texteIssueClassements365('echec'), /erreur/i);
  assert.equal(A.texteIssueClassements365('xyz'), 'issue inconnue : « xyz »');
  // Les détails de l'étape (lot D-2a-b), en mots simples.
  const details = {
    jourParis: '2026-12-10',
    essaisEnEchec: { 'Liga MX - Mexico': { jour: '2026-12-10', n: 2 } },
    relusEnRetard: { 'Premier League - England': { jour: '2026-12-10', n: 1 } },
    retenues: ['Liga MX - Mexico']
  };
  // Lot D-3 (Y, côté écran) : attendu changé (avant : « Retenue jusqu’à demain », faux dès le lendemain de la passe) : daté
  // comme le texte de l'étape, le lendemain du jour de Paris de la passe (`details.jourParis`).
  // Lot D-6a : attendu changé (avant : « Relue alors que 365Scores n’avait pas encore compté son dernier match : … ») (M2-4).
  assert.deepEqual(A.detailsClassements365(details), [
    'Retenue jusqu’au 11/12 : Liga MX - Mexico.',
    'Échecs du jour : Liga MX - Mexico (2).',
    'Relue alors qu’un match manquait d’un côté (chez 365Scores ou dans nos résultats) : Premier League - England (1).'
  ]);
  // Jumeaux (lot D-3, Y) : sans `jourParis`, ou un jour illisible (mauvaise forme, jour qui n'existe pas, pas un texte) →
  // « Retenue jusqu’au lendemain de la passe » ; le 31/12 → le 01/01 ; les autres sortes ne changent pas.
  const retenue = (jourParis) => A.detailsClassements365({ ...(jourParis === undefined ? {} : { jourParis }), retenues: ['Liga MX - Mexico'] });
  for (const illisible of [undefined, null, '', '10/12/2026', '2026-12-1', '2026-13-01', '2026-02-30', 20261210, { jour: '2026-12-10' }]) {
    assert.deepEqual(retenue(illisible), ['Retenue jusqu’au lendemain de la passe : Liga MX - Mexico.'], `jourParis ${JSON.stringify(illisible)}`);
  }
  assert.deepEqual(retenue('2026-12-31'), ['Retenue jusqu’au 01/01 : Liga MX - Mexico.'], 'le 31/12');
  assert.deepEqual(retenue('2028-02-28'), ['Retenue jusqu’au 29/02 : Liga MX - Mexico.'], 'année bissextile');
  const sansJour = { ...details };
  delete sansJour.jourParis;
  // Lot D-6a : attendu changé (avant : « Relue alors que 365Scores n’avait pas encore compté son dernier match : … ») (M2-4).
  assert.deepEqual(A.detailsClassements365(sansJour), [
    'Retenue jusqu’au lendemain de la passe : Liga MX - Mexico.',
    'Échecs du jour : Liga MX - Mexico (2).',
    'Relue alors qu’un match manquait d’un côté (chez 365Scores ou dans nos résultats) : Premier League - England (1).'
  ]);
  assert.deepEqual(A.detailsClassements365({ jourParis: '2026-12-10' }), [], 'un jour sans retenue : rien');
  assert.deepEqual(A.detailsClassements365({}), []);
  assert.deepEqual(A.detailsClassements365(null), []);
  for (const cle of ['essaisEnEchec', 'relusEnRetard', 'retenues']) assert.ok(String(A.DETAILS_CLASSEMENTS_365[cle] ?? '').length >= 10, `détail ${cle} : un texte`);
  // La note : la phrase et les lignes (le texte de chaque ligne est celui du serveur, son motif en mots simples devant).
  const valeur = {
    depuis: ECRITE_PAR_D,
    lignes: [
      { league: 'Liga MX - Mexico', motif: 'echec', texte: 'Erreur pendant l’écriture : disque plein.', depuis: ECRITE_PAR_D },
      { league: 'Venezuela - Primera', motif: 'sans-depart', texte: 'Deux tables possibles.', depuis: LE_30_11 },
      { league: 'Xyz', motif: 'nouveau-motif', texte: 'Texte du serveur.', depuis: ECRITE_PAR_D }
    ],
    updatedAt: ECRITE_PAR_D
  };
  // Lot D-2c : la phrase fixe est vraie pour tous les motifs (constat D) ; l'heure s'écrit comme celle du serveur, « 0 h 31 »
  // (constat X) ; chaque ligne dit si elle est « pour information ». Lot D-2d (constat AA, attendus changés) : le préfixe
  // « Classements officiels (365Scores) : » n'est plus redit dans la phrase (il est dans le titre).
  assert.equal(
    A.texteAlerteClassements365(valeur),
    '3 compétitions à regarder, depuis le 10/12 à 0 h 31. Rien de faux n’est écrit : une compétition refusée, en panne ou pas relue garde sa table d’avant, avec sa vraie date.'
  );
  assert.deepEqual(A.lignesAlerteClassements365(valeur), [
    { cle: 'Liga MX - Mexico|echec', league: 'Liga MX - Mexico', libelle: A.texteMotifClassements365('echec'), texte: 'Erreur pendant l’écriture : disque plein.', information: false, depuis: '10/12 à 0 h 31' },
    { cle: 'Venezuela - Primera|sans-depart', league: 'Venezuela - Primera', libelle: A.texteMotifClassements365('sans-depart'), texte: 'Deux tables possibles.', information: false, depuis: '30/11 à 23 h 30' },
    { cle: 'Xyz|nouveau-motif', league: 'Xyz', libelle: 'motif inconnu : « nouveau-motif »', texte: 'Texte du serveur.', information: false, depuis: '10/12 à 0 h 31' }
  ]);
  const une = { ...valeur, lignes: valeur.lignes.slice(0, 1), depuis: ECRITE_PAR_D };
  assert.match(A.texteAlerteClassements365(une), /^1 compétition à regarder, depuis le 10\/12 à 0 h 31\./);
  for (const rien of [null, undefined, 'x', { lignes: [] }, { depuis: ECRITE_PAR_D }]) {
    assert.equal(A.texteAlerteClassements365(rien), null, `pas de note pour ${JSON.stringify(rien)}`);
    assert.deepEqual(A.lignesAlerteClassements365(rien), []);
  }
  assert.equal(A.LIBELLE_ALERTE_CLASSEMENTS_365, 'Classements officiels (365Scores) : à regarder');
  // RefreshStatusPanel.vue montre la note, avec ces textes.
  const panneau = lireUi('components/settings/RefreshStatusPanel.vue');
  // Lot D-2d (constat AA, attendu changé) : le panneau importe le titre calculé, plus le libellé fixe.
  assert.match(panneau, /import \{ texteAlerteClassements365, lignesAlerteClassements365, titreAlerteClassements365 \} from '@\/utils\/alerteClassements365\.js';/);
  assert.match(panneau, /props\.overview\?\.alerts\?\.classements365 \?\? null/);
  assert.match(panneau, /<div v-if="classements365 && !running" class="cm-note is-warning" data-alerte-classements365>/);
});

// Lot D-2c (14/12/2026) : les corrections de la relecture Fable du lot D-2b (constats C, D, X, S).
const valeurDe = (lignes) => ({ depuis: ECRITE_PAR_D, lignes, updatedAt: ECRITE_PAR_D });

test('T150. (C) La note compte les compétitions, pas les lignes : deux lignes de Liga MX → « 1 compétition » ; jumeau : deux compétitions → « 2 »', () => {
  const echec = { league: 'Liga MX - Mexico', motif: 'echec', texte: 'Erreur pendant l’écriture : disque plein.', depuis: ECRITE_PAR_D };
  const pasRelu = { league: 'Liga MX - Mexico', motif: 'pas-relu', texte: 'Pas relue depuis plus de 48 h : plus vieux match non lu le 08/12 à 3 h 00. Cause : erreur.', depuis: ECRITE_PAR_D };
  // Lot D-2d (constat AA, attendus changés) : la phrase commence par le compte (le préfixe est dans le titre).
  assert.match(A.texteAlerteClassements365(valeurDe([echec, pasRelu])), /^1 compétition à regarder, /);
  assert.equal(A.lignesAlerteClassements365(valeurDe([echec, pasRelu])).length, 2, 'les deux lignes restent dites');
  // Jumeau : une ligne d'une autre compétition → 2.
  const vide = { league: 'Premier League - England', motif: 'vide', texte: 'Classement vide.', depuis: ECRITE_PAR_D };
  assert.match(A.texteAlerteClassements365(valeurDe([echec, pasRelu, vide])), /^2 compétitions à regarder, /);
  // Les commentaires ne disent plus « une ligne par compétition » (le serveur en pose une par compétition ET par motif).
  for (const f of ['utils/alerteClassements365.js', 'components/settings/RefreshStatusPanel.vue']) {
    const texte = lireUi(f).replace(/\n\s*(\*|\/\/)\s*/g, ' ');
    assert.doesNotMatch(texte, /ligne d'alerte par compétition|une par compétition|une ligne par compétition/, `${f} : un commentaire faux`);
  }
});

test('T151. (D) La phrase fixe est vraie pour tous les motifs ; les lignes « pour information » sont dites à part ; jumeau : la même compétition refusée aussi → « à regarder »', () => {
  const info = { league: 'Liga MX - Mexico', motif: 'saison-neuve-noms', texte: 'Saison 2027 : table(s) nommée(s) comme chez 365Scores (« Apertura »).', depuis: ECRITE_PAR_D };
  const phase = { league: 'MLS', motif: 'phase-precedente-incomplete', texte: '« Eastern » (phase d’avant) est incomplète.', depuis: ECRITE_PAR_D };
  const seule = A.texteAlerteClassements365(valeurDe([info]));
  // Lot D-2d (attendus changés) : constat AA, plus de préfixe dans la phrase ; constat Z, la phrase neutre (la table a été
  // lue, écrite OU trouvée identique : plus « mise à jour par 365Scores »).
  assert.equal(seule, '1 compétition pour information, depuis le 10/12 à 0 h 31. Pour information : sa table a été lue chez 365Scores (écrite ou trouvée identique) ; un point est à vérifier une fois.');
  assert.doesNotMatch(seule, /garde sa table d’avant/, 'jamais « garde sa table d’avant » pour une table qui vient d’être mise à jour');
  assert.deepEqual(A.lignesAlerteClassements365(valeurDe([info])).map((l) => [l.information, l.libelle]), [[true, `Pour information : ${A.texteMotifClassements365('saison-neuve-noms')}`]]);
  // Une alerte et deux informations : les deux phrases, chacune vraie.
  const vide = { league: 'Premier League - England', motif: 'vide', texte: 'Classement vide.', depuis: ECRITE_PAR_D };
  assert.equal(
    A.texteAlerteClassements365(valeurDe([vide, info, phase])),
    '1 compétition à regarder, et 2 pour information, depuis le 10/12 à 0 h 31. Rien de faux n’est écrit : une compétition refusée, en panne ou pas relue garde sa table d’avant, avec sa vraie date. Pour information : leurs tables ont été lues chez 365Scores (écrites ou trouvées identiques) ; un point est à vérifier une fois.'
  );
  // Jumeau : la même compétition a aussi un refus (sa table n'a pas été écrite) → « à regarder », jamais « pour information ».
  const refus = { league: 'Liga MX - Mexico', motif: 'vues-incoherentes', texte: 'Vues incohérentes.', depuis: ECRITE_PAR_D };
  assert.equal(
    A.texteAlerteClassements365(valeurDe([info, refus])),
    '1 compétition à regarder, depuis le 10/12 à 0 h 31. Rien de faux n’est écrit : une compétition refusée, en panne ou pas relue garde sa table d’avant, avec sa vraie date.'
  );
  assert.deepEqual(A.lignesAlerteClassements365(valeurDe([info, refus])).map((l) => l.information), [false, false]);
  // Les motifs « pour information » : ceux que le plan pose SANS refuser (ligner, classements365.js), motifs du serveur.
  // Lot D-6a : attendus changés (avant : les deux motifs sans « vues-du-magasin », la ligne de la règle (f)).
  assert.deepEqual([...A.MOTIFS_D_INFORMATION_CLASSEMENTS_365].sort(), ['phase-precedente-incomplete', 'saison-neuve-noms', 'vues-du-magasin']);
  const plan = fs.readFileSync(path.join(CODE, 'server', 'src', 'data', 'sources365', 'classements365.js'), 'utf8');
  assert.deepEqual([...plan.matchAll(/ligner\(ctx, '([a-z-]+)'/g)].map((m) => m[1]).sort(), ['phase-precedente-incomplete', 'saison-neuve-noms', 'vues-du-magasin']);
  for (const m of A.MOTIFS_D_INFORMATION_CLASSEMENTS_365) assert.ok(MOTIFS_CLASSEMENTS_365.includes(m), `${m} : un motif du serveur`);
});

test('T152. (X) Une ligne « pas-relu » : le texte du serveur seul, sans le libellé redit ; l’heure de la note s’écrit comme celle du serveur ; jumeau : sans texte, le libellé revient', () => {
  const pasRelu = { league: 'Liga MX - Mexico', motif: 'pas-relu', texte: 'Pas relue depuis plus de 48 h : plus vieux match non lu le 08/12 à 3 h 00. Cause : erreur.', depuis: ECRITE_PAR_D };
  const [l] = A.lignesAlerteClassements365(valeurDe([pasRelu]));
  assert.equal(l.libelle, null, 'pas de libellé redit devant le texte du serveur');
  assert.equal(l.texte, pasRelu.texte);
  // Jumeau : sans texte du serveur, le libellé revient (une ligne n'est jamais muette) ; un autre motif garde son libellé.
  assert.equal(A.lignesAlerteClassements365(valeurDe([{ ...pasRelu, texte: '' }]))[0].libelle, A.texteMotifClassements365('pas-relu'));
  assert.equal(A.lignesAlerteClassements365(valeurDe([{ ...pasRelu, motif: 'vide' }]))[0].libelle, A.texteMotifClassements365('vide'));
  // Une seule façon d'écrire l'heure : celle du serveur (heureDeParis365 : « 13/12 à 5 h 40 »), hiver comme été.
  for (const iso of [ECRITE_PAR_D, LE_30_11, '2026-07-01T03:40:00.000Z', '2026-12-13T04:40:00.000Z']) {
    const h = heureDeParis365(Date.parse(iso));
    const attendu = `${h.jour.slice(8, 10)}/${h.jour.slice(5, 7)} à ${h.heure} h ${String(h.minute).padStart(2, '0')}`;
    assert.equal(A.lignesAlerteClassements365(valeurDe([{ ...pasRelu, depuis: iso }]))[0].depuis, attendu, iso);
  }
  // L'écran : le libellé n'est écrit (avec son point) que s'il existe.
  const panneau = lireUi('components/settings/RefreshStatusPanel.vue');
  assert.match(panneau, /<strong>\{\{ l\.league \}\}<\/strong> — <template v-if="l\.libelle">\{\{ l\.libelle \}\}\. <\/template>\{\{ l\.texte \}\}/);
});

test('T161. (S) Une provenance qui lève laisse une trace au journal du serveur, une fois par clé ; jumeau : une provenance lue ou nulle → aucune trace', () => {
  const traces = [];
  const avertir = (m) => traces.push(String(m));
  // Des clés propres à cet essai (T46b fait lever la provenance de Liga MX, 2026, Apertura avec le journal par défaut).
  const standings = { official: true, season: 2027, table: 'Eastern Conference' };
  const leve = () => {
    throw new Error('no such column: verifie_le');
  };
  const r = C.provenanceDeLaTableMontree(standings, 'MLS - T161', { provenance: leve, avertir });
  assert.deepEqual(r, { source: null, sourceLabel: null, fetchedAt: null, verifiedAt: null }, 'la réponse reste sans source ni date');
  assert.equal(traces.length, 1, 'une trace');
  for (const morceau of ['MLS - T161', '2027', 'Eastern Conference', 'no such column: verifie_le']) assert.ok(traces[0].includes(morceau), `la trace dit « ${morceau} » : ${traces[0]}`);
  // Une fois par clé : la même table → aucune nouvelle trace ; une autre table → une trace de plus.
  C.provenanceDeLaTableMontree(standings, 'MLS - T161', { provenance: leve, avertir });
  assert.equal(traces.length, 1, 'une seule trace par clé');
  C.provenanceDeLaTableMontree({ ...standings, table: 'Western Conference' }, 'MLS - T161', { provenance: leve, avertir });
  assert.equal(traces.length, 2, 'une autre clé : une trace');
  // Jumeau : une provenance lue, ou nulle (table absente), ne laisse aucune trace.
  C.provenanceDeLaTableMontree({ ...standings, table: 'Supporters Shield' }, 'MLS - T161', { provenance: () => null, avertir });
  C.provenanceDeLaTableMontree({ ...standings, table: 'Supporters Shield' }, 'MLS - T161', { provenance: () => ({ source: 'fotmob', libelle: 'FotMob', releveLe: LE_30_11, verifieLe: null }), avertir });
  assert.equal(traces.length, 2, 'aucune trace sans erreur');
  // Par défaut, la trace va au journal du serveur (console.warn), lu dans le code.
  const texte = fs.readFileSync(path.join(CODE, 'server', 'src', 'api', 'controllers', 'standings.controller.js'), 'utf8');
  assert.match(texte, /avertir = \(m\) => console\.warn\(m\)/);
});

test('T132. RefreshStatusPanel.vue : la note de l’alerte est un ajout pur, en blocs marqués ; blocs retirés, le fichier d’avant à l’octet', () => {
  // Le sha1 du fichier avant le lot D-2b (14/12, 13 h), relevé par sha1sum : il n'avait aucun bloc marqué.
  const AVANT_D2B = '781ccd04c1fa4cfe06f195ed5935a1686419d2ef';
  const DEBUTS = new Set(['// [365, séance 1 : ajout pur, début]', '<!-- [365, séance 1 : ajout pur, début] -->']);
  const FINS = new Set(['// [365, séance 1 : ajout pur, fin]', '<!-- [365, séance 1 : ajout pur, fin] -->']);
  // Lot L2c-3, 2e tour (31/12/2026, accord de Pierre) : seul le texte du paragraphe « Comment ça tourne » a changé.
  // L'empreinte d'avant D-2b reste : l'ancien paragraphe est remis à la place du neuf, qui doit y être 1 fois (sinon le
  // fichier d'avant passerait aussi).
  const PARAGRAPHE_AVANT_L2C3 = [
    "            Tourne tant que l'appli est ouverte, sans Claude et sans quota payant (FotMob, football-data.co.uk) : une passe une minute après le",
    "            démarrage, qui rattrape tout ce qui s'est joué depuis la dernière passe réussie (jusqu'à 60 jours), puis toutes les",
    "            {{ Math.round((overview.intervalMinutes ?? 180) / 60) }} heures. Le contrôle des scores et la relance des feuilles tardives passent",
    "            une fois par jour, les cotes passées toutes les douze heures, le gel des pronostics du moteur chaque nuit (détail dans la carte",
    "            « Enregistreurs »), la sauvegarde de la base chaque nuit (copie compressée gardée 7 jours,",
    "            4 semaines ou 12 mois dans CoteMaster\\sauvegardes, restauration d'essai chaque semaine — détail dans la carte « Sauvegardes »)."
  ].join('\n');
  const PARAGRAPHE_L2C3 = [
    "            Tourne tant que l'appli est ouverte, sans quota payant : une passe une minute après le",
    "            démarrage, qui rattrape tout ce qui s'est joué depuis la dernière passe réussie (jusqu'à 60 jours), puis toutes les",
    "            {{ Math.round((overview.intervalMinutes ?? 180) / 60) }} heures. FotMob est fermé aux programmes depuis le 01/12 : les passes lisent",
    "            365Scores (calendrier, résultats contrôlés par ESPN, statistiques d'équipe, classements, joueurs) ; les cotes gratuites viennent de",
    "            football-data.co.uk, ESPN, 365Scores, Kalshi et Smarkets. Claude écrit les analyses d'avant et d'après match, le bulletin du jour,",
    "            le bilan de la semaine et le résumé du mois, par l'abonnement de Pierre, avec un budget par jour et par semaine (mode économe). Le",
    "            contrôle de cohérence des scores passe une fois par jour, les cotes passées toutes les douze heures, le gel des pronostics du moteur chaque nuit",
    "            (détail dans la carte « Enregistreurs »), la sauvegarde de la base chaque nuit (copie compressée gardée 7 jours,",
    "            4 semaines ou 12 mois dans CoteMaster\\sauvegardes, restauration d'essai chaque semaine — détail dans la carte « Sauvegardes »)."
  ].join('\n');
  const lu = lireUi('components/settings/RefreshStatusPanel.vue');
  assert.equal(lu.split(PARAGRAPHE_L2C3).length - 1, 1, 'le paragraphe « Comment ça tourne » du lot L2c-3, 1 fois');
  const texte = lu.replace(PARAGRAPHE_L2C3, () => PARAGRAPHE_AVANT_L2C3);
  const garde = [];
  let dans = false;
  let blocs = 0;
  for (const l of texte.split('\n')) {
    const nue = l.trim();
    if (DEBUTS.has(nue)) {
      assert.equal(dans, false, 'début dans un bloc déjà ouvert');
      dans = true;
      continue;
    }
    if (FINS.has(nue)) {
      assert.equal(dans, true, 'fin sans début');
      dans = false;
      blocs++;
      continue;
    }
    if (!dans) garde.push(l);
  }
  assert.equal(dans, false, 'bloc jamais fermé');
  assert.equal(blocs, 3, 'trois blocs : l’import, la valeur calculée, la note');
  assert.equal(sha1(garde.join('\n')), AVANT_D2B, 'hors des blocs marqués, quelque chose a changé');
  // Chaque bloc porte le repère du lot.
  assert.equal((texte.match(/Lot D-2b/g) ?? []).length >= 3, true, 'le repère « Lot D-2b » dans chaque bloc');
});

// Lot D-2d (14/12/2026) : les corrections de la relecture Fable du lot D-2c (constats Z et AA).
test('T178. (Z, AA) Le titre de la note est calculé (« … : pour information » quand toutes ses compétitions le sont, « … : à regarder » sinon, null sans ligne) ; la phrase ne redit plus le préfixe ; la phrase « pour information » est neutre (lue, écrite ou trouvée identique) ; le panneau prend le titre calculé dans ses blocs marqués (jumeau : une compétition à regarder → « à regarder »)', () => {
  const info = { league: 'Liga MX - Mexico', motif: 'saison-neuve-noms', texte: 'Saison 2027 : table(s) nommée(s) comme chez 365Scores (« Apertura »).', depuis: ECRITE_PAR_D };
  const phase = { league: 'MLS', motif: 'phase-precedente-incomplete', texte: '« Eastern » (phase d’avant) est incomplète.', depuis: ECRITE_PAR_D };
  const vide = { league: 'Premier League - England', motif: 'vide', texte: 'Classement vide.', depuis: ECRITE_PAR_D };
  // AA : le titre calculé.
  assert.equal(A.titreAlerteClassements365(valeurDe([info])), 'Classements officiels (365Scores) : pour information');
  assert.equal(A.titreAlerteClassements365(valeurDe([info, phase])), A.LIBELLE_INFORMATION_CLASSEMENTS_365);
  assert.equal(A.titreAlerteClassements365(valeurDe([vide, info])), 'Classements officiels (365Scores) : à regarder');
  assert.equal(A.titreAlerteClassements365(valeurDe([info, { ...vide, league: 'Liga MX - Mexico' }])), A.LIBELLE_ALERTE_CLASSEMENTS_365, 'une information et un refus de la même compétition : à regarder');
  assert.equal(A.titreAlerteClassements365(valeurDe([])), null);
  assert.equal(A.titreAlerteClassements365(null), null);
  // AA : la phrase ne redit pas le préfixe du titre.
  for (const v of [[info], [vide], [vide, info, phase]]) assert.doesNotMatch(A.texteAlerteClassements365(valeurDe(v)), /Classements officiels|\(365Scores\) :/);
  // Z : la phrase « pour information » est neutre (la table a pu être trouvée identique) : jamais « mise à jour ».
  for (const v of [[info], [info, phase], [vide, info]]) {
    const t = A.texteAlerteClassements365(valeurDe(v));
    assert.match(t, /lues? chez 365Scores \((écrite ou trouvée identique|écrites ou trouvées identiques)\)/, t);
    assert.doesNotMatch(t, /mise? à jour|mises à jour/, t);
  }
  // AA : le panneau prend le titre calculé, DANS ses blocs marqués ; plus de libellé « à regarder » en dur.
  const panneau = lireUi('components/settings/RefreshStatusPanel.vue');
  const blocs = [...panneau.matchAll(/\[365, séance 1 : ajout pur, début\][\s\S]*?\[365, séance 1 : ajout pur, fin\]/g)].map((m) => m[0]).join('\n');
  assert.match(blocs, /titreAlerteClassements365\(props\.overview\?\.alerts\?\.classements365 \?\? null\)/);
  assert.match(blocs, /\{\{ titreClassements365 \}\}/);
  assert.doesNotMatch(panneau, /LIBELLE_ALERTE_CLASSEMENTS_365/);
});

// =====================================================================================================================
// [Lot D-6a (21/12/2026) : ajout, début] La règle (f) à l'écran (consigne D-6a § 3, T280 et T281). Lignes FABRIQUÉES.
// =====================================================================================================================

test('T280. (M2-9) Une phrase par sorte de motif « pour information » : « vues-du-magasin » seul (une compétition, puis deux) → la phrase B ; les deux sortes → A puis B, chacune avec son compte (jumeau : les motifs d’avant seuls → la phrase d’aujourd’hui, à l’octet)', () => {
  const vdm = (league) => ({ league, motif: 'vues-du-magasin', texte: 'Générale de 365Scores écrite, domicile et extérieur recalculés sur nos résultats.', depuis: ECRITE_PAR_D });
  const info = { league: 'Liga MX - Mexico', motif: 'saison-neuve-noms', texte: 'Saison 2027 : table(s) nommée(s) comme chez 365Scores (« Apertura »).', depuis: ECRITE_PAR_D };
  const phase = { league: 'MLS', motif: 'phase-precedente-incomplete', texte: '« Eastern » (phase d’avant) est incomplète.', depuis: ECRITE_PAR_D };
  const vide = { league: 'Premier League - England', motif: 'vide', texte: 'Classement vide.', depuis: ECRITE_PAR_D };
  const A1 = 'Pour information : sa table a été lue chez 365Scores (écrite ou trouvée identique) ; un point est à vérifier une fois.';
  const A2 = 'Pour information : leurs tables ont été lues chez 365Scores (écrites ou trouvées identiques) ; un point est à vérifier une fois.';
  const B1 = 'Pour information : sa table de 365Scores a été écrite avec les tableaux domicile et extérieur de nos résultats.';
  const B2 = 'Pour information : leurs tables de 365Scores ont été écrites avec les tableaux domicile et extérieur de nos résultats.';
  const texte = (lignes) => A.texteAlerteClassements365(valeurDe(lignes));
  // « vues-du-magasin » seul : une compétition, puis deux.
  assert.equal(texte([vdm('EPL')]), `1 compétition pour information, depuis le 10/12 à 0 h 31. ${B1}`);
  assert.equal(texte([vdm('EPL'), vdm('Championship')]), `2 compétitions pour information, depuis le 10/12 à 0 h 31. ${B2}`);
  // Les deux sortes : A (une compétition) puis B (deux) ; puis A (deux) et B (une), avec une compétition à regarder.
  assert.equal(texte([info, vdm('EPL'), vdm('Championship')]), `3 compétitions pour information, depuis le 10/12 à 0 h 31. ${A1} ${B2}`);
  assert.equal(
    texte([vide, info, phase, vdm('EPL')]),
    `1 compétition à regarder, et 3 pour information, depuis le 10/12 à 0 h 31. Rien de faux n’est écrit : une compétition refusée, en panne ou pas relue garde sa table d’avant, avec sa vraie date. ${A2} ${B1}`
  );
  // La ligne « vues-du-magasin » est dite « pour information », son motif en mots simples.
  assert.deepEqual(A.lignesAlerteClassements365(valeurDe([vdm('EPL')])).map((l) => [l.information, l.libelle]), [[true, `Pour information : ${A.texteMotifClassements365('vues-du-magasin')}`]]);
  assert.equal(A.texteMotifClassements365('vues-du-magasin'), 'Table de 365Scores écrite avec les tableaux domicile et extérieur de nos résultats');
  // Jumeau : les motifs d'avant seuls → la phrase d'aujourd'hui, à l'octet (celle de T151).
  assert.equal(texte([info]), '1 compétition pour information, depuis le 10/12 à 0 h 31. Pour information : sa table a été lue chez 365Scores (écrite ou trouvée identique) ; un point est à vérifier une fois.');
  assert.equal(texte([info, phase]), `2 compétitions pour information, depuis le 10/12 à 0 h 31. ${A2}`);
});

test('T281. (M2-4) Les textes neutres de la règle (f), à l’octet : retard-365, retard-magasin, magasin-requis, et le détail relusEnRetard (jumeau : une issue inconnue → le repli d’aujourd’hui)', () => {
  assert.equal(A.texteIssueClassements365('retard-365'), '365Scores compte moins de matchs que nos résultats : relue plus tard');
  assert.equal(A.texteIssueClassements365('retard-magasin'), 'nos résultats comptent moins de matchs que 365Scores : relue plus tard');
  assert.equal(A.texteIssueClassements365('magasin-requis'), 'il faut aussi nos résultats');
  assert.deepEqual(A.detailsClassements365({ relusEnRetard: { EPL: { jour: '2026-12-10', n: 2 } } }), ['Relue alors qu’un match manquait d’un côté (chez 365Scores ou dans nos résultats) : EPL (2).']);
  assert.doesNotMatch(Object.values(A.ISSUES_CLASSEMENTS_365).join(' | '), /pas encore compté/, 'plus aucun texte qui suppose que le match manque chez 365Scores');
  // Jumeau : une issue inconnue → le repli d'aujourd'hui.
  assert.equal(A.texteIssueClassements365('xyz'), 'issue inconnue : « xyz »');
});
// [Lot D-6a (21/12/2026) : ajout, fin]
