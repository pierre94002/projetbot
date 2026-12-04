#!/usr/bin/env node
/**
 * voter-identites.mjs — étape B du branchement sur 365Scores (décision 76, plan v2 § 5.2 ; écrit le 02/12/2026).
 * Relie chaque club 365Scores (competitor.id) à son club FotMob par le VOTE des rencontres (data/sources365/identitesClubs.js).
 *
 *   node server/scripts/sources365/voter-identites.mjs <dossier source-365> [--date AAAA-MM-JJ] [--detail <fichier>]
 *
 * Lit (rien d'autre, aucune base, aucun réseau) :
 *   <dossier>/tableau-competitions.md                      les compétitions et leurs identifiants 365Scores (Russie = 89)
 *   <dossier>/donnees/365-resultats/<id>-<n>.json          les pages brutes de games/results
 *   <dossier>/donnees/365-resultats/_journal.jsonl         le journal des requêtes (pour le bilan)
 *   <dossier>/donnees/identites/rencontres-magasin.json    les rencontres du magasin depuis le 01/07/2025
 *   <dossier>/donnees/identites/alias-sources.json         les alias déjà appris (candidats, jamais pris tels quels)
 * Écrit :
 *   <dossier>/donnees/identites/table-365.json             une ligne par club reconnu
 *   <dossier>/donnees/identites/bilan-365.md               le bilan
 *   --detail <fichier> (facultatif)                         le détail (refus, conflits, statuts par rencontre)
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { REGLE_VOTE, rencontresFinies365, voter, revoterAlias, indexerMagasin, raisonMagasin, jourUTC } from '../../src/data/sources365/identitesClubs.js';

const args = process.argv.slice(2);
const DOSSIER = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--date', '--detail'].includes(args[i - 1])));
if (!DOSSIER) { console.error('usage : voter-identites.mjs <dossier source-365> [--date AAAA-MM-JJ] [--detail <fichier>]'); process.exit(1); }
const iDate = args.indexOf('--date');
const DATE_VOTE = iDate >= 0 ? args[iDate + 1] : new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const DEBUT_SAISON = '2026-07-01';
const iDetail = args.indexOf('--detail');
const DETAIL = iDetail >= 0 ? args[iDetail + 1] : null;
const RES = path.join(DOSSIER, 'donnees', '365-resultats');
const IDT = path.join(DOSSIER, 'donnees', 'identites');

const lireJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const sha1 = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex').slice(0, 8);
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')} %` : '—');
const nb = (n) => n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ');

// --- le tableau des compétitions ------------------------------------------------------------------------------------
const ligueParId = new Map();
const ordreLigues = [];
for (const ligne of fs.readFileSync(path.join(DOSSIER, 'tableau-competitions.md'), 'utf8').split(/\r?\n/)) {
  const m = ligne.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*([^|]+?)\s*\|/);
  if (!m) continue;
  const nom = m[2];
  ordreLigues.push(nom);
  let brut = m[4];
  if (/ABSENT/i.test(brut)) brut = nom === 'Premier League - Russia' ? '89' : '';
  for (const x of brut.split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s))) ligueParId.set(Number(x), nom);
}
const ligueDe = (id) => ligueParId.get(Number(id)) ?? null;

// --- les pages 365Scores ----------------------------------------------------------------------------------------------
const fichiers = fs.existsSync(RES) ? fs.readdirSync(RES).filter((f) => /^\d+-\d+\.json$/.test(f)) : [];
const parId = new Map();
const pays = new Map();
const nomsCompet365 = new Map();
const exclues = {};
let total365 = 0, inversees = 0, doublons365 = 0;
const parCompet = new Map(); // id365 compétition → { pages, rangees, finies, du, au }
const noms365 = new Map(); // id club 365 → Map(« nom (nom long) » → n), pour l’affichage du bilan
const nomsCourts365 = new Map(); // id club 365 → Map(nom → n)
const nomsLongs365 = new Map(); // id club 365 → Map(nom long → n)
const paysClub365 = new Map();
const raresVus = new Map(); // id rencontre → ligne (libellés rares, ou fin sans score lisible)
const LIBELLES_COURANTS = new Set(['Ended', 'After ET', 'After Penalties', 'Postponed', 'Cancelled', 'Awarded']);
for (const f of fichiers.sort((a, b) => { const [x1, y1] = a.split(/[-.]/).map(Number); const [x2, y2] = b.split(/[-.]/).map(Number); return x1 - x2 || y1 - y2; })) {
  const idC = Number(f.split('-')[0]);
  const page = lireJson(path.join(RES, f));
  for (const c of page.countries || []) pays.set(c.id, c.name);
  for (const c of page.competitions || []) nomsCompet365.set(c.id, `${c.name}${c.countryId != null ? ` (${c.countryId})` : ''}`);
  const out = rencontresFinies365(page);
  total365 += out.total;
  inversees += out.inversees;
  for (const [k, v] of Object.entries(out.exclues)) exclues[k] = (exclues[k] || 0) + v;
  const pc = parCompet.get(idC) || { pages: 0, rangees: 0, finies: 0, du: null, au: null };
  pc.pages++; pc.rangees += out.total;
  for (const g of page.games || []) {
    const sc = [g?.homeCompetitor?.score, g?.awayCompetitor?.score];
    const sansScore = !sc.every((x) => Number.isInteger(x) && x >= 0);
    if (g && !raresVus.has(g.id) && (!LIBELLES_COURANTS.has(g.statusText) || (['Ended', 'After ET', 'After Penalties'].includes(g.statusText) && sansScore))) {
      raresVus.set(g.id, `| ${g.id} | ${String(g.startTime || '').slice(0, 10)} | ${g.competitionDisplayName ?? g.competitionId} | ${g.homeCompetitor?.name} ${sc[0]}-${sc[1]} ${g.awayCompetitor?.name} | « ${g.statusText} » / « ${g.shortStatusText} » | ${g.statusGroup} |`);
    }
    const d = String(g?.startTime || '').slice(0, 10);
    if (d && (!pc.du || d < pc.du)) pc.du = d;
    if (d && (!pc.au || d > pc.au)) pc.au = d;
  }
  for (const r of out.finies) {
    for (const cl of [r.domicile, r.exterieur]) {
      if (!noms365.has(cl.id)) noms365.set(cl.id, new Map());
      const nm = cl.nomLong && cl.nomLong !== cl.nom ? `${cl.nom} (${cl.nomLong})` : cl.nom;
      noms365.get(cl.id).set(nm, (noms365.get(cl.id).get(nm) || 0) + 1);
      for (const [carte, val] of [[nomsCourts365, cl.nom], [nomsLongs365, cl.nomLong]]) {
        if (!val) continue;
        if (!carte.has(cl.id)) carte.set(cl.id, new Map());
        carte.get(cl.id).set(val, (carte.get(cl.id).get(val) || 0) + 1);
      }
      if (cl.pays != null) paysClub365.set(cl.id, cl.pays);
    }
    if (parId.has(r.id)) { doublons365++; continue; }
    parId.set(r.id, r);
    pc.finies++;
  }
  parCompet.set(idC, pc);
}
const rencontres365 = [...parId.values()];
const nom365 = (id) => { const m = noms365.get(id); if (!m) return '?'; return [...m].sort((a, b) => b[1] - a[1])[0][0]; };
const lePlusVu = (carte, id) => { const m = carte.get(id); if (!m) return null; return [...m].sort((a, b) => b[1] - a[1])[0][0]; };
const pays365 = (id) => pays.get(paysClub365.get(id)) ?? String(paysClub365.get(id) ?? '?');

// --- le magasin et les alias ------------------------------------------------------------------------------------------
const fMag = path.join(IDT, 'rencontres-magasin.json');
const fAlias = path.join(IDT, 'alias-sources.json');
const magasin = lireJson(fMag);
const alias = lireJson(fAlias);
const nomsFotmob = new Map();
for (const m of magasin) {
  for (const [id, nm] of [[m.home_id, m.home_name], [m.away_id, m.away_name]]) {
    if (!nomsFotmob.has(id)) nomsFotmob.set(id, new Map());
    nomsFotmob.get(id).set(nm, (nomsFotmob.get(id).get(nm) || 0) + 1);
  }
}
const nomFotmob = (id) => { const m = nomsFotmob.get(id); if (!m) return '?'; return [...m].sort((a, b) => b[1] - a[1])[0][0]; };

// --- le vote ------------------------------------------------------------------------------------------------------------
const v = voter(rencontres365, magasin, ligueDe, REGLE_VOTE);
const T = v.final.table;

// compétitions vues par club 365 (par les rencontres appariées)
const competitionsVues = new Map();
for (const a of v.appariements) {
  for (const cl of [a.r.domicile.id, a.r.exterieur.id]) {
    if (!competitionsVues.has(cl)) competitionsVues.set(cl, new Set());
    competitionsVues.get(cl).add(a.m.league);
  }
}

// --- provenance des voix : rangées du magasin à fotmob_id ≥ 1 000 000 000 (second fil) ou non -----------------------------
const voixGrandes = new Map(); // id365 → { tot, grandes }
for (const a of v.appariements) {
  const grande = Number(a.m.fotmob_id) >= 1e9;
  for (const [cote, connu] of [['domicile', a.kd], ['exterieur', a.ke]]) {
    if (a.tour === 2 && connu) continue;
    const id = a.r[cote].id;
    const e = voixGrandes.get(id) || { tot: 0, grandes: 0 };
    e.tot++; if (grande) e.grandes++;
    voixGrandes.set(id, e);
  }
}
const reconnusParGrandes = [...v.final.table.keys()].filter((id) => { const e = voixGrandes.get(id); return e && e.grandes * 2 >= e.tot; }).length;
const reconnusSeulementGrandes = [...v.final.table.keys()].filter((id) => { const e = voixGrandes.get(id); return e && e.grandes === e.tot; }).length;
const rangeesGrandes = magasin.filter((m) => Number(m.fotmob_id) >= 1e9).length;

// --- la table -------------------------------------------------------------------------------------------------------
const lignes = [...T].map(([id365, e]) => ({
  id365,
  nom365: lePlusVu(nomsCourts365, id365) ?? nom365(id365),
  nom365_long: lePlusVu(nomsLongs365, id365),
  pays365: pays365(id365),
  team_id: e.teamId,
  nom_fotmob: nomFotmob(e.teamId),
  voix: e.voix,
  voix_pour: e.pour,
  part: Math.round(e.part * 1000) / 1000,
  competitions: [...(competitionsVues.get(id365) || [])].sort(),
  preuve: REGLE_VOTE.preuve,
  date_vote: DATE_VOTE
})).sort((a, b) => a.id365 - b.id365);
fs.writeFileSync(path.join(IDT, 'table-365.json'), JSON.stringify(lignes, null, 1) + '\n');

// --- les clubs de la saison 2026-27 du magasin -------------------------------------------------------------------------
const saison = new Map(); // league → Map(teamId → n matchs)
for (const m of magasin) {
  if (String(m.date) < DEBUT_SAISON) continue;
  if (!saison.has(m.league)) saison.set(m.league, new Map());
  const s = saison.get(m.league);
  for (const id of [m.home_id, m.away_id]) s.set(id, (s.get(id) || 0) + 1);
}
const reconnusParClub = new Map([...T].map(([id365, e]) => [e.teamId, id365]));
const conflitParClub = new Map(v.final.conflits.map((c) => [c.teamId, c]));
// voix reçues par chaque club FotMob
const voixParClub = new Map();
for (const [id365, parClub] of v.votes) {
  let tot = 0; for (const n of parClub.values()) tot += n;
  for (const [teamId, n] of parClub) {
    if (!voixParClub.has(teamId)) voixParClub.set(teamId, []);
    voixParClub.get(teamId).push({ id365, n, tot });
  }
}
// rencontres du magasin appariées (pour expliquer un trou)
const magApparie = new Set(v.appariements.map((a) => a.m.fotmob_id));
function motifTrou(teamId, league) {
  if (conflitParClub.has(teamId)) {
    const c = conflitParClub.get(teamId);
    if (c.type === 'jumeaux') return `jumeau au magasin (${c.jumeaux.join(', ')}) : ${c.pretendants.map((p) => `${p.id365} « ${nom365(p.id365)} » ${p.pour}/${p.voix}`).join(', ')}, jamais accepté`;
    return `conflit un pour un : ${c.pretendants.map((p) => `${p.id365} « ${nom365(p.id365)} » ${p.pour}/${p.voix}`).join(' contre ')}`;
  }
  const vs = (voixParClub.get(teamId) || []).sort((a, b) => b.n - a.n);
  const sesMatchs = magasin.filter((m) => m.league === league && String(m.date) >= DEBUT_SAISON && (m.home_id === teamId || m.away_id === teamId));
  const apparies = sesMatchs.filter((m) => magApparie.has(m.fotmob_id)).length;
  const base = league ? `${sesMatchs.length} match(s) de la saison ici, ${apparies} apparié(s)` : 'aucun match en 2026-27 au magasin';
  if (!vs.length) return `aucune voix (${base})`;
  const b = vs[0];
  const autre = T.get(b.id365);
  if (autre && autre.teamId !== teamId) return `voix minoritaires : ${b.id365} « ${nom365(b.id365)} » est reconnu comme ${autre.teamId} « ${nomFotmob(autre.teamId)} » (${base})`;
  if (b.tot < REGLE_VOTE.voixMin) return `moins de ${REGLE_VOTE.voixMin} voix : ${b.id365} « ${nom365(b.id365)} » ${b.n}/${b.tot} (${base})`;
  return `vote partagé : ${b.id365} « ${nom365(b.id365)} » ${b.n}/${b.tot} = ${pct(b.n, b.tot)} (${base})`;
}

// --- les statuts par compétition ------------------------------------------------------------------------------------
const STATUTS = ['tour1', 'tour2', 'tour2-confirme', 'aucune', 'multiple', 'contredite', 'doublon', 'hors-tableau'];
const statutsParLigue = new Map();
let indecidables = 0;
for (const r of rencontres365) {
  const s = v.statuts.get(r.id);
  const league = ligueDe(r.competitionId) ?? `hors tableau (${r.competitionId})`;
  if (!statutsParLigue.has(league)) statutsParLigue.set(league, Object.fromEntries(STATUTS.map((k) => [k, 0])));
  statutsParLigue.get(league)[s.statut]++;
  if (s.statut === 'multiple' && /sens indécidable/.test(s.motif || '')) indecidables++;
}
const totStatuts = Object.fromEntries(STATUTS.map((k) => [k, 0]));
for (const s of v.statuts.values()) totStatuts[s.statut]++;

// --- sans candidate à cause de la fin : même score à ± 1 jour, mais une AUTRE fin au magasin ---------------------------------
const { index: indexMag } = indexerMagasin(magasin);
const finDifferente = {};
for (const r of rencontres365) {
  if (v.statuts.get(r.id)?.statut !== 'aucune') continue;
  const pj = indexMag.get(ligueDe(r.competitionId)); if (!pj) continue;
  const j = jourUTC(r.date); let vu = null;
  for (let d = j - REGLE_VOTE.ecartJours; d <= j + REGLE_VOTE.ecartJours && !vu; d++) for (const m of pj.get(d) || []) {
    const memeScore = (m.home_goals === r.score.home && m.away_goals === r.score.away) || (m.home_goals === r.score.away && m.away_goals === r.score.home);
    if (memeScore && raisonMagasin(m) !== (r.reason ?? null)) { vu = `${r.reason ?? 'Ended'} chez 365Scores, ${raisonMagasin(m) ?? 'fin normale'} au magasin`; break; }
  }
  if (vu) finDifferente[vu] = (finDifferente[vu] || 0) + 1;
}

const derniereDateMagasin = magasin.reduce((mx, m) => (String(m.date) > mx ? String(m.date) : mx), '');
const premiereDateMagasin = magasin.reduce((mn, m) => (!mn || String(m.date) < mn ? String(m.date) : mn), '');
const aucuneApres = rencontres365.filter((r) => v.statuts.get(r.id)?.statut === 'aucune' && r.date > derniereDateMagasin).length;
const aucuneAvant = rencontres365.filter((r) => v.statuts.get(r.id)?.statut === 'aucune' && r.date < premiereDateMagasin).length;

// --- After Penalties --------------------------------------------------------------------------------------------------
const ap = rencontres365.filter((r) => r.reason === 'afterpenalties');
const apStatuts = {};
for (const r of ap) { const s = v.statuts.get(r.id).statut; apStatuts[s] = (apStatuts[s] || 0) + 1; }
const apApp = v.appariements.filter((a) => a.r.reason === 'afterpenalties');
const apVoix = apApp.reduce((s, a) => s + (a.kd ? 0 : 1) + (a.ke ? 0 : 1), 0);
const apPublieNul = ap.filter((r) => r.score.home === r.score.away).length;
const apScoreJuste = apApp.filter((a) => a.scoreEgal).length;
const apParScore = apApp.filter((a) => a.departageParScore).length;

// --- le sens ----------------------------------------------------------------------------------------------------------
const sensInverse = v.appariements.filter((a) => a.sens === 'inverse');
const inverseParLigue = {};
for (const a of sensInverse) inverseParLigue[a.m.league] = (inverseParLigue[a.m.league] || 0) + 1;

// --- les alias ----------------------------------------------------------------------------------------------------------
const alias365 = alias.filter((a) => a.source === '365scores');
const aliasId365 = alias365.filter((a) => /^id:\d+$/.test(a.name));
const verdicts = revoterAlias(aliasId365, T);
const parVerdict = {};
for (const x of verdicts) parVerdict[x.verdict] = (parVerdict[x.verdict] || 0) + 1;
const paires = new Map();
for (const x of verdicts) paires.set(`${x.id365}→${x.team_id}`, x);
const parVerdictPaires = {};
for (const x of paires.values()) parVerdictPaires[x.verdict] = (parVerdictPaires[x.verdict] || 0) + 1;
const contredits = [...paires.values()].filter((x) => x.verdict === 'contredit');
const aliasEspnId = alias.filter((a) => a.source === 'espn' && /^id:/.test(a.name)).length;
// alias par NOM (365scores) : lus pour information, comparés aux noms vus dans les pages
const aliasNom365 = alias365.filter((a) => !/^id:/.test(a.name));

// --- ressemblance des noms (signal de relecture, ne décide de rien) ---------------------------------------------------
const MOTS_VIDES = new Set(['fc', 'cf', 'sc', 'ac', 'afc', 'cd', 'cs', 'ca', 'club', 'de', 'del', 'la', 'le', 'des', 'du', 'fk', 'sk', 'if', 'bk', 'ik', 'sv', 'vfb', 'vfl', 'tsg', 'ss', 'us', 'as', 'ud', 'sd', 'rc', 'rcd', 'real', 'sporting', 'atletico', 'deportivo', 'club', 'football', 'futbol', 'futebol', 'calcio', 'united', 'city', 'town', 'fotbal', 'nk', 'hnk', 'gnk', 'cfr', 'csm', 'fcsb', 'and', 'the', '1', 'ii', 'b']);
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim();
const jetons = (s) => norm(s).split(/\s+/).filter((t) => t.length >= 3 && !MOTS_VIDES.has(t));
function seRessemblent(a, b) {
  const ta = jetons(a), tb = jetons(b);
  const na = norm(a).replace(/\s+/g, ''), nb2 = norm(b).replace(/\s+/g, '');
  if (na && nb2 && (na.includes(nb2) || nb2.includes(na))) return true;
  for (const x of ta) for (const y of tb) {
    if (x === y || x.startsWith(y.slice(0, 4)) || y.startsWith(x.slice(0, 4))) return true;
  }
  return false;
}
const sansRessemblance = lignes.filter((l) => !seRessemblent(l.nom365, l.nom_fotmob) && !(l.nom365_long && seRessemblent(l.nom365_long, l.nom_fotmob)));

// --- les alias par NOM (365scores), recoupés pour information : le nom exact (normalisé) vu dans les pages de la même compétition ---
const nomsParLigue = new Map();
for (const r of rencontres365) {
  const lg = ligueDe(r.competitionId);
  if (!lg) continue;
  if (!nomsParLigue.has(lg)) nomsParLigue.set(lg, new Map());
  const parNom = nomsParLigue.get(lg);
  for (const cl of [r.domicile, r.exterieur]) for (const nm of [cl.nom, cl.nomLong]) {
    if (!nm) continue;
    const k = norm(nm);
    if (!parNom.has(k)) parNom.set(k, new Set());
    parNom.get(k).add(cl.id);
  }
}
const verdictsNoms = aliasNom365.map((a) => {
  const ids = nomsParLigue.get(a.league)?.get(norm(a.name));
  if (!ids) return { ...a, verdict: 'non revoté', motif: 'nom absent des pages de cette compétition' };
  if (ids.size > 1) return { ...a, verdict: 'non revoté', motif: `nom porté par ${ids.size} identifiants 365Scores` };
  const id365 = [...ids][0];
  const t = T.get(id365);
  if (!t) return { ...a, id365, verdict: 'non revoté', motif: `${id365} non reconnu` };
  return t.teamId === a.team_id ? { ...a, id365, verdict: 'confirmé' } : { ...a, id365, verdict: 'contredit', motif: `${id365} est reconnu comme ${t.teamId}` };
});
const parVerdictNoms = {};
for (const x of verdictsNoms) parVerdictNoms[x.verdict] = (parVerdictNoms[x.verdict] || 0) + 1;
const contreditsNoms = verdictsNoms.filter((x) => x.verdict === 'contredit');

// --- les témoins des pièges ----------------------------------------------------------------------------------------------
function temoin(titre, regex) {
  const lignesT = [];
  const vus = new Set();
  for (const [teamId] of nomsFotmob) {
    if (!regex.test(nomFotmob(teamId))) continue;
    vus.add(teamId);
    const id365 = reconnusParClub.get(teamId);
    const ligues = [...new Set(magasin.filter((m) => m.home_id === teamId || m.away_id === teamId).map((m) => m.league))].join(', ');
    if (id365 != null) {
      const e = T.get(id365);
      lignesT.push(`| ${nomFotmob(teamId)} (${teamId}) | ${ligues} | ${id365} « ${nom365(id365)} » (${pays365(id365)}) | ${e.pour}/${e.voix} | ${seRessemblent(nom365(id365), nomFotmob(teamId)) ? 'reconnu' : 'reconnu, NOMS À RELIRE'} |`);
    } else {
      const ligueSaison = [...saison].find(([, s]) => s.has(teamId))?.[0];
      lignesT.push(`| ${nomFotmob(teamId)} (${teamId}) | ${ligues} | — | — | non reconnu : ${motifTrou(teamId, ligueSaison ?? null)} |`);
    }
  }
  // les clubs 365Scores du même nom que le vote a placés ailleurs, ou pas du tout
  for (const [id365, mm] of noms365) {
    const n = [...mm.keys()].join(' / ');
    if (!regex.test(n)) continue;
    const e = T.get(id365);
    if (e && vus.has(e.teamId)) continue;
    lignesT.push(`| (365Scores) ${n} — ${pays365(id365)} | | ${id365} | ${e ? `${e.pour}/${e.voix}` : '—'} | ${e ? `reconnu comme ${e.teamId} « ${nomFotmob(e.teamId)} »` : 'aucun club FotMob (pas assez de voix ou vote partagé)'} |`);
  }
  return [`### ${titre}`, '', '| club FotMob | compétitions au magasin | identifiant 365Scores reconnu | voix | verdict |', '|---|---|---|---|---|', ...lignesT, ''];
}
// homonymes : un même nom normalisé porté par deux clubs FotMob différents, ou par deux clubs 365Scores différents
function homonymes() {
  const parNom = new Map();
  for (const [teamId] of nomsFotmob) {
    const k = norm(nomFotmob(teamId));
    if (!parNom.has(k)) parNom.set(k, []);
    parNom.get(k).push(teamId);
  }
  const out = ['### Les homonymes (un même nom pour plusieurs clubs FotMob du magasin)', '', '| nom | club FotMob | compétitions | identifiant 365Scores reconnu | pays 365Scores |', '|---|---|---|---|---|'];
  let n = 0;
  for (const [k, ids] of parNom) {
    if (ids.length < 2) continue;
    n++;
    for (const teamId of ids) {
      const id365 = reconnusParClub.get(teamId);
      const ligues = [...new Set(magasin.filter((m) => m.home_id === teamId || m.away_id === teamId).map((m) => m.league))].join(', ');
      out.push(`| ${k} | ${teamId} « ${nomFotmob(teamId)} » | ${ligues} | ${id365 != null ? `${id365} « ${nom365(id365)} »` : '—'} | ${id365 != null ? pays365(id365) : '—'} |`);
    }
  }
  const par365 = new Map();
  for (const [id365] of noms365) {
    const k = norm(nom365(id365).replace(/ \(.*\)$/, ''));
    if (!par365.has(k)) par365.set(k, []);
    par365.get(k).push(id365);
  }
  const out2 = ['', '### Les homonymes côté 365Scores (un même nom pour plusieurs identifiants 365Scores)', '', '| nom | identifiant 365Scores | pays | club FotMob reconnu |', '|---|---|---|---|'];
  let n2 = 0;
  for (const [k, ids] of par365) {
    if (ids.length < 2) continue;
    n2++;
    for (const id365 of ids) {
      const e = T.get(id365);
      out2.push(`| ${k} | ${id365} « ${nom365(id365)} » | ${pays365(id365)} | ${e ? `${e.teamId} « ${nomFotmob(e.teamId)} » (${e.pour}/${e.voix})` : '—'} |`);
    }
  }
  return { lignes: [...out, '', `${n} nom(s) FotMob partagé(s).`, ...out2, '', `${n2} nom(s) 365Scores partagé(s).`, ''], n, n2 };
}

// --- le journal du relevé ---------------------------------------------------------------------------------------------
const journal = fs.existsSync(path.join(RES, '_journal.jsonl'))
  ? fs.readFileSync(path.join(RES, '_journal.jsonl'), 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l))
  : [];
const parStatut = {};
for (const j of journal) parStatut[j.statut ?? j.erreur] = (parStatut[j.statut ?? j.erreur] || 0) + 1;
const sansGames = journal.filter((j) => j.statut === 200 && !j.fichier).length;
const etatReleve = fs.existsSync(path.join(RES, '_etat.json')) ? lireJson(path.join(RES, '_etat.json')) : null;
const finsReleve = {};
for (const c of etatReleve?.competitions || []) {
  const k = /sans tableau games/.test(c.fini) ? 'fin de l’historique 365Scores (réponse 200 sans « games »)' : c.fini;
  (finsReleve[k] = finsReleve[k] || []).push(`${c.id} (${c.pages} p.)`);
}

// --- le bilan --------------------------------------------------------------------------------------------------------
const L = [];
L.push(`# Bilan du vote des identités 365Scores → FotMob (étape B, ${DATE_VOTE})`, '');
L.push('Écrit par `server/scripts/sources365/voter-identites.mjs` (piste p-365). Fonctions : `server/src/data/sources365/identitesClubs.js`.', '');
L.push('## La règle du vote, telle qu’appliquée', '');
L.push(`- Rencontre 365Scores retenue : « Ended », « After ET » ou « After Penalties » (finDeMatch365 ; « Just Ended », reportés, annulés, attribués exclus).`);
L.push(`- Candidate au magasin : même compétition (par le tableau), date à ± ${REGLE_VOTE.ecartJours} jour, même fin (rien / afterextra / afterpenalties), même score de fin de match, dans le même sens ou inversé ; une rencontre attribuée du magasin n’est jamais candidate.`);
L.push('- « After Penalties » : le score publié n’est pas cru ; candidates = toutes les rencontres « afterpenalties » du magasin (± 1 jour, même compétition), dans les deux sens ; le score publié ne départage que s’il désigne une seule candidate.');
L.push('- Une candidate = (rencontre, sens). Seule une candidate UNIQUE vote : une voix (identifiant 365Scores → club FotMob) pour chacun des deux clubs, rangée SANS la compétition. Une égalité a deux sens possibles : elle ne vote jamais au tour 1.');
L.push('- Une rencontre du magasin appariée à deux rencontres 365Scores : doublon, aucune voix.');
L.push(`- Acceptation : au moins ${REGLE_VOTE.voixMin} voix, au moins ${REGLE_VOTE.partMin * 100} % pour le même club, UN POUR UN (un conflit n’est jamais tranché : aucun prétendant accepté, conflit listé).`);
L.push('- Tour 2 : les rencontres restantes reprises avec la table du tour 1 (club reconnu à sa place, aucun club FotMob déjà pris, rencontre du magasin pas encore appariée) ; candidate unique → une voix pour le ou les clubs encore inconnus seulement (pas de vote circulaire). Table finale = acceptation sur les voix des deux tours.');
L.push(`- Les alias déjà appris ne votent pas : chacun est dit confirmé, contredit (ALERTE, jamais un écrasement) ou non revoté.`);
L.push(`- Saison 2026-27 du magasin = rencontres datées du ${DEBUT_SAISON} ou après (pour les championnats en année civile : la saison 2026, mêmes clubs).`, '');

L.push('## Les entrées', '');
L.push(`- Magasin : ${nb(magasin.length)} rencontres (\`rencontres-magasin.json\`, sha1 ${sha1(fMag)}) ; alias : ${nb(alias.length)} rangées (\`alias-sources.json\`, sha1 ${sha1(fAlias)}).`);
L.push(`- Pages 365Scores lues : ${nb(fichiers.length)} fichiers, ${nb(total365)} rangées, ${nb(rencontres365.length)} rencontres finies distinctes (${doublons365} vues deux fois).`);
L.push(`- Rangées exclues : ${Object.entries(exclues).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'aucune'}.`);
L.push(`- \`isHomeAwayInverted\` à true : **${inversees}** rangée(s) sur ${nb(total365)}.`);
if (etatReleve) for (const [k, ids] of Object.entries(finsReleve)) L.push(`- Relevé arrêté — ${k} : ${ids.length} identifiant(s) : ${ids.join(', ')}.`);
L.push(`- Requêtes du relevé : **${journal.length}** (${Object.entries(parStatut).map(([k, n]) => `${k} : ${n}`).join(', ')}) ; ${sansGames} réponse(s) 200 sans tableau « games » (fin de l’historique, non enregistrées).`, '');

L.push(`### Libellés rares, ou fin sans score lisible (${raresVus.size}) — tous hors du vote`, '', '| id | date | compétition | rencontre (score publié) | libellé / court | statusGroup |', '|---|---|---|---|---|---|', ...[...raresVus.values()], '');
L.push('## Le résultat global', '');
L.push(`- Rencontres 365Scores finies : ${nb(rencontres365.length)}. Tour 1 : ${nb(totStatuts.tour1)} ; tour 2 : ${nb(totStatuts.tour2)} (+ ${nb(totStatuts['tour2-confirme'])} où les deux clubs étaient déjà reconnus) ; sans candidate : ${nb(totStatuts.aucune)} ; candidates multiples : ${nb(totStatuts.multiple)} (dont ${nb(indecidables)} égalités au sens indécidable) ; contredites : ${nb(totStatuts.contredite)} ; doublons : ${nb(totStatuts.doublon)} ; hors tableau : ${nb(totStatuts['hors-tableau'])}.`);
let voixTot = 0; for (const p of v.votes.values()) for (const n of p.values()) voixTot += n;
let voixT1 = 0; for (const p of v.votes1.values()) for (const n of p.values()) voixT1 += n;
L.push(`- Voix : ${nb(voixTot)} (tour 1 : ${nb(voixT1)} ; tour 2 : ${nb(voixTot - voixT1)}) sur ${nb(v.votes.size)} identifiants 365Scores.`);
L.push(`- **Clubs reconnus : ${nb(T.size)}** (tour 1 : ${nb(v.tour1.table.size)}). Conflits un pour un : ${v.final.conflits.length}. Votes partagés (< 90 %) : ${v.final.partages.length}. Moins de 3 voix : ${nb(v.final.insuffisants.length)}.`);
L.push(`- Rencontres « sans candidate » datées après la dernière date du magasin (${derniereDateMagasin}, FotMob fermé) : ${aucuneApres} ; avant sa première date (${premiereDateMagasin}) : ${aucuneAvant}.`);
L.push(`- Rencontres « sans candidate » qui avaient au magasin le même score à ± 1 jour mais une AUTRE fin (exclues par le filtre de la fin) : ${Object.entries(finDifferente).map(([k, n]) => `${k} : ${n}`).join(' ; ') || 'aucune'}.`);
const divisees = [...v.votes.values()].filter((p) => p.size > 1).length;
const partsReconnus = [...T.values()].filter((e) => e.part < 1).length;
L.push(`- Identifiants 365Scores dont les voix vont à plus d’un club FotMob (acceptés ou non) : **${divisees}** ; clubs reconnus à moins de 100 % : ${partsReconnus}.`);
L.push(`- Contrôle : décideurs du tour 2 qui ne sont plus reconnus au même club dans la table finale : **${v.controles.decideursPerdus.length}**.`);
L.push(`- Rangées du magasin à fotmob_id ≥ 1 000 000 000 (un second fil, pas les numéros FotMob habituels d’environ 5 millions) : ${nb(rangeesGrandes)} ; clubs reconnus dont au moins la moitié des voix en vient : ${reconnusParGrandes} (dont ${reconnusSeulementGrandes} uniquement).`);
L.push(`- Appariements dans le sens inversé : ${sensInverse.length} sur ${nb(v.appariements.length)}${sensInverse.length ? ` (${Object.entries(inverseParLigue).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}.`, '');

L.push('## « After Penalties »', '');
L.push(`- ${ap.length} rencontres 365Scores « After Penalties » ; score publié à égalité pour ${apPublieNul} (les autres : « score + séance » ou faux, jamais crus).`);
L.push(`- Traitement : jamais au tour 1 (deux sens possibles) ; au tour 2, candidate = une rencontre « afterpenalties » du magasin, compatible avec le club déjà reconnu.`);
L.push(`- Statuts : ${Object.entries(apStatuts).map(([k, n]) => `${k} ${n}`).join(', ')}.`);
L.push(`- Appariées : ${apApp.length} ; voix données : **${apVoix}** ; score publié égal au score du magasin pour ${apScoreJuste} d’entre elles ; départagées par le score publié : ${apParScore}.`, '');

L.push('## Clubs reconnus par compétition (saison 2026-27 du magasin)', '');
L.push('| compétition | id 365Scores | pages | rencontres 365 finies (du … au) | clubs de la saison | reconnus | part |', '|---|---|---|---|---|---|---|');
const trous = [];
let totSaison = 0, totReconnus = 0;
const idsParLigue = new Map();
for (const [id, lg] of ligueParId) { if (!idsParLigue.has(lg)) idsParLigue.set(lg, []); idsParLigue.get(lg).push(id); }
for (const lg of ordreLigues) {
  const ids = idsParLigue.get(lg) || [];
  const pages = ids.reduce((s, id) => s + (parCompet.get(id)?.pages || 0), 0);
  const finies = ids.reduce((s, id) => s + (parCompet.get(id)?.finies || 0), 0);
  const du = ids.map((id) => parCompet.get(id)?.du).filter(Boolean).sort()[0] || '—';
  const au = ids.map((id) => parCompet.get(id)?.au).filter(Boolean).sort().pop() || '—';
  const clubs = saison.get(lg) || new Map();
  const rec = [...clubs.keys()].filter((t) => reconnusParClub.has(t));
  totSaison += clubs.size; totReconnus += rec.length;
  L.push(`| ${lg} | ${ids.join(', ') || 'ABSENT'} | ${pages} | ${finies} (${du} … ${au}) | ${clubs.size} | ${rec.length} | ${pct(rec.length, clubs.size)} |`);
  for (const t of [...clubs.keys()].filter((x) => !reconnusParClub.has(x)).sort((a, b) => clubs.get(b) - clubs.get(a))) {
    trous.push(`| ${lg} | ${nomFotmob(t)} (${t}) | ${clubs.get(t)} | ${motifTrou(t, lg)} |`);
  }
}
L.push(`| **total (un club compté dans chaque compétition)** | | | | **${nb(totSaison)}** | **${nb(totReconnus)}** | **${pct(totReconnus, totSaison)}** |`, '');
const clubsSaisonDistincts = new Set(); for (const s of saison.values()) for (const t of s.keys()) clubsSaisonDistincts.add(t);
const recDistincts = [...clubsSaisonDistincts].filter((t) => reconnusParClub.has(t)).length;
L.push(`Clubs distincts de la saison 2026-27 : ${nb(clubsSaisonDistincts.size)} ; reconnus : **${nb(recDistincts)}** (${pct(recDistincts, clubsSaisonDistincts.size)}).`, '');
L.push(`### Les trous, nommés (${trous.length})`, '', '| compétition | club FotMob | matchs de la saison au magasin | pourquoi |', '|---|---|---|---|', ...trous, '');

L.push(`## Conflits un pour un (${v.final.conflits.length}) — jamais tranchés`, '');
if (v.final.conflits.length) {
  L.push('| club FotMob | type | prétendants 365Scores |', '|---|---|---|');
  for (const c of v.final.conflits) L.push(`| ${nomFotmob(c.teamId)} (${c.teamId}) | ${c.type === 'jumeaux' ? `jumeau au magasin : ${c.jumeaux.map((j) => `${j} « ${nomFotmob(j)} »`).join(', ')}` : 'un pour un'} | ${c.pretendants.map((p) => `${p.id365} « ${nom365(p.id365)} » (${pays365(p.id365)}) ${p.pour}/${p.voix}`).join(' ; ')} |`);
  L.push('');
} else L.push('Aucun.', '');
const plusieursIds = [...voixParClub].filter(([, l]) => l.length > 1);
L.push(`### Clubs FotMob qui reçoivent des voix de plusieurs identifiants 365Scores (${plusieursIds.length}) — signal d’un double chez 365Scores`, '');
if (plusieursIds.length) {
  L.push('| club FotMob | identifiants 365Scores (voix pour ce club / voix totales) | reconnu ? |', '|---|---|---|');
  for (const [teamId, l] of plusieursIds) L.push(`| ${teamId} « ${nomFotmob(teamId)} » | ${l.map((x) => `${x.id365} « ${nom365(x.id365)} » ${x.n}/${x.tot}`).join(' ; ')} | ${reconnusParClub.has(teamId) ? `oui, ${reconnusParClub.get(teamId)}` : 'non'} |`);
  L.push('');
} else L.push('Aucun.', '');
L.push(`### Les jumeaux du magasin (${v.jumeaux.length}) : le même match rangé deux fois sous deux identifiants de club`, '');
if (v.jumeaux.length) {
  L.push('| club A | club B | rencontres en double | exemples (fotmob_id) |', '|---|---|---|---|');
  for (const p of v.jumeaux) L.push(`| ${p.a} « ${nomFotmob(p.a)} » | ${p.b} « ${nomFotmob(p.b)} » | ${p.n} | ${p.exemples.map((e) => e.join(' = ')).join(' ; ')} |`);
  L.push('');
} else L.push('Aucun.', '');
L.push(`## Votes partagés (< 90 %, au moins 3 voix) (${v.final.partages.length})`, '');
if (v.final.partages.length) {
  L.push('| identifiant 365Scores | voix | répartition |', '|---|---|---|');
  for (const p of v.final.partages) L.push(`| ${p.id365} « ${nom365(p.id365)} » (${pays365(p.id365)}) | ${p.voix} | ${p.repartition.map((x) => `${x.teamId} « ${nomFotmob(x.teamId)} » ${x.n}`).join(' ; ')} |`);
  L.push('');
} else L.push('Aucun.', '');

L.push('## Les alias déjà appris (cotes)', '');
L.push(`- 365Scores, clés « id:… » : ${nb(aliasId365.length)} rangées (par compétition), ${nb(paires.size)} paires distinctes identifiant → club.`);
L.push(`  - par rangée : ${Object.entries(parVerdict).map(([k, n]) => `${k} ${nb(n)}`).join(', ')} ;`);
L.push(`  - par paire distincte : ${Object.entries(parVerdictPaires).map(([k, n]) => `${k} ${nb(n)}`).join(', ')}.`);
L.push(`- ESPN, clés « id:… » : ${nb(aliasEspnId)} rangées — non revotées ici (identifiants d’une autre source).`);
L.push(`- 365Scores, clés par nom : ${nb(aliasNom365.length)} rangées — le vote ne lit pas les noms ; recoupement pour information (nom exact vu dans les pages de la même compétition) : ${Object.entries(parVerdictNoms).map(([k, n]) => `${k} ${nb(n)}`).join(', ')}.`, '');
if (contreditsNoms.length) {
  L.push(`### Alias par nom contredits — ALERTES (${contreditsNoms.length} rangées), rien n’est écrasé`, '', '| alias (nom) | compétition | club de l’alias | preuve | ce que dit le vote |', '|---|---|---|---|---|');
  for (const x of contreditsNoms) L.push(`| « ${x.name} » | ${x.league} | ${x.team_id} « ${nomFotmob(x.team_id)} » | ${x.evidence} | ${x.id365} « ${nom365(x.id365)} » reconnu comme ${T.get(x.id365).teamId} « ${nomFotmob(T.get(x.id365).teamId)} » |`);
  L.push('');
}
L.push(`### Alias contredits — ALERTES (${contredits.length} paires), rien n’est écrasé`, '');
if (contredits.length) {
  L.push('| alias | compétition(s) | club de l’alias | preuve de l’alias | ce que dit le vote |', '|---|---|---|---|---|');
  for (const x of contredits) {
    const ligs = [...new Set(verdicts.filter((y) => y.id365 === x.id365 && y.team_id === x.team_id).map((y) => y.league))].join(', ');
    const ev = [...new Set(verdicts.filter((y) => y.id365 === x.id365 && y.team_id === x.team_id).map((y) => y.evidence))].join(', ');
    L.push(`| id:${x.id365} « ${nom365(x.id365)} » | ${ligs} | ${x.team_id} « ${nomFotmob(x.team_id)} » | ${ev} | ${x.motif.replace(/fotmob-\d+/g, (t) => `${t} « ${nomFotmob(t)} »`)} |`);
  }
  L.push('');
} else L.push('Aucun.', '');

L.push('## Rencontres sans candidate ou à candidates multiples, par compétition', '');
L.push('| compétition | finies 365 | tour 1 | tour 2 | confirmées | sans candidate | multiples | contredites | doublons |', '|---|---|---|---|---|---|---|---|---|');
for (const lg of [...ordreLigues, ...[...statutsParLigue.keys()].filter((k) => !ordreLigues.includes(k))]) {
  const s = statutsParLigue.get(lg);
  if (!s) { L.push(`| ${lg} | 0 | | | | | | | |`); continue; }
  const tot = STATUTS.reduce((a, k) => a + s[k], 0);
  L.push(`| ${lg} | ${tot} | ${s.tour1} | ${s.tour2} | ${s['tour2-confirme']} | ${s.aucune} | ${s.multiple} | ${s.contredite} | ${s.doublon} |`);
}
L.push('');

L.push('## Les témoins des pièges', '');
L.push(...temoin('Porto / Portsmouth / Port Vale', /\bport/i));
L.push(...temoin('Leeds United / D.C. United', /leeds|d\.?\s?c\.? united/i));
L.push(...temoin('Les « Nacional »', /nacional/i));
L.push(...temoin('Amed SFK / Amed Sportif', /\bamed/i));
L.push(...temoin('Les équipes B et les réserves', /(\s(II|B|U2[13]|U19)$)|reserve|\bjong\b|castilla|next gen|\bB\s*$/i));
const h = homonymes();
L.push(...h.lignes);

L.push(`## Paires reconnues dont les noms ne se ressemblent pas (${sansRessemblance.length}) — à relire, le vote ne lit pas les noms`, '');
if (sansRessemblance.length) {
  L.push('| id 365Scores | nom 365Scores | club FotMob | voix | compétitions |', '|---|---|---|---|---|');
  for (const l of sansRessemblance) L.push(`| ${l.id365} | ${l.nom365}${l.nom365_long && l.nom365_long !== l.nom365 ? ` (${l.nom365_long})` : ''} — ${l.pays365} | ${l.team_id} « ${l.nom_fotmob} » | ${l.voix_pour}/${l.voix} | ${l.competitions.join(', ')} |`);
  L.push('');
} else L.push('Aucune.', '');

fs.writeFileSync(path.join(IDT, 'bilan-365.md'), L.join('\n') + '\n');
if (DETAIL) fs.writeFileSync(DETAIL, JSON.stringify({
  date: DATE_VOTE,
  regle: REGLE_VOTE,
  conflits: v.final.conflits,
  partages: v.final.partages,
  insuffisants: v.final.insuffisants,
  decideursPerdus: v.controles.decideursPerdus,
  alias: verdicts.map(({ source, name, league, team_id, evidence, verdict, motif }) => ({ source, name, league, team_id, evidence, verdict, motif })),
  statuts: rencontres365.map((r) => ({ id: r.id, competitionId: r.competitionId, date: r.date, domicile: r.domicile.id, exterieur: r.exterieur.id, score: `${r.score.home}-${r.score.away}`, reason: r.reason, ...v.statuts.get(r.id) })),
  appariements: v.appariements.map((a) => ({ id365: a.r.id, fotmob_id: a.m.fotmob_id, sens: a.sens, tour: a.tour }))
}, null, 0) + '\n');

console.log(JSON.stringify({
  pages: fichiers.length, rencontres365: rencontres365.length, inversees, reconnus: T.size, tour1: v.tour1.table.size,
  conflits: v.final.conflits.length, jumeaux: v.jumeaux.length, partages: v.final.partages.length, statuts: totStatuts,
  saison: { total: totSaison, reconnus: totReconnus, distincts: clubsSaisonDistincts.size, distinctsReconnus: recDistincts },
  alias: parVerdict, aliasPaires: parVerdictPaires, aliasNoms: parVerdictNoms, ap: { n: ap.length, voix: apVoix, statuts: apStatuts },
  grandes: { rangees: rangeesGrandes, reconnusMoitie: reconnusParGrandes, reconnusSeulement: reconnusSeulementGrandes },
  decideursPerdus: v.controles.decideursPerdus.length, sansRessemblance: sansRessemblance.length, requetes: journal.length
}, null, 1));
