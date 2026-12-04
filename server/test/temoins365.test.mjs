/**
 * temoins365.test.mjs — les parties pures des témoins de la séance 1 (temoins-seance1.mjs) et du retour arrière
 * (retirer-365.mjs), lot 13 « T » (03/12/2026). AUCUNE base : ni ouverte ici, ni par un processus enfant ; aucune
 * requête réseau ; aucun fichier écrit. Chaque essai a son rouge, posé par essais-tmp/t/mutants.cjs (un remplacement
 * exact dans le script, l'essai visé doit rougir, le fichier est remis à l'octet).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import * as T from '../scripts/sources365/temoins-seance1.mjs';
import * as R from '../scripts/sources365/retirer-365.mjs';

// --- Fabriques ------------------------------------------------------------------------------------------------------
const rangee = (k, o = {}) => ({
  match_key: k, date: '2026-12-01', league: 'Championship', home_id: 'fotmob-1', away_id: 'fotmob-2', home_name: 'Alpha Town', away_name: 'Beta Rovers',
  home_goals: 1, away_goals: 0, fotmob_id: 11, updated_at: '2026-12-01T20:00:00.000Z', meta: '{}', source_ref: null, controle: null, ...o
});
const e1 = (k, o = {}) => rangee(k, { source_ref: `365:${k}`, fotmob_id: null, controle: 'espn', ...o });
const legeres = (lignes) => T.balayerLignes(lignes).legeres;
const scan = (lignes, colonnes = ['match_key', 'date', 'meta']) => T.balayerLignes(lignes, { colonnes });
const cal = (id, date, home, away, o = {}) => ({
  id, matchId: `cal-${date}-${T.nomCle(home)}-${T.nomCle(away)}`, date, league: 'Championship', homeName: home, awayName: away, status: 'scheduled',
  homeGoals: null, awayGoals: null, round: null, source: 'fotmob', updatedAt: '2026-12-01T00:00:00.000Z', ...o
});
const res = (id, date, home, away, o = {}) => ({
  id, matchId: `web-${date}-${T.nomCle(home)}-${T.nomCle(away)}`, homeName: home, awayName: away, league: 'Championship', homeGoals: 1, awayGoals: 0,
  homeScore: 1, awayScore: 0, settledAt: `${date}T22:00:00.000Z`, source: 'fotmob', ...o
});
const ligne = (t, chemin = '/web/game/?gameId=1', o = {}) => ({ t, pid: 1, hote: 'webws.365scores.com', chemin, issue: 'rejoue', ...o });
const B = [
  { id365: 1, team_id: 'fotmob-1', nom_fotmob: 'Alpha Town', nom365: 'Zeta City', nom365_long: null, competitions: ['Championship'] },
  { id365: 2, team_id: 'fotmob-2', nom_fotmob: 'Beta Rovers', nom365: 'Gamma Athletic', nom365_long: null, competitions: ['Championship'] },
  { id365: 3, team_id: 'fotmob-3', nom_fotmob: 'Omega', nom365: 'Omega Rovers', nom365_long: null, competitions: ['Championship'] },
  { id365: 4, team_id: 'fotmob-4', nom_fotmob: 'Kappa', nom365: 'Kappa United', nom365_long: null, competitions: ['Championship'] }
];
const BAC_ESSAI = path.resolve('/zz/CoteMaster/bac-a-sable');

// --- Outils ---------------------------------------------------------------------------------------------------------
test('outils : jour d’un résultat, nom réduit, jours', () => {
  assert.equal(T.dateDuResultat({ matchId: 'web-2026-12-02-alpha-town-beta-rovers' }), '2026-12-02');
  assert.equal(T.dateDuResultat({ matchId: 'autre', date: '2026-12-01T20:00:00Z' }), '2026-12-01');
  assert.equal(T.dateDuResultat({ matchId: 'autre' }), null);
  assert.equal(T.nomCle('Atlético  Madrid'), 'atletico-madrid');
  assert.equal(T.cleMatch('2026-12-01', 'Real Madrid', 'Barça'), '2026-12-01|real-madrid|barca');
  assert.equal(T.decalerJour('2026-12-31', 1), '2027-01-01');
  assert.equal(T.ecartJours('2026-12-01', '2026-11-29'), 2);
  assert.equal(T.estE1({ source_ref: '365:4' }), true);
  assert.equal(T.estE1({ source_ref: null }), false);
});

test('chemin : hors du bac à sable ou sous OneDrive, refusé', () => {
  assert.equal(T.cheminRefuse(path.join(BAC_ESSAI, 'pistes', 'a.db'), BAC_ESSAI), null);
  assert.match(T.cheminRefuse(path.resolve('/zz/CoteMaster/match-stats.db'), BAC_ESSAI), /n'est pas sous/);
  assert.match(T.cheminRefuse(`${BAC_ESSAI}-bis${path.sep}a.db`, BAC_ESSAI), /n'est pas sous/);
  assert.match(T.cheminRefuse(path.join(BAC_ESSAI, 'OneDrive', 'a.db'), BAC_ESSAI), /OneDrive/);
  assert.equal(T.cheminRefuse('', BAC_ESSAI), 'chemin absent');
});

test('trace : un vert sans trace ou à compte exigé nul est non mesuré', () => {
  assert.equal(T.conclure(T.resultat('vert', 'r', {}, [])).etat, 'non mesuré');
  assert.equal(T.conclure(T.resultat('vert', 'r', { a: 0, b: 3 }, ['a'])).etat, 'non mesuré');
  assert.equal(T.conclure(T.resultat('vert', 'r', { a: Number.NaN }, [])).etat, 'non mesuré');
  assert.equal(T.conclure(T.resultat('vert', 'r', { a: 2 }, ['a'])).etat, 'vert');
  assert.equal(T.conclure(T.resultat('ROUGE', 'r', {}, ['a'])).etat, 'ROUGE');
  assert.equal(T.conclure(null).etat, 'non mesuré');
  const l = T.lignesDeSortie('T2', T.resultat('vert', 'ok', { a: 2 }, ['a'], ['x']));
  assert.equal(l.length, 3);
  assert.match(l[0], /^T2 {6}vert/);
  assert.match(l[1], /trace : a = 2/);
});

// --- Rangées --------------------------------------------------------------------------------------------------------
test('empreinte : toutes les colonnes comptent, meta et blobs compris', () => {
  const cols = ['match_key', 'date', 'meta', 'events'];
  const r = rangee('k', { events: new Uint8Array([1, 2]) });
  assert.equal(T.empreinteRangee(r, cols), T.empreinteRangee({ ...r }, cols));
  assert.notEqual(T.empreinteRangee(r, cols), T.empreinteRangee({ ...r, meta: '{"a":2}' }, cols));
  assert.notEqual(T.empreinteRangee(r, cols), T.empreinteRangee({ ...r, events: new Uint8Array([1, 3]) }, cols));
  assert.equal(T.empreinteRangee({ ...r, hors_liste: 1 }, cols), T.empreinteRangee(r, cols));
});

test('retouches : une rangée remplacée, une effacée, une ajoutée', () => {
  const lignes = [rangee('a'), rangee('b'), rangee('c')];
  const sortie = [...T.lignesAvecRetouches(lignes, { remplace: [rangee('a', { meta: '{"x":1}' })], efface: ['b'], ajoute: [rangee('d')] })];
  assert.deepEqual(sortie.map((r) => r.match_key), ['a', 'c', 'd']);
  assert.equal(sortie[0].meta, '{"x":1}');
  assert.deepEqual([...T.lignesAvecRetouches(lignes)].map((r) => r.match_key), ['a', 'b', 'c']);
});

test('balayage : rangées FotMob et rangées 365Scores séparées', () => {
  const s = T.balayerLignes([rangee('a'), e1('b', { meta: '{"identite365":"calendrier","kickoff":"2026-12-01T20:00:00Z"}' }), rangee('c', { controle: 'espn' })], { colonnes: ['match_key', 'meta'] });
  assert.deepEqual([...s.fotmob.keys()], ['a', 'c']);
  assert.equal(s.total, 3);
  assert.equal(s.fotmobAvecControle, 1);
  assert.equal(s.legeres[1].identite365, 'calendrier');
  assert.equal(s.legeres[1].kickoff, '2026-12-01T20:00:00Z');
  assert.equal(T.balayerLignes([rangee('a', { source_ref: '365:1' })], { colonnes: ['match_key'], avecSourceRef: false }).fotmob.size, 1);
});

// --- T1, T1 bis -----------------------------------------------------------------------------------------------------
const avantT1 = () => [cal('1', '2026-12-05', 'Alpha Town', 'Beta Rovers'), cal('2', '2026-12-01', 'Omega', 'Kappa', { status: 'finished', homeGoals: 1, awayGoals: 1 })];
const identite = T.indexDesNoms(B);

test('T1 : source seule et une vraie nouvelle affiche, vert', () => {
  const avant = avantT1();
  const apres = [{ ...avant[0], source: '365scores', updatedAt: '2026-12-03T03:31:00.000Z' }, avant[1], cal('3', '2026-12-08', 'Kappa', 'Alpha Town', { source: '365scores' })];
  const v = T.conclure(T.mesurerT1({ avant, apres, resume: { conflicts: 0 }, envoyees: 2, identite }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['créées'], 1);
  assert.equal(v.compte['mises à jour (source seule)'], 1);
  assert.equal(v.compte['créées en double'], 0);
});

test('T1 : une affiche créée en double rougit', () => {
  const avant = avantT1();
  const r = T.mesurerT1({ avant, apres: [...avant, cal('9', '2026-12-05', 'Zeta City', 'Gamma Athletic', { source: '365scores' })], envoyees: 1, identite });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['créées en double'], 1);
  assert.equal(T.doublonDe(cal('9', '2026-12-06', 'Gamma Athletic', 'Zeta City'), avant, identite)?.id, '1');
});

test('doublon : à deux jours, pas un double', () => {
  assert.equal(T.doublonDe(cal('9', '2026-12-07', 'Zeta City', 'Gamma Athletic'), avantT1(), identite), null);
});

test('T1 : une entrée finie touchée rougit', () => {
  const avant = avantT1();
  const r = T.mesurerT1({ avant, apres: [avant[0], { ...avant[1], homeGoals: 2, source: '365scores' }], envoyees: 1, identite });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['finies touchées'], 1);
});

test('T1 : une mise à jour hors source rougit', () => {
  const avant = avantT1();
  const r = T.mesurerT1({ avant, apres: [{ ...avant[0], date: '2026-12-06', source: '365scores' }, avant[1]], envoyees: 1, identite });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['autres changements'], 1);
});

// Lot TW : la re-programmation par 365Scores (même id, autre date, nouveau matchId), comme La Serena – Audax pendant I1.
const deplacee = (e, date, o = {}) => ({ ...e, date, matchId: `cal-${date}-${T.nomCle(e.homeName)}-${T.nomCle(e.awayName)}`, source: '365scores', updatedAt: '2026-12-03T03:31:00.000Z', ...o });
const envoyeeLe = (e, date, o = {}) => ({ date, league: e.league, homeName: e.homeName, awayName: e.awayName, status: 'scheduled', homeGoals: null, awayGoals: null, round: null, source: '365scores', ...o });

test('T1 (lot TW) : une re-programmation par 365Scores est listée à part, pas une faute', () => {
  const avant = avantT1();
  const apres = [deplacee(avant[0], '2026-12-06'), avant[1]];
  // Le chemin du témoin : les entrées envoyées retrouvées dans le calendrier d'après (entreesDeT1).
  const v = T.conclure(T.mesurerT1({ avant, apres, resume: { conflicts: 0 }, entrees: T.entreesDeT1(avant, apres), identite }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['re-programmées par 365Scores'], 1);
  assert.equal(v.compte['autres changements'], 0);
  assert.equal(v.liste.length, 1);
  assert.match(v.liste[0], /^re-programmée par 365Scores : 2026-12-05 Championship : Alpha Town – Beta Rovers → 2026-12-06 \(écart 1 jour\(s\) ; matchId cal-2026-12-05-alpha-town-beta-rovers → cal-2026-12-06-alpha-town-beta-rovers/);
  assert.ok(T.lignesDeSortie('T1', v).some((l) => l.includes('re-programmée par 365Scores')));
  // À 7 jours tout juste : encore une re-programmation.
  const sept = T.mesurerT1({ avant, apres: [deplacee(avant[0], '2026-12-12'), avant[1]], entrees: [envoyeeLe(avant[0], '2026-12-12')], identite });
  assert.equal(sept.etat, 'vert');
});

test('T1 (lot TW) : rouges connus — 8 jours, sans entrée 365Scores à la nouvelle date, sens inverse, un champ de plus', () => {
  const avant = avantT1();
  const huit = T.mesurerT1({ avant, apres: [deplacee(avant[0], '2026-12-13'), avant[1]], entrees: [envoyeeLe(avant[0], '2026-12-13')], identite });
  assert.equal(huit.etat, 'ROUGE');
  assert.equal(huit.compte['autres changements'], 1);
  assert.match(huit.exemples[0], /^mise à jour hors source : 2026-12-05 Championship : Alpha Town – Beta Rovers \(matchId, date ; après : 2026-12-13\) — pas une re-programmation : écart de 8 jour\(s\) > 7$/);
  const sans = T.mesurerT1({ avant, apres: [deplacee(avant[0], '2026-12-06'), avant[1]], entrees: [envoyeeLe(avant[0], '2026-12-07'), envoyeeLe(avant[0], '2026-12-06', { status: 'postponed' })], identite });
  assert.equal(sans.etat, 'ROUGE');
  assert.match(sans.exemples[0], /aucune entrée « scheduled » de 365Scores de cette affiche, dans ce sens, envoyée à la fusion le 2026-12-06/);
  const inverse = T.mesurerT1({ avant, apres: [deplacee(avant[0], '2026-12-06'), avant[1]], entrees: [envoyeeLe(avant[0], '2026-12-06', { homeName: 'Beta Rovers', awayName: 'Alpha Town' })], identite });
  assert.equal(inverse.etat, 'ROUGE');
  const round = T.mesurerT1({ avant, apres: [deplacee(avant[0], '2026-12-06', { round: '12' }), avant[1]], entrees: [envoyeeLe(avant[0], '2026-12-06')], identite });
  assert.equal(round.etat, 'ROUGE');
  assert.match(round.exemples[0], /\(matchId, date, round ; après : 2026-12-06\)$/);
  // Avec un score : jamais une re-programmation.
  const rp = T.reprogrammation({ ...avant[0], homeGoals: 1, awayGoals: 0 }, deplacee({ ...avant[0], homeGoals: 1, awayGoals: 0 }, '2026-12-06'), ['date', 'matchId'], [envoyeeLe(avant[0], '2026-12-06')]);
  assert.equal(rp.ok, false);
  assert.match(rp.raison, /entrée finie ou avec un score/);
});

test('T1 rouge (lot TW) : les deux déplacements posés à la main rougissent l’un et l’autre', () => {
  const avant = [cal('1', '2026-12-05', 'Alpha Town', 'Beta Rovers'), cal('2', '2026-12-06', 'Omega', 'Kappa'), cal('3', '2026-12-07', 'Kappa', 'Alpha Town'), cal('4', '2026-12-01', 'Omega', 'Beta Rovers', { status: 'finished', homeGoals: 1, awayGoals: 0 })];
  // L'affiche 1 a été envoyée à la fusion : elle n'est pas prise.
  const entrees = [envoyeeLe(avant[0], avant[0].date)];
  const fusionne = avant.map((e, i) => (i === 0 ? { ...e, source: '365scores' } : e));
  const d = T.poserDeplacementsT1(avant, fusionne, entrees, { ligues: new Set(['Championship']) });
  assert.equal(d.poses.length, 2);
  assert.deepEqual(d.poses, ['2026-12-06 Championship : Omega – Kappa', '2026-12-07 Championship : Kappa – Alpha Town']);
  assert.equal(d.entrees.length, 2);
  assert.equal(d.entrees[1].date, '2026-12-14');
  const r = T.mesurerT1({ avant, apres: d.calendrier, entrees: d.entrees, identite });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['autres changements'], 2);
  assert.equal(r.compte['re-programmées par 365Scores'], 0);
  for (const l of d.poses) assert.ok(r.exemples.some((e) => e.startsWith(`mise à jour hors source : ${l} (`)), l);
  // Moins de deux entrées libres : rien n'est posé, et le dit.
  const rien = T.poserDeplacementsT1([avant[0]], [avant[0]], [], { ligues: new Set(['Championship']) });
  assert.equal(rien.poses.length, 0);
  assert.match(rien.texte, /NON POSÉS/);
});

// Reprise 1 : ce que calendrier365 envoie pour un report (entreesDeT1) : l'affiche, son jour, « postponed », source 365scores.
const reportEnvoye = (e, o = {}) => ({ date: e.date, league: e.league, homeName: e.homeName, awayName: e.awayName, status: 'postponed', homeGoals: null, awayGoals: null, round: null, source: '365scores', ...o });

test('T1 : un report postponed est compté à part et listé, avec sa trace de 365Scores', () => {
  const avant = avantT1();
  const v = T.conclure(T.mesurerT1({ avant, apres: [{ ...avant[0], status: 'postponed', source: '365scores' }, avant[1]], entrees: [reportEnvoye(avant[0])], identite }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['reports (postponed)'], 1);
  assert.equal(v.compte['reports sans trace de 365Scores'], 0);
  assert.equal(v.compte['envoyées à la fusion'], 1);
  assert.equal(v.liste.length, 1);
  assert.match(v.liste[0], /^report venu de 365Scores : 2026-12-05 Championship : Alpha Town – Beta Rovers → postponed/);
  assert.match(v.liste[0], /statut « postponed » envoyé par 365Scores, source après = 365scores ; entrée « postponed » de 365Scores envoyée à la fusion : oui/);
  assert.ok(T.lignesDeSortie('T1', v).some((l) => l.includes('report venu de 365Scores')));
});

test('T1 : un report sans trace de 365Scores rougit', () => {
  const avant = avantT1();
  // La source d'après n'est pas 365Scores, alors qu'un report de 365Scores a été envoyé.
  const a = T.mesurerT1({ avant, apres: [{ ...avant[0], status: 'postponed', source: 'fotmob' }, avant[1]], entrees: [reportEnvoye(avant[0])], identite });
  assert.equal(a.etat, 'ROUGE');
  assert.equal(a.compte['reports sans trace de 365Scores'], 1);
  assert.match(a.liste[0], /^report SANS trace de 365Scores/);
  // La source d'après est 365Scores, mais aucun report n'a été envoyé pour cette affiche ce jour-là.
  const b = T.mesurerT1({ avant, apres: [{ ...avant[0], status: 'postponed', source: '365scores' }, avant[1]], entrees: [reportEnvoye(avant[0], { date: '2026-12-06' }), reportEnvoye(avant[0], { status: 'scheduled' })], identite });
  assert.equal(b.etat, 'ROUGE');
  assert.match(b.exemples.join('\n'), /report sans trace de 365Scores : 2026-12-05 Championship : Alpha Town – Beta Rovers \(source après = 365scores ; entrée « postponed » de 365Scores envoyée à la fusion : non\)/);
});

test('T1 : entrées renvoyées à la fusion, la déplacée avec postponedTo', () => {
  const avant = [cal('1', '2026-12-05', 'Alpha Town', 'Beta Rovers')];
  const apres = [
    { ...cal('1', '2026-12-15', 'Alpha Town', 'Beta Rovers'), source: '365scores', postponedFrom: '2026-12-05' },
    cal('3', '2026-12-08', 'Kappa', 'Alpha Town', { source: '365scores' }),
    cal('4', '2026-12-09', 'Omega', 'Kappa'),
    cal('5', '2026-12-02', 'Omega', 'Beta Rovers', { source: '365scores', status: 'finished', homeGoals: 1, awayGoals: 0 })
  ];
  const e = T.entreesDeT1(avant, apres);
  assert.equal(e.length, 2);
  assert.equal(e[0].date, '2026-12-05');
  assert.equal(e[0].postponedTo, '2026-12-15');
  assert.equal(e[1].date, '2026-12-08');
  assert.equal(e[1].postponedTo, undefined);
});

test('T1 rouge : les noms 365Scores que la fusion ne reconnaît pas', () => {
  const avant = [cal('1', '2026-12-05', 'Alpha Town', 'Beta Rovers'), cal('2', '2026-12-06', 'Omega', 'Kappa'), cal('3', '2026-12-07', 'Alpha Town', 'Kappa', { status: 'finished', homeGoals: 1, awayGoals: 0 })];
  const c = T.candidatsRougeT1(avant, B);
  assert.equal(c.length, 1);
  assert.equal(c[0].cible.id, '1');
  assert.equal(c[0].entree.homeName, 'Zeta City');
  assert.equal(c[0].entree.awayName, 'Gamma Athletic');
});

const calT1bis = () => [cal('1', '2026-12-05', 'Alpha Town', 'Beta Rovers'), cal('2', '2026-12-06', 'Omega', 'Kappa'), cal('3', '2026-12-16', 'Kappa', 'Zulu')];

test('T1 bis : la cible est seule de son affiche et libre dix jours plus tard', () => {
  assert.equal(T.cibleT1bis(calT1bis(), { depuis: '2026-12-03' })?.id, '1');
  assert.equal(T.cibleT1bis(calT1bis(), { depuis: '2026-12-06' })?.id, '3'); // Omega – Kappa sautée : Kappa joue le 16/12
  assert.equal(T.cibleT1bis(calT1bis(), { depuis: '2026-12-17' }), null);
  assert.equal(T.entreeDeReportT1bis(calT1bis()[0], '2026-12-15').postponedTo, '2026-12-15');
  assert.equal(T.entreeCheminNormalT1bis(calT1bis()[0], '2026-12-15').postponedTo, undefined);
});

test('T1 bis : déplacée vert, chemin normal rouge', () => {
  const avant = calT1bis();
  const cible = avant[0];
  const deplacee = { ...cible, date: '2026-12-15', matchId: 'cal-2026-12-15-alpha-town-beta-rovers', postponedFrom: '2026-12-05', source: '365scores' };
  const v = T.conclure(T.mesurerT1bis({ avant, apres: [deplacee, avant[1], avant[2]], resume: { moved: 1 }, cible, nouvelleDate: '2026-12-15' }));
  assert.equal(v.etat, 'vert');
  const r = T.mesurerT1bis({ avant, apres: [...avant, cal('9', '2026-12-15', 'Alpha Town', 'Beta Rovers', { source: '365scores' })], resume: { created: 1 }, cible, nouvelleDate: '2026-12-15' });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['créées'], 1);
  assert.equal(r.compte['fantômes à l’ancienne date'], 1);
  assert.equal(r.compte['déplacées (postponedFrom)'], 0);
});

// --- T2, T2 bis, T3 -------------------------------------------------------------------------------------------------
test('T2 : une rangée FotMob retouchée rougit', () => {
  const avant = scan([rangee('a'), rangee('b')]);
  const v = T.conclure(T.mesurerT2({ avant, apres: scan([rangee('a'), rangee('b'), e1('e')]) }));
  assert.equal(v.etat, 'vert');
  const r = T.mesurerT2({ avant, apres: scan([rangee('a', { meta: '{"x":1}' }), rangee('b')]) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['modifiées'], 1);
});

test('T2 : une rangée créée avant le 30/11 rougit', () => {
  const r = T.mesurerT2({ avant: scan([rangee('a')]), apres: scan([rangee('a'), e1('x', { date: '2026-11-29' })]) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['créées avant le 30/11'], 1);
});

test('T2 : une rangée FotMob effacée, neuve ou qui reçoit un controle rougit', () => {
  const avant = scan([rangee('a'), rangee('b')]);
  const r = T.mesurerT2({ avant, apres: scan([rangee('a', { controle: 'espn' }), rangee('n')]) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['effacées'], 1);
  assert.equal(r.compte['neuves sans source_ref'], 1);
  assert.equal(r.compte['FotMob avec controle'], 1);
});

test('T2 bis : un résultat gardé modifié rougit', () => {
  const avant = [res('r1', '2026-12-01', 'Alpha Town', 'Beta Rovers')];
  const v = T.conclure(T.mesurerT2bis({ avant, apres: [...avant, res('r2', '2026-12-02', 'Omega', 'Kappa', { source: '365scores' })] }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['ajouts'], 1);
  const r = T.mesurerT2bis({ avant, apres: [{ ...avant[0], homeGoals: 2 }] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['modifiés'], 1);
});

test('T2 bis : une paire de résultats à un jour rougit', () => {
  const avant = [res('r1', '2026-12-01', 'Alpha Town', 'Beta Rovers')];
  const r = T.mesurerT2bis({ avant, apres: [...avant, res('r2', '2026-12-02', 'Beta Rovers', 'Alpha Town', { source: '365scores' })] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['paires à ± 1 jour'], 1);
  assert.equal(T.mesurerT2bis({ avant, apres: [...avant, res('r3', '2026-12-03', 'Alpha Town', 'Beta Rovers')] }).etat, 'vert');
});

const avantT3 = () => [rangee('a'), rangee('z', { date: '2026-09-27', league: 'Copa Chile', home_id: 'fotmob-7', away_id: 'fotmob-8' }), rangee('z2', { date: '2026-09-28', league: 'Copa Chile', home_id: 'fotmob-8', away_id: 'fotmob-7' })];

test('T3 : les paires FotMob d’avant inchangées, vert', () => {
  const v = T.conclure(T.mesurerT3({ avant: T.balayerLignes(avantT3()), apres: T.balayerLignes([...avantT3(), e1('e', { date: '2026-12-10', home_id: 'fotmob-3', away_id: 'fotmob-4' })]) }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['paires FotMob avant'], 1);
  assert.equal(v.compte['cas Copa Chile 27/09 (après)'], 1);
});

test('T3 : un doublon à un jour avec une rangée 365Scores rougit', () => {
  const r = T.mesurerT3({ avant: T.balayerLignes(avantT3()), apres: T.balayerLignes([...avantT3(), e1('e', { date: '2026-12-02', home_id: 'fotmob-2', away_id: 'fotmob-1' })]) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['paires avec une rangée 365Scores'], 1);
  assert.equal(T.pairesProches(legeres([rangee('a'), rangee('b', { date: '2026-12-03' })])).length, 0);
});

// --- Relevé : T4, T6, T11 -------------------------------------------------------------------------------------------
test('relevé : lignes lues, illisibles comptées', () => {
  const { lignes, illisibles } = T.lireLignesDuReleve('{"t":"a"}\n\nnon json\n{"t":"b"}\n');
  assert.equal(lignes.length, 2);
  assert.equal(illisibles, 1);
  assert.deepEqual(T.passesDI1({ history: [{ reason: 'essai I1 (seconde passe)', id: 'c' }, { reason: 'essai I1', id: 'b' }] }), { b: { reason: 'essai I1', id: 'b' }, c: { reason: 'essai I1 (seconde passe)', id: 'c' } });
});

test('segments : avant la passe b, la première passe ; puis chaque passe', () => {
  const passes = [{ nom: 'b', debut: '2026-12-03T03:40:00.000Z', fin: '2026-12-03T03:50:00.000Z' }, { nom: 'c', debut: '2026-12-03T03:51:00.000Z', fin: '2026-12-03T03:55:00.000Z' }];
  const s = T.segmenterReleve([ligne('2026-12-03T03:31:00.000Z'), ligne('2026-12-03T03:45:00.000Z'), ligne('2026-12-03T03:52:00.000Z'), ligne('2026-12-03T03:50:30.000Z')], passes);
  assert.deepEqual(s.map((x) => x.lignes.length), [1, 1, 1, 1]);
  assert.equal(s[0].premiere, true);
  assert.equal(s[3].nom, 'hors passes');
});

test('T11 : un plafond dépassé rougit', () => {
  const seg = [{ nom: 'a', premiere: true, lignes: Array.from({ length: 12 }, (_, i) => ligne(`2026-12-03T03:3${i % 10}:00.000Z`)) }];
  const v = T.conclure(T.mesurerT11({ segments: seg }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['requêtes 365Scores (toutes)'], 12);
  const r = T.mesurerT11({ segments: seg, plafonds: T.PLAFONDS_A_10 });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['plafonds dépassés'], 3);
});

test('T11 : une journée en échec sautée rougit', () => {
  const seg = [{ nom: 'a', premiere: true, lignes: [ligne('2026-12-03T03:31:00.000Z')] }];
  assert.equal(T.conclure(T.mesurerT11({ segments: seg, etapesCalendrier: [{ failedDates: ['2026-12-04'], resumeFrom: '2026-12-04' }] })).etat, 'vert');
  const r = T.mesurerT11({ segments: seg, etapesCalendrier: [{ failedDates: ['2026-12-05', '2026-12-04'], resumeFrom: '2026-12-05' }] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['journées en échec sautées'], 1);
});

const baseT4 = () => ({
  passe2: {
    startedAt: '2026-12-03T04:00:00.000Z', finishedAt: '2026-12-03T04:05:00.000Z',
    steps: [{ key: 'calendrier365', details: { merge: { created: 1, updated: 0, moved: 0, removed: 0, postponed: 0 } } }, { key: 'resultats365', details: {} }]
  },
  legeres: legeres([e1('e', { updated_at: '2026-12-03T03:45:00.000Z' })]),
  resultats: [res('r1', '2026-12-02', 'Alpha Town', 'Beta Rovers', { settledAt: '2026-12-03T03:45:00.000Z' })],
  calendrier: [cal('1', '2026-12-08', 'Omega', 'Kappa', { updatedAt: '2026-12-03T04:01:00.000Z', source: '365scores' })],
  releve: Array.from({ length: 10 }, () => ligne('2026-12-03T04:01:00.000Z'))
});

test('T4 : plus de 15 requêtes dans la seconde passe rougit', () => {
  const v = T.conclure(T.mesurerT4(baseT4()));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['requêtes 365Scores (seconde passe)'], 10);
  const b = baseT4();
  const r = T.mesurerT4({ ...b, releve: [...b.releve, ...Array.from({ length: 6 }, () => ligne('2026-12-03T04:02:00.000Z'))] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(T.mesurerT4({ ...b, passe2: null }).etat, 'non mesuré');
});

test('T4 : une rangée écrite dans la seconde passe rougit', () => {
  const b = baseT4();
  const r = T.mesurerT4({ ...b, legeres: [{ ...b.legeres[0], updated_at: '2026-12-03T04:03:00.000Z' }] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['rangées créées ou modifiées'], 1);
  const r2 = T.mesurerT4({ ...b, resultats: [{ ...b.resultats[0], settledAt: '2026-12-03T04:03:00.000Z' }] });
  assert.equal(r2.compte['résultats créés ou mis à jour'], 1);
  const steps = [b.passe2.steps[0], { key: 'resultats365', details: { compte: { ecrits: { espn: 0, 'non-controle': 0, corrige: 0 }, reprises: 0, confirmes: 1 } } }];
  const r3 = T.mesurerT4({ ...b, passe2: { ...b.passe2, steps } });
  assert.equal(r3.etat, 'ROUGE');
  assert.equal(r3.compte['écritures au bilan de resultats365'], 1);
});

// Lot TW : la passe b (03:00-03:30) a laissé des adresses « manquant » (404 du rejeu réduit) ; la passe c (04:00-04:05)
// les relance. Forme d'I1 : 62 requêtes dans c = 55 relances + 7 lectures ordinaires.
const passeB = { startedAt: '2026-12-03T03:00:00.000Z', finishedAt: '2026-12-03T03:30:00.000Z' };
const lointaine = (i) => `/web/games/allscores/?sports=1&startDate=${i}&onlyMajorGames=false`;
const releveTW = ({ echecsB = 55, relances = 55, ordinaires = 7, feuilles = 0 } = {}) => [
  ...Array.from({ length: echecsB }, (_, i) => ligne('2026-12-03T03:10:00.000Z', lointaine(i), { issue: 'manquant' })),
  ligne('2026-12-03T03:11:00.000Z', '/web/game/?gameId=77'),
  ...Array.from({ length: relances }, (_, i) => ligne('2026-12-03T04:01:00.000Z', lointaine(i), { issue: 'manquant' })),
  ...Array.from({ length: ordinaires }, (_, i) => ligne('2026-12-03T04:02:00.000Z', `/web/games/current/?competitions=${i}`)),
  ...Array.from({ length: feuilles }, (_, i) => ligne('2026-12-03T04:03:00.000Z', `/web/game/?gameId=${1000 + i}`))
];

test('T4 (lot TW) : les relances des échecs de la passe b sont à part et listées ; le rouge connu (82) rougit encore', () => {
  const b = baseT4();
  const v = T.conclure(T.mesurerT4({ ...b, passe1: passeB, releve: releveTW() }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['requêtes 365Scores (seconde passe)'], 62);
  assert.equal(v.compte['adresses « manquant » de la passe b'], 55);
  assert.equal(v.compte['relances d’un échec de b (à part)'], 55);
  assert.equal(v.compte['requêtes comptées (seuil)'], 7);
  assert.equal(v.liste.length, 55);
  assert.equal(v.liste[0], `relance d’un échec de la passe b, à part : ${lointaine(0)} (manquant dans la seconde passe)`);
  assert.ok(T.lignesDeSortie('T4', v).some((l) => l.includes('relance d’un échec de la passe b')));
  // Le rouge connu : 20 feuilles de nos rangées relues dans c (82 requêtes) → 27 comptées > 15.
  const r = T.mesurerT4({ ...b, passe1: passeB, releve: releveTW({ feuilles: 20 }) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['requêtes 365Scores (seconde passe)'], 82);
  assert.equal(r.compte['requêtes comptées (seuil)'], 27);
  // Sans la passe b, rien n'est mis à part : les 62 sont comptées.
  assert.equal(T.mesurerT4({ ...b, releve: releveTW() }).etat, 'ROUGE');
});

test('T4 (lot TW) : une adresse redemandée dans la seconde passe, ou un échec nouveau, reste comptée', () => {
  const b = baseT4();
  // 14 lectures ordinaires + une relance faite deux fois (la seconde est comptée) = 15 comptées : vert tout juste.
  const releve = [...releveTW({ echecsB: 1, relances: 1, ordinaires: 14 }), ligne('2026-12-03T04:04:00.000Z', lointaine(0), { issue: 'manquant' })];
  const v = T.mesurerT4({ ...b, passe1: passeB, releve });
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['relances d’un échec de b (à part)'], 1);
  assert.equal(v.compte['requêtes comptées (seuil)'], 15);
  assert.equal(v.compte['adresses demandées plus d’une fois'], 1);
  assert.ok(v.exemples.some((e) => e.startsWith('adresse demandée 2 fois dans la seconde passe (comptée dès la 2e) : webws.365scores.com/web/games/allscores/')));
  // Un échec nouveau (« manquant » dans c, pas dans b) : compté, 16 > 15.
  const r = T.mesurerT4({ ...b, passe1: passeB, releve: [...releve, ligne('2026-12-03T04:04:30.000Z', '/web/games/current/?competitions=999', { issue: 'manquant' })] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['échecs nouveaux (comptés)'], 1);
  assert.equal(r.compte['requêtes comptées (seuil)'], 16);
  assert.ok(r.exemples.includes('échec nouveau, compté : /web/games/current/?competitions=999'));
  // Les paramètres dans un autre ordre : la même adresse.
  assert.equal(T.adresseDe(ligne('t', '/web/games/?b=2&a=1')), T.adresseDe(ligne('t', '/web/games/?a=1&b=2')));
  assert.notEqual(T.adresseDe(ligne('t', '/web/games/?a=1')), T.adresseDe(ligne('t', '/web/games/?a=2')));
});

test('T6 : une ligne fotmob.com dans le relevé rougit', () => {
  const v = T.conclure(T.mesurerT6({ lignes: [ligne('t'), { t: 't', hote: 'site.api.espn.com', chemin: '/x', issue: 'manquant' }], t6a: { pass: 4, fail: 0 } }));
  assert.equal(v.etat, 'vert');
  const r = T.mesurerT6({ lignes: [ligne('t'), { t: 't', hote: 'www.fotmob.com', chemin: '/api', issue: 'refuse' }] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['appels FotMob'], 1);
  assert.equal(r.compte['hôtes non rejoués'], 1);
  assert.equal(T.mesurerT6({ lignes: [ligne('t')], t6a: { pass: 0, fail: 1 } }).etat, 'ROUGE');
});

test('T5 : une empreinte du moteur différente rougit', () => {
  const ok = { moteur: T.EMPREINTE_MOTEUR_ATTENDUE, candidate: T.EMPREINTE_CANDIDATE_ATTENDUE, fichiers: 40, absents: 0 };
  const v = T.conclure(T.mesurerT5(ok));
  assert.equal(v.etat, 'vert');
  assert.match(v.raison, /à faire par l'orchestrateur/);
  assert.equal(T.mesurerT5({ ...ok, moteur: '0'.repeat(40) }).etat, 'ROUGE');
  assert.equal(T.mesurerT5({ ...ok, candidate: '0'.repeat(16) }).etat, 'ROUGE');
  assert.equal(T.mesurerT5({ ...ok, absents: 1 }).etat, 'ROUGE');
});

// --- T7, T7 bis -----------------------------------------------------------------------------------------------------
const finiT7 = () => ({
  calendrier: [cal('1', '2026-12-02', 'Alpha Town', 'Beta Rovers', { status: 'finished', homeGoals: 1, awayGoals: 0, source: '365scores' })],
  resultats: [res('r1', '2026-12-02', 'Alpha Town', 'Beta Rovers', { source: '365scores' })]
});

test('T7 : un résultat 365Scores sans rangée E1 écrite rougit', () => {
  const v = T.conclure(T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-02' })]) }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['résultats 365Scores'], 1);
  const r = T.mesurerT7({ ...finiT7(), legeres: [] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['résultats sans rangée écrite'], 1);
  assert.equal(r.compte['calendrier sans rangée écrite'], 1);
});

test('T7 (lot TW) : appariement comme la fusion — nom approché compté et listé, les deux camps exigés', () => {
  // Le calendrier garde les noms courts FotMob, la rangée E1 porte ceux du magasin (cas « Man City – Leeds » d'I1).
  const calendrier = [cal('1', '2026-12-02', 'Man City', 'Leeds', { league: 'EPL', status: 'finished', homeGoals: 3, awayGoals: 0, source: '365scores' })];
  const resultats = [res('r1', '2026-12-02', 'Man City', 'Leeds', { league: 'EPL', source: '365scores' })];
  const mci = e1('mci', { date: '2026-12-02', league: 'EPL', home_id: 'fotmob-8456', away_id: 'fotmob-8463', home_name: 'Manchester City', away_name: 'Leeds United' });
  const v = T.conclure(T.mesurerT7({ calendrier, resultats, legeres: legeres([mci]), identite }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['appariés à leur rangée'], 2);
  assert.equal(v.compte['appariés par nom approché'], 2);
  assert.equal(v.liste.length, 2);
  assert.equal(v.liste[0], 'nom approché : calendrier 2026-12-02 EPL : Man City – Leeds ↔ rangée 365:mci 2026-12-02 EPL : Manchester City – Leeds United (espn ; domicile nom approché, extérieur nom approché)');
  assert.ok(T.lignesDeSortie('T7', v).some((l) => l.includes('nom approché : résultat')));
  // Un camp ne suffit jamais : Portsmouth n'est pas Port Vale, même avec l'autre camp égal.
  const port = T.mesurerT7({ calendrier: [], resultats: [res('r2', '2026-12-02', 'Portsmouth', 'Leeds', { source: '365scores' })], legeres: legeres([e1('pv', { date: '2026-12-02', home_name: 'Port Vale', away_name: 'Leeds', home_id: 'fotmob-7', away_id: 'fotmob-8' })]) });
  assert.equal(port.etat, 'ROUGE');
  assert.equal(port.compte['résultats sans rangée écrite'], 1);
  // Deux identifiants de club différents ne vont jamais ensemble, même sous le même nom.
  assert.equal(T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-02', home_id: 'fotmob-3' })]), identite }).etat, 'ROUGE');
  const parId = T.conclure(T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-02' })]), identite }));
  assert.equal(parId.etat, 'vert');
  assert.equal(parId.compte['appariés par nom approché'], 0);
  // Autre championnat, ou deux jours d'écart : pas la rangée.
  assert.equal(T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-02', league: 'League One' })]) }).etat, 'ROUGE');
  assert.equal(T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-04' })]) }).etat, 'ROUGE');
});

test('T7 rouge (lot TW) : toutes les rangées que l’appariement donne au résultat retirées, il rougit', () => {
  const d = finiT7();
  // e : même nom, même jour ; f : le lendemain, sous un nom approché et sans identifiant ; g : une autre affiche.
  const f = { date: '2026-12-03', controle: 'non-controle', home_name: 'Alpha Town Athletic', home_id: null, away_id: null };
  const rangees = legeres([e1('e', { date: '2026-12-02' }), e1('f', f), e1('g', { date: '2026-12-02', home_name: 'Omega', away_name: 'Kappa', home_id: 'fotmob-3', away_id: 'fotmob-4' })]);
  const cibles = T.appariementT7(rangees.filter(T.estE1), identite)('2026-12-02', 'Alpha Town', 'Beta Rovers', 'Championship').map((m) => m.rangee.match_key);
  assert.deepEqual(cibles, ['e', 'f']);
  assert.equal(T.mesurerT7({ ...d, legeres: rangees, identite }).etat, 'vert');
  // Retirer la seule rangée du même nom ne suffit pas : la rangée au nom approché apparie encore le résultat.
  assert.equal(T.mesurerT7({ ...d, legeres: rangees.filter((x) => x.match_key !== 'e'), identite }).etat, 'vert');
  const r = T.mesurerT7({ ...d, legeres: rangees.filter((x) => !cibles.includes(x.match_key)), identite });
  assert.equal(r.etat, 'ROUGE');
  assert.ok(r.exemples.includes('résultat sans rangée : 2026-12-02 Championship : Alpha Town – Beta Rovers 1-0 (365scores)'));
});

test('T7 : une rangée E1 encore à lire ne vaut pas rangée écrite', () => {
  const r = T.mesurerT7({ ...finiT7(), legeres: legeres([e1('e', { date: '2026-12-02', controle: 'a-lire' })]) });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['résultats sans rangée écrite'], 1);
});

const trou = () => {
  const resultatsAvant = [res('r1', '2026-12-01', 'Alpha Town', 'Beta Rovers'), res('r0', '2026-11-20', 'Omega', 'Kappa')];
  const calAvant = [cal('1', '2026-12-01', 'Alpha Town', 'Beta Rovers', { status: 'finished', homeGoals: 1, awayGoals: 0 })];
  const legeresAvant = legeres([rangee('k', { date: '2026-11-20', home_name: 'Omega', away_name: 'Kappa' })]);
  return { resultatsAvant, resultatsApres: resultatsAvant, calAvant, calApres: calAvant, legeresAvant, jusqua: '2026-12-03' };
};

test('T7 bis : un résultat FotMob du trou sans rangée reçoit sa rangée E1, sinon rouge', () => {
  const d = trou();
  const v = T.conclure(T.mesurerT7bis({ ...d, legeresApres: [...d.legeresAvant, ...legeres([e1('e', { controle: 'non-controle' })])] }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['résultats FotMob du trou sans rangée'], 1);
  assert.equal(v.compte['rangée E1 reçue'], 1);
  assert.equal(T.mesurerT7bis({ ...d, legeresApres: d.legeresAvant }).etat, 'ROUGE');
});

test('T7 bis : un résultat ou une entrée du calendrier changés rougissent', () => {
  const d = trou();
  const recue = [...d.legeresAvant, ...legeres([e1('e')])];
  const r = T.mesurerT7bis({ ...d, legeresApres: recue, resultatsApres: [{ ...d.resultatsAvant[0], source: '365scores' }, d.resultatsAvant[1]] });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte['résultat ou calendrier changé'], 1);
  const r2 = T.mesurerT7bis({ ...d, legeresApres: recue, calApres: [{ ...d.calAvant[0], source: '365scores' }] });
  assert.equal(r2.compte['résultat ou calendrier changé'], 1);
});

// --- T9, T10 --------------------------------------------------------------------------------------------------------
const clubsT9 = { 10: 'fotmob-1', 20: 'fotmob-2', 30: 'fotmob-3', 40: 'fotmob-4' };
const optsT9 = { competitionDe: (id) => (id === 1 ? { league: 'Championship' } : null), clubDe: (id) => (clubsT9[id] ? { teamId: clubsT9[id] } : null) };
const jeu = (id, h, a, startTime, competitionId = 1) => ({ id, competitionId, startTime, homeCompetitor: { id: h }, awayCompetitor: { id: a } });
const jeuxT9 = () => [jeu(1, 10, 20, '2026-12-04T19:45:00+00:00'), jeu(1, 10, 20, '2026-12-04T19:45:00+00:00'), jeu(2, 30, 40, '2026-12-05T00:30:00+01:00'), jeu(3, 10, 99, '2026-12-05T15:00:00Z'), jeu(4, 10, 30, '2026-12-05T15:00:00Z', 7)];

test('T9 : les clés 365Scores au jour UTC, par les identifiants de B', () => {
  const k = T.clesDe365(jeuxT9(), optsT9);
  assert.deepEqual([...k.cles].sort(), ['fotmob:fotmob-1|fotmob-2|2026-12-04', 'fotmob:fotmob-3|fotmob-4|2026-12-04']);
  assert.equal(k.horsTable, 1);
  assert.equal(k.horsCompetitions, 1);
  assert.equal(k.matchs, 4);
  assert.equal(T.jeuxDe({ games: [1, 2] }).length, 2);
});

test('T9 : une clé au jour décalé rougit', () => {
  const k = T.clesDe365(jeuxT9(), optsT9);
  const jours = new Set(['2026-12-04', '2026-12-05']);
  const gelees = [{ cle: 'fotmob:fotmob-1|fotmob-2|2026-12-04' }, { cle: 'fotmob:fotmob-3|fotmob-4|2026-12-04' }, { cle: 'nom:x|y|2026-12-04' }, { cle: 'fotmob:fotmob-1|fotmob-4|2026-12-20' }];
  const v = T.conclure(T.mesurerT9({ gelees, cles365: k.cles, parPaire: k.parPaire, joursAvecListe: jours }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['égales'], 2);
  assert.equal(v.compte['clés « nom: »'], 1);
  assert.equal(v.compte['jours sans liste'], 1);
  const r = T.mesurerT9({ gelees: [{ cle: 'fotmob:fotmob-1|fotmob-2|2026-12-05' }, gelees[1], { cle: 'fotmob:fotmob-4|fotmob-3|2026-12-04' }], cles365: k.cles, parPaire: k.parPaire, joursAvecListe: jours });
  assert.equal(r.etat, 'ROUGE');
  // Lot TW : le jour décalé est compté à part et plafonné (1 sur 3 comparables > 3 %) ; le sens inversé le MÊME jour est une faute.
  assert.equal(r.compte['jour décalé (± 1 jour)'], 1);
  assert.equal(r.compte['non égales (fautes)'], 1);
  assert.equal(r.exemples[0], 'sens inversé le même jour : fotmob:fotmob-4|fotmob-3|2026-12-04 (365Scores : fotmob-3|fotmob-4|2026-12-04)');
  assert.equal(r.liste[0], 'jour décalé (± 1 jour) : fotmob:fotmob-1|fotmob-2|2026-12-05 (365Scores : 2026-12-04)');
});

// Lot TW : 40 affiches égales le 04/12, puis un cas de chaque classe. Clubs 365Scores n → « fotmob-n » (999 : hors de B).
const optsTW = {
  competitionDe: (id) => (id === 1 ? { league: 'Championship' } : id === 2 ? { league: 'FA Cup - England' } : null),
  clubDe: (id) => (id === 999 ? null : { teamId: `fotmob-${id}` })
};
const cleTW = (h, a, d) => `fotmob:fotmob-${h}|fotmob-${a}|${d}`;
const jeuxTW = () => [
  ...Array.from({ length: 40 }, (_, i) => jeu(100 + i, 200 + 2 * i, 201 + 2 * i, '2026-12-04T15:00:00Z')),
  jeu(1, 10, 11, '2026-12-05T15:00:00Z'), // (c) : gelée le 05 (égale) et le 04 (périmée)
  jeu(2, 12, 13, '2026-12-05T15:00:00Z'), // (d) : gelée 13|12 le 04, l'autre manche
  jeu(3, 14, 15, '2026-12-06T15:00:00Z'), // jour décalé : gelée 14|15 le 05
  jeu(4, 16, 17, '2026-12-06T15:00:00Z', 2) // la FA Cup le 06 seulement : (b) pour une gelée FA Cup le 04
];
const geleesTW = () => [
  ...Array.from({ length: 40 }, (_, i) => ({ cle: cleTW(200 + 2 * i, 201 + 2 * i, '2026-12-04'), league: 'Championship' })),
  { cle: cleTW(10, 11, '2026-12-05'), league: 'Championship' },
  { cle: cleTW(10, 11, '2026-12-04'), league: 'Championship' },
  { cle: cleTW(13, 12, '2026-12-04'), league: 'Championship' },
  { cle: cleTW(14, 15, '2026-12-05'), league: 'Championship' },
  { cle: 'fotmob:fotmob-18|fotmob-hors-b|2026-12-04', league: 'Championship' },
  { cle: cleTW(16, 18, '2026-12-04'), league: 'FA Cup - England' }
];
const mesurerTW = ({ gelees = geleesTW(), jeux = jeuxTW(), ligues = new Set(['Championship', 'FA Cup - England']) } = {}) => {
  const k = T.clesDe365(jeux, optsTW);
  const idsB = new Set(Array.from({ length: 300 }, (_, i) => `fotmob-${i}`));
  return T.mesurerT9({ gelees, cles365: k.cles, parPaire: k.parPaire, presence: k.presence, joursAvecListe: new Set(['2026-12-04', '2026-12-05', '2026-12-06']), idsB, ligues });
};

test('T9 (lot TW) : les classes (a) à (d) sortent des comparables, comptées et listées ; jour décalé plafonné ; vert', () => {
  const v = T.conclure(mesurerTW());
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte['clés des jours comparés'], 46);
  assert.equal(v.compte['(a) club hors de B'], 1);
  assert.equal(v.compte['(b) compétition absente de la liste du jour'], 1);
  assert.equal(v.compte['(c) clé périmée'], 1);
  assert.equal(v.compte['(d) autre manche'], 1);
  assert.equal(v.compte.comparables, 42);
  assert.equal(v.compte['jour décalé (± 1 jour)'], 1);
  assert.equal(v.compte['reste (égalité stricte)'], 41);
  assert.equal(v.compte['égales'], 41);
  assert.deepEqual(v.liste, [
    'jour décalé (± 1 jour) : fotmob:fotmob-14|fotmob-15|2026-12-05 (365Scores : 2026-12-06)',
    '(b) compétition absente de la liste du jour : FA Cup - England le 2026-12-04 (0 match dans les listes enregistrées ; 1 clé(s) gelée(s) en attente) : fotmob:fotmob-16|fotmob-18|2026-12-04',
    '(c) clé périmée : fotmob:fotmob-10|fotmob-11|2026-12-04 (la clé gelée fotmob:fotmob-10|fotmob-11|2026-12-05 est égale à une clé 365Scores)',
    '(d) autre manche : fotmob:fotmob-13|fotmob-12|2026-12-04 (365Scores : fotmob-12|fotmob-13 le 2026-12-05)',
    '(a) club hors de B : fotmob:fotmob-18|fotmob-hors-b|2026-12-04 (fotmob-hors-b hors de B)'
  ]);
  assert.match(v.raison, /hors comparables, listées : \(a\) 1, \(b\) 1 \(plafond 10 %\), \(c\) 1, \(d\) 1/);
  assert.ok(T.lignesDeSortie('T9', v).some((l) => l.includes('(b) compétition absente de la liste du jour : FA Cup - England le 2026-12-04')));
});

test('T9 (lot TW) : rouges connus — trop de jours décalés, classe (b) au-delà de 10 %, sens inversé le même jour, absente', () => {
  // Deux jours décalés pour 43 comparables : 2 > 3 % de 43.
  const deux = mesurerTW({ gelees: [...geleesTW(), { cle: cleTW(20, 21, '2026-12-04'), league: 'Championship' }], jeux: [...jeuxTW(), jeu(5, 20, 21, '2026-12-05T15:00:00Z')] });
  assert.equal(deux.etat, 'ROUGE');
  assert.equal(deux.compte['jour décalé (± 1 jour)'], 2);
  assert.match(deux.raison, /^2 jour\(s\) décalé\(s\) sur 43 comparable\(s\)/);
  // Cinq clés FA Cup en attente pour 42 comparables : 5 > 10 % de 42.
  const fa = mesurerTW({ gelees: [...geleesTW(), ...[19, 21, 23, 25].map((n) => ({ cle: cleTW(n, n + 1, '2026-12-04'), league: 'FA Cup - England' }))] });
  assert.equal(fa.etat, 'ROUGE');
  assert.equal(fa.compte['(b) compétition absente de la liste du jour'], 5);
  assert.match(fa.raison, /^\(b\) 5 clé\(s\) d’une compétition absente de la liste du jour pour 42 comparable\(s\)/);
  // L'affiche à l'envers le même jour : une faute, pas « l'autre manche » (41 sur 42 < 99 %).
  const inv = mesurerTW({ gelees: [...geleesTW(), { cle: cleTW(201, 200, '2026-12-04'), league: 'Championship' }] });
  assert.equal(inv.etat, 'ROUGE');
  assert.equal(inv.compte['(d) autre manche'], 1);
  assert.deepEqual(inv.exemples, ['sens inversé le même jour : fotmob:fotmob-201|fotmob-200|2026-12-04 (365Scores : fotmob-200|fotmob-201|2026-12-04)']);
  // Absente alors que sa compétition joue ce jour-là, ou d'une compétition non suivie : une faute.
  const abs = mesurerTW({ gelees: [...geleesTW(), { cle: cleTW(30, 31, '2026-12-04'), league: 'Championship' }, { cle: cleTW(32, 33, '2026-12-04'), league: 'Ligue inconnue' }] });
  assert.equal(abs.etat, 'ROUGE');
  assert.equal(abs.compte['non égales (fautes)'], 2);
  assert.match(abs.exemples[0], /^absente chez 365Scores : fotmob:fotmob-30\|fotmob-31\|2026-12-04 \(Championship : 40 match\(s\) de cette compétition ce jour-là\)$/);
});

test('T9 rouge (lot TW) : toutes les listes décalées d’un jour rougissent encore', () => {
  const decale = jeuxTW().map((g) => ({ ...g, startTime: new Date(Date.parse(g.startTime) + 86_400_000).toISOString() }));
  const r = mesurerTW({ jeux: decale });
  assert.equal(r.etat, 'ROUGE');
  // La condition « complet » du témoin : les jours décalés passent le plafond.
  assert.ok(r.compte['jour décalé (± 1 jour)'] > T.PART_JOUR_DECALE_MAX * r.compte.comparables);
  assert.equal(r.compte['jour décalé (± 1 jour)'], 41);
  assert.equal(r.compte['égales'], 0);
});

test('T9 (lot TW) : la présence par compétition et par jour, et la requête des clés gelées (base en mémoire)', async () => {
  const k = T.clesDe365([...jeuxTW(), jeu(6, 999, 10, '2026-12-04T12:00:00Z')], optsTW);
  assert.equal(k.presence.get('Championship|2026-12-04'), 41); // le club hors de B compte pour la présence
  assert.equal(k.presence.get('FA Cup - England|2026-12-06'), 1);
  assert.equal(k.presence.get('FA Cup - England|2026-12-04'), undefined);
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(':memory:');
  try {
    db.exec('CREATE TABLE engine_picks (fixture_key TEXT NOT NULL, league TEXT, date TEXT NOT NULL, market TEXT)');
    const ins = db.prepare('INSERT INTO engine_picks (fixture_key, league, date, market) VALUES (?, ?, ?, ?)');
    ins.run('fotmob:fotmob-1|fotmob-2|2026-12-04', 'Championship', '2026-12-04', '1x2');
    ins.run('fotmob:fotmob-1|fotmob-2|2026-12-04', 'Championship', '2026-12-04', 'btts');
    ins.run('fotmob:fotmob-3|fotmob-4|2026-12-12', 'EPL', '2026-12-12', '1x2');
    const lues = db.prepare(T.REQUETE_GELEES_T9).all('2026-12-04', '2026-12-11');
    assert.deepEqual(lues.map((x) => ({ ...x })), [{ cle: 'fotmob:fotmob-1|fotmob-2|2026-12-04', date: '2026-12-04', league: 'Championship' }]);
  } finally {
    db.close();
  }
});

test('T10 : une rangée sous le jumeau de Vicenza ou hors de B rougit', () => {
  const idsB = new Set(['fotmob-1', 'fotmob-2', T.VICENZA]);
  const base = legeres([e1('1', { home_id: T.VICENZA }), e1('2', { home_id: 'fotmob-77', meta: '{"identite365":"calendrier"}' }), rangee('f', { home_id: 'fotmob-88' })]);
  const v = T.conclure(T.mesurerT10({ legeres: base, idsB }));
  assert.equal(v.etat, 'vert');
  assert.equal(v.compte[`Vicenza sous ${T.VICENZA}`], 1);
  assert.equal(v.compte['rapprochées par le calendrier'], 1);
  const r = T.mesurerT10({ legeres: [...base, ...legeres([e1('3', { away_id: T.JUMEAU_VICENZA }), e1('4', { home_id: 'fotmob-99' })])], idsB });
  assert.equal(r.etat, 'ROUGE');
  assert.equal(r.compte[`sous ${T.JUMEAU_VICENZA}`], 1);
  assert.equal(r.compte['hors de la table B (hors rapprochement)'], 2);
});

// --- Options et refus -----------------------------------------------------------------------------------------------
test('options : rouge T1 bis reconnu, option inconnue refusée', () => {
  let o = null;
  assert.doesNotThrow(() => {
    o = T.lireOptions(['--i1', path.join(T.BAC, 'i1'), '--rouge', 'T1 bis', '--rouge', 't7bis,T2'], {});
  });
  assert.deepEqual([...o.rouges].sort(), ['T1 bis', 'T2', 'T7 bis']);
  assert.throws(() => T.lireOptions(['--i1', 'x', '--vite'], {}), /option inconnue/);
  assert.throws(() => T.lireOptions(['--rouge', 'T13', '--i1', 'x'], {}), /inconnu/);
  assert.throws(() => T.lireOptions([], {}), /--i1/);
});

test('refus de démarrer : base hors du bac à sable, même base avant et après', () => {
  const i1 = path.join(T.BAC, 'pistes', 'p-365', 'essais-tmp', 'i1');
  const travail = ['--travail', path.join(T.BAC, 'x')];
  const meme = T.refusDeDemarrer(T.lireOptions(['--i1', i1, '--avant-base', path.join(i1, 'base', 'match-stats.db'), ...travail], {}), () => true);
  assert.equal(meme.length, 1);
  assert.match(meme[0], /même fichier/);
  const ailleurs = T.refusDeDemarrer(T.lireOptions(['--i1', i1, '--avant-base', path.resolve('/ailleurs/match-stats.db'), ...travail], {}), () => true);
  assert.ok(ailleurs.some((x) => /la base d’avant : .*n'est pas sous/.test(x)));
  assert.ok(T.refusDeDemarrer(T.lireOptions(['--i1', i1, ...travail], {}), () => false).some((x) => /n'existe pas/.test(x)));
  assert.deepEqual(T.refusDeDemarrer(T.lireOptions(['--i1', i1, ...travail], {}), () => true), []);
});

// =====================================================================================================================
// retirer-365.mjs : gardes, plan à blanc, témoin (H.6)
// =====================================================================================================================
test('retrait : chemins hors du bac à sable refusés, vraie base seulement en clair', () => {
  const ok = { bac: BAC_ESSAI, vraieBase: path.resolve('/zz/CoteMaster/match-stats.db'), runtimeReel: path.resolve('/zz/depot/server/data/runtime') };
  assert.deepEqual(R.refusDesChemins({ base: path.join(BAC_ESSAI, 'a.db'), runtime: path.join(BAC_ESSAI, 'rt'), ...ok }), []);
  assert.deepEqual(R.refusDesChemins({ base: ok.vraieBase, runtime: ok.runtimeReel, ...ok }), []);
  assert.equal(R.refusDesChemins({ base: ok.vraieBase, runtime: ok.runtimeReel, ...ok, copieSeulement: true }).length, 2);
  assert.match(R.refusDesChemins({ base: path.resolve('/zz/ailleurs.db'), runtime: ok.runtimeReel, ...ok })[0], /ni sous/);
  assert.match(R.refusDesChemins({ base: path.join(BAC_ESSAI, 'a.db'), runtime: path.resolve('/zz/autre-runtime'), ...ok })[0], /le runtime/);
  assert.match(R.refusDesChemins({ base: null, runtime: ok.runtimeReel, ...ok })[0], /--base manque/);
  assert.match(R.refusDesChemins({ base: path.join(BAC_ESSAI, 'OneDrive', 'a.db'), runtime: ok.runtimeReel, ...ok })[0], /OneDrive/);
});

test('retrait : sauvegarde exigée, existante et SQLite', () => {
  const tete = Buffer.concat([Buffer.from('SQLite format 3', 'latin1'), Buffer.from([0])]);
  const stat = (p) => {
    if (p.endsWith('absente.db')) throw new Error('ENOENT');
    return { isFile: () => true, size: p.endsWith('vide.db') ? 0 : 4096, mtimeMs: Date.parse('2026-12-03T18:00:00Z') };
  };
  const o = { stat, debut: (p) => (p.endsWith('texte.db') ? Buffer.from('pas une base du tout') : tete) };
  assert.equal(R.etatDeLaSauvegarde(null, 'b.db', o).ok, false);
  assert.equal(R.etatDeLaSauvegarde('b.db', 'b.db', o).ok, false);
  assert.match(R.etatDeLaSauvegarde('absente.db', 'b.db', o).raison, /introuvable/);
  assert.match(R.etatDeLaSauvegarde('vide.db', 'b.db', o).raison, /vide/);
  assert.match(R.etatDeLaSauvegarde('texte.db', 'b.db', o).raison, /pas une base SQLite/);
  const bon = R.etatDeLaSauvegarde('copie.db', 'b.db', o);
  assert.equal(bon.ok, true);
  assert.match(bon.raison, /sauvegarde trouvée/);
});

test('retrait : le port 4000 qui répond, sondé sur 127.0.0.1 et ::1', async () => {
  const sonde = (etats) => async (port, h) => etats[h];
  assert.equal((await R.serveurFerme({ sonder: sonde({ '127.0.0.1': 'ferme', '::1': 'ferme' }) })).ferme, true);
  assert.equal((await R.serveurFerme({ sonder: sonde({ '127.0.0.1': 'ferme', '::1': 'erreur EADDRNOTAVAIL' }) })).ferme, true);
  assert.equal((await R.serveurFerme({ sonder: sonde({ '127.0.0.1': 'repond', '::1': 'ferme' }) })).ferme, false);
  assert.equal((await R.serveurFerme({ sonder: sonde({ '127.0.0.1': 'ferme', '::1': 'silence' }) })).ferme, false);
});

test('retrait : le port 4000 refuse seulement la vraie base ou le vrai runtime (Reprise 1)', async () => {
  let sondes = 0;
  const ouvert = async () => {
    sondes++;
    return 'repond';
  };
  const copie = { base: path.join(BAC_ESSAI, 'pistes', 'p-365', 'essais-tmp', 'i1', 'base', 'match-stats.db'), runtime: path.join(BAC_ESSAI, 'pistes', 'p-365', 'essais-tmp', 'i1', 'runtime-apres'), bac: BAC_ESSAI };
  // Une copie sous le bac à sable, port ouvert simulé : acceptée, le port n'est pas même sondé.
  const a = await R.refusDuPort({ ...copie, sonder: ouvert });
  assert.equal(a.refus, null);
  assert.equal(a.sonde, false);
  assert.equal(sondes, 0);
  assert.equal(R.cibleReelle(copie), false);
  // La vraie base, port ouvert simulé : refusée.
  const vraie = { ...copie, base: path.resolve('/zz/CoteMaster/match-stats.db') };
  assert.equal(R.cibleReelle(vraie), true);
  const b = await R.refusDuPort({ ...vraie, sonder: ouvert });
  assert.match(b.refus ?? '', /port 4000/);
  assert.equal(b.sonde, true);
  // Le vrai runtime (hors du bac), port ouvert simulé : refusé aussi ; port fermé : accepté.
  const c = await R.refusDuPort({ ...copie, runtime: path.resolve('/zz/Bureau/ProjetBot/server/data/runtime'), sonder: ouvert });
  assert.ok(c.refus);
  const d = await R.refusDuPort({ ...vraie, sonder: async () => 'ferme' });
  assert.equal(d.refus, null);
  assert.equal(d.sonde, true);
});

test('retrait : options, à blanc par défaut', () => {
  assert.equal(R.lireOptionsRetrait(['--base', 'x', '--runtime', 'y'], {}).apply, false);
  assert.throws(() => R.lireOptionsRetrait(['--apply', '--temoin'], {}), /ne vont pas ensemble/);
  assert.throws(() => R.lireOptionsRetrait(['--rouge'], {}), /avec --temoin/);
  assert.throws(() => R.lireOptionsRetrait(['--base'], {}), /attend une valeur/);
  assert.throws(() => R.lireOptionsRetrait(['--vite'], {}), /option inconnue/);
  const o = R.lireOptionsRetrait(['--temoin', '--base', 'x', '--runtime', 'y'], {});
  assert.match(o.avantBase, /magasin-2026-12-02\.db$/);
  assert.match(o.avantRuntime, /mesure-365/);
});

test('retrait : format JSON d’origine gardé', () => {
  assert.deepEqual(R.formatDe('[\n  {"a":1}\n]'), { indent: 2, finalNewline: false });
  assert.deepEqual(R.formatDe('[{"a":1}]\n'), { indent: 0, finalNewline: true });
  assert.deepEqual(R.formatDe('{\n\t"a": 1\n}'), { indent: '\t', finalNewline: false });
});

const planEssai = () => {
  const resultats = [res('r1', '2026-12-01', 'Alpha Town', 'Beta Rovers', { source: '365scores' }), res('r2', '2026-11-28', 'Omega', 'Kappa')];
  const calendrier = [
    cal('c1', '2026-12-01', 'Alpha Town', 'Beta Rovers', { status: 'finished', homeGoals: 1, awayGoals: 0, source: '365scores' }),
    cal('c2', '2026-12-09', 'Omega', 'Kappa', { source: '365scores' }),
    cal('c3', '2026-11-28', 'Omega', 'Kappa', { status: 'finished', homeGoals: 2, awayGoals: 2 })
  ];
  const paris = [{ id: 'p1', status: 'won', legs: [{ homeName: 'Alpha Town', awayName: 'Beta Rovers', commenceTime: '2026-12-01T20:00:00Z', status: 'won', settledBy: 'auto', settledScore: '1-0', settledResultId: resultats[0].matchId }, { status: 'won', settledResultId: resultats[1].matchId }] }];
  const pronostics = [{ id: 'q1', status: 'lost', settledResultId: calendrier[0].matchId, homeName: 'Alpha Town', awayName: 'Beta Rovers', day: '2026-12-01' }, { id: 'q2', status: 'pending' }];
  const rangees = [{ match_key: 'k1', match_id: 'm1', source_ref: '365:1', date: '2026-12-01', controle: 'espn' }, { match_key: 'k2', match_id: 'm2', source_ref: '365:2', date: '2026-12-02', controle: 'non-controle' }];
  return { rangees, resultats, calendrier, paris, pronostics };
};

test('retrait : le plan à blanc compte rangées, résultats, calendrier, règlements, fichiers et alertes', () => {
  const e = planEssai();
  const p = R.planDuRetrait({
    ...e, fichiersPresents: ['resultats-365.json', 'bascule-365.json', 'resultats-365.retire-2026-12-03.json', 'bets.json'],
    statut: { alerts: { source365: { x: 1 }, audit: null } }, jour: '2026-12-03', maintenant: '2026-12-03T20:00:00.000Z'
  });
  assert.equal(p.rangees, 2);
  assert.deepEqual(p.parControle, { espn: 1, 'non-controle': 1 });
  assert.equal(p.resultatsRetires.length, 1);
  assert.equal(p.resultatsGardes.length, 1);
  assert.equal(p.remises.length, 1);
  assert.deepEqual(p.calendrierApres[0], { ...e.calendrier[0], status: 'scheduled', homeGoals: null, awayGoals: null, updatedAt: '2026-12-03T20:00:00.000Z' });
  assert.equal(p.calendrierApres[0].source, '365scores');
  assert.equal(p.calendrierApres[1], e.calendrier[1]);
  assert.equal(p.calendrierApres[2], e.calendrier[2]);
  assert.equal(p.laissees.scheduled, 1);
  assert.equal(p.parisRegles.length, 1);
  assert.equal(p.pronosticsRegles.length, 1);
  assert.deepEqual(p.renommages, [{ de: 'resultats-365.json', vers: 'resultats-365.retire-2026-12-03-2.json' }, { de: 'bascule-365.json', vers: 'bascule-365.retire-2026-12-03.json' }]);
  assert.deepEqual(p.absents, ['sante-365.json', 'sante-espn.json', 'corrections-365.json']);
  assert.deepEqual(p.alertes, ['source365']);
  const lignes = R.lignesDuPlan(p);
  assert.match(lignes[0], /^1\. magasin \(à blanc\) : 2 rangée/);
  assert.ok(lignes.some((l) => /pari p1 sélection 1/.test(l)));
  assert.ok(lignes.some((l) => /pronostic q1/.test(l)));
});

test('retrait : scores corrigés par Pierre effacés comme les autres, listés à part avec ancien et nouveau (Reprise 1)', () => {
  const e = planEssai();
  const etat365 = {
    rencontres: {
      '365:1': { verdict: 'corrige', date: '2026-12-01', home: { nom: 'Alpha Town' }, away: { nom: 'Beta Rovers' }, fin: { scoreFinal: { home: 1, away: 1 } }, correction: { score: [2, 1], fin: null, attribue: false }, ecrit: { resultId: 'r1' } },
      '365:7': { verdict: 'corrige', date: '2026-12-02', home: { nom: 'Omega' }, away: { nom: 'Kappa' }, fin: null, correction: { score: [0, 3], fin: 'awarded_win', attribue: true }, ecrit: null },
      '365:8': { verdict: 'espn', date: '2026-12-02', home: { nom: 'Omega' }, away: { nom: 'Kappa' }, fin: { scoreFinal: [1, 0] }, correction: null, ecrit: null }
    }
  };
  const rangees = [...e.rangees, { match_key: 'k3', match_id: 'm3', source_ref: '365:3', date: '2026-12-02', league: 'Championship', home_name: 'Kappa', away_name: 'Omega', home_goals: 4, away_goals: 0, controle: 'corrige' }];
  const p = R.planDuRetrait({ ...e, rangees, etat365, jour: '2026-12-03', maintenant: '2026-12-03T20:00:00.000Z' });
  // § 13.3 à la lettre : le résultat corrigé est retiré comme les autres.
  assert.deepEqual(p.resultatsRetires.map((x) => x.id), ['r1']);
  // Listés à part : l'attribué (jamais écrit) et le contrôle « espn » n'y sont pas.
  assert.deepEqual(p.corrections.map((c) => [c.ref, c.ancien, c.nouveau, c.resultat]), [['365:1', '1-1', '2-1', 'r1'], ['365:3', null, '4-0', null]]);
  const lignes = R.lignesDuPlan(p);
  assert.match(lignes.find((l) => l.startsWith('2. ')), /1 entrée\(s\) source « 365scores » à retirer de match-results\.json ; 1 gardée\(s\) ; 2 match\(s\) au score corrigé par Pierre/);
  const listees = lignes.filter((l) => l.includes(R.LIBELLE_CORRECTION));
  assert.equal(R.LIBELLE_CORRECTION, 'score corrigé par Pierre, perdu au retrait : à ressaisir à la main si besoin');
  assert.equal(listees.length, 2);
  assert.match(listees[0], /Alpha Town – Beta Rovers du 01\/12 \(365:1\) : ancien 1-1 \(365Scores\), nouveau 2-1 \(Pierre\) ; résultat r1 retiré$/);
  assert.match(listees[1], /Kappa – Omega du 02\/12 \(365:3\) : ancien inconnu, nouveau 4-0 \(Pierre\)$/);
  // Les lignes à part suivent le point 2, avant le point 3.
  assert.ok(lignes.indexOf(listees[1]) < lignes.findIndex((l) => l.startsWith('3. ')));
});

test('retrait : alertes 365 effacées, les autres gardées', () => {
  const s = { history: [1], alerts: { source365: { a: 1 }, controle365: null, audit: { b: 2 } } };
  const r = R.sansAlertes365(s);
  assert.deepEqual(r.effacees, ['source365', 'controle365']);
  assert.deepEqual(r.statut.alerts, { audit: { b: 2 } });
  assert.deepEqual(r.statut.history, [1]);
  assert.ok(Object.hasOwn(s.alerts, 'source365'));
  assert.deepEqual(R.sansAlertes365({ alerts: { audit: null } }).effacees, []);
});

const runtimeEssai = () => ({
  listeAvant: ['bets.json', 'match-results.json', 'predictions.json', 'refresh-status.json', 'season-calendar.json'],
  // Relecture Fable B2 : un statut d'après retrait a des repères (ceux des autres étapes) et un historique sans détails 365.
  statutApres: { alerts: { audit: null }, stepsLastSuccess: { reperes: '2026-12-03T04:00:00.000Z', tableJourJ: '2026-12-03T04:00:00.000Z' }, history: [{ finishedAt: '2026-12-03T04:00:00.000Z', steps: [{ key: 'reperes', status: 'ok', details: { n: 1 } }, { key: 'resultats365', status: 'ok' }] }] },
  calAvant: [cal('c1', '2026-12-05', 'Alpha Town', 'Beta Rovers'), cal('c2', '2026-11-28', 'Omega', 'Kappa', { status: 'finished', homeGoals: 2, awayGoals: 2 })],
  calApres: [cal('c1', '2026-12-05', 'Alpha Town', 'Beta Rovers', { source: '365scores', updatedAt: '2026-12-03T04:00:00.000Z' }), cal('c2', '2026-11-28', 'Omega', 'Kappa', { status: 'finished', homeGoals: 2, awayGoals: 2 }), cal('c9', '2026-12-12', 'Kappa', 'Omega', { source: '365scores' })],
  resAvant: [res('r2', '2026-11-28', 'Omega', 'Kappa')],
  resApres: [res('r2', '2026-11-28', 'Omega', 'Kappa')]
});
const ranges = ['resultats-365.retire-2026-12-03.json', 'bascule-365.retire-2026-12-03.json', 'calibration-en-cours.json', 'controle-quotidien.json', 'sante-fotmob.json'];

test('témoin du retrait : un fichier 365 laissé actif rougit', () => {
  const b = runtimeEssai();
  const vert = R.verifierRuntime({ ...b, listeApres: [...b.listeAvant, ...ranges] });
  assert.deepEqual(vert.map((v) => v.etat), ['vert', 'vert', 'vert', 'vert', 'vert', 'vert']);
  assert.equal(vert[5].nom, 'repères 365');
  assert.equal(vert[2].compte['source seule'], 1);
  assert.equal(vert[2].compte['créées (laissées)'], 1);
  const rouge = R.verifierRuntime({ ...b, listeApres: [...b.listeAvant, ...ranges, 'resultats-365.json'] });
  assert.equal(rouge[0].etat, 'ROUGE');
  assert.equal(rouge[0].compte['fichiers 365 actifs'], 1);
});

test('témoin du retrait : un fichier neuf inconnu ou une alerte 365 restante rougit', () => {
  const b = runtimeEssai();
  const v = R.verifierRuntime({ ...b, listeApres: [...b.listeAvant, ...ranges, 'journal-365.json'], statutApres: { alerts: { controle365: { n: 1 } } } });
  assert.equal(v[1].etat, 'ROUGE');
  assert.equal(v[4].etat, 'ROUGE');
  assert.deepEqual(R.fichiersNeufsInconnus(b.listeAvant, [...b.listeAvant, ...ranges, 'journal-365.json']), ['journal-365.json']);
});

test('témoin du retrait : calendrier changé hors source ou résultat 365Scores restant rougit', () => {
  const b = runtimeEssai();
  const liste = [...b.listeAvant, ...ranges];
  // Lot TW : un report de 365Scores seul serait laissé (test suivant) ; le report AVEC un `round` reste une faute.
  const c = R.verifierRuntime({ ...b, listeApres: liste, calApres: [{ ...b.calApres[0], status: 'postponed', round: '15' }, b.calApres[1]] });
  assert.equal(c[2].etat, 'ROUGE');
  assert.equal(c[2].compte['changées hors source'], 1);
  assert.deepEqual(c[2].fautes, ['changée hors source : 2026-12-05 Championship : Alpha Town – Beta Rovers (status, round)']);
  const r = R.verifierRuntime({ ...b, listeApres: liste, resApres: [...b.resApres, res('r9', '2026-12-02', 'Alpha Town', 'Kappa', { source: '365scores' })] });
  assert.equal(r[3].etat, 'ROUGE');
  assert.equal(r[3].compte['restants 365Scores'], 1);
});

test('témoin du retrait (lot TW) : re-programmation et report de 365Scores laissés, listés à part ; rouges connus', () => {
  const b = runtimeEssai();
  const liste = [...b.listeAvant, ...ranges];
  const a0 = b.calAvant[0];
  const bouge = { ...a0, date: '2026-12-06', matchId: 'cal-2026-12-06-alpha-town-beta-rovers', source: '365scores' };
  const c3 = cal('c3', '2026-12-07', 'Kappa', 'Alpha Town');
  const v = R.verifierRuntime({ ...b, listeApres: liste, calAvant: [...b.calAvant, c3], calApres: [bouge, b.calApres[1], b.calApres[2], { ...c3, status: 'postponed', source: '365scores' }] });
  assert.equal(v[2].etat, 'vert');
  assert.equal(v[2].compte['laissées (vraies, venues de 365Scores)'], 2);
  assert.equal(v[2].compte['changées hors source'], 0);
  assert.deepEqual(v[2].liste, [
    'laissée (vraie, venue de 365Scores) : re-programmée par 365Scores : 2026-12-05 Championship : Alpha Town – Beta Rovers → 2026-12-06 (écart 1 jour(s) ; matchId cal-2026-12-05-alpha-town-beta-rovers → cal-2026-12-06-alpha-town-beta-rovers)',
    'laissée (vraie, venue de 365Scores) : reportée par 365Scores : 2026-12-07 Championship : Kappa – Alpha Town (scheduled → postponed, rien d’autre de changé)'
  ]);
  assert.ok(v[2].lignes.includes(`        - ${v[2].liste[0]}`));
  // Rouges connus : 8 jours ; déplacée sans trace de 365Scores ; à l'envers ; report d'une autre source.
  const cale = (calApres) => R.verifierRuntime({ ...b, listeApres: liste, calApres })[2];
  const huit = cale([{ ...bouge, date: '2026-12-13', matchId: 'cal-2026-12-13-alpha-town-beta-rovers' }, b.calApres[1]]);
  assert.equal(huit.etat, 'ROUGE');
  assert.deepEqual(huit.fautes, ['changée hors source : 2026-12-05 Championship : Alpha Town – Beta Rovers (matchId, date)']);
  assert.equal(cale([{ ...bouge, source: 'fotmob' }, b.calApres[1]]).etat, 'ROUGE');
  assert.equal(cale([{ ...bouge, homeName: 'Beta Rovers', awayName: 'Alpha Town' }, b.calApres[1]]).etat, 'ROUGE');
  assert.deepEqual(cale([{ ...bouge, round: '15' }, b.calApres[1]]).fautes, ['changée hors source : 2026-12-05 Championship : Alpha Town – Beta Rovers (matchId, date, round)']);
  assert.equal(cale([{ ...a0, status: 'postponed', source: 'fotmob' }, b.calApres[1]]).etat, 'ROUGE');
  assert.equal(R.laisseeDe365(a0, { ...bouge, homeGoals: 1, awayGoals: 0 }, ['date', 'matchId'], [bouge]), null);
});

test('témoin du retrait (lot TW) : le rouge connu « round laissé » se pose dans la copie et rougit', () => {
  const b = runtimeEssai();
  const liste = [...b.listeAvant, ...ranges];
  const p = R.poserRoundLaisse(b.calAvant, b.calApres);
  // L'entrée réécrite par 365Scores (source seule) est prise d'abord ; le calendrier donné n'est pas touché.
  assert.equal(p.cible, '2026-12-05 Championship : Alpha Town – Beta Rovers');
  assert.equal(b.calApres[0].round, null);
  const v = R.verifierRuntime({ ...b, listeApres: [...liste, 'resultats-365.json'], calApres: p.calendrier });
  assert.equal(v[0].etat, 'ROUGE');
  assert.equal(v[2].etat, 'ROUGE');
  assert.ok(v[2].fautes.includes(`changée hors source : ${p.cible} (round)`));
  // Rien qui s'y prête : non posé, et le témoin le dit (le bilan exige les deux rouges).
  assert.equal(R.poserRoundLaisse([], b.calApres).cible, null);
});

test('témoin du retrait : magasin égal hors colonnes neuves', () => {
  const cols = ['match_key', 'meta'];
  const m = (lignes) => new Map(lignes.map((r) => [r.match_key, R.empreinte(r, cols)]));
  const avant = m([{ match_key: 'a', meta: '{}' }, { match_key: 'b', meta: '{}' }]);
  assert.deepEqual(R.comparerMagasins(avant, m([{ match_key: 'a', meta: '{}', source_ref: null, controle: null }, { match_key: 'b', meta: '{}' }])), { manquantes: [], modifiees: [], enTrop: [] });
  assert.deepEqual(R.comparerMagasins(avant, m([{ match_key: 'a', meta: '{"x":1}' }, { match_key: 'e', meta: '{}' }])), { manquantes: ['b'], modifiees: ['a'], enTrop: ['e'] });
  assert.equal(R.verdictRetrait('x', [], { a: 0 }, ['a']).etat, 'non mesuré');
});

// --- Relecture Fable B2 (04/12/2026) : le retrait efface aussi les repères des deux étapes 365 et leurs détails -------
const statutAvecTraces365 = () => ({
  alerts: { source365: { depuis: 'x' }, audit: null },
  stepsLastSuccess: { reperes: '2026-12-08T04:00:00.000Z', calendrier365: '2026-12-08T04:00:00.000Z', resultats365: '2026-12-08T04:00:00.000Z' },
  history: [
    { finishedAt: '2026-12-08T04:00:00.000Z', steps: [{ key: 'reperes', status: 'ok', details: { n: 1 } }, { key: 'calendrier365', status: 'warn', details: { source365: { passesSansReponse: 2 } } }, { key: 'resultats365', status: 'ok', details: { espnMuet: 3 } }] },
    { finishedAt: '2026-12-08T01:00:00.000Z', steps: [{ key: 'calendrier365', status: 'skipped' }, { key: 'tableJourJ', status: 'ok', details: { a: 1 } }] }
  ]
});

test('retrait B2 : sansTraces365 efface les 2 repères 365 et les détails de leurs étapes, garde le reste (rouge : repères laissés)', () => {
  const s = statutAvecTraces365();
  const avant = JSON.stringify(s);
  const r = R.sansTraces365(s);
  assert.equal(JSON.stringify(s), avant, 'le statut lu n’est pas modifié');
  assert.deepEqual(r.effacees, ['source365']);
  assert.deepEqual(r.reperes, ['calendrier365', 'resultats365']);
  assert.equal(r.details, 2);
  assert.deepEqual(r.statut.stepsLastSuccess, { reperes: '2026-12-08T04:00:00.000Z' });
  assert.deepEqual(r.statut.alerts, { audit: null });
  assert.deepEqual(r.statut.history[0].steps, [{ key: 'reperes', status: 'ok', details: { n: 1 } }, { key: 'calendrier365', status: 'warn' }, { key: 'resultats365', status: 'ok' }]);
  assert.equal(r.statut.history[1], s.history[1], 'une passe sans détails 365 reste telle quelle');
  assert.deepEqual(R.traces365Restantes(r.statut), { reperes: [], details: [] });
  // Rien à effacer : le même objet revient.
  const propre = { alerts: { audit: null }, stepsLastSuccess: { reperes: 'x' }, history: [] };
  const p = R.sansTraces365(propre);
  assert.equal(p.statut, propre);
  assert.deepEqual([p.effacees, p.reperes, p.details], [[], [], 0]);
  assert.deepEqual(R.sansTraces365(null).details, 0);
});

test('retrait B2 : le plan compte les repères et les détails 365, la ligne 7 les dit', () => {
  const e = planEssai();
  const p = R.planDuRetrait({ ...e, statut: statutAvecTraces365(), jour: '2026-12-08', maintenant: '2026-12-08T20:00:00.000Z' });
  assert.deepEqual(p.alertes, ['source365']);
  assert.deepEqual(p.reperes365, ['calendrier365', 'resultats365']);
  assert.equal(p.details365, 2);
  const l7 = R.lignesDuPlan(p).find((l) => l.startsWith('7. '));
  assert.equal(l7, "7. repères 365 (à blanc) : calendrier365 et resultats365 effacé(s) de stepsLastSuccess ; 2 étape(s) 365 de l'historique sans leurs détails (une reprise de 365Scores refera une première passe)");
  const vide = R.planDuRetrait({ ...e, statut: { alerts: {} }, jour: '2026-12-08', maintenant: '2026-12-08T20:00:00.000Z' });
  assert.match(R.lignesDuPlan(vide, { apply: true }).find((l) => l.startsWith('7. ')), /^7\. repères 365 : ni calendrier365 ni resultats365 dans stepsLastSuccess ; 0 étape/);
});

test('retrait B2 : retrait le 08/12 puis reprise le 12/12 → première passe depuis le 30/11 (rouge : fenêtre depuis le 07/12, le trou perdu)', async () => {
  const { planDesJournees365 } = await import('../src/data/sources365/calendrier365.js');
  const maintenant = Date.parse('2026-12-12T04:00:00Z');
  const s = statutAvecTraces365();
  const sans = planDesJournees365({ maintenant, derniere: s.stepsLastSuccess.calendrier365 });
  assert.equal(sans.premierePasse, false, 'le rouge : avec le repère laissé, pas de première passe');
  assert.equal(sans.debut, '2026-12-07');
  const apres = R.sansTraces365(s).statut;
  const avec = planDesJournees365({ maintenant, derniere: apres.stepsLastSuccess?.calendrier365 ?? null });
  assert.equal(avec.premierePasse, true);
  assert.equal(avec.debut, '2026-11-30');
  assert.ok(avec.proches.includes('2026-12-01') && avec.proches.includes('2026-12-04'));
});

test('témoin du retrait B2 : un repère 365 ou des détails 365 laissés rougissent ; sans aucun repère → non mesuré', () => {
  const b = runtimeEssai();
  const liste = [...b.listeAvant, ...ranges];
  const rep = (statutApres) => R.verifierRuntime({ ...b, listeApres: liste, statutApres }).find((v) => v.nom === 'repères 365');
  const s = statutAvecTraces365();
  const rouge = rep({ ...s, alerts: { audit: null } });
  assert.equal(rouge.etat, 'ROUGE');
  assert.deepEqual(rouge.fautes, [
    'repère encore là : stepsLastSuccess.calendrier365', 'repère encore là : stepsLastSuccess.resultats365',
    'détails encore là : calendrier365 (passe finie le 2026-12-08T04:00:00.000Z)', 'détails encore là : resultats365 (passe finie le 2026-12-08T04:00:00.000Z)'
  ]);
  assert.equal(rep(R.sansTraces365(s).statut).etat, 'vert');
  const seulDetails = R.sansTraces365(s).statut;
  seulDetails.history = s.history;
  assert.equal(rep(seulDetails).etat, 'ROUGE', 'des détails 365 laissés seuls rougissent aussi');
  assert.equal(rep({ alerts: {} }).etat, 'non mesuré');
});

// =====================================================================================================================
// Relecture Fable I5 (04/12/2026) : --fichiers-seuls, le retour arrière du CODE seul (§ 13.2 point 3), lancé AVANT le
// git revert (qui efface ce script) ; la base n'est pas ouverte, match-results.json et le calendrier ne sont pas lus.
// =====================================================================================================================
test('retrait I5 : --fichiers-seuls, ses options (ni base, ni sauvegarde, ni témoin) et ses chemins (runtime seul)', () => {
  const o = R.lireOptionsRetrait(['--fichiers-seuls', '--runtime', 'y'], {});
  assert.deepEqual([o.fichiersSeuls, o.apply, o.base, o.temoin], [true, false, null, false]);
  assert.equal(R.lireOptionsRetrait(['--fichiers-seuls', '--runtime', 'y', '--apply'], {}).apply, true);
  assert.throws(() => R.lireOptionsRetrait(['--fichiers-seuls', '--base', 'x', '--runtime', 'y'], {}), /ne lit pas la base/);
  assert.throws(() => R.lireOptionsRetrait(['--fichiers-seuls', '--runtime', 'y', '--apply', '--sauvegarde', 's.db'], {}), /pas de --sauvegarde/);
  assert.throws(() => R.lireOptionsRetrait(['--fichiers-seuls', '--temoin', '--runtime', 'y'], {}), /ne vont pas ensemble/);
  assert.equal(R.lireOptionsRetrait(['--base', 'x', '--runtime', 'y'], {}).fichiersSeuls, false);
  const ok = { bac: BAC_ESSAI, vraieBase: path.resolve('/zz/CoteMaster/match-stats.db'), runtimeReel: path.resolve('/zz/depot/server/data/runtime') };
  assert.deepEqual(R.refusDesChemins({ base: null, runtime: ok.runtimeReel, ...ok, sansBase: true }), []);
  assert.deepEqual(R.refusDesChemins({ base: null, runtime: path.join(BAC_ESSAI, 'rt'), ...ok, sansBase: true }), []);
  assert.match(R.refusDesChemins({ base: null, runtime: path.resolve('/zz/autre-runtime'), ...ok, sansBase: true })[0], /le runtime/);
  assert.match(R.refusDesChemins({ base: null, runtime: null, ...ok, sansBase: true })[0], /--runtime manque/);
  assert.match(R.refusDesChemins({ base: ok.vraieBase, runtime: ok.runtimeReel, ...ok, sansBase: true })[0], /--fichiers-seuls ne lit pas la base/);
  // Le retrait complet exige toujours la base en clair.
  assert.match(R.refusDesChemins({ base: null, runtime: ok.runtimeReel, ...ok })[0], /--base manque/);
});

test('retrait I5 : --fichiers-seuls dit « ni lus ni touchés » puis les points 5 à 7, mot pour mot ceux du retrait complet', () => {
  const presents = ['resultats-365.json', 'bascule-365.json', 'sante-365.json', 'refresh-status.json', 'bets.json'];
  const statut = statutAvecTraces365();
  const p = R.partFichiers365({ fichiersPresents: presents, statut, jour: '2026-12-08' });
  assert.deepEqual(p.renommages.map((r) => r.vers), ['resultats-365.retire-2026-12-08.json', 'bascule-365.retire-2026-12-08.json', 'sante-365.retire-2026-12-08.json']);
  assert.deepEqual(p.absents, ['sante-espn.json', 'corrections-365.json']);
  assert.deepEqual([p.alertes, p.reperes365, p.details365], [['source365'], ['calendrier365', 'resultats365'], 2]);
  const lignes = R.lignesFichiersSeuls(p);
  assert.equal(lignes.length, 4);
  assert.match(lignes[0], /^1 à 4\. magasin, match-results\.json, calendrier et règlements : ni lus ni touchés/);
  assert.deepEqual(lignes.slice(1).map((l) => l.slice(0, 3)), ['5. ', '6. ', '7. ']);
  const complet = R.planDuRetrait({ ...planEssai(), fichiersPresents: presents, statut, jour: '2026-12-08', maintenant: '2026-12-08T20:00:00.000Z' });
  assert.deepEqual(R.lignesDuPlan(complet).slice(-3), lignes.slice(1));
  assert.deepEqual(R.lignesDuPlan(complet, { apply: true }).slice(-3), R.lignesFichiersSeuls(p, { apply: true }).slice(1));
  assert.match(R.lignesFichiersSeuls(p, { apply: true })[1], /^5\. fichiers 365 : resultats-365\.json → resultats-365\.retire-2026-12-08\.json/);
  // Rien à faire : les trois lignes le disent.
  const rien = R.lignesFichiersSeuls(R.partFichiers365({ fichiersPresents: ['bets.json'], statut: { alerts: {} }, jour: '2026-12-08' }));
  assert.match(rien[1], /aucun à ranger/);
  assert.match(rien[2], /ni source365 ni controle365/);
  assert.match(rien[3], /ni calendrier365 ni resultats365/);
});
