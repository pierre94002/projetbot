#!/usr/bin/env node
/**
 * retirer-joueurs-365.mjs — le niveau 2 des joueurs 365Scores (lot E2b-2, 22/12/2026 ; consigne
 * e2b/consignes/C-2-E2b-2.md R60, conception v2 § 14.2 ; modèle scripts/classements365-remise.mjs, dont les aides sont
 * IMPORTÉES, jamais recopiées). Il retire tout ce qu'E2b a écrit, par retirerJoueurs365 en mode « niveau2 » : chaque ligne
 * `players` encore égale à son empreinte, le déroulé et la composition encore égaux au sha1 de la marque, puis la marque
 * (une ligne changée ailleurs est gardée et dite) ; avec --tables-e2b, il vide aussi les membres et les extraits
 * (feuilles_joueurs365, extraits_joueurs365). À la séance (§ 10.6) : AVANT retirer-365.mjs.
 *
 *   JUGER LES CHEMINS SEULS (rien n'est ouvert, aucun port sondé) :
 *     node server/scripts/sources365/retirer-joueurs-365.mjs --chemins --base <base> [--copie <dossier>] [--export <fichier>]
 *   À BLANC (par défaut : rien n'est écrit, il dit le plan) — sur une COPIE du bac, ouverte en lecture seule :
 *     node server/scripts/sources365/retirer-joueurs-365.mjs --base <copie du bac>
 *   POUR DE VRAI (serveur ARRÊTÉ, trio copié et vérifié juste avant) :
 *     node server/scripts/sources365/retirer-joueurs-365.mjs --base <vraie base> --copie <dossier du trio> --export <fichier .json> --pour-de-vrai [--tables-e2b]
 *
 * Refus au code 2, dans l'ordre, avant toute écriture : 1) les chemins (jugerChemins : « onedrive », hors du bac) ;
 * 2) JOUEURS_365_EN_SERVICE ou RATTRAPAGE_JOUEURS_365_EN_SERVICE vraie : refus POUR DE VRAI, avertissement à blanc (§ 10.3) ;
 * 3) la vraie base sans --pour-de-vrai ; 4) les ports 4000 et 5173 sur 127.0.0.1 et ::1, re-sondés juste avant
 * l'écriture, une 3e fois après le COMMIT (dit) ; 5) la vraie base : --copie exigée, trio comparé (comme le contrôle 5 de
 * la remise) ; 6) --tables-e2b alors qu'une rangée hors porte garde du contenu d'E2b.
 * Pour de vrai : l'export JSON de ce qui part, avec ses sha1, D'ABORD ; puis UNE transaction : le retrait, les deux tables
 * vidées si --tables-e2b, le contrôle final (aucune ligne_ecrite 1 ni marque hors des rangées hors porte, dites ; comptes
 * égaux au plan), le COMMIT. Codes (§ 10.2) : 0 fait, rien à faire (tables absentes comprises) ou à blanc ; 1 erreur ou
 * contrôle rouge après le début des écritures (ROLLBACK) ; 2 refus.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RACINE_BAC, VRAIE_BASE } from '../../src/config/bacASable.js';
import { JOUEURS_365_EN_SERVICE, RATTRAPAGE_JOUEURS_365_EN_SERVICE, empreinteDeLigne } from '../../src/data/sources365/joueurs365.js';
import { planDuRetraitJoueurs365, retirerJoueurs365, tablesJoueurs365 } from '../../src/data/db/matchStatsDb.js';
import {
  RACINE_COTEMASTER, PORTS_COTEMASTER, HOTES_LOCAUX, RECOPIER_LE_TRIO, jugerChemins, serveurFerme, sonderPort, sha1DuFichier, tailleDuFichier,
  memeFichierSurDisque, estUneBaseOccupee, estLance, dureeEstimee, ouvrirLectureParDefaut, ouvrirEcritureParDefaut, sha1
} from '../classements365-remise.mjs';

// Lot E2b-2b (23/12/2026, consigne e2b/consignes/C-2-amendement-A.md, R2b-7 à R2b-10) : `sha1` importé de la remise
// (« sha1 seul ») ; l'export porte l'updated_at des rangées et le texte des extraits ; un refus ou un échec après l'export
// le nomme et dit qu'aucun retrait n'est fait ; le journal dit le module des constantes et les valeurs reçues.
// Lot E2b-2c (24/12/2026, consigne e2b/consignes/C-2-amendement-B.md, R2c-1 et R2c-2) : un export raté qui laisse un
// fichier à son chemin le dit (export incomplet, un autre --export) ; « existe déjà » seulement si un fichier est là ;
// l'export relu (lireExport) avant la 2e sonde ; après l'export, « Rien n'est écrit dans la base. » et comment relancer.
const abs = (p) => path.resolve(String(p));
const pluriel = (n, un, plusieurs) => `${n} ${n > 1 ? plusieurs : un}`;
const PREFIXE = 'retrait-joueurs';
/** R2c-2 (n° 5) : la fin d'un refus ; dès qu'un fichier est au chemin de l'export, la base seule est dite intacte. */
const RIEN_N_EST_ECRIT = "Rien n'est écrit.";
const RIEN_DANS_LA_BASE = "Rien n'est écrit dans la base.";
/** R2b-10 (m9) : le module d'où viennent JOUEURS_365_EN_SERVICE et RATTRAPAGE_JOUEURS_365_EN_SERVICE (import.meta.url). */
const MODULE_DES_CONSTANTES = fileURLToPath(new URL('../../src/data/sources365/joueurs365.js', import.meta.url));

/** Les lectures de l'outil (la base est ouverte à part : jamais openDb). */
export const SQL_OUTIL_JOUEURS_365 = Object.freeze({
  rangee: "SELECT match_key, source_ref, events, lineups, updated_at, json_extract(meta, '$.joueurs365') AS joueurs365 FROM matches WHERE match_key = ?",
  lignesEcrites: [
    'SELECT f.side AS membre_side, f.membre_id, f.empreinte, f.revision AS membre_revision, p.* FROM feuilles_joueurs365 f',
    'LEFT JOIN players p ON p.match_key = f.match_key AND p.side = f.side AND p.player_key = f.player_id',
    'WHERE f.match_key = ? AND f.ligne_ecrite = 1 ORDER BY f.side, f.ord, f.membre_id'
  ].join('\n'),
  membres: 'SELECT * FROM feuilles_joueurs365 ORDER BY match_key, side, membre_id',
  extraits: 'SELECT match_key, game_id, lu_le, revision, sha1, extrait FROM extraits_joueurs365 ORDER BY match_key',
  compterMembres: 'SELECT COUNT(*) AS n FROM feuilles_joueurs365',
  viderMembres: 'DELETE FROM feuilles_joueurs365',
  viderExtraits: 'DELETE FROM extraits_joueurs365',
  ecritesRestantes: 'SELECT match_key FROM feuilles_joueurs365 WHERE ligne_ecrite = 1 GROUP BY match_key ORDER BY match_key',
  marquesRestantes: "SELECT match_key FROM matches WHERE json_extract(meta, '$.joueurs365') IS NOT NULL ORDER BY match_key"
});

/** Les options ; une option inconnue est gardée pour être refusée. */
export function lireOptionsRetraitJoueurs365(argv = []) {
  const o = { base: null, copie: null, export: null, pourDeVrai: false, chemins: false, tablesE2b: false, inconnues: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--pour-de-vrai') o.pourDeVrai = true;
    else if (a === '--chemins') o.chemins = true;
    else if (a === '--tables-e2b') o.tablesE2b = true;
    else if (a === '--base' || a === '--copie' || a === '--export') {
      const v = argv[i + 1];
      if (v === undefined || String(v).startsWith('--')) o.inconnues.push(`${a} sans valeur`);
      else o[a.slice(2)] = v;
      i++;
    } else o.inconnues.push(a);
  }
  return o;
}

/** Une rangée hors porte garde-t-elle du contenu d'E2b (une ligne écrite, ou une marque ecrit ou retenu) ? */
const gardeDuContenu = (x) => x.lignesEcrites > 0 || x.etat === 'ecrit' || x.etat === 'retenu';

/** Ce qui part, lu dans la base (lecture seule) : par rangée de la porte, les lignes, le déroulé, la composition, la marque. */
export function exportDuRetraitJoueurs365(db, plan, { tablesE2b = false, le = null } = {}) {
  const S = SQL_OUTIL_JOUEURS_365;
  const rangees = plan.rangees.map((x) => {
    const r = db.prepare(S.rangee).get(x.match_key);
    const marque = typeof r?.joueurs365 === 'string' ? JSON.parse(r.joueurs365) : null;
    const sien = (texte, part) => typeof texte === 'string' && marque?.[part]?.etat === 'ecrit' && sha1(texte) === marque[part].sha1;
    const lignes = db.prepare(S.lignesEcrites).all(x.match_key).map((l) => {
      const { membre_side: side, membre_id: membreId, empreinte, membre_revision: revision, ...ligne } = l;
      const presente = ligne.player_key !== null && ligne.player_key !== undefined;
      return { side, membreId, empreinte, egale: presente && empreinteDeLigne(ligne, Number(revision)) === empreinte, ligne: presente ? ligne : null, sha1: presente ? sha1(JSON.stringify(ligne)) : null };
    });
    return {
      match_key: x.match_key,
      source_ref: x.source_ref,
      motif: x.motif,
      updated_at: r?.updated_at ?? null,
      marque: r?.joueurs365 ?? null,
      lignes,
      events: sien(r?.events, 'deroule') ? { texte: r.events, sha1: sha1(r.events) } : null,
      lineups: sien(r?.lineups, 'lineups') ? { texte: r.lineups, sha1: sha1(r.lineups) } : null
    };
  });
  const tables = tablesE2b ? { membres: db.prepare(S.membres).all().map((m) => ({ ...m })), extraits: db.prepare(S.extraits).all().map((m) => ({ ...m })) } : null;
  const corps = { le, rangees, horsPorte: plan.horsPorte, tables };
  return { ...corps, sha1: sha1(JSON.stringify(corps)) };
}

/** Le contrôle final, sur la base relue dans la transaction : la liste de ce qui ne va pas (vide : vert). */
export function controleFinalJoueurs365(db, plan, bilan, { tablesE2b = false } = {}) {
  const S = SQL_OUTIL_JOUEURS_365;
  const hors = new Set(plan.horsPorte.map((x) => x.match_key));
  const fautes = [];
  const ecrites = db.prepare(S.ecritesRestantes).all().map((r) => r.match_key).filter((k) => !hors.has(k));
  if (ecrites.length) fautes.push(`ligne_ecrite 1 encore dans ${ecrites.slice(0, 5).join(', ')}${ecrites.length > 5 ? '…' : ''}`);
  const marques = db.prepare(S.marquesRestantes).all().map((r) => r.match_key).filter((k) => !hors.has(k));
  if (marques.length) fautes.push(`marque joueurs365 encore sur ${marques.slice(0, 5).join(', ')}${marques.length > 5 ? '…' : ''}`);
  if (bilan.retires !== plan.rangees.length) fautes.push(`${bilan.retires} rangée(s) retirée(s) pour ${plan.rangees.length} au plan`);
  if (bilan.retirees + bilan.gardees + bilan.absentes !== plan.lignesEcrites) fautes.push(`${bilan.retirees + bilan.gardees + bilan.absentes} ligne(s) vue(s) pour ${plan.lignesEcrites} au plan`);
  if (bilan.refus.length) fautes.push(`${bilan.refus.length} refus du retrait (${bilan.refus[0].motif})`);
  if (tablesE2b) {
    const t = tablesJoueurs365(db);
    if (t.feuilles && Number(db.prepare(S.compterMembres).get().n) !== 0) fautes.push('feuilles_joueurs365 non vide');
    if (t.extraits && Number(db.prepare('SELECT COUNT(*) AS n FROM extraits_joueurs365').get().n) !== 0) fautes.push('extraits_joueurs365 non vide');
  }
  return fautes;
}

/**
 * Le retrait. Tout ce qui touche le disque, la base ou le réseau local s'injecte (modèle executerRemise,
 * classements365-remise.mjs:451-469) : `sonder`, `existe`, `ouvrirLecture`, `ouvrirEcriture`, `taille`, `memeFichier`,
 * `sha1Fichier`, `horloge`, `ecrireExport(p, texte)`, `lireExport(p)` (R2c-1 : la relecture de l'export), `maintenant()` ; les constantes `enService` et
 * `rattrapageEnService` ; `vraieBase`, `racineBac`, `racineCoteMaster` ; `retoucher(db)` (essais seulement : appelé dans
 * la transaction, avant le contrôle final). Rend { code, refus, lignes, plan }.
 */
export async function executerRetraitJoueurs365({
  argv = [],
  script = fileURLToPath(import.meta.url),
  enService = JOUEURS_365_EN_SERVICE,
  rattrapageEnService = RATTRAPAGE_JOUEURS_365_EN_SERVICE,
  vraieBase = VRAIE_BASE,
  racineBac = RACINE_BAC,
  racineCoteMaster = RACINE_COTEMASTER,
  sonder = sonderPort,
  existe = fs.existsSync,
  ouvrirLecture = ouvrirLectureParDefaut,
  ouvrirEcriture = ouvrirEcritureParDefaut,
  taille = tailleDuFichier,
  memeFichier = memeFichierSurDisque,
  sha1Fichier = sha1DuFichier,
  horloge = () => Date.now(),
  ecrireExport = (p, texte) => {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, texte, { flag: 'wx' });
  },
  lireExport = (p) => fs.readFileSync(p, 'utf8'),
  maintenant = () => new Date().toISOString(),
  retoucher = () => {},
  journal = (l) => console.log(l)
} = {}) {
  const lignes = [];
  const dire = (l) => {
    lignes.push(l);
    journal(l);
  };
  const refuser = (motif, raison, plan = null, apres = '', rien = RIEN_N_EST_ECRIT) => {
    dire(`REFUS ${PREFIXE}:${motif} — ${raison}. ${rien}${apres}`);
    return { code: 2, refus: `${PREFIXE}:${motif}`, lignes, plan };
  };
  const refuserLaBase = (error, ou, apres = '', rien = RIEN_N_EST_ECRIT) => {
    const occupee = estUneBaseOccupee(error);
    const message = String(error?.message ?? error).trim().replace(/\.+$/, '');
    return refuser(occupee ? 'base-occupee' : 'base-illisible', `${ou} : ${message}${occupee ? ' (un autre programme tient la base : arrêter CôteMaster, puis relancer)' : ''}`, null, apres, rien);
  };
  // Une base ouverte en lecture seule : { tables, plan, etat } ou { erreur } (ouverture et lectures sous le même catch).
  const lireLaBase = async (chemin, { avecExport = false, tablesE2b = false } = {}) => {
    let db = null;
    try {
      db = await ouvrirLecture(chemin);
      const tables = tablesJoueurs365(db);
      if (!tables.feuilles || !tables.extraits) return { tables, plan: null, etat: JSON.stringify(tables) };
      const plan = planDuRetraitJoueurs365({ database: db, mode: 'niveau2' });
      const ex = avecExport ? exportDuRetraitJoueurs365(db, plan, { tablesE2b, le: maintenant() }) : null;
      return { tables, plan, ex, etat: JSON.stringify(plan) };
    } catch (error) {
      return { erreur: error };
    } finally {
      try {
        db?.close?.();
      } catch {
        /* déjà fermée */
      }
    }
  };

  const o = lireOptionsRetraitJoueurs365(argv);
  dire(`Retrait des joueurs 365Scores (niveau 2) — ${o.chemins ? 'les chemins seuls (rien n’est ouvert)' : o.pourDeVrai ? 'POUR DE VRAI' : 'à blanc : rien n’est écrit'}${o.tablesE2b ? ', avec --tables-e2b' : ''}.`);
  dire(`Chemin du script : jamais jugé (${script}).`);
  dire(`Constantes lues dans ${MODULE_DES_CONSTANTES} : JOUEURS_365_EN_SERVICE = ${enService}, RATTRAPAGE_JOUEURS_365_EN_SERVICE = ${rattrapageEnService}.`);
  if (o.inconnues.length) return refuser('option-inconnue', `option(s) inconnue(s) : ${o.inconnues.join(', ')}`);

  // 1. Les chemins, jugés sur leur texte seul (l'export n'est jugé que s'il est donné, ou exigé pour de vrai).
  const j = jugerChemins(o, { vraieBase, racineBac, racineCoteMaster });
  const ligneDeChemin = (nom, x) => `--${nom} : ${x.accepte === true ? 'accepté' : x.accepte === false ? 'refusé' : 'non jugé'} (${x.raison})`;
  const exportJuge = o.export !== null || o.pourDeVrai;
  const noms = ['base', 'copie', ...(exportJuge ? ['export'] : [])];
  const refuses = noms.filter((nom) => j[nom].accepte === false);
  if (o.chemins) {
    for (const nom of noms) dire(ligneDeChemin(nom, j[nom]));
    dire(refuses.length ? `Chemins refusés : ${refuses.map((n) => `--${n}`).join(', ')}.` : 'Tous les chemins donnés sont acceptés.');
    return { code: refuses.length ? 2 : 0, refus: refuses.length ? `${PREFIXE}:chemin-refuse` : null, lignes, plan: null };
  }
  if (refuses.length) return refuser('chemin-refuse', refuses.map((nom) => ligneDeChemin(nom, j[nom])).join(' ; '));
  const base = abs(o.base);
  const vraie = j.base.vraie;
  dire(`Base : ${j.base.raison}.`);

  // 2. Les constantes (§ 10.3) : refus pour de vrai, avertissement à blanc.
  if (enService || rattrapageEnService) {
    const quoi = [enService ? 'JOUEURS_365_EN_SERVICE' : null, rattrapageEnService ? 'RATTRAPAGE_JOUEURS_365_EN_SERVICE' : null].filter(Boolean).join(' et ');
    if (o.pourDeVrai) return refuser('joueurs-branches', `${quoi} vrai : débrancher E2b d’abord (niveau 1), puis une passe, puis ce retrait`);
    dire(`Attention : ${quoi} vrai : à blanc seulement ; pour de vrai, le retrait refusera (${PREFIXE}:joueurs-branches).`);
  }

  // 3. La vraie base ne s'ouvre jamais à blanc.
  if (vraie && !o.pourDeVrai) return refuser('vraie-base-a-blanc', 'la vraie base ne s’ouvre jamais à blanc : le retrait à blanc se fait sur une copie du trio, dans le bac');

  // 4. Le serveur : les deux ports, sur les deux adresses, toujours sondés.
  const s = await serveurFerme({ sonder });
  if (!s.ferme) return refuser('serveur-ouvert', `quelque chose répond (${s.raison}) : arrêter CôteMaster d’abord ; ce script n’arrête aucun programme`);
  dire(`Ports ${PORTS_COTEMASTER.join(' et ')} sondés sur ${HOTES_LOCAUX.join(' et ')} : fermés.`);
  if (!existe(base)) return refuser('base-absente', `${base} n'existe pas`);

  // 5. La vraie base : la copie du trio, faite juste avant, doit lui être égale (contrôle 5 de la remise).
  if (vraie) {
    if (!o.copie) return refuser('copie-absente', '--copie <dossier> est exigée pour la vraie base : le trio base, -wal, -shm copié juste avant, mêmes noms');
    const copieBase = path.join(abs(o.copie), path.basename(base));
    if (!existe(copieBase)) return refuser('copie-absente', `${copieBase} n'existe pas : copier le trio (mêmes noms) juste avant`);
    if (memeFichier(copieBase, base)) return refuser('copie-est-la-base', `${copieBase} est la base elle-même : copier le trio dans un autre dossier`);
    const walBase = taille(`${base}-wal`);
    const walCopie = taille(`${copieBase}-wal`);
    const walBasePlein = walBase !== null && walBase > 0;
    if (walBasePlein && walCopie !== walBase) return refuser('copie-incomplete', `le -wal de la base fait ${walBase} octets, celui de la copie ${walCopie === null ? 'manque' : `fait ${walCopie} octets`}`);
    if (!walBasePlein && walCopie !== null && walCopie > 0) return refuser('copie-differente', `la copie a un -wal non vide (${walCopie} octets) que la base n'a pas`);
    const paires = [['.db', base, copieBase], ...(walBasePlein ? [['-wal', `${base}-wal`, `${copieBase}-wal`]] : [])];
    const aLire = paires.reduce((somme, [, x, y]) => somme + (Number(taille(x)) || 0) + (Number(taille(y)) || 0), 0);
    dire(`Copie : comparaison octet pour octet avec la base : ${Math.round(aLire / 1048576)} Mio à lire, ${dureeEstimee(aLire)}. Ne rien fermer, ne pas relancer CôteMaster pendant ce temps.`);
    const debut = horloge();
    for (const [nom, a, b] of paires) {
      let ha;
      let hb;
      try {
        ha = sha1Fichier(a);
        hb = sha1Fichier(b);
      } catch (error) {
        return refuserLaBase(error, `sha1 du ${nom} (${a} et ${b})`);
      }
      if (!ha?.sha1 || ha.sha1 !== hb?.sha1) return refuser('copie-differente', `le ${nom} de la copie n'a pas le même sha1 que celui de la base`);
    }
    dire(`Copie : identique à la base, octet pour octet (${String(Math.max(0, Math.round((horloge() - debut) / 100) / 10)).replace('.', ',')} s).`);
    const a = await lireLaBase(base);
    if (a.erreur) return refuserLaBase(a.erreur, `lecture de ${base}`);
    const b = await lireLaBase(copieBase);
    if (b.erreur) return refuserLaBase(b.erreur, `lecture de ${copieBase}`);
    if (a.etat !== b.etat) return refuser('copie-differente', `la copie ${copieBase} n'a pas le même contenu d’E2b que la base`);
  }

  // Le plan, en lecture seule (jamais openDb) ; tables d'E2b absentes : rien à faire.
  const lu = await lireLaBase(base, { avecExport: o.pourDeVrai, tablesE2b: o.tablesE2b });
  if (lu.erreur) return refuserLaBase(lu.erreur, `lecture de ${base}`);
  if (!lu.tables.feuilles && !lu.tables.extraits) {
    dire('Rien à faire : les tables d’E2b (feuilles_joueurs365, extraits_joueurs365) sont absentes de cette base.');
    return { code: 0, refus: null, lignes, plan: null };
  }
  if (!lu.tables.feuilles || !lu.tables.extraits) return refuser('base-illisible', `une seule des deux tables d’E2b est là (${JSON.stringify(lu.tables)})`);
  const plan = lu.plan;
  for (const x of plan.horsPorte) dire(`Hors porte (gardée telle quelle) : ${x.match_key} (${x.source_ref}), marque « ${x.etat} », ${pluriel(x.lignesEcrites, 'ligne écrite', 'lignes écrites')}.`);
  // 6. --tables-e2b alors qu'une rangée hors porte garde du contenu d'E2b.
  const horsAvecContenu = plan.horsPorte.filter(gardeDuContenu);
  if (o.tablesE2b && horsAvecContenu.length) {
    return refuser('hors-porte', `--tables-e2b effacerait l'empreinte de ${pluriel(horsAvecContenu.length, 'rangée hors porte', 'rangées hors porte')} qui garde du contenu d'E2b (${horsAvecContenu.slice(0, 3).map((x) => x.match_key).join(', ')})`, plan);
  }
  dire(`Plan : ${pluriel(plan.rangees.length, 'rangée', 'rangées')} à retirer, ${pluriel(plan.lignesEcrites, 'ligne écrite', 'lignes écrites')}, ${pluriel(plan.horsPorte.length, 'rangée hors porte', 'rangées hors porte')}, ${pluriel(plan.extraits, 'extrait', 'extraits')}.`);
  if (!o.pourDeVrai) {
    dire(plan.rangees.length || o.tablesE2b ? 'À blanc : rien n’est écrit. Relancer avec --pour-de-vrai (serveur arrêté, trio copié) pour retirer.' : 'À blanc : le retrait n’a rien à faire.');
    return { code: 0, refus: null, lignes, plan };
  }
  if (!plan.rangees.length && !o.tablesE2b) {
    dire('Rien à faire : aucune rangée à retirer.');
    return { code: 0, refus: null, lignes, plan };
  }

  // Pour de vrai : l'export de ce qui part, d'abord.
  const cheminExport = abs(o.export);
  const texteExport = `${JSON.stringify(lu.ex, null, 1)}\n`;
  // R2c-1 (n° 4) : l'export raté ou relu autre que l'écrit ; un fichier à son chemin, lu APRÈS l'échec, est un export
  // incomplet (à ne pas prendre pour celui de ce retrait) ; sans fichier, rien n'est écrit, comme avant.
  const refuserLExport = (raison) => (existe(cheminExport)
    ? refuser('export-impossible', `${raison} ; un fichier reste à ce chemin : export incomplet, ne pas s’en servir ; aucun retrait fait ; pour relancer, un autre --export (un fichier neuf)`, plan, '', RIEN_DANS_LA_BASE)
    : refuser('export-impossible', raison, plan));
  try {
    ecrireExport(cheminExport, texteExport);
  } catch (error) {
    // R2b-9 (m8) : un export déjà là n'est jamais réécrit ; le dire, et comment repartir. R2c-1 b : EEXIST ET un fichier là.
    if (error?.code === 'EEXIST' && existe(cheminExport)) return refuser('export-impossible', `${cheminExport} existe déjà ; aucun retrait fait ; un autre --export (un fichier neuf), puis relancer`, plan);
    return refuserLExport(`${cheminExport} : ${String(error?.message ?? error)}`);
  }
  dire(`Export : ${cheminExport} écrit (sha1 ${lu.ex.sha1}).`);
  // R2c-1 c : l'export relu avant la 2e sonde ; illisible, ou autre que l'écrit : refusé, aucun écrivain ouvert.
  let relu;
  try {
    relu = lireExport(cheminExport);
  } catch (error) {
    return refuserLExport(`${cheminExport} : relecture impossible (${String(error?.message ?? error)})`);
  }
  if (sha1(String(relu)) !== sha1(texteExport)) return refuserLExport(`${cheminExport} : relu autre que l’écrit`);
  // R2b-9 (m8) : tout refus ou échec d'ici nomme l'export, resté tel qu'écrit (jamais réécrit), et dit qu'aucun retrait n'est fait.
  // R2c-2 (n° 5) : et comment relancer ; un refus d'ici dit « Rien n'est écrit dans la base. » (controle-rouge et erreur
  // gardent « ROLLBACK : rien n'est changé. »).
  const resteLExport = ` L’export ${cheminExport} reste tel qu’écrit ; aucun retrait n’est fait ; pour relancer, un autre --export (un fichier neuf).`;
  const s2 = await serveurFerme({ sonder });
  if (!s2.ferme) return refuser('serveur-ouvert', `quelque chose répond juste avant l’écriture (${s2.raison}) : l’arrêter${vraie ? ', recopier le trio' : ''}, puis relancer`, plan, resteLExport, RIEN_DANS_LA_BASE);
  dire(`Ports ${PORTS_COTEMASTER.join(' et ')} re-sondés juste avant l’écriture : fermés.`);
  let db;
  try {
    db = await ouvrirEcriture(base);
  } catch (error) {
    return refuserLaBase(error, `ouverture en écriture de ${base}`, resteLExport, RIEN_DANS_LA_BASE);
  }
  const apres = vraie ? RECOPIER_LE_TRIO : '';
  try {
    try {
      db.exec('BEGIN IMMEDIATE');
    } catch (error) {
      return refuserLaBase(error, `BEGIN IMMEDIATE sur ${base}`, `${resteLExport}${apres}`, RIEN_DANS_LA_BASE);
    }
    let commitFait = false;
    try {
      const sousVerrou = planDuRetraitJoueurs365({ database: db, mode: 'niveau2' });
      if (JSON.stringify(sousVerrou) !== JSON.stringify(plan)) {
        db.exec('ROLLBACK');
        return refuser('base-changee', 'la base a changé entre la lecture du plan et le verrou', plan, `${resteLExport}${apres}`, RIEN_DANS_LA_BASE);
      }
      const bilan = retirerJoueurs365(plan.rangees, { database: db, maintenant: maintenant(), mode: 'niveau2', enTransaction: true });
      if (o.tablesE2b) {
        db.prepare(SQL_OUTIL_JOUEURS_365.viderMembres).run();
        db.prepare(SQL_OUTIL_JOUEURS_365.viderExtraits).run();
      }
      retoucher(db);
      const fautes = controleFinalJoueurs365(db, plan, bilan, { tablesE2b: o.tablesE2b });
      if (fautes.length) {
        db.exec('ROLLBACK');
        dire(`ÉCHEC ${PREFIXE}:controle-rouge — ${fautes.join(' ; ')}. ROLLBACK : rien n'est changé.${resteLExport}${apres}`);
        return { code: 1, refus: `${PREFIXE}:controle-rouge`, lignes, plan };
      }
      db.exec('COMMIT');
      commitFait = true;
      dire('Écritures validées (COMMIT) ; dernière vérification des ports…');
      if (bilan.gardees) dire(`Gardées (changées ailleurs) : ${pluriel(bilan.gardees, 'ligne', 'lignes')} ; ${bilan.gardesDeroule} déroulé(s), ${bilan.gardesLineups} composition(s).`);
      let s3;
      try {
        s3 = await serveurFerme({ sonder });
      } catch (error) {
        s3 = { ferme: false, raison: `sonde impossible : ${String(error?.message ?? error)}` };
      }
      dire(`Fait : ${pluriel(bilan.retires, 'rangée retirée', 'rangées retirées')}, ${pluriel(bilan.retirees, 'ligne effacée', 'lignes effacées')}${o.tablesE2b ? ', tables d’E2b vidées' : ''}.${s3.ferme ? '' : ` Attention : quelque chose répond après le COMMIT (${s3.raison}) : CôteMaster a démarré pendant le retrait : le fermer et le relancer.`}`);
      return { code: 0, refus: null, lignes, plan, bilan };
    } catch (error) {
      if (commitFait) {
        dire(`COMMIT fait ; la suite a levé : ${String(error?.message ?? error)}`);
        return { code: 0, refus: null, lignes, plan };
      }
      try { db.exec('ROLLBACK'); } catch { /* déjà annulée */ }
      dire(`ÉCHEC ${PREFIXE}:erreur — ${String(error?.message ?? error)}. ROLLBACK : rien n'est changé.${resteLExport}${apres}`);
      return { code: 1, refus: `${PREFIXE}:erreur`, lignes, plan };
    }
  } finally {
    try {
      db.close();
    } catch {
      /* déjà fermée */
    }
  }
}

if (estLance(process.argv[1], import.meta.url)) {
  const r = await executerRetraitJoueurs365({ argv: process.argv.slice(2) });
  process.exitCode = r.code;
}
